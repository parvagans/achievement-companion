"""Read title identity and embedded resources from verified Xbox 360 games."""

import hashlib
import os
import runpy
import stat
import struct
import subprocess
from contextlib import ExitStack, contextmanager
from pathlib import Path
from typing import BinaryIO


_XEX_MAGICS = (b"XEX2", b"XEX1", b"XEX%")
_XCONTENT_MAGICS = (b"CON ", b"LIVE", b"PIRS")
_ZAR_MAGIC = b"\x16\x9f\x52\xd6"
_XEX_HEADER = struct.Struct(">4sIIIII")
_XEX_OPTION = struct.Struct(">II")
_XEX_EXECUTION_INFO = 0x00040006
_XEX_EXECUTION_INFO_SIZE = 24
_XEX_MAX_OPTIONS = 1024
_XEX_RESOURCE_INFO = 0x000002FF
_XEX_FORMAT_INFO = 0x000003FF
_XEX_IMAGE_BASE = 0x00010201
_XEX_RESOURCE_ENTRY = struct.Struct(">8sII")
_XEX_MAX_OPTION_BYTES = 32 * 1024
_XEX_MAX_SPA_BYTES = 4 * 1024 * 1024
_XEX_MAX_NORMAL_IMAGE_BYTES = 64 * 1024 * 1024
_XEX_LZX_FRAME_BYTES = 32 * 1024
_XEX_NORMAL_BLOCK_INFO = struct.Struct(">I20s")
_BSDTAR = "/usr/bin/bsdtar"
_AES_BLOCK_BYTES = 16
_OPENSSL = "/usr/bin/openssl"
# Public format keys documented by Xenia's XEX loader.
_XEX2_KEYS = (bytes.fromhex("20b185a59d28fdc340583fbb0896bf91"), bytes(16))
_XEX1_KEYS = (bytes.fromhex("a26c10f71fd935e98b99922ce9321572"),
              bytes.fromhex("a8b00512ede3638dc658b3101f9f50d1"))

_XDVDFS_MAGIC = b"MICROSOFT*XBOX*MEDIA"
_XDVDFS_SECTOR_SIZE = 2048
# Partition positions probed by Xenia's disc image device.
_XDVDFS_PARTITIONS = (0, 0xFB20, 0x20600, 0x2080000, 0xFD90000)
_XDVDFS_ROOT = struct.Struct("<II")
_XDVDFS_NODE = struct.Struct("<HHIIBB")
_XDVDFS_MAX_ROOT_SIZE = 32 * 1024 * 1024
_XDVDFS_MAX_NODES = 4096


def _read_at(
    stream: BinaryIO, base: int, length: int, offset: int, count: int
) -> bytes:
    if offset < 0 or count < 0 or offset + count > length:
        raise ValueError("Media metadata extends beyond its containing file or directory")
    stream.seek(base + offset)
    data = stream.read(count)
    if len(data) != count:
        raise ValueError("Media metadata was truncated")
    return data


def _read_xex_header(stream: BinaryIO, base: int, length: int) -> tuple[int, int, bytes]:
    header = _read_at(stream, base, length, 0, _XEX_HEADER.size)
    magic, _, header_size, _, security, option_count = _XEX_HEADER.unpack(header)
    options_size = option_count * _XEX_OPTION.size
    table_end = _XEX_HEADER.size + options_size
    if (
        magic not in _XEX_MAGICS
        or not 1 <= option_count <= _XEX_MAX_OPTIONS
        or not table_end <= header_size <= length
    ):
        raise ValueError("Invalid XEX2 header")

    options = _read_at(stream, base, header_size, _XEX_HEADER.size, options_size)
    return header_size, security, options


def _xex_identity(stream: BinaryIO, base: int, header_size: int, options: bytes) -> tuple[str, int]:
    table_end = _XEX_HEADER.size + len(options)
    execution_offsets = [
        offset for field, offset in _XEX_OPTION.iter_unpack(options)
        if field == _XEX_EXECUTION_INFO
    ]
    if len(execution_offsets) != 1 or execution_offsets[0] < table_end:
        raise ValueError("Missing or ambiguous XEX2 execution info")
    execution_info = _read_at(
        stream, base, header_size, execution_offsets[0], _XEX_EXECUTION_INFO_SIZE
    )
    title_id = struct.unpack_from(">I", execution_info, 12)[0]
    if title_id in (0, 0xFFFFFFFF):
        raise ValueError("Invalid XEX2 title ID")
    return f"{title_id:08X}", struct.unpack_from(">I", execution_info, 4)[0]


