from __future__ import annotations

import errno

import tempfile
import zipfile
from importlib import import_module
import unittest
import os
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
import backend.steam_shortcuts as steam_shortcuts
from backend.steam_shortcuts import (
  load_steam_shortcut_metadata,
  load_steam_shortcut_rom_path,
  parse_steam_shortcuts_vdf,
)


def _encode_c_string(value: str) -> bytes:
  return value.encode("utf-8") + b"\x00"


def _build_shortcuts_vdf() -> bytes:
  app_id = 2217040867
  return b"".join([
    bytes([0x00]),
    _encode_c_string("shortcuts"),
    bytes([0x00]),
    _encode_c_string("0"),
    bytes([0x02]),
    _encode_c_string("appid"),
    app_id.to_bytes(4, "little", signed=False),
    bytes([0x01]),
    _encode_c_string("appname"),
    _encode_c_string("StarCraft 64"),
    bytes([0x01]),
    _encode_c_string("exe"),
    _encode_c_string('"/usr/bin/retroarch"'),
    bytes([0x01]),
    _encode_c_string("StartDir"),
    _encode_c_string("/home/deck/Emulation/tools"),
    bytes([0x01]),
    _encode_c_string("LaunchOptions"),
    _encode_c_string('"/home/deck/Emulation/roms/n64/StarCraft 64.z64"'),
    bytes([0x00]),
    _encode_c_string("tags"),
    bytes([0x01]),
    _encode_c_string("0"),
    _encode_c_string("Sony Nintendo 64"),
    bytes([0x08]),
    bytes([0x08]),
    bytes([0x08]),
  ])


def _build_uppercase_shortcuts_vdf() -> bytes:
  app_id = 2874315920
  return b"".join([
    bytes([0x00]),
    _encode_c_string("shortcuts"),
    bytes([0x00]),
    _encode_c_string("0"),
    bytes([0x02]),
    _encode_c_string("appid"),
    app_id.to_bytes(4, "little", signed=False),
    bytes([0x01]),
    _encode_c_string("AppName"),
    _encode_c_string("Final Fantasy X International"),
    bytes([0x01]),
    _encode_c_string("Exe"),
    _encode_c_string('"/usr/bin/pcsx2"'),
    bytes([0x01]),
    _encode_c_string("StartDir"),
    _encode_c_string("/home/deck/Emulation/roms/ps2"),
    bytes([0x00]),
    _encode_c_string("tags"),
    bytes([0x01]),
    _encode_c_string("0"),
    _encode_c_string("Sony PlayStation 2"),
    bytes([0x08]),
    bytes([0x08]),
    bytes([0x08]),
  ])


def _build_shortcuts_vdf_with_command_fields(
  *,
  app_id: int = 2493414760,
  app_name: str = "Pyoro64",
  exe: str = '"/usr/bin/retroarch"',
  launch_options: str | None = None,
  start_dir: str = "/home/deck/Emulation/roms/n64",
  tag: str = "Nintendo 64",
) -> bytes:
  parts = [
    bytes([0x00]),
    _encode_c_string("shortcuts"),
    bytes([0x00]),
    _encode_c_string("0"),
    bytes([0x02]),
    _encode_c_string("appid"),
    app_id.to_bytes(4, "little", signed=False),
    bytes([0x01]),
    _encode_c_string("appname"),
    _encode_c_string(app_name),
    bytes([0x01]),
    _encode_c_string("exe"),
    _encode_c_string(exe),
    bytes([0x01]),
    _encode_c_string("StartDir"),
    _encode_c_string(start_dir),
    bytes([0x00]),
    _encode_c_string("tags"),
    bytes([0x01]),
    _encode_c_string("0"),
    _encode_c_string(tag),
    bytes([0x08]),
    bytes([0x08]),
    bytes([0x08]),
  ]
  if launch_options is not None:
    parts[16:16] = [
      bytes([0x01]),
      _encode_c_string("LaunchOptions"),
      _encode_c_string(launch_options),
    ]
  return b"".join(parts)


def _build_shortcuts_vdf_with_launch_options(launch_options: str) -> bytes:
  return _build_shortcuts_vdf_with_command_fields(launch_options=launch_options)


def _build_shortcuts_vdf_with_exe(exe: str, *, launch_options: str | None = None) -> bytes:
  return _build_shortcuts_vdf_with_command_fields(exe=exe, launch_options=launch_options)


