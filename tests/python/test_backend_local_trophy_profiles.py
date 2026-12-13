from __future__ import annotations

import asyncio
import base64
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
import test_backend_rpcs3_trophies as rpc
import test_backend_shadps4_trophies as shad
from backend import local_trophy_profiles
from backend.disc_matches import get_disc_shortcut
from backend.local_trophy_profiles import load_local_trophy_profile_summary
from test_backend_runtime import load_main_module
from test_backend_steam_shortcuts import _build_shortcuts_vdf_with_command_fields


_VDF_ROOT = b"\x00shortcuts\x00"


def _write_shortcuts(home: Path, account: int, shortcuts: list[tuple[int, Path, str]]) -> None:
  parts = [_VDF_ROOT]
  for index, (app_id, executable, arguments) in enumerate(shortcuts):
    source = _build_shortcuts_vdf_with_command_fields(
      app_id=app_id, app_name="Unverified shortcut title", exe=f'"{executable.as_posix()}"',
      launch_options=arguments, start_dir="",
    )
    prefix_size = len(_VDF_ROOT) + len(b"\x000\x00")
    parts.append(f"\x00{index}\x00".encode() + source[prefix_size:-1])
  path = home / ".local/share/Steam/userdata" / str(account) / "config/shortcuts.vdf"
  path.parent.mkdir(parents=True, exist_ok=True)
  path.write_bytes(b"".join(parts) + b"\x08")


def _png_url(data: bytes) -> str:
  return "data:image/png;base64," + base64.b64encode(data).decode("ascii")


