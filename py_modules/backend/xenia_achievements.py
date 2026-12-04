from __future__ import annotations

import json
import os
import re
import shlex
import stat
import subprocess
import threading
from pathlib import Path
from typing import Any, Mapping

from .steam_shortcuts import _STEAM_USERDATA_ROOT_CANDIDATES, parse_steam_shortcuts_vdf
from .tls import sanitize_backend_runtime_environment


_STEAM_INDIVIDUAL_ID_BASE = 76561197960265728
_SYSTEM_PYTHON = Path("/usr/bin/python3")
_HELPER = Path(__file__).resolve().parents[2] / "bin/ac-xenia"
_MAX_SHORTCUT_BYTES = 8 * 1024 * 1024
_MAX_RESPONSE_BYTES = 8 * 1024 * 1024


def _file_stamp(info: os.stat_result) -> tuple[int, int, int, int, int]:
  return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns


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


def _shortcut_launch(shortcut: Mapping[str, Any]) -> tuple[Path, Path] | None:
  executable = shortcut.get("exe") or shortcut.get("Exe")
  launch_options = shortcut.get("LaunchOptions") or shortcut.get("launchoptions") or ""
  if not isinstance(executable, str) or not isinstance(launch_options, str) or len(executable) + len(launch_options) > 8192:
    return None
  command = shlex.split(executable) + shlex.split(launch_options)
  if command[:1] in (["/usr/bin/bash"], ["/bin/bash"]):
    command = command[1:]
  if len(command) != 2:
    return None
  launcher = Path(command[0])
  if not launcher.is_absolute() or launcher.parts[-4:] != ("Emulation", "tools", "launchers", "xenia.sh"):
    return None
  media_arg = command[1]
  if media_arg[:2].lower() == "z:":
    media_arg = media_arg[2:].replace("\\", "/")
  media = Path(media_arg)
  if not media.is_absolute():
    return None
  return launcher, media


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
    command = [str(interpreter), "-I", "-B", str(_HELPER), str(home), *map(str, launch)]
    if option:
      command.append(option)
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
        if not isinstance(raw_watch, list) or len(raw_watch) != 4:
          return {"status": "unavailable"}
        if any(_watch_stamp(path) != stamp for path, stamp in scoped_watch):
          return {"status": "unavailable"}
        if key not in self._watch and len(self._watch) >= 8:
          self._watch.pop(next(iter(self._watch)))
        self._watch[key] = scoped_watch + [(Path(path), stamp) for path, stamp in raw_watch]
        return result
      except (OSError, ValueError, TypeError):
        return {"status": "unavailable"}
