"""Import a local audio clip for Achievement Companion's emulator toasts."""
from __future__ import annotations

import base64
import json
import os
import stat
from pathlib import Path

from .emulator_storage import is_local_emulator_storage
from .storage import write_json_file

_MAX_AUDIO_BYTES = 1024 * 1024
_MAX_STORE_BYTES = 4 * ((_MAX_AUDIO_BYTES + 2) // 3) + 128
_STORE_NAME = "emulator-toast-sound.json"
_PS3_DEFAULT_SOUND = "ps3-trophy-sound-effect.mp3"
_PS4_DEFAULT_SOUND = "ps4-trophy-sound-effect.mp3"
_CONSOLE_STORES = {
  "xenia": "emulator-toast-sound-xenia.json",
  "rpcs3": "emulator-toast-sound-rpcs3.json",
  "shadps4": "emulator-toast-sound-shadps4.json",
  "pcsx2": "emulator-toast-sound-pcsx2.json",
  "steam": "steam-achievement-unlock-sound.json",
}


def _store_name(console: object, completion: bool) -> str | None:
  if completion and console == "steam":
    return "steam-achievement-completion-sound.json"
  if completion:
    return f"emulator-toast-completion-sound-{console}.json" if isinstance(console, str) and console in _CONSOLE_STORES else None
  if console is None:
    return _STORE_NAME
  return _CONSOLE_STORES.get(console) if isinstance(console, str) else None


def _read_regular_file(path: Path, limit: int, owner: int | None = None) -> bytes:
  flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
  if path.resolve(strict=True) != path:
    raise ValueError("Noncanonical audio path.")
  if os.open in os.supports_dir_fd and hasattr(os, "O_NOFOLLOW"):
    # Decky may run elevated. Prevent ancestor symlink swaps during the read.
    directory_flags = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW
    directory = os.open(path.anchor, directory_flags)
    try:
      for part in path.parts[1:-1]:
        child = os.open(part, directory_flags, dir_fd=directory)
        os.close(directory)
        directory = child
      descriptor = os.open(path.name, flags, dir_fd=directory)
    finally:
      os.close(directory)
  else:
    descriptor = os.open(path, flags)
  with os.fdopen(descriptor, "rb") as stream:
    info = os.fstat(stream.fileno())
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or not 0 < info.st_size <= limit
        or (owner is not None and (info.st_uid != owner or not info.st_mode & stat.S_IRUSR))):
      raise ValueError("Unsupported audio file.")
    data = stream.read(limit + 1)
    if len(data) != info.st_size or os.fstat(stream.fileno()).st_mtime_ns != info.st_mtime_ns:
      raise ValueError("Audio file changed during the read.")
    return data


def _audio_type(suffix: str, data: bytes) -> str | None:
  if (suffix == ".mp3" and len(data) >= 4
      and (data.startswith(b"ID3") or data[0] == 0xFF and data[1] & 0xE0 == 0xE0)):
    return "audio/mpeg"
  if suffix == ".wav" and len(data) >= 44 and data[:4] == b"RIFF" and data[8:12] == b"WAVE":
    return "audio/wav"
  if suffix == ".ogg" and len(data) >= 28 and data[:5] == b"OggS\x00":
    return "audio/ogg"
  return None


def import_emulator_toast_sound(path: object, *, home: Path, settings: Path, console: object = None, completion: bool = False) -> str | None:
  store_name = _store_name(console, completion)
  if store_name is None or not isinstance(path, str) or not path or len(path) > 4096 or "\x00" in path:
    return None
  selected = Path(path)
  if not selected.is_absolute() or selected.suffix.lower() not in (".mp3", ".wav", ".ogg"):
    return None
  try:
    home = home.resolve(strict=True)
    source = selected.resolve(strict=True)
    if not is_local_emulator_storage(source, home):
      return None
    data = _read_regular_file(source, _MAX_AUDIO_BYTES, None if os.name == "nt" else home.stat().st_uid)
    mime = _audio_type(selected.suffix.lower(), data)
    if mime is None:
      return None
    audio = f"data:{mime};base64," + base64.b64encode(data).decode("ascii")
    write_json_file(settings / store_name, {"audio": audio})
    return selected.name[:255]
  except (OSError, ValueError, RuntimeError):
    return None


def load_emulator_toast_sound(settings: Path, console: object = None, completion: bool = False) -> str | None:
  store_name = _store_name(console, completion)
  if store_name is None:
    return None
  try:
    directory = settings.resolve(strict=True)
    try:
      data = _read_regular_file(directory / store_name, _MAX_STORE_BYTES)
    except FileNotFoundError:
      if completion or console not in ("xenia", "rpcs3"):
        return None
      data = _read_regular_file(directory / _STORE_NAME, _MAX_STORE_BYTES)
    result = json.loads(data)
    audio = result.get("audio") if isinstance(result, dict) else None
    return audio if isinstance(audio, str) else None
  except (OSError, ValueError, RuntimeError):
    return None


def _load_trophy_chime(settings: Path, filename: str) -> str | None:
  try:
    data = _read_regular_file(settings.resolve(strict=True) / filename, _MAX_AUDIO_BYTES)
    if _audio_type(".mp3", data) == "audio/mpeg":
      return "data:audio/mpeg;base64," + base64.b64encode(data).decode("ascii")
  except (OSError, ValueError, RuntimeError):
    pass
  return None


def load_rpcs3_unlock_chime(settings: Path) -> str | None:
  return _load_trophy_chime(settings, _PS3_DEFAULT_SOUND)


def load_shadps4_unlock_chime(settings: Path) -> str | None:
  return _load_trophy_chime(settings, _PS4_DEFAULT_SOUND) or load_rpcs3_unlock_chime(settings)
