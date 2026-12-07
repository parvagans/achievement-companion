"""Bounded, read-only reader for Xenia Canary per-title XDBF/GPD files."""

from __future__ import annotations

import base64
import re
import runpy
import struct
import zlib
from collections.abc import Callable
from pathlib import Path
from time import monotonic


_HEADER = struct.Struct(">4sIIIII")
_ENTRY = struct.Struct(">HQII")
_ACHIEVEMENT = struct.Struct(">IIIIIQ")
_FREE_ENTRY_BYTES = 8
_XDBF_VERSION = 0x10000
_TITLE_METADATA_ID = 0x8000
_SYNC_IDS = frozenset((0x100000000, 0x200000000))
_ACHIEVEMENT_SECTION = 1
_IMAGE_SECTION = 2
_DASHBOARD_TITLE_SECTION = 4
_STRING_SECTION = 5
_SHOW_UNACHIEVED = 0x8
_ACHIEVED = 0x20000
_UNIX_EPOCH_FILETIME = 116444736000000000
_TICKS_PER_SECOND = 10_000_000
_MAX_UNLOCKED_AT = 4102444800  # 2100-01-01, consistent with local RPCS3 time bounds.
_MAX_GPD_BYTES = 16 * 1024 * 1024
_MAX_TABLE_ENTRIES = 32768
_MAX_ACHIEVEMENTS = 1000
_MAX_TEXT_BYTES = 16 * 1024
_MAX_ICON_BYTES = 96 * 1024
_MAX_ICON_SOURCE_BYTES = 1280 * 1024
_ARTWORK_PROCESSING_SECONDS = 2
# Keep the total artwork budget in sync with the Xenia frontend projection.
_MAX_ALL_ICON_BYTES = 2 * 1024 * 1024
_MAX_ICON_DIMENSION = 512
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def _entries(data: bytes) -> dict[tuple[int, int], memoryview]:
  if not _HEADER.size <= len(data) <= _MAX_GPD_BYTES:
    raise ValueError("Invalid Xenia GPD size")
  magic, version, capacity, used, free_capacity, free_used = _HEADER.unpack_from(data)
  if (
    magic != b"XDBF"
    or version != _XDBF_VERSION
    or not used <= capacity <= _MAX_TABLE_ENTRIES
    or not free_used <= free_capacity <= _MAX_TABLE_ENTRIES
  ):
    raise ValueError("Invalid Xenia GPD header")
  # XDBF offsets are relative to the end of both allocated tables, not the
  # number of entries currently in use.
  data_start = _HEADER.size + capacity * _ENTRY.size + free_capacity * _FREE_ENTRY_BYTES
  if data_start > len(data):
    raise ValueError("Truncated Xenia GPD tables")

  view = memoryview(data)
  entries: dict[tuple[int, int], memoryview] = {}
  ranges: list[tuple[int, int]] = []
  for index in range(used):
    namespace, entry_id, offset, size = _ENTRY.unpack_from(data, _HEADER.size + index * _ENTRY.size)
    key = (namespace, entry_id)
    first = data_start + offset
    last = first + size
    if last > len(data) or key in entries:
      raise ValueError("Invalid Xenia GPD entry")
    entries[key] = view[first:last]
    if size:
      ranges.append((first, last))

  end = data_start
  for first, last in sorted(ranges):
    if first < end:
      raise ValueError("Overlapping Xenia GPD entries")
    end = last
  return entries


def _strings(data: memoryview, count: int) -> list[str]:
  if len(data) > _MAX_TEXT_BYTES or len(data) % 2:
    raise ValueError("Invalid Xenia GPD text length")
  result = []
  start = 0
  for offset in range(0, len(data), 2):
    if data[offset] or data[offset + 1]:
      continue
    result.append(data[start:offset].tobytes().decode("utf-16-be"))
    if len(result) == count:
      return result
    start = offset + 2
  raise ValueError("Missing Xenia GPD text terminator")


def _png_ok(data: memoryview) -> bool:
  if len(data) < 45 or data[:8] != _PNG_SIGNATURE or data[12:16] != b"IHDR":
    return False
  size, width, height = struct.unpack_from(">I4xII", data, 8)
  if size != 13 or width < 1 or height < 1 or max(width, height) > _MAX_ICON_DIMENSION:
    return False

  offset = 8
  has_data = False
  while offset + 12 <= len(data):
    size = struct.unpack_from(">I", data, offset)[0]
    start = offset + 4
    end = start + 4 + size
    if end + 4 > len(data):
      return False
    chunk_type = data[start:start + 4]
    if zlib.crc32(data[start:end]) != struct.unpack_from(">I", data, end)[0]:
      return False
    offset = end + 4
    if chunk_type == b"IDAT":
      has_data = True
    if chunk_type == b"IEND":
      return size == 0 and has_data and offset == len(data)
  return False


def _title_entries(data: bytes, expected_title_id: str) -> tuple[str, dict[tuple[int, int], memoryview]]:
  title_id = expected_title_id.upper() if isinstance(expected_title_id, str) else ""
  if re.fullmatch(r"[0-9A-F]{8}", title_id) is None or title_id in ("00000000", "FFFE07D1"):
    raise ValueError("Invalid Xenia game title ID")
  entries = _entries(data)
  if any(section == _DASHBOARD_TITLE_SECTION for section, _ in entries):
    raise ValueError("A dashboard GPD cannot be used as a game's GPD")

  return title_id, entries


def _game_name(entries: dict[tuple[int, int], memoryview]) -> str:
  name = entries.get((_STRING_SECTION, _TITLE_METADATA_ID))
  return "" if name is None else _strings(name, 1)[0].strip()[:256]


