from __future__ import annotations

import base64
import hashlib
import json
import re
import shlex
import stat
import struct
import subprocess
from collections import Counter
from dataclasses import dataclass
from itertools import islice
from pathlib import Path
from typing import Any, Callable, Mapping

from .ac_shadps4_trophies import _png_is_valid, read_shadps4_file, read_shadps4_trophy_sets
from .emulator_storage import is_local_emulator_storage
from .steam_shortcuts import _STEAM_USERDATA_ROOT_CANDIDATES, parse_steam_shortcuts_vdf


_STEAM_INDIVIDUAL_ID_BASE = 76561197960265728
_MAX_SHORTCUT_BYTES = 8 * 1024 * 1024
_MAX_METADATA_BYTES = 256 * 1024
_MAX_GAME_ICON_BYTES = 512 * 1024
_MAX_PROVIDER_GAME_ICON_BYTES = 576 * 1024
_MAX_INSTALL_DIRS = 64
_MAX_SEARCH_ENTRIES = 4_096
_CORE_SEARCH_DEPTH = 5
_APP_VERSION = re.compile(rb"[0-9]{2}\.[0-9]{2}\x00")
_TITLE_ID = re.compile(r"CUSA[0-9]{5}")
_SET_ID = re.compile(rb"NPWR[0-9]{5}_[0-9]{2}")
_TROPHY_FILE = re.compile(r"trophy([0-9]{2})\.trp", re.IGNORECASE)
_EMUDECK_LAUNCHER = ("Emulation", "tools", "launchers", "shadps4.sh")
_APPIMAGE_NAME = re.compile(r"shadps4(?:qtlauncher)?(?:-qt)?(?:-[A-Za-z0-9_.-]+)?\.appimage", re.IGNORECASE)


@dataclass(frozen=True)
class _InstalledGame:
  title_id: str
  title: str
  version: str | None
  roots: tuple[Path, ...]


@dataclass(frozen=True)
class _Launch:
  media: Path
  cwd: Path
  config_mode: str


def _find_shortcut(home: Path, account_id: int, app_id: int) -> Mapping[str, Any] | None:
  matches = []
  seen = set()
  for parts in _STEAM_USERDATA_ROOT_CANDIDATES:
    try:
      root = home.joinpath(*parts).resolve(strict=True)
      if not root.is_relative_to(home):
        raise ValueError("Steam userdata is outside the local home.")
      path = root / str(account_id) / "config/shortcuts.vdf"
      if path in seen:
        continue
      seen.add(path)
      shortcuts = parse_steam_shortcuts_vdf(read_shadps4_file(path, _MAX_SHORTCUT_BYTES))
    except FileNotFoundError:
      continue
    matches.extend(row for row in shortcuts.values() if row.get("appid") == app_id)
    if len(matches) > 1:
      raise ValueError("Ambiguous Steam shortcut.")
  return matches[0] if matches else None


def _local_path(path: Path, home: Path) -> Path:
  if not path.is_absolute() or ".." in path.parts:
    raise ValueError("Expected an absolute local path.")
  resolved = path.resolve(strict=True)
  if not is_local_emulator_storage(resolved, home):
    raise ValueError("Path is outside the local user's storage.")
  return resolved


def _plain_dir(path: Path) -> Path:
  if path.resolve(strict=True) != path or not path.is_dir():
    raise ValueError("shadPS4 directory is linked or invalid.")
  return path


def _plain_file(path: Path) -> bool:
  try:
    return stat.S_ISREG(path.lstat().st_mode)
  except FileNotFoundError:
    return False


def _arguments_target(arguments: list[str]) -> str | None:
  if len(arguments) == 1 and not arguments[0].startswith("-"):
    return arguments[0]
  if len(arguments) == 2 and arguments[0] in ("-g", "--game"):
    return arguments[1]
  if len(arguments) == 3 and arguments[0] == "-d" and arguments[1] in ("-g", "--game"):
    return arguments[2]
  return None


