"""ac-shadps4-trophies, Achievement Companion’s local shadPS4 trophy reader."""

from __future__ import annotations

import base64
import json
import os
import re
import runpy
import stat
import struct
import subprocess
import sys
from binascii import crc32
from pathlib import Path
from time import monotonic
from typing import Any, Callable


_SET_ID = re.compile(r"NPWR[0-9]{5}_[0-9]{2}\Z")
_GRADES = {"B": "bronze", "S": "silver", "G": "gold", "P": "platinum"}
_MAX_SET_COUNT = 8
_MAX_TROPHIES_PER_SET = 128
_MAX_XML_BYTES = 256 * 1024
_MAX_ICON_BYTES = 96 * 1024
_MAX_ICON_BYTES_TOTAL = 2 * 1024 * 1024
_MAX_ICON_SOURCE_BYTES = 1280 * 1024
_MAX_ICON_SOURCE_BYTES_TOTAL = 64 * 1024 * 1024
_ARTWORK_PROCESSING_SECONDS = 2
_MAX_RESPONSE_BYTES = 8 * 1024 * 1024
_MAX_UNLOCK_TIMESTAMP = 4_102_444_800
_SYSTEM_PYTHON = Path("/usr/bin/python3")
_PNG_PREFIX = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
_PNG_DATA_URI = "data:image/png;base64,"
_TROPHY_DOCTYPE = re.compile(r"""<!DOCTYPE\s+trophyconf\s+SYSTEM\s+(['"])trophyconf\.dtd\1\s*>""")


def _open_regular_path(path: Path) -> int:
  flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
  if os.open not in os.supports_dir_fd or not hasattr(os, "O_NOFOLLOW"):
    return os.open(path, flags)

  # Decky can run with elevated privileges. Open each component relative to
  # its parent handle so that changing an ancestor to a symlink cannot redirect the read.
  directory_flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
  directory = os.open(path.anchor, directory_flags)
  try:
    for part in path.parts[1:-1]:
      child = os.open(part, directory_flags, dir_fd=directory)
      os.close(directory)
      directory = child
    return os.open(path.name, flags, dir_fd=directory)
  finally:
    os.close(directory)


def _file_stamp(info: os.stat_result) -> tuple[int, int, int, int, int]:
  return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def read_shadps4_file(path: Path, max_bytes: int) -> bytes:
  """Read an unchanged, bounded regular file at a canonical local path."""
  if not path.is_absolute() or path.resolve(strict=True) != path:
    raise ValueError("shadPS4 file path is not canonical.")
  with os.fdopen(_open_regular_path(path), "rb") as stream:
    initial = os.fstat(stream.fileno())
    if not stat.S_ISREG(initial.st_mode) or initial.st_nlink != 1 or not 0 < initial.st_size <= max_bytes:
      raise ValueError("Unsupported shadPS4 file.")
    data = stream.read(max_bytes + 1)
    latest = _open_regular_path(path)
    try:
      current = os.fstat(latest)
    finally:
      os.close(latest)
    if (len(data) != initial.st_size or _file_stamp(current) != _file_stamp(initial)
        or _file_stamp(os.fstat(stream.fileno())) != _file_stamp(initial)):
      raise ValueError("shadPS4 file changed during the read.")
  return data


def _read_xml(path: Path, set_id: str) -> Any:
  from xml.etree import ElementTree

  xml = read_shadps4_file(path, _MAX_XML_BYTES).decode("utf-8-sig")
  xml = _TROPHY_DOCTYPE.sub("", xml, count=1)
  if re.search(r"<!\s*(?:DOCTYPE|ENTITY)\b", xml, re.IGNORECASE):
    raise ValueError("Unsupported shadPS4 trophy XML declaration.")
  try:
    root = ElementTree.fromstring(xml)
  except ElementTree.ParseError as error:
    raise ValueError("Malformed shadPS4 trophy XML.") from error
  identities = root.findall("npcommid")
  if root.tag != "trophyconf" or len(identities) != 1 or (identities[0].text or "").strip() != set_id:
    raise ValueError("shadPS4 trophy XML identity does not match the verified set.")
  return root