def parse_gpd_game_info(data: bytes, *, expected_title_id: str) -> dict[str, str]:
  """Read the title name and dashboard icon stored by Xenia after initialization."""
  _, entries = _title_entries(data, expected_title_id)
  metadata = {}
  try:
    title = _game_name(entries)
  except ValueError:
    title = ""
  if title:
    metadata["title"] = title
  icon = entries.get((_IMAGE_SECTION, _TITLE_METADATA_ID))
  if icon is not None and len(icon) <= _MAX_ICON_BYTES and _png_ok(icon):
    metadata["artwork"] = "data:image/png;base64," + base64.b64encode(icon).decode("ascii")
    metadata["artworkType"] = "icon"
  return metadata


def read_spa_images(data: bytes, image_ids: set[int]) -> dict[int, memoryview]:
  """Select artwork from the verified title's embedded XDBF resource."""
  entries = _entries(data)
  return {image_id: entry for (section, image_id), entry in entries.items()
          if section == _IMAGE_SECTION and image_id != _TITLE_METADATA_ID and image_id in image_ids}


def _load_thumbnail_codec() -> Callable[[bytes, int], bytes | None] | None:
  try:
    module = runpy.run_path(str(Path(__file__).resolve().parents[1] / "py_modules/backend/ac_trophy_artwork.py"))
    codec = module["PngThumbnailer"]()
    return lambda image, limit: module["thumbnail"](codec, image, limit)
  except (ImportError, OSError):
    return None


def _attach_achievement_icons(
    targets: list[tuple[dict, int]], entries: dict[tuple[int, int], memoryview],
    read_missing_icons: Callable[[set[int]], dict[int, memoryview]] | None,
) -> None:
  if not targets:
    return

  remaining = _MAX_ALL_ICON_BYTES
  fair_limit = min(_MAX_ICON_BYTES, remaining // len(targets))
  deadline = monotonic() + _ARTWORK_PROCESSING_SECONDS
  thumbnail = None
  codec_checked = False

  def attach(row: dict, image: memoryview | None) -> bool:
    nonlocal remaining, thumbnail, codec_checked
    if image is None or len(image) > _MAX_ICON_SOURCE_BYTES or not _png_ok(image):
      return False
    limit = min(fair_limit, remaining)
    selected = image
    if len(image) > limit and limit >= 128 and monotonic() < deadline:
      if not codec_checked:
        thumbnail = _load_thumbnail_codec()
        codec_checked = True
      if thumbnail is not None:
        try:
          compact = thumbnail(bytes(image), limit)
        except (OSError, ValueError):
          return False
        if not compact:
          return False
        selected = compact
    # When resizing is unavailable, preserve any original that still fits.
    if not 0 < len(selected) <= min(_MAX_ICON_BYTES, remaining):
      return False
    row["iconUrl"] = "data:image/png;base64," + base64.b64encode(selected).decode("ascii")
    remaining -= len(selected)
    return True

  missing = [(row, image_id) for row, image_id in targets if not attach(row, entries.get((_IMAGE_SECTION, image_id)))]
  if read_missing_icons is None or not missing or remaining < 45:
    return
  embedded = read_missing_icons({image_id for _, image_id in missing})
  for row, image_id in missing:
    attach(row, embedded.get(image_id))


def parse_gpd(
    data: bytes, *, expected_title_id: str,
    read_missing_icons: Callable[[set[int]], dict[int, memoryview]] | None = None,
    include_artwork: bool = True,
    include_hidden_details: bool = False,
) -> dict:
  """Read a verified title's GPD; the caller matches the outer GPD filename."""
  title_id, entries = _title_entries(data, expected_title_id)
  # The title ID is only in the filename, so this display field never
  # participates in shortcut matching.
  title = _game_name(entries) or title_id
  achievements = []
  artwork_targets = []
  for (section, entry_id), record in entries.items():
    if section != _ACHIEVEMENT_SECTION or entry_id in _SYNC_IDS:
      continue
    if len(record) < _ACHIEVEMENT.size or len(achievements) >= _MAX_ACHIEVEMENTS:
      raise ValueError("Invalid Xenia achievement record count or size")
    record_size, achievement_id, image_id, gamerscore, flags, filetime = _ACHIEVEMENT.unpack_from(record)
    if record_size != _ACHIEVEMENT.size or achievement_id != entry_id:
      raise ValueError("Mismatched Xenia achievement record")
    name, earned_description, locked_description = _strings(record[_ACHIEVEMENT.size:], 3)
    unlocked = bool(flags & _ACHIEVED)
    hidden = not bool(flags & _SHOW_UNACHIEVED)
    secret = hidden and not unlocked
    row = {
      "id": achievement_id,
      "title": "Secret Achievement" if secret else name[:256],
      "description": "" if secret else (earned_description if unlocked else locked_description)[:1024],
      "gamerscore": gamerscore,
      "hidden": hidden,
      "unlocked": unlocked,
    }
    if secret and include_hidden_details and name.strip():
      row["hiddenDetails"] = {"title": name[:256], "description": (locked_description or earned_description)[:1024]}
    if unlocked and filetime >= _UNIX_EPOCH_FILETIME:
      timestamp = (filetime - _UNIX_EPOCH_FILETIME) // _TICKS_PER_SECOND
      if timestamp <= _MAX_UNLOCKED_AT:
        row["unlockedAt"] = timestamp
    if include_artwork and (not secret or "hiddenDetails" in row) and image_id != _TITLE_METADATA_ID:
      artwork_targets.append((row, image_id))
    achievements.append(row)

  if artwork_targets:
    _attach_achievement_icons(artwork_targets, entries, read_missing_icons)
  return {"title": title, "achievements": achievements}
