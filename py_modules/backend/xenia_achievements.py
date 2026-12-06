from __future__ import annotations

import base64
import json
import os
import re
import shlex
import stat
import subprocess
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping

from .steam_shortcuts import _STEAM_USERDATA_ROOT_CANDIDATES, parse_steam_shortcuts_vdf
from .tls import sanitize_backend_runtime_environment


_STEAM_INDIVIDUAL_ID_BASE = 76561197960265728
_SYSTEM_PYTHON = Path("/usr/bin/python3")
_HELPER = Path(__file__).resolve().parents[2] / "bin/ac-xenia"
_MAX_SHORTCUT_BYTES = 8 * 1024 * 1024
_MAX_RESPONSE_BYTES = 8 * 1024 * 1024
_XENIA_EXES = {"xenia-canary", "xenia_canary", "xenia-canary.exe", "xenia_canary.exe"}
_WINE_COMMANDS = {"wine", "wine64", "wine-staging"}
_PATH_OPTIONS = {"config", "storage_root", "content_root", "target"}
_BOOL_OPTIONS = {"portable", "show_achievement_notification"}


@dataclass(frozen=True)
class _XeniaLaunch:
  launcher: Path
  media: Path
  options: dict[str, Any]


def _file_stamp(info: os.stat_result) -> tuple[int, int, int, int, int]:
  return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


def load_xenia_unlock_chime(settings: Path) -> str | None:
  """Load an optional personal chime from the plugin's settings directory."""
  chime = settings / "xbox-360-unlock.mp3"
  limit = 128 * 1024
  flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
  try:
    if chime.is_symlink():
      return None
    with os.fdopen(os.open(chime, flags), "rb") as stream:
      info = os.fstat(stream.fileno())
      if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or not 4 <= info.st_size <= limit:
        return None
      data = stream.read(limit + 1)
  except OSError:
    return None
  if len(data) != info.st_size or not (data.startswith(b"ID3") or data[0] == 0xFF and data[1] & 0xE0 == 0xE0):
    return None
  return "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")


def _find_shortcut(home: Path, account_id: int, app_id: int) -> Mapping[str, Any] | None:
  found = None
  seen = set()
  for parts in _STEAM_USERDATA_ROOT_CANDIDATES:
    try:
      root = home.joinpath(*parts).resolve(strict=True)
      if not root.is_relative_to(home):
        raise ValueError("Steam userdata leaves the local home.")
      expected = root / str(account_id) / "config/shortcuts.vdf"
      file = expected.resolve(strict=True)
    except FileNotFoundError:
      continue
    if file != expected:
      raise ValueError("Steam shortcut data is linked.")
    if file in seen:
      continue
    seen.add(file)
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(file, flags), "rb") as stream:
      initial = os.fstat(stream.fileno())
      if not stat.S_ISREG(initial.st_mode) or initial.st_size > _MAX_SHORTCUT_BYTES:
        raise ValueError("Unsupported Steam shortcuts file.")
      data = stream.read(_MAX_SHORTCUT_BYTES + 1)
      latest = os.open(file, flags)
      try:
        current = os.fstat(latest)
      finally:
        os.close(latest)
      if (len(data) != initial.st_size or _file_stamp(current) != _file_stamp(initial)
          or _file_stamp(os.fstat(stream.fileno())) != _file_stamp(initial)):
        raise ValueError("Steam rewrote the shortcuts during the read.")
    for row in parse_steam_shortcuts_vdf(data).values():
      if row.get("appid") == app_id:
        if found is not None:
          raise ValueError("Steam shortcut is ambiguous.")
        found = row
  return found


def _launch_path(value: str, working_dir: Path | None = None) -> Path | None:
  if value[:2].lower() == "z:":
    path = Path(value[2:].replace("\\", "/"))
    return path if path.is_absolute() else None
  if not value:
    return None
  path = Path(value)
  if path.is_absolute():
    return path
  return working_dir / path if working_dir is not None and not re.match(r"[a-zA-Z]:", value) else None