class LocalTrophyProfilesTests(unittest.TestCase):
  def test_saved_ps3_disc_is_listed_and_opens_local_trophies_without_access_to_drive(self) -> None:
    fixture = rpc.Rpcs3TrophyTests()
    fixture.setUp()
    self.addCleanup(fixture.doCleanups)
    fixture.create_trophies("00000001", set_id=rpc._OTHER_SET, states=(False, True, False))
    _write_shortcuts(fixture.home, 41, [(rpc._APP_ID, fixture.app, "--fullscreen /dev/sr0")])
    module = load_main_module(fixture.home / "settings", fixture.home / "logs")
    plugin = module.Plugin()
    shortcut = get_disc_shortcut(str(rpc._APP_ID), rpc._STEAM_USER, home=fixture.home)
    self.assertIsNotNone(shortcut)
    options = {"steamId64": rpc._STEAM_USER, "provider": "rpcs3"}
    identity = {"serial": rpc._SERIAL, "title": "Verified physical disc", "setIds": sorted([rpc._SET, rpc._OTHER_SET])}

    with (patch.object(module.decky, "DECKY_USER_HOME", str(fixture.home), create=True),
          patch.object(module, "probe_disc", side_effect=AssertionError("Saved disc should never be probed")),
          patch.object(rpc.rpcs3_trophies, "open_optical_device", side_effect=AssertionError("No disc inserted"))):
      self.assertEqual(asyncio.run(plugin.get_local_trophy_profile_summary(options))["games"], [])
      self.assertTrue(module._disc_matches.save(shortcut, module._disc_matches.offer(shortcut, identity)))
      games = asyncio.run(plugin.get_local_trophy_profile_summary(options))["games"]
      self.assertEqual(games, [{
        "titleId": rpc._SERIAL, "title": "Verified physical disc", "shortcutAppId": str(rpc._APP_ID),
        "unlocked": 3, "totalAchievements": 6,
        "trophyCounts": {"platinum": 1, "gold": 1, "silver": 1, "bronze": 0},
      }])
      launch = {"appid": str(rpc._APP_ID), "steamId64": rpc._STEAM_USER, "expectedTitleId": rpc._SERIAL}
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(launch))["status"], "ready")
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies({**launch, "expectedTitleId": rpc._OTHER_SERIAL}))["status"], "unmatched")

      _write_shortcuts(fixture.home, 41, [(rpc._APP_ID, fixture.app, "/dev/sr1")])
      self.assertEqual(asyncio.run(plugin.get_local_trophy_profile_summary(options))["games"], [])
      _write_shortcuts(fixture.home, 41, [(rpc._APP_ID, fixture.app, "--fullscreen /dev/sr0")])
      module._disc_matches.clear(shortcut)
      self.assertEqual(asyncio.run(plugin.get_local_trophy_profile_summary(options))["games"], [])

  def test_rpcs3_reads_one_verified_game_across_duplicate_shortcuts_and_trophy_sets(self) -> None:
    fixture = rpc.Rpcs3TrophyTests()
    fixture.setUp()
    self.addCleanup(fixture.doCleanups)
    fixture.create_game(fixture.game, set_id=rpc._OTHER_SET)
    (fixture.game / "PARAM.SFO").write_bytes(rpc._sfo(rpc._SERIAL, TITLE="Verified PS3 title"))
    icon = rpc._trophy_png(side=2)
    (fixture.game / "ICON0.PNG").write_bytes(icon)
    fixture.create_trophies("00000001", set_id=rpc._OTHER_SET, states=(False, True, False))
    for set_id in (rpc._SET, rpc._OTHER_SET):
      fixture.create_trophies("00000002", set_id=set_id, states=(False, False, False))
    for user, name in (("00000001", "PS3 active"), ("00000002", "PS3 secondary")):
      (fixture.hdd / "home" / user / "localusername").write_text(name, encoding="utf-8")
    shared_set = fixture.home / "Alias game/PS3_GAME"
    fixture.create_game(shared_set, serial=rpc._OTHER_SERIAL)
    _write_shortcuts(fixture.home, 41, [
      (rpc._APP_ID, fixture.app, f'"{fixture.game.as_posix()}"'),
      (rpc._APP_ID + 1, fixture.app, f'--fullscreen "{fixture.game.as_posix()}"'),
      (rpc._APP_ID + 2, fixture.app, f'"{shared_set.as_posix()}"'),
    ])

    def summary(profile_id: str | None = None) -> dict:
      return load_local_trophy_profile_summary("rpcs3", rpc._STEAM_USER, profile_id, home=fixture.home)

    active = summary()
    self.assertEqual(active["status"], "ready")
    primary, secondary = active["profiles"]
    self.assertEqual((primary["name"], secondary["name"]), ("PS3 active", "PS3 secondary"))
    self.assertEqual(active["profileId"], primary["id"])
    self.assertEqual(active["games"], [{
      "titleId": rpc._SERIAL, "title": "Verified PS3 title", "unlocked": 3, "totalAchievements": 6,
      "trophyCounts": {"platinum": 1, "gold": 1, "silver": 1, "bronze": 0}, "iconUrl": _png_url(icon),
      "shortcutAppId": str(rpc._APP_ID),
    }])
    game_info = local_trophy_profiles.load_rpcs3_shortcut_game_info

    def mismatched_media(app_id, steam_id, **kwargs):
      media = game_info(app_id, steam_id, **kwargs)
      return {**media, "titleId": rpc._OTHER_SERIAL} if app_id == str(rpc._APP_ID) else media

    with patch.object(local_trophy_profiles, "load_rpcs3_shortcut_game_info", side_effect=mismatched_media):
      games = summary()["games"]
      self.assertEqual(len(games), 1)
      self.assertEqual(games[0]["shortcutAppId"], str(rpc._APP_ID + 1))
      self.assertEqual(games[0]["totalAchievements"], 6)
    explicitly_selected = summary(secondary["id"])
    self.assertEqual(explicitly_selected["profileId"], secondary["id"])
    self.assertEqual(explicitly_selected["games"][0]["unlocked"], 0)
    fixture.gui_settings.unlink()
    self.assertEqual(summary()["status"], "choose-profile")
    self.assertEqual(summary(primary["id"])["games"], active["games"])
    self.assertEqual(load_local_trophy_profile_summary("rpcs3", rpc._OTHER_USER, home=fixture.home),
                     {"status": "no-shortcuts"})

  def test_shadps4_counts_real_local_progress_and_leaves_uninitialized_sets_out(self) -> None:
    fixture = shad.ShadPs4ShortcutTests()
    fixture.setUp()
    self.addCleanup(fixture.doCleanups)
    collection = fixture.make_game("CUSA00999", "PS4 collection", shad._FIRST_SET, shad._SECOND_SET)
    fixture.install_trophy_set(shad._SECOND_SET)
    icon = shad._png()
    (collection.parent / "sce_sys/icon0.png").write_bytes(icon)
    empty = fixture.make_game("CUSA08000", "Uninitialized game", "NPWR99999_00")
    uninitialized = "NPWR99999_00"
    fixture.install_trophy_set(uninitialized)
    for user in ("1000", "1001"):
      (fixture.root / "home" / user / "trophy" / (uninitialized + ".xml")).unlink()
    _write_shortcuts(fixture.home, 1234, [
      (shad._APP_ID, fixture.launcher, f'-g "{collection.as_posix()}"'),
      (shad._APP_ID + 1, fixture.launcher, f'-g "{fixture.game.as_posix()}"'),
      (shad._APP_ID + 2, fixture.launcher, f'-g "{empty.as_posix()}"'),
    ])
    steam_id64 = str(shad._STEAM_BASE + 1234)

    def summary(profile_id: str | None = None) -> dict:
      return load_local_trophy_profile_summary("shadps4", steam_id64, profile_id, home=fixture.home)

    active = summary()
    self.assertEqual(active["status"], "ready")
    primary, secondary = active["profiles"]
    self.assertEqual((primary["name"], secondary["name"]), ("Player 1000", "Player 1001"))
    self.assertEqual(active["profileId"], primary["id"])
    self.assertEqual(active["games"], [{
      "titleId": "CUSA00999", "title": "PS4 collection", "unlocked": 2, "totalAchievements": 4,
      "trophyCounts": {"platinum": 0, "gold": 0, "silver": 0, "bronze": 2}, "iconUrl": _png_url(icon),
      "shortcutAppId": str(shad._APP_ID),
    }])
    fixture.configure_users(1000, both_primary=True)
    self.assertEqual(summary()["status"], "choose-profile")
    selected = summary(secondary["id"])
    self.assertEqual(selected["profileId"], secondary["id"])
    self.assertEqual(selected["games"][0]["unlocked"], 0)
    self.assertEqual(selected["games"][0]["totalAchievements"], 4)
    game_info = local_trophy_profiles.load_shadps4_shortcut_game_info

    def removed_after_verification(app_id, steam_id, **kwargs):
      media = game_info(app_id, steam_id, **kwargs)
      if app_id == str(shad._APP_ID):
        _write_shortcuts(fixture.home, 1234, [
          (shad._APP_ID + 2, fixture.launcher, f'-g "{empty.as_posix()}"'),
        ])
      return media

    with patch.object(local_trophy_profiles, "load_shadps4_shortcut_game_info", side_effect=removed_after_verification):
      games = summary(secondary["id"])["games"]
      self.assertEqual(len(games), 1)
      self.assertNotIn("shortcutAppId", games[0])
