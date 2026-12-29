"""Read optical media for a new shortcut. Only offer locally detected launch targets."""
from __future__ import annotations

import hashlib
from importlib import import_module
import json
import os
from pathlib import Path
import re
from typing import Any

from . import ra_hash, rpcs3_trophies
from .disc_matches import DiscMatchStore, get_disc_shortcut, match_identity
from .optical_device import optical_device_path
from .steam_shortcuts import _STEAM_INDIVIDUAL_ID_BASE, _coerce_app_id, iter_steam_account_shortcut_rows

_rom = import_module(".ac-add-game", __package__)


def _drives() -> list[str]:
  return sorted(p.as_posix() for p in Path("/dev").glob("sr*") if optical_device_path(p.as_posix()) and p.is_block_device())


def _launchers(home: Path, system: str, drive: str):
  ps2 = system == "ps2"
  name = "pcsx2" if ps2 else "rpcs3"
  flags = "-batch -fullscreen -disc " if ps2 else "--no-gui --fullscreen "
  app = "net.pcsx2.PCSX2" if ps2 else "net.rpcs3.RPCS3"
  roots = [home / "Emulation", *Path("/run/media").glob("*/Emulation"), *Path("/run/media").glob("*/*/Emulation")]
  paths = [root / "tools/launchers" / (script + ".sh") for root in roots
           for script in (("pcsx2-qt", "pcsx2") if ps2 else ("rpcs3",))]
  paths.extend(sorted(p for p in (home / "Applications").glob("*")
                      if re.fullmatch(name + r"(?:[-_][a-z0-9._-]+)?\.appimage", p.name, re.I)))
  if not ps2:
    paths.append(Path("/usr/bin/rpcs3"))
  if any((root / "app" / app / "current/active").is_dir()
         for root in (home / ".local/share/flatpak", Path("/var/lib/flatpak"))):
    paths.append(Path("/usr/bin/flatpak"))
  for exe in paths:
    if not exe.is_file() or not os.access(exe, os.X_OK):
      continue
    options = (f"run {app} " if exe.name == "flatpak" else "") + flags + drive
    row = {"exe": _rom._launch_argument(exe), "LaunchOptions": options}
    config = None
    if ps2:
      if ra_hash.parse_pcsx2_optical_target(row) != Path(drive):
        continue
    else:
      launch = rpcs3_trophies._launch_command(row, home)
      if not launch or launch.target != drive:
        continue
      config = launch.config_root
    yield exe, options, config


def prepare(home: Path, payload: dict[str, Any], store: DiscMatchStore) -> dict[str, Any]:
  try:
    return _prepare(home.resolve(strict=True), payload, store)
  except (OSError, ValueError, RuntimeError):
    return {"status": "unavailable", "reason": "optical-probe-failed"}


def _prepare(home: Path, payload: dict[str, Any], store: DiscMatchStore) -> dict[str, Any]:
  fail = {"status": "unavailable", "reason": "drive-not-found"}
  if not isinstance(payload, dict):
    return fail
  viewer = payload.get("viewer")
  if not isinstance(viewer, str) or not re.fullmatch(r"[1-9][0-9]{16}", viewer) or not 0 < int(viewer) - _STEAM_INDIVIDUAL_ID_BASE < 2**32:
    return {"status": "unavailable", "reason": "steam-account-unavailable"}
  drives = _drives()
  if payload.get("operation") == "list":
    return {"status": "list", "drives": drives}
  drive, system = payload.get("drive"), payload.get("system")
  if drive not in drives or system not in ("ps2", "ps3") or payload.get("operation") != "read":
    return fail
  ps2 = system == "ps2"
  provider = "retroachievements" if ps2 else "rpcs3"
  launcher = next(_launchers(home, system, drive), None)
  if not launcher:
    return {"status": "emulator-unavailable"}
  exe, options, config = launcher
  info = exe.stat()
  raw = ra_hash.read_ps2_disc(Path(drive)) if ps2 else rpcs3_trophies.read_ps3_disc(Path(drive), home, config)
  identity = match_identity(provider, raw if ps2 else raw.get("identity"))
  if not identity:
    return {"status": "unavailable", "reason": raw.get("reason", "disc-unreadable")}
  for row in iter_steam_account_shortcut_rows(home, int(viewer) - _STEAM_INDIVIDUAL_ID_BASE):
    app_id = _coerce_app_id(row.get("appid", row.get("AppID")))
    if app_id is None or app_id < 2**31:
      continue
    if ps2 and not ra_hash.parse_pcsx2_optical_target(row):
      continue
    if not ps2 and "/dev/sr" not in str(row):
      continue
    shortcut = get_disc_shortcut(str(app_id), viewer, home=home)
    if shortcut and shortcut.provider == provider and store.read(shortcut) == identity:
      return {"status": "duplicate", "appId": app_id}
  token = identity.get("romHash") or identity["serial"]
  revision = [identity, drive, exe.as_posix(), options, info.st_ino, info.st_size, info.st_mtime_ns]
  return {"status": "ready", "system": system, "systemName": "PlayStation 2" if ps2 else "PlayStation 3",
          "identity": identity, "name": identity.get("title", ""), "path": f"disc:{system}:{token}",
          "exe": exe.as_posix(), "directory": exe.parent.as_posix(),
          "revision": hashlib.sha256(json.dumps(revision, sort_keys=True).encode()).hexdigest(),
          "cores": [{"id": system, "label": "PCSX2" if ps2 else "RPCS3", "exe": exe.as_posix(), "options": options}]}
