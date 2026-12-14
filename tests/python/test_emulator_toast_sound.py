import base64
import io
import os
import sys
import tempfile
import unittest
import wave
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py_modules"))

from backend.emulator_toast_sound import (
  import_emulator_toast_sound, load_emulator_toast_sound, load_rpcs3_unlock_chime, load_shadps4_unlock_chime,
)


class EmulatorToastSoundTests(unittest.TestCase):
  def setUp(self):
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.root = Path(directory.name)
    self.home = self.root / "home"
    self.home.mkdir()
    self.settings = self.root / "settings"
    self.settings.mkdir()
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as audio:
      audio.setparams((1, 2, 8_000, 0, "NONE", "not compressed"))
      audio.writeframes(b"\x00\x00" * 100)
    self.wave = buffer.getvalue()

  def import_clip(self, path):
    return import_emulator_toast_sound(str(path), home=self.home, settings=self.settings)

  def test_import_persists_a_copy_of_the_clip(self):
    self.assertIsNone(load_emulator_toast_sound(self.settings))
    path = self.home / "My chime.WAV"
    path.write_bytes(self.wave)
    self.assertEqual(self.import_clip(path), path.name)
    path.unlink()
    expected = "data:audio/wav;base64," + base64.b64encode(self.wave).decode("ascii")
    self.assertEqual(load_emulator_toast_sound(self.settings), expected)

  def test_invalid_replacements_preserve_saved_clip(self):
    valid = self.home / "valid.wav"
    valid.write_bytes(self.wave)
    self.assertEqual(self.import_clip(valid), valid.name)
    saved = load_emulator_toast_sound(self.settings)
    for name, data in [("bad.wav", b"unrecognized WAV contents"), ("bad.mp3", self.wave),
                       ("large.wav", self.wave + b"\x00" * 1_048_576)]:
      with self.subTest(name=name):
        path = self.home / name
        path.write_bytes(data)
        self.assertIsNone(self.import_clip(path))
    outside = self.root / "outside.wav"
    outside.write_bytes(self.wave)
    self.assertIsNone(self.import_clip(outside))
    self.assertIsNone(self.import_clip("valid.wav"))
    self.assertEqual(load_emulator_toast_sound(self.settings), saved)

  def test_hardlinked_file_is_rejected(self):
    outside = self.root / "outside.wav"
    outside.write_bytes(self.wave)
    linked = self.home / "link.wav"
    try:
      os.link(outside, linked)
    except OSError as error:
      self.skipTest(f"Hard links unavailable: {error}")
    self.assertIsNone(self.import_clip(linked))

  def test_console_clips_are_independent_and_inherit_an_older_shared_file(self):
    legacy = self.home / "shared.wav"
    legacy.write_bytes(self.wave)
    self.assertEqual(self.import_clip(legacy), legacy.name)
    shared = load_emulator_toast_sound(self.settings)
    self.assertEqual(load_emulator_toast_sound(self.settings, "rpcs3"), shared)
    self.assertEqual(load_emulator_toast_sound(self.settings, "xenia"), shared)
    ps3 = self.home / "ps3.mp3"
    ps3.write_bytes(b"ID3\x04")
    self.assertEqual(import_emulator_toast_sound(str(ps3), home=self.home, settings=self.settings, console="rpcs3"), ps3.name)
    self.assertTrue(load_emulator_toast_sound(self.settings, "rpcs3").startswith("data:audio/mpeg;"))
    self.assertEqual(load_emulator_toast_sound(self.settings, "xenia"), shared)
    self.assertIsNone(load_emulator_toast_sound(self.settings, "shadps4"))
    self.assertEqual(import_emulator_toast_sound(str(ps3), home=self.home, settings=self.settings, console="shadps4"), ps3.name)
    self.assertTrue(load_emulator_toast_sound(self.settings, "shadps4").startswith("data:audio/mpeg;"))
    self.assertIsNone(load_emulator_toast_sound(self.settings, "../xenia"))

  def test_completion_audio_is_separate_from_console_and_legacy_unlock_clips(self):
    wave_path = self.home / "unlock.wav"
    wave_path.write_bytes(self.wave)
    fanfare = self.home / "fanfare.mp3"
    fanfare.write_bytes(b"ID3\x04")
    self.assertEqual(self.import_clip(wave_path), wave_path.name)
    self.assertIsNone(load_emulator_toast_sound(self.settings, "xenia", completion=True))
    self.assertEqual(import_emulator_toast_sound(str(fanfare), home=self.home, settings=self.settings,
                                                 console="xenia", completion=True), fanfare.name)
    self.assertEqual(load_emulator_toast_sound(self.settings, "xenia", completion=True), "data:audio/mpeg;base64,SUQzBA==")
    self.assertTrue(load_emulator_toast_sound(self.settings, "xenia").startswith("data:audio/wav;"))
    self.assertIsNone(load_emulator_toast_sound(self.settings, "pcsx2", completion=True))

  def test_steam_unlock_and_completion_have_two_independent_upload_slots(self):
    unlock = self.home / "unlock.wav"
    unlock.write_bytes(self.wave)
    complete = self.home / "complete.mp3"
    complete.write_bytes(b"ID3\x04")
    self.assertEqual(import_emulator_toast_sound(str(unlock), home=self.home, settings=self.settings, console="steam"), unlock.name)
    self.assertIsNone(load_emulator_toast_sound(self.settings, "steam", completion=True))
    self.assertEqual(import_emulator_toast_sound(str(complete), home=self.home, settings=self.settings,
                                                console="steam", completion=True), complete.name)
    self.assertTrue(load_emulator_toast_sound(self.settings, "steam").startswith("data:audio/wav;"))
    self.assertEqual(load_emulator_toast_sound(self.settings, "steam", completion=True), "data:audio/mpeg;base64,SUQzBA==")
    self.assertIsNone(load_emulator_toast_sound(self.settings, "xenia"))
    self.assertIsNone(load_emulator_toast_sound(self.settings, "xenia", completion=True))

  def test_ps3_console_default_uses_a_local_mp3_if_available(self):
    self.assertIsNone(load_rpcs3_unlock_chime(self.settings))
    path = self.settings / "ps3-trophy-sound-effect.mp3"
    path.write_bytes(b"not audio")
    self.assertIsNone(load_rpcs3_unlock_chime(self.settings))
    path.write_bytes(b"ID3\x04")
    self.assertEqual(load_rpcs3_unlock_chime(self.settings), "data:audio/mpeg;base64,SUQzBA==")

  def test_ps4_console_default_prefers_its_own_clip_and_can_use_the_shared_chime(self):
    ps3 = self.settings / "ps3-trophy-sound-effect.mp3"
    ps4 = self.settings / "ps4-trophy-sound-effect.mp3"
    self.assertIsNone(load_shadps4_unlock_chime(self.settings))
    ps3.write_bytes(b"ID3\x04")
    self.assertEqual(load_shadps4_unlock_chime(self.settings), "data:audio/mpeg;base64,SUQzBA==")
    ps4.write_bytes(b"not audio")
    self.assertEqual(load_shadps4_unlock_chime(self.settings), "data:audio/mpeg;base64,SUQzBA==")
    ps4.write_bytes(b"ID3\x05")
    self.assertEqual(load_shadps4_unlock_chime(self.settings), "data:audio/mpeg;base64,SUQzBQ==")
    self.assertEqual(load_rpcs3_unlock_chime(self.settings), "data:audio/mpeg;base64,SUQzBA==")
