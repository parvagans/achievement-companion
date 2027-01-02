"""Read a Type 2 AppImage's update hint and root desktop names without running it."""
from __future__ import annotations

import struct
import zlib


def _read(stream, offset, length):
  if offset < 0 or offset > 2**63 - 1 or not 0 <= length <= 65536:
    raise ValueError("metadata bounds")
  stream.seek(offset)
  data = stream.read(length)
  if len(data) != length:
    raise ValueError("short metadata")
  return data


def _runtime(stream):
  # ELF64 little-endian. The filesystem follows the runtime's final section
  # or its section table, whichever ends later.
  header = _read(stream, 0, 64)
  if header[:6] != b"\x7fELF\x02\x01" or header[8:11] != b"AI\x02":
    raise ValueError("not a Type 2 AppImage")
  table, stride, count, strings = struct.unpack_from("<Q10xHHH", header, 40)
  if stride != 64 or not 0 < count <= 256 or strings >= count:
    raise ValueError("section table")
  sections = _read(stream, table, count * stride)
  start, length = struct.unpack_from("<QQ", sections, (count - 1) * stride + 24)
  offset = max(table + len(sections), start + length)
  start, length = struct.unpack_from("<QQ", sections, strings * stride + 24)
  names = _read(stream, start, length)
  for index in range(0, len(sections), stride):
    name, start, length = struct.unpack_from("<I20xQQ", sections, index)
    if names[name:name+10] == b".upd_info\0" and 0 < length <= 4096:
      return offset, _read(stream, start, length).split(b"\0", 1)[0].decode("ascii", "ignore")
  return offset, ""


def _block(stream, position, compression):
  # SquashFS v4 metadata blocks hold at most 8 KiB uncompressed.
  tag, = struct.unpack("<H", _read(stream, position, 2))
  length = tag & 0x7fff
  if not 0 < length <= 8192:
    raise ValueError("metadata size")
  data = _read(stream, position + 2, length)
  if not tag & 0x8000:
    if compression == 1:
      decoder = zlib.decompressobj()
      data = decoder.decompress(data, 8193)
    elif compression == 4:
      import lzma
      decoder = lzma.LZMADecompressor(memlimit=32 * 1024**2)
      try:
        data = decoder.decompress(data, max_length=8193)
      except lzma.LZMAError as exc:
        raise ValueError("invalid xz block") from exc
    else:
      raise ValueError("unsupported compression")
    if not decoder.eof or len(data) > 8192:
      raise ValueError("invalid metadata")
  return data


def _desktop_names(stream, offset):
  # Only examine the root listing. Never mount, extract or follow links.
  header = _read(stream, offset, 96)
  if header[:4] != b"hsqs" or header[28:32] != b"\x04\x00\x00\x00":
    return []
  compression, = struct.unpack_from("<H", header, 20)
  root, = struct.unpack_from("<Q", header, 32)
  inodes, directories = struct.unpack_from("<QQ", header, 64)
  inode = _block(stream, offset + inodes + (root >> 16), compression)
  index = root & 0xffff
  kind, = struct.unpack_from("<H", inode, index)
  if kind == 1:
    start, size, pos = struct.unpack_from("<I4xHH", inode, index + 16)
  elif kind == 8:
    size, start, pos = struct.unpack_from("<II6xH", inode, index + 20)
  else:
    return []
  directory = _block(stream, offset + directories + start, compression)
  end = pos + size - 3
  if size < 3 or end > len(directory):
    return []
  result = []
  while pos < end:
    count, = struct.unpack_from("<I", directory, pos)
    pos += 12
    if count >= 256:
      return []
    for _ in range(count + 1):
      length, = struct.unpack_from("<H", directory, pos + 6)
      pos += 8
      if length > 255 or pos + length >= end:
        return []
      name = directory[pos:pos + length + 1]
      if name.lower().endswith(b".desktop"):
        result.append(name[:-8].decode("utf-8", "replace"))
      pos += length + 1
  return result


def appimage_metadata(stream):
  try:
    offset, update = _runtime(stream)
  except (OSError, ValueError, struct.error):
    return "", []
  try:
    return update, _desktop_names(stream, offset)
  except (ImportError, OSError, ValueError, struct.error, zlib.error):
    return update, []
