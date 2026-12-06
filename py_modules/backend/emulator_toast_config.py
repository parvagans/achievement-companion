"""Reversible edits to the effective popup setting of a verified emulator shortcut."""
from __future__ import annotations

import json
import configparser
import os
import re
import stat
import tempfile
import threading
import tomllib
from pathlib import Path

from .emulator_storage import is_local_emulator_storage
from .storage import write_json_file


_MAX_CONFIG_BYTES = 2 * 1024 * 1024
_MAX_EDITS = 128
_JSON_KEYS = {"shadps4": "trophy_popup_disabled", "shadps4-notifications": "notification_popup_disabled"}
_SHADPS4_COMPAT = "shadps4-compat"
_SHARED_PS4_KINDS = ("shadps4-notifications", _SHADPS4_COMPAT)
_PCSX2_KEYS = ("notifications", "unlocksound")
_CONFIG_NAMES = {
  "rpcs3": re.compile(r"(?:config(?:_[A-Z]{4}\d{5})?|[^/]+)\.yml"),
  "shadps4": re.compile(r"(?:config|CUSA\d{5})\.json"),
  "shadps4-notifications": re.compile(r"(?:config|CUSA\d{5})\.json"),
  _SHADPS4_COMPAT: re.compile(r"(?:config|CUSA\d{5})\.json"),
  "xenia": re.compile(r"[^/]+\.toml", re.I),
  "pcsx2": re.compile(r"PCSX2\.ini"),
}


def _read_config(path: Path, home: Path, kind: str) -> tuple[bytes, os.stat_result]:
  if (kind not in _CONFIG_NAMES or not _CONFIG_NAMES[kind].fullmatch(path.name)
      or not is_local_emulator_storage(path, home) or path.resolve(strict=True) != path):
    raise ValueError("Unverified emulator config path.")
  flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
  with os.fdopen(os.open(path, flags), "rb") as stream:
    info = os.fstat(stream.fileno())
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
        or info.st_uid != home.stat().st_uid or info.st_size > _MAX_CONFIG_BYTES):
      raise ValueError("Unsupported emulator config file.")
    data = stream.read(_MAX_CONFIG_BYTES + 1)
  if len(data) > _MAX_CONFIG_BYTES or _stamp(info) != _stamp(path.lstat()):
    raise ValueError("Emulator config changed while reading.")
  return data, info


def _stamp(info: os.stat_result) -> tuple:
  identity = (info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns)
  return identity if os.name == "nt" else (*identity, info.st_ctime_ns)


def _update_config(path: Path, data: bytes, previous: os.stat_result) -> None:
  with tempfile.NamedTemporaryFile("wb", dir=path.parent, delete=False) as stream:
    temporary = Path(stream.name)
    try:
      stream.write(data)
      stream.flush()
      os.fsync(stream.fileno())
      if hasattr(os, "fchown") and (os.geteuid() != previous.st_uid or os.getegid() != previous.st_gid):
        os.fchown(stream.fileno(), previous.st_uid, previous.st_gid)
      temporary.chmod(stat.S_IMODE(previous.st_mode))
      stream.close()
      if path.parent.resolve(strict=True) != path.parent or _stamp(path.lstat()) != _stamp(previous):
        raise ValueError("Emulator config changed during edit.")
      temporary.replace(path)
    finally:
      temporary.unlink(missing_ok=True)


