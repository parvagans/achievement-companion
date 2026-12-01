"""Bounded PNG thumbnails for local emulator trophy artwork."""

from __future__ import annotations

import ctypes
import math
import struct


_PNG_HEADER = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR"
_RGBA = 0x03


class _PngImage(ctypes.Structure):
  # png_image in libpng 1.6, with PNG_IMAGE_VERSION = 1.
  _fields_ = [
    ("opaque", ctypes.c_void_p),
    ("version", ctypes.c_uint32),
    ("width", ctypes.c_uint32),
    ("height", ctypes.c_uint32),
    ("format", ctypes.c_uint32),
    ("flags", ctypes.c_uint32),
    ("colormap_entries", ctypes.c_uint32),
    ("warning_or_error", ctypes.c_uint32),
    ("message", ctypes.c_char * 64),
  ]


class PngThumbnailer:
  def __init__(self):
    self.library = ctypes.CDLL("libpng16.so.16")
    image = ctypes.POINTER(_PngImage)
    pointer = ctypes.c_void_p
    size = ctypes.c_size_t
    result = ctypes.c_int
    for name, returns, args in (
      ("png_image_begin_read_from_memory", result, [image, pointer, size]),
      ("png_image_finish_read", result, [image, pointer, pointer, ctypes.c_int32, pointer]),
      ("png_image_write_to_memory", result, [image, pointer, ctypes.POINTER(size), result, pointer, ctypes.c_int32, pointer]),
      ("png_image_free", None, [image]),
    ):
      function = getattr(self.library, name)
      function.argtypes = args
      function.restype = returns

  def decode(self, raw: bytes) -> tuple[bytes, int, int]:
    if len(raw) < 33 or not raw.startswith(_PNG_HEADER):
      raise ValueError("Invalid PNG header.")
    width, height = struct.unpack_from(">II", raw, 16)
    if not (1 <= width <= 512 and 1 <= height <= 512):
      raise ValueError("Invalid PNG dimensions.")
    image = _PngImage(version=1)
    try:
      if not self.library.png_image_begin_read_from_memory(ctypes.byref(image), raw, len(raw)):
        raise ValueError("Unreadable PNG.")
      if (image.width, image.height) != (width, height):
        raise ValueError("Inconsistent PNG dimensions.")
      image.format = _RGBA
      pixels = ctypes.create_string_buffer(width * height * 4)
      if not self.library.png_image_finish_read(ctypes.byref(image), None, pixels, 0, None):
        raise ValueError("Malformed PNG.")
      return pixels.raw, width, height
    finally:
      self.library.png_image_free(ctypes.byref(image))

  def encode(self, pixels: bytes, width: int, height: int, limit: int) -> bytes | None:
    image = _PngImage(version=1, width=width, height=height, format=_RGBA)
    size = ctypes.c_size_t(limit)
    output = ctypes.create_string_buffer(limit)
    try:
      if not self.library.png_image_write_to_memory(
        ctypes.byref(image), output, ctypes.byref(size), 0, pixels, 0, None
      ):
        return None
      if not 0 < size.value <= limit:
        return None
      return output.raw[:size.value]
    finally:
      self.library.png_image_free(ctypes.byref(image))


def _axis(source: int, target: int) -> list[tuple[int, int, int]]:
  result = []
  for pixel in range(target):
    position = (pixel * 2 + 1) * source / (2 * target) - 0.5
    start = int(position)
    result.append((start, min(start + 1, source - 1), round((position - start) * 256)))
  return result


def _resize(pixels: bytes, width: int, height: int, target_width: int, target_height: int) -> bytes:
  if (width, height) == (target_width, target_height):
    return pixels
  output = bytearray(target_width * target_height * 4)
  columns = _axis(width, target_width)
  dest = 0
  for top, bottom, y in _axis(height, target_height):
    top *= width * 4
    bottom *= width * 4
    for left, right, x in columns:
      # Weight color by alpha to preserve transparent icon edges.
      a, b = top + left * 4, top + right * 4
      c, d = bottom + left * 4, bottom + right * 4
      wa = (256 - x) * (256 - y) * pixels[a + 3]
      wb = x * (256 - y) * pixels[b + 3]
      wc = (256 - x) * y * pixels[c + 3]
      wd = x * y * pixels[d + 3]
      alpha = wa + wb + wc + wd
      if alpha:
        for channel in range(3):
          color = wa * pixels[a + channel] + wb * pixels[b + channel]
          color += wc * pixels[c + channel] + wd * pixels[d + channel]
          output[dest + channel] = (color + alpha // 2) // alpha
        output[dest + 3] = (alpha + 32768) // 65536
      dest += 4
  return bytes(output)


def thumbnail(codec: PngThumbnailer, raw: bytes, limit: int) -> bytes | None:
  pixels, width, height = codec.decode(raw)
  long_side = max(width, height)
  max_pixels = max((limit - 128) // 4, 1)
  scale = min(1.0, 96 / long_side, math.sqrt(max_pixels / (width * height)))
  side = max(1, int(long_side * scale))
  while True:
    w = max(1, round(width * side / long_side))
    h = max(1, round(height * side / long_side))
    thumbnail = codec.encode(_resize(pixels, width, height, w, h), w, h, limit)
    if thumbnail is not None or side == 1:
      return thumbnail
    side = max(1, side * 3 // 4)
