from __future__ import annotations

import base64
import os
import runpy
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import _test_support  # noqa: F401
from backend import xenia_achievements
from test_backend_steam_shortcuts import _build_shortcuts_vdf_with_command_fields
from test_xenia_gpd import _achievement, _container, _png, _text
from test_xenia_media import stfs, svod, xex, xex_with_title_resource, zar


APP_ID = 2493414760
STEAM_ID_BASE = 76561197960265728
ACCOUNT_A = 123
ACCOUNT_B = 456
PROFILE_A = "E000000000000001"
PROFILE_B = "E000000000000002"
TITLE_A = "4D53085B"
TITLE_B = "454109C9"


class XeniaBackendTests(unittest.TestCase):
  def test_local_chime_is_optional_and_bounded(self) -> None:
    chime = self.home / "xbox-360-unlock.mp3"
    self.assertIsNone(xenia_achievements.load_xenia_unlock_chime(self.home))
    chime.write_bytes(b"not audio")
    self.assertIsNone(xenia_achievements.load_xenia_unlock_chime(self.home))
    chime.write_bytes(b"ID3" + b"\0" * (128 * 1024))
    self.assertIsNone(xenia_achievements.load_xenia_unlock_chime(self.home))
    chime.write_bytes(b"ID3\0")
    self.assertEqual(xenia_achievements.load_xenia_unlock_chime(self.home), "data:audio/mpeg;base64,SUQzAA==")

  def setUp(self) -> None:
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.home = Path(directory.name).resolve() / "player home"
    emulation = self.home / "Emulation"
    self.launcher = emulation / "tools/launchers/xenia.sh"
    self.launcher.parent.mkdir(parents=True)
    self.launcher.write_text("#!/bin/bash\nexit 81\n", encoding="utf-8")
    self.root = emulation / "roms/xbox360"
    self.root.mkdir(parents=True)
    (self.root / "portable.txt").touch()
    (self.root / "xenia_canary.exe").touch()
    self.config = self.root / "xenia-canary.config.toml"
    self._select_profile(PROFILE_A)

    self.game_a = self._game("Unrelated filename.xex", TITLE_A)
    self.game_b = self._game("Other launch.xex", TITLE_B)
    self._shortcut(ACCOUNT_A, self.game_a)
    interpreter = patch.object(xenia_achievements, "_SYSTEM_PYTHON", Path(sys.executable).resolve())
    interpreter.start()
    self.addCleanup(interpreter.stop)

  def _game(self, filename: str, title: str) -> Path:
    path = self.root / filename
    path.write_bytes(xex(int(title, 16)))
    return path

  def _select_profile(self, profile: str) -> None:
    self.config.write_text(
      f'[Profiles]\nlogged_profile_slot_0_xuid = "{profile}"\n'
      f'logged_profile_slot_1_xuid = "{PROFILE_B}"\n',
      encoding="utf-8",
    )

  def _shortcut(
    self, account: int, game: Path, *, launcher: Path | None = None, extra_options: str = "", app_id: int = APP_ID,
  ) -> None:
    self._write_shortcut(account, f'"{(launcher or self.launcher).as_posix()}"', f'"Z:{game.as_posix()}"{extra_options}',
                         self.root, app_id=app_id)

  def _write_shortcut(self, account: int, target: str, args: str, start_dir: Path, *, app_id: int = APP_ID) -> None:
    path = self.home / ".local/share/Steam/userdata" / str(account) / "config/shortcuts.vdf"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(_build_shortcuts_vdf_with_command_fields(
      app_id=app_id,
      app_name="Shortcut's human-readable name",
      exe=target,
      launch_options=args,
      start_dir=start_dir.as_posix(),
      tag="Xenia",
    ))

  def _write_gpd(self, profile: str, title: str, rows: list[tuple[int, int, bytes]], *, content: Path | None = None) -> None:
    path = (content or self.root / "content") / profile / "FFFE07D1" / "00010000" / profile / f"{title}.gpd"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(_container(rows))

  def _progress(self, profile: str, title: str, *, earned: int) -> None:
    self._write_gpd(profile, title, [
      (1, number, _achievement(number, flags=0x20008 if number == earned else 0x8))
      for number in (1, 2)
    ])

  def _read(self, account: int = ACCOUNT_A, app_id: int = APP_ID) -> dict:
    return xenia_achievements.load_xenia_shortcut_achievements(
      str(app_id), str(STEAM_ID_BASE + account), home=self.home,
    )

  def test_optional_title_id_matches_the_verified_game(self) -> None:
    self._progress(PROFILE_A, TITLE_A, earned=1)

    def read(expected_title_id: str) -> dict:
      return xenia_achievements.load_xenia_shortcut_achievements(
        str(APP_ID), str(STEAM_ID_BASE + ACCOUNT_A), home=self.home, expected_title_id=expected_title_id,
      )

    self.assertEqual(read(TITLE_A), self._read())
    self.assertEqual(read(TITLE_B), {"status": "unmatched"})
    with patch.object(xenia_achievements, "_load_xenia_shortcut", side_effect=AssertionError("Unexpected game read")):
      self.assertEqual(read(TITLE_A.lower()), {"status": "unavailable"})

  def _read_game_info(self, account: int = ACCOUNT_A) -> dict:
    return xenia_achievements.load_xenia_shortcut_game_info(
      str(APP_ID), str(STEAM_ID_BASE + account), home=self.home,
    )

  def _toast_read(self, reader: xenia_achievements.XeniaToastReader, launch: str = "1781234567000:1") -> dict:
    return reader.read(str(APP_ID), str(STEAM_ID_BASE + ACCOUNT_A), launch, home=self.home)

  def _profile_summary(self, profile_id: str | None = None, *, account: int = ACCOUNT_A) -> dict:
    return xenia_achievements.load_xenia_profile_summary(str(STEAM_ID_BASE + account), profile_id, home=self.home)

  def test_profile_summary_reads_the_primary_profiles_local_catalog_without_shortcut_duplicates(self) -> None:
    self.assertEqual(self._profile_summary(), {"status": "no-profile"})
    self.assertEqual(self._profile_summary(account=ACCOUNT_B), {"status": "no-shortcuts"})

    self._write_gpd(PROFILE_A, TITLE_A, [
      (1, 1, _achievement(1, flags=0x20008)), (1, 2, _achievement(2, flags=0)), (2, 1, _png()),
      (5, 0x8000, _text("First game")),
    ])
    self._write_gpd(PROFILE_A, TITLE_B, [
      (1, 1, _achievement(1, flags=0x8)), (5, 0x8000, _text("Second game")),
    ])
    self._progress(PROFILE_B, TITLE_A, earned=2)
    shortcut = self.home / ".local/share/Steam/userdata" / str(ACCOUNT_A) / "config/shortcuts.vdf"
    original = shortcut.read_bytes()
    duplicate = _build_shortcuts_vdf_with_command_fields(
      app_id=APP_ID - 1,
      exe=f'"{self.launcher.as_posix()}"',
      launch_options=f'"Z:{self.game_a.as_posix()}"',
    )
    # Keep the first entry and replace the second entry's index in the outer shortcuts map.
    second_entry_fields = duplicate[len(b"\0shortcuts\0\0" + b"0\0"):]
    shortcut.write_bytes(original[:-1] + b"\0" + b"1\0" + second_entry_fields)

    result = self._profile_summary()
    self.assertEqual(result["status"], "ready")
    self.assertEqual(result["games"], [
      {"titleId": TITLE_A, "title": "First game", "earned": 25, "total": 50, "unlocked": 1, "totalAchievements": 2,
       "shortcutAppId": str(APP_ID - 1)},
      {"titleId": TITLE_B, "title": "Second game", "earned": 0, "total": 25, "unlocked": 0, "totalAchievements": 1},
    ])
    self.assertEqual([profile["gamesCount"] for profile in result["profiles"]], [2, 1])
    self.assertEqual(result["profileId"], result["profiles"][0]["id"])
    self.assertNotIn(PROFILE_A, str(result))
    self.assertNotIn(PROFILE_B, str(result))
    self.assertNotIn(str(self.home), str(result))

  def test_profile_summary_requires_selection_when_ambiguous_and_keeps_stale_choices_explicit(self) -> None:
    self._select_profile("")
    self._progress(PROFILE_A, TITLE_A, earned=1)
    single = self._profile_summary()
    self.assertEqual(single["status"], "ready")
    self._progress(PROFILE_B, TITLE_B, earned=0)

    choices = self._profile_summary()
    self.assertEqual(choices["status"], "choose-profile")
    self.assertNotIn("games", choices)
    selected = self._profile_summary(choices["profiles"][1]["id"])
    self.assertEqual(selected["status"], "ready")
    self.assertEqual([(game["titleId"], game["earned"]) for game in selected["games"]], [(TITLE_B, 0)])
    self.assertEqual(self._profile_summary("f" * 64), choices)
    self.assertEqual(self._profile_summary(PROFILE_A), {"status": "unavailable"})

  def test_profile_summary_uses_only_matching_logins_from_the_local_xenia_log(self) -> None:
    self._progress(PROFILE_A, TITLE_A, earned=1)
    self._progress(PROFILE_B, TITLE_B, earned=0)
    (self.root / "xenia.log").write_bytes(
      f"i> 00000001 Loaded Old Gamertag (GUID: {PROFILE_A}) to slot 0\r\n".encode()
      + b"x" * (512 * 1024) + b"\n"
      + f"i> f:0000000 00000001 Loaded New Gamertag (GUID: {PROFILE_A}) to slot 0\n"
        f"i> 00000002 Loaded Unsafe<Name> (GUID: {PROFILE_B}) to slot 1\n"
        "i> 00000002 Loaded Other Player (GUID: E000000000000003) to slot 2\n".encode()
    )
    result = self._profile_summary()
    self.assertEqual(result["status"], "ready")
    self.assertEqual(result["profiles"][0]["name"], "New Gamertag")
    self.assertNotIn("name", result["profiles"][1])
    self.assertNotIn("Other Player", str(result))
    self.assertNotIn(PROFILE_A, str(result))
    self.assertNotIn(PROFILE_B, str(result))

  def test_log_accepts_distinct_handle_ctime_but_rejects_changes(self) -> None:
    reader = runpy.run_path(str(Path(__file__).resolve().parents[2] / "bin/ac-xenia"))["_logged_profile_names"]
    log = self.root / "xenia.log"
    log.write_text(f"i> 00000001 Loaded Player (GUID: {PROFILE_A}) to slot 0\n", encoding="ascii")
    info = log.lstat()
    handle = Mock(wraps=info, st_dev=info.st_dev, st_ino=info.st_ino, st_size=info.st_size,
                  st_mode=info.st_mode, st_mtime_ns=info.st_mtime_ns, st_ctime_ns=info.st_ctime_ns + 1)
    with patch.object(os, "fstat", return_value=handle):
      self.assertEqual(reader(log, self.home), {PROFILE_A: "Player"})
    with patch.object(os, "fstat", side_effect=[handle, info]):
      self.assertEqual(reader(log, self.home), {})

  def test_profile_summary_ignores_a_log_redirected_outside_the_installation(self) -> None:
    self._progress(PROFILE_A, TITLE_A, earned=1)
    other_log = self.home / "other.log"
    other_log.write_text(f"i> 00000001 Loaded Other Player (GUID: {PROFILE_A}) to slot 0\n", encoding="utf-8")
    try:
      (self.root / "xenia.log").symlink_to(other_log)
    except OSError as error:
      if getattr(error, "winerror", None) != 1314:
        raise
      self.skipTest("Windows does not grant this account symbolic link privileges.")
    result = self._profile_summary()
    self.assertEqual(result["status"], "ready")
    self.assertNotIn("name", result["profiles"][0])

  def test_profile_summary_only_adds_icons_and_navigation_for_matching_local_shortcuts(self) -> None:
    icon = _png()
    expected_icon = "data:image/png;base64," + base64.b64encode(icon).decode("ascii")
    self._write_gpd(PROFILE_A, TITLE_A, [
      (1, 1, _achievement(1, flags=0x20008)), (2, 0x8000, icon),
    ])
    self._write_gpd(PROFILE_A, TITLE_B, [
      (1, 1, _achievement(1, flags=0x8)), (2, 0x8000, icon),
    ])
    self._shortcut(ACCOUNT_B, self.game_b, app_id=APP_ID + 1)

    def installed(account: int) -> dict:
      result = self._profile_summary(account=account)
      return {game["titleId"]: (game.get("iconUrl"), game.get("shortcutAppId")) for game in result["games"]}

    self.assertEqual(installed(ACCOUNT_A), {TITLE_A: (expected_icon, str(APP_ID)), TITLE_B: (None, None)})
    self.assertEqual(installed(ACCOUNT_B), {TITLE_A: (None, None), TITLE_B: (expected_icon, str(APP_ID + 1))})

    self.game_a.unlink()
    self.assertEqual(installed(ACCOUNT_A), {TITLE_A: (None, None), TITLE_B: (None, None)})

    self.game_a.write_bytes(xex(int(TITLE_B, 16)))
    self.assertEqual(installed(ACCOUNT_A), {TITLE_A: (None, None), TITLE_B: (expected_icon, str(APP_ID))})

  def test_toast_watches_verified_progress_without_reading_artwork_or_reopening_unchanged_files(self) -> None:
    config = self.config.read_text() + "\n[UI]\nshow_achievement_notification = false\n"
    self.config.write_text(config)
    reader = xenia_achievements.XeniaToastReader()
    empty = self._toast_read(reader)
    self.assertEqual(empty["status"], "ready")
    self.assertEqual(empty["achievements"], [])
    self.assertNotIn("watch", empty)
    self.assertNotIn(PROFILE_A, str(empty))
    with patch.object(xenia_achievements.subprocess, "run") as process:
      self.assertEqual(self._toast_read(reader), {"status": "unchanged"})
      process.assert_not_called()

    self._write_gpd(PROFILE_A, TITLE_A, [
      (1, 1, _achievement(1, flags=0x20008, image=1)), (2, 1, _png()),
      (1, 2, _achievement(2, flags=0x8)),
    ])
    earned = self._toast_read(reader)
    self.assertEqual(earned["source"], empty["source"])
    self.assertEqual([row["unlocked"] for row in earned["achievements"]], [True, False])
    self.assertNotIn("iconUrl", earned["achievements"][0])
    self.assertEqual(self._toast_read(reader), {"status": "unchanged"})

  def test_toast_requires_explicit_off_and_respects_the_title_override(self) -> None:
    reader = xenia_achievements.XeniaToastReader()
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})
    global_config = self.config.read_text() + "\n[UI]\nshow_achievement_notification = true\n"
    self.config.write_text(global_config)
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})
    game_config = self.root / "config" / f"{TITLE_A}.config.toml"
    game_config.parent.mkdir()
    game_config.write_text("[UI]\nshow_achievement_notification = false\n")
    self.assertEqual(self._toast_read(reader)["status"], "ready")
    self.config.write_text(global_config.replace("true", "false"))
    game_config.write_text("[UI]\nshow_achievement_notification = true\n")
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})

  def test_direct_portable_launch_uses_its_own_config_with_existing_emu_deck_install(self) -> None:
    install = self.home / "Local Apps" / "Xenia Canary"
    install.mkdir(parents=True)
    executable = install / "xenia_canary.exe"
    executable.touch()
    (install / "portable.txt").touch()
    self.config.write_text(self.config.read_text() + "\n[UI]\nshow_achievement_notification = true\n")
    (install / "xenia-canary.config.toml").write_text(
      f'[Profiles]\nlogged_profile_slot_0_xuid = "{PROFILE_B}"\n[UI]\nshow_achievement_notification = false\n',
    )
    self._write_gpd(PROFILE_A, TITLE_A, [(1, 1, _achievement(1, flags=0x20008))])
    self._write_gpd(PROFILE_B, TITLE_A, [(1, 2, _achievement(2, flags=0x20008))], content=install / "content")
    self._write_shortcut(ACCOUNT_A, f'"{executable.as_posix()}"', f'"Z:{self.game_a.as_posix()}"', self.root)
    self.assertEqual(self._read()["achievements"][0]["id"], 2)
    reader = xenia_achievements.XeniaToastReader()
    self.assertEqual(self._toast_read(reader)["achievements"][0]["id"], 2)
    self.assertEqual(self._toast_read(reader), {"status": "unchanged"})
    self.assertEqual(self._read_game_info()["titleId"], TITLE_A)

  def test_direct_native_launch_uses_user_data_root_and_relative_media_from_start_in(self) -> None:
    executable = self.root / "xenia-canary"
    executable.touch()
    (self.root / "portable.txt").unlink()
    user_root = self.home / ".local/share/Xenia"
    user_root.mkdir(parents=True)
    (user_root / "xenia-canary.config.toml").write_text(
      f'[Profiles]\nlogged_profile_slot_0_xuid = "{PROFILE_A}"\n[UI]\nshow_achievement_notification = false\n',
    )
    self._write_gpd(PROFILE_A, TITLE_A, [(1, 5, _achievement(5, flags=0x20008))], content=user_root / "content")
    self._write_shortcut(ACCOUNT_A, f'"{executable.as_posix()}"', f'"{self.game_a.name}" --fullscreen', self.root)
    self.assertEqual(self._toast_read(xenia_achievements.XeniaToastReader())["achievements"][0]["id"], 5)

  def test_global_storage_redirect_keeps_the_override_in_the_initial_config_root(self) -> None:
    moved = self.home / "Saved Xenia profiles"
    self.config.write_text(self.config.read_text() + (
      f'\n[Storage]\nstorage_root = "{moved.as_posix()}"\ncontent_root = "library"\n'
      '[UI]\nshow_achievement_notification = false\n'
    ))
    self._write_gpd(PROFILE_A, TITLE_A, [(1, 7, _achievement(7, flags=0x20008))], content=moved / "library")
    self.assertEqual(self._read()["achievements"][0]["id"], 7)
    reader = xenia_achievements.XeniaToastReader()
    self.assertEqual(self._toast_read(reader)["achievements"][0]["id"], 7)
    override = self.root / "config" / f"{TITLE_A}.config.toml"
    override.parent.mkdir()
    override.write_text("[UI]\nshow_achievement_notification = true\n")
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})

  def test_direct_launcher_resolves_flags_and_checks_game_overrides_at_the_startup_root(self) -> None:
    executable = self.root / "xenia_canary.exe"
    initial = self.home / "Xenia state"
    initial.mkdir()
    settings = self.home / "Xenia settings"
    settings.mkdir()
    config = settings / "custom profile.toml"
    config.write_text(
      f'[Profiles]\nlogged_profile_slot_0_xuid = "{PROFILE_A}"\n[UI]\nshow_achievement_notification = false\n',
    )
    game_config = initial / "config" / f"{TITLE_A}.config.toml"
    game_config.parent.mkdir()
    game_config.write_text("[UI]\nshow_achievement_notification = true\n")
    self._write_gpd(PROFILE_A, TITLE_A, [(1, 4, _achievement(4, flags=0x20008))], content=initial / "custom content")
    args = (f'"{executable.as_posix()}" --config "{config.name}" --storage_root "{initial.as_posix()}" '
            f'--content_root="custom content" --target="Z:{self.game_a.as_posix()}"')
    self._write_shortcut(ACCOUNT_A, "/usr/bin/wine64", args, settings)
    reader = xenia_achievements.XeniaToastReader()
    self.assertEqual(self._read()["achievements"][0]["id"], 4)
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})
    def popup_config():
      return xenia_achievements.load_xenia_shortcut_popup_config(
        str(APP_ID), str(STEAM_ID_BASE + ACCOUNT_A), home=self.home,
      )
    self.assertEqual(popup_config(), {"status": "needs-edit", "path": str(game_config)})
    self._write_shortcut(ACCOUNT_A, "/usr/bin/wine64", args + " --show_achievement_notification=false", settings)
    self.assertEqual(self._toast_read(reader)["achievements"][0]["id"], 4)
    self.assertEqual(popup_config(), {"status": "ready"})
    self._write_shortcut(ACCOUNT_A, "/usr/bin/wine64", args + " --show_achievement_notification=true", settings)
    self.assertEqual(self._toast_read(reader), {"status": "disabled"})
    self.assertEqual(popup_config(), {"status": "unavailable"})

  def test_game_info_before_profile_initialization_uses_verified_media(self) -> None:
    self.game_a.write_bytes(xex(int(TITLE_A, 16), version=0x10000304))
    self._select_profile("0000000000000000")
    expected = {
      "status": "ready", "appId": APP_ID, "titleId": TITLE_A,
      "version": "1.0.3.4", "media": "Xbox 360 executable",
    }
    self.assertEqual(self._read_game_info(), expected)
    self.assertEqual(self._read(), {"status": "unavailable", "reason": "needs-profile"})
    self.config.unlink()
    self.assertEqual(self._read_game_info(), expected)

  def test_game_info_never_reads_other_accounts_or_secondary_profiles(self) -> None:
    self._shortcut(ACCOUNT_B, self.game_b)
    self._write_gpd(PROFILE_A, TITLE_A, [(2, 0x8000, _png()), (5, 0x8000, _text("Player A title"))])
    self._write_gpd(PROFILE_B, TITLE_B, [(2, 0x8000, _png()), (5, 0x8000, _text("Player B title"))])

    first = self._read_game_info()
    self.assertEqual(first["titleId"], TITLE_A)
    self.assertEqual(first["title"], "Player A title")
    self.assertEqual(first["artworkType"], "icon")
    self.assertNotIn("achievements", first)

    second = self._read_game_info(ACCOUNT_B)
    self.assertEqual(second["titleId"], TITLE_B)
    self.assertNotIn("title", second)
    self.assertNotIn("artwork", second)
    self.assertEqual(self._read_game_info(789), {"status": "unmatched"})

    self._select_profile(PROFILE_B)
    self.assertNotIn("title", self._read_game_info())
    self.assertEqual(self._read_game_info(ACCOUNT_B)["title"], "Player B title")

  def test_invalid_media_cannot_acquire_title_metadata(self) -> None:
    self.game_a.write_bytes(b"CON " + bytes(128))
    self._write_gpd(PROFILE_A, TITLE_A, [(5, 0x8000, _text("Verified only with the game"))])
    self.assertEqual(self._read_game_info(), {"status": "unavailable"})

  def test_title_comes_from_media_and_profile_from_primary_slot(self) -> None:
    self._progress(PROFILE_A, TITLE_A, earned=1)
    self._progress(PROFILE_B, TITLE_A, earned=2)
    self._progress(PROFILE_A, TITLE_B, earned=2)

    result = self._read()
    self.assertEqual((result["status"], result["titleId"]), ("ready", TITLE_A))
    self.assertEqual([achievement["unlocked"] for achievement in result["achievements"]], [True, False])

    self._select_profile(PROFILE_B.lower())
    result = self._read()
    self.assertEqual((result["status"], result["titleId"]), ("ready", TITLE_A))
    self.assertEqual([achievement["unlocked"] for achievement in result["achievements"]], [False, True])
    self.assertNotIn(PROFILE_B, str(result))

  def test_disc_art_fills_icons_for_visible_and_revealable_achievements(self) -> None:
    icon = _png()
    self.game_a.write_bytes(xex_with_title_resource(_container([
      (2, 1, b"invalid duplicate of earned icon"),
      (2, 2, icon),
      (2, 3, icon),
      (2, 999, icon),
    ])))
    self._write_gpd(PROFILE_A, TITLE_A, [
      (1, 1, _achievement(1, flags=0x20008)),
      (1, 2, _achievement(2, flags=0x8, image=2)),
      (1, 3, _achievement(3, flags=0, image=3)),
      (2, 1, icon),
    ])
    gpd = self.root / "content" / PROFILE_A / "FFFE07D1" / "00010000" / PROFILE_A / f"{TITLE_A}.gpd"
    before = gpd.read_bytes()
    earned, locked, secret = self._read()["achievements"]
    expected_icon = "data:image/png;base64," + base64.b64encode(icon).decode("ascii")
    self.assertTrue(earned["unlocked"])
    self.assertEqual(earned["iconUrl"], expected_icon)
    self.assertFalse(locked["unlocked"])
    self.assertEqual(locked["iconUrl"], expected_icon)
    self.assertTrue(secret["hidden"])
    self.assertFalse(secret["unlocked"])
    self.assertEqual(secret["title"], "Secret Achievement")
    self.assertEqual(secret["description"], "")
    self.assertEqual(secret["hiddenDetails"], {"title": "Example 🎮", "description": "Locked hint"})
    # My Achievements keeps this artwork off the concealed row and uses it on reveal.
    self.assertEqual(secret["iconUrl"], expected_icon)
    self.assertEqual(gpd.read_bytes(), before)

    self.game_a.write_bytes(xex_with_title_resource(b"Invalid XDBF payload"))
    restored = self._read()
    self.assertEqual(restored["status"], "ready")
    self.assertEqual(restored["achievements"][0]["iconUrl"], expected_icon)
    self.assertNotIn("iconUrl", restored["achievements"][1])

  def test_package_shortcuts_fill_achievement_icons_without_writing_profile(self) -> None:
    icon = _png()
    self._write_gpd(PROFILE_A, TITLE_A, [
      (1, 1, _achievement(1, flags=0x20008, image=1)),
      (1, 2, _achievement(2, flags=0x8, image=2)),
    ])
    self._progress(PROFILE_A, TITLE_B, earned=2)
    executable = xex_with_title_resource(_container([(2, 1, icon)]))
    profile = self.root / "content" / PROFILE_A / "FFFE07D1" / "00010000" / PROFILE_A / f"{TITLE_A}.gpd"
    before = profile.read_bytes()
    for name, contents in (
      ("arcade", stfs(executable)),
      ("games-on-demand", svod(executable, layout="single")[0]),
      ("disc.zar", zar(executable)),
    ):
      with self.subTest(name=name):
        shortcut = self.root / name
        shortcut.write_bytes(contents)
        self._shortcut(ACCOUNT_A, shortcut)
        result = self._read()
        self.assertEqual((result["status"], result["titleId"]), ("ready", TITLE_A))
        self.assertTrue(result["achievements"][0]["unlocked"])
        self.assertEqual(result["achievements"][0]["iconUrl"], "data:image/png;base64," + base64.b64encode(icon).decode())
        self.assertNotIn("iconUrl", result["achievements"][1])
    self.assertEqual(profile.read_bytes(), before)

  def test_same_app_id_across_steam_accounts_uses_the_requested_shortcut(self) -> None:
    self._shortcut(ACCOUNT_B, self.game_b)
    self._progress(PROFILE_A, TITLE_A, earned=1)
    self._progress(PROFILE_A, TITLE_B, earned=2)

    first = self._read(ACCOUNT_A)
    second = self._read(ACCOUNT_B)
    self.assertEqual(first["titleId"], TITLE_A)
    self.assertTrue(first["achievements"][0]["unlocked"])
    self.assertEqual(second["titleId"], TITLE_B)
    self.assertFalse(second["achievements"][0]["unlocked"])
    self.assertEqual(self._read(789), {"status": "unmatched"})

  def test_no_fallback_to_another_profile_or_title(self) -> None:
    self._progress(PROFILE_B, TITLE_A, earned=2)
    self._progress(PROFILE_A, TITLE_B, earned=1)
    self.assertEqual(self._read(), {"status": "unavailable", "reason": "needs-initialization"})

    self._select_profile("0000000000000000")
    self.assertEqual(self._read(), {"status": "unavailable", "reason": "needs-profile"})

  def test_rejects_unrelated_launcher_and_ambiguous_launch_options(self) -> None:
    self._progress(PROFILE_A, TITLE_A, earned=1)
    unrelated = self.launcher.with_name("retroarch.sh")
    unrelated.touch()
    self._shortcut(ACCOUNT_A, self.game_a, launcher=unrelated)
    self.assertEqual(self._read(), {"status": "unmatched"})

    self._shortcut(ACCOUNT_A, self.game_a, extra_options=' --launch_module="other.xex"')
    self.assertEqual(self._read(), {"status": "unmatched"})
    self.assertEqual(self._read(app_id=1245620), {"status": "unmatched"})


if __name__ == "__main__":
  unittest.main()
