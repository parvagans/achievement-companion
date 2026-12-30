from __future__ import annotations

import base64
import configparser
import json
import os
import re
import shlex
import stat
import struct
import subprocess
import time
from binascii import crc32
from functools import lru_cache
from hashlib import sha256
from itertools import islice
from pathlib import Path
from typing import Any, Callable, Mapping, NamedTuple

from .emulator_storage import is_local_emulator_storage
from .optical_device import open_optical_device, optical_device_path, optical_open_failure
from .steam_shortcuts import _STEAM_USERDATA_ROOT_CANDIDATES, parse_steam_shortcuts_vdf
from .tls import sanitize_backend_runtime_environment


_STEAM_INDIVIDUAL_ID_BASE = 76561197960265728
_SET_ID = re.compile(r"NPWR[0-9]{5}_[0-9]{2}\Z")
_USER_ID = re.compile(r"[0-9]{8}\Z")
_TITLE_ID = re.compile(r"[A-Z]{4}[0-9]{5}\Z")
_GAME_ID_ARG = re.compile(r"%RPCS3_GAMEID%:([A-Z]{4}[0-9]{5})\Z")
_ESCAPED_GAME_ID_ARG = re.compile(r"%%RPCS3_GAMEID%%:[A-Z]{4}[0-9]{5}\Z")
_EMUDECK_LAUNCHER = ("Emulation", "tools", "launchers", "rpcs3.sh")
_LSFG_WRAPPERS = ("lsfg", ".local/bin/lsfg-vk-experimental")
_APPIMAGE = re.compile(r"rpcs3(?:[-_][a-z0-9._-]+)?\.appimage\Z")
_RTC_UNIX_EPOCH_US = 62135596800000000
_MAX_ICON_BYTES = 96 * 1024
_MAX_TOTAL_ICON_BYTES = 512 * 1024
_MAX_TROPHY_SETS = 64
_MAX_TROPHIES = 1000
_MAX_CONFIG_BYTES = 512 * 1024
_MAX_SHORTCUTS_BYTES = 8 * 1024 * 1024
_SYSTEM_PYTHON = Path("/usr/bin/python3")
_ISO_HELPER = Path(__file__).resolve().parents[2] / "bin/ac-rpcs3-iso"
_ARTWORK_HELPER = _ISO_HELPER.with_name("ac-rpcs3-artwork")
_MAX_SFO_BYTES = 64 * 1024
_MAX_GAME_ARTWORK_BYTES = 512 * 1024
_MAX_LOCAL_USERNAME_BYTES = 256
_MAX_LOCAL_USER_ENTRIES = 128


class _TrophyMatchUnavailable(ValueError):
  def __init__(self, reason: str, *, probe: dict[str, bool | int | str] | None = None):
    super().__init__(reason)
    self.probe = probe


def _validated_trophy_set_ids(values: Any) -> tuple[str, ...]:
  if (not isinstance(values, list) or not 1 <= len(values) <= _MAX_TROPHY_SETS
      or any(not isinstance(value, str) or not _SET_ID.fullmatch(value) for value in values)
      or len(set(values)) != len(values)):
    return ()
  return tuple(sorted(values))


def normalize_disc_identity(value: Mapping[str, Any]) -> dict[str, Any] | None:
  serial, title = value.get("serial"), value.get("title")
  if (not isinstance(serial, str) or not _TITLE_ID.fullmatch(serial)
      or not isinstance(title, str) or not 0 < len(title.strip()) <= 256):
    return None
  if "setIds" in value:
    sets = _validated_trophy_set_ids(value["setIds"])
    if len(sets) < 2 or "setId" in value:
      return None
    return {"serial": serial, "title": title.strip(), "setIds": list(sets)}
  set_id = value.get("setId")
  if isinstance(set_id, str) and _SET_ID.fullmatch(set_id):
    return {"serial": serial, "title": title.strip(), "setId": set_id}
  return None


def _resolved_in(path: Path, root: Path) -> Path:
  resolved = path.resolve(strict=True)
  if not resolved.is_relative_to(root.resolve(strict=True)):
    raise ValueError("Path leaves its expected directory.")
  return resolved


def _user_path(path: Path, home: Path) -> Path:
  if not path.is_absolute():
    raise ValueError("Expected an absolute path.")
  resolved = path.resolve(strict=True)
  if not is_local_emulator_storage(resolved, home):
    raise ValueError("Path leaves the local user's storage.")
  return resolved


def _stamp(value: os.stat_result) -> tuple[int, int, int, int]:
  return value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns


def _read_file(path: Path, size_limit: int) -> bytes:
  # O_NONBLOCK prevents a replaced path from blocking this worker on a FIFO.
  flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
  with os.fdopen(os.open(path, flags), "rb") as stream:
    before = os.fstat(stream.fileno())
    if not stat.S_ISREG(before.st_mode) or before.st_size > size_limit:
      raise ValueError("Unexpected file type or size.")
    data = stream.read(size_limit + 1)
    after = os.fstat(stream.fileno())
    if len(data) != before.st_size or before.st_ctime_ns != after.st_ctime_ns or _stamp(before) != _stamp(path.stat()):
      raise ValueError("File was changed during the read.")
    return data


def _find_shortcut(home: Path, app_id: int, account_id: int) -> Mapping[str, Any] | None:
  candidates = []
  entered_files: set[Path] = set()
  for parts in _STEAM_USERDATA_ROOT_CANDIDATES:
    try:
      root = _resolved_in(home.joinpath(*parts), home)
      expected = root / str(account_id) / "config/shortcuts.vdf"
      file = _resolved_in(expected, root)
    except FileNotFoundError:
      continue
    if file != expected:
      raise ValueError("Shortcut file is outside the Steam account's userdata.")
    if file in entered_files:
      continue
    entered_files.add(file)
    shortcuts = parse_steam_shortcuts_vdf(_read_file(file, _MAX_SHORTCUTS_BYTES))
    candidates.extend(row for row in shortcuts.values() if row.get("appid") == app_id)
    if len(candidates) > 1:
      raise ValueError("More than one Steam shortcut has this app ID.")
  return candidates[0] if candidates else None


class _Launch(NamedTuple):
  config_root: Path
  target: str
  user_override: str | None


def _desktop_command(path: Path, home: Path) -> list[str] | None:
  text = _read_file(_user_path(path, home), _MAX_CONFIG_BYTES).decode("utf-8-sig")
  commands = [line[5:] for line in text.splitlines() if line.startswith("Exec=")]
  if len(commands) != 1:
    return None
  parser = configparser.ConfigParser(interpolation=None)
  try:
    parser.read_string(text)
  except configparser.Error:
    return None
  command = commands[0].strip()
  if (parser.get("Desktop Entry", "Type", fallback="Application") != "Application"
      or parser.get("Desktop Entry", "Exec", fallback=None) != command):
    return None
  return _static_launch_tokens(command.replace("%%", "%"))


def _static_launch_tokens(command: str) -> list[str] | None:
  if any(symbol in command for symbol in ("$", "`", "#", "\n", "\r")):
    return None
  lexer = shlex.shlex(command, posix=True, punctuation_chars=True)
  lexer.whitespace_split = True
  tokens = list(lexer)
  if any(token and all(char in lexer.punctuation_chars for char in token) for token in tokens):
    return None
  return tokens


