"""Prepare one EmuDeck shortcut for Steam's AddShortcut API."""
from __future__ import annotations

from importlib import import_module
import os
import shlex
import re
import stat
import time
import zipfile
from pathlib import Path
from typing import Any

from .ra_hash import _archive_game_member, _hash_zip_member, _HELPER_PATH, _MAX_ARCHIVE_ENTRIES, _native_hash
from .steam_shortcuts import (
  _STEAM_INDIVIDUAL_ID_BASE, _coerce_app_id, _resolve_shortcut_rom_path,
  iter_steam_account_shortcut_rows,
)

CORE_DIR = ".var/app/org.libretro.RetroArch/config/retroarch/cores"
_registry = import_module(".ac-rom-systems", __package__)
SYSTEMS = _registry.SYSTEMS
LAUNCHERS = _registry.LAUNCHERS
System = _registry.System
EXTENSIONS = sorted(_registry.EXTENSIONS)


def _rom_extension(rom: Path) -> str | None:
  if rom.suffix.lower() != ".zip":
    return rom.suffix[1:].lower()
  # Use the same single-game rule as the Library hash lookup. RetroArch
  # launches the original ZIP, so never guess between multiple games.
  with zipfile.ZipFile(rom) as archive:
    entries = archive.infolist()
    if len(entries) > _MAX_ARCHIVE_ENTRIES:
      return None
    games = [entry for entry in entries if _archive_game_member(entry)]
    if len(games) != 1:
      return None
    game = games[0]
    if game.flag_bits & 1 or not 0 < game.file_size <= 512 * 1024 * 1024:
      return None
    if game.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
      return None
    return Path(game.filename).suffix[1:].lower()


def ac_add_game_roots(home: Path) -> list[Path]:
  candidates = [home / "Emulation", *Path("/run/media").glob("*/*/Emulation"), *Path("/run/media").glob("*/Emulation")]
  return list(dict.fromkeys(folder.resolve() for folder in candidates
                            if any((folder / "tools/launchers" / (name + ".sh")).is_file()
                                   for name in ("retroarch", *LAUNCHERS))))


def ac_add_game_start(home: Path) -> str:
  for root in ac_add_game_roots(home):
    if (root / "roms").is_dir():
      return str(root / "roms")
  return str(home)


def _launch_argument(path: Path) -> str:
  value = path.as_posix()
  # Steam expands %command% and passes launch options through its Linux launcher.
  if re.search(r'["$%\x60\\\x00-\x1f\x7f]', value):
    raise ValueError("Unsupported shortcut path")
  return f'"{value}"'


def _folder_system(path: Path) -> str | None:
  for parent in path.parents:
    name = parent.name.casefold()
    if name in {"roms", "emulation"}:
      break
    for key, system in SYSTEMS.items():
      if name == key or name in system.folders.split():
        return key
  return None


def _check_file(path: Path, home: Path) -> os.stat_result:
  if not (path.is_relative_to(home.resolve()) or path.is_relative_to(Path("/run/media"))):
    raise ValueError("Outside ROM locations")
  info = path.stat()
  if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= 16 * 1024**3:
    raise ValueError("Invalid media")
  return info