def _core_target(arguments: list[str]) -> str | None:
  target = None
  remaining = iter(arguments)
  for arg in remaining:
    if arg == "--":
      break
    if arg in ("--config-clean", "--config-global"):
      continue
    if arg in ("-f", "--fullscreen"):
      if next(remaining, None) not in ("true", "false"):
        return None
      continue
    if arg in ("-g", "--game"):
      arg = next(remaining, "")
    if target is not None or not arg or arg.startswith("-"):
      return None
    target = arg
  return target


def _desktop_target(path: Path) -> str:
  # EmuDeck's launcher extracts the quoted argument or falls back to the final word.
  lines = [line[5:] for line in read_shadps4_file(path, _MAX_METADATA_BYTES).decode("utf-8").splitlines()
           if line.startswith("Exec=")]
  if len(lines) != 1:
    raise ValueError("Expected exactly one desktop launch command.")
  command = lines[0].replace("%%", "%")
  matches = re.findall(r'"([^"]+)"', command)
  arguments = shlex.split(command)
  if len(arguments) < 2 or len(matches) > 1:
    raise ValueError("Ambiguous shadPS4 desktop target.")
  executable = Path(arguments[0]).name
  if executable.lower() not in ("shadps4", "shadps4qtlauncher") and not _APPIMAGE_NAME.fullmatch(executable):
    raise ValueError("Unrecognized shadPS4 desktop launcher.")
  target = matches[0] if matches else command.split()[-1]
  if arguments[-1] != target:
    raise ValueError("shadPS4 desktop target is ambiguous.")
  return target


def _launch(shortcut: Mapping[str, Any], home: Path) -> _Launch | None:
  exe = shortcut.get("Exe") or shortcut.get("exe")
  options = shortcut.get("LaunchOptions") or shortcut.get("launchoptions") or ""
  start_dir = shortcut.get("StartDir") or shortcut.get("startdir") or ""
  if not all(isinstance(value, str) and len(value) <= 8192 for value in (exe, options, start_dir)):
    return None
  command = shlex.split(exe) + shlex.split(options)
  if command[:1] in (["/bin/bash"], ["/usr/bin/bash"]):
    command = command[1:]
  if not command:
    return None
  executable = Path(command[0])
  emudeck = executable.parts[-4:] == _EMUDECK_LAUNCHER
  core = executable.name.lower() == "shadps4"
  appimage = _APPIMAGE_NAME.fullmatch(executable.name)
  if not executable.is_absolute() or not (emudeck or core or appimage):
    return None
  launcher = _local_path(executable, home)
  if not _plain_file(launcher):
    raise ValueError("Missing shadPS4 launcher.")
  if emudeck:
    # The wrapper falls back to Flatpak if the EmuDeck AppImage is missing.
    # A stale native data directory cannot prove the Flatpak profile.
    native_appimage = _local_path(home / "Applications/Shadps4-qt.AppImage", home)
    if not _plain_file(native_appimage):
      raise ValueError("Expected the EmuDeck shadPS4 AppImage.")
  arguments = command[1:]
  config_mode = "game"
  if core:
    core_options = arguments[:arguments.index("--")] if "--" in arguments else arguments
    if "--config-global" in core_options:
      config_mode = "global"
    elif "--config-clean" in core_options:
      config_mode = "clean"
  qt_version_selected = arguments[:1] == ["-d"]
  if appimage and len(arguments) == 4 and arguments[0] in ("-e", "--emulator") and arguments[2] in ("-g", "--game"):
    if arguments[1] != "default":
      version = _local_path(Path(arguments[1]), home)
      if (version.name.lower() != "shadps4" and not _APPIMAGE_NAME.fullmatch(version.name)) or not _plain_file(version):
        raise ValueError("Unverified shadPS4 version executable.")
    qt_version_selected = True
    arguments = arguments[2:]
  target = _core_target(arguments) if core else _arguments_target(arguments)
  if target is None:
    return None
  path = Path(target)
  if emudeck and path.suffix == ".desktop":
    desktop = _local_path(path, home)
    shortcut_root = (executable.parents[2] / "roms/ps4/shortcuts").resolve(strict=True)
    if not desktop.is_relative_to(shortcut_root):
      raise ValueError("Desktop shortcut is outside the expected EmuDeck folder.")
    target = _desktop_target(desktop)
    path = Path(target)
    qt_version_selected = True
  cwd = _local_path(Path(start_dir.strip('"')), home) if start_dir else launcher.parent
  if not cwd.is_dir():
    raise ValueError("Invalid shadPS4 working directory.")
  if _TITLE_ID.fullmatch(target) and (core or qt_version_selected):
    return _Launch(_serial_game(target, cwd, home, core=core), cwd, config_mode)
  if path.is_symlink():
    raise ValueError("Linked shadPS4 game target.")
  return _Launch(_local_path(path, home), cwd, config_mode)