def _launch_command(shortcut: Mapping[str, Any], home: Path) -> _Launch | None:
  executable = shortcut.get("exe") or shortcut.get("Exe")
  launch_options = shortcut.get("LaunchOptions") or shortcut.get("launchoptions") or ""
  start_dir = shortcut.get("StartDir") or shortcut.get("startdir") or ""
  if not all(isinstance(value, str) and len(value) <= 8192 for value in (executable, launch_options, start_dir)):
    return None
  command = shlex.split(executable)
  options = shlex.split(launch_options)
  if "%command%" in options:
    # Steam puts its verified shortcut at this placeholder. For known frame
    # generation wrappers, keep only the emulator arguments after it.
    wrapped = _static_launch_tokens(launch_options)
    if (wrapped is None or wrapped.count("%command%") != 1 or "%command%" in command
        or not re.search(r"(?<!\S)%command%(?!\S)", launch_options)):
      return None
    split = wrapped.index("%command%")
    if split > 1 or (split == 1 and not any(
        wrapped[0] in (f"~/{name}", (home / name).as_posix()) for name in _LSFG_WRAPPERS)):
      return None
    options = wrapped[split + 1:]
  return _parse_launch(command + options, start_dir, home)


def _parse_launch(command: list[str], start_dir: str, home: Path, *, desktop: bool = False) -> _Launch | None:
  if not command or len(command) > 64:
    return None
  launcher = Path(command[0])
  arguments = command[1:]
  emudeck = launcher.parts[-4:] == _EMUDECK_LAUNCHER
  if emudeck and desktop:
    return None
  if str(launcher) in ("flatpak", "/usr/bin/flatpak"):
    if arguments[:2] != ["run", "net.rpcs3.RPCS3"] or not Path("/usr/bin/flatpak").is_file():
      return None
    config_root = home / ".var/app/net.rpcs3.RPCS3/config/rpcs3"
    arguments = arguments[2:]
  else:
    if launcher.name.lower() == "rpcs3" and not launcher.is_absolute():
      if str(launcher) != "rpcs3":
        return None
      launcher = Path("/usr/bin/rpcs3")
    if str(launcher) == "/usr/bin/rpcs3":
      if not launcher.is_file():
        return None
    else:
      if not (emudeck or _APPIMAGE.fullmatch(launcher.name.lower())) or not _user_path(launcher, home).is_file():
        return None
    config_root = home / ".config/rpcs3"

  targets = []
  user = None
  remaining = iter(arguments)
  for arg in remaining:
    if arg == "--":
      break  # RPCS3 passes the remaining arguments to the emulated game.
    if arg in ("--no-gui", "--fullscreen"):
      continue
    if arg == "--user-id" or arg.startswith("--user-id="):
      value = arg.partition("=")[2] if "=" in arg else next(remaining, "")
      if user is not None or not _USER_ID.fullmatch(value) or int(value) == 0:
        return None
      user = value
    elif arg.startswith("-"):
      return None
    else:
      targets.append(arg)
  # RPCS3 boots the first operand and can pass a trailing game-ID token to the game.
  if (len(targets) == 2 and (Path(targets[0]).is_absolute() or optical_device_path(targets[0]) is not None)
      and (_GAME_ID_ARG.fullmatch(targets[1]) or _ESCAPED_GAME_ID_ARG.fullmatch(targets[1]))):
    targets.pop()
  if len(targets) != 1 or not targets[0]:
    return None
  target = targets[0]
  if _GAME_ID_ARG.fullmatch(target):
    return _Launch(config_root, target, user)
  if optical_device_path(target) is not None:
    return None if desktop else _Launch(config_root, target, user)

  path = Path(target)
  if not path.is_absolute():
    working_directory = shlex.split(start_dir)
    if len(working_directory) != 1 or not Path(working_directory[0]).is_absolute():
      return None
    path = Path(working_directory[0]) / path
  if emudeck and path.suffix == ".desktop":
    # EmuDeck forwards the entry's Exec command. Inspect it without running it.
    if len(arguments) != 1:
      return None
    nested = _desktop_command(path, home)
    return _parse_launch(nested, "", home, desktop=True) if nested is not None else None
  return _Launch(config_root, str(path), user)


def _dev_hdd0(config_root: Path, home: Path) -> Path:
  vfs_path = config_root / "vfs.yml"
  values: dict[str, str] = {}
  try:
    text = _read_file(_resolved_in(vfs_path, config_root), _MAX_CONFIG_BYTES).decode("utf-8-sig")
  except FileNotFoundError:
    text = ""
  # RPCS3 writes these two root mappings as strings, which are the only YAML
  # entries needed here. Decline aliases, multiline and duplicate mappings.
  for line in text.splitlines():
    if not line or line[0].isspace():
      continue
    key, separator, value = line.partition(":")
    key = key.strip().strip("'\"")
    if key not in ("$(EmulatorDir)", "/dev_hdd0/") or not separator:
      continue
    if key in values:
      raise ValueError("Duplicate RPCS3 VFS setting.")
    value = value.strip()
    if value.startswith(("'", '"')):
      tokens = shlex.split(value, comments=True)
      if len(tokens) != 1:
        raise ValueError("Unsupported RPCS3 VFS setting.")
      value = tokens[0]
    else:
      value = value.partition(" #")[0].strip()
    if value.startswith(("&", "*", ">", "|", "[", "{", "!")):
      raise ValueError("Unsupported RPCS3 VFS setting.")
    values[key] = value

  emulator_dir = Path(values.get("$(EmulatorDir)") or config_root)
  hdd_value = values.get("/dev_hdd0/") or "$(EmulatorDir)dev_hdd0/"
  hdd0 = Path(hdd_value.replace("$(EmulatorDir)", f"{emulator_dir}/"))
  return _user_path(hdd0, home)


def _selected_user(config_root: Path, hdd0: Path, override: str | None = None) -> str:
  if override is not None:
    if not _is_user_directory(_resolved_in(hdd0 / "home", hdd0), override):
      raise ValueError("Missing or linked RPCS3 account directory.")
    return override
  settings_file = config_root / "GuiConfigs/persistent_settings.dat"
  parser = configparser.ConfigParser(interpolation=None)
  try:
    parser.read_string(_read_file(_resolved_in(settings_file, config_root), _MAX_CONFIG_BYTES).decode("utf-8-sig"))
    user = parser.get("Users", "active_user", fallback="").strip()
  except FileNotFoundError:
    user = ""
  user_home = _resolved_in(hdd0 / "home", hdd0)
  if user:
    if not _USER_ID.fullmatch(user) or int(user) < 1:
      raise ValueError("Invalid active RPCS3 user.")
    if not _is_user_directory(user_home, user):
      raise ValueError("Missing or linked RPCS3 account directory.")
    return user

  # A single numeric user directory is unambiguous even before GUI settings
  # have been written. Never select a user by finding which one has a trophy.
  entries = list(islice(user_home.iterdir(), _MAX_LOCAL_USER_ENTRIES + 1))
  users = [entry.name for entry in entries if _USER_ID.fullmatch(entry.name) and int(entry.name) > 0 and entry.is_dir()]
  if len(entries) > _MAX_LOCAL_USER_ENTRIES or len(users) != 1 or not _is_user_directory(user_home, users[0]):
    raise ValueError("No unambiguous RPCS3 user.")
  return users[0]