def _setting(data: bytes, kind: str, replacement: bool | None) -> tuple[bool | None, bytes]:
  """Return the prior scalar and edited bytes, preserving unrelated settings."""
  text = data.decode("utf-8-sig")
  encoding = "utf-8-sig" if data.startswith(b"\xef\xbb\xbf") else "utf-8"
  if kind in _JSON_KEYS:
    doc = json.loads(text)
    general = doc.get("General") if isinstance(doc, dict) else None
    if not isinstance(general, dict):
      raise ValueError("Unsupported shadPS4 config.")
    key = _JSON_KEYS[kind]
    prior = general.get(key)
    if key in general and type(prior) is not bool:
      raise ValueError("Invalid shadPS4 notification setting.")
    if prior is replacement:
      return prior, data
    if replacement is None:
      del general[key]
    else:
      general[key] = replacement
    return prior, (json.dumps(doc, ensure_ascii=False, indent=2) + "\n").encode(encoding)

  if kind == "xenia":
    document = tomllib.loads(text)
    ui = document.get("UI")
    if not isinstance(ui, dict) or type(ui.get("show_achievement_notification")) is not bool:
      raise ValueError("Missing or unsupported Xenia popup setting.")
    section = re.compile(r"^\s*\[UI\]\s*(?:#.*)?$")
    boundary = re.compile(r"^\s*\[")
    field = re.compile(r"^(\s*show_achievement_notification\s*=\s*)(true|false)(\s*(?:#.*)?)$")
  else:
    section = re.compile(r"""^['"]?Miscellaneous['"]?\s*:\s*(?:#.*)?$""")
    boundary = re.compile(r"^\S")
    field = re.compile(r"""^( {2}['"]?Show trophy popups['"]?\s*:\s*)(true|false)(\s*(?:#.*)?)$""")
  lines = text.splitlines(keepends=True)
  inside = False
  matches = []
  section_count = 0
  for index, line in enumerate(lines):
    content = line.rstrip("\r\n")
    if section.fullmatch(content):
      inside = True
      section_count += 1
      continue
    if boundary.match(content) and not content.startswith("#"):
      inside = False
    if inside and (match := field.fullmatch(content)):
      matches.append((index, content, match))
    if kind == "rpcs3" and inside and re.match(r"^\s*<<\s*:", content):
      raise ValueError("Unsupported RPCS3 popup setting.")
  if section_count != 1 or len(matches) != 1 or replacement is None:
    raise ValueError("Missing or ambiguous emulator popup setting.")
  index, content, match = matches[0]
  prior = match[2] == "true"
  if prior is replacement:
    return prior, data
  value = "true" if replacement else "false"
  lines[index] = match[1] + value + match[3] + lines[index][len(content):]
  updated = "".join(lines)
  if kind == "xenia":
    ui["show_achievement_notification"] = replacement
    if tomllib.loads(updated) != document:
      raise ValueError("Xenia popup edit changed other settings.")
  return prior, updated.encode(encoding)


def _pcsx2_settings(data: bytes, desired: dict[str, bool | None], *, restore: bool = False) -> tuple[dict, bytes]:
  text = data.decode("utf-8-sig")
  encoding = "utf-8-sig" if data.startswith(b"\xef\xbb\xbf") else "utf-8"
  lines = text.splitlines(keepends=True)
  section = None
  end = len(lines)
  fields = {}
  for index, line in enumerate(lines):
    content = line.rstrip("\r\n")
    if re.match(r"^\s*\[", content):
      if section is not None:
        end = index
        break
      if re.fullmatch(r"\s*\[Achievements\]\s*", content):
        section = index
      continue
    if section is not None and (match := re.fullmatch(
      r"(\s*(Notifications|UnlockSound)\s*=\s*)(true|false)(\s*)", content, re.I,
    )):
      key = match[2].lower()
      if key in fields:
        raise ValueError("Duplicate PCSX2 popup setting.")
      fields[key] = (index, match, line[len(content):])
  if section is None:
    raise ValueError("Missing PCSX2 achievements section.")
  # Verify the line editor found each setting the INI parser would use.
  original = configparser.ConfigParser(interpolation=None, delimiters=("=",), strict=True)
  original.read_string(text)
  prior = {key: original.getboolean("Achievements", key, fallback=None) for key in _PCSX2_KEYS}
  insert = []
  for key, name in zip(_PCSX2_KEYS, ("Notifications", "UnlockSound"), strict=True):
    value = desired[key]
    if restore and prior[key] is not False:
      continue
    if prior[key] is value:
      continue
    if prior[key] is not None and key not in fields:
      raise ValueError("Unsupported PCSX2 popup setting.")
    if key in fields:
      index, match, newline = fields[key]
      lines[index] = "" if value is None else match[1] + str(value).lower() + match[4] + newline
    elif value is not None:
      insert.append(f"{name} = {str(value).lower()}")
    if value is None:
      original.remove_option("Achievements", key)
    else:
      original.set("Achievements", key, str(value).lower())
  if insert:
    newline = "\r\n" if "\r\n" in text else "\n"
    if not lines[end - 1].endswith(("\r", "\n")):
      lines[end - 1] += newline
    lines[end:end] = [line + newline for line in insert]
  edited = "".join(lines)
  check = configparser.ConfigParser(interpolation=None, delimiters=("=",), strict=True)
  check.read_string(edited)
  if check != original:
    raise ValueError("PCSX2 popup edit changed other settings.")
  return prior, edited.encode(encoding)