def _trophies_by_id(root: Any) -> dict[int, Any]:
  trophies = {}
  for trophy in root.findall("trophy"):
    value = trophy.get("id", "")
    if not re.fullmatch(r"[0-9]{1,3}", value):
      raise ValueError("Invalid shadPS4 trophy ID.")
    trophy_id = int(value)
    if trophy_id >= _MAX_TROPHIES_PER_SET or trophy_id in trophies:
      raise ValueError("Invalid or duplicate shadPS4 trophy ID.")
    trophies[trophy_id] = trophy
  if not trophies:
    raise ValueError("shadPS4 trophy set is empty.")
  return trophies


def _read_schema(directory: Path, set_id: str, language: int | None) -> Any:
  if language is not None:
    try:
      return _read_xml(directory / f"TROP_{language:02d}.XML", set_id)
    except FileNotFoundError:
      pass
  return _read_xml(directory / "TROP.XML", set_id)


def _text(node: Any, key: str, limit: int) -> str:
  value = (node.findtext(key) or "").strip()[:limit]
  return value.encode("utf-16-le")[:2 * limit].decode("utf-16-le", errors="ignore")


def _parse_boolean(value: str | None) -> bool:
  if value in ("true", "yes", "1"):
    return True
  if value in (None, "false", "no", "0"):
    return False
  raise ValueError("Unknown shadPS4 trophy flag.")


def _group_id(value: str) -> int | None:
  if value == "-1":
    return None
  if not re.fullmatch(r"[0-9]{1,3}", value):
    raise ValueError("Invalid shadPS4 trophy group ID.")
  return int(value)


def _read_groups(root: Any) -> dict[int, str]:
  groups = {}
  for node in root.findall("group"):
    key = _group_id(node.get("id", ""))
    if key is None:
      continue
    title = _text(node, "name", 256)
    if key in groups or not title:
      raise ValueError("Invalid shadPS4 trophy group metadata.")
    groups[key] = title
  return groups


def _png_is_valid(data: bytes) -> bool:
  if len(data) < 45 or not data.startswith(_PNG_PREFIX):
    return False
  width, height = struct.unpack_from(">II", data, 16)
  if not 0 < width <= 512 or not 0 < height <= 512:
    return False
  offset = 8
  has_pixels = False
  view = memoryview(data)
  while offset + 12 <= len(data):
    length, kind = struct.unpack_from(">I4s", data, offset)
    end = offset + 8 + length
    if end + 4 > len(data) or crc32(view[offset + 4:end]) != struct.unpack_from(">I", data, end)[0]:
      return False
    if kind == b"IDAT" and length > 0:
      has_pixels = True
    if kind == b"IEND":
      return has_pixels and length == 0 and end + 4 == len(data)
    offset = end + 4
  return False


class _ArtworkCompactionNeeded(Exception):
  def __init__(self, sets: list[dict[str, Any]]) -> None:
    self.sets = sets


def _load_thumbnail_codec() -> Callable[[bytes, int], bytes | None] | None:
  # This is only called by the bounded system Python reader.
  try:
    module = runpy.run_path(str(Path(__file__).with_name("ac_trophy_artwork.py")))
    codec = module["PngThumbnailer"]()
    return lambda image, limit: module["thumbnail"](codec, image, limit)
  except (ImportError, OSError):
    return None