def _is_user_directory(user_home: Path, user: str) -> bool:
  expected = user_home / user
  return expected.is_dir() and _resolved_in(expected, user_home) == expected


def _local_user_ids(user_home: Path) -> list[str]:
  entries = list(islice(user_home.iterdir(), _MAX_LOCAL_USER_ENTRIES + 1))
  if len(entries) > _MAX_LOCAL_USER_ENTRIES:
    raise ValueError("Too many RPCS3 user directory entries.")
  return sorted(entry.name for entry in entries if _USER_ID.fullmatch(entry.name)
                and int(entry.name) > 0 and stat.S_ISDIR(entry.lstat().st_mode))


def _provider_profile_id(config_root: Path, hdd0: Path, user: str) -> str:
  return sha256(os.fsencode(config_root) + b"\0" + os.fsencode(hdd0) + b"\0" + user.encode("ascii")).hexdigest()


def _provider_profile_name(user_dir: Path) -> str | None:
  path = user_dir / "localusername"
  try:
    if _resolved_in(path, user_dir) != path:
      return None
    name = _read_file(path, _MAX_LOCAL_USERNAME_BYTES).decode("utf-8-sig").strip()
  except (OSError, RuntimeError, ValueError):
    return None
  return name if 0 < len(name) <= 64 and name.isprintable() else None


def discover_rpcs3_provider_profiles(
  shortcut: Mapping[str, Any], home: Path,
) -> list[tuple[str, str | None, bool]] | None:
  """Return available local profiles and mark the profile the shortcut uses by default."""
  try:
    home = home.resolve(strict=True)
    launch = _launch_command(shortcut, home)
  except (OSError, RuntimeError, ValueError, configparser.Error):
    return None
  if launch is None:
    return None
  try:
    config_root = _resolved_in(launch.config_root, home)
    hdd0 = _dev_hdd0(config_root, home)
    user_home = _resolved_in(hdd0 / "home", hdd0)
    try:
      active = _selected_user(config_root, hdd0, launch.user_override)
    except (OSError, RuntimeError, ValueError, configparser.Error):
      active = None
    if launch.user_override is not None:
      users = [active] if active is not None else []
    else:
      users = _local_user_ids(user_home)
    return [(_provider_profile_id(config_root, hdd0, user), _provider_profile_name(user_home / user), user == active)
            for user in users if _is_user_directory(user_home, user)]
  except (OSError, RuntimeError, ValueError, configparser.Error):
    return []


def _provider_user(config_root: Path, hdd0: Path, override: str | None, profile_id: str | None) -> str:
  if profile_id is None or override is not None:
    user = _selected_user(config_root, hdd0, override)
    if profile_id is None or _provider_profile_id(config_root, hdd0, user) == profile_id:
      return user
  else:
    user_home = _resolved_in(hdd0 / "home", hdd0)
    for user in _local_user_ids(user_home):
      if _provider_profile_id(config_root, hdd0, user) == profile_id and _is_user_directory(user_home, user):
        return user
  raise ValueError("RPCS3 profile no longer matches the shortcut.")


def _parse_game_sfo(data: bytes) -> dict[str, str] | None:
  if len(data) < 20 or data[:4] != b"\x00PSF":
    return None
  keys, values, count = struct.unpack_from("<III", data, 8)
  if not 20 + count * 16 <= keys <= values <= len(data) or count > 256:
    return None
  fields: dict[str, str] = {}
  seen: set[bytes] = set()
  for index in range(count):
    key_offset, data_format, size, capacity, offset = struct.unpack_from("<HHIII", data, 20 + index * 16)
    start = keys + key_offset
    end = data.find(b"\0", start, values)
    if end < 0:
      return None
    key = data[start:end]
    if key not in (b"TITLE_ID", b"TITLE", b"APP_VER", b"VERSION"):
      continue
    field = key.decode("ascii")
    if key in seen or data_format != 0x0204 or not 1 <= size <= capacity or values + offset + size > len(data):
      if key == b"TITLE_ID":
        return None
      fields.pop(field, None)
      seen.add(key)
      continue
    seen.add(key)
    try:
      value = data[values + offset:values + offset + size].rstrip(b"\0").decode("utf-8")
    except UnicodeDecodeError:
      if key == b"TITLE_ID":
        return None
      continue
    if value and all(char.isprintable() for char in value):
      fields[field] = value
  return fields if _TITLE_ID.fullmatch(fields.get("TITLE_ID", "")) else None


def _registry_path(config_root: Path, serial: str) -> Path | None:
  try:
    config = _read_file(_resolved_in(config_root / "games.yml", config_root), _MAX_CONFIG_BYTES)
  except FileNotFoundError:
    return None
  registered = None
  # Only top-level path scalars from RPCS3's own serial-to-path registry.
  for line in config.decode("utf-8-sig").splitlines():
    key, separator, value = line.partition(":")
    if not separator or key.strip().strip("\"'") != serial:
      continue
    if registered is not None or line[0].isspace():
      raise ValueError("Duplicate or nested RPCS3 registry entry.")
    value = value.strip()
    if value.startswith('"'):
      value = json.loads(value)
    elif value.startswith("'") and value.endswith("'"):
      value = value[1:-1].replace("''", "'")
    else:
      value = value.partition(" #")[0].strip()
    if not isinstance(value, str) or any(char in value for char in "\0\r\n") or not Path(value).is_absolute():
      raise ValueError("Invalid RPCS3 registry path.")
    registered = Path(value)
  return registered


def _game_media(target: str, hdd0: Path, home: Path, config_root: Path) -> tuple[Path, str | None]:
  installed = _GAME_ID_ARG.fullmatch(target)
  if installed is None:
    return _user_path(Path(target), home), None

  serial = installed[1]
  registered = _registry_path(config_root, serial)
  if registered is not None:
    registered = _user_path(registered, home)
    if registered.suffix.lower() == ".iso" and registered.is_file():
      return registered, serial
    # RPCS3 may boot a registered disc ahead of installed patch data.
    if registered.is_dir() and any(
      (registered / path).is_file() for path in ("USRDIR/EBOOT.BIN", "PS3_GAME/USRDIR/EBOOT.BIN")
    ):
      return registered, serial
  return _resolved_in(hdd0 / "game" / serial, hdd0), serial


def _optical_probe_fields(value: object) -> dict[str, bool | int | str]:
  if not isinstance(value, dict):
    return {}
  fields: dict[str, bool | int | str] = {}
  for name in ("bootSector", "bootFileBytes", "sfoSector", "encryptedRegionCount", "candidatesTried",
               "bootRegionStartSector", "bootRegionEndSectorExclusive", "candidateEntriesScanned"):
    count = value.get(name)
    if type(count) is int and 0 <= count <= 0xffffffff:
      fields[name] = count
  for name in ("bootSectorEncrypted", "sfoSectorEncrypted", "bootHeaderVerified", "sfoHeaderVerified",
               "directSfoHeaderValid", "candidateScanLimitReached"):
    flag = value.get(name)
    if type(flag) is bool:
      fields[name] = flag
  for name, choices in (
    ("phase", ("iso-layout", "file-extents", "direct-read", "region-table", "candidate-read", "metadata-header")),
    ("isoTree", ("iso9660", "joliet")),
    ("directBootHeader", ("sce", "elf", "unrecognized")),
  ):
    label = value.get(name)
    if isinstance(label, str) and label in choices:
      fields[name] = label
  return fields


