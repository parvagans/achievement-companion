from __future__ import annotations

import base64
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py_modules"))

from backend.achievement_clip_export import compose_clip_export, prepare_clip_export


class AchievementClipExportTests(unittest.TestCase):
  def test_incomplete_or_invalid_export_is_rejected(self) -> None:
    self.assertIsNone(prepare_clip_export("relative/path"))
    with tempfile.TemporaryDirectory() as stage:
      self.assertFalse(compose_clip_export(Path(stage), "../escape", "data:image/png;base64,", 500, 1400))
      self.assertFalse(compose_clip_export(Path(stage), "Clip", "data:image/png;base64,", 500, 1400))

  @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg tools are unavailable")
  def test_mp4_contains_the_toast_only_in_the_unlock_window_and_keeps_audio(self) -> None:
    def ffmpeg(*args: str) -> bytes:
      return subprocess.run(
        ["ffmpeg", "-v", "error", "-nostdin", *args], capture_output=True, check=True, timeout=30,
      ).stdout

    with tempfile.TemporaryDirectory() as directory:
      stage = prepare_clip_export(directory)
      self.assertIsNotNone(stage)
      with stage as temp:
        work = Path(temp)
        source = work / "source.mp4"
        ffmpeg("-f", "lavfi", "-i", "color=black:s=320x180:r=20:d=2", "-f", "lavfi", "-i",
               "sine=frequency=440:duration=2", "-c:v", "libx264", "-threads", "1", "-c:a", "aac", str(source))
        png = ffmpeg("-f", "lavfi", "-i", "color=red:s=824x128,format=rgba", "-frames:v", "1", "-threads", "1",
                     "-f", "image2pipe", "-c:v", "png", "-")
        png_data = "data:image/png;base64," + base64.b64encode(png).decode("ascii")
        prior_export = Path(directory) / "Clip.mp4"
        prior_export.write_bytes(b"existing video")
        self.assertTrue(compose_clip_export(work, "Clip", png_data, 500, 1400))
        output = Path(directory) / "Clip (1).mp4"
        self.assertEqual(prior_export.read_bytes(), b"existing video")

        def red_value_at(seconds: str) -> int:
          pixels = ffmpeg("-ss", seconds, "-i", str(output), "-vf", "crop=4:4:158:152,format=rgb24",
                          "-frames:v", "1", "-threads", "1", "-f", "rawvideo", "-")
          self.assertEqual(len(pixels), 48)
          return max(pixels[::3])

        self.assertLess(red_value_at("0.2"), 16)
        self.assertGreater(red_value_at("0.8"), 220)
        self.assertLess(red_value_at("1.6"), 16)
        self.assertEqual(ffmpeg("-i", str(output), "-map", "0:a", "-c:a", "copy", "-f", "adts", "-"),
                         ffmpeg("-i", str(source), "-map", "0:a", "-c:a", "copy", "-f", "adts", "-"))


if __name__ == "__main__":
  unittest.main()