def _media(rom: Path, home: Path, files: dict[Path, os.stat_result]) -> set[str]:
  """Check every referenced disc/track and fingerprint it for confirmation."""
  if len(files) >= 512:
    raise ValueError("Too many files")
  info = files[rom] = _check_file(rom, home)
  ext = rom.suffix[1:].lower()
  formats = {ext}
  if ext not in {"m3u", "cue", "gdi"}:
    return formats
  if info.st_size > 256 * 1024:
    raise ValueError("Descriptor too large")
  lines = rom.read_text(encoding="utf-8-sig").splitlines()
  if ext == "m3u":
    discs = [line.strip() for line in lines if line.strip() and not line.lstrip().startswith("#")]
    if not 1 <= len(discs) <= 32:
      raise ValueError("Invalid disc count")
    for item in discs:
      disc = (rom.parent / item).resolve(strict=True)
      if disc.suffix.lower() not in {".cue", ".chd", ".gdi", ".cdi", ".pbp", ".iso", ".img", ".bin"}:
        raise ValueError("Unsupported disc")
      formats.update(_media(disc, home, files))
  else:
    tracks = []
    for line in lines:
      parts = shlex.split(line, comments=False, posix=False) if line.strip() and (
        (ext == "gdi" and len(line.split()) > 1) or (ext == "cue" and re.match(r"file\s", line.lstrip(), re.I))
      ) else []
      if parts:
        pos = 4 if ext == "gdi" else 1
        if len(parts) <= pos:
          raise ValueError("Invalid track")
        tracks.append(parts[pos].strip('"'))
    if not 1 <= len(tracks) <= 99:
      raise ValueError("Invalid track count")
    for name in tracks:
      track = (rom.parent / name).resolve(strict=True)
      if track.suffix.lower() not in {".bin", ".img", ".iso", ".raw", ".wav", ".ogg", ".flac", ".mp3"}:
        raise ValueError("Unsupported track")
      files[track] = _check_file(track, home)
  return formats


def ac_browse_roms(path: str, home: Path) -> dict:
  """List one directory. Keep home and removable storage as separate roots."""
  home = home.resolve()
  media = Path("/run/media")
  if path == "/":
    return dict(folder="/", parent=None, files=[], folders=[str(root) for root in (home, media) if root.is_dir()])
  folder = Path(path)
  if not folder.is_absolute():
    raise ValueError("Invalid ROM folder")
  folder = folder.resolve(strict=True)
  files = ac_list_add_game_roms(str(folder), home)
  folders = []
  for child in folder.iterdir():
    if child.name.startswith("."):
      continue
    try:
      target = child.resolve(strict=True)
      if (target.is_relative_to(home) or target.is_relative_to(media)) and target.is_dir() and target != folder:
        folders.append(child.name)
    except (OSError, RuntimeError):
      continue
  parent = "/" if folder in (home, media) else str(folder.parent)
  return dict(folder=str(folder), parent=parent, files=files, folders=sorted(folders, key=str.casefold))


def ac_list_add_game_roms(path: str, home: Path) -> list[str]:
  """List candidates in one folder. Hash and check launchers only after selection."""
  folder = Path(path)
  if not folder.is_absolute():
    raise ValueError("Invalid ROM folder")
  folder = folder.resolve(strict=True)
  if not (folder.is_relative_to(home.resolve()) or folder.is_relative_to(Path("/run/media"))):
    raise ValueError("Outside ROM locations")
  candidates: dict[Path, str] = {}
  parts: set[Path] = set()
  for file in folder.iterdir():
    if file.name.startswith(".") or file.suffix[1:].lower() not in EXTENSIONS:
      continue
    try:
      target = file.resolve(strict=True)
      _check_file(target, home)
      if target.suffix.lower() in {".cue", ".gdi", ".m3u"}:
        media: dict[Path, os.stat_result] = {}
        formats = _media(target, home, media)
        # Keep the playable discs when this console cannot launch their playlist.
        system = _folder_system(file) or _folder_system(target)
        if system and not _registry.supports(SYSTEMS[system], formats):
          continue
        if not any(_registry.supports(profile, formats) for profile in SYSTEMS.values()):
          continue
        parts.update(item for item in media if item != target)
      candidates.setdefault(target, file.name)
    except (OSError, ValueError, RuntimeError):
      continue
  return sorted((name for target, name in candidates.items() if target not in parts), key=str.casefold)


def _installed(home: Path, flatpak: str, prefix: str) -> bool:
  if flatpak and any((base / flatpak).is_dir() for base in (
    home / ".local/share/flatpak/app", Path("/var/lib/flatpak/app"),
  )):
    return True
  folder = home / "Applications"
  return bool(prefix and folder.is_dir() and any(
    file.name.casefold().startswith(prefix) and file.suffix.casefold() == ".appimage" and
    file.is_file() and os.access(file, os.X_OK) for file in folder.iterdir()
  ))


