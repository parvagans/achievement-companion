"""Local-only milestone transfers. A sync client, if configured, owns transport."""
from __future__ import annotations

import json
import os
import re
import stat
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MAX_BYTES = 1_500_000


def _read(path: Path, viewer: str) -> dict:
  info = path.lstat()
  if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_BYTES:
    raise ValueError()
  fd = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0))
  with os.fdopen(fd, "rb") as stream:
    if not stat.S_ISREG(os.fstat(fd).st_mode):
      raise ValueError()
    data = stream.read(MAX_BYTES + 1)
  if len(data) > MAX_BYTES:
    raise ValueError()
  obj = json.loads(data)
  if (not isinstance(obj, dict) or obj.get("format") != "ac-milestones-v1"
      or obj.get("account") != viewer or not isinstance(obj.get("history"), dict)):
    raise ValueError()
  return obj["history"]


def _write(path: Path, viewer: str, history: dict) -> None:
  if not isinstance(history, dict) or not isinstance(history.get("seen"), list):
    raise ValueError()
  data = json.dumps({"format": "ac-milestones-v1", "account": viewer, "history": history},
                    sort_keys=True, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()
  if len(data) > MAX_BYTES:
    raise ValueError()
  with tempfile.NamedTemporaryFile(dir=path.parent, prefix="ac-tmp-", delete=False) as stream:
    tmp = Path(stream.name)
    try:
      stream.write(data)
      stream.flush()
      os.fsync(stream.fileno())
      stream.close()
      os.replace(tmp, path)
    finally:
      tmp.unlink(missing_ok=True)


def milestone_files(home: Path, action: str, viewer: str, location: str, device: str, history: Any) -> dict:
  try:
    if not re.fullmatch(r"[0-9]{17}", viewer) or not re.fullmatch(r"[a-f0-9]{32}", device):
      return {"ok": False}
    selected = Path(location)
    if not selected.is_absolute() or selected.is_symlink():
      return {"ok": False}
    path = selected.resolve(strict=True)
    if not (path.is_relative_to(home.resolve()) or path.is_relative_to(Path("/run/media"))):
      return {"ok": False}
    prefix = f"ac-milestones-{viewer}-"
    if action == "restore":
      if not re.fullmatch(prefix + r"backup-\d{8}-\d{6}-[0-9a-f]{8}\.json", path.name):
        return {"ok": False}
      return {"ok": True, "states": [_read(path, viewer)]}
    if not path.is_dir():
      return {"ok": False}
    if action == "backup":
      stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
      name = f"{prefix}backup-{stamp}-{uuid.uuid4().hex[:8]}.json"
      _write(path / name, viewer, history)
      return {"ok": True, "name": name}
    if action == "publish":
      _write(path / f"{prefix}{device}.json", viewer, history)
      return {"ok": True}
    if action != "sync":
      return {"ok": False}
    # Never overwrite a peer or a backup. Merge in the frontend before replacing
    # our file, even when this device has just recovered from a storage reset.
    own = path / f"{prefix}{device}.json"
    states = []
    total = 0
    current = None
    files = 0
    for candidate in path.glob(prefix + "*.json"):
      if not re.fullmatch(prefix + r"[0-9a-f]{32}\.json", candidate.name):
        continue
      files += 1
      total += candidate.lstat().st_size
      if total > 6_000_000 or files > 16:
        return {"ok": False}
      state = _read(candidate, viewer)
      if candidate == own:
        current = state
      if state != history:
        states.append(state)
    return {"ok": True, "states": states, "published": current == history}
  except (OSError, ValueError, TypeError, RecursionError, RuntimeError):
    return {"ok": False}
