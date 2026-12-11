from __future__ import annotations

import asyncio
import base64
import json
import os
import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
import backend.shadps4_trophies as shadps4
from test_backend_steam_shortcuts import _build_shortcuts_vdf_with_command_fields
from test_shadps4_trophy_data import _png


_APP_ID = 2493414760
_STEAM_BASE = 76561197960265728
_FIRST_SET = "NPWR00123_00"
_SECOND_SET = "NPWR00124_00"


def _sfo(title_id: str, title: str, version: str | None = None) -> bytes:
  keys = b""
  values = b""
  entries = []
  fields = {"TITLE_ID": title_id, "TITLE": title}
  if version is not None:
    fields["APP_VER"] = version
  for key, value in fields.items():
    encoded = value.encode() + b"\0"
    entries.append(struct.pack("<HHIII", len(keys), 0x0204, len(encoded), len(encoded), len(values)))
    keys += key.encode() + b"\0"
    values += encoded
  key_offset = 20 + 16 * len(entries)
  return b"\0PSF" + struct.pack("<4I", 0x101, key_offset, key_offset + len(keys), len(entries)) + b"".join(entries) + keys + values


def _npbind(*set_ids: str) -> bytes:
  bodies = bytearray()
  for set_id in set_ids:
    for key, entry in ((0x10, set_id.encode()), (0x11, b"\0" * 12), (0x12, b"\0" * 176), (0x13, b"\0" * 16)):
      bodies.extend(struct.pack(">HH", key, len(entry)))
      bodies.extend(entry)
    bodies.extend(b"\0" * 0x98)
  return struct.pack(">IIQQQ", 0xD294A018, 1, 128 + len(bodies) + 20, 0x180, len(set_ids)) + b"\0" * 96 + bodies + b"\0" * 20


