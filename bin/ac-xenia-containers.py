"""Read Xenia's game containers without mounting, unpacking, or launching them."""

import ctypes
import io
import struct
from functools import lru_cache
from pathlib import Path


ZAR_MAGIC = b"\x16\x9f\x52\xd6"  # End-of-file signature, not a file header.
_MAX_EXECUTABLE = 256 * 1024 * 1024
_MAX_DIRECTORY = 2 * 1024 * 1024
_XDVDFS_MAGIC = b"MICROSOFT*XBOX*MEDIA"
_XDVDFS_NODE = struct.Struct("<HHIIBB")
_ZAR_FOOTER = struct.Struct(">12Q32xQII")
_ZAR_INDEX = struct.Struct(">Q16H")
_ZAR_NODE = struct.Struct(">IIII")


def _read(stream, length, offset, count):
    if not 0 <= offset <= offset + count <= length:
        raise ValueError("Xbox 360 container entry outside its bounds")
    stream.seek(offset)
    data = stream.read(count)
    if len(data) != count:
        raise ValueError("Truncated Xbox 360 container")
    return data


class _BlockView(io.RawIOBase):
    """A seekable view of one file stored in blocks inside a game container."""

    def __init__(self, length, base, block_size, read_block):
        if not 24 <= length <= _MAX_EXECUTABLE:
            raise ValueError("Invalid Xbox 360 executable size")
        self.length = length
        self.base = base
        self.block_size = block_size
        self.read_block = read_block
        self.position = 0

    def seek(self, offset, whence=io.SEEK_SET):
        if whence != io.SEEK_SET or not 0 <= offset <= self.length:
            raise ValueError("Invalid Xbox 360 executable seek")
        self.position = offset
        return offset

    def read(self, size=-1):
        remaining = self.length - self.position
        remaining = remaining if size < 0 else min(size, remaining)
        result = bytearray()
        while remaining:
            block, offset = divmod(self.base + self.position, self.block_size)
            amount = min(remaining, self.block_size - offset)
            data = self.read_block(block)[offset:offset + amount]
            if len(data) != amount:
                raise ValueError("Truncated Xbox 360 executable block")
            result.extend(data)
            self.position += amount
            remaining -= amount
        return bytes(result)


def _pick_executable(candidates):
    defaults = [value for name, value in candidates if name.lower() == b"default.xex"]
    choices = defaults or [value for _, value in candidates]
    if len(choices) != 1:
        raise ValueError("Missing or ambiguous Xbox 360 boot executable")
    return choices[0]