def _read_xex(stream: BinaryIO, base: int, length: int) -> tuple[str, int]:
    header_size, _, options = _read_xex_header(stream, base, length)
    return _xex_identity(stream, base, header_size, options)


def _decrypt_cbc(data: bytes, key: bytes, iv: bytes) -> bytes:
    try:
        return subprocess.run(
            [_OPENSSL, "enc", "-d", "-aes-128-cbc", "-nopad", "-K", key.hex(), "-iv", iv.hex()],
            input=data, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=1,
        ).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("Could not open the XEX2 resource image") from error


def _read_image_span(
    stream: BinaryIO, base: int, length: int, start: int, end: int, key: bytes | None,
) -> bytes:
    if key is None:
        return _read_at(stream, base, length, start, end - start)
    # CBC needs the preceding ciphertext block as the IV for an aligned read.
    # Only read the span needed for this resource, even for multi-gigabyte discs.
    block_start = start // _AES_BLOCK_BYTES * _AES_BLOCK_BYTES
    block_end = (end + _AES_BLOCK_BYTES - 1) // _AES_BLOCK_BYTES * _AES_BLOCK_BYTES
    zero_iv = bytes(_AES_BLOCK_BYTES)
    iv = zero_iv if block_start == 0 else _read_at(
        stream, base, length, block_start - _AES_BLOCK_BYTES, _AES_BLOCK_BYTES,
    )
    ciphertext = _read_at(stream, base, length, block_start, block_end - block_start)
    return _decrypt_cbc(ciphertext, key, iv)[start - block_start:end - block_start]


def _xex_lzx_cabinet(payload: bytes, format_info: bytes, image_size: int) -> bytearray:
    # XEX2 normal compression stores linked, SHA-1 checked blocks around the
    # same LZX frames that libarchive can decode as a one-file Cabinet.
    if len(format_info) < 12 + _XEX_NORMAL_BLOCK_INFO.size:
        raise ValueError("Invalid XEX2 normal compression header")
    window = struct.unpack_from(">I", format_info, 8)[0]
    if window < (1 << 15) or window > (1 << 21) or window & (window - 1):
        raise ValueError("Invalid XEX2 LZX window")
    block_size, block_hash = _XEX_NORMAL_BLOCK_INFO.unpack_from(format_info, 12)
    decoded_remaining = image_size
    frame_count = 0
    view = memoryview(payload)
    filename = b"xex-image\0"
    data_start = 36 + 8 + 16 + len(filename)
    cabinet = bytearray(data_start)
    block_start = 0
    while block_size:
        block_end = block_start + block_size
        if block_size < _XEX_NORMAL_BLOCK_INFO.size + 2 or block_end > len(payload):
            raise ValueError("Invalid XEX2 LZX block size")
        block = view[block_start:block_end]
        if hashlib.sha1(block, usedforsecurity=False).digest() != block_hash:
            raise ValueError("XEX2 LZX block checksum mismatch")
        block_size, block_hash = _XEX_NORMAL_BLOCK_INFO.unpack_from(block)
        offset = _XEX_NORMAL_BLOCK_INFO.size
        while True:
            if offset + 2 > len(block):
                raise ValueError("Missing XEX2 LZX block terminator")
            frame_size = struct.unpack_from(">H", block, offset)[0]
            offset += 2
            if frame_size == 0:
                break
            if offset + frame_size > len(block) or decoded_remaining <= 0:
                raise ValueError("Invalid XEX2 LZX frame size")
            decoded_size = min(_XEX_LZX_FRAME_BYTES, decoded_remaining)
            # The block SHA-1 already covers the entire compressed frame.
            cabinet.extend(struct.pack("<IHH", 0, frame_size, decoded_size))
            cabinet.extend(block[offset:offset + frame_size])
            decoded_remaining -= decoded_size
            frame_count += 1
            offset += frame_size
        block_start = block_end

    if decoded_remaining != 0:
        raise ValueError("Incomplete XEX2 LZX image")
    struct.pack_into("<4sIIIIIBBHHHHH", cabinet, 0, b"MSCF", 0, len(cabinet), 0, 44, 0, 3, 1, 1, 1, 0, 0, 0)
    struct.pack_into("<IHH", cabinet, 36, data_start, frame_count, 3 | ((window.bit_length() - 1) << 8))
    struct.pack_into("<IIHHHH", cabinet, 44, image_size, 0, 0, 0, 0, 0x20)
    cabinet[60:data_start] = filename
    return cabinet