def _direct_options(args: list[str], working_dir: Path | None) -> tuple[Path, dict[str, Any]] | None:
  options: dict[str, Any] = {}
  positional = []
  index = 0
  while index < len(args):
    arg = args[index]
    index += 1
    if not arg.startswith("--"):
      if arg.startswith("-") or arg == "%command%":
        return None
      positional.append(arg)
      continue
    name, separator, value = arg[2:].partition("=")
    if not re.fullmatch(r"[a-zA-Z][a-zA-Z0-9_]*", name) or name == "launch_module":
      return None
    if name not in _PATH_OPTIONS and name not in _BOOL_OPTIONS and name != "logged_profile_slot_0_xuid":
      continue
    if name in options:
      return None
    if not separator:
      if name in _BOOL_OPTIONS and (index == len(args) or args[index].casefold() not in ("true", "false", "0", "1")):
        value = "true"
      elif index < len(args) and not args[index].startswith("--"):
        value = args[index]
        index += 1
      else:
        return None
    if name in _BOOL_OPTIONS:
      if value.casefold() not in ("true", "false", "0", "1"):
        return None
      options[name] = value.casefold() in ("true", "1")
    elif (name == "logged_profile_slot_0_xuid" or (name in _PATH_OPTIONS - {"target"} and value == "")
          or (name == "content_root" and not re.match(r"[a-zA-Z]:", value))):
      options[name] = value
    else:
      path = _launch_path(value, working_dir)
      if path is None:
        return None
      options[name] = str(path)
  target = options.pop("target", None)
  if len(positional) + int(target is not None) != 1:
    return None
  media = _launch_path(target or positional[0], working_dir)
  return (media, options) if media is not None else None


def _shortcut_launch(shortcut: Mapping[str, Any]) -> _XeniaLaunch | None:
  executable = shortcut.get("exe") or shortcut.get("Exe")
  launch_options = shortcut.get("LaunchOptions") or shortcut.get("launchoptions") or ""
  if not isinstance(executable, str) or not isinstance(launch_options, str) or len(executable) + len(launch_options) > 8192:
    return None
  target = shlex.split(executable)
  args = shlex.split(launch_options)
  command = target + args
  if command[:1] in (["/usr/bin/bash"], ["/bin/bash"]):
    if len(command) != 3:
      return None
    command = command[1:]
  if not command:
    return None
  launcher = Path(command[0])
  if launcher.parts[-4:] == ("Emulation", "tools", "launchers", "xenia.sh") and launcher.is_absolute():
    if len(command) != 2:
      return None
    media = _launch_path(command[1])
    return _XeniaLaunch(launcher, media, {}) if media is not None else None
  if target[:1] in (["/usr/bin/bash"], ["/bin/bash"]):
    return None
  if launcher.name.casefold() in _WINE_COMMANDS:
    command = command[1:]
  elif launcher.name.casefold() == "proton" and command[1:2] in (["run"], ["waitforexitandrun"]):
    command = command[2:]
  elif args[:1] == ["%command%"]:
    command = target + args[1:]
  if not command:
    return None
  launcher = _launch_path(command[0])
  if launcher is None or launcher.name.casefold() not in _XENIA_EXES:
    return None
  raw_working_dir = shortcut.get("StartDir") or shortcut.get("startdir") or ""
  working_dir = _launch_path(raw_working_dir.strip().strip('"')) if isinstance(raw_working_dir, str) else None
  parsed = _direct_options(command[1:], working_dir)
  if parsed is None:
    return None
  media, options = parsed
  if working_dir is not None:
    options["working_dir"] = str(working_dir)
  return _XeniaLaunch(launcher, media, options)