def _core_info(file: Path) -> dict[str, str]:
  if not file.is_file() or file.stat().st_size > 65536:
    return {}
  return dict(re.findall(r'^(display_name|supported_extensions|database|systemname)\s*=\s*"([^"]*)"',
                         file.read_text(encoding="utf-8", errors="ignore"), re.M))


def _database_cores(home: Path, system: System) -> list[tuple[str, str]]:
  # A filename like .bin alone cannot establish that a core supports a particular console.
  def normalize(label: str) -> str:
    return re.sub("[^a-z0-9]", "", label.casefold())

  expected = normalize(system.label)
  matches = []
  for file in sorted((home / CORE_DIR).glob("*_libretro.so")):
    name = file.name.removesuffix("_libretro.so")
    if not re.fullmatch("[a-zA-Z0-9_-]+", name):
      continue
    info = _core_info(file.parent.parent / "info" / (file.stem + ".info"))
    labels = [info.get("systemname", ""), *info.get("database", "").split("|")]
    if info.get("supported_extensions") and any(normalize(label).endswith(expected) for label in labels):
      matches.append((name, system.database_formats))
  return matches


def _choices(system: System, formats: set[str], zipped: bool, rom: Path, root: Path, home: Path) -> list[dict[str, str]]:
  folder = root / "tools/launchers"
  target = _launch_argument(rom)
  choices = []
  if system.standalone and not zipped:
    name, extensions = system.standalone
    label, flags, flatpak, prefix = LAUNCHERS[name]
    launcher = folder / (name + ".sh")
    if (formats.issubset(extensions.split()) and launcher.is_file() and os.access(launcher, os.X_OK)
        and _installed(home, flatpak, prefix)):
      _launch_argument(launcher)
      choices.append({"id": "standalone-" + name, "label": label, "exe": launcher.as_posix(),
                      "options": (flags + " " + target).strip()})
  launcher = folder / "retroarch.sh"
  if not launcher.is_file() or not os.access(launcher, os.X_OK):
    return choices
  _launch_argument(launcher)
  profiles = _database_cores(home, system) if system.database_formats else system.cores
  for names, extensions in profiles:
    if not formats.issubset(extensions.split()):
      continue
    for name in names.split():
      core = home / CORE_DIR / f"{name}_libretro.so"
      if not core.is_file() or not os.access(core, os.R_OK):
        continue
      metadata = core.parent.parent / "info" / (core.stem + ".info")
      details = _core_info(metadata)
      if details.get("supported_extensions") and not formats.issubset(details["supported_extensions"].lower().split("|")):
        continue
      display = details.get("display_name", "")
      label = re.search(r"\(([^()]+)\)$", display)
      choices.append({"id": name, "label": "RetroArch · " + (label[1] if label else display or name.replace("_", " ")),
                      "exe": launcher.as_posix(), "options": f'-L {_launch_argument(core)} {target}'})
  return choices


def _already_linked(rom: Path, candidate: Path, home: Path, media: dict[Path, os.stat_result]) -> bool:
  if candidate in media:
    return True
  # Don't add another copy when the selected disc or track is already in a
  # playlist, cue sheet or GDI. A broken unrelated shortcut must not block Add.
  if candidate.suffix.lower() not in {".m3u", ".cue", ".gdi"} or rom.suffix.lower() not in {
    ".bin", ".cue", ".gdi", ".iso", ".img", ".chd", ".cdi", ".pbp",
  }:
    return False
  files: dict[Path, os.stat_result] = {}
  try:
    _media(candidate, home, files)
  except (OSError, ValueError, RuntimeError):
    return False
  return rom in files


def _attach_hash(result: dict[str, Any], rom: Path, console_id: int, zipped: bool) -> bool:
  # RA identification is optional, including when revisiting a saved shortcut.
  try:
    if zipped:
      status, rom_hash, _, attempted = _hash_zip_member(
        rom, console_id, helper_path=_HELPER_PATH, deadline=time.monotonic() + 15,
      )
      if not attempted:
        # Validated media remains launchable if only the optional hash ran out of time.
        return status == "error" and rom_hash in {
          "archive-extraction-timeout", "hash-budget-exceeded", "hash-temp-unavailable",
        }
    else:
      status, rom_hash = _native_hash(rom, console_id, timeout_seconds=15)
    if status == "resolved":
      result["hash"] = rom_hash
    return True
  except (OSError, ValueError, RuntimeError, zipfile.BadZipFile, EOFError, NotImplementedError):
    return False


