"""Read fresh RetroAchievements unlocks from a verified PCSX2 shortcut's local log."""
from __future__ import annotations

import configparser
import hashlib
import os
import re
import shlex
import stat
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Mapping

from .emulator_storage import is_local_emulator_storage
from .steam_shortcuts import _start_dir_path, load_steam_account_shortcut


_PCSX2 = re.compile(r"pcsx2(?:[-_]qt)?(?:\.sh|(?:[-_][a-z0-9._-]+)?\.appimage)?\Z", re.I)
_FLATPAK_OPTIONS = {"--arch=x86_64", "--branch=stable", "--command=pcsx2-qt"}
_OPTIONS = {"-batch", "-fullscreen", "-nofullscreen", "-bigpicture", "-nogui", "-fastboot", "-slowboot"}
_GAME = re.compile(r"Game (\d{1,10}) loaded, hardcore (enabled|disabled)(, spectating)?$")
_AWARD = re.compile(r"Awarding achievement (\d{1,10}): .+$")
_UNLOCK = re.compile(r"Achievement (.{1,512}) \((\d{1,10})\) for game (\d{1,10}) unlocked$")
_PREFIX = re.compile(r"^\s*(?:\[[^\]\r\n]{1,60}\]\s*)?Achievements: ")
_MEDIA = {".bin", ".chd", ".cso", ".dump", ".elf", ".gz", ".iso", ".isz", ".m3u", ".mdf", ".nrg", ".zso"}
_MAX_CHUNK = 64 * 1024
_MAX_CONFIG = 512 * 1024
_CONFIG_RECHECK_SECONDS = 8
_TOAST_KEYS = ("Notifications", "UnlockSound")


def _local(path: Path, home: Path) -> Path:
  if path.resolve(strict=False) != path or not is_local_emulator_storage(path, home):
    raise ValueError("Unverified PCSX2 file.")
  return path


def _ini(path: Path, home: Path) -> configparser.ConfigParser:
  _local(path, home)
  info = path.lstat()
  if not stat.S_ISREG(info.st_mode) or info.st_size > _MAX_CONFIG:
    raise ValueError("Unsupported PCSX2 config.")
  parser = configparser.ConfigParser(interpolation=None, delimiters=("=",), strict=True)
  with path.open(encoding="utf-8-sig") as file:
    contents = file.read(_MAX_CONFIG + 1)
  if len(contents) > _MAX_CONFIG:
    raise ValueError("Unsupported PCSX2 config.")
  parser.read_string(contents)
  return parser


@dataclass(frozen=True)
class Pcsx2ToastConfig:
  path: Path
  log: Path
  popups_off: bool