def _title(sfo: bytes) -> tuple[str, str, str | None]:
  if len(sfo) < 20 or sfo[:4] != b"\x00PSF":
    raise ValueError("Invalid PS4 metadata header.")
  version, keys, values, count = struct.unpack_from("<4I", sfo, 4)
  if version not in (0x100, 0x101) or count > 256 or not 20 + count * 16 <= keys <= values <= len(sfo):
    raise ValueError("Invalid PS4 metadata tables.")
  parsed = {}
  for index in range(count):
    key_offset, kind, size, capacity, data_offset = struct.unpack_from("<HHIII", sfo, 20 + 16 * index)
    key = keys + key_offset
    end = sfo.find(b"\x00", key, values)
    if end < 0:
      raise ValueError("Unterminated PS4 metadata field.")
    name = sfo[key:end]
    if name not in (b"TITLE_ID", b"CONTENT_ID", b"TITLE", b"APP_VER"):
      continue
    start = values + data_offset
    if name in parsed or kind != 0x0204 or not 1 <= size <= capacity <= len(sfo) - start:
      if name == b"APP_VER":
        continue
      raise ValueError("Invalid PS4 metadata field.")
    value = sfo[start:start + size]
    if name == b"APP_VER" and not _APP_VERSION.fullmatch(value):
      continue
    if value[-1:] != b"\x00" or b"\x00" in value[:-1]:
      raise ValueError("Invalid PS4 metadata string.")
    parsed[name] = value[:-1].decode("utf-8")
  title_id = parsed.get(b"TITLE_ID", "")
  content_id = parsed.get(b"CONTENT_ID", "")
  if content_id:
    match = re.fullmatch(r"[A-Z]{2}[0-9]{4}-(CUSA[0-9]{5})_[0-9]{2}-[A-Z0-9]{16}", content_id)
    if match is None or title_id and match.group(1) != title_id:
      raise ValueError("PS4 content and title identities differ.")
    title_id = match.group(1)
  if not _TITLE_ID.fullmatch(title_id):
    raise ValueError("Unknown PS4 title identity.")
  title = parsed.get(b"TITLE", "").strip()
  return title_id, title[:256] or title_id, parsed.get(b"APP_VER")


def _bind_ids(data: bytes) -> tuple[str | None, ...]:
  if len(data) < 128 or data[:4] != b"\xd2\x94\xa0\x18":
    raise ValueError("Invalid PS4 trophy bind header.")
  count = struct.unpack_from(">Q", data, 24)[0]
  if not 0 < count <= 32:
    raise ValueError("Unsupported number of PS4 trophy bindings.")
  ids = []
  offset = 128
  for index in range(count):
    for expected in (0x10, 0x11, 0x12, 0x13):
      if offset + 4 > len(data):
        raise ValueError("Truncated PS4 trophy binding.")
      kind, size = struct.unpack_from(">HH", data, offset)
      offset += 4
      if kind != expected or offset + size > len(data):
        raise ValueError("Invalid PS4 trophy binding entry.")
      if kind == 0x10:
        raw_id = data[offset:offset + size].rstrip(b"\x00")
        ids.append(raw_id.decode("ascii") if _SET_ID.fullmatch(raw_id) else None)
      offset += size
    if index < count - 1:
      offset += 0x98
  return tuple(ids)


