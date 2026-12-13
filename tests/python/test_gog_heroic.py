from __future__ import annotations

import asyncio
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
from backend.gog_heroic import load_gog_library, load_gog_shortcut_achievements
from test_backend_runtime import load_main_module
from test_backend_steam_shortcuts import _build_shortcuts_vdf_with_command_fields


_APP = 2850000701
_PRODUCT = "1506577399"
_VIEWER = "76561197960265769"
_IMAGE = "https://images.gog.com/achievement.png"


class GogHeroicTests(unittest.TestCase):
  def setUp(self) -> None:
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.home = Path(directory.name).resolve()
    self.shortcuts = self.home / ".local/share/Steam/userdata/41/config/shortcuts.vdf"
    self.shortcuts.parent.mkdir(parents=True)
    self.root = self.home / ".var/app/com.heroicgameslauncher.hgl/config/heroic"
    self.profile = {"isLoggedIn": True, "userData": {"galaxyUserId": "123456789", "username": "A player"}}
    self.rows = [
      {"achievement_id": "125783268952609054", "visible": True, "name": "First unlock", "description": "First",
       "image_url_unlocked": _IMAGE, "image_url_locked": "", "date_unlocked": "2026-12-12T10:00:00+0000"},
      {"achievement_id": "125783268952609057", "visible": False, "name": "Spoiler", "description": "Secret",
       "image_url_unlocked": _IMAGE, "date_unlocked": None, "image_url_locked": "https://example.com/image.png"},
    ]
    self.write_shortcut()
    self.write_store("gog_store/config.json", self.profile)

  def write_shortcut(self, uri: str = f"heroic://launch?appName={_PRODUCT}&runner=gog", *, direct: bool = False) -> None:
    target = '"/home/deck/Applications/Heroic-2.21.0.AppImage"' if direct else '"flatpak"'
    prefix = "" if direct else "run com.heroicgameslauncher.hgl "
    self.shortcuts.write_bytes(_build_shortcuts_vdf_with_command_fields(
      app_id=_APP, app_name="Test GOG game", exe=target, launch_options=f'{prefix}--no-gui "{uri}"', tag="GOG",
    ))

  def write_store(self, name: str, data: object) -> None:
    path = self.root / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data), encoding="utf-8")

  def load_title(self, viewer: str = _VIEWER, **options: str) -> dict:
    return load_gog_shortcut_achievements(str(_APP), viewer, home=self.home, **options)

  def test_reads_both_cache_formats_and_never_uses_another_store_or_steam_account(self) -> None:
    self.assertEqual(self.load_title(), {"status": "unavailable"})
    self.assertEqual(load_gog_library(_VIEWER, home=self.home)["games"], [
      {"appId": _APP, "titleId": _PRODUCT, "title": "Test GOG game"},
    ])
    for data in (self.rows, {"locale": "en-US", "achievements": self.rows}):
      self.write_store("store_cache/gog_achievements.json", {_PRODUCT: data})
      result = self.load_title()
      self.assertEqual(result["status"], "ok")
      self.assertEqual(result["accountId"], "123456789")
      self.assertGreater(result["achievements"][0]["unlockedAt"], 0)
      self.assertEqual(result["achievements"][0]["image"], _IMAGE)
      self.assertEqual(result["achievements"][1]["image"], "")
      self.assertEqual(load_gog_library(_VIEWER, home=self.home)["games"][0]["earned"], 1)
    self.write_store("store_cache/gog_library.json", {"games": [
      {"runner": "gog", "app_name": _PRODUCT, "art_square": _IMAGE},
    ]})
    self.assertEqual(load_gog_library(_VIEWER, home=self.home)["games"][0]["artworkUrl"], _IMAGE)
    self.assertEqual(self.load_title(expected_title_id="1999333"), {"status": "unmatched"})
    self.assertEqual(self.load_title("76561197960265770"), {"status": "unmatched"})
    self.write_shortcut(f"heroic://launch?appName={_PRODUCT}&runner=legendary")
    self.assertEqual(self.load_title(), {"status": "unmatched"})
    self.assertEqual(load_gog_library(_VIEWER, home=self.home), {"status": "unmatched"})

  def test_profile_uses_only_public_heroic_fields_and_drops_them_on_sign_out(self) -> None:
    self.profile["userData"].update({"avatar": {"small": _IMAGE, "medium": "https://example.com/avatar.png"},
                                     "email": "private@example.com", "access_token": "private"})
    self.write_store("gog_store/config.json", self.profile)
    result = load_gog_library(_VIEWER, home=self.home)
    self.assertEqual(result["profile"], {"name": "A player", "avatarUrl": _IMAGE})
    self.profile["isLoggedIn"] = False
    self.write_store("gog_store/config.json", self.profile)
    result = load_gog_library(_VIEWER, home=self.home)
    self.assertEqual(len(result["games"]), 1)
    self.assertNotIn("profile", result)

  def test_profile_is_omitted_when_two_heroic_installations_use_different_accounts(self) -> None:
    self.root = self.home / ".config/heroic"
    self.write_store("gog_store/config.json", {"isLoggedIn": True, "userData": {"id": "987654321", "username": "Other player"}})
    launch = f'--no-gui "heroic://launch?appName={_PRODUCT}&runner=gog"'
    shortcuts = [
      {"appid": _APP, "appname": "Flatpak game", "exe": '"flatpak"',
       "LaunchOptions": f"run com.heroicgameslauncher.hgl {launch}"},
      {"appid": _APP + 1, "appname": "AppImage game", "exe": '"/home/deck/Heroic-2.22.4.AppImage"',
       "LaunchOptions": launch},
    ]
    with patch("backend.gog_heroic.iter_steam_account_shortcut_rows", return_value=shortcuts):
      result = load_gog_library(_VIEWER, home=self.home)
    self.assertEqual(len(result["games"]), 2)
    self.assertNotIn("profile", result)

  def test_older_appimage_shortcuts_use_their_own_cache_and_respect_sign_out(self) -> None:
    self.write_shortcut(f"heroic://launch/gog/{_PRODUCT}", direct=True)
    self.write_store("store_cache/gog_achievements.json", {_PRODUCT: self.rows})
    self.assertEqual(self.load_title(), {"status": "unavailable"})
    self.root = self.home / ".config/heroic"
    self.write_store("gog_store/config.json", {"isLoggedIn": True, "userData": {"id": "12345678901234567"}})
    self.write_store("store_cache/gog_achievements.json", {_PRODUCT: self.rows})
    self.assertEqual(self.load_title()["accountId"], "12345678901234567")
    self.assertEqual(load_gog_library(_VIEWER, home=self.home)["games"][0]["earned"], 1)
    self.write_store("gog_store/config.json", {"isLoggedIn": False})
    self.assertEqual(self.load_title(), {"status": "unavailable"})
    self.assertNotIn("earned", load_gog_library(_VIEWER, home=self.home)["games"][0])

  def test_decky_routes_use_the_current_viewers_shortcut_and_reread_cache(self) -> None:
    self.write_store("store_cache/gog_achievements.json", {_PRODUCT: self.rows})
    main = load_main_module(self.home / "settings", self.home / "logs")
    plugin = main.Plugin()
    request = {"appid": str(_APP), "steamId64": _VIEWER}
    with patch.object(main.decky, "DECKY_USER_HOME", str(self.home), create=True):
      first = asyncio.run(plugin.get_gog_shortcut_achievements(request))
      self.assertEqual(first["achievements"][1]["unlockedAt"], 0)
      self.rows[1]["date_unlocked"] = self.rows[0]["date_unlocked"]
      self.write_store("store_cache/gog_achievements.json", {_PRODUCT: self.rows})
      second = asyncio.run(plugin.get_gog_shortcut_achievements(request))
      self.assertGreater(second["achievements"][1]["unlockedAt"], 0)
      self.assertEqual(asyncio.run(plugin.get_gog_library(request))["games"][0]["earned"], 2)
