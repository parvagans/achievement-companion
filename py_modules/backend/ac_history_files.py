"""Private local backup. Only publish a completed export, never a partial file."""
import json
import os
import re
import threading
from pathlib import Path

_lock = threading.Lock()
_limit = 512 * 1024 * 1024


def history_file(root: Path, action: str, viewer: str, offset: int, payload: str) -> dict:
  if (not isinstance(viewer, str) or not re.fullmatch(r"[1-9][0-9]{16}", viewer)
      or type(offset) is not int or not 0 <= offset <= _limit or not isinstance(payload, str)):
    return {"ok": False}
  target = root / f"ac-history-{viewer}.jsonl"
  stage = target.with_suffix(".partial")
  try:
    with _lock:
      if action == "begin" and offset == 0:
        stage.unlink(missing_ok=True)
        with os.fdopen(os.open(stage, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb"):
          pass
        return {"ok": True}
      if action == "delete":
        stage.unlink(missing_ok=True)
        target.unlink(missing_ok=True)
        return {"ok": True}
      if action == "read":
        with os.fdopen(os.open(target, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)), "rb") as stream:
          stream.seek(offset)
          data = stream.readline(1024 * 1024 + 1)
          if len(data) > 1024 * 1024 or (data and not data.endswith(b"\n")):
            return {"ok": False}
          return {"ok": True, "payload": data.decode("utf-8"), "offset": stream.tell()}
      if action not in ("append", "finish") or stage.is_symlink() or stage.stat().st_size != offset:
        return {"ok": False}
      if action == "finish" and offset:
        os.replace(stage, target)
        return {"ok": True, "name": target.name}
      data = (payload + "\n").encode("utf-8")
      if len(data) > 1024 * 1024 or offset + len(data) > _limit or "\n" in payload:
        return {"ok": False}
      batch = json.loads(payload)
      if not isinstance(batch, list) or not batch or any(
          not isinstance(item, dict) or item.get("viewer") != viewer for item in batch):
        return {"ok": False}
      with os.fdopen(os.open(stage, os.O_APPEND | os.O_WRONLY | getattr(os, "O_NOFOLLOW", 0)), "ab") as stream:
        stream.write(data)
      return {"ok": True, "offset": offset + len(data)}
  except (OSError, ValueError, RecursionError):
    return {"ok": False}