class ShadPs4ShortcutTests(unittest.TestCase):
  def setUp(self) -> None:
    work = tempfile.TemporaryDirectory()
    self.addCleanup(work.cleanup)
    self.home = Path(work.name).resolve()
    self.emudeck = self.home / "Emulation"
    self.launcher = self.emudeck / "tools/launchers/shadps4.sh"
    self.launcher.parent.mkdir(parents=True)
    self.launcher.write_bytes(b"# fixture\n")
    self.appimage = self.home / "Applications/Shadps4-qt.AppImage"
    self.appimage.parent.mkdir()
    self.appimage.write_bytes(b"EmuDeck AppImage fixture")
    self.root = self.home / ".local/share/shadPS4"
    self.root.mkdir(parents=True)
    self.configure_users(1000)
    self.configure_home()
    self.game = self.make_game("CUSA00123", "Verified game", _FIRST_SET)
    self.install_trophy_set(_FIRST_SET)

  def configure_users(self, primary: int, *, both_primary: bool = False) -> None:
    users = [{"user_id": user_id, "user_name": f"Player {user_id}", "player_index": 1 if user_id == primary or both_primary else 2}
             for user_id in (1000, 1001)]
    (self.root / "users.json").write_text(json.dumps({"Users": {"user": users}}), encoding="utf-8")

  def configure_home(self, home: Path | None = None) -> None:
    (self.root / "config.json").write_text(
      json.dumps({"General": {"home_dir": str(home) if home else "", "console_language": 1}}), encoding="utf-8",
    )

  def make_game(self, title_id: str, title: str, *set_ids: str) -> Path:
    folder = self.emudeck / "storage/shadps4/games" / f"{title_id} game"
    trophy = folder / "sce_sys/trophy"
    trophy.mkdir(parents=True)
    (folder / "eboot.bin").write_bytes(b"\x7fELF")
    (folder / "sce_sys/param.sfo").write_bytes(_sfo(title_id, title))
    (folder / "sce_sys/npbind.dat").write_bytes(_npbind(*set_ids))
    for index in range(len(set_ids)):
      (trophy / f"TROPHY{index:02d}.TRP").write_bytes(b"trophy pack fixture")
    return folder / "eboot.bin"

  def install_trophy_set(self, set_id: str, *, home: Path | None = None) -> None:
    schema_folder = self.root / "trophy" / set_id / "Xml"
    schema_folder.mkdir(parents=True)
    header = f"<trophyconf><npcommid>{set_id}</npcommid><title-name>Set {set_id}</title-name>"
    rows = (
      '<group id="000"><name>Main</name></group>'
      '<trophy id="000" gid="000" hidden="no" ttype="B"><name>First</name><detail>Earn this</detail></trophy>'
      '<trophy id="001" gid="000" hidden="yes" ttype="G"><name>Secret</name><detail>Hidden task</detail></trophy>'
    )
    schema = header + rows + "</trophyconf>"
    (schema_folder / "TROP.XML").write_text(schema, encoding="utf-8")
    for user in ("1000", "1001"):
      progress_path = (home or self.root / "home") / user / "trophy" / (set_id + ".xml")
      progress_path.parent.mkdir(parents=True, exist_ok=True)
      progress = schema
      if user == "1000":
        progress = progress.replace('ttype="B"', 'ttype="B" unlockstate="true" timestamp="1730000000"')
      progress_path.write_text(progress, encoding="utf-8")

  def shortcut(
    self, account_id: int = 1234, *, exe: str | None = None, options: str | None = None, cwd: str = "",
  ) -> None:
    account_path = self.home / ".local/share/Steam/userdata" / str(account_id) / "config"
    account_path.mkdir(parents=True, exist_ok=True)
    (account_path / "shortcuts.vdf").write_bytes(_build_shortcuts_vdf_with_command_fields(
      app_id=_APP_ID, app_name="Not the actual game name", exe=exe or f'"{self.launcher.as_posix()}"',
      launch_options=options or f'-g "{self.game.as_posix()}"', start_dir=cwd,
    ))

  def load(self, account_id: int = 1234) -> dict:
    return shadps4.load_shadps4_shortcut_trophies(str(_APP_ID), str(_STEAM_BASE + account_id), home=self.home)

  def test_native_rpc_can_verify_title_and_load_rows_before_artwork(self) -> None:
    from test_backend_runtime import load_main_module

    self.shortcut()
    icons = self.root / "trophy" / _FIRST_SET / "Icons"
    icons.mkdir()
    (icons / "TROP000.PNG").write_bytes(_png())
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()

    def read(**options):
      return asyncio.run(plugin.get_shadps4_shortcut_trophies({
        "appid": str(_APP_ID), "steamId64": str(_STEAM_BASE + 1234), **options,
      }))

    with patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True):
      full = read(expectedTitleId="CUSA00123")
      self.assertEqual(full["status"], "matched")
      self.assertIn("iconUrl", full["trophies"][0])
      self.assertEqual(read(includeArtwork=False), full)
      quick = read(expectedTitleId="CUSA00123", includeArtwork=False)
      self.assertEqual(quick, {**full, "trophies": [
        {key: value for key, value in row.items() if key != "iconUrl"} for row in full["trophies"]
      ]})
      with patch.object(shadps4, "read_shadps4_trophy_sets", side_effect=AssertionError("Unexpected wrong-game read")):
        self.assertEqual(read(expectedTitleId="CUSA00124"), {"status": "unmatched"})
        self.assertEqual(read(expectedTitleId="cusa00123"), {"status": "unavailable"})
        self.assertEqual(read(expectedTitleId=None), {"status": "unavailable"})

  def test_provider_can_select_another_local_profile_without_changing_the_native_reader(self) -> None:
    self.shortcut()
    viewer = str(_STEAM_BASE + 1234)
    shortcut = shadps4._find_shortcut(self.home, 1234, _APP_ID)
    primary, secondary = shadps4.discover_shadps4_provider_profiles(shortcut, self.home)
    self.assertEqual(primary[1:], ("Player 1000", True))
    self.assertEqual(secondary[1:], ("Player 1001", False))
    self.assertRegex(primary[0], r"^[0-9a-f]{64}$")
    self.assertRegex(secondary[0], r"^[0-9a-f]{64}$")
    self.assertNotEqual(primary[0], secondary[0])

    def selected(profile_id):
      return shadps4.load_shadps4_shortcut_trophies(
        str(_APP_ID), viewer, home=self.home, provider_profile_id=profile_id, include_artwork=False,
      )

    self.assertEqual(1, self.load()["unlocked"])
    self.assertEqual(0, selected(secondary[0])["unlocked"])
    self.assertEqual("unavailable", selected("invalid profile selection")["status"])
    self.configure_users(1000, both_primary=True)
    self.assertEqual([False, False], [row[2] for row in shadps4.discover_shadps4_provider_profiles(shortcut, self.home)])
    self.assertEqual("unavailable", self.load()["status"])
    self.assertEqual(0, selected(secondary[0])["unlocked"])

  def test_provider_recognizes_uninitialized_profiles_and_scopes_tokens_to_the_install(self) -> None:
    self.shortcut()
    shortcut = shadps4._find_shortcut(self.home, 1234, _APP_ID)
    [primary, _] = shadps4.discover_shadps4_provider_profiles(shortcut, self.home)
    (self.root / "home/1000/trophy" / (_FIRST_SET + ".xml")).unlink()
    (self.root / "home/1000/trophy").rmdir()
    self.assertIn(primary, shadps4.discover_shadps4_provider_profiles(shortcut, self.home))
    result = shadps4.load_shadps4_shortcut_trophies(
      str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home, provider_profile_id=primary[0], include_artwork=False,
    )
    self.assertEqual({"status": "unavailable", "reason": "needs-initialization"}, result)

    portable = self.home / "portable"
    portable_root = portable / "user"
    portable_root.mkdir(parents=True)
    for settings in ("users.json", "config.json"):
      (portable_root / settings).write_bytes((self.root / settings).read_bytes())
    profiles = shadps4.discover_shadps4_provider_profiles({**shortcut, "StartDir": str(portable)}, self.home)
    self.assertTrue(profiles)
    self.assertNotIn(primary[0], [profile[0] for profile in profiles])
    (portable_root / "users.json").unlink()
    self.assertEqual([], shadps4.discover_shadps4_provider_profiles({**shortcut, "StartDir": str(portable)}, self.home))
    self.assertIsNone(shadps4.discover_shadps4_provider_profiles({}, self.home))

  def test_toasts_check_popup_settings_then_read_only_new_progress(self) -> None:
    self.shortcut()
    def toast(revision=""):
      return shadps4.load_shadps4_shortcut_trophies(
        str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home, toast_revision=revision,
      )

    self.assertEqual(toast(), {"status": "disabled"})
    config = self.root / "config.json"
    config.write_text(json.dumps({"General": {"trophy_popup_disabled": True}}), encoding="utf-8")
    first = toast()
    self.assertEqual(first["status"], "ready")
    self.assertEqual(len(first["achievements"]), 2)
    self.assertEqual(first["achievements"][1]["title"], "Hidden Trophy")
    with patch.object(shadps4, "read_shadps4_trophy_sets", side_effect=AssertionError("unchanged progress was reread")):
      self.assertEqual(toast(first["revision"]), {"status": "unchanged"})
    progress = self.root / "home/1000/trophy" / f"{_FIRST_SET}.xml"
    progress.write_text(progress.read_text(encoding="utf-8").replace(
      'ttype="G"', 'ttype="G" unlockstate="true" timestamp="1730000001"',
    ), encoding="utf-8")
    updated = toast(first["revision"])
    self.assertEqual(updated["status"], "ready")
    self.assertEqual(updated["source"], first["source"])
    self.assertNotEqual(updated["revision"], first["revision"])
    self.assertEqual(updated["achievements"][1]["title"], "Secret")
    self.assertEqual(updated["achievements"][1]["unlockedAt"], 1730000001)

  def test_toast_gate_respects_per_game_and_core_launch_overrides(self) -> None:
    core = self.home / "shadps4"
    core.write_bytes(b"fixture")
    config = self.root / "config.json"
    config.write_text(json.dumps({"General": {"trophy_popup_disabled": True}}), encoding="utf-8")
    custom = self.root / "custom_configs/CUSA00123.json"
    custom.parent.mkdir()
    custom.write_text(json.dumps({"General": {"trophy_popup_disabled": False}}), encoding="utf-8")

    def read(flags):
      self.shortcut(exe=f'"{core}"', options=f'{flags} -g "{self.game}"')
      return shadps4.load_shadps4_shortcut_trophies(
        str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home, toast_revision="",
      )["status"]

    self.assertEqual(read(""), "disabled")
    self.assertEqual(read("--config-global"), "ready")
    self.assertEqual(read("--config-clean --config-global"), "ready")
    self.assertEqual(read("--config-clean"), "disabled")
    config.write_text("{}", encoding="utf-8")
    custom.write_text(json.dumps({"General": {"trophy_popup_disabled": True}}), encoding="utf-8")
    self.assertEqual(read(""), "ready")
    self.assertEqual(read("--config-global"), "disabled")

  def test_toast_gate_uses_current_notification_setting_and_ignores_stale_trophy_keys(self) -> None:
    self.shortcut()
    config = self.root / "config.json"
    custom = self.root / "custom_configs/CUSA00123.json"
    custom.parent.mkdir()

    def write(path, **general):
      path.write_text(json.dumps({"General": general}), encoding="utf-8")

    def toast():
      return shadps4.load_shadps4_shortcut_trophies(
        str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home, toast_revision="",
      )["status"]

    write(config, notification_popup_disabled=False, trophy_popup_disabled=True)
    write(custom, trophy_popup_disabled=True)
    self.assertEqual(toast(), "disabled")
    write(custom, notification_popup_disabled=True)
    self.assertEqual(toast(), "ready")
    write(config, notification_popup_disabled=True)
    write(custom, notification_popup_disabled=False)
    self.assertEqual(toast(), "disabled")
    write(config, notification_side="right", trophy_popup_disabled=True)
    write(custom)
    self.assertEqual(toast(), "disabled")

  def test_toast_setup_identifies_the_shared_switch_before_editing(self) -> None:
    self.shortcut()
    config = self.root / "config.json"
    config.write_text(json.dumps({"General": {"notification_popup_disabled": False}}), encoding="utf-8")
    edits = []
    result = shadps4.load_shadps4_shortcut_trophies(
      str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home,
      configure_popup=lambda path, kind: edits.append((path, kind)) or "consent-required",
    )
    self.assertEqual(result, {"status": "consent-required"})
    self.assertEqual(edits, [(config, "shadps4-notifications")])

  def test_toast_setup_mutes_a_nightly_using_legacy_per_game_settings(self) -> None:
    from test_backend_runtime import load_main_module

    self.shortcut()
    custom = self.root / "custom_configs/CUSA00123.json"
    custom.parent.mkdir()
    # A previous emulator/AC has already muted the trophy-only switch.
    before = {"General": {"trophy_popup_disabled": True, "console_language": 1}}
    custom.write_text(json.dumps(before), encoding="utf-8")
    module = load_main_module(self.home / "decky-test-settings")
    payload = {"appid": str(_APP_ID), "steamId64": str(_STEAM_BASE + 1234), "provider": "shadps4"}
    with patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True):
      plugin = module.Plugin()
      self.assertEqual(asyncio.run(plugin.prepare_emulator_toast_config(payload)), {"status": "ready"})
      self.assertEqual(json.loads(custom.read_text(encoding="utf-8")), before)
      payload["allowShadPs4Notifications"] = True
      self.assertEqual(asyncio.run(plugin.prepare_emulator_toast_config(payload)), {"status": "ready"})
      self.assertEqual(json.loads(custom.read_text(encoding="utf-8")), {
        "General": {**before["General"], "notification_popup_disabled": True},
      })
      self.assertTrue(asyncio.run(plugin.restore_emulator_toast_config()))
      self.assertEqual(json.loads(custom.read_text(encoding="utf-8")), before)

  def test_uses_the_steam_rom_manager_desktop_target_and_current_trophy_profile(self) -> None:
    desktop = self.emudeck / "roms/ps4/shortcuts/category/An arbitrary Steam label.desktop"
    desktop.parent.mkdir(parents=True)
    desktop.write_text(f'[Desktop Entry]\nType=Application\nExec=/tmp/.mount_Shaddy/usr/bin/shadps4 "{self.game.as_posix()}"\n', encoding="utf-8")
    self.shortcut(options=f'"{desktop.as_posix()}"')
    result = self.load()
    self.assertEqual(("matched", _APP_ID, "CUSA00123", "Verified game"), (result["status"], result["appId"], result["titleId"], result["title"]))
    self.assertEqual((2, 1), (result["total"], result["unlocked"]))
    first, secret = result["trophies"]
    self.assertEqual((f"{_FIRST_SET}:0", "bronze", "Main", 1730000000), (first["id"], first["grade"], first["groupTitle"], first["unlockedAt"]))
    self.assertEqual(("Hidden Trophy", False, ""), (secret["title"], secret["unlocked"], secret["description"]))
    self.configure_users(1001)
    self.assertEqual(0, self.load()["unlocked"])

  def test_decky_uses_live_steam_viewer_with_ambiguous_login_history(self) -> None:
    from test_backend_runtime import load_main_module

    self.shortcut()
    module = load_main_module(self.home / "decky-test-settings")
    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(module, "_get_current_steam_id64", return_value=None)):
      plugin = module.Plugin()

      def load(account):
        return asyncio.run(plugin.get_shadps4_shortcut_trophies({
          "appid": str(_APP_ID), "steamId64": str(_STEAM_BASE + account),
        }))

      self.assertEqual("matched", load(1234)["status"])
      self.assertEqual({"status": "unavailable"}, load(9876))

  def test_direct_qt_shortcut_matches_explicit_version_and_portable_user(self) -> None:
    launcher = self.appimage
    version = self.home / "Applications/shadps4"
    version.write_bytes(b"version test")
    self.root = launcher.parent / "user"
    self.root.mkdir()
    self.configure_users(1001)
    self.configure_home()
    self.install_trophy_set(_FIRST_SET)
    self.shortcut(exe=f'"{launcher.as_posix()}"', options=f'-e "{version.as_posix()}" -g "{self.game.as_posix()}"',
                  cwd=launcher.parent.as_posix())
    self.assertEqual(0, self.load()["unlocked"])
    self.shortcut(exe=f'"{launcher.as_posix()}"', options=f'-d -g "{self.game.as_posix()}"',
                  cwd=launcher.parent.as_posix())
    self.assertEqual("matched", self.load()["status"])

  def test_configured_profile_home_supplies_progress(self) -> None:
    relocated = self.home / "emulator data"
    self.configure_home(relocated)
    self.configure_users(1001)
    (relocated / "1001/trophy").mkdir(parents=True)
    self.assertEqual({"status": "unavailable", "reason": "needs-initialization"}, self.load_after_shortcut())
    (relocated / "1001/trophy" / f"{_FIRST_SET}.xml").write_bytes(
      (self.root / "home/1000/trophy" / f"{_FIRST_SET}.xml").read_bytes(),
    )
    self.assertEqual(1, self.load()["unlocked"])

  def configure_install_dirs(self, *directories: tuple[Path, bool]) -> None:
    config = self.root / "config.json"
    value = json.loads(config.read_text(encoding="utf-8"))
    value["General"]["install_dirs"] = [
      {"path": str(directory), "enabled": enabled} for directory, enabled in directories
    ]
    config.write_text(json.dumps(value), encoding="utf-8")

  def test_qt_serial_shortcut_uses_enabled_install_dirs_and_checks_param_sfo(self) -> None:
    media = self.game.parent.with_name("CUSA00123")
    self.game.parent.rename(media)
    disabled = self.home / "Disabled games"
    disabled.mkdir()
    (disabled / "CUSA00123").mkdir()
    self.configure_install_dirs((disabled, False), (media.parent, True))
    self.shortcut(exe=f'"{self.appimage.as_posix()}"', options="-d --game CUSA00123",
                  cwd=self.appimage.parent.as_posix())

    result = self.load()
    self.assertEqual(("matched", "CUSA00123", 2, 1),
                     (result.get("status"), result.get("titleId"), result.get("total"), result.get("unlocked")))
    self.assertEqual("CUSA00123", self.load_game_info()["titleId"])
    self.configure_users(1001)
    self.assertEqual(0, self.load()["unlocked"])
    (media / "sce_sys/param.sfo").write_bytes(_sfo("CUSA00199", "Wrong title at this path"))
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_core_serial_shortcut_uses_nested_install_and_refuses_duplicate_matches(self) -> None:
    core = self.appimage.with_name("shadps4")
    core.touch()
    roots = self.home / "Core games"
    group = roots / "Installed"
    group.mkdir(parents=True)
    self.game.parent.rename(group / "CUSA00123")
    self.configure_install_dirs((roots, True))
    for options in ("CUSA00123", "--fullscreen true -g CUSA00123 -- -guest-flag"):
      with self.subTest(options=options):
        self.shortcut(exe=f'"{core.as_posix()}"', options=options)
        self.assertEqual("CUSA00123", self.load().get("titleId"))

    second = roots / "Another copy"
    second.mkdir()
    duplicate = self.make_game("CUSA00123", "Other region fixture", _SECOND_SET)
    duplicate.parent.rename(second / "CUSA00123")
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_archive_candidate_does_not_fall_back_to_an_unpacked_copy(self) -> None:
    media = self.game.parent.with_name("CUSA00123")
    self.game.parent.rename(media)
    archived = self.home / "Archived games"
    archived.mkdir()
    (archived / "CUSA00123.zar").touch()
    self.configure_install_dirs((archived, True), (media.parent, True))
    self.shortcut(exe=f'"{self.appimage.as_posix()}"', options="-d -g CUSA00123")
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_serial_lookup_discards_progress_when_install_dirs_change_during_read(self) -> None:
    media = self.game.parent.with_name("CUSA00123")
    self.game.parent.rename(media)
    self.configure_install_dirs((media.parent, True))
    self.shortcut(exe=f'"{self.appimage.as_posix()}"', options="-d -g CUSA00123")
    original = shadps4.read_shadps4_trophy_sets

    def change_install_dirs(**kwargs):
      result = original(**kwargs)
      self.configure_install_dirs((media.parent, False))
      return result

    with patch.object(shadps4, "read_shadps4_trophy_sets", side_effect=change_install_dirs) as read:
      self.assertEqual({"status": "unavailable"}, self.load())
      read.assert_called_once()

  def test_wrappers_without_the_appimage_do_not_use_stale_native_data(self) -> None:
    self.shortcut()
    self.appimage.unlink()
    self.assertEqual("unavailable", self.load()["status"])

  def test_same_app_id_uses_steam_account_shortcut_and_does_not_search_other_accounts(self) -> None:
    second_game = self.make_game("CUSA00124", "A different game", _SECOND_SET)
    self.install_trophy_set(_SECOND_SET)
    self.shortcut()
    self.shortcut(5678, options=f'-g "{second_game.as_posix()}"')
    self.assertEqual("CUSA00123", self.load()["titleId"])
    self.assertEqual("CUSA00124", self.load(5678)["titleId"])
    self.assertEqual({"status": "unmatched"}, self.load(9876))

  def test_unknown_launch_paths_and_ordinary_steam_titles_are_unmatched(self) -> None:
    self.shortcut(exe="/usr/bin/retroarch")
    self.assertEqual({"status": "unmatched"}, self.load())
    self.assertEqual({"status": "unmatched"}, shadps4.load_shadps4_shortcut_trophies("620", str(_STEAM_BASE + 1234), home=self.home))

  def test_no_trophies_from_a_different_profile_when_selected_save_is_missing_or_ambiguous(self) -> None:
    self.shortcut()
    (self.root / "home/1000/trophy" / f"{_FIRST_SET}.xml").unlink()
    self.assertEqual({"status": "unavailable", "reason": "needs-initialization"}, self.load())
    self.configure_users(1000, both_primary=True)
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_game_update_binds_additional_installed_set_with_distinct_row_ids(self) -> None:
    overlay = self.game.parent.with_name(self.game.parent.name + "-UPDATE") / "sce_sys"
    trophy = overlay / "trophy"
    trophy.mkdir(parents=True)
    (trophy / "trophy01.trp").write_bytes(b"additional trophy pack fixture")
    (overlay / "npbind.dat").write_bytes(_npbind(_FIRST_SET, _SECOND_SET))
    self.install_trophy_set(_SECOND_SET)
    self.shortcut()
    result = self.load()
    self.assertEqual([f"{_FIRST_SET}:0", f"{_FIRST_SET}:1", f"{_SECOND_SET}:0", f"{_SECOND_SET}:1"],
                     [row["id"] for row in result["trophies"]])

  def test_numbered_collection_loads_all_verified_sets_from_the_active_profile(self) -> None:
    third_set = "NPWR00125_00"
    set_ids = (_FIRST_SET, _SECOND_SET, third_set)
    game = self.make_game("CUSA00125", "Verified collection", *set_ids)
    packs = game.parent / "sce_sys/trophy"
    # This layout has one pack per binding, with pack names starting at 01.
    (packs / "TROPHY00.TRP").rename(packs / "TROPHY03.TRP")
    self.install_trophy_set(_SECOND_SET)
    self.install_trophy_set(third_set)
    self.shortcut(options=f'-d -g "{game.as_posix()}"')

    result = self.load()
    self.assertEqual(("matched", "CUSA00125", 6, 3),
                     (result.get("status"), result.get("titleId"), result.get("total"), result.get("unlocked")))
    self.assertEqual([f"{set_id}:{index}" for set_id in set_ids for index in range(2)],
                     [row["id"] for row in result["trophies"]])
    self.configure_users(1001)
    self.assertEqual(0, self.load()["unlocked"])
    (self.root / "home/1001/trophy" / f"{third_set}.xml").unlink()
    self.assertEqual({"status": "unavailable", "reason": "needs-initialization"}, self.load())

    # A gap in the layout must not cause an out-of-range index to get remapped.
    (packs / "TROPHY02.TRP").unlink()
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_mismatched_overlay_or_trophy_bind_never_returns_progress(self) -> None:
    self.shortcut()
    patch_root = self.game.parent.with_name(self.game.parent.name + "-UPDATE") / "sce_sys"
    patch_root.mkdir(parents=True)
    (patch_root / "param.sfo").write_bytes(_sfo("CUSA99999", "Wrong overlay"))
    self.assertEqual({"status": "unavailable"}, self.load())
    (patch_root / "param.sfo").unlink()
    (patch_root / "npbind.dat").write_bytes(_npbind(_FIRST_SET)[:150])
    self.assertEqual({"status": "unavailable"}, self.load())

  def test_switching_primary_local_user_during_read_discards_old_result(self) -> None:
    self.shortcut()
    original = shadps4.read_shadps4_trophy_sets

    def switched(**kwargs):
      result = original(**kwargs)
      self.configure_users(1001)
      return result

    with patch.object(shadps4, "read_shadps4_trophy_sets", side_effect=switched):
      self.assertEqual({"status": "unavailable"}, self.load())
    self.assertEqual(0, self.load()["unlocked"])

  @unittest.skipIf(os.name == "nt", "Windows symlink creation requires elevated privileges")
  def test_symlinked_trophy_identity_cannot_redirect_to_another_game(self) -> None:
    second_game = self.make_game("CUSA00124", "Another game", _SECOND_SET)
    self.install_trophy_set(_SECOND_SET)
    bind = self.game.parent / "sce_sys/npbind.dat"
    bind.unlink()
    bind.symlink_to(second_game.parent / "sce_sys/npbind.dat")
    self.assertEqual({"status": "unavailable"}, self.load_after_shortcut())



  def test_game_info_is_available_before_trophy_or_profile_initialization(self) -> None:
    self.shortcut()
    self.root.rename(self.home / "unrelated fixture")
    system = self.game.parent / "sce_sys"
    (system / "npbind.dat").unlink()
    (system / "param.sfo").write_bytes(_sfo("CUSA00123", "Verified game", "01.12"))
    icon = _png()
    (system / "icon0.png").write_bytes(icon)
    self.assertEqual({
      "status": "ready", "appId": _APP_ID, "titleId": "CUSA00123", "title": "Verified game",
      "version": "01.12", "media": "Installed game", "artworkType": "icon",
      "artwork": "data:image/png;base64," + base64.b64encode(icon).decode("ascii"),
    }, self.load_game_info())
    self.assertEqual("unavailable", self.load()["status"])

  def test_game_info_uses_verified_update_version_and_ignores_broken_art(self) -> None:
    self.shortcut()
    media = self.game.parent
    update = media.with_name(media.name + "-UPDATE") / "sce_sys"
    update.mkdir(parents=True)
    (update / "param.sfo").write_bytes(_sfo("CUSA00123", "Verified game", "02.21"))
    (update / "icon0.png").write_bytes(b"invalid PNG")
    (media / "sce_sys/icon0.png").write_bytes(_png())
    result = self.load_game_info()
    self.assertEqual(("ready", "02.21", "icon"), (result["status"], result["version"], result["artworkType"]))
    (media / "sce_sys/icon0.png").unlink()
    (update / "param.sfo").write_bytes(_sfo("CUSA00123", "Verified game", "invalid version"))
    result = self.load_game_info()
    self.assertEqual("ready", result["status"])
    self.assertNotIn("artwork", result)
    self.assertNotIn("version", result)
    (update / "param.sfo").write_bytes(_sfo("CUSA98989", "Unrelated update", "02.21"))
    self.assertEqual({"status": "unavailable"}, self.load_game_info())

  def test_provider_game_info_can_read_slightly_larger_valid_icons(self) -> None:
    self.shortcut()
    path = self.game.parent / "sce_sys/icon0.png"
    icon = _png(padding=520 * 1024)
    path.write_bytes(icon)
    self.assertNotIn("artwork", self.load_game_info())

    def provider_info() -> dict:
      return shadps4.load_shadps4_shortcut_game_info(
        str(_APP_ID), str(_STEAM_BASE + 1234), home=self.home, provider_icon=True,
      )

    self.assertEqual(provider_info()["artwork"], "data:image/png;base64," + base64.b64encode(icon).decode("ascii"))
    path.write_bytes(_png(padding=576 * 1024))
    self.assertNotIn("artwork", provider_info())

  def test_game_info_uses_same_steam_shortcut_and_discards_late_edits(self) -> None:
    second_game = self.make_game("CUSA00124", "Another game", _SECOND_SET)
    self.shortcut()
    self.shortcut(5678, options=f'-g "{second_game.as_posix()}"')
    self.assertEqual("CUSA00123", self.load_game_info()["titleId"])
    self.assertEqual("CUSA00124", self.load_game_info(5678)["titleId"])
    self.assertEqual({"status": "unmatched"}, self.load_game_info(9876))

    def retargeted(_, *, byte_limit):
      self.shortcut(options=f'-g "{second_game.as_posix()}"')
      return None

    with patch.object(shadps4, "_game_icon", side_effect=retargeted):
      self.assertEqual({"status": "unavailable"}, self.load_game_info())
    self.assertEqual("CUSA00124", self.load_game_info()["titleId"])

  def load_game_info(self, account_id: int = 1234) -> dict:
    return shadps4.load_shadps4_shortcut_game_info(str(_APP_ID), str(_STEAM_BASE + account_id), home=self.home)

  def load_after_shortcut(self) -> dict:
    self.shortcut()
    return self.load()
