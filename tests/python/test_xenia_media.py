import hashlib
import importlib.util
import os
import shutil
import struct
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


HERE = Path(__file__).resolve()
CANDIDATES = (
    HERE.with_name("ac-xenia-media.py"),
    HERE.parents[2] / "bin" / "ac-xenia-media.py",
)
PARSER = next(path for path in CANDIDATES if path.is_file())
SPEC = importlib.util.spec_from_file_location("ac_xenia_media", PARSER)
MEDIA = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MEDIA)

SYSTEM_BSDTAR = shutil.which("bsdtar")
if SYSTEM_BSDTAR is None and os.name == "nt":
    windows_tar = Path(os.environ.get("SystemRoot", "C:/Windows")) / "System32" / "tar.exe"
    if windows_tar.is_file():
        SYSTEM_BSDTAR = str(windows_tar)


def xex(title=0x4D53085B, *, count=1, info_offset=0x30, version=0):
    data = bytearray(0x80)
    struct.pack_into(">4sIIIII", data, 0, b"XEX2", 0, len(data), 0, 0x60, count)
    struct.pack_into(">II", data, 24, 0x00040006, info_offset)
    struct.pack_into(">I", data, 0x34, version)
    struct.pack_into(">I", data, 0x3C, title)
    return data


def xex_with_title_resource(resource, *, title=0x4D53085B, compression=0, resource_offset=14, split=4):
    header = bytearray(0x280)
    struct.pack_into(">4sIIIII", header, 0, b"XEX2", 0, len(header), 0, 0x100, 4)
    for index, (key, value) in enumerate(((0x40006, 0x40), (0x2FF, 0x60), (0x3FF, 0x80), (0x10201, 0x82000000))):
        struct.pack_into(">II", header, 24 + 8 * index, key, value)
    struct.pack_into(">I", header, 0x4C, title)
    resource_name = f"{title:08X}".encode("ascii")
    # Basic compression inserts a 16-byte gap in between two on-disk blocks.
    # The resource starts 2 bytes before the gap and ends in the second block.
    first_block_size = resource_offset + split
    if compression == 1:
        resource = resource[:split] + bytes(16) + resource[split:]
    struct.pack_into(">I8sII", header, 0x60, 20, resource_name, 0x82000000 + resource_offset, len(resource))
    image = bytes(resource_offset) + resource
    payload = image
    if compression == 1:
        payload = image[:first_block_size] + image[first_block_size + 16:]
        struct.pack_into(">IHHIIII", header, 0x80, 24, 0, compression, first_block_size, 16,
                         len(payload) - first_block_size, 0)
    else:
        struct.pack_into(">IHH", header, 0x80, 8, 0, compression)
    struct.pack_into(">II", header, 0x100, 0x184, len(image))
    return header + payload


def xex_with_lzx_title_resource(resource):
    frame_bytes = 0x8000
    data = xex_with_title_resource(resource, resource_offset=frame_bytes - 8)
    image = bytes(data[0x280:])
    # An LZX stream using an uncompressed block spanning two 32 KiB frames.
    bits = ("0" + "011" + format(len(image), "024b")).ljust(32, "0")
    header = struct.pack("<HHIII", int(bits[:16], 2), int(bits[16:], 2), 1, 1, 1)
    chunks = (header + image[:frame_bytes], image[frame_bytes:] + bytes(len(image) % 2))

    block = b""
    for chunk in reversed(chunks):
        digest = hashlib.sha1(block, usedforsecurity=False).digest() if block else bytes(20)
        block = struct.pack(">I20sH", len(block), digest, len(chunk)) + chunk + bytes(2) + block

    first_block_size = 28 + len(chunks[0])
    first_digest = hashlib.sha1(block[:first_block_size], usedforsecurity=False).digest()
    struct.pack_into(">IHHII20s", data, 0x80, 36, 0, 2, frame_bytes, first_block_size, first_digest)
    data[0x280:] = block
    return data


