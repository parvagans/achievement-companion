"""Local storage policy shared by the emulator readers."""
from __future__ import annotations

import re
from pathlib import PurePath


def is_local_emulator_storage(path: PurePath, home: PurePath) -> bool:
  """Check a canonical path under the player's home or a supported local mount."""
  if not path.is_absolute() or ".." in path.parts:
    return False
  if path.is_relative_to(home):
    return True
  parts = path.parts
  # SteamOS and older EmuDeck presets use both per-user and direct SD mounts.
  return (len(parts) >= 4 and parts[:3] == ("/", "run", "media")
          and (parts[3] == home.name or re.fullmatch(r"mmcblk[0-9]+p[0-9]+", parts[3]) is not None))