class AddGamePrototypeTests(unittest.TestCase):
  def setUp(self):
    # A real SD card can provide a second launcher for the fixture's console.
    glob = Path.glob
    def fixture_glob(path, pattern, *args, **kwargs):
      if path == Path("/run/media"):
        return iter(())
      return glob(path, pattern, *args, **kwargs)

    self.enterContext(patch.object(Path, "glob", fixture_glob))

  def test_batch_lists_one_game_per_playlist_and_filters_tracks_and_unsafe_files(self) -> None:
    game = import_module("backend.ac-add-game")
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      folder = home / "roms"
      folder.mkdir()
      for name in ("Track.bin", "Second.CHD", "A.nes", "b.NES", "Test.ZIP", "note.txt", ".hidden.nes", "Solo.bin"):
        (folder / name).write_bytes(b"sample")
      (folder / "Empty.nes").touch()
      (folder / "Sub.nes").mkdir()
      (folder / "Disc.cue").write_text('FILE "Track.bin" BINARY')
      (folder / "Game.m3u").write_text("Disc.cue\nSecond.CHD")
      (folder / "Invalid.cue").write_text('FILE "missing.bin" BINARY')
      self.assertEqual(["A.nes", "b.NES", "Game.m3u", "Solo.bin", "Test.ZIP"],
                       game.ac_list_add_game_roms(str(folder), home))
      with self.assertRaises(ValueError):
        game.ac_list_add_game_roms(str(home.parent), home)
      with self.assertRaises(ValueError):
        game.ac_list_add_game_roms("relative", home)

  def test_rom_browser_lists_folders_and_all_games_before_selection(self):
    game = import_module("backend.ac-add-game")
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      folder = home / "n64"
      (folder / "melon").mkdir(parents=True)
      (folder / ".hidden").mkdir()
      (folder / "readme.txt").touch()
      files = [f"Game{i:02}.z64" for i in range(37)]
      for name in files:
        (folder / name).write_bytes(b"fixture")
      self.assertEqual(game.ac_browse_roms(str(folder), home),
                       dict(folder=str(folder), files=files, folders=["melon"], parent=str(home)))
      self.assertEqual(game.ac_browse_roms(str(home), home)["parent"], "/")
      self.assertIn(str(home), game.ac_browse_roms("/", home)["folders"])
      with self.assertRaises(ValueError):
        game.ac_browse_roms(str(home.parent), home)

  def test_batch_keeps_playable_discs_and_checks_both_shortcut_directions(self):
    game = import_module("backend.ac-add-game")
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      folder = home / "roms/ps2"
      folder.mkdir(parents=True)
      disc = folder / "Disc.chd"
      disc.write_bytes(b"fixture")
      playlist = folder / "Set.m3u"
      playlist.write_text(disc.name)
      self.assertEqual(game.ac_list_add_game_roms(str(folder), home), [disc.name])
      for rom, existing in ((disc, playlist), (playlist, disc)):
        media = {}
        game._media(rom, home, media)
        self.assertTrue(game._already_linked(rom, existing, home, media))

  def test_prepares_gba_shortcut_and_detects_a_renamed_duplicate(self) -> None:
    add_game = import_module("backend.ac-add-game")
    viewer = str(steam_shortcuts._STEAM_INDIVIDUAL_ID_BASE + 12345)
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      root = home / "Emulation"
      rom = root / "roms/gba/Test ROM.gba"
      launcher = root / "tools/launchers/retroarch.sh"
      core = home / add_game.CORE_DIR / "mgba_libretro.so"
      for file in (rom, launcher, core):
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(b"fixture")
      launcher.chmod(0o755)
      with patch.object(add_game, "_native_hash", return_value=("resolved", "a" * 32)) as hash_rom:
        result = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
        hash_rom.assert_called_once_with(rom, 5, timeout_seconds=15)
      self.assertEqual(result["status"], "ready")
      self.assertEqual(result["hash"], "a" * 32)
      self.assertEqual(result["exe"], launcher.as_posix())
      self.assertIn(f'"{rom.as_posix()}"', result["cores"][0]["options"])
      self.assertEqual(str(rom.parent.parent), add_game.ac_add_game_start(home))
      with patch.object(add_game, "iter_steam_account_shortcut_rows",
                        return_value=[{"appid": 3400000042, "appname": "Renamed",
                                       "exe": result["exe"], "LaunchOptions": result["cores"][0]["options"]}]) as rows:
        self.assertEqual({"status": "duplicate", "appId": 3400000042, "system": "gba", "systemName": "Game Boy Advance"},
                         add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False))
        rows.assert_called_once_with(home, 12345)
        with patch.object(add_game, "_native_hash", return_value=("resolved", "a" * 32)):
          duplicate = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
          self.assertEqual("duplicate", duplicate["status"])
          self.assertEqual(result["hash"], duplicate["hash"])
      with patch.object(add_game, "_native_hash", return_value=("skipped", "no-reader")):
        unchecked = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
        self.assertEqual("ready", unchecked["status"])
        self.assertNotIn("hash", unchecked)
      core.unlink()
      self.assertEqual({"status": "emulator-unavailable", "system": "gba", "systemName": "Game Boy Advance"},
                       add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False))

  def test_detects_nes_and_snes_cores_and_rechecks_selected_rom(self) -> None:
    add_game = import_module("backend.ac-add-game")
    viewer = str(steam_shortcuts._STEAM_INDIVIDUAL_ID_BASE + 12345)
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      root = home / "Emulation"
      launcher = root / "tools/launchers/retroarch.sh"
      launcher.parent.mkdir(parents=True)
      launcher.write_bytes(b"fixture")
      launcher.chmod(0o755)
      cores = home / add_game.CORE_DIR
      cores.mkdir(parents=True)
      for name in ("mgba", "nestopia", "fceumm", "bsnes", "snes9x", "other"):
        (cores / f"{name}_libretro.so").touch()
      for extension, system, console_id, expected in (
        ("NES", "nes", 7, ["fceumm", "nestopia"]),
        ("UNIF", "nes", 7, ["fceumm", "nestopia"]),
        ("FDS", "nes", 7, ["fceumm", "nestopia"]),
        ("fig", "snes", 3, ["snes9x", "bsnes"]),
        ("sfc", "snes", 3, ["snes9x", "bsnes"]),
        ("smc", "snes", 3, ["snes9x", "bsnes"]),
      ):
        with self.subTest(extension=extension):
          rom = root / "roms" / system / f"Test Game (USA).{extension}"
          rom.parent.mkdir(parents=True, exist_ok=True)
          rom.write_bytes(b"fixture")
          with patch.object(add_game, "_native_hash", return_value=("unavailable", None)) as hash_rom:
            plan = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
            hash_rom.assert_called_once_with(rom, console_id, timeout_seconds=15)
          self.assertEqual("ready", plan["status"])
          self.assertEqual(system, plan["system"])
          self.assertNotIn("hash", plan)
          self.assertEqual(expected, [core["id"] for core in plan["cores"]])
          for entry in plan["cores"]:
            self.assertIn(entry["id"] + '_libretro.so" "' + rom.as_posix() + '"', entry["options"])
          existing = {"appid": 3400000042, "appname": "Renamed", "LaunchOptions": plan["cores"][1]["options"]}
          with patch.object(add_game, "iter_steam_account_shortcut_rows", return_value=[existing]):
            self.assertEqual("duplicate", add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False)["status"])
          rom.write_bytes(b"new contents")
          recheck = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False)
          self.assertNotEqual(plan["revision"], recheck["revision"])
      (cores / "snes9x_libretro.so").unlink()
      plan = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False)
      self.assertEqual(["bsnes"], [core["id"] for core in plan["cores"]])

  def test_zip_uses_member_system_for_hash_and_archive_for_launch(self) -> None:
    add_game = import_module("backend.ac-add-game")
    viewer = str(steam_shortcuts._STEAM_INDIVIDUAL_ID_BASE + 12345)
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      launcher = home / "Emulation/tools/launchers/retroarch.sh"
      for file in (launcher, home / add_game.CORE_DIR / "snes9x_libretro.so"):
        file.parent.mkdir(parents=True, exist_ok=True)
        file.touch()
      launcher.chmod(0o755)
      rom = home / "Renamed.ZIP"
      with zipfile.ZipFile(rom, "w") as archive:
        archive.writestr("nested/Game.SFC", b"fixture")
        archive.writestr("readme.txt", b"notes")
        archive.writestr("Game.sav", b"save")
      with patch("backend.ra_hash._native_hash", return_value=("resolved", "a" * 32)) as hash_rom:
        plan = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
        self.assertEqual(hash_rom.call_args.args[1], 3)
        self.assertEqual(hash_rom.call_args.args[0].suffix, ".sfc")
      self.assertEqual(plan["hash"], "a" * 32)
      self.assertEqual(plan["system"], "snes")
      self.assertIn(rom.as_posix(), plan["cores"][0]["options"])
      with patch.object(add_game, "_hash_zip_member", return_value=("error", "archive-extraction-timeout", ".sfc", False)):
        timed = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
        self.assertEqual(timed["status"], "ready")
        self.assertNotIn("hash", timed)
      with patch("backend.ra_hash.tempfile.TemporaryDirectory", side_effect=OSError(errno.ENOSPC, "full")):
        no_space = add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)
        self.assertEqual(no_space["status"], "ready")
        self.assertNotIn("hash", no_space)
      with patch.object(add_game, "_hash_zip_member", return_value=("skipped", "archive-encrypted", ".sfc", False)):
        self.assertEqual(add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)["status"], "unsupported")
      with zipfile.ZipFile(rom, "a") as archive:
        archive.writestr("Another.nes", b"fixture")
      self.assertEqual("unsupported", add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=False)["status"])
      rom.write_bytes(b"invalid archive")
      self.assertNotEqual("ready", add_game.ac_prepare_add_game(str(rom), viewer, home, include_hash=True)["status"])


  def test_system_profiles_use_ra_ids_and_launch_only_installed_cores(self) -> None:
    add = import_module("backend.ac-add-game")
    viewer = str(steam_shortcuts._STEAM_INDIVIDUAL_ID_BASE + 12345)
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      root = home / "Emulation"
      launcher = root / "tools/launchers/retroarch.sh"
      launcher.parent.mkdir(parents=True)
      launcher.touch()
      launcher.chmod(0o755)
      cores = home / add.CORE_DIR
      cores.mkdir(parents=True)
      (cores.parent / "info").mkdir()
      for key, system in add.SYSTEMS.items():
        with self.subTest(key=key):
          if system.database_formats:
            name, ext = key, system.database_formats.split()[-1]
          else:
            group, extensions = system.cores[0]
            name = group.split()[0]
            ext = next(e for e in extensions.split() if e not in ("cue", "m3u", "gdi"))
          file = root / "roms" / key / ("Game." + ext)
          file.parent.mkdir(parents=True)
          file.write_bytes(b"fixture")
          core = cores / (name + "_libretro.so")
          core.touch()
          if system.database_formats:
            self.assertEqual("emulator-unavailable", add.ac_prepare_add_game(str(file), viewer, home, include_hash=False)["status"])
            (cores.parent / "info" / (core.stem + ".info")).write_text(
              f'database = "Manufacturer - {system.label}"\nsupported_extensions = "{ext}"', encoding="utf-8")
          with patch.object(add, "_native_hash", return_value=("resolved", "a" * 32)) as hash_rom:
            plan = add.ac_prepare_add_game(str(file), viewer, home, include_hash=True)
          self.assertEqual(plan["status"], "ready", (key, plan))
          self.assertEqual(key, plan["system"])
          hash_rom.assert_called_once_with(file, system.console, timeout_seconds=15)
          self.assertIn(name, [entry["id"] for entry in plan["cores"]])
          self.assertIn(ext, add.EXTENSIONS)
      self.assertEqual(62, len({s.console for s in add.SYSTEMS.values()}))

  def test_ambiguous_disc_standalone_install_and_playlist_revalidation(self) -> None:
    add = import_module("backend.ac-add-game")
    viewer = str(steam_shortcuts._STEAM_INDIVIDUAL_ID_BASE + 12345)
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory).resolve()
      folder = home / "Emulation/tools/launchers"
      folder.mkdir(parents=True)
      for name in ("dolphin-emu.sh", "duckstation.sh"):
        exe = folder / name
        exe.touch()
        exe.chmod(0o755)
      rom = home / "game.rvz"
      rom.write_bytes(b"fixture")

      def prepare(file, selected=""):
        return add.ac_prepare_add_game(str(file), viewer, home, include_hash=False, selected=selected)

      result = prepare(rom)
      self.assertEqual("choose-system", result["status"])
      self.assertEqual({"gc", "wii"}, {entry["id"] for entry in result["systems"]})
      self.assertEqual("unsupported", prepare(rom, "ps2")["status"])
      with patch.object(add, "_installed", return_value=False):
        self.assertEqual("emulator-unavailable", prepare(rom, "gc")["status"])
      with patch.object(add, "_installed", return_value=True):
        self.assertEqual('-b -e "' + rom.as_posix() + '"', prepare(rom, "wii")["cores"][0]["options"])
        folder = home / "psx"
        folder.mkdir()
        cue, track, playlist = (folder / f"Rayman.{ext}" for ext in ("cue", "bin", "m3u"))
        playlist.write_text("#EXTM3U\nRayman.cue\nDisc 2.chd\n")
        cue.write_text('FILE "Rayman.bin" BINARY\n  TRACK 01 MODE2/2352\n')
        track.write_bytes(b"fixture")
        self.assertEqual("unavailable", prepare(playlist)["status"])
        (folder / "Disc 2.chd").write_bytes(b"second")
        plan = prepare(playlist)
        self.assertEqual("psx", plan["system"])
        self.assertIn("Rayman.m3u", plan["cores"][0]["options"])
        row = {"appid": 3400000042, "LaunchOptions": plan["cores"][0]["options"]}
        with patch.object(add, "iter_steam_account_shortcut_rows", return_value=[row]):
          self.assertEqual("duplicate", prepare(folder / "Disc 2.chd")["status"])
          self.assertEqual("duplicate", prepare(track)["status"])
        track.write_bytes(b"changed")
        self.assertNotEqual(plan["revision"], prepare(playlist)["revision"])
        playlist.write_text("Rayman.m3u\n")
        self.assertEqual("unavailable", prepare(playlist)["status"])