def _resolve(shortcut: Mapping[str, Any], home: Path, username: str) -> Pcsx2ToastConfig | None:
  if not username:
    return None
  exe = shortcut.get("exe") or shortcut.get("Exe")
  options = shortcut.get("LaunchOptions") or shortcut.get("launchoptions") or ""
  if not isinstance(exe, str) or not isinstance(options, str) or len(exe) + len(options) > 8192:
    return None
  command = shlex.split(exe) + shlex.split(options)
  if not command:
    return None
  launcher = Path(command[0])
  arguments = command[1:]
  if launcher.name == "flatpak" and arguments[:1] == ["run"] and "net.pcsx2.PCSX2" in arguments:
    application = arguments.index("net.pcsx2.PCSX2")
    if any(arg not in _FLATPAK_OPTIONS for arg in arguments[1:application]):
      return None
    root = home / ".var/app/net.pcsx2.PCSX2/config/PCSX2"
    arguments = arguments[application + 1:]
  elif _PCSX2.fullmatch(launcher.name):
    if launcher.suffix.lower() == ".sh":
      if launcher.parts[-3:-1] != ("tools", "launchers"):
        return None
      _local(launcher, home).stat()
      launcher = home / "Applications/pcsx2-Qt.AppImage"
      if not _local(launcher, home).is_file():
        return None
    elif launcher.suffix.lower() == ".appimage" and not _local(launcher, home).is_file():
      return None
    if launcher.is_absolute() and (launcher.parent / "portable.txt").exists():
      return None
    root = home / ".config/PCSX2"
  else:
    return None

  # A nonstandard profile or launch flag can point at a different config or log.
  # Only accept a normal media shortcut with recognized launch switches.
  if "--" in arguments:
    prefix = arguments[:arguments.index("--")]
    media = arguments[arguments.index("--") + 1:]
  else:
    prefix = arguments[:-1]
    media = arguments[-1:]
  if len(media) != 1 or media[0].startswith("-") or any(arg not in _OPTIONS for arg in prefix):
    return None
  media_path = Path(media[0])
  if not media_path.is_absolute():
    start_dir = _start_dir_path(shortcut)
    if start_dir is None:
      return None
    media_path = start_dir / media_path
  media_path = media_path.resolve(strict=True)
  if not is_local_emulator_storage(media_path, home) or media_path.suffix.lower() not in _MEDIA or not media_path.is_file():
    return None

  config = _local(root / "inis/PCSX2.ini", home)
  settings = _ini(config, home)
  if not settings.getboolean("Achievements", "Enabled", fallback=False):
    return None
  if settings.get("Achievements", "Username", fallback="").casefold() != username.casefold():
    return None
  if settings.getboolean("Achievements", "SpectatorMode", fallback=False):
    return None
  if not settings.getboolean("Logging", "EnableFileLogging", fallback=True):
    return None
  game_configs = _local(root / settings.get("Folders", "GameSettings", fallback="gamesettings"), home)
  if game_configs.exists():
    # A title/CRC override can take priority over the shared INI. Without
    # a verified boot CRC, leave any conflicting one to PCSX2.
    for index, entry in enumerate(game_configs.iterdir()):
      if index >= 512:
        return None
      if entry.suffix.lower() == ".ini":
        override = _ini(entry, home)
        if any(override.getboolean("Achievements", key, fallback=False) for key in _TOAST_KEYS) or (
          override.has_option("Achievements", "Enabled")
          or override.has_option("Achievements", "Username")
          or override.getboolean("Achievements", "SpectatorMode", fallback=False)
          or override.getboolean("Achievements", "SoundEffects", fallback=False)
        ):
          return None
  log = _local(root / settings.get("Folders", "Logs", fallback="logs") / "emulog.txt", home)
  popup_off = not settings.getboolean("Achievements", "Notifications", fallback=True)
  sound_effects = settings.getboolean("Achievements", "SoundEffects", fallback=True)
  # Older builds only have a master sound switch. Leave that switch to the player.
  if sound_effects and not settings.has_option("Achievements", "UnlockSound"):
    return None
  sound_off = not (sound_effects and settings.getboolean("Achievements", "UnlockSound", fallback=True))
  return Pcsx2ToastConfig(config, log, popup_off and sound_off)


def resolve_pcsx2_shortcut_config(app_id: str, viewer: str, *, home: Path, username: str) -> Pcsx2ToastConfig | None:
  try:
    home = home.resolve(strict=True)
    shortcut = load_steam_account_shortcut(app_id, viewer, home=home)
    return _resolve(shortcut, home, username) if shortcut is not None else None
  except (OSError, ValueError, configparser.Error):
    return None