def _overlays(base: Path) -> tuple[Path, ...]:
  def overlay(suffix: str) -> Path | None:
    path = base.with_name(base.name + suffix)
    try:
      return _plain_dir(path)
    except FileNotFoundError:
      archived = path.with_name(path.name + ".zar")
      if archived.exists() or archived.is_symlink():
        raise ValueError("Archived shadPS4 overlays are not supported.")
      return None

  paths = (overlay("-mods"), overlay("-UPDATE") or overlay("-patch"), base)
  return tuple(path for path in paths if path is not None)


def _effective_file(roots: tuple[Path, ...], relative: str) -> bytes:
  for root in roots:
    try:
      return read_shadps4_file(root / relative, _MAX_METADATA_BYTES)
    except FileNotFoundError:
      continue
  raise FileNotFoundError(relative)


def _installed_game(media: Path) -> _InstalledGame:
  base = media if media.is_dir() else media.parent
  if (media != base and media.name != "eboot.bin") or not _plain_file(base / "eboot.bin"):
    raise ValueError("Expected an unpacked PS4 game.")
  if base.name.endswith(("-UPDATE", "-patch", "-mods")):
    raise ValueError("Expected the base PS4 game path.")
  roots = _overlays(base)
  titles = []
  for root in roots:
    try:
      titles.append(_title(read_shadps4_file(root / "sce_sys/param.sfo", _MAX_METADATA_BYTES)))
    except FileNotFoundError:
      if root == base:
        raise
  title_id, title, version = titles[0]
  if any(root_id != title_id for root_id, _, _ in titles[1:]):
    raise ValueError("PS4 overlay belongs to another game.")
  return _InstalledGame(title_id, title, version, roots)


def _game_trophy_sets(game: _InstalledGame) -> tuple[str, ...]:
  ids = _bind_ids(_effective_file(game.roots, "sce_sys/npbind.dat"))
  indices: set[int] = set()
  for root in game.roots:
    try:
      trophy_dir = _plain_dir(root / "sce_sys/trophy")
    except FileNotFoundError:
      continue
    entries = list(islice(trophy_dir.iterdir(), 129))
    if len(entries) > 128:
      raise ValueError("Too many files in PS4 trophy directory.")
    for entry in entries:
      match = _TROPHY_FILE.fullmatch(entry.name)
      if match is None:
        continue
      index = int(match.group(1))
      if not _plain_file(entry):
        raise ValueError("An installed PS4 trophy pack is not a local file.")
      indices.add(index)
  # Some collections number their packs 01 through N. Only accept that
  # layout when a complete sequence accounts for every binding in the file.
  if len(ids) > 1 and indices == set(range(1, len(ids) + 1)):
    sets = ids
  else:
    if any(index >= len(ids) for index in indices):
      raise ValueError("An installed PS4 trophy pack has no verified binding.")
    sets = tuple(ids[index] for index in sorted(indices))
  if not sets or None in sets or len(set(sets)) != len(sets):
    raise ValueError("Missing or duplicate PS4 trophy bindings.")
  return tuple(set_id for set_id in sets if set_id is not None)


def _json_object(root: Path, relative: str) -> dict[str, Any]:
  value = json.loads(read_shadps4_file(root / relative, _MAX_METADATA_BYTES))
  if not isinstance(value, dict):
    raise ValueError("Invalid shadPS4 settings.")
  return value


def _data_root(cwd: Path, home: Path) -> Path:
  # shadPS4 checks for portable data relative to the launch working directory.
  portable = cwd / "user"
  return _plain_dir(portable if portable.exists() or portable.is_symlink() else home / ".local/share/shadPS4")


def _general_settings(data_root: Path) -> dict[str, Any]:
  general = _json_object(data_root, "config.json").get("General", {})
  if not isinstance(general, dict):
    raise ValueError("Invalid shadPS4 general settings.")
  return general


def _serial_candidates(directory: Path, serial: str, *, core: bool) -> set[Path]:
  if core and _plain_file(directory / "eboot.bin") and _plain_file(directory / "sce_sys/param.sfo"):
    # The core does not descend into the game data of a different game.
    return {directory} if directory.name == serial else set()
  return {path for path in (directory / serial, directory / f"{serial}.zar")
          if path.exists() or path.is_symlink()}