def _decode_xex_lzx_resource(
    payload: bytes, format_info: bytes, image_size: int, resource_start: int, resource_end: int,
) -> bytes:
    cabinet = _xex_lzx_cabinet(payload, format_info, image_size)
    try:
        image = subprocess.run(
            [_BSDTAR, "-xOf", "-", "xex-image"], input=cabinet,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True, timeout=1.5,
        ).stdout
    except (OSError, subprocess.SubprocessError) as error:
        raise ValueError("Could not decompress XEX2 LZX artwork") from error
    if len(image) != image_size:
        raise ValueError("Incorrect XEX2 LZX image length")
    return image[resource_start:resource_end]


def _pe_title_resource(read_virtual, title_name: bytes, image_size: int) -> bytes | None:
    # Some programs provide a named PE section without a matching XEX resource
    # entry. Search the verified executable's section table, never PNG bytes.
    if image_size < 64:
        return None
    dos = read_virtual(0, 64)
    if dos[:2] != b"MZ":
        return None
    pe = struct.unpack_from("<I", dos, 0x3C)[0]
    if not 64 <= pe <= min(image_size - 24, 0x10000):
        return None
    header = read_virtual(pe, pe + 24)
    if header[:4] != b"PE\0\0":
        return None
    count = struct.unpack_from("<H", header, 6)[0]
    table = pe + 24 + struct.unpack_from("<H", header, 20)[0]
    if not (0 < count <= 96 and table + count * 40 <= image_size):
        return None
    sections = read_virtual(table, table + 40 * count)
    matches = [
        struct.unpack_from("<8sIIII", sections, offset)[1:]
        for offset in range(0, len(sections), 40)
        if sections[offset:offset + 8].upper() == title_name
    ]
    if len(matches) != 1:
        return None
    virtual_size, virtual_offset, raw_size, raw_offset = matches[0]
    for offset, size in ((virtual_offset, virtual_size), (raw_offset, raw_size)):
        if 0 < size <= _XEX_MAX_SPA_BYTES and 0 < offset <= image_size - size:
            candidate = read_virtual(offset, offset + size)
            if candidate.startswith(b"XDBF"):
                return candidate
    return None