@dataclass
class _UnlockLog:
  game: str | None = None
  mode: str | None = None
  spectating: bool = False
  pending: dict[str, tuple[str, str, float]] = field(default_factory=dict)
  events: dict[str, dict[str, Any]] = field(default_factory=dict)

  def read(self, text: str, now: float, *, notify: bool) -> None:
    self.pending = {key: event for key, event in self.pending.items() if now - event[2] <= 5}
    for line in text.splitlines():
      prefix = _PREFIX.match(line)
      if prefix is None:
        continue
      event = line[prefix.end():]
      if match := _GAME.fullmatch(event):
        self.game, self.mode, self.spectating = match[1], "hardcore" if match[2] == "enabled" else "softcore", bool(match[3])
        self.pending.clear()
      elif event.startswith(("Identified game:", "Unloading game", "Logging out", "Attempting login")):
        self.game, self.mode = None, None
        self.pending.clear()
      elif event in ("Hardcore enabled", "Hardcore enabled, waiting for reset"):
        self.mode = "hardcore"
      elif event == "Hardcore disabled":
        self.mode = "softcore"
      elif notify and self.game and self.mode and not self.spectating:
        if match := _AWARD.fullmatch(event):
          if len(self.pending) < 64:
            self.pending[match[1]] = (self.game, self.mode, now)
        elif match := _UNLOCK.fullmatch(event):
          title, achievement_id, game = match.groups()
          award = self.pending.pop(achievement_id, None)
          if award is not None and award[0] == game and self.game == game:
            mode = award[1]
            key = f"{game}:{achievement_id}:{mode}"
            if len(self.events) < 1_024:
              self.events.setdefault(key, {
                "id": key, "title": title, "achievementId": achievement_id, "gameId": game,
                "mode": mode, "unlocked": True, "unlockedAt": int(now),
              })


@dataclass
class _Session:
  home: Path
  recheck_at: float = 0
  config: Pcsx2ToastConfig | None = None
  identity: tuple[int, int] | None = None
  offset: int = 0
  marker: bytes = b""
  log: _UnlockLog = field(default_factory=_UnlockLog)

  def read(self, path: Path, now: float) -> None:
    _local(path, self.home)
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
    with os.fdopen(os.open(path, flags), "rb") as stream:
      info = os.fstat(stream.fileno())
      if not stat.S_ISREG(info.st_mode) or info.st_uid != self.home.stat().st_uid:
        raise ValueError("Unsupported PCSX2 log.")
      identity = (info.st_dev, info.st_ino)
      stream.seek(max(0, self.offset - len(self.marker)))
      continues = identity == self.identity and info.st_size >= self.offset and stream.read(len(self.marker)) == self.marker
      start = self.offset if continues else max(0, info.st_size - _MAX_CHUNK)
      if not continues:
        self.log = _UnlockLog(events=self.log.events)
      stream.seek(start)
      data = stream.read(_MAX_CHUNK)
      complete, terminator, _ = data.rpartition(b"\n")
      if terminator:
        self.log.read(complete.decode("utf-8", errors="replace"), now, notify=continues)
      self.identity = identity
      self.offset = start + len(complete) + len(terminator)
      stream.seek(max(0, self.offset - 32))
      self.marker = stream.read(min(self.offset, 32))


class Pcsx2ToastReader:
  def __init__(self) -> None:
    self._sessions: dict[tuple[str, str, str], _Session] = {}
    self._lock = threading.Lock()

  def read(self, app_id: str, viewer: str, launch: str, *, home: Path, read_username: Callable[[], str]) -> dict[str, Any]:
    if not re.fullmatch(r"[0-9]{10}", app_id) or not re.fullmatch(r"[0-9]{17}", viewer) or not re.fullmatch(r"\d{13}:\d{1,10}", launch):
      return {"status": "unmatched"}
    key = viewer, app_id, launch
    with self._lock:
      try:
        session = self._sessions.get(key)
        if session is None:
          if len(self._sessions) >= 16:
            self._sessions.pop(next(iter(self._sessions)))
          session = self._sessions[key] = _Session(home.resolve(strict=True))
        now = time.time()
        if now >= session.recheck_at:
          config = resolve_pcsx2_shortcut_config(app_id, viewer, home=session.home, username=read_username())
          if config != session.config:
            session = self._sessions[key] = _Session(session.home, config=config)
          session.recheck_at = now + _CONFIG_RECHECK_SECONDS
        if session.config is None:
          return {"status": "unavailable"}
        if not session.config.popups_off:
          return {"status": "disabled"}
        session.read(session.config.log, now)
        return {"status": "ready", "source": hashlib.sha256(repr(key).encode()).hexdigest(),
                "achievements": [event for event in session.log.events.values() if now - event["unlockedAt"] <= 17]}
      except (OSError, ValueError):
        return {"status": "unavailable"}