def _nested_serial_candidates(roots: set[Path], serial: str) -> set[Path]:
  pending = [(root, 0) for root in roots]
  visited: set[Path] = set()
  matches: set[Path] = set()
  scanned = 0
  while pending:
    directory, depth = pending.pop()
    if directory in visited:
      continue
    visited.add(directory)
    matches.update(_serial_candidates(directory, serial, core=True))
    if depth >= _CORE_SEARCH_DEPTH or (_plain_file(directory / "eboot.bin")
                                      and _plain_file(directory / "sce_sys/param.sfo")):
      continue
    for child in directory.iterdir():
      scanned += 1
      if scanned > _MAX_SEARCH_ENTRIES:
        raise ValueError("shadPS4 install folder search limit reached.")
      if not child.is_symlink() and child.is_dir():
        pending.append((child, depth + 1))
  return matches


def _serial_game(serial: str, cwd: Path, home: Path, *, core: bool) -> Path:
  relative = cwd / serial
  if relative.exists() or relative.is_symlink():
    matches = {relative}
  else:
    entries = _general_settings(_data_root(cwd, home)).get("install_dirs", [])
    if not isinstance(entries, list) or len(entries) > _MAX_INSTALL_DIRS:
      raise ValueError("Invalid shadPS4 install directories.")
    roots: set[Path] = set()
    for entry in entries:
      if not isinstance(entry, dict) or type(entry.get("enabled")) is not bool or not isinstance(entry.get("path"), str):
        raise ValueError("Invalid shadPS4 install directory.")
      if not entry["enabled"]:
        continue
      setting = Path(entry["path"])
      try:
        roots.add(_plain_dir(_local_path(setting if setting.is_absolute() else cwd / setting, home)))
      except FileNotFoundError:
        continue
    matches = {match for root in roots for match in _serial_candidates(root, serial, core=core)}
    # The core tries all direct matches before searching subdirectories.
    # QtLauncher uses the direct children of its configured game folders.
    if not matches and core:
      matches = _nested_serial_candidates(roots, serial)
  if len(matches) != 1:
    raise ValueError("Expected one shadPS4 installation for the requested title ID.")
  game, = matches
  if game.suffix == ".zar":
    raise ValueError("Archived shadPS4 games are not supported.")
  game = _plain_dir(game)
  if _installed_game(game).title_id != serial:
    raise ValueError("Installed shadPS4 title ID does not match the shortcut.")
  return game


def _profile_entries(data_root: Path) -> list[Any]:
  users = _json_object(data_root, "users.json").get("Users", {})
  entries = users.get("user") if isinstance(users, dict) else None
  if not isinstance(entries, list) or not 1 <= len(entries) <= 64:
    raise ValueError("No shadPS4 users.")
  return entries


def _primary_users(entries: list[Any]) -> list[Any]:
  return [user.get("user_id") for user in entries if isinstance(user, dict)
          and type(user.get("player_index")) is int and user["player_index"] == 1]


def _profile_home(data_root: Path, home: Path, *, allow_uninitialized: bool = False) -> tuple[Path, int | None]:
  general = _general_settings(data_root)
  configured = general.get("home_dir", "")
  if not isinstance(configured, str):
    raise ValueError("Invalid shadPS4 home setting.")
  user_home = _local_path(Path(configured), home) if configured else data_root / "home"
  if not allow_uninitialized or user_home.exists() or user_home.is_symlink():
    user_home = _plain_dir(user_home)
  language = general.get("console_language")
  return user_home, language if type(language) is int and 0 <= language <= 30 else None


@dataclass(frozen=True)
class _ProviderProfile:
  profile_id: str
  name: str | None
  is_primary: bool
  trophy_root: Path