class EmulatorToastConfig:
  def __init__(self, path: Path) -> None:
    self.path = path
    self._lock = threading.Lock()

  def _read(self) -> dict:
    try:
      data = json.loads(self.path.read_text(encoding="utf-8"))
    except FileNotFoundError:
      return {}
    if not isinstance(data, dict) or len(data) > _MAX_EDITS:
      raise ValueError("Invalid emulator toast settings backup.")
    return data

  def disable(self, path: Path, kind: str, *, home: Path, allow_ps4_notifications: bool) -> str:
    home = home.resolve(strict=True)
    disabled = kind in _JSON_KEYS
    with self._lock:
      data, info = _read_config(path, home, kind)
      try:
        if kind == "pcsx2":
          prior, changed = _pcsx2_settings(data, dict.fromkeys(_PCSX2_KEYS, False))
        elif kind == _SHADPS4_COMPAT:
          legacy, changed = _setting(data, "shadps4", True)
          shared, changed = _setting(changed, "shadps4-notifications", True)
          prior = {"shadps4": legacy, "shadps4-notifications": shared}
        else:
          prior, changed = _setting(data, kind, disabled)
      except configparser.Error as cause:
        raise ValueError("Unsupported PCSX2 configuration.") from cause
      if changed == data:
        return "ready"
      if kind in _SHARED_PS4_KINDS and not allow_ps4_notifications:
        return "consent-required"
      records = self._read()
      key = str(path)
      existing = records.get(key)
      if len(records) >= _MAX_EDITS and existing is None:
        return "unavailable"
      if existing is not None:
        if kind != _SHADPS4_COMPAT or not isinstance(existing, dict) or legacy is not True:
          return "changed-by-user"
        if existing.get("kind") == "shadps4":
          # Keep the original value when an older AC build already muted trophies.
          original = existing.get("prior")
          if original is not None and type(original) is not bool:
            raise ValueError("Invalid shadPS4 popup settings backup.")
          prior["shadps4"] = original
        elif existing.get("kind") == _SHADPS4_COMPAT and shared is None:
          # Older emulator builds drop the new key when they save their config.
          prior = existing.get("prior")
        else:
          return "changed-by-user"
      records[key] = {"kind": kind, "prior": prior}
      write_json_file(self.path, records)
      try:
        _update_config(path, changed, info)
      except (OSError, ValueError):
        if existing is None:
          del records[key]
        else:
          records[key] = existing
        write_json_file(self.path, records)
        raise
      return "ready"

  def restore(self, *, home: Path, ps4_notifications_only: bool = False) -> bool:
    home = home.resolve(strict=True)
    with self._lock:
      records = self._read()
      pending = {}
      for filename, record in records.items():
        try:
          kind = record["kind"]
          prior = record["prior"]
          if not isinstance(kind, str):
            raise ValueError("Invalid emulator toast settings backup.")
          if ps4_notifications_only and kind not in _SHARED_PS4_KINDS:
            pending[filename] = record
            continue
          path = Path(filename)
          data, info = _read_config(path, home, kind)
          if kind == "pcsx2":
            if not isinstance(prior, dict) or set(prior) != set(_PCSX2_KEYS) or any(
              value is not None and type(value) is not bool for value in prior.values()
            ):
              raise ValueError("Invalid PCSX2 popup settings backup.")
            _, changed = _pcsx2_settings(data, prior, restore=True)
          elif kind == _SHADPS4_COMPAT:
            if not isinstance(prior, dict) or set(prior) != set(_JSON_KEYS) or any(
              value is not None and type(value) is not bool for value in prior.values()
            ):
              raise ValueError("Invalid shadPS4 popup settings backup.")
            changed = data
            for setting in (("shadps4-notifications",) if ps4_notifications_only else _JSON_KEYS):
              observed, updated = _setting(changed, setting, prior[setting])
              if observed is True:
                changed = updated
          else:
            if prior is not None and type(prior) is not bool:
              raise ValueError("Invalid emulator toast settings backup.")
            observed, changed = _setting(data, kind, prior)
            if observed is not (kind in _JSON_KEYS):
              continue
          if data != changed:
            _update_config(path, changed, info)
          if ps4_notifications_only and kind == _SHADPS4_COMPAT and prior["shadps4"] is not True:
            pending[filename] = {"kind": "shadps4", "prior": prior["shadps4"]}
        except FileNotFoundError:
          continue
        except (OSError, ValueError, TypeError, KeyError, configparser.Error):
          pending[filename] = record
      if records != pending:
        write_json_file(self.path, pending)
      return not pending or (ps4_notifications_only and not any(
        isinstance(record, dict) and record.get("kind") in _SHARED_PS4_KINDS for record in pending.values()
      ))