def _stfs_executable(stream, length, metadata):
    # The STFS address table inserts hash pages at powers of 170 data blocks.
    # Format reference: Xenia's stfs_xbox.h and stfs_container_device.cc.
    block_size = 0x1000
    header_size = int.from_bytes(metadata[:4], "big")
    base = (header_size + block_size - 1) & ~(block_size - 1)
    volume_flags = metadata[0x3B]
    copies = 1 if volume_flags & 1 else 2
    blocks = int.from_bytes(metadata[0x55:0x59], "big")
    file_table_blocks = int.from_bytes(metadata[0x3C:0x3E], "little")
    file_table_start = int.from_bytes(metadata[0x3E:0x41], "little")
    if not (0x3AD <= header_size <= length and 0 < blocks <= 170**3
            and 0 < file_table_blocks <= _MAX_DIRECTORY // block_size):
        raise ValueError("Invalid STFS directory descriptor")

    def read_block(index):
        if not 0 <= index < blocks:
            raise ValueError("Invalid STFS block number")
        physical = index
        for stride in (170, 170**2, 170**3):
            physical += (index // stride + 1) * copies
            if index < stride:
                break
        return _read(stream, length, base + physical * block_size, block_size)

    @lru_cache(maxsize=256)
    def hash_page(index):
        return _read(stream, length, base + index * block_size, block_size)

    def next_block(index):
        group = index // 170
        level0 = group * (170 + copies) + ((index // 170**2) + 1) * copies if group else 0
        if index >= 170**2:
            level0 += copies
        active = 0
        if copies == 2:
            active = int(bool(volume_flags & 2))
            if blocks > 170**2:
                level2 = hash_page(170**2 + 171 * copies + active)
                active = int(bool(level2[(index // 170**2 % 170) * 24 + 20] & 0x40))
            if blocks > 170:
                level1 = 170 + copies
                if index >= 170**2:
                    level1 = index // 170**2 * (170**2 + 171 * copies) + copies
                table = hash_page(level1 + active)
                active = int(bool(table[(group % 170) * 24 + 20] & 0x40))
        table = hash_page(level0 + active)
        start = (index % 170) * 24 + 21
        return int.from_bytes(table[start:start + 3], "big")

    def chain(start, count, contiguous=False):
        seen = set()
        for position in range(count):
            if not 0 <= start < blocks or start in seen:
                raise ValueError("Invalid or cyclic STFS block chain")
            seen.add(start)
            yield start
            if position + 1 < count:
                start = start + 1 if contiguous else next_block(start)

    root = []
    for index in chain(file_table_start, file_table_blocks):
        directory = read_block(index)
        for offset in range(0, block_size, 0x40):
            record = directory[offset:offset + 0x40]
            flags = record[0x28]
            name_size = flags & 0x3F
            if not name_size:
                break
            if name_size > 40:
                raise ValueError("Invalid STFS filename")
            name = record[:name_size]
            if flags & 0x80 or record[0x32:0x34] != b"\xff\xff" or not name.lower().endswith(b".xex"):
                continue
            start = int.from_bytes(record[0x2F:0x32], "little")
            size = int.from_bytes(record[0x34:0x38], "big")
            root.append((name, (start, size, bool(flags & 0x40))))

    start, size, contiguous = _pick_executable(root)
    if not 24 <= size <= _MAX_EXECUTABLE:
        raise ValueError("Invalid STFS executable size")
    entries = tuple(chain(start, (size + block_size - 1) // block_size, contiguous))
    return _BlockView(size, 0, block_size, lambda index: read_block(entries[index]))


def _svod_executable(stream, length, metadata, open_fragment):
    count = int.from_bytes(metadata[0x5D:0x61], "big")
    start_block = 2 * int.from_bytes(metadata[0x55:0x58], "little")
    if not 1 <= count <= 128:
        raise ValueError("Invalid SVOD data file count")

    def descriptor_at(source, size, offset):
        return offset + 28 <= size and _read(source, size, offset, 20) == _XDVDFS_MAGIC

    header = 0
    adjustment = 0
    single_file = count == 1 and descriptor_at(stream, length, 0xD000)
    if single_file:
        first, first_size = stream, length
        descriptor = 0xD000
        header = 0xB000
    else:
        first, first_size = open_fragment(0)
        if metadata[0x51] & 0x40 and descriptor_at(first, first_size, 0x2000):
            descriptor = 0x2000
            adjustment = 2
        elif descriptor_at(first, first_size, 0x12000):
            descriptor = 0x12000  # ISO2GOD / XSF layout.
        else:
            raise ValueError("Unknown SVOD disc layout")

    def fragment(index):
        if index >= count:
            raise ValueError("Missing SVOD data fragment")
        return (stream, length) if single_file else open_fragment(index)

    root_block, root_size = struct.unpack("<II", _read(first, first_size, descriptor + 20, 8))
    if not _XDVDFS_NODE.size <= root_size <= _MAX_DIRECTORY:
        raise ValueError("Invalid SVOD root directory size")

    block_size = 0x800

    def read_block(sector):
        relative = sector - start_block + adjustment
        if relative < 0:
            raise ValueError("Invalid SVOD data sector")
        index, within = divmod(relative, 0x14388)
        address = within * block_size + (within // 0x198 + 2) * 0x1000 + header
        source, size = fragment(index)
        return _read(source, size, address, block_size)

    root = b"".join(read_block(root_block + index)
                    for index in range((root_size + block_size - 1) // block_size))[:root_size]
    pending = [0]
    visited = set()
    candidates = []
    while pending:
        offset = pending.pop()
        if offset in visited or len(visited) >= 4096 or offset + _XDVDFS_NODE.size > root_size:
            raise ValueError("Invalid SVOD directory tree")
        visited.add(offset)
        left, right, sector, size, attributes, name_length = _XDVDFS_NODE.unpack_from(root, offset)
        name_offset = offset + _XDVDFS_NODE.size
        if not name_length or name_offset + name_length > root_size:
            raise ValueError("Invalid SVOD directory entry name")
        name = root[name_offset:name_offset + name_length]
        if not attributes & 0x10 and name.lower().endswith(b".xex"):
            candidates.append((name, (sector, size)))
        pending.extend(child * 4 for child in (left, right) if child)

    sector, size = _pick_executable(candidates)
    return _BlockView(size, sector * block_size, block_size, read_block)


def open_xcontent(stream, length, open_fragment):
    metadata = _read(stream, length, 0x340, 0x6D)
    if metadata[0x39] != 0x24:
        raise ValueError("Invalid Xbox 360 content volume descriptor")
    volume = int.from_bytes(metadata[0x69:0x6D], "big")
    if volume == 0:
        return _stfs_executable(stream, length, metadata), "Xbox 360 STFS package"
    if volume == 1:
        return _svod_executable(stream, length, metadata, open_fragment), "Xbox 360 Games on Demand"
    raise ValueError("Unsupported Xbox 360 content volume")


@lru_cache(maxsize=1)
def _zstd_decoder():
    try:
        decoder = ctypes.CDLL("/usr/lib/libzstd.so.1").ZSTD_decompress
    except (OSError, AttributeError) as error:
        raise ValueError("SteamOS Zstandard decoder unavailable") from error
    decoder.argtypes = (ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t)
    decoder.restype = ctypes.c_size_t
    return decoder


def open_zar(stream, length):
    # ZArchive v1 stores 64 KiB independent Zstandard or raw blocks. Index and
    # tree records are big-endian. Their format is documented by ZArchive.
    end = length - _ZAR_FOOTER.size
    fields = _ZAR_FOOTER.unpack(_read(stream, length, end, _ZAR_FOOTER.size))
    if fields[12:] != (length, 0x61BF3A01, int.from_bytes(ZAR_MAGIC, "big")):
        raise ValueError("Invalid ZArchive footer")
    for offset, size in zip(fields[:12:2], fields[1:12:2]):
        if offset + size > end:
            raise ValueError("Invalid ZArchive section range")

    data_base, data_size, index_base, index_size, names_base, names_size, tree_base, tree_size = fields[:8]
    if not (0 < index_size and index_size % _ZAR_INDEX.size == 0
            and 0 < tree_size <= _MAX_DIRECTORY and tree_size % _ZAR_NODE.size == 0
            and 0 < names_size <= _MAX_DIRECTORY):
        raise ValueError("Invalid ZArchive tables")

    tree = _read(stream, length, tree_base, tree_size)
    names = _read(stream, length, names_base, names_size)
    kind, first, count, _ = _ZAR_NODE.unpack_from(tree)
    if kind & 0x80000000 or not (0 < first <= first + count <= tree_size // _ZAR_NODE.size):
        raise ValueError("Invalid ZArchive root directory")

    candidates = []
    for node in range(first, first + count):
        kind, raw_offset, raw_size, high = _ZAR_NODE.unpack_from(tree, node * _ZAR_NODE.size)
        offset = kind & 0x7FFFFFFF
        if not kind & 0x80000000 or offset >= names_size:
            continue
        name_size = names[offset]
        offset += 1
        # ASCII boot names are short. Longer names cannot match default.xex.
        if name_size & 0x80 or offset + name_size > names_size:
            continue
        name = names[offset:offset + name_size]
        if name.lower().endswith(b".xex"):
            candidates.append((name, (raw_offset | ((high & 0xFFFF) << 32), raw_size | ((high >> 16) << 32))))

    offset, size = _pick_executable(candidates)
    block_size = 64 * 1024

    @lru_cache(maxsize=2)
    def read_block(index):
        row, entry = divmod(index, 16)
        values = _ZAR_INDEX.unpack(_read(stream, index_base + index_size,
                                         index_base + row * _ZAR_INDEX.size, _ZAR_INDEX.size))
        start = values[0] + sum(value + 1 for value in values[1:entry + 1])
        encoded = _read(stream, data_base + data_size, data_base + start, values[entry + 1] + 1)
        if len(encoded) == block_size:
            return encoded
        decoded = ctypes.create_string_buffer(block_size)
        if _zstd_decoder()(decoded, block_size, encoded, len(encoded)) != block_size:
            raise ValueError("Invalid ZArchive compressed block")
        return decoded.raw

    return _BlockView(size, offset, block_size, read_block), "Xbox 360 ZArchive"