def _provider_profiles(data_root: Path, user_home: Path, entries: list[Any]) -> list[_ProviderProfile]:
  users = [(user["user_id"], user) for user in entries if isinstance(user, dict)
           and type(user.get("user_id")) is int and 0 < user["user_id"] <= 0x7fffffff]
  id_counts = Counter(user_id for user_id, _ in users)
  active = _primary_users(entries)
  primary = active[0] if len(active) == 1 and type(active[0]) is int else None
  profiles = []
  for user_id, user in users:
    if id_counts[user_id] != 1:
      continue
    directory = user_home / str(user_id) / "trophy"
    try:
      if directory.resolve() != directory or (directory.exists() and not directory.is_dir()):
        continue
    except (OSError, RuntimeError):
      continue
    digest = hashlib.sha256(json.dumps((str(data_root), str(directory)), ensure_ascii=True).encode("ascii")).hexdigest()
    name = user.get("user_name")
    name = name.strip() if isinstance(name, str) else ""
    profiles.append(_ProviderProfile(digest, name if 0 < len(name) <= 96 and name.isprintable() else None,
                                     user_id == primary, directory))
  return profiles


def discover_shadps4_provider_profiles(
  shortcut: Mapping[str, Any], home: Path,
) -> list[tuple[str, str | None, bool]] | None:
  """Return local profiles reachable through a verified shadPS4 Steam shortcut."""
  try:
    home = home.resolve(strict=True)
    launch = _launch(shortcut, home)
  except (OSError, ValueError, RuntimeError):
    return None
  if launch is None:
    return None
  try:
    data_root = _data_root(launch.cwd, home)
    entries = _profile_entries(data_root)
    user_home, _ = _profile_home(data_root, home, allow_uninitialized=True)
    return [(profile.profile_id, profile.name, profile.is_primary)
            for profile in _provider_profiles(data_root, user_home, entries)]
  except (OSError, ValueError, RuntimeError):
    return []


def _profile(cwd: Path, home: Path, provider_profile_id: str | None = None) -> tuple[Path, Path, int | None]:
  data_root = _data_root(cwd, home)
  entries = _profile_entries(data_root)
  if provider_profile_id is not None:
    user_home, language = _profile_home(data_root, home, allow_uninitialized=True)
    for profile in _provider_profiles(data_root, user_home, entries):
      if profile.profile_id == provider_profile_id:
        return data_root, _plain_dir(profile.trophy_root), language
    raise ValueError("The shadPS4 provider profile is outside this installation.")

  active = _primary_users(entries)
  if len(active) != 1 or type(active[0]) is not int or not 0 < active[0] <= 0x7fffffff:
    raise ValueError("No unique shadPS4 primary local user.")
  if sum(isinstance(user, dict) and user.get("user_id") == active[0] for user in entries) != 1:
    raise ValueError("Duplicate shadPS4 user.")
  user_home, language = _profile_home(data_root, home)
  trophy_root = _plain_dir(user_home / str(active[0]) / "trophy")
  return data_root, trophy_root, language


def _trophy_popup_config(data_root: Path, title_id: str, config_mode: str) -> tuple[Path, str, bool] | None:
  # The clean config enables native popups. Global mode skips game overrides.
  if config_mode not in ("global", "game"):
    return None
  global_settings = _general_settings(data_root)
  game_settings = {}
  if config_mode == "game":
    try:
      game_settings = _json_object(data_root, f"custom_configs/{title_id}.json").get("General", {})
    except FileNotFoundError:
      pass
    if not isinstance(game_settings, dict):
      raise ValueError("Invalid shadPS4 per-game general settings.")
  # New builds use one switch for system and trophy popups. Ignore stale trophy
  # overrides when the saved settings use the new notification keys.
  notification_keys = ("notification_popup_disabled", "notification_duration", "notification_side")
  shared = any(
    name in global_settings or name in game_settings for name in notification_keys
  )
  key = "notification_popup_disabled" if shared else "trophy_popup_disabled"
  source = data_root / (f"custom_configs/{title_id}.json" if key in game_settings else "config.json")
  kind = "shadps4-notifications" if shared else "shadps4"
  return source, kind, game_settings.get(key, global_settings.get(key)) is True


