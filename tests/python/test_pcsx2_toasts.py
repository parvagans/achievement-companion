from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
from backend.emulator_toast_config import EmulatorToastConfig
from backend.pcsx2_toasts import Pcsx2ToastReader, resolve_pcsx2_shortcut_config


class Pcsx2ToastTests(unittest.TestCase):
  app = "2147483648"
  viewer = "76561197960265729"
  launch = "1800000000000:1"
  ready_ini = (
    "[Achievements]\nEnabled = true\nUsername = ExamplePlayer\nNotifications = false\n"
    "SoundEffects = true\nUnlockSound = false\n[Logging]\nEnableFileLogging = true\n"
  )

  def setUp(self) -> None:
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.home = Path(directory.name).resolve()
    self.root = self.home / ".config/PCSX2"
    self.ini = self.root / "inis/PCSX2.ini"
    self.ini.parent.mkdir(parents=True)
    self.ini.write_text(self.ready_ini)
    self.log = self.root / "logs/emulog.txt"
    self.log.parent.mkdir()
    self.media = self.home / "Matched Game.iso"
    self.media.touch()
    self.shortcut = {"exe": "pcsx2", "LaunchOptions": f'-batch -fullscreen -- "{self.media}"'}
    self.lookup = self.enterContext(patch("backend.pcsx2_toasts.load_steam_account_shortcut", return_value=self.shortcut))
    self.reader = Pcsx2ToastReader()
    self.clock = self.enterContext(patch("backend.pcsx2_toasts.time.time", return_value=1800000001.0))

  def lines(self, *messages: str, game: int | None = None) -> None:
    with self.log.open("a", encoding="utf-8") as file:
      if game is not None:
        file.write(f"[    1.5000] Achievements: Game {game} loaded, hardcore enabled\n")
      for message in messages:
        file.write(f"[    2.0000] Achievements: {message}\n")

  def read(self) -> dict:
    return self.reader.read(self.app, self.viewer, self.launch, home=self.home, read_username=lambda: "exampleplayer")

  def test_fresh_unlocks_only_and_account_shortcut_lookup_is_cached(self) -> None:
    self.lines("Awarding achievement 12: Old", "Achievement Old (12) for game 10 unlocked", game=10)
    self.assertEqual(self.read()["achievements"], [])
    self.lines("Awarding achievement 13: First (chapter)", "Achievement First (chapter) (13) for game 10 unlocked")
    self.assertEqual(self.read()["achievements"], [{
      "id": "10:13:hardcore", "title": "First (chapter)", "achievementId": "13", "gameId": "10",
      "mode": "hardcore", "unlocked": True, "unlockedAt": 1800000001,
    }])
    self.clock.return_value += 2
    self.lines("Awarding achievement 13: First (chapter)", "Achievement First (chapter) (13) for game 10 unlocked")
    self.assertEqual(len(self.read()["achievements"]), 1)
    self.lookup.assert_called_once_with(self.app, self.viewer, home=self.home)
    self.clock.return_value += 18
    self.assertEqual(self.read()["achievements"], [])
    self.assertEqual(self.lookup.call_count, 2)

  def test_game_mode_and_late_or_partial_lines(self) -> None:
    self.lines(game=10)
    self.read()
    self.lines("Achievement Encore (12) for game 10 unlocked",
               "Awarding achievement 13: Different", "Achievement Different (13) for game 11 unlocked",
               "Hardcore disabled", "Awarding achievement 14: Casual")
    with self.log.open("a", encoding="utf-8") as file:
      file.write("Achievements: Achievement Casual (14) for game 10 un")
    self.assertEqual(self.read()["achievements"], [])
    self.clock.return_value += 2
    with self.log.open("a", encoding="utf-8") as file:
      file.write("locked\n")
    self.assertEqual([row["id"] for row in self.read()["achievements"]], ["10:14:softcore"])
    self.lines("Game 10 loaded, hardcore enabled, spectating",
               "Awarding achievement 15: Spectated", "Achievement Spectated (15) for game 10 unlocked")
    self.assertEqual([row["id"] for row in self.read()["achievements"]], ["10:14:softcore"])

  def test_replaced_log_is_baselined_without_replaying_unlocks(self) -> None:
    self.lines(game=10)
    self.read()
    self.log.rename(self.log.with_suffix(".old"))
    self.lines("Awarding achievement 16: Stale", "Achievement Stale (16) for game 10 unlocked", game=10)
    self.assertEqual(self.read()["achievements"], [])
    self.lines("Awarding achievement 17: Live", "Achievement Live (17) for game 10 unlocked")
    self.assertEqual([row["id"] for row in self.read()["achievements"]], ["10:17:hardcore"])

  def test_restorable_mute_leaves_tracking_and_other_audio_enabled(self) -> None:
    original = self.ready_ini.replace("Notifications = false", "Notifications = true").replace("UnlockSound = false", "UnlockSound = true")
    self.ini.write_text(original)
    self.assertEqual(self.read(), {"status": "disabled"})
    resolved = resolve_pcsx2_shortcut_config(self.app, self.viewer, home=self.home, username="ExamplePlayer")
    self.assertIsNotNone(resolved)
    config = EmulatorToastConfig(self.home / "backup.json")
    self.assertEqual(config.disable(resolved.path, "pcsx2", home=self.home, allow_ps4_notifications=False), "ready")
    self.assertEqual(self.ini.read_text(), self.ready_ini)
    self.assertTrue(config.restore(home=self.home))
    self.assertEqual(self.ini.read_text(), original)

  def test_unverified_media_account_config_and_launch_flags_are_left_alone(self) -> None:
    def resolve(username: str = "ExamplePlayer"):
      return resolve_pcsx2_shortcut_config(self.app, self.viewer, home=self.home, username=username)

    self.assertIsNone(resolve("OtherPlayer"))
    base = self.shortcut["LaunchOptions"]
    for options in ('-portable ' + base, '-batch /dev/sr0', 'nonexistent.iso'):
      self.shortcut["LaunchOptions"] = options
      self.assertIsNone(resolve())
    self.shortcut["LaunchOptions"] = base
    self.ini.write_text(self.ready_ini.replace("EnableFileLogging = true", "EnableFileLogging = false"))
    self.assertIsNone(resolve())
    self.ini.write_text(self.ready_ini.replace("UnlockSound = false\n", ""))
    self.assertIsNone(resolve())
    self.ini.write_text(self.ready_ini)
    overrides = self.root / "gamesettings"
    overrides.mkdir()
    (overrides / "SLUS-00000.ini").write_text("[Achievements]\nUnlockSound = true\n")
    self.assertIsNone(resolve())


if __name__ == "__main__":
  unittest.main()