def ac_prepare_add_game(path: str, viewer: str, home: Path, *, include_hash: bool, selected: str = "") -> dict[str, Any]:
  if not re.fullmatch(r"[1-9][0-9]{16}", viewer) or not isinstance(selected, str):
    return {"status": "unsupported"}
  account_id = int(viewer) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < 1 << 32 or not Path(path).is_absolute():
    return {"status": "unsupported"}
  try:
    rom = Path(path).resolve(strict=True)
    files: dict[Path, os.stat_result] = {}
    formats = _media(rom, home, files)
    folder = _folder_system(rom)
    # A linked multi-chip arcade set may live outside its console directory.
    if not folder and rom.suffix.lower() in {".zip", ".7z"} and Path(path).suffix.lower() == rom.suffix.lower():
      folder = _folder_system(Path(path))
    if folder == "arcade" and rom.name.casefold() in {"neogeo.zip", "neogeo.7z", "pgm.zip", "pgm.7z"}:
      return {"status": "unsupported"}
    if rom.suffix.lower() == ".7z" and folder != "arcade":
      return {"status": "unsupported"}
    zipped = rom.suffix.lower() == ".zip" and folder not in {"arcade", "dos"}
    if zipped:
      if files[rom].st_size > 514 * 1024**2:
        return {"status": "unsupported"}
      formats = {_rom_extension(rom) or ""}
    candidates = [key for key, system in SYSTEMS.items() if (not zipped or system.unzip) and
                  _registry.supports(system, formats)]
    if not candidates or (selected and selected not in candidates):
      return {"status": "unsupported"}
    if selected:
      key = selected
    elif folder in candidates:
      key = folder
    elif len(candidates) == 1:
      key = candidates[0]
    else:
      return {"status": "choose-system", "systems": [
        {"id": k, "label": SYSTEMS[k].label} for k in sorted(candidates, key=lambda k: SYSTEMS[k].label)
      ]}
    system = SYSTEMS[key]
    for row in iter_steam_account_shortcut_rows(home, account_id):
      app_id = _coerce_app_id(row.get("appid", row.get("AppID")))
      if app_id is None or app_id < 1 << 31:
        continue
      paths, _, _, _ = _resolve_shortcut_rom_path(row)
      if any(_already_linked(rom, candidate["path"], home, files) for candidate in paths):
        duplicate = {"status": "duplicate", "appId": app_id, "system": key, "systemName": system.label}
        if include_hash:
          _attach_hash(duplicate, rom, system.console, zipped)
        return duplicate

    roots = ac_add_game_roots(home)
    local = next((root for root in roots if rom.is_relative_to(root / "roms")), None)
    root = local or (roots[0] if len(roots) == 1 else None)
    if root is None:
      return {"status": "emulator-unavailable"}
    choices = _choices(system, formats, zipped, rom, root, home)
    if not choices:
      return {"status": "emulator-unavailable", "system": key, "systemName": system.label}
    title = rom.stem.strip()
    if not title or any(ord(char) < 32 for char in title):
      return {"status": "unsupported"}
    result = {
      "status": "ready", "name": title[:128], "path": str(rom), "exe": choices[0]["exe"],
      "directory": (root / "tools/launchers").as_posix(), "system": key, "systemName": system.label,
      "cores": choices, "revision": "|".join(
        f"{f.st_dev}:{f.st_ino}:{f.st_size}:{f.st_mtime_ns}:{f.st_ctime_ns}" for f in files.values()),
    }
    if include_hash:
      if not _attach_hash(result, rom, system.console, zipped):
        return {"status": "unsupported"}
    return result
  except (OSError, ValueError, RuntimeError, zipfile.BadZipFile, EOFError, NotImplementedError):
    return {"status": "unavailable"}