def _iso_metadata(
  game_path: Path, home: Path, config_root: Path, *, game_info: bool = False, optical: bool = False
) -> dict[str, Any]:
  descriptor = None
  try:
    helper = _resolved_in(_ISO_HELPER, _ISO_HELPER.parent)
    interpreter = _resolved_in(_SYSTEM_PYTHON, _SYSTEM_PYTHON.parent)
    if helper != _ISO_HELPER or not helper.is_file() or not interpreter.is_file():
      raise ValueError("The bundled RPCS3 ISO helper is unavailable.")
    sanitize_backend_runtime_environment()
    command = [str(interpreter), "-I", "-B", str(helper), str(game_path), str(home), str(config_root)]
    if game_info:
      command.append("--game-info")
    if optical:
      try:
        descriptor = open_optical_device(game_path)
      except OSError as error:
        raise _TrophyMatchUnavailable(optical_open_failure(error)) from None
      except ValueError:
        raise _TrophyMatchUnavailable("invalid-optical-device") from None
      command.append(f"--optical-fd={descriptor}")
    result = subprocess.run(
      command,
      stdin=subprocess.DEVNULL,
      stdout=subprocess.PIPE,
      stderr=subprocess.DEVNULL,
      check=False,
      timeout=15 if optical else 4,
      pass_fds=() if descriptor is None else (descriptor,),
    )
    output_limit = 96 * 1024 + (4 * ((_MAX_GAME_ARTWORK_BYTES + 2) // 3) if game_info else 0)
    if len(result.stdout) > output_limit:
      raise ValueError("RPCS3 ISO helper returned too much data.")
    if result.returncode != 0:
      if optical and result.stdout:
        failure = json.loads(result.stdout)
        reason = failure.get("reason") if isinstance(failure, dict) else None
        if reason in ("ps3-disc-layout-unverified", "ps3-disc-key-unverified", "ps3-disc-key-unavailable",
                      "ps3-disc-trophy-pack-unverified", "ps3-disc-sfo-unverified", "ps3-disc-boot-unverified",
                      "disc-unreadable"):
          raise _TrophyMatchUnavailable(reason, probe=_optical_probe_fields(failure.get("probe")))
      raise ValueError("RPCS3 disc reader could not verify the media.")
    identity = json.loads(result.stdout)
    sfo = base64.b64decode(identity["sfo"], validate=True)
    sets = identity["sets"]
    if (len(sfo) > _MAX_SFO_BYTES or not isinstance(sets, list) or len(sets) > 64
        or any(not isinstance(item, str) or not _SET_ID.fullmatch(item) for item in sets)
        or len(set(sets)) != len(sets)):
      raise ValueError("Invalid response from RPCS3 ISO helper.")
    identity["sfo"] = sfo
    return identity
  except _TrophyMatchUnavailable:
    raise
  except subprocess.TimeoutExpired:
    raise _TrophyMatchUnavailable("ps3-disc-read-timeout" if optical else "iso-metadata-unavailable") from None
  except (OSError, ValueError, TypeError, KeyError, RuntimeError, subprocess.SubprocessError):
    raise _TrophyMatchUnavailable("disc-unreadable" if optical else "iso-metadata-unavailable") from None
  finally:
    if descriptor is not None:
      os.close(descriptor)


def _valid_trophy_pack(trophy_root: Path, set_id: str) -> bool:
  pack = _resolved_in(trophy_root / set_id / "TROPHY.TRP", trophy_root)
  flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0)
  with os.fdopen(os.open(pack, flags), "rb") as stream:
    metadata = os.fstat(stream.fileno())
    return stat.S_ISREG(metadata.st_mode) and metadata.st_size >= 64 and stream.read(4) == b"\xDC\xA2M\0"


def _game_directory(game_path: Path) -> Path | None:
  if game_path.name.upper() == "EBOOT.BIN" and game_path.parent.name == "USRDIR" and game_path.is_file():
    boot_file = game_path
    game_dir = game_path.parent.parent
  elif game_path.is_dir():
    game_dir = _resolved_in(game_path / "PS3_GAME", game_path) if (game_path / "PS3_GAME").is_dir() else game_path
    boot_file = next((path for name in ("EBOOT.BIN", "eboot.bin") if (path := game_dir / "USRDIR" / name).is_file()), None)
  else:
    return None
  return game_dir if boot_file is not None and _resolved_in(boot_file, game_dir).is_file() else None


def _game_trophy_sets(
  game_path: Path, expected_serial: str | None, home: Path, config_root: Path,
  *, iso_stamp: tuple[int, int, int, int] | None = None,
) -> tuple[tuple[str, ...], str, str] | None:
  if game_path.suffix.lower() == ".iso" and game_path.is_file():
    identity = (_toast_iso_metadata(game_path, home, config_root, iso_stamp)
                if iso_stamp is not None else _iso_metadata(game_path, home, config_root))
    sfo, set_ids = identity["sfo"], identity["sets"]
  else:
    game_dir = _game_directory(game_path)
    if game_dir is None:
      return None
    sfo = _read_file(_resolved_in(game_dir / "PARAM.SFO", game_dir), _MAX_SFO_BYTES)
    trophy_root = _resolved_in(game_dir / "TROPDIR", game_dir)
    entries = list(islice(trophy_root.iterdir(), 65))
    if len(entries) > 64:
      return None
    set_ids = [entry.name for entry in entries if _SET_ID.fullmatch(entry.name)]
    if any(not _valid_trophy_pack(trophy_root, set_id) for set_id in set_ids):
      return None

  fields = _parse_game_sfo(sfo)
  if fields is None or (expected_serial is not None and expected_serial != fields["TITLE_ID"]):
    return None
  sets = _validated_trophy_set_ids(set_ids)
  return (sets, fields.get("TITLE", "")[:256], fields["TITLE_ID"]) if sets else None


@lru_cache(maxsize=8)
def _toast_iso_metadata(game_path: Path, home: Path, config_root: Path,
                        stamp: tuple[int, int, int, int]) -> dict[str, Any]:
  # Opening and probing an ISO on every progress sample is too costly.
  return _iso_metadata(game_path, home, config_root)


def _popup_setting(path: Path, home: Path, previous: bool | None) -> bool | None:
  try:
    config = _read_file(_user_path(path, home), _MAX_CONFIG_BYTES).decode("utf-8-sig")
  except FileNotFoundError:
    return previous
  # RPCS3's emitted YAML nests this setting under Miscellaneous. Only accept
  # its plain mapping and boolean scalars. Ambiguous values keep RPCS3 in charge.
  inside_misc = False
  found_misc = False
  value = None
  for line in config.splitlines():
    if not line.strip() or line.lstrip().startswith("#"):
      continue
    if not line[0].isspace():
      inside_misc = False
      if re.match(r"""^['"]?Miscellaneous['"]?\s*:""", line):
        if found_misc or not re.fullmatch(r"""['"]?Miscellaneous['"]?\s*:\s*(?:\{\}\s*)?(?:#.*)?""", line):
          raise ValueError("Unsupported RPCS3 Miscellaneous config.")
        found_misc = inside_misc = True
      continue
    if inside_misc and re.match(r"""^\s*['"]?Show trophy popups['"]?\s*:""", line):
      match = re.fullmatch(r"""\s*['"]?Show trophy popups['"]?\s*:\s*(true|false)\s*(?:#.*)?""", line)
      if match is None or value is not None:
        raise ValueError("Unsupported RPCS3 trophy popup setting.")
      value = match[1] == "true"
    elif inside_misc and re.match(r"^\s*<<\s*:", line):
      raise ValueError("Unsupported RPCS3 Miscellaneous config.")
  return previous if value is None else value


def _popup_configs(config_root: Path, hdd0: Path, serial: str, game_path: Path | None) -> tuple[Path, Path, list[Path]]:
  custom = [config_root / "custom_configs" / f"config_{serial}.yml"]
  # RPCS3 can prioritize a config alongside the boot path. If multiple boot
  # paths are possible, require all plausible adjacent overrides to agree.
  adjacent = {hdd0 / "game" / serial}
  if game_path is not None:
    adjacent.add(game_path)
    game_dir = _game_directory(game_path)
    if game_dir is not None:
      adjacent.update((game_dir, game_dir / "USRDIR/EBOOT.BIN"))
  sidecars = [sidecar for path in sorted(adjacent) if (sidecar := path.with_name(path.name + ".yml")).exists()]
  return config_root / "config.yml", custom[0], sidecars


def _toast_revision(
  config_root: Path, home: Path, hdd0: Path, serial: str, game_path: Path | None,
  user_dir: Path, directories: list[Path], fingerprint: object,
) -> tuple[str, str] | None:
  global_config, custom, sidecars = _popup_configs(config_root, hdd0, serial, game_path)
  global_enabled = _popup_setting(global_config, home, True)
  if _popup_setting(custom, home, global_enabled) or any(
    _popup_setting(sidecar, home, global_enabled) for sidecar in sidecars
  ):
    return None
  source = sha256(repr((config_root, user_dir, serial, directories, fingerprint)).encode()).hexdigest()
  files = [global_config, custom, *sidecars]
  for directory in directories:
    files.extend(directory / name for name in ("TROPCONF.SFM", "TROPUSR.DAT"))
  stamps = []
  for path in files:
    try:
      stamps.append((path, _stamp(_user_path(path, home).stat())))
    except FileNotFoundError:
      stamps.append((path, None))
  return source, sha256(repr((source, stamps)).encode()).hexdigest()


def _read_trophy_xml_with_system_python(xml: str, set_id: str) -> tuple[str, dict[int, dict[str, Any]]]:
  parser_dir = Path(__file__).resolve().parent
  helper = parser_dir / "rpcs3_trophy_xml.py"
  interpreter = _resolved_in(_SYSTEM_PYTHON, _SYSTEM_PYTHON.parent)
  if _resolved_in(helper, parser_dir) != helper or not helper.is_file() or not interpreter.is_file():
    raise ValueError("RPCS3 trophy XML helper is unavailable.")
  sanitize_backend_runtime_environment()
  result = subprocess.run(
    [str(interpreter), "-I", "-B", str(helper), set_id],
    input=xml.encode("utf-8"),
    stdout=subprocess.PIPE,
    stderr=subprocess.DEVNULL,
    check=True,
    timeout=3,
  )
  # Each validated field comes from bounded XML. JSON control escapes take up
  # to six bytes, plus the fixed keys and punctuation per trophy.
  if len(result.stdout) > 6 * _MAX_CONFIG_BYTES + 128 * 1024:
    raise ValueError("RPCS3 trophy XML helper returned too much data.")
  title, rows = json.loads(result.stdout)
  return title, {int(trophy_id): row for trophy_id, row in rows.items()}


def _parse_config(data: bytes, set_id: str) -> tuple[str, dict[int, dict[str, Any]]]:
  from .rpcs3_trophy_xml import parse_trophy_xml, prepare_trophy_xml

  xml = prepare_trophy_xml(data)
  try:
    return parse_trophy_xml(xml, set_id)
  except ImportError:
    # The frozen Decky backend may omit ElementTree and its XML extensions.
    return _read_trophy_xml_with_system_python(xml, set_id)


def _parse_unlocks(data: bytes, trophy_ids: set[int]) -> dict[int, tuple[bool, int | None]]:
  # RPCS3's TROPUSR header starts at zero, with 0x20-byte table descriptors at
  # 0x30. Table 4 is trophy metadata and table 6 holds the unlock flags/RTC ticks.
  if len(data) < 0x30 or data[:4] != b"\x81\x8f\x54\xad":
    raise ValueError("Invalid trophy progress header.")
  table_count, = struct.unpack_from(">I", data, 8)
  tables_end = 0x30 + table_count * 0x20
  if not 1 <= table_count <= 16 or tables_end > len(data):
    raise ValueError("Invalid trophy table count.")
  tables: dict[int, tuple[int, int, int]] = {}
  occupied = []
  for index in range(table_count):
    kind, payload_size, _, count, offset, _ = struct.unpack_from(">IIIIQQ", data, 0x30 + index * 0x20)
    expected_size = {4: 0x50, 6: 0x60}.get(kind)
    if expected_size is None:
      continue
    stride = payload_size + 0x10
    end = offset + count * stride
    if (kind in tables or payload_size != expected_size or not 1 <= count <= len(trophy_ids)
        or not tables_end <= offset < end <= len(data)
        or any(offset < other_end and other_start < end for other_start, other_end in occupied)):
      raise ValueError("Invalid trophy table bounds.")
    tables[kind] = offset, stride, count
    occupied.append((offset, end))

  unlocks = {}
  metadata_ids: set[int] = set()
  for kind in (4, 6):
    if kind not in tables:
      raise ValueError("Missing trophy table.")
    offset, stride, count = tables[kind]
    seen = set()
    for index in range(count):
      position = offset + index * stride
      entry_type, entry_size, _, _, trophy_id = struct.unpack_from(">IIIII", data, position)
      if entry_type != kind or entry_size != stride - 0x10 or trophy_id not in trophy_ids or trophy_id in seen:
        raise ValueError("Trophy progress does not match metadata.")
      seen.add(trophy_id)
      if kind == 6:
        state, = struct.unpack_from(">I", data, position + 0x14)
        if state not in (0, 1):
          raise ValueError("Invalid trophy unlock state.")
        timestamp, = struct.unpack_from(">Q", data, position + 0x28)
        seconds = (timestamp - _RTC_UNIX_EPOCH_US) // 1_000_000
        unlocks[trophy_id] = bool(state), seconds if state and 0 < seconds <= 4102444800 else None
    if kind == 4:
      metadata_ids = seen
  if unlocks.keys() != metadata_ids:
    raise ValueError("The two trophy progress tables disagree.")
  return unlocks


def _valid_icon(data: bytes, budget: int) -> bool:
  if not 33 <= len(data) <= budget or data[:16] != b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR":
    return False
  width, height = struct.unpack_from(">II", data, 16)
  return 1 <= width <= 512 and 1 <= height <= 512


def _read_icon(trophy_dir: Path, trophy_id: int, budget: int) -> bytes | None:
  try:
    data = _read_file(_resolved_in(trophy_dir / f"TROP{trophy_id:03d}.PNG", trophy_dir), budget)
    return data if _valid_icon(data, budget) else None
  except (OSError, ValueError):
    return None


def _resize_trophy_icons(
  trophy_dir: Path, home: Path, trophy_ids: list[int], max_bytes: int,
) -> dict[int, bytes]:
  try:
    helper = _resolved_in(_ARTWORK_HELPER, _ARTWORK_HELPER.parent)
    interpreter = _resolved_in(_SYSTEM_PYTHON, _SYSTEM_PYTHON.parent)
    if helper != _ARTWORK_HELPER or not helper.is_file() or not interpreter.is_file():
      return {}
    sanitize_backend_runtime_environment()
    result = subprocess.run(
      [str(interpreter), "-I", "-B", str(helper), str(trophy_dir), str(home)],
      input=json.dumps({"ids": trophy_ids, "maxBytes": max_bytes}).encode("utf-8"),
      stdout=subprocess.PIPE,
      stderr=subprocess.DEVNULL,
      check=True,
      timeout=4,
    )
    if len(result.stdout) > 4 * ((max_bytes + 2) // 3) * len(trophy_ids) + 16 * len(trophy_ids) + 2:
      return {}
    images = json.loads(result.stdout)
    if not isinstance(images, dict):
      return {}
  except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
    return {}

  resized = {}
  for trophy_id in trophy_ids:
    encoded = images.get(str(trophy_id))
    if not isinstance(encoded, str) or len(encoded) > 4 * ((max_bytes + 2) // 3):
      continue
    try:
      data = base64.b64decode(encoded, validate=True)
    except ValueError:
      continue
    if _valid_icon(data, max_bytes):
      resized[trophy_id] = data
  return resized


def _trophy_icons(trophy_dir: Path, home: Path, visible_ids: list[int], total_budget: int) -> dict[int, bytes]:
  if not visible_ids:
    return {}
  # Share the existing transfer budget so large source images cannot crowd out
  # later trophies in the same set.
  budget = min(_MAX_ICON_BYTES, total_budget // len(visible_ids))
  if budget < 33:
    return {}
  icons = {}
  resize = []
  for trophy_id in visible_ids:
    icon = _read_icon(trophy_dir, trophy_id, budget)
    if icon is not None:
      icons[trophy_id] = icon
    else:
      resize.append(trophy_id)
  if resize:
    icons.update(_resize_trophy_icons(trophy_dir, home, resize, budget))
  return icons


def _rpcs3_optical_shortcut(
  app_id: str, steam_id64: str, home: Path
) -> tuple[int, Mapping[str, Any], Path, Path] | None:
  if not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32):
    return None
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return None
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < (1 << 32):
    return None
  shortcut = _find_shortcut(home, int(app_id), account_id)
  if shortcut is None or (launch := _launch_command(shortcut, home)) is None:
    return None
  drive = optical_device_path(launch.target)
  return (account_id, shortcut, launch.config_root, drive) if drive is not None else None


def get_rpcs3_optical_shortcut_target(app_id: str, steam_id64: str, *, home: Path) -> str | None:
  """Read the verified shortcut's optical target without touching the drive."""
  try:
    match = _rpcs3_optical_shortcut(app_id, steam_id64, home.resolve(strict=True))
    return match[3].as_posix() if match is not None else None
  except (OSError, RuntimeError, ValueError):
    return None


def load_rpcs3_optical_shortcut_identity(app_id: str, steam_id64: str, *, home: Path) -> dict[str, Any]:
  """Read the inserted disc's identity before looking up any user's trophies."""
  try:
    home = home.resolve(strict=True)
    match = _rpcs3_optical_shortcut(app_id, steam_id64, home)
    if match is None:
      return {"status": "unmatched"}
    account_id, shortcut, config_root, drive = match
    result = read_ps3_disc(drive, home, config_root)
    if _find_shortcut(home, int(app_id), account_id) != shortcut:
      return {"status": "unavailable", "reason": "shortcut-changed"}
    return result
  except (OSError, RuntimeError, ValueError, struct.error):
    return {"status": "unavailable", "reason": "disc-unreadable"}


def read_ps3_disc(drive: Path, home: Path, config_root: Path) -> dict[str, Any]:
  try:
    identity = _iso_metadata(drive, home, _resolved_in(config_root, home), optical=True)
    fields = _parse_game_sfo(identity["sfo"])
    sets = _validated_trophy_set_ids(identity["sets"])
    if not sets or fields is None or not fields.get("TITLE"):
      return {"status": "unavailable", "reason": "ps3-trophy-set-unavailable"}
    selection = {"setId": sets[0]} if len(sets) == 1 else {"setIds": list(sets)}
    return {"status": "matched", "identity": {
      "serial": fields["TITLE_ID"], "title": fields["TITLE"][:256], **selection,
    }}
  except _TrophyMatchUnavailable as error:
    result = {"status": "unavailable", "reason": str(error)}
    return {**result, "ps3BootProbe": error.probe} if error.probe else result
  except (OSError, RuntimeError, ValueError, struct.error):
    return {"status": "unavailable", "reason": "disc-unreadable"}


def _read_trophy_file(trophy_dir: Path, filename: str, diagnostic: str) -> bytes:
  try:
    return _read_file(_resolved_in(trophy_dir / filename, trophy_dir), _MAX_CONFIG_BYTES)
  except FileNotFoundError:
    raise _TrophyMatchUnavailable(f"{diagnostic}-missing") from None
  except (OSError, RuntimeError, ValueError):
    raise _TrophyMatchUnavailable(f"{diagnostic}-unreadable") from None


def _read_profile_trophy_set(
  trophy_dir: Path, set_id: str, home: Path, trophy_budget: int, icon_budget: int,
  *, toast: bool = False, include_hidden_details: bool = False, include_artwork: bool = True,
) -> dict[str, Any]:
  config = _read_trophy_file(trophy_dir, "TROPCONF.SFM", "trophy-config")
  try:
    title, metadata = _parse_config(config, set_id)
  except (ValueError, subprocess.CalledProcessError):
    raise _TrophyMatchUnavailable("trophy-config-invalid") from None
  except (ImportError, OSError, RuntimeError, subprocess.TimeoutExpired):
    raise _TrophyMatchUnavailable("trophy-config-parser-unavailable") from None
  if len(metadata) > trophy_budget:
    raise ValueError("RPCS3 collection has too many trophies.")
  progress = _read_trophy_file(trophy_dir, "TROPUSR.DAT", "trophy-progress")
  try:
    unlocks = _parse_unlocks(progress, set(metadata))
  except (ValueError, struct.error):
    raise _TrophyMatchUnavailable("trophy-progress-invalid") from None
  if len(unlocks) < len(metadata):
    return {"setId": set_id, "title": title, "incomplete": {
      "verifiedEarned": sum(earned for earned, _ in unlocks.values()),
      "verifiedTotal": len(unlocks),
      "total": len(metadata),
    }}
  if toast:
    cutoff = time.time() - 20
    visible_ids = [trophy_id for trophy_id, (unlocked, unlocked_at) in unlocks.items()
                   if unlocked and (unlocked_at is None or unlocked_at >= cutoff)]
  else:
    visible_ids = [trophy_id for trophy_id, row in metadata.items()
                   if include_hidden_details or not row["hidden"] or unlocks[trophy_id][0]]
  icons = _trophy_icons(trophy_dir, home, visible_ids, icon_budget) if include_artwork else {}
  for trophy_id, row in metadata.items():
    unlocked, unlocked_at = unlocks[trophy_id]
    row["unlocked"] = unlocked
    if unlocked_at is not None:
      row["unlockedAt"] = unlocked_at
    if row["hidden"] and not unlocked:
      if include_hidden_details and not toast:
        row["hiddenDetails"] = {"title": row["title"], "description": row["description"]}
      row["title"] = "Hidden Trophy"
      row["description"] = ""
      if not include_hidden_details or toast:
        continue
    icon = icons.get(trophy_id)
    if icon is not None:
      row["iconUrl"] = "data:image/png;base64," + base64.b64encode(icon).decode("ascii")
  return {"setId": set_id, "title": title, "trophies": list(metadata.values())}


def load_rpcs3_shortcut_trophies(
  app_id: str, steam_id64: str, *, home: Path | None = None,
  saved_disc_identity: Mapping[str, Any] | None = None, diagnose: Callable[[str], None] | None = None,
  toast_revision: str | None = None,
  configure_popup: Callable[[Path, str], str] | None = None,
  include_hidden_details: bool = False,
  include_artwork: bool = True,
  provider_profile_id: str | None = None,
  expected_title_id: str | None = None,
) -> dict[str, Any]:
  """Read the selected local RPCS3 profile's verified trophy sets for a shortcut."""
  if expected_title_id is not None and not _TITLE_ID.fullmatch(expected_title_id):
    return {"status": "unavailable"}
  if not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32):
    return {"status": "unmatched"}
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return {"status": "unavailable"}
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < (1 << 32):
    return {"status": "unavailable"}
  stage = "steam-shortcut"
  try:
    resolved_home = (home if home is not None else Path.home()).resolve(strict=True)
    shortcut = _find_shortcut(resolved_home, int(app_id), account_id)
    if shortcut is not None:
      stage = "launcher-or-target"
    launch = _launch_command(shortcut, resolved_home) if shortcut is not None else None
    if launch is None:
      if diagnose is not None:
        diagnose(stage)
      return {"status": "unmatched"}
    config_root, target, user_override = launch
    stage = "emulator-storage"
    config_root = _resolved_in(config_root, resolved_home)
    hdd0 = _dev_hdd0(config_root, resolved_home)
    media = None
    iso_stamp = None
    drive = optical_device_path(target)
    if drive is not None:
      if saved_disc_identity is None:
        return {"status": "unavailable", "reason": "needs-disc-match"}
      identity = normalize_disc_identity(saved_disc_identity)
      if identity is None:
        return {"status": "unavailable"}
      match = (tuple(identity["setIds"]) if "setIds" in identity else (identity["setId"],),
               identity["title"], identity["serial"])
    else:
      stage = "game-media"
      media = _game_media(target, hdd0, resolved_home, config_root)
      game_path, expected_serial = media
      iso_stamp = _stamp(game_path.stat()) if game_path.suffix.lower() == ".iso" and game_path.is_file() else None
      stage = "game-trophy-set"
      match = _game_trophy_sets(game_path, expected_serial, resolved_home, config_root,
                               iso_stamp=iso_stamp if toast_revision is not None else None)
    if match is None:
      if diagnose is not None:
        diagnose(stage)
      return {"status": "unmatched"}
    set_ids, game_title, serial = match
    if expected_title_id is not None and serial != expected_title_id:
      return {"status": "unmatched"}
    if configure_popup is not None:
      if drive is not None or _find_shortcut(resolved_home, int(app_id), account_id) != shortcut:
        return {"status": "unavailable"}
      global_config, custom, sidecars = _popup_configs(config_root, hdd0, serial, media[0] if media else None)
      global_enabled = _popup_setting(global_config, resolved_home, True)
      candidates = set()
      for override in (custom, *sidecars):
        value = _popup_setting(override, resolved_home, None)
        if value is True:
          candidates.add(override)
        elif value is None and global_enabled:
          candidates.add(global_config)
      if not candidates:
        return {"status": "ready"}
      if len(candidates) != 1:
        return {"status": "unavailable"}
      return {"status": configure_popup(candidates.pop(), "rpcs3")}
    stage = "emulator-profile"
    user = _provider_user(config_root, hdd0, user_override, provider_profile_id)
    user_home = _resolved_in(hdd0 / "home", hdd0)
    if not _is_user_directory(user_home, user):
      return {"status": "unavailable"}
    user_dir = user_home / user
    stage = "local-trophy-data"
    try:
      directories = [_resolved_in(user_dir / "trophy" / set_id, user_dir) for set_id in set_ids]
    except FileNotFoundError:
      if diagnose is not None:
        diagnose(stage)
      reason = "needs-initialization" if len(set_ids) == 1 else "needs-collection-initialization"
      return {"status": "unavailable", "reason": reason}
    if toast_revision is not None:
      stage = "trophy-popup-config"
      revisions = _toast_revision(config_root, resolved_home, hdd0, serial, media[0] if media else None,
                                  user_dir, directories, (target, iso_stamp))
      if revisions is None:
        return {"status": "disabled"}
      if revisions[1] == toast_revision:
        return {"status": "unchanged"}
      stage = "local-trophy-data"
    remaining = _MAX_TROPHIES
    icon_budget = _MAX_TOTAL_ICON_BYTES // len(set_ids)
    sets = []
    complete_count = 0
    complete_earned = 0
    incomplete = {"verifiedEarned": 0, "verifiedTotal": 0, "total": 0}
    for set_id, directory in zip(set_ids, directories, strict=True):
      trophy_set = _read_profile_trophy_set(directory, set_id, resolved_home, remaining, icon_budget,
                                           toast=toast_revision is not None, include_hidden_details=include_hidden_details,
                                           include_artwork=include_artwork)
      partial = trophy_set.get("incomplete")
      if partial is not None:
        for field in incomplete:
          incomplete[field] += partial[field]
        remaining -= partial["total"]
      else:
        sets.append(trophy_set)
        count = len(trophy_set["trophies"])
        complete_count += count
        complete_earned += sum(trophy["unlocked"] for trophy in trophy_set["trophies"])
        remaining -= count
    stage = "identity-recheck"
    if (_find_shortcut(resolved_home, int(app_id), account_id) != shortcut
        or _launch_command(shortcut, resolved_home) != launch
        or _dev_hdd0(config_root, resolved_home) != hdd0
        or _provider_user(config_root, hdd0, user_override, provider_profile_id) != user
        or (media is not None and _game_media(target, hdd0, resolved_home, config_root) != media)
        or (iso_stamp is not None and media is not None and _stamp(media[0].stat()) != iso_stamp)
        or (media is not None and iso_stamp is None and len(set_ids) > 1
            and _game_trophy_sets(media[0], media[1], resolved_home, config_root) != match)):
      if diagnose is not None:
        diagnose(stage)
      return {"status": "unavailable"}
    if incomplete["total"]:
      if diagnose is not None:
        diagnose("local-trophy-data")
      incomplete["verifiedEarned"] += complete_earned
      incomplete["verifiedTotal"] += complete_count
      incomplete["total"] += complete_count
      return {"status": "unavailable", "reason": "trophy-progress-incomplete", "progress": incomplete}
    history_owner = _provider_profile_id(config_root, hdd0, user)
    if toast_revision is not None:
      source, revision = revisions
      if _toast_revision(config_root, resolved_home, hdd0, serial, media[0] if media else None,
                         user_dir, directories, (target, iso_stamp)) != revisions:
        return {"status": "unavailable"}
      return {"status": "ready", "accountId": history_owner, "setId": sets[0]["setId"],
              "source": source, "revision": revision, "achievements": [
        {"id": f'{group["setId"]}:{row["id"]}', "title": row["title"], "grade": row["grade"],
         "unlocked": row["unlocked"], **{key: row[key] for key in ("unlockedAt", "iconUrl") if key in row}}
        for group in sets for row in group["trophies"]
      ]}
    profile_game_identity = {"titleId": serial} if provider_profile_id is not None else {}
    profile_game_identity["accountId"] = history_owner
    if len(sets) == 1:
      return {"status": "ready", **profile_game_identity, **sets[0]}
    return {"status": "ready", **profile_game_identity, "title": game_title or sets[0]["title"], "sets": sets}
  except _TrophyMatchUnavailable as error:
    if diagnose is not None:
      diagnose(stage)
    return {"status": "unavailable", "reason": str(error)}
  except (ImportError, OSError, ValueError, RuntimeError, struct.error, configparser.Error, subprocess.SubprocessError):
    if diagnose is not None:
      diagnose(stage)
    return {"status": "unavailable"}


def _valid_game_artwork(data: bytes) -> bool:
  if (not 45 <= len(data) <= _MAX_GAME_ARTWORK_BYTES
      or not data.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR")):
    return False
  width, height = struct.unpack_from(">II", data, 16)
  if not (1 <= width <= 1920 and 1 <= height <= 1080):
    return False
  offset = 8
  have_pixels = False
  while offset + 12 <= len(data):
    size = struct.unpack_from(">I", data, offset)[0]
    kind = data[offset + 4:offset + 8]
    end = offset + 8 + size
    if end + 4 > len(data) or crc32(data[offset + 4:end]) != struct.unpack_from(">I", data, end)[0]:
      return False
    if kind == b"IDAT" and size:
      have_pixels = True
    if kind == b"IEND":
      return size == 0 and end + 4 == len(data) and have_pixels
    offset = end + 4
  return False


def _game_directory_artwork(game_dir: Path, *, prefer_icon: bool = False) -> tuple[str, bytes] | None:
  candidates = (("PIC1.PNG", "background"), ("ICON0.PNG", "icon"))
  for name, kind in reversed(candidates) if prefer_icon else candidates:
    try:
      data = _read_file(_resolved_in(game_dir / name, game_dir), _MAX_GAME_ARTWORK_BYTES)
    except (OSError, ValueError):
      continue
    if _valid_game_artwork(data):
      return kind, data
  return None


def load_rpcs3_shortcut_game_info(
  app_id: str, steam_id64: str, *, home: Path, prefer_icon: bool = False,
) -> dict[str, Any]:
  """Read the verified PS3 game's own metadata without loading a trophy profile."""
  if not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32):
    return {"status": "unmatched"}
  if not re.fullmatch(r"[0-9]{17}", steam_id64):
    return {"status": "unavailable"}
  app_id_number = int(app_id)
  account = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account < (1 << 32):
    return {"status": "unavailable"}
  try:
    home = home.resolve(strict=True)
    shortcut = _find_shortcut(home, app_id_number, account)
    launch = _launch_command(shortcut, home) if shortcut is not None else None
    if launch is None:
      return {"status": "unmatched"}
    config_root, target, _ = launch
    installed = _GAME_ID_ARG.fullmatch(target) is not None
    if installed:
      config_root = _resolved_in(config_root, home)
      hdd0 = _dev_hdd0(config_root, home)
      game_path, expected_serial = _game_media(target, hdd0, home, config_root)
      if game_path.is_relative_to(hdd0 / "game"):
        media_type = "Installed game"
      else:
        media_type = "Extracted disc"
    else:
      game_path, expected_serial = _user_path(Path(target), home), None
      media_type = "Installed game" if "dev_hdd0" in game_path.parts else "Extracted disc"
    artwork = None
    stamp = _stamp(game_path.stat())
    if game_path.suffix.lower() == ".iso" and game_path.is_file():
      media_type = "Disc image"
      iso_info = _iso_metadata(game_path, home, _resolved_in(config_root, home), game_info=True)
      metadata = _parse_game_sfo(iso_info["sfo"])
      kind = iso_info.get("artworkType")
      encoded = iso_info.get("artwork")
      if kind in ("background", "icon") and isinstance(encoded, str):
        try:
          data = base64.b64decode(encoded, validate=True)
        except ValueError:
          data = b""
        if _valid_game_artwork(data):
          artwork = kind, data
    else:
      directory = _game_directory(game_path)
      if directory is None:
        return {"status": "unmatched"}
      sfo_path = _resolved_in(directory / "PARAM.SFO", directory)
      sfo = _read_file(sfo_path, _MAX_SFO_BYTES)
      metadata = _parse_game_sfo(sfo)
      artwork = _game_directory_artwork(directory, prefer_icon=prefer_icon)
      if _read_file(_resolved_in(directory / "PARAM.SFO", directory), _MAX_SFO_BYTES) != sfo:
        return {"status": "unavailable"}
    if metadata is None or (expected_serial is not None and metadata["TITLE_ID"] != expected_serial):
      return {"status": "unmatched"}
    if (stamp != _stamp(game_path.stat()) or _find_shortcut(home, app_id_number, account) != shortcut
        or _launch_command(shortcut, home) != launch):
      return {"status": "unavailable"}
    if installed and _game_media(target, _dev_hdd0(config_root, home), home, config_root) != (game_path, expected_serial):
      return {"status": "unavailable"}
    if not installed and _user_path(Path(target), home) != game_path:
      return {"status": "unavailable"}
    response = {"status": "ready", "appId": app_id_number, "titleId": metadata["TITLE_ID"], "media": media_type}
    if title := metadata.get("TITLE"):
      response["title"] = title[:256]
    if version := metadata.get("APP_VER") or metadata.get("VERSION"):
      response["version"] = version[:32]
    if artwork is not None:
      kind, data = artwork
      response["artworkType"] = kind
      response["artwork"] = "data:image/png;base64," + base64.b64encode(data).decode("ascii")
    return response
  except (OSError, RuntimeError, ValueError):
    return {"status": "unavailable"}