def _attach_trophy_artwork(
  icons: list[tuple[dict[str, Any], Path]], *, compact: bool,
) -> bool:
  """Attach verified PNGs and report whether the system reader could recover more."""
  if not icons:
    return False
  remaining = _MAX_ICON_BYTES_TOTAL
  source_remaining = _MAX_ICON_SOURCE_BYTES_TOTAL
  # A busy collection still gets a fair share per visible trophy.
  fair_limit = min(_MAX_ICON_BYTES, max(128, remaining // len(icons)))
  thumbnail = None
  codec_checked = False
  deadline = monotonic() + _ARTWORK_PROCESSING_SECONDS if compact else 0
  needs_compaction = False
  for row, path in sorted(icons, key=lambda entry: not entry[0]["unlocked"]):
    limit = min(_MAX_ICON_BYTES, remaining)
    source_limit = min(_MAX_ICON_SOURCE_BYTES, source_remaining)
    if compact and min(limit, source_limit) < 45:
      break
    # On a slow system, keep providing normal-sized artwork and leave time
    # for the isolated reader to return the trophy model.
    can_compact = compact and monotonic() < deadline
    try:
      if not compact:
        info = path.lstat()
        if stat.S_ISREG(info.st_mode) and limit < info.st_size <= source_limit:
          needs_compaction = True
          continue
      icon = read_shadps4_file(path, source_limit if can_compact else limit)
    except (OSError, ValueError):
      continue
    source_remaining -= len(icon)
    if not _png_is_valid(icon):
      continue

    if can_compact and len(icon) > min(fair_limit, remaining):
      if not codec_checked:
        thumbnail = _load_thumbnail_codec()
        codec_checked = True
      if thumbnail is not None:
        try:
          icon = thumbnail(icon, min(fair_limit, remaining)) or b""
        except (OSError, ValueError):
          continue
    if 0 < len(icon) <= limit:
      row["iconUrl"] = _PNG_DATA_URI + base64.b64encode(icon).decode("ascii")
      remaining -= len(icon)
  return needs_compaction


def _read_trophy_sets(
  trophy_root: Path, user_trophy_root: Path, set_ids: tuple[str, ...], language: int | None,
  *, compact_artwork: bool = False, include_artwork: bool = True,
) -> list[dict[str, Any]]:
  sets = []
  icons_to_read = []
  for set_id in set_ids:
    set_root = trophy_root / set_id
    schema = _read_schema(set_root / "Xml", set_id, language)
    schema_by_id = _trophies_by_id(schema)
    # shadPS4 stores the complete trophyconf (including locked rows) for each
    # user, and copies only schema files to the shared trophy directory.
    progress = _read_xml(user_trophy_root / f"{set_id}.xml", set_id)
    progress_by_id = _trophies_by_id(progress)
    if schema_by_id.keys() != progress_by_id.keys():
      raise ValueError("shadPS4 trophy progress does not match the verified schema.")
    title = _text(schema, "title-name", 256)
    groups = _read_groups(schema)
    if not title:
      raise ValueError("Invalid shadPS4 trophy presentation metadata.")

    rows = []
    for trophy_id, definition in schema_by_id.items():
      record = progress_by_id[trophy_id]
      unlocked = _parse_boolean(record.get("unlockstate"))
      hidden = _parse_boolean(record.get("hidden")) or _parse_boolean(definition.get("hidden"))
      secret = hidden and not unlocked
      trophy_title = _text(definition, "name", 256)
      if not trophy_title and not secret:
        raise ValueError("shadPS4 trophy title is missing.")
      description = _text(definition, "detail", 1024)
      row = {
        "id": trophy_id,
        "title": "Hidden Trophy" if secret else trophy_title,
        "description": "" if secret else description,
        "grade": _GRADES.get(record.get("ttype", definition.get("ttype", "")), "unknown"),
        "hidden": hidden,
        "unlocked": unlocked,
      }
      if secret and trophy_title:
        row["hiddenDetails"] = {"title": trophy_title, "description": description}
      group = _group_id(record.get("gid", definition.get("gid", "-1")))
      if group is not None and group in groups:
        row["groupId"] = group
      timestamp = record.get("timestamp", "")
      if unlocked and re.fullmatch(r"[0-9]{1,10}", timestamp) and 0 < int(timestamp) <= _MAX_UNLOCK_TIMESTAMP:
        row["unlockedAt"] = int(timestamp)
      rows.append(row)
      if include_artwork and (not secret or "hiddenDetails" in row):
        icons_to_read.append((row, set_root / "Icons" / f"TROP{trophy_id:03d}.PNG"))

    sets.append({
      "setId": set_id,
      "title": title,
      "groups": [{"id": key, "title": name} for key, name in groups.items()],
      "trophies": rows,
    })

  needs_compaction = _attach_trophy_artwork(icons_to_read, compact=compact_artwork)
  if needs_compaction and sys.platform == "linux":
    raise _ArtworkCompactionNeeded(sets)
  return sets


def _validate_selection(set_ids: tuple[str, ...], language: int | None) -> None:
  if not 1 <= len(set_ids) <= _MAX_SET_COUNT or len(set(set_ids)) != len(set_ids):
    raise ValueError("Invalid shadPS4 trophy set selection.")
  if any(not _SET_ID.fullmatch(set_id) for set_id in set_ids):
    raise ValueError("Invalid shadPS4 trophy set ID.")
  if language is not None and not 0 <= language <= 30:
    raise ValueError("Invalid shadPS4 trophy language.")


def read_shadps4_trophy_sets(
  *, trophy_root: Path, user_trophy_root: Path, set_ids: tuple[str, ...], language: int | None = None,
  include_artwork: bool = True,
) -> list[dict[str, Any]]:
  """Read shadPS4's extracted trophies for the independently verified game and profile."""
  _validate_selection(set_ids, language)
  try:
    return _read_trophy_sets(trophy_root, user_trophy_root, set_ids, language, include_artwork=include_artwork)
  except _ArtworkCompactionNeeded as fallback:
    try:
      return _read_trophy_sets_with_system_python(trophy_root, user_trophy_root, set_ids, language)
    except (OSError, ValueError):
      return fallback.sets
  except ImportError:
    # Frozen Decky deployments can omit the stdlib XML extensions.
    return _read_trophy_sets_with_system_python(trophy_root, user_trophy_root, set_ids, language, include_artwork=include_artwork)


def _read_trophy_sets_with_system_python(
  trophy_root: Path, user_trophy_root: Path, set_ids: tuple[str, ...], language: int | None,
  *, include_artwork: bool = True,
) -> list[dict[str, Any]]:
  from .tls import sanitize_backend_runtime_environment

  interpreter = _SYSTEM_PYTHON.resolve(strict=True)
  if not interpreter.is_relative_to(_SYSTEM_PYTHON.parent.resolve(strict=True)):
    raise ValueError("Unexpected system Python path.")
  sanitize_backend_runtime_environment()
  try:
    result = subprocess.run(
      [
        str(interpreter), "-I", "-B", str(Path(__file__).resolve()), str(trophy_root),
        str(user_trophy_root), str(language) if language is not None else "-",
        *(() if include_artwork else ("--without-artwork",)), *set_ids,
      ],
      stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=False, timeout=4,
    )
  except subprocess.TimeoutExpired as error:
    raise ValueError("shadPS4 trophy reader timed out.") from error
  if result.returncode == 2:
    raise FileNotFoundError("shadPS4 has not initialized this user's trophy data.")
  if result.returncode != 0 or len(result.stdout) > _MAX_RESPONSE_BYTES:
    raise ValueError("shadPS4 trophy data could not be read.")
  return json.loads(result.stdout)


def _run_as_system_reader() -> int:
  if len(sys.argv) < 5:
    return 1
  try:
    trophy_root, user_trophy_root = map(Path, sys.argv[1:3])
    language = int(sys.argv[3]) if sys.argv[3] != "-" else None
    include_artwork = sys.argv[4] != "--without-artwork"
    set_ids = tuple(sys.argv[4:] if include_artwork else sys.argv[5:])
    _validate_selection(set_ids, language)
    result = _read_trophy_sets(trophy_root, user_trophy_root, set_ids, language, compact_artwork=True,
                              include_artwork=include_artwork)
    result_bytes = json.dumps(result, ensure_ascii=False).encode("utf-8")
    if len(result_bytes) > _MAX_RESPONSE_BYTES:
      return 1
    sys.stdout.buffer.write(result_bytes)
  except FileNotFoundError:
    return 2
  except (ImportError, OSError, ValueError):
    return 1
  return 0


if __name__ == "__main__":
  raise SystemExit(_run_as_system_reader())