def _trophy_popups_disabled(data_root: Path, title_id: str, config_mode: str) -> bool:
  config = _trophy_popup_config(data_root, title_id, config_mode)
  return config is not None and config[2]


def _toast_identity(
  game: _InstalledGame, user_trophy_root: Path, set_ids: tuple[str, ...], viewer: str,
) -> tuple[str, str]:
  def digest(fields: object) -> str:
    return hashlib.sha256(json.dumps(fields, ensure_ascii=True).encode("ascii")).hexdigest()

  source = digest((str(game.roots[-1]), game.title_id, str(user_trophy_root), set_ids, viewer))
  stamps = []
  for set_id in set_ids:
    info = (user_trophy_root / f"{set_id}.xml").lstat()
    if not stat.S_ISREG(info.st_mode):
      raise ValueError("Invalid shadPS4 trophy progress file.")
    stamps.append((info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns))
  return source, digest((source, stamps))


def load_shadps4_shortcut_trophies(
  app_id: str, steam_id64: str, *, home: Path, diagnose: Callable[[str], None] | None = None,
  toast_revision: str | None = None,
  configure_popup: Callable[[Path, str], str] | None = None,
  allow_shared_popup_mute: bool = False,
  include_artwork: bool = True,
  provider_profile_id: str | None = None,
  expected_title_id: str | None = None,
) -> dict[str, Any]:
  """Read a verified installed PS4 game's local trophies for the selected Steam shortcut."""
  if expected_title_id is not None and not _TITLE_ID.fullmatch(expected_title_id):
    return {"status": "unavailable"}
  if not re.fullmatch(r"[0-9]{10}", app_id) or not 1 << 31 <= int(app_id) < 1 << 32:
    return {"status": "unmatched"}
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return {"status": "unavailable"}
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < 1 << 32:
    return {"status": "unavailable"}
  stage = "shortcut-read"
  try:
    home = home.resolve(strict=True)
    shortcut = _find_shortcut(home, account_id, int(app_id))
    stage = "launcher-or-target"
    launch = _launch(shortcut, home) if shortcut is not None else None
    if launch is None:
      if diagnose is not None:
        diagnose(stage)
      return {"status": "unmatched"}
    media, cwd = launch.media, launch.cwd
    stage = "installed-game"
    game = _installed_game(media)
    if expected_title_id is not None and game.title_id != expected_title_id:
      return {"status": "unmatched"}
    if configure_popup is not None:
      popup = _trophy_popup_config(_data_root(cwd, home), game.title_id, launch.config_mode)
      if popup is None or _find_shortcut(home, account_id, int(app_id)) != shortcut:
        return {"status": "unavailable"}
      path, kind, disabled = popup
      # A newly installed nightly can still be launching with old JSON keys.
      if kind == "shadps4" and allow_shared_popup_mute:
        return {"status": configure_popup(path, "shadps4-compat")}
      return {"status": "ready" if disabled else configure_popup(path, kind)}
    stage = "game-trophy-set"
    game_sets = _game_trophy_sets(game)
    try:
      stage = "active-emulator-profile"
      profile = _profile(cwd, home, provider_profile_id)
      data_root, user_trophy_root, language = profile
      identity = None
      if toast_revision is not None:
        stage = "trophy-popup-settings"
        if not _trophy_popups_disabled(data_root, game.title_id, launch.config_mode):
          return {"status": "disabled"}
        stage = "trophy-progress-revision"
        identity = _toast_identity(game, user_trophy_root, game_sets, steam_id64)
        if identity[1] == toast_revision:
          return {"status": "unchanged"}
      stage = "local-trophy-data"
      sets = read_shadps4_trophy_sets(
        trophy_root=_plain_dir(data_root / "trophy"), user_trophy_root=user_trophy_root,
        set_ids=game_sets, language=language, include_artwork=include_artwork,
      )
    except FileNotFoundError:
      if diagnose is not None:
        diagnose(stage + "-missing")
      return {"status": "unavailable", "reason": "needs-initialization"}
    stage = "identity-recheck"
    if (_find_shortcut(home, account_id, int(app_id)) != shortcut or _launch(shortcut, home) != launch
        or _profile(cwd, home, provider_profile_id) != profile
        or _installed_game(media) != game or _game_trophy_sets(game) != game_sets):
      if diagnose is not None:
        diagnose(stage)
      return {"status": "unavailable"}
    history_owner = hashlib.sha256(json.dumps((str(data_root), str(user_trophy_root)),
                                              ensure_ascii=True).encode("ascii")).hexdigest()
    if identity is not None:
      if (not _trophy_popups_disabled(data_root, game.title_id, launch.config_mode)
          or _toast_identity(game, user_trophy_root, game_sets, steam_id64) != identity):
        return {"status": "unavailable"}
      source, revision = identity
      return {"status": "ready", "accountId": history_owner, "titleId": game.title_id,
              "source": source, "revision": revision, "achievements": [
        {"id": f"{trophy_set['setId']}:{row['id']}", "title": row["title"], "grade": row["grade"],
         "unlocked": row["unlocked"], **({"unlockedAt": row["unlockedAt"]} if "unlockedAt" in row else {}),
         **({"iconUrl": row["iconUrl"]} if row["unlocked"] and "iconUrl" in row else {})}
        for trophy_set in sets for row in trophy_set["trophies"]
      ]}
    trophies = []
    for trophy_set in sets:
      set_id = trophy_set["setId"]
      group_titles = {group["id"]: group["title"] for group in trophy_set["groups"]}
      for trophy in trophy_set["trophies"]:
        group_title = group_titles.get(trophy.get("groupId"))
        row = {**trophy, "id": f"{set_id}:{trophy['id']}", "setId": set_id, "setTitle": trophy_set["title"]}
        if group_title is not None:
          row["groupTitle"] = group_title
        trophies.append(row)
    return {
      "status": "matched", "accountId": history_owner, "appId": int(app_id), "titleId": game.title_id, "title": game.title,
      "trophies": trophies, "total": len(trophies), "unlocked": sum(row["unlocked"] for row in trophies),
    }
  except (OSError, RuntimeError, ValueError, subprocess.SubprocessError):
    if diagnose is not None:
      diagnose(stage)
    return {"status": "unavailable"}