def _read_resource(
    stream: BinaryIO, base: int, length: int, expected_title_id: str,
) -> bytes | None:
    header_size, security, options = _read_xex_header(stream, base, length)
    if _xex_identity(stream, base, header_size, options)[0] != expected_title_id:
        raise ValueError("XEX resource belongs to a different title")
    fields = dict(_XEX_OPTION.iter_unpack(options))
    if len(fields) != len(options) // _XEX_OPTION.size:
        raise ValueError("Duplicate XEX options")
    table_end = _XEX_HEADER.size + len(options)

    def read_option(key: int) -> bytes:
        offset = fields.get(key, 0)
        if offset < table_end:
            raise ValueError("Missing or overlapping XEX resource option")
        size = struct.unpack(">I", _read_at(stream, base, header_size, offset, 4))[0]
        if not 4 <= size <= _XEX_MAX_OPTION_BYTES:
            raise ValueError("Invalid XEX resource option size")
        return _read_at(stream, base, header_size, offset, size)

    if security < table_end:
        raise ValueError("Overlapping XEX security information")
    magic = _read_at(stream, base, header_size, 0, 4)
    base_offset, key_offset = (0x110, 0x150) if magic == b"XEX2" else (0x130, 0x134)
    security_info = _read_at(stream, base, header_size, security, key_offset + 16)
    image_size = struct.unpack_from(">I", security_info, 4)[0]
    image_base = fields.get(_XEX_IMAGE_BASE, struct.unpack_from(">I", security_info, base_offset)[0])
    title_name = expected_title_id.encode("ascii")
    resource_range = None

    if _XEX_RESOURCE_INFO in fields:
        resource_table = read_option(_XEX_RESOURCE_INFO)[4:]
        if len(resource_table) % _XEX_RESOURCE_ENTRY.size:
            raise ValueError("Invalid XEX resource table")
        matches = [(address, size) for name, address, size in _XEX_RESOURCE_ENTRY.iter_unpack(resource_table)
                   if name.upper() == title_name]
        if len(matches) > 1:
            raise ValueError("Ambiguous XEX title resource")
        if matches:
            address, size = matches[0]
            start = address - image_base
            if not (0 < size <= _XEX_MAX_SPA_BYTES and 0 <= start <= image_size - size):
                raise ValueError("Invalid XEX title resource range")
            resource_range = (start, start + size)

    format_info = read_option(_XEX_FORMAT_INFO)
    if len(format_info) < 8:
        raise ValueError("Invalid XEX image format")
    encryption, compression = struct.unpack_from(">HH", format_info, 4)
    if encryption not in (0, 1) or compression not in (0, 1, 2):
        return None
    payload_base, payload_size = base + header_size, length - header_size
    basic_blocks = []
    if compression == 1:
        block_table = format_info[8:]
        if not block_table or len(block_table) % 8:
            raise ValueError("Invalid XEX basic compression table")
        virtual = stored = 0
        for data_size, zero_size in struct.iter_unpack(">II", block_table):
            basic_blocks.append((virtual, virtual + data_size, stored))
            virtual += data_size + zero_size
            stored += data_size
        if stored > payload_size or (resource_range is not None and resource_range[1] > virtual):
            raise ValueError("XEX basic compression image is truncated")
        # The security header can include trailing virtual pages not present
        # in the basic block table. Bound PE reads to the mapped bytes.
        image_size = min(image_size, virtual)

    def find_resource(session_key):
        def read_span(start, end):
            return _read_image_span(stream, payload_base, payload_size, start, end, session_key)

        if compression == 2:
            if max(payload_size, image_size) > _XEX_MAX_NORMAL_IMAGE_BYTES:
                raise ValueError("XEX LZX image exceeds the artwork reader limit")
            image = _decode_xex_lzx_resource(read_span(0, payload_size), format_info, image_size, 0, image_size)

            def read_virtual(start, end):
                return image[start:end]
        elif compression == 1:
            def read_virtual(start, end):
                output = bytearray(end - start)
                spans = []
                for first, last, stored in basic_blocks:
                    lower, upper = max(first, start), min(last, end)
                    if lower < upper:
                        spans.append((stored + lower - first, stored + upper - first, lower - start))
                if spans:
                    first, last = spans[0][0], spans[-1][1]
                    data = read_span(first, last)
                    for lower, upper, target in spans:
                        output[target:target + upper - lower] = data[lower - first:upper - first]
                return bytes(output)
        else:
            read_virtual = read_span

        if resource_range is not None:
            candidate = read_virtual(*resource_range)
            if candidate.startswith(b"XDBF"):
                return candidate
        return _pe_title_resource(read_virtual, title_name, image_size)

    if not encryption:
        return find_resource(None)
    wrapped = security_info[key_offset:key_offset + 16]
    keys = _XEX2_KEYS if magic == b"XEX2" else _XEX1_KEYS + _XEX2_KEYS
    for key in keys:
        try:
            candidate = find_resource(_decrypt_cbc(wrapped, key, bytes(16)))
        except ValueError:
            continue
        if candidate is not None:
            return candidate
    return None


def _read_disc_root(
    stream: BinaryIO, file_size: int, partition: int, root_lba: int, root_size: int
) -> tuple[int, int]:
    root = partition + root_lba * _XDVDFS_SECTOR_SIZE
    if (
        root_lba <= 32
        or not _XDVDFS_NODE.size <= root_size <= _XDVDFS_MAX_ROOT_SIZE
        or root + root_size > file_size
    ):
        raise ValueError("Invalid XDVDFS root directory")

    pending = [0]
    visited = set()
    executable = None
    while pending:
        offset = pending.pop()
        if offset in visited or len(visited) >= _XDVDFS_MAX_NODES:
            raise ValueError("Invalid XDVDFS root directory tree")
        visited.add(offset)

        entry = _read_at(stream, root, root_size, offset, _XDVDFS_NODE.size)
        left, right, sector, length, attributes, name_length = _XDVDFS_NODE.unpack(entry)
        name = _read_at(stream, root, root_size, offset + _XDVDFS_NODE.size, name_length)
        if not name or b"\0" in name or b"/" in name or b"\\" in name:
            raise ValueError("Invalid XDVDFS directory entry name")
        if name.lower() == b"default.xex":
            data_start = partition + sector * _XDVDFS_SECTOR_SIZE
            if (
                executable is not None
                or attributes & 0x10
                or sector <= 32
                or data_start + length > file_size
            ):
                raise ValueError("Invalid or ambiguous XDVDFS default.xex")
            executable = (data_start, length)
        pending.extend(child * 4 for child in (left, right) if child)

    if executable is None:
        raise ValueError("Xbox 360 disc has no root default.xex")
    return executable