def _load_xenia_shortcut(app_id: str, steam_id64: str, *, home: Path, option: str = "") -> dict[str, Any]:
  if not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32):
    return {"status": "unmatched"}
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return {"status": "unavailable"}
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < (1 << 32):
    return {"status": "unavailable"}

  try:
    home = home.resolve(strict=True)
    shortcut = _find_shortcut(home, account_id, int(app_id))
    launch = _shortcut_launch(shortcut) if shortcut is not None else None
    if launch is None:
      return {"status": "unmatched"}
    interpreter = _SYSTEM_PYTHON.resolve(strict=True)
    if not interpreter.is_relative_to(_SYSTEM_PYTHON.parent.resolve(strict=True)):
      raise ValueError("Unexpected system Python path.")
    if _HELPER.resolve(strict=True) != _HELPER or not _HELPER.is_file():
      return {"status": "unavailable"}
    sanitize_backend_runtime_environment()
    command = [str(interpreter), "-I", "-B", str(_HELPER), str(home), str(launch.launcher), str(launch.media)]
    if option:
      command.append(option)
    if launch.options:
      command.extend(("--launch-options", json.dumps(launch.options)))
    result = subprocess.run(
      command,
      stdin=subprocess.DEVNULL,
      stdout=subprocess.PIPE,
      stderr=subprocess.DEVNULL,
      check=True,
      timeout=4,
    )
    if len(result.stdout) > _MAX_RESPONSE_BYTES:
      return {"status": "unavailable"}
    response = json.loads(result.stdout)
    if not isinstance(response, dict) or _find_shortcut(home, account_id, int(app_id)) != shortcut:
      return {"status": "unavailable"}
    if option == "--game-info" and response.get("status") == "ready":
      response["appId"] = int(app_id)
    return response
  except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
    return {"status": "unavailable"}


def load_xenia_shortcut_achievements(app_id: str, steam_id64: str, *, home: Path) -> dict[str, Any]:
  """Read the local progress for a verified shortcut of the requested Steam account."""
  return _load_xenia_shortcut(app_id, steam_id64, home=home)


def load_xenia_shortcut_popup_config(app_id: str, steam_id64: str, *, home: Path) -> dict[str, Any]:
  return _load_xenia_shortcut(app_id, steam_id64, home=home, option="--toast-config")


def load_xenia_shortcut_game_info(app_id: str, steam_id64: str, *, home: Path) -> dict[str, Any]:
  """Read local game metadata for a verified shortcut of the requested Steam account."""
  return _load_xenia_shortcut(app_id, steam_id64, home=home, option="--game-info")


def _watch_stamp(path: Path) -> list[int] | None:
  try:
    return list(_file_stamp(path.lstat()))
  except FileNotFoundError:
    return None


class XeniaToastReader:
  """Stat-only checks until the verified profile or launch inputs change."""

  def __init__(self) -> None:
    self._lock = threading.Lock()
    self._watch: dict[tuple[Path, str, str, str], list[tuple[Path, list[int] | None]]] = {}

  def read(self, app_id: str, viewer: str, launch: str, *, home: Path) -> dict:
    if (not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32)
        or not re.fullmatch(r"[0-9]{17}", viewer) or not re.fullmatch(r"[0-9]{13}:[0-9]{1,9}", launch)):
      return {"status": "unmatched"}
    account = int(viewer) - _STEAM_INDIVIDUAL_ID_BASE
    if not 0 < account < (1 << 32):
      return {"status": "unmatched"}
    key = (home, app_id, viewer, launch)
    with self._lock:
      try:
        watch = self._watch.get(key)
        if watch is not None and all(_watch_stamp(path) == stamp for path, stamp in watch):
          return {"status": "unchanged"}
        shortcut_files = [
          home.joinpath(*parts, str(account), "config", "shortcuts.vdf")
          for parts in _STEAM_USERDATA_ROOT_CANDIDATES
        ]
        scoped_watch = [(path, _watch_stamp(path)) for path in shortcut_files]
        result = _load_xenia_shortcut(app_id, viewer, home=home, option="--toast-progress")
        raw_watch = result.pop("watch", None)
        if result.get("status") != "ready":
          return result
        if not isinstance(raw_watch, list) or not 4 <= len(raw_watch) <= 8:
          return {"status": "unavailable"}
        if any(_watch_stamp(path) != stamp for path, stamp in scoped_watch):
          return {"status": "unavailable"}
        if key not in self._watch and len(self._watch) >= 8:
          self._watch.pop(next(iter(self._watch)))
        self._watch[key] = scoped_watch + [(Path(path), stamp) for path, stamp in raw_watch]
        return result
      except (OSError, ValueError, TypeError):
        return {"status": "unavailable"}