def entry(data, offset, name, *, left=0, right=0, sector=34, size=0x80, flags=0):
    struct.pack_into("<HHIIBB", data, offset, left, right, sector, size, flags, len(name))
    data[offset + 14 : offset + 14 + len(name)] = name


def stfs(executable, *, magic=b"LIVE", fragmented=False, cycle=False, read_only=True, secondary=False, first_group_boundary=False):
    header_size = 0xA000
    base = header_size
    copies = 1 if read_only else 2
    directory_block = 0
    first_block = 169 if first_group_boundary else 2
    second_block = first_block + (2 if fragmented else 1)
    blocks = second_block + 1

    def address(block):
        overhead = copies * (1 if block < 170 else block // 170 + 2)
        return base + (block + overhead) * 4096

    package = bytearray(address(second_block) + 4096)
    package[:4] = magic
    struct.pack_into(">I", package, 0x340, header_size)
    package[0x379] = 0x24
    package[0x37B] = (1 if read_only else 0) | (2 if secondary else 0)
    struct.pack_into("<H", package, 0x37C, 1)
    struct.pack_into(">I", package, 0x395, blocks)
    row = address(directory_block)
    name = b"default.xex"
    package[row:row + len(name)] = name
    package[row + 0x28] = len(name) | (0 if fragmented else 0x40)
    package[row + 0x2F:row + 0x32] = first_block.to_bytes(3, "little")
    struct.pack_into(">HI", package, row + 0x32, 0xFFFF, len(executable))
    if fragmented:
        if secondary and first_group_boundary:
            top_page = base + (170 + copies + 1) * 4096
            package[top_page + 20] = 0x40
        chain = base + (4096 if secondary else 0) + first_block * 24 + 21
        package[chain:chain + 3] = (first_block if cycle else second_block).to_bytes(3, "big")
    first, second = executable[:4096], executable[4096:]
    package[address(first_block):address(first_block) + len(first)] = first
    package[address(second_block):address(second_block) + len(second)] = second
    return package


def zar(executable, *, compress=None):
    pad = 65536 - 512
    blocks = bytes(pad) + executable
    blocks += bytes(-len(blocks) % 65536)
    encoded = []
    for offset in range(0, len(blocks), 65536):
        block = blocks[offset:offset + 65536]
        encoded.append(compress(block) if compress else block)
    payload = b"".join(encoded)
    entries = [len(block) - 1 for block in encoded]
    offsets = struct.pack(">Q16H", 0, *(entries + [0] * (16 - len(entries))))
    names = b"\x0bdefault.xex"
    tree = struct.pack(">8I", 0x7FFFFFFF, 1, 1, 0, 0x80000000, pad, len(executable), 0)
    sections = (payload, offsets, names, tree, b"", b"")
    ranges = []
    cursor = 0
    for section in sections:
        ranges.extend((cursor, len(section)))
        cursor += len(section)
    return b"".join(sections) + struct.pack(">12Q32xQII", *ranges, cursor + 144, 0x61BF3A01, 0x169F52D6)


def svod(executable, *, layout):
    header = bytearray(0xB000)
    header[:4] = b"LIVE"
    struct.pack_into(">I", header, 0x340, len(header))
    header[0x379] = 0x24
    struct.pack_into(">I", header, 0x3A9, 1)
    start_block = 0x10
    header[0x395:0x398] = start_block.to_bytes(3, "little")
    split = layout != "single"
    struct.pack_into(">I", header, 0x39D, 2 if split else 1)
    if layout == "enhanced":
        header[0x391] = 0x40
    data = bytearray(0x18000 if split else 0x16000)
    if not split:
        data[:len(header)] = header
    descriptor, root_offset, file_offset = {
        "enhanced": (0x2000, 0x3800, 0x4000),
        "xsf": (0x12000, 0x12800, 0x13000),
        "single": (0xD000, 0xD800, 0xE000),
    }[layout]
    base_offset = 0x12000 if layout == "xsf" else (0x2000 if split else 0xD000)
    root_sector = (root_offset - base_offset) // 2048 + 2 * start_block
    file_sector = root_sector + 1
    if layout == "enhanced":
        root_sector -= 2
        file_sector -= 2
    if layout == "xsf":
        root_sector += 32
        file_sector += 32
    data[descriptor:descriptor + 20] = b"MICROSOFT*XBOX*MEDIA"
    struct.pack_into("<II", data, descriptor + 20, root_sector, 2048)
    entry(data, root_offset, b"default.xex", sector=file_sector, size=len(executable))
    data[file_offset:file_offset + len(executable)] = executable
    return (header, data) if split else (data, None)




class XeniaMediaTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.root = Path(self.directory.name).resolve()

    def write(self, data, filename="wrong title and unrelated extension"):
        path = self.root / filename
        path.write_bytes(data)
        return path

    def disc(self, *, partition=0, root=None, root_size=64, executable=None):
        if root is None:
            root = bytearray(64)
            entry(root, 0, b"another.xex", right=8)
            entry(root, 32, b"DeFaUlT.XeX", size=len(executable) if executable is not None else 0x80)
        if executable is None:
            executable = xex(0x454109C9)
        path = self.root / "disc.iso"
        with path.open("wb") as stream:
            stream.seek(partition + 32 * 2048)
            stream.write(b"MICROSOFT*XBOX*MEDIA")
            stream.write(struct.pack("<II", 33, root_size))
            stream.seek(partition + 33 * 2048)
            stream.write(root)
            stream.seek(partition + 34 * 2048)
            stream.write(executable)
        return path

    def test_reads_xex_execution_info_without_using_filename(self):
        self.assertEqual(MEDIA.read_title_id(self.write(xex())), "4D53085B")

    def test_reads_version_and_checks_media_kind_from_contents(self):
        data = xex(version=0x12ABCD07)
        self.assertEqual(MEDIA.read_media_info(self.write(data, "incorrect.iso")), {
            "titleId": "4D53085B", "version": "1.2.43981.7", "media": "Xbox 360 executable",
        })
        self.assertEqual(MEDIA.read_media_info(self.disc(executable=data)), {
            "titleId": "4D53085B", "version": "1.2.43981.7", "media": "Xbox 360 disc image",
        })
        self.assertNotIn("version", MEDIA.read_media_info(self.disc()))

    def test_reads_title_resource_from_raw_and_basic_xex(self):
        resource = b"XDBF for the verified title"
        plain = xex_with_title_resource(resource)
        self.assertEqual(MEDIA.read_title_resource(self.write(plain), "4D53085B"), resource)
        self.assertEqual(MEDIA.read_title_resource(self.disc(executable=plain), "4D53085B"), resource)
        executable = xex_with_title_resource(resource, compression=1)
        # A real disc may reserve trailing virtual pages omitted by Basic.
        struct.pack_into(">I", executable, 0x104, 0x1000)
        basic = self.disc(partition=0x20600, executable=executable)
        self.assertEqual(MEDIA.read_title_resource(basic, "4D53085B"), resource[:4] + bytes(16) + resource[4:])

    @unittest.skipUnless(shutil.which("openssl"), "requires OpenSSL for encrypted fixture")
    def test_encrypted_basic_resource_reads_the_correct_cbc_span(self):
        openssl = shutil.which("openssl")
        resource = b"XDBF resource at a nonaligned offset"
        key = bytes(range(16))
        zero_iv = bytes(16).hex()

        def encrypt(data, key_hex):
            result = subprocess.run(
                [openssl, "enc", "-e", "-aes-128-cbc", "-nopad", "-K", key_hex, "-iv", zero_iv],
                input=data, capture_output=True, check=True, timeout=2,
            )
            return result.stdout

        for magic, offset, format_key in (
            (b"XEX2", 0x250, "20b185a59d28fdc340583fbb0896bf91"),
            (b"XEX2", 0x250, bytes(16).hex()),
            (b"XEX1", 0x234, "a8b00512ede3638dc658b3101f9f50d1"),
            (b"XEX%", 0x234, "a26c10f71fd935e98b99922ce9321572"),
        ):
            with self.subTest(magic=magic, offset=offset):
                fixture = xex_with_title_resource(resource, compression=1, resource_offset=37)
                fixture[:4] = magic
                payload = bytes(fixture[0x280:])
                fixture[0x280:] = encrypt(payload + bytes(-len(payload) % 16), key.hex())
                fixture[offset:offset + 16] = encrypt(key, format_key)
                struct.pack_into(">H", fixture, 0x84, 1)
                with patch.object(MEDIA, "_OPENSSL", openssl):
                    extracted = MEDIA.read_title_resource(self.disc(executable=fixture), "4D53085B")
                self.assertEqual(extracted, resource[:4] + bytes(16) + resource[4:])

    @unittest.skipUnless(SYSTEM_BSDTAR, "requires the system bsdtar LZX decoder")
    def test_reads_lzx_title_resource_across_frames_and_xex_blocks(self):
        resource = b"XDBF validated artwork across an LZX frame boundary"
        fixture = xex_with_lzx_title_resource(resource)
        with patch.object(MEDIA, "_BSDTAR", SYSTEM_BSDTAR):
            self.assertEqual(MEDIA.read_title_resource(self.write(fixture), "4D53085B"), resource)
            self.assertEqual(MEDIA.read_title_resource(self.disc(executable=fixture), "4D53085B"), resource)

    def test_rejects_corrupt_lzx_block_before_running_decoder(self):
        fixture = xex_with_lzx_title_resource(b"XDBF tested title resource")
        fixture[-3] ^= 1
        with patch.object(MEDIA.subprocess, "run") as decoder:
            with self.assertRaisesRegex(ValueError, "LZX block checksum mismatch"):
                MEDIA.read_title_resource(self.write(fixture), "4D53085B")
            decoder.assert_not_called()

    def test_title_resource_rejects_wrong_title_invalid_ranges_and_unsupported_compression(self):
        resource = b"XDBF for the verified title"
        plain = xex_with_title_resource(resource)
        with self.assertRaises(ValueError):
            MEDIA.read_title_resource(self.write(plain), "454109C9")
        struct.pack_into(">I", plain, 0x70, 0xFFFFFFFF)
        with self.assertRaises(ValueError):
            MEDIA.read_title_resource(self.write(plain), "4D53085B")
        self.assertIsNone(MEDIA.read_title_resource(
            self.write(xex_with_title_resource(resource, compression=3)), "4D53085B",
        ))

    def test_reads_root_default_xex_from_xdvdfs_tree(self):
        self.assertEqual(MEDIA.read_title_id(self.disc()), "454109C9")

    def test_reads_xdvdfs_at_nonzero_partition_offset(self):
        path = self.disc(partition=0x20600)
        self.assertEqual(MEDIA.read_title_id(path), "454109C9")

    def test_xex_title_id_and_optional_table_must_be_valid(self):
        duplicate_info = xex(count=2)
        struct.pack_into(">II", duplicate_info, 32, 0x00040006, 0x30)
        no_info = xex()
        struct.pack_into(">I", no_info, 24, 0x00040310)
        cases = {
            "empty": b"",
            "short executable": xex()[:40],
            "unreasonable table": xex(count=0xFFFFFFFF),
            "overlapping table": xex(info_offset=24),
            "out-of-file execution info": xex(info_offset=0x78),
            "duplicate execution info": duplicate_info,
            "missing execution info": no_info,
            "zero title ID": xex(title=0),
            "invalid title ID": xex(title=0xFFFFFFFF),
        }
        for label, data in cases.items():
            with self.subTest(label=label), self.assertRaises(ValueError):
                MEDIA.read_title_id(self.write(data))

    def test_stfs_reads_boot_executable_for_all_signatures_and_fragmented_blocks(self):
        resource = b"XDBF STFS image data"
        executable = xex_with_title_resource(resource, resource_offset=4080)
        for magic in (b"LIVE", b"CON ", b"PIRS"):
            with self.subTest(magic=magic):
                fixture = stfs(executable, magic=magic, fragmented=True, read_only=magic != b"CON ",
                               secondary=magic == b"CON ", first_group_boundary=True)
                path = self.write(fixture)
                self.assertEqual(MEDIA.read_media_info(path), {
                    "titleId": "4D53085B", "media": "Xbox 360 STFS package",
                })
                self.assertEqual(MEDIA.read_title_resource(path, "4D53085B"), resource)
        cyclic = stfs(executable, fragmented=True, cycle=True)
        with self.assertRaisesRegex(ValueError, "cyclic STFS"):
            MEDIA.read_title_id(self.write(cyclic))

    def test_svod_reads_single_file_enhanced_and_xsf_with_verified_fragments(self):
        resource = b"XDBF Games on Demand data"
        executable = xex_with_title_resource(resource)
        for layout in ("single", "enhanced", "xsf"):
            with self.subTest(layout=layout):
                header, data = svod(executable, layout=layout)
                path = self.write(header, layout)
                if data is not None:
                    folder = self.root / (layout + ".data")
                    folder.mkdir()
                    (folder / "Data0000").write_bytes(data)
                    (folder / "Data0001").write_bytes(bytes(2048))
                self.assertEqual(MEDIA.read_media_info(path), {
                    "titleId": "4D53085B", "media": "Xbox 360 Games on Demand",
                })
                self.assertEqual(MEDIA.read_title_resource(path, "4D53085B"), resource)
                if data is not None:
                    (folder / "Data0000").unlink()
                    with self.assertRaises(ValueError):
                        MEDIA.read_title_id(path)

    def test_zarchive_reads_file_across_blocks_from_end_signature(self):
        resource = b"XDBF ZArchive icon data"
        data = zar(xex_with_title_resource(resource))
        path = self.write(data, "disc.zar")
        self.assertEqual(MEDIA.read_media_info(path), {
            "titleId": "4D53085B", "media": "Xbox 360 ZArchive",
        })
        self.assertEqual(MEDIA.read_title_resource(path, "4D53085B"), resource)
        broken = data[:-16] + bytes(8) + data[-8:]
        with self.assertRaisesRegex(ValueError, "Invalid ZArchive footer"):
            MEDIA.read_title_id(self.write(broken, "broken.zar"))

    @unittest.skipUnless(Path("/usr/lib/libzstd.so.1").is_file(), "requires SteamOS Zstandard")
    def test_zarchive_decompresses_independent_zstandard_blocks(self):
        import ctypes

        library = ctypes.CDLL("/usr/lib/libzstd.so.1")
        library.ZSTD_compress.argtypes = (
            ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_int,
        )
        library.ZSTD_compress.restype = ctypes.c_size_t

        def compress(block):
            output = ctypes.create_string_buffer(len(block) + 256)
            size = library.ZSTD_compress(output, len(output), block, len(block), 1)
            self.assertLess(size, len(block))
            return output.raw[:size]

        resource = b"XDBF across independent compressed blocks"
        data = zar(xex_with_title_resource(resource), compress=compress)
        self.assertEqual(MEDIA.read_title_resource(self.write(data), "4D53085B"), resource)

    def test_reads_title_named_pe_resource_and_legacy_xex_headers(self):
        resource = b"XDBF resource present only in the PE section table"
        executable = xex_with_title_resource(resource, resource_offset=0x200)
        struct.pack_into(">I", executable, 32, 0x901)
        for magic in (b"XEX2", b"XEX1", b"XEX%"):
            with self.subTest(magic=magic):
                executable[:4] = magic
                image = memoryview(executable)[0x280:]
                image[:2] = b"MZ"
                struct.pack_into("<I", image, 0x3C, 0x80)
                struct.pack_into("<4sHH", image, 0x80, b"PE\0\0", 0x1F2, 1)
                struct.pack_into("<8sIIII", image, 0x98, b"4D53085B", len(resource), 0x200, len(resource), 0x200)
                self.assertEqual(MEDIA.read_title_resource(self.write(executable), "4D53085B"), resource)
                image[0x98:0xA0] = b"4D5307D5"
                self.assertIsNone(MEDIA.read_title_resource(self.write(executable), "4D53085B"))


    def test_malformed_stfs_is_not_identified_from_package_header(self):
        for prefix in (b"CON ", b"LIVE", b"PIRS"):
            with self.subTest(prefix=prefix), self.assertRaises(ValueError):
                MEDIA.read_title_id(self.write(prefix + bytes(0x360) + xex()))

    def test_rejects_bad_or_ambiguous_root_entries(self):
        ambiguous = bytearray(64)
        entry(ambiguous, 0, b"default.xex", right=8)
        entry(ambiguous, 32, b"DEFAULT.XEX")
        loop = bytearray(64)
        entry(loop, 0, b"other.exe", right=8)
        entry(loop, 32, b"default.xex", right=8)
        cases = {
            "outside directory": (b"file.xex", {"right": 16}),
            "file outside image": (b"default.xex", {"sector": 100}),
            "too-short executable region": (b"default.xex", {"size": 40}),
            "directory masquerading as file": (b"default.xex", {"flags": 0x10}),
            "other executable": (b"other.xex", {}),
        }
        for label, (name, options) in cases.items():
            root = bytearray(64)
            entry(root, 0, name, **options)
            with self.subTest(label=label), self.assertRaises(ValueError):
                MEDIA.read_title_id(self.disc(root=root))
        for root in (ambiguous, loop):
            with self.assertRaises(ValueError):
                MEDIA.read_title_id(self.disc(root=root))

    def test_rejects_alias_and_directory_paths(self):
        path = self.write(xex(), "default.xex")
        subfolder = self.root / "sub"
        subfolder.mkdir()
        for unsuitable in (Path("default.xex"), self.root, subfolder / ".." / path.name):
            with self.subTest(path=unsuitable), self.assertRaises(ValueError):
                MEDIA.read_title_id(unsuitable)

    def test_detects_file_mutation_after_read(self):
        path = self.write(xex(), "default.xex")
        read = MEDIA._read_xex

        def truncate_after_read(*args):
            title_id = read(*args)
            with path.open("ab") as stream:
                stream.write(b"\0")
            return title_id

        with patch.object(MEDIA, "_read_xex", side_effect=truncate_after_read):
            with self.assertRaisesRegex(ValueError, "changed while reading"):
                MEDIA.read_title_id(path)

    @unittest.skipUnless(os.name == "posix", "requires open-file replacement")
    def test_detects_path_replacement_after_read(self):
        path = self.write(xex(), "default.xex")
        replacement = self.write(xex(0x454109C9), "replacement.xex")
        read = MEDIA._read_xex

        def replace_after_read(*args):
            title_id = read(*args)
            replacement.replace(path)
            return title_id

        with patch.object(MEDIA, "_read_xex", side_effect=replace_after_read):
            with self.assertRaisesRegex(ValueError, "changed while reading"):
                MEDIA.read_title_id(path)

    @unittest.skipUnless(os.name == "posix", "requires symlink and FIFO support")
    def test_does_not_follow_symlinks_or_read_fifos(self):
        game = self.write(xex(), "default.xex")
        alias = self.root / "alias.xex"
        alias.symlink_to(game)
        pipe = self.root / "fake.xex"
        os.mkfifo(pipe)
        for path in (alias, pipe):
            with self.subTest(path=path), self.assertRaises(ValueError):
                MEDIA.read_title_id(path)


if __name__ == "__main__":
    unittest.main()