def _locate_disc_xex(stream: BinaryIO, file_size: int) -> tuple[int, int]:
    magic_size = len(_XDVDFS_MAGIC)
    descriptor_size = magic_size + _XDVDFS_ROOT.size
    for partition in _XDVDFS_PARTITIONS:
        descriptor = partition + 32 * _XDVDFS_SECTOR_SIZE
        if descriptor + descriptor_size > file_size:
            continue
        metadata = _read_at(stream, 0, file_size, descriptor, descriptor_size)
        if metadata[:magic_size] == _XDVDFS_MAGIC:
            root_lba, root_size = _XDVDFS_ROOT.unpack_from(metadata, magic_size)
            return _read_disc_root(stream, file_size, partition, root_lba, root_size)
    raise ValueError("Unsupported Xenia media format")


def _stamp(info: os.stat_result) -> tuple[int, int, int, int, int]:
    return (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def _open_media(path: Path) -> int:
    if not path.is_absolute() or path.resolve(strict=True) != path:
        raise ValueError("Xenia media must be an absolute, canonical file")
    file_flags = (
        os.O_RDONLY
        | getattr(os, "O_BINARY", 0)
        | getattr(os, "O_NOFOLLOW", 0)
        | getattr(os, "O_NONBLOCK", 0)
    )
    if os.open not in os.supports_dir_fd or not hasattr(os, "O_NOFOLLOW"):
        return os.open(path, file_flags)

    # Anchor every path component against symlink substitution on SteamOS.
    directory_flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    directory = os.open(path.anchor, directory_flags)
    try:
        for part in path.parts[1:-1]:
            child = os.open(part, directory_flags, dir_fd=directory)
            os.close(directory)
            directory = child
        return os.open(path.name, file_flags, dir_fd=directory)
    finally:
        os.close(directory)


@contextmanager
def _verified_xex(path: Path):
    tracked = {}

    with ExitStack() as stack:
        def open_file(candidate: Path):
            if candidate in tracked:
                return tracked[candidate][:2]
            descriptor = _open_media(candidate)
            stack.callback(os.close, descriptor)
            stream = stack.enter_context(os.fdopen(descriptor, "rb", closefd=False))
            info = os.fstat(descriptor)
            if not stat.S_ISREG(info.st_mode):
                raise ValueError("Xenia media must be a regular file")
            tracked[candidate] = (stream, info.st_size, _stamp(info))
            return stream, info.st_size

        try:
            stream, size = open_file(path)
            magic = _read_at(stream, 0, size, 0, 4)
            start, length = 0, size
            if magic in _XEX_MAGICS:
                media = "Xbox 360 executable"
            elif magic in _XCONTENT_MAGICS or _read_at(stream, 0, size, size - 4, 4) == _ZAR_MAGIC:
                readers = runpy.run_path(str(Path(__file__).with_name("ac-xenia-containers.py")))
                if magic in _XCONTENT_MAGICS:
                    def open_fragment(index):
                        return open_file(path.with_name(path.name + ".data") / f"Data{index:04d}")

                    archive, media = readers["open_xcontent"](stream, size, open_fragment)
                else:
                    archive, media = readers["open_zar"](stream, size)
                stream, length = archive, archive.length
            else:
                start, length = _locate_disc_xex(stream, size)
                media = "Xbox 360 disc image"

            yield stream, start, length, media

            for candidate, (file, _, before) in tracked.items():
                current = _open_media(candidate)
                try:
                    if _stamp(os.fstat(file.fileno())) != before or _stamp(os.fstat(current)) != before:
                        raise ValueError("Xenia media changed while reading its title ID")
                finally:
                    os.close(current)
        except (OSError, RuntimeError) as error:
            raise ValueError("Could not read Xenia media title ID") from error


def read_media_info(path: Path) -> dict[str, str]:
    """Read the selected media's Xbox 360 identity and embedded executable version."""
    with _verified_xex(path) as (stream, start, length, media):
        title_id, version = _read_xex(stream, start, length)
    result = {"titleId": title_id, "media": media}
    if version:
        major, minor = version >> 28, (version >> 24) & 0xF
        build, qfe = (version >> 8) & 0xFFFF, version & 0xFF
        result["version"] = f"{major}.{minor}.{build}.{qfe}"
    return result


def read_title_resource(path: Path, expected_title_id: str) -> bytes | None:
    """Read only the title's named SPA resource from a supported XEX2 image."""
    with _verified_xex(path) as (stream, start, length, _):
        return _read_resource(stream, start, length, expected_title_id)


def read_title_id(path: Path) -> str:
    """Return the selected media's eight-digit Xbox 360 title ID."""
    return read_media_info(path)["titleId"]