def _game_icon(game: _InstalledGame, *, byte_limit: int) -> str | None:
  for root in game.roots:
    try:
      icon = read_shadps4_file(root / "sce_sys/icon0.png", byte_limit)
    except (OSError, ValueError):
      continue
    if _png_is_valid(icon):
      return "data:image/png;base64," + base64.b64encode(icon).decode("ascii")
  return None


def load_shadps4_shortcut_game_info(
  app_id: str, steam_id64: str, *, home: Path, provider_icon: bool = False,
) -> dict[str, Any]:
  """Read local PS4 game metadata independently from trophy and profile files."""
  if not re.fullmatch(r"[0-9]{10}", app_id) or not 1 << 31 <= int(app_id) < 1 << 32:
    return {"status": "unmatched"}
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return {"status": "unavailable"}
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < 1 << 32:
    return {"status": "unavailable"}
  try:
    home = home.resolve(strict=True)
    shortcut = _find_shortcut(home, account_id, int(app_id))
    launch = _launch(shortcut, home) if shortcut is not None else None
    if launch is None:
      return {"status": "unmatched"}
    media = launch.media
    game = _installed_game(media)
    icon_limit = _MAX_PROVIDER_GAME_ICON_BYTES if provider_icon else _MAX_GAME_ICON_BYTES
    icon = _game_icon(game, byte_limit=icon_limit)
    if (_find_shortcut(home, account_id, int(app_id)) != shortcut or _launch(shortcut, home) != launch
        or _installed_game(media) != game):
      return {"status": "unavailable"}
    return {
      "status": "ready", "appId": int(app_id), "titleId": game.title_id, "title": game.title,
      "media": "Installed game",
      **({"version": game.version} if game.version else {}),
      **({"artwork": icon, "artworkType": "icon"} if icon else {}),
    }
  except (OSError, RuntimeError, ValueError):
    return {"status": "unavailable"}
