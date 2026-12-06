from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import _test_support  # noqa: F401
from backend.emulator_toast_config import EmulatorToastConfig


class EmulatorToastConfigTests(unittest.TestCase):
  def setUp(self) -> None:
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.home = Path(directory.name).resolve()
    self.journal = self.home / "backup.json"
    self.config = EmulatorToastConfig(self.journal)

  def disable(self, name: str, kind: str, *, allow: bool = False) -> str:
    return self.config.disable(self.home / name, kind, home=self.home, allow_ps4_notifications=allow)

  def test_xenia_restarts_and_restores_only_the_popup_setting(self) -> None:
    path = self.home / "xenia-canary.config.toml"
    before = b"[UI]\r\nshow_achievement_notification = true # popup\r\n\r\n[Storage]\r\nguest = false\r\n"
    path.write_bytes(before)
    status = path.stat()
    self.assertEqual(self.disable(path.name, "xenia"), "ready")
    self.assertEqual(path.read_bytes(), before.replace(b"true", b"false"))
    self.assertEqual(path.stat().st_mode, status.st_mode)
    self.assertEqual(path.stat().st_uid, status.st_uid)
    path.write_bytes(path.read_bytes().replace(b"guest = false", b"guest = true"))
    self.assertTrue(EmulatorToastConfig(self.journal).restore(home=self.home))
    self.assertEqual(path.read_bytes(), before.replace(b"guest = false", b"guest = true"))

  def test_rpcs3_respects_a_popup_setting_the_player_reenabled(self) -> None:
    path = self.home / "config_BLUS12345.yml"
    before = "Miscellaneous:\n  Show trophy popups: true\n  Another option: false\n"
    path.write_text(before, encoding="utf-8")
    self.assertEqual(self.disable(path.name, "rpcs3"), "ready")
    self.assertIn("Show trophy popups: false", path.read_text())
    path.write_text(before, encoding="utf-8")
    self.assertEqual(self.disable(path.name, "rpcs3"), "changed-by-user")
    self.assertTrue(self.config.restore(home=self.home))
    self.assertEqual(path.read_text(), before)

  def test_shadps4_requires_consent_and_can_restore_only_the_shared_switch(self) -> None:
    global_path = self.home / "config.json"
    custom_path = self.home / "CUSA12345.json"
    global_path.write_text('{"General":{"notification_side":"right"}}')
    custom_path.write_text('{"General":{"trophy_popup_disabled":false}}')
    self.assertEqual(self.disable(global_path.name, "shadps4-notifications"), "consent-required")
    self.assertFalse(self.journal.exists())
    self.assertEqual(self.disable(custom_path.name, "shadps4"), "ready")
    self.assertEqual(self.disable(global_path.name, "shadps4-notifications", allow=True), "ready")
    self.assertTrue(self.config.restore(home=self.home, ps4_notifications_only=True))
    self.assertEqual(json.loads(global_path.read_text()), {"General": {"notification_side": "right"}})
    self.assertEqual(json.loads(custom_path.read_text()), {"General": {"trophy_popup_disabled": True}})
    self.assertTrue(self.config.restore(home=self.home))
    self.assertEqual(json.loads(custom_path.read_text()), {"General": {"trophy_popup_disabled": False}})

  def test_shadps4_legacy_mute_can_be_upgraded_then_restored_independently(self) -> None:
    path = self.home / "config.json"
    path.write_text('{"General":{"trophy_popup_disabled":false}}')
    self.assertEqual(self.disable(path.name, "shadps4"), "ready")
    self.assertEqual(self.disable(path.name, "shadps4-compat"), "consent-required")
    self.assertEqual(self.disable(path.name, "shadps4-compat", allow=True), "ready")
    self.assertEqual(json.loads(path.read_text()), {
      "General": {"trophy_popup_disabled": True, "notification_popup_disabled": True},
    })
    # A stable emulator can rewrite the legacy JSON and omit the nightly key.
    path.write_text('{"General":{"trophy_popup_disabled":true,"console_language":1}}')
    self.assertEqual(self.disable(path.name, "shadps4-compat", allow=True), "ready")
    self.assertTrue(self.config.restore(home=self.home, ps4_notifications_only=True))
    self.assertEqual(json.loads(path.read_text()), {
      "General": {"trophy_popup_disabled": True, "console_language": 1},
    })
    self.assertTrue(self.config.restore(home=self.home))
    self.assertEqual(json.loads(path.read_text()), {
      "General": {"trophy_popup_disabled": False, "console_language": 1},
    })

  def test_ambiguous_config_is_left_intact(self) -> None:
    path = self.home / "config.yml"
    before = b"Miscellaneous:\n  Show trophy popups: true\n  Show trophy popups: false\n"
    path.write_bytes(before)
    with self.assertRaises(ValueError):
      self.disable(path.name, "rpcs3")
    self.assertFalse(self.journal.exists())
    self.assertEqual(path.read_bytes(), before)
