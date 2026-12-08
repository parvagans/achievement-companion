"""Composite the Xbox 360 unlock into an exported Steam clip, preserving its audio."""

from __future__ import annotations

import base64
import json
import os
import shutil
import struct
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory


def prepare_clip_export(directory: str) -> TemporaryDirectory[str] | None:
  if not Path(directory).is_absolute() or shutil.which("ffmpeg") is None or shutil.which("ffprobe") is None:
    return None
  try:
    return TemporaryDirectory(prefix=".ac-clip-", dir=Path(directory).resolve(strict=True))
  except (OSError, ValueError):
    return None


def compose_clip_export(stage: Path, name: str, png: str, start_ms: int, end_ms: int) -> bool:
  if (not name or name in (".", "..") or any(character in name for character in "/\\\x00")
      or type(start_ms) is not int or type(end_ms) is not int or not 0 <= start_ms < end_ms <= 300_000
      or not png.startswith("data:image/png;base64,") or len(png) > 400_000):
    return False
  ffmpeg = shutil.which("ffmpeg")
  ffprobe = shutil.which("ffprobe")
  if ffmpeg is None or ffprobe is None:
    return False
  source = stage / "source.mp4"
  poster = stage / "toast.png"
  output = stage / "result.mp4"
  try:
    poster_bytes = base64.b64decode(png.removeprefix("data:image/png;base64,"), validate=True)
    if not poster_bytes.startswith(b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR") or len(poster_bytes) < 33:
      return False
    poster_width, poster_height = struct.unpack_from(">II", poster_bytes, 16)
    if not 128 <= poster_width <= 824 or poster_height != 128 or not source.is_file() or source.is_symlink():
      return False
    poster.write_bytes(poster_bytes)
    info = subprocess.run(
      [ffprobe, "-v", "error", "-protocol_whitelist", "file", "-f", "mov", "-select_streams", "v:0",
       "-show_entries", "stream=width,height", "-of", "json", str(source)],
      stdin=subprocess.DEVNULL, capture_output=True, check=True, timeout=15,
    )
    video = json.loads(info.stdout)["streams"][0]
    width = min(8192, int(video["width"]))
    if width < 64 or not 64 <= int(video["height"]) <= 8192:
      return False
    # Match the proportion and bottom margin of the in-plugin clip viewer.
    toast_width = max(2, 2 * round(width * 0.39 * poster_width / 824 / 2))
    overlay = (
      f"[1:v]scale={toast_width}:-2[toast];"
      f"[0:v][toast]overlay=x=(W-w)/2:y=H-h-H*0.08:enable='gte(t,{start_ms / 1000:.3f})*lt(t,{end_ms / 1000:.3f})'[out]"
    )
    subprocess.run(
      [ffmpeg, "-hide_banner", "-loglevel", "error", "-nostdin", "-filter_complex_threads", "1",
       "-protocol_whitelist", "file", "-f", "mov", "-i", str(source), "-f", "png_pipe", "-i", str(poster),
       "-filter_complex", overlay, "-map", "[out]", "-map", "0:a?", "-c:v", "libx264", "-threads", "2",
       "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(output)],
      stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, check=True, timeout=180,
    )
    stem = name.encode("utf-8")[:180].decode("utf-8", errors="ignore").strip()
    for index in range(1_000):
      suffix = f" ({index})" if index else ""
      destination = stage.parent / f"{stem}{suffix}.mp4"
      try:
        # Reserve a unique filename before publishing the finished video.
        with destination.open("xb"):
          pass
      except FileExistsError:
        continue
      try:
        os.replace(output, destination)
      except OSError:
        destination.unlink(missing_ok=True)
        raise
      return True
  except (OSError, ValueError, TypeError, KeyError, IndexError, subprocess.SubprocessError):
    return False
  return False