class SteamShortcutsTests(unittest.TestCase):
  def test_unchanged_files_parse_once_and_changed_or_removed_files_are_invalidated(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      shortcut_path = Path(temp_dir) / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="First"))
      with patch.object(steam_shortcuts, "parse_steam_shortcuts_vdf", wraps=parse_steam_shortcuts_vdf) as parse:
        self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path])["title"], "First")
        self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path])["title"], "First")
        self.assertEqual(parse.call_count, 1)
        previous_stat = shortcut_path.stat()
        shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="Other"))
        os.utime(shortcut_path, ns=(previous_stat.st_atime_ns, previous_stat.st_mtime_ns + 1_000_000))
        self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path])["title"], "Other")
        self.assertEqual(parse.call_count, 2)
        shortcut_path.unlink()
        self.assertIsNone(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path]))
        shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="Again"))
        os.utime(shortcut_path, ns=(previous_stat.st_atime_ns, previous_stat.st_mtime_ns + 1_000_000))
        self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path])["title"], "Again")
        self.assertEqual(parse.call_count, 3)
        # Size alone must invalidate a file even if its modification time is preserved.
        shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="A longer title"))
        os.utime(shortcut_path, ns=(previous_stat.st_atime_ns, previous_stat.st_mtime_ns + 1_000_000))
        self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[shortcut_path])["title"], "A longer title")
        self.assertEqual(parse.call_count, 4)

  def test_removed_discovered_files_are_evicted_without_reusing_stale_metadata(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      home = Path(temp_dir)
      shortcut_path = home / ".local/share/Steam/userdata/123/config/shortcuts.vdf"
      shortcut_path.parent.mkdir(parents=True)
      shortcut_path.write_bytes(_build_shortcuts_vdf())
      self.assertIsNotNone(load_steam_shortcut_metadata("2217040867", home=home))
      shortcut_path.unlink()
      self.assertIsNone(load_steam_shortcut_metadata("2217040867", home=home))
      self.assertNotIn(shortcut_path.resolve(), steam_shortcuts._shortcuts_cache)

  def test_parse_steam_shortcuts_vdf_reads_unsigned_shortcut_app_ids(self) -> None:
    shortcuts = parse_steam_shortcuts_vdf(_build_shortcuts_vdf())

    self.assertEqual(shortcuts["0"]["appid"], 2217040867)
    self.assertEqual(shortcuts["0"]["appname"], "StarCraft 64")
    self.assertEqual(shortcuts["0"]["tags"]["0"], "Sony Nintendo 64")

  def test_load_steam_shortcut_metadata_returns_platform_and_path_metadata_for_matching_app_id(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      shortcuts_path = Path(temp_dir) / "shortcuts.vdf"
      shortcuts_path.write_bytes(_build_uppercase_shortcuts_vdf())

      metadata = load_steam_shortcut_metadata("2874315920", shortcuts_files=[shortcuts_path])

      self.assertEqual(metadata, {
        "appId": "2874315920",
        "title": "Final Fantasy X International",
        "platformTag": "Sony PlayStation 2",
        "platformLabel": "Sony PlayStation 2",
        "tags": ["Sony PlayStation 2"],
        "exe": '"/usr/bin/pcsx2"',
        "startDir": "/home/deck/Emulation/roms/ps2",
      })

  def test_load_steam_shortcut_metadata_handles_lowercase_metadata_fields(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      shortcuts_path = Path(temp_dir) / "shortcuts.vdf"
      shortcuts_path.write_bytes(_build_shortcuts_vdf())

      metadata = load_steam_shortcut_metadata("2217040867", shortcuts_files=[shortcuts_path])

      self.assertEqual(metadata, {
        "appId": "2217040867",
        "title": "StarCraft 64",
        "platformTag": "Sony Nintendo 64",
        "platformLabel": "Sony Nintendo 64",
        "tags": ["Sony Nintendo 64"],
        "exe": '"/usr/bin/retroarch"',
        "startDir": "/home/deck/Emulation/tools",
        "launchOptions": '"/home/deck/Emulation/roms/n64/StarCraft 64.z64"',
      })

  def test_nds_discovery_is_independent_of_shortcut_title(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      rom_path = Path(temp_dir) / "Plants vs Zombies.nds"
      rom_path.write_bytes(b"synthetic fixture")
      paths = []
      for title in ("Plants vs. Zombies", "Plants vs. Zombies DLC", "PvZ DS", "My Zombie Game"):
        shortcuts_path = Path(temp_dir) / f"{len(paths)}.vdf"
        shortcuts_path.write_bytes(_build_shortcuts_vdf_with_command_fields(
          app_name=title, launch_options=f'"{rom_path}"', tag="Nintendo DS",
        ))
        paths.append(shortcuts_path)
      for shortcuts_path in paths:
        discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcuts_path])
        self.assertEqual(discovery["romPath"], rom_path.resolve())

  def test_metadata_survives_conflicting_display_names_and_missing_name(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      root = Path(temp_dir)
      first = root / "first.vdf"
      second = root / "second.vdf"
      first.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="Original Name", tag="Nintendo Game Boy Advance"))
      second.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="Renamed Shortcut", tag="Nintendo Game Boy Advance"))
      metadata = load_steam_shortcut_metadata("2493414760", shortcuts_files=[first, second])
      self.assertIsNotNone(metadata)
      self.assertEqual(metadata["platformTag"], "Nintendo Game Boy Advance")
      self.assertEqual(metadata["title"], "Original Name")
      unnamed = root / "unnamed.vdf"
      unnamed.write_bytes(_build_shortcuts_vdf_with_command_fields(app_name="", tag="Nintendo Game Boy Advance"))
      self.assertEqual(load_steam_shortcut_metadata("2493414760", shortcuts_files=[unnamed])["platformTag"], "Nintendo Game Boy Advance")

  def test_disc_and_archive_paths_are_discovered_without_hashing(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      for suffix in (".iso", ".gcm", ".cue", ".gdi", ".m3u", ".zip", ".7z", ".chd", ".pbp", ".cso", ".zso", ".rvz", ".wia", ".gcz", ".ciso", ".wbfs", ".wad"):
        rom_path = Path(temp_dir) / f"game{suffix}"
        rom_path.write_bytes(b"synthetic fixture")
        shortcut_path = Path(temp_dir) / "shortcuts.vdf"
        shortcut_path.write_bytes(_build_shortcuts_vdf_with_launch_options(f'"{rom_path}"'))
        discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
        self.assertEqual(discovery["romPath"], rom_path.resolve())

  def test_multiple_rom_paths_are_ambiguous(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      first = Path(temp_dir) / "first.nds"
      second = Path(temp_dir) / "second.nds"
      first.write_bytes(b"first")
      second.write_bytes(b"second")
      shortcut_path = Path(temp_dir) / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_launch_options(f'"{first}" "{second}"'))
      discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
      self.assertIsNone(discovery["romPath"])
      self.assertNotIn("reason", discovery)
      self.assertEqual(discovery["candidateCount"], 2)

  def test_unknown_extension_and_unicode_quoted_path_are_discovered(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      rom_path = Path(temp_dir) / "Tétris custom.cart"
      rom_path.write_bytes(b"fixture")
      shortcut_path = Path(temp_dir) / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(
        launch_options=f'--game="{rom_path}"', tag="Nintendo Entertainment System",
      ))
      discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
      self.assertEqual(discovery["romPath"], rom_path.resolve())
      self.assertEqual(discovery["romCandidates"][0]["extension"], ".cart")

  def test_relative_path_uses_quoted_start_dir_and_rejects_core(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      root = Path(temp_dir)
      rom_path = root / "game with spaces.a26"
      core_path = root / "core.so"
      rom_path.write_bytes(b"fixture")
      core_path.write_bytes(b"core")
      shortcut_path = root / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(
        exe='"/usr/bin/retroarch"', launch_options='-L core.so "game with spaces.a26"', start_dir=f'"{root}"',
      ))
      discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
      self.assertEqual(discovery["romPath"], rom_path.resolve())
      self.assertIn("non-game-argument", [item["reason"] for item in discovery["candidateRejections"]])

  def test_executable_config_and_bios_are_not_game_candidates(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      root = Path(temp_dir)
      launcher = root / "retroarch.sh"
      config = root / "settings.cfg"
      bios = root / "bios" / "firmware.bin"
      bios.parent.mkdir()
      rom = root / "game.hex"
      for path in (launcher, config, bios, rom):
        path.write_bytes(b"fixture")
      shortcut_path = root / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_command_fields(
        exe=f'"{launcher}"', launch_options=f'"{config}" "{bios}" "{rom}"',
      ))
      discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
      self.assertEqual(discovery["romPath"], rom.resolve())
      self.assertEqual(discovery["candidateCount"], 1)

  def test_missing_rom_is_reported(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      shortcut_path = Path(temp_dir) / "shortcuts.vdf"
      shortcut_path.write_bytes(_build_shortcuts_vdf_with_launch_options(f'"{Path(temp_dir) / "missing.nds"}"'))
      discovery = load_steam_shortcut_rom_path("2493414760", shortcuts_files=[shortcut_path])
      self.assertIsNone(discovery["romPath"])
      self.assertEqual(discovery["reason"], "rom-file-unreadable")


class AccountScopedSteamShortcutsTests(unittest.TestCase):
  def test_same_app_id_reads_only_requested_user_and_rejects_ambiguity(self) -> None:
    app_id = "2493414760"
    with tempfile.TemporaryDirectory() as directory:
      home = Path(directory)
      for account_id, options in [(1, "/dev/sr0"), (2, "/dev/sr1")]:
        shortcut_file = home / ".steam/steam/userdata" / str(account_id) / "config/shortcuts.vdf"
        shortcut_file.parent.mkdir(parents=True)
        shortcut_file.write_bytes(_build_shortcuts_vdf_with_command_fields(
          exe="/usr/bin/pcsx2", launch_options=options,
        ))
      first = steam_shortcuts.load_steam_account_shortcut(app_id, "76561197960265729", home=home)
      second = steam_shortcuts.load_steam_account_shortcut(app_id, "76561197960265730", home=home)
      self.assertEqual(first["LaunchOptions"], "/dev/sr0")
      self.assertEqual(second["LaunchOptions"], "/dev/sr1")
      self.assertIsNone(steam_shortcuts.load_steam_account_shortcut(app_id, "76561197960265731", home=home))
      duplicate = home / ".local/share/Steam/userdata/1/config/shortcuts.vdf"
      duplicate.parent.mkdir(parents=True)
      duplicate.write_bytes(_build_shortcuts_vdf_with_command_fields())
      self.assertIsNone(steam_shortcuts.load_steam_account_shortcut(app_id, "76561197960265729", home=home))


if __name__ == "__main__":
  unittest.main()
