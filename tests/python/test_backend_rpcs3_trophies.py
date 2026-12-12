from __future__ import annotations

import asyncio
import base64
import builtins
import ctypes
import io
import importlib.util
import json
import runpy
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path, PurePosixPath
from unittest.mock import patch

import _test_support  # noqa: F401
from backend import disc_matches, optical_device, rpcs3_trophies
from backend.rpcs3_trophies import (
  discover_rpcs3_provider_profiles, load_rpcs3_shortcut_game_info, load_rpcs3_shortcut_trophies,
)
from test_backend_runtime import load_main_module


_APP_ID = 3397000123
_STEAM_USER = "76561197960265769"  # Account folder 41.
_OTHER_USER = "76561197960265770"  # Account folder 42.
_SET = "NPWR01234_00"
_SERIAL = "BLUS30443"
_OTHER_SET = "NPWR04321_00"
_OTHER_SERIAL = "BLES01999"
_ISO_SECTOR = 2048
_UNLOCKED_AT = 1720000000
_RTC_EPOCH = 62135596800000000
_SMALL_PNG = base64.b64decode(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l1sAAAAASUVORK5CYII="
)



def _trophy_png(side: int = 240) -> bytes:
  def chunk(kind: bytes, data: bytes) -> bytes:
    checksum = zlib.crc32(kind + data)
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", checksum)

  header = struct.pack(">IIBBBBB", side, side, 8, 6, 0, 0, 0)
  row = b"\0" + bytes((36, 123, 169, 255)) * side
  return (
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", header)
    + chunk(b"IDAT", zlib.compress(row * side, level=0))
    + chunk(b"IEND", b"")
  )


def _vdf(app_id: int, exe: str, arguments: str) -> bytes:
  fields = {"appname": "Fixture game", "exe": exe, "LaunchOptions": arguments}
  data = b"\0shortcuts\0\0" + b"0\0\x02appid\0" + app_id.to_bytes(4, "little")
  return data + b"".join(b"\x01" + key.encode() + b"\0" + value.encode() + b"\0" for key, value in fields.items()) + b"\x08\x08\x08"


def _sfo(title_id: str, **metadata: str) -> bytes:
  table, keys, values = bytearray(), bytearray(), bytearray()
  for key, raw in {"TITLE_ID": title_id, **metadata}.items():
    value = raw.encode() + b"\0"
    table.extend(struct.pack("<HHIII", len(keys), 0x0204, len(value), len(value), len(values)))
    keys.extend(key.encode() + b"\0")
    values.extend(value)
  start = 20 + len(table)
  data = struct.pack("<5I", 0x46535000, 0x101, start, start + len(keys), 1 + len(metadata))
  return bytes(data + table + keys + values)


def _progress(unlocked=(True, False, True), timestamp=_UNLOCKED_AT) -> bytes:
  trophy_ids = range(len(unlocked))
  grades = b"".join(struct.pack(">7I", 4, 0x50, item, 0, item, 1, 0xFFFFFFFF) + bytes(68) for item in trophy_ids)
  tick = _RTC_EPOCH + timestamp * 1_000_000 if timestamp else 0
  states = b"".join(
    struct.pack(">8I2Q", 6, 0x60, item, 0, item, int(unlocked[item]), 0, 0, 0, tick) + bytes(64)
    for item in trophy_ids
  )
  header = struct.pack(">4I32x", 0x818F54AD, 0x10000, 2, 0)
  offset = 0x30 + 2 * 0x20
  tables = struct.pack(">IIIIQQ", 4, 0x50, 1, len(unlocked), offset, 0)
  tables += struct.pack(">IIIIQQ", 6, 0x60, 1, len(unlocked), offset + len(grades), 0)
  return header + tables + grades + states


def _config(title: str = "Fixture game", set_id: str = _SET) -> bytes:
  return f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE trophyconf SYSTEM "trophyconf.dtd">
<trophyconf><npcommid>{set_id}</npcommid><title-name>{title}</title-name>
<trophy id="000" ttype="P" hidden="no"><name>Platinum trophy</name><detail>Earn every trophy</detail></trophy>
<trophy id="001" ttype="G" hidden="yes"><name>Secret trophy</name><detail>Hidden detail</detail></trophy>
<trophy id="002" ttype="S" hidden="yes"><name>Revealed trophy</name><detail>Visible secret</detail></trophy>
</trophyconf>""".encode()



def _iso_number(value: int, size: int) -> bytes:
  return value.to_bytes(size, "little") + value.to_bytes(size, "big")


def _iso_record(name: bytes, sector: int, size: int, *, directory: bool = False) -> bytes:
  padding = b"\0" if len(name) % 2 == 0 else b""
  return (
    bytes((33 + len(name) + len(padding), 0))
    + _iso_number(sector, 4)
    + _iso_number(size, 4)
    + bytes((124, 1, 1, 0, 0, 0, 0, 2 if directory else 0, 0, 0))
    + _iso_number(1, 2)
    + bytes((len(name),))
    + name
    + padding
  )


def _disc_iso(*, serial: str = _SERIAL, sets: tuple[str, ...] = (_SET,), encrypted: bool = False,
              artwork: bytes = b"", title: str | None = None) -> bytes:
  sector_count = 40
  image = bytearray(_ISO_SECTOR * sector_count)

  def write_sector(sector: int, contents: bytes) -> None:
    start = sector * _ISO_SECTOR
    image[start:start + len(contents)] = contents

  # These are the big-endian inclusive clear ranges. In the encrypted
  # fixture, the first range ends at LBA 32 and the next starts at 36.
  if encrypted:
    ranges = struct.pack(">6I", 2, 0, 0, 32, 36, sector_count - 1)
  else:
    ranges = struct.pack(">4I", 1, 0, 0, sector_count - 1)
  write_sector(0, ranges)
  descriptor = bytearray(_ISO_SECTOR)
  descriptor[:7] = b"\x01CD001\x01"
  descriptor[80:88] = _iso_number(sector_count, 4)
  descriptor[120:124] = _iso_number(1, 2)
  descriptor[124:128] = _iso_number(1, 2)
  descriptor[128:132] = _iso_number(_ISO_SECTOR, 2)
  root = _iso_record(b"\0", 20, _ISO_SECTOR, directory=True)
  descriptor[156:156 + len(root)] = root
  write_sector(16, descriptor)
  write_sector(17, b"\xffCD001\x01")

  def write_directory(sector: int, parent: int, *children: bytes) -> None:
    write_sector(sector, b"".join((
      _iso_record(b"\0", sector, _ISO_SECTOR, directory=True),
      _iso_record(b"\1", parent, _ISO_SECTOR, directory=True),
      *children,
    )))

  sfo = _sfo(serial, TITLE=title) if title is not None else _sfo(serial)
  boot = b"SCE\0" + bytes(12)
  trophy = b"\xDC\xA2M\0" + bytes(60)
  write_directory(20, 20, _iso_record(b"PS3_GAME", 21, _ISO_SECTOR, directory=True), _iso_record(b"PS3_DISC.SFB;1", 31, 512))
  write_directory(21, 20,
    _iso_record(b"PARAM.SFO;1", 32, len(sfo)),
    _iso_record(b"TROPDIR", 23, _ISO_SECTOR, directory=True),
    _iso_record(b"USRDIR", 22, _ISO_SECTOR, directory=True),
    *([_iso_record(b"ICON0.PNG;1", 39, len(artwork))] if artwork else []),
  )
  write_directory(22, 21, _iso_record(b"EBOOT.BIN;1", 35, len(boot)))
  write_directory(23, 21, *(
    _iso_record(set_id.encode("ascii"), 24 + index, _ISO_SECTOR, directory=True)
    for index, set_id in enumerate(sets)
  ))
  for index, _set_id in enumerate(sets):
    write_directory(24 + index, 23, _iso_record(b"TROPHY.TRP;1", 33 + index, len(trophy)))
    write_sector(33 + index, trophy)
  write_sector(31, b".SFB" + bytes(508))
  write_sector(32, sfo)
  write_sector(35, boot)
  if artwork:
    write_sector(39, artwork)

  if encrypted:
    # Independent Node/OpenSSL AES-128-CBC ciphertext for the file content
    # at these LBAs with key bytes(range(16)) and a big-endian LBA IV.
    write_sector(33, bytes.fromhex(
      "2ea9b68561d8bf4320e6b0c7572f5d53ad5402a3f480cb50c162040ef1db1a7f85"
      "8ce6a37340b12c7058c5a6dde55172736548b1e0ed4e9f14b87fb0fab0866f"
    ))
    write_sector(35, bytes.fromhex("865f63aa9fc9dc3f6ba12c609aa6a51b"))
  return bytes(image)


class Rpcs3TrophyTests(unittest.TestCase):
  def setUp(self):
    self.tmp = tempfile.TemporaryDirectory()
    self.addCleanup(self.tmp.cleanup)
    self.home = Path(self.tmp.name)
    self.config = self.home / ".config/rpcs3"
    self.hdd = self.home / "Emulation/storage/rpcs3/dev_hdd0"
    self.config.mkdir(parents=True)
    (self.config / "vfs.yml").write_text(f'/dev_hdd0/: "{self.hdd.as_posix()}/"\n', encoding="utf-8")
    self.gui_settings = self.config / "GuiConfigs/persistent_settings.dat"
    self.gui_settings.parent.mkdir()
    self.gui_settings.write_text("[Users]\nactive_user=00000001\n", encoding="utf-8")
    self.app = self.home / "Applications/rpcs3.AppImage"
    self.app.parent.mkdir()
    self.app.touch()
    self.game = self.home / "Emulation/roms/ps3/Fixture game/PS3_GAME"
    self.create_game(self.game)
    self.trophies = self.create_trophies("00000001")
    self.set_shortcut(self.app, f'--no-gui "{(self.game / "USRDIR/EBOOT.BIN").as_posix()}"')

  def create_game(self, path, serial=_SERIAL, set_id=_SET):
    (path / "USRDIR").mkdir(parents=True, exist_ok=True)
    (path / "USRDIR/EBOOT.BIN").touch()
    (path / "PARAM.SFO").write_bytes(_sfo(serial))
    pack = path / "TROPDIR" / set_id / "TROPHY.TRP"
    pack.parent.mkdir(parents=True, exist_ok=True)
    pack.write_bytes(b"\xDC\xA2M\x00" + bytes(60))

  def create_trophies(self, user, *, title="Fixture game", states=(True, False, True), set_id=_SET):
    path = self.hdd / "home" / user / "trophy" / set_id
    path.mkdir(parents=True)
    (path / "TROPCONF.SFM").write_bytes(_config(title, set_id))
    (path / "TROPUSR.DAT").write_bytes(_progress(states))
    for item in range(3):
      (path / f"TROP{item:03d}.PNG").write_bytes(_SMALL_PNG)
    return path

  def set_shortcut(self, app, arguments, steam_account=41):
    path = self.home / f".local/share/Steam/userdata/{steam_account}/config/shortcuts.vdf"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(_vdf(_APP_ID, f'"{app.as_posix()}"', arguments))
    return path

  def load(self, steam_id=_STEAM_USER, app_id=_APP_ID):
    return load_rpcs3_shortcut_trophies(str(app_id), steam_id, home=self.home)

  def test_native_rpc_can_verify_title_and_load_rows_before_artwork(self):
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()

    def read(**options):
      return asyncio.run(plugin.get_rpcs3_shortcut_trophies({
        "appid": str(_APP_ID), "steamId64": _STEAM_USER, **options,
      }))

    with patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True):
      full = read(expectedTitleId=_SERIAL)
      self.assertEqual(full["status"], "ready")
      self.assertIn("iconUrl", full["trophies"][0])
      self.assertEqual(read(includeArtwork=False), full)
      with patch.object(rpcs3_trophies, "_trophy_icons", side_effect=AssertionError("Unexpected trophy artwork read")):
        quick = read(expectedTitleId=_SERIAL, includeArtwork=False)
        self.assertEqual(quick, {**full, "trophies": [
          {key: value for key, value in row.items() if key != "iconUrl"} for row in full["trophies"]
        ]})
        self.assertEqual(read(expectedTitleId=_OTHER_SERIAL), {"status": "unmatched"})
        self.assertEqual(read(expectedTitleId=_SERIAL.lower()), {"status": "unavailable"})
        self.assertEqual(read(expectedTitleId=None), {"status": "unavailable"})

  def test_toast_setup_targets_the_verified_per_game_config(self):
    general = self.config / "config.yml"
    general.write_text("Miscellaneous:\n  Show trophy popups: false\n", encoding="utf-8")
    custom = self.config / "custom_configs" / f"config_{_SERIAL}.yml"
    custom.parent.mkdir()
    custom.write_text("Miscellaneous:\n  Show trophy popups: true\n", encoding="utf-8")
    edits = []
    result = load_rpcs3_shortcut_trophies(str(_APP_ID), _STEAM_USER, home=self.home,
                                         configure_popup=lambda path, kind: edits.append((path, kind)) or "ready")
    self.assertEqual(result, {"status": "ready"})
    self.assertEqual(edits, [(custom, "rpcs3")])

  def test_toast_requires_popups_disabled_and_watches_progress_revisions(self):
    def toast(revision=""):
      return load_rpcs3_shortcut_trophies(str(_APP_ID), _STEAM_USER, home=self.home, toast_revision=revision)

    self.assertEqual(toast(), {"status": "disabled"})
    (self.config / "config.yml").write_text("Miscellaneous:\n  Show trophy popups: false\n", encoding="utf-8")
    first = toast()
    self.assertEqual(first["status"], "ready")
    self.assertEqual(first["achievements"][1], {
      "id": f"{_SET}:1", "title": "Hidden Trophy", "grade": "gold", "unlocked": False,
    })
    self.assertNotIn("iconUrl", first["achievements"][0])
    self.assertEqual(toast(first["revision"]), {"status": "unchanged"})
    (self.trophies / "TROPUSR.DAT").write_bytes(_progress((True, True, True), timestamp=_UNLOCKED_AT + 20))
    with patch.object(rpcs3_trophies.time, "time", return_value=_UNLOCKED_AT + 21):
      changed = toast(first["revision"])
    self.assertEqual(changed["source"], first["source"])
    self.assertNotEqual(changed["revision"], first["revision"])
    self.assertEqual(changed["achievements"][1]["title"], "Secret trophy")
    self.assertTrue(changed["achievements"][1]["iconUrl"].startswith("data:image/png;base64,"))

    custom = self.config / "custom_configs" / f"config_{_SERIAL}.yml"
    custom.parent.mkdir()
    custom.write_text("Miscellaneous:\n  Show trophy popups: true\n", encoding="utf-8")
    self.assertEqual(toast(changed["revision"]), {"status": "disabled"})
    custom.write_text("Miscellaneous:\n  Show trophy popups: *popup\n", encoding="utf-8")
    self.assertEqual(toast(), {"status": "unavailable"})

  def load_iso(self, steam_id=_STEAM_USER):
    with patch.object(rpcs3_trophies, "_SYSTEM_PYTHON", Path(sys.executable)):
      return self.load(steam_id=steam_id)

  def test_optical_shortcut_identity_is_independent_of_title_and_trophy_initialization(self):
    self.set_shortcut(self.app, '--no-gui "/dev/sr0"')
    app_id = str(_APP_ID)
    get_target = rpcs3_trophies.get_rpcs3_optical_shortcut_target
    load_identity = rpcs3_trophies.load_rpcs3_optical_shortcut_identity
    self.assertEqual(get_target(app_id, _STEAM_USER, home=self.home), "/dev/sr0")
    self.assertIsNone(get_target(app_id, _OTHER_USER, home=self.home))
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "needs-disc-match"})

    # Mock the transport between the backend and helper, then use the real parser.
    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    disc = _disc_iso(serial=_OTHER_SERIAL, sets=(_OTHER_SET,), title="Disc Title")
    image = helper["_Image"](io.BytesIO(disc), len(disc))
    sfo, sets, _ = helper["_metadata"](image, Path("/dev/sr0"), self.home, self.config, optical=True)
    with patch.object(rpcs3_trophies, "_iso_metadata", return_value={"sfo": sfo, "sets": sets}) as read:
      result = load_identity(app_id, _STEAM_USER, home=self.home)
      read.assert_called_once_with(Path("/dev/sr0"), self.home.resolve(), self.config.resolve(), optical=True)
    identity = {"title": "Disc Title", "serial": _OTHER_SERIAL, "setId": _OTHER_SET}
    self.assertEqual(result, {"status": "matched", "identity": identity})

    def load_saved(steam_user=_STEAM_USER):
      return load_rpcs3_shortcut_trophies(app_id, steam_user, home=self.home, saved_disc_identity=identity)

    with patch.object(rpcs3_trophies, "open_optical_device", side_effect=AssertionError("saved matches must not touch the drive")):
      self.assertEqual(load_saved(), {"status": "unavailable", "reason": "needs-initialization"})
      self.create_trophies("00000001", set_id=_OTHER_SET, states=(True, False, False))
      self.create_trophies("00000002", set_id=_OTHER_SET, states=(False, True, False))
      self.assertEqual(load_saved()["setId"], _OTHER_SET)
      self.assertEqual([row["unlocked"] for row in load_saved()["trophies"]], [True, False, False])
      self.gui_settings.write_text("[Users]\nactive_user=00000002\n", encoding="utf-8")
      self.assertEqual([row["unlocked"] for row in load_saved()["trophies"]], [False, True, False])
      self.assertEqual(load_saved(_OTHER_USER), {"status": "unmatched"})

      # An edited shortcut to a regular game must follow that game's real identity.
      self.set_shortcut(self.app, f'"{self.game.as_posix()}"')
      self.create_trophies("00000002", set_id=_SET)
      self.assertEqual(load_saved()["setId"], _SET)

  def test_optical_shortcut_accepts_rpcs3_game_id_argument_but_uses_disc_identity(self):
    app_id = str(_APP_ID)
    get_target = rpcs3_trophies.get_rpcs3_optical_shortcut_target
    shortcut = self.set_shortcut(self.app, "")
    shortcut.write_bytes(_vdf(
      _APP_ID, f'"{self.app.as_posix()}" /dev/sr0', "--no-gui %RPCS3_GAMEID%:BLES01039",
    ))
    self.assertEqual(get_target(app_id, _STEAM_USER, home=self.home), "/dev/sr0")
    with patch.object(rpcs3_trophies, "_iso_metadata", return_value={
      "sfo": _sfo(_OTHER_SERIAL, TITLE="Disc game"), "sets": [_OTHER_SET],
    }):
      result = rpcs3_trophies.load_rpcs3_optical_shortcut_identity(app_id, _STEAM_USER, home=self.home)
    self.assertEqual(result, {
      "status": "matched", "identity": {"serial": _OTHER_SERIAL, "setId": _OTHER_SET, "title": "Disc game"},
    })

    for tail in ("other-game.iso", "%RPCS3_GAMEID%:bad", "%RPCS3_GAMEID%:BLES01039 %RPCS3_GAMEID%:BCES01141"):
      with self.subTest(tail=tail):
        self.set_shortcut(self.app, f"/dev/sr0 --no-gui {tail}")
        self.assertIsNone(get_target(app_id, _STEAM_USER, home=self.home))

  def test_file_shortcut_uses_verified_media_with_an_appended_game_id_argument(self):
    shortcut = self.set_shortcut(self.app, "")
    target = f'"{self.app.as_posix()}" "{self.game.parent.as_posix()}"'
    for hint in ("%RPCS3_GAMEID%:", "%%RPCS3_GAMEID%%:"):
      with self.subTest(hint=hint):
        shortcut.write_bytes(_vdf(_APP_ID, target, f'"--no-gui" "{hint}{_OTHER_SERIAL}"'))
        result = self.load()
        self.assertEqual(("ready", _SET), (result.get("status"), result.get("setId")))
        info = rpcs3_trophies.load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)
        self.assertEqual(_SERIAL, info["titleId"])
        self.assertIsNone(rpcs3_trophies.get_rpcs3_optical_shortcut_target(
          str(_APP_ID), _STEAM_USER, home=self.home))

    shortcut.write_bytes(_vdf(_APP_ID, target, f'"different.iso"'))
    self.assertEqual({"status": "unmatched"}, self.load())

  def test_optical_shortcut_accepts_escaped_game_id_argument(self):
    shortcut = self.set_shortcut(self.app, "")
    shortcut.write_bytes(_vdf(
      _APP_ID, f'"{self.app.as_posix()}" /dev/sr0', f'"--no-gui" "%%RPCS3_GAMEID%%:{_SERIAL}"',
    ))
    self.assertEqual(rpcs3_trophies.get_rpcs3_optical_shortcut_target(
      str(_APP_ID), _STEAM_USER, home=self.home), "/dev/sr0")

  def test_disc_match_accepts_the_steam_lsfg_wrapper_and_probes_the_verified_drive(self):
    app_id = str(_APP_ID)
    row = self.set_shortcut(self.app, "")
    target = f'"{self.app.as_posix()}" /dev/sr0'
    for prefix in ("", "~/lsfg ", f'"{(self.home / "lsfg").as_posix()}" ',
                   "~/.local/bin/lsfg-vk-experimental "):
      with self.subTest(prefix=prefix):
        row.write_bytes(_vdf(_APP_ID, target, f"{prefix}%command% --no-gui"))
        shortcut = disc_matches.get_disc_shortcut(app_id, _STEAM_USER, home=self.home)
        self.assertIsNotNone(shortcut)
        self.assertEqual("rpcs3", shortcut.provider)
        self.assertIsNone(disc_matches.get_disc_shortcut(app_id, _OTHER_USER, home=self.home))
        with patch.object(rpcs3_trophies, "_iso_metadata", return_value={
          "sfo": _sfo(_OTHER_SERIAL, TITLE="Verified disc"), "sets": [_OTHER_SET],
        }) as probe:
          self.assertEqual({"identity": {"serial": _OTHER_SERIAL, "setId": _OTHER_SET, "title": "Verified disc"}},
                           disc_matches.probe_disc(shortcut, home=self.home))
          probe.assert_called_once_with(Path("/dev/sr0"), self.home.resolve(), self.config.resolve(), optical=True)

  def test_wrapped_launch_options_still_require_one_verified_rpc_s3_target(self):
    row = self.set_shortcut(self.app, "")
    target = f'"{self.app.as_posix()}" /dev/sr0'
    for options in ("~/other-wrapper %command%", "~/lsfg %command% %command%",
                    '~/lsfg "%command%" --no-gui', "~/lsfg %command% /dev/sr1",
                    "~/lsfg %command% -- ; echo alternate", "~/lsfg --no-gui"):
      with self.subTest(options=options):
        row.write_bytes(_vdf(_APP_ID, target, options))
        self.assertIsNone(disc_matches.get_disc_shortcut(str(_APP_ID), _STEAM_USER, home=self.home))

  def test_documented_cli_profile_and_guest_arguments_use_the_explicit_emulator_user(self):
    self.create_trophies("00000002", states=(False, True, False))
    target = f'"{self.game.as_posix()}"'
    for option in ("--user-id 00000002", "--user-id=00000002"):
      with self.subTest(option=option):
        self.set_shortcut(self.app, f'--no-gui {option} {target} -- --user-id 00000001 "guest argument"')
        result = self.load()
        self.assertEqual("ready", result.get("status"))
        self.assertEqual([False, True, False], [row["unlocked"] for row in result["trophies"]])

    for option in ("--user-id 00000003", "--user-id=00000000", "--user-id 00000002 --user-id=00000001"):
      with self.subTest(option=option):
        self.set_shortcut(self.app, f'--no-gui {option} {target}')
        self.assertNotEqual("ready", self.load()["status"])

  def test_emudeck_desktop_shortcut_uses_the_verified_rpcs3_game(self):
    launcher = self.home / "Emulation/tools/launchers/rpcs3.sh"
    launcher.parent.mkdir(parents=True)
    launcher.touch()
    desktop = self.home / "Example game.desktop"
    target = self.game / "USRDIR/eboot.bin"
    (self.game / "USRDIR/EBOOT.BIN").rename(target)
    verified = f'Exec="{self.app.as_posix()}" --no-gui "{target.as_posix()}"'
    desktop.write_text(f"[Desktop Entry]\nType=Application\n{verified}\n", encoding="utf-8")
    self.set_shortcut(launcher, f'"{desktop.as_posix()}"')
    self.assertEqual("ready", self.load()["status"])
    self.assertEqual(_SERIAL, load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)["titleId"])

    for replacement in (f"{verified} ; echo wrong", f"{verified}\n{verified}",
                        f'Exec=other-emulator "{target.as_posix()}"',
                        f'Exec="{launcher.as_posix()}" "{desktop.as_posix()}"'):
      with self.subTest(command=replacement):
        desktop.write_text(f"[Desktop Entry]\nType=Application\n{replacement}\n", encoding="utf-8")
        self.assertNotEqual("ready", self.load()["status"])

  def test_emudeck_desktop_shortcut_edit_invalidates_an_in_flight_read(self):
    launcher = self.home / "Emulation/tools/launchers/rpcs3.sh"
    launcher.parent.mkdir(parents=True)
    launcher.touch()
    desktop = self.home / "Editable.desktop"
    desktop.write_text(f'[Desktop Entry]\nExec="{self.app.as_posix()}" "{self.game.as_posix()}"\n', encoding="utf-8")
    self.set_shortcut(launcher, f'"{desktop.as_posix()}"')

    def change_target(*args):
      desktop.write_text(f'[Desktop Entry]\nExec="{self.app.as_posix()}" "{self.home.as_posix()}"\n', encoding="utf-8")
      return {}

    with patch.object(rpcs3_trophies, "_trophy_icons", side_effect=change_target) as read:
      self.assertEqual({"status": "unavailable"}, self.load())
      read.assert_called_once()

  def test_public_emudeck_mount_layout_is_available_to_each_reader(self):
    class LocalPath(PurePosixPath):
      def resolve(self, *, strict=False):
        return self

    home = LocalPath("/home/deck")
    accepted = (home / "a.iso", LocalPath("/run/media/deck/Storage/a.iso"),
                LocalPath("/run/media/mmcblk0p1/Emulation/a.iso"))
    rejected = (LocalPath("/run/media/other/Storage/a.iso"), LocalPath("/run/media/mmcblk0p1-backup/a.iso"),
                LocalPath("/run/media/mmcblk0p1/../other/a.iso"), LocalPath("/dev/sr0"))
    helpers = rpcs3_trophies._ISO_HELPER.parent
    readers = (rpcs3_trophies._user_path, runpy.run_path(str(helpers / "ac-xenia"))["_local_path"])
    for reader in readers:
      with patch.dict(reader.__globals__, {"Path": LocalPath}):
        for path in accepted:
          with self.subTest(reader=reader.__name__, path=path):
            self.assertEqual(path, reader(path, home))
        for path in rejected:
          with self.subTest(reader=reader.__name__, path=path), self.assertRaises(ValueError):
            reader(path, home)
    for helper in ("ac-rpcs3-iso", "ac-rpcs3-artwork"):
      check = runpy.run_path(str(helpers / helper))["is_local_emulator_storage"]
      self.assertTrue(all(check(path, home) for path in accepted))
      self.assertFalse(any(check(path, home) for path in rejected))

  def test_optical_source_rejects_non_optical_paths_and_shortcut_edits(self):
    self.set_shortcut(self.app, "/dev/sda")
    load_identity = rpcs3_trophies.load_rpcs3_optical_shortcut_identity
    with patch.object(rpcs3_trophies, "_iso_metadata", side_effect=AssertionError("not a disc reader")):
      self.assertEqual(load_identity(str(_APP_ID), _STEAM_USER, home=self.home), {"status": "unmatched"})
    self.set_shortcut(self.app, "/dev/sr0")

    def change_shortcut(*args, **kwargs):
      self.set_shortcut(self.app, "/dev/sr1")
      return {"sfo": _sfo(_SERIAL, TITLE="Fixture disc"), "sets": [_SET]}

    with patch.object(rpcs3_trophies, "_iso_metadata", side_effect=change_shortcut):
      self.assertEqual(load_identity(str(_APP_ID), _STEAM_USER, home=self.home), {"status": "unavailable", "reason": "shortcut-changed"})
    with patch.object(rpcs3_trophies, "_iso_metadata", return_value={
      "sfo": _sfo(_SERIAL, TITLE="Fixture disc"), "sets": [_SET, _SET],
    }):
      self.assertEqual(load_identity(str(_APP_ID), _STEAM_USER, home=self.home), {
        "status": "unavailable", "reason": "ps3-trophy-set-unavailable",
      })

  def test_optical_collection_saves_each_verified_set_and_keeps_account_ownership(self):
    self.set_shortcut(self.app, "/dev/sr0")
    self.create_trophies("00000001", title="Second title", set_id=_OTHER_SET, states=(False, True, False))
    shortcut = disc_matches.get_disc_shortcut(str(_APP_ID), _STEAM_USER, home=self.home)
    with patch.object(rpcs3_trophies, "_iso_metadata", return_value={
      "sfo": _sfo(_SERIAL, TITLE="Fixture collection"), "sets": [_OTHER_SET, _SET],
    }):
      result = disc_matches.probe_disc(shortcut, home=self.home)
    expected = {"serial": _SERIAL, "title": "Fixture collection", "setIds": [_SET, _OTHER_SET]}
    self.assertEqual({"identity": expected}, result)

    store = disc_matches.DiscMatchStore(self.home / "saved-discs.json")
    proof = store.offer(shortcut, result["identity"])
    self.assertTrue(store.save(shortcut, proof))
    self.assertEqual(expected, store.read(shortcut))
    with patch.object(rpcs3_trophies, "open_optical_device", side_effect=AssertionError("saved data must not open the drive")):
      restored = load_rpcs3_shortcut_trophies(
        str(_APP_ID), _STEAM_USER, home=self.home, saved_disc_identity=store.read(shortcut),
      )
    self.assertEqual("ready", restored["status"])
    self.assertEqual([_SET, _OTHER_SET], [item["setId"] for item in restored["sets"]])
    self.assertIsNone(disc_matches.match_identity("rpcs3", {**expected, "setIds": [_SET, _SET]}))
    self.assertIsNone(disc_matches.match_identity("rpcs3", {**expected, "setId": _SET}))

  def test_optical_probe_preserves_drive_permission_failure(self):
    import errno

    self.set_shortcut(self.app, "/dev/sr0")
    with (patch.object(rpcs3_trophies, "_SYSTEM_PYTHON", Path(sys.executable)),
          patch.object(rpcs3_trophies, "open_optical_device", side_effect=PermissionError(errno.EACCES, "test"))):
      result = rpcs3_trophies.load_rpcs3_optical_shortcut_identity(str(_APP_ID), _STEAM_USER, home=self.home)
    self.assertEqual(result, {"status": "unavailable", "reason": "drive-access-denied"})

  def test_optical_device_accepts_only_explicit_linux_drive_nodes(self):
    self.assertEqual(optical_device.optical_device_path("/dev/sr0"), Path("/dev/sr0"))
    for name in ("/dev/cdrom", "/dev/sda", "/dev/loop0", "/dev/../dev/sr0", "/dev/sr0/extra"):
      self.assertIsNone(optical_device.optical_device_path(name))
    with self.assertRaises(ValueError):
      optical_device.open_optical_device(self.app)

  @unittest.skipUnless(sys.platform.startswith("linux"), "Encrypted disc reads need libcrypto.")
  def test_encrypted_optical_disc_verifies_local_keys_against_media(self):
    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    disc = _disc_iso(title="Encrypted optical disc", encrypted=True)
    path = Path("/dev/sr0")
    redump = self.config / "data/redump"
    redump.mkdir(parents=True)
    (redump / "wrong.dkey").write_bytes(bytes(16))

    def read():
      image = helper["_Image"](io.BytesIO(disc), len(disc))
      return helper["_metadata"](image, path, self.home, self.config, optical=True)

    with self.assertRaises(ValueError):
      read()
    (redump / "edition-name-does-not-match-drive.key").write_bytes(bytes(range(16)))
    sfo, sets, _ = read()
    self.assertEqual(rpcs3_trophies._parse_game_sfo(sfo)["TITLE"], "Encrypted optical disc")
    self.assertEqual(sets, [_SET])

  def test_encrypted_optical_disc_reaches_match_beyond_old_scan_limit(self):
    from contextlib import nullcontext
    from types import SimpleNamespace

    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    metadata = helper["_metadata"]
    globals_ = metadata.__globals__
    disc = _disc_iso(title="Large collection fixture", encrypted=True)
    redump = self.config / "data/redump"
    redump.mkdir(parents=True)
    matched = redump / "edition-after-old-limit.dkey"
    correct = bytes(range(16))

    def entries(_directory):
      def candidates():
        yield SimpleNamespace(path=redump / "ignored.txt")
        for entry in range(4095):
          yield SimpleNamespace(path=redump / f"{entry}.dkey")
        yield SimpleNamespace(path=matched)
      return nullcontext(candidates())

    class FixtureCipher:
      def transform(self, data, candidate, iv):
        if candidate != correct:
          return data
        sector = int.from_bytes(iv, "big")
        magic = {33: b"\xdc\xa2M\0", 35: b"SCE\0"}[sector]
        return magic + data[len(magic):]

    def read(probe):
      image = helper["_Image"](io.BytesIO(disc), len(disc))
      return metadata(image, Path("/dev/sr0"), self.home, self.config, optical=True, probe=probe)

    with (patch.object(globals_["os"], "scandir", side_effect=entries),
          patch.dict(globals_, {
            "_Cipher": FixtureCipher,
            "_read_key": lambda path, _home: correct if path == matched else bytes(16),
          })):
      old_probe = {}
      with patch.dict(globals_, {"_MAX_KEY_DIRECTORY_ENTRIES": 4096}):
        with self.assertRaisesRegex(ValueError, "ps3-disc-boot-unverified"):
          read(old_probe)
      self.assertEqual(4095, old_probe["candidatesTried"])
      self.assertTrue(old_probe["candidateScanLimitReached"])

      new_probe = {}
      sfo, sets, _ = read(new_probe)
      self.assertEqual("Large collection fixture", rpcs3_trophies._parse_game_sfo(sfo)["TITLE"])
      self.assertEqual([_SET], sets)
      self.assertEqual(4097, new_probe["candidateEntriesScanned"])
      self.assertFalse(new_probe["candidateScanLimitReached"])

  def test_optical_scan_leaves_entries_beyond_bound_unopened(self):
    from contextlib import nullcontext
    from types import SimpleNamespace

    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    read_candidates = helper["_local_optical_keys"]
    globals_ = read_candidates.__globals__
    redump = self.config / "data/redump"
    redump.mkdir(parents=True)
    paths = [redump / f"{entry}.dkey" for entry in range(4)]
    probe = {}
    with (patch.object(globals_["os"], "scandir", return_value=nullcontext(
            iter(SimpleNamespace(path=path) for path in paths)
          )),
          patch.dict(globals_, {"_MAX_KEY_DIRECTORY_ENTRIES": 3, "_read_key": lambda path, _home: path})):
      self.assertEqual(paths[:3], list(read_candidates(self.home, self.config, probe)))
    self.assertEqual(3, probe["candidateEntriesScanned"])
    self.assertTrue(probe["candidateScanLimitReached"])


  def test_optical_probe_distinguishes_invalid_trophy_pack_from_a_failed_key(self):
    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    disc = bytearray(_disc_iso(title="Readable game with bad trophy data"))
    disc[33 * _ISO_SECTOR : 33 * _ISO_SECTOR + 4] = b"BAD!"
    image = helper["_Image"](io.BytesIO(disc), len(disc))

    with self.assertRaisesRegex(ValueError, "ps3-disc-trophy-pack-unverified"):
      helper["_metadata"](image, Path("/dev/sr0"), self.home, self.config, optical=True)

  def test_optical_probe_distinguishes_boot_and_metadata_failures(self):
    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    disc = bytearray(_disc_iso())
    disc[32 * _ISO_SECTOR : 32 * _ISO_SECTOR + 4] = b"BAD!"
    image = helper["_Image"](io.BytesIO(disc), len(disc))
    with self.assertRaisesRegex(ValueError, "ps3-disc-sfo-unverified"):
      helper["_metadata"](image, Path("/dev/sr0"), self.home, self.config, optical=True)

    disc = bytearray(_disc_iso(encrypted=True))
    image = helper["_Image"](io.BytesIO(disc), len(disc))
    globals_ = helper["_metadata"].__globals__
    # A rejected candidate leaves the fixture bytes unchanged.
    class NoDecrypt:
      def transform(self, data, *args):
        return data

    with patch.dict(globals_, {"_Cipher": NoDecrypt, "_local_optical_keys": lambda *_: (key for key in (bytes(16),))}):
      with self.assertRaisesRegex(ValueError, "ps3-disc-boot-unverified"):
        helper["_metadata"](image, Path("/dev/sr0"), self.home, self.config, optical=True)

  def test_optical_boot_diagnostic_reaches_log_without_changing_rpc_result(self):
    from contextlib import nullcontext, redirect_stdout
    import os

    self.set_shortcut(self.app, "/dev/sr0")
    helper = runpy.run_path(str(rpcs3_trophies._ISO_HELPER))
    disc = _disc_iso(encrypted=True)
    output = io.StringIO()
    redump = self.config / "data/redump"
    redump.mkdir(parents=True)
    (redump / "wrong.dkey").write_bytes(bytes(16))

    class RejectedCandidate:
      def transform(self, data, *_args):
        return data

    with (patch.object(sys, "argv", ["ac-rpcs3-iso", "/dev/sr0", str(self.home), str(self.config), "--optical-fd=3"]),
          patch.dict(helper["_main"].__globals__, {
            "_stable_optical": lambda _fd: nullcontext((io.BytesIO(disc), len(disc))),
            "_Cipher": RejectedCandidate,
          }),
          redirect_stdout(output)):
      self.assertEqual(1, helper["_main"]())

    response = json.loads(output.getvalue())
    self.assertEqual("ps3-disc-boot-unverified", response["reason"])
    expected_probe = {
      "phase": "metadata-header", "isoTree": "iso9660",
      "bootSector": 35, "bootFileBytes": 16, "sfoSector": 32, "directBootHeader": "unrecognized",
      "encryptedRegionCount": 1, "bootSectorEncrypted": True, "sfoSectorEncrypted": False,
      "candidatesTried": 1, "bootRegionStartSector": 33, "bootRegionEndSectorExclusive": 36,
      "bootHeaderVerified": False, "sfoHeaderVerified": False, "directSfoHeaderValid": True,
      "candidateEntriesScanned": 1, "candidateScanLimitReached": False,
    }
    self.assertEqual(expected_probe, response["probe"])

    response["probe"].update(drivePath="/private/fixture", rawBootBytes="private bytes", candidateName="private candidate")
    logs = self.home / "logs"
    logs.mkdir()
    module = load_main_module(self.home / "settings", logs)
    plugin = module.Plugin()
    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(rpcs3_trophies, "_SYSTEM_PYTHON", Path(sys.executable)),
          patch.object(rpcs3_trophies, "open_optical_device", side_effect=lambda _path: os.open(os.devnull, os.O_RDONLY)),
          patch.object(rpcs3_trophies.subprocess, "run", return_value=rpcs3_trophies.subprocess.CompletedProcess(
            [], 1, stdout=json.dumps(response).encode("utf-8")
          ))):
      result = asyncio.run(plugin.optical_disc_match({
        "appId": str(_APP_ID), "operation": "probe", "steamId64": _STEAM_USER,
      }))
    self.assertEqual({"status": "unavailable", "reason": "ps3-disc-boot-unverified", "saved": None}, result)
    entries = module.LOG_FILE_PATH.read_text(encoding="utf-8").splitlines()
    diagnostics = [json.loads(line.split("Optical disc probe result ", 1)[1])
                   for line in entries if "Optical disc probe result " in line]
    self.assertEqual(1, len(diagnostics))
    self.assertEqual(expected_probe, diagnostics[0]["ps3BootProbe"])
    self.assertEqual("ps3-disc-boot-unverified", diagnostics[0]["reason"])
    self.assertNotIn(_STEAM_USER, entries[-1])


  def test_game_info_reads_disc_metadata_and_prefers_valid_existing_artwork(self):
    self.gui_settings.unlink()
    (self.game / "PARAM.SFO").write_bytes(_sfo(_SERIAL, TITLE="Fixture game", APP_VER="01.03", VERSION="01.00"))
    (self.game / "PIC1.PNG").write_bytes(_trophy_png())
    with patch.object(rpcs3_trophies, "_selected_user", side_effect=AssertionError("trophy profile must not be read")):
      result = load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)
    self.assertEqual({k: v for k, v in result.items() if k != "artwork"}, {
      "status": "ready", "appId": _APP_ID, "titleId": _SERIAL, "title": "Fixture game",
      "version": "01.03", "media": "Extracted disc", "artworkType": "background",
    })
    self.assertTrue(result["artwork"].startswith("data:image/png;base64,"))
    (self.game / "PIC1.PNG").write_bytes(b"not an image")
    (self.game / "ICON0.PNG").write_bytes(_trophy_png())
    self.assertEqual(load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)["artworkType"], "icon")
    self.assertEqual(load_rpcs3_shortcut_game_info(str(_APP_ID), _OTHER_USER, home=self.home), {"status": "unmatched"})

  def test_game_info_reads_direct_iso_with_multiple_packs_without_trophy_profile(self):
    iso = self.home / "Fixture game.iso"
    # Use a compact real PNG, within this fixture's one artwork sector.
    artwork = _trophy_png(side=1)
    iso.write_bytes(_disc_iso(title="PS3 Disc Fixture", sets=(_SET, _OTHER_SET), artwork=artwork))
    self.set_shortcut(self.app, f'--no-gui "{iso.as_posix()}"')
    self.gui_settings.unlink()
    with patch.object(rpcs3_trophies, "_SYSTEM_PYTHON", Path(sys.executable)):
      result = load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)
    self.assertEqual(result["status"], "ready")
    self.assertEqual(result["title"], "PS3 Disc Fixture")
    self.assertEqual(result["titleId"], _SERIAL)
    self.assertEqual(result["media"], "Disc image")
    self.assertEqual(result["artworkType"], "icon")

  def test_game_info_verifies_installed_game_serial(self):
    installed = self.hdd / "game" / _SERIAL
    self.create_game(installed)
    self.set_shortcut(self.app, f"--no-gui %RPCS3_GAMEID%:{_SERIAL}")
    self.assertEqual(load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home), {
      "status": "ready", "appId": _APP_ID, "titleId": _SERIAL, "media": "Installed game",
    })
    (installed / "PARAM.SFO").write_bytes(_sfo(_OTHER_SERIAL))
    self.assertEqual(load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home), {"status": "unmatched"})

  def test_direct_iso_uses_the_exact_pack_and_selected_rpcs3_profile(self):
    iso = self.game.parent.with_name("A different filename.ISO")
    iso.write_bytes(_disc_iso(sets=(_OTHER_SET,)))
    self.create_trophies("00000001", states=(False, True, False), set_id=_OTHER_SET)
    self.create_trophies("00000002", states=(True, False, False), set_id=_OTHER_SET)
    self.set_shortcut(self.app, f'--no-gui "{iso.as_posix()}"')

    first = self.load_iso()
    self.assertEqual((first["status"], first["setId"]), ("ready", _OTHER_SET))
    self.assertEqual([row["unlocked"] for row in first["trophies"]], [False, True, False])
    self.assertEqual(self.load_iso(_OTHER_USER), {"status": "unmatched"})
    self.gui_settings.write_text("[Users]\nactive_user=00000002\n", encoding="utf-8")
    second = self.load_iso()
    self.assertEqual((second["status"], second["setId"]), ("ready", _OTHER_SET))
    self.assertEqual([row["unlocked"] for row in second["trophies"]], [True, False, False])

  def test_direct_iso_rechecks_replaced_media_at_the_same_shortcut_path(self):
    iso = self.game.parent.with_suffix(".iso")
    iso.write_bytes(_disc_iso())
    self.set_shortcut(self.app, f'"{iso.as_posix()}"')
    self.assertEqual(self.load_iso().get("setId"), _SET)
    iso.write_bytes(_disc_iso(serial=_OTHER_SERIAL, sets=(_OTHER_SET,)))
    self.assertEqual(self.load_iso(), {"status": "unavailable", "reason": "needs-initialization"})
    self.create_trophies("00000001", set_id=_OTHER_SET)
    self.assertEqual(self.load_iso().get("setId"), _OTHER_SET)

  def test_registered_iso_checks_the_rpcs3_registry_path_and_serial(self):
    iso = self.game.parent.with_name("Registered Disc.iso")
    iso.write_bytes(_disc_iso())
    registry = self.config / "games.yml"
    registry.write_text(f"{_SERIAL}: {json.dumps(iso.as_posix())}\n", encoding="utf-8")
    self.set_shortcut(self.app, f'--no-gui "%RPCS3_GAMEID%:{_SERIAL}"')
    self.assertEqual(self.load_iso().get("setId"), _SET)

    iso.write_bytes(_disc_iso(serial=_OTHER_SERIAL))
    self.assertEqual(self.load_iso(), {"status": "unmatched"})

  def test_iso_collection_requires_complete_profile_data_and_rejects_invalid_media(self):
    iso = self.game.parent.with_suffix(".iso")
    self.set_shortcut(self.app, f'"{iso.as_posix()}"')
    iso.write_bytes(_disc_iso(sets=(_SET, _OTHER_SET)))
    self.assertEqual(self.load_iso(), {"status": "unavailable", "reason": "needs-collection-initialization"})
    self.create_trophies("00000001", title="Second game", set_id=_OTHER_SET)
    self.assertEqual([_SET, _OTHER_SET], [item["setId"] for item in self.load_iso()["sets"]])

    malformed = bytearray(_disc_iso())
    root_extent = 16 * _ISO_SECTOR + 158
    malformed[root_extent:root_extent + 8] = _iso_number(1000, 4)
    iso.write_bytes(malformed)
    result = self.load_iso()
    self.assertIn(result["status"], {"unmatched", "unavailable"})
    self.assertNotIn("trophies", result)

  @unittest.skipUnless(sys.platform.startswith("linux"), "Encrypted ISO reads use the SteamOS libcrypto runtime.")
  def test_redump_iso_verifies_encrypted_pack_using_its_local_disc_key(self):
    iso = self.game.parent.with_suffix(".iso")
    iso.write_bytes(_disc_iso(encrypted=True))
    key = iso.with_suffix(".dkey")
    self.set_shortcut(self.app, f'"{iso.as_posix()}"')
    self.assertIn(self.load_iso()["status"], {"unmatched", "unavailable"})
    key.write_text(bytes(range(16)).hex() + "\n", encoding="ascii")
    self.assertEqual(self.load_iso().get("setId"), _SET)
    key.write_text(bytes(16).hex() + "\n", encoding="ascii")
    self.assertIn(self.load_iso()["status"], {"unmatched", "unavailable"})

  def test_extracts_metadata_unlocks_dates_and_icons_without_writing_trophies(self):
    before = {path.name: path.read_bytes() for path in self.trophies.iterdir()}
    result = self.load()
    self.assertEqual(result["status"], "ready")
    self.assertEqual(result["setId"], _SET)
    self.assertEqual(result["title"], "Fixture game")
    unlocked, hidden, revealed = result["trophies"]
    self.assertEqual(unlocked, {
      "id": 0, "title": "Platinum trophy", "description": "Earn every trophy", "grade": "platinum",
      "hidden": False, "unlocked": True, "unlockedAt": _UNLOCKED_AT,
      "iconUrl": "data:image/png;base64," + base64.b64encode(_SMALL_PNG).decode(),
    })
    self.assertEqual(hidden, {
      "id": 1, "title": "Hidden Trophy", "description": "", "grade": "gold", "hidden": True, "unlocked": False,
    })
    reveal = load_rpcs3_shortcut_trophies(str(_APP_ID), _STEAM_USER, home=self.home, include_hidden_details=True)
    self.assertEqual(reveal["trophies"][1], {**hidden, "iconUrl": unlocked["iconUrl"],
                                          "hiddenDetails": {"title": "Secret trophy", "description": "Hidden detail"}})
    self.assertEqual((revealed["title"], revealed["description"], revealed["hidden"]), ("Revealed trophy", "Visible secret", True))
    self.assertEqual(before, {path.name: path.read_bytes() for path in self.trophies.iterdir()})

  def test_frozen_decky_without_elementtree_loads_backend_and_uses_local_python(self):
    expected = self.load()
    self.assertEqual(expected["status"], "ready")
    original_import = builtins.__import__

    def without_elementtree(name, *args, **kwargs):
      if name == "xml.etree" or name.startswith("xml.etree."):
        raise ModuleNotFoundError("No module named 'xml.etree'", name="xml.etree")
      return original_import(name, *args, **kwargs)

    spec = importlib.util.spec_from_file_location("backend.rpcs3_trophies_frozen_test", rpcs3_trophies.__file__)
    self.assertIsNotNone(spec)
    frozen = importlib.util.module_from_spec(spec)
    with patch("builtins.__import__", side_effect=without_elementtree):
      spec.loader.exec_module(frozen)
      args = (str(_APP_ID), _STEAM_USER)
      with patch.object(frozen, "_SYSTEM_PYTHON", Path(sys.executable)):
        self.assertEqual(frozen.load_rpcs3_shortcut_trophies(*args, home=self.home), expected)
        (self.trophies / "TROPCONF.SFM").write_bytes(b"<unclosed>")
        self.assertEqual(frozen.load_rpcs3_shortcut_trophies(*args, home=self.home), {"status": "unavailable", "reason": "trophy-config-invalid"})

      (self.trophies / "TROPCONF.SFM").write_bytes(_config())
      with patch.object(frozen, "_SYSTEM_PYTHON", self.home / "missing-python"):
        self.assertEqual(frozen.load_rpcs3_shortcut_trophies(*args, home=self.home), {"status": "unavailable", "reason": "trophy-config-parser-unavailable"})

  def test_emu_deck_launcher_supports_installed_title_id(self):
    launcher = self.home / "Emulation/tools/launchers/rpcs3.sh"
    launcher.parent.mkdir(parents=True)
    launcher.touch()
    installed = self.hdd / "game" / _SERIAL
    self.create_game(installed)
    self.set_shortcut(launcher, f'--no-gui "%RPCS3_GAMEID%:{_SERIAL}"')
    self.assertEqual(self.load()["status"], "ready")
    (installed / "PARAM.SFO").write_bytes(_sfo("NPUB00000"))
    self.assertEqual(self.load(), {"status": "unmatched"})

  def test_direct_game_directory_and_alternate_vfs_emulator_dir(self):
    (self.config / "vfs.yml").write_text(
      f"'$(EmulatorDir)': '{self.hdd.parent.as_posix()}'\n/dev_hdd0/: $(EmulatorDir)dev_hdd0/\n", encoding="utf-8",
    )
    self.set_shortcut(self.app, f'"{self.game.parent.as_posix()}"')
    self.assertEqual(self.load()["status"], "ready")
    (self.game / "USRDIR/EBOOT.BIN").unlink()
    boot_file = self.game / "USRDIR/eboot.bin"
    boot_file.touch()
    self.set_shortcut(self.app, f'"{boot_file.as_posix()}"')
    self.assertEqual(self.load()["status"], "ready")

  def test_refuses_unsupported_and_ambiguous_shortcuts(self):
    self.assertEqual(self.load(app_id=620), {"status": "unmatched"})
    ordinary = self.app.with_name("other.AppImage")
    ordinary.touch()
    self.set_shortcut(ordinary, f'"{self.game.as_posix()}"')
    self.assertEqual(self.load(), {"status": "unmatched"})
    self.set_shortcut(self.app, f'"{self.game.as_posix()}" "{self.game.parent.as_posix()}"')
    self.assertEqual(self.load(), {"status": "unmatched"})
    self.set_shortcut(self.app, f'"{self.game.as_posix()}"')

  def test_folder_collection_loads_three_sets_for_only_the_selected_profile(self):
    third_set = "NPWR10123_00"
    self.create_game(self.game, set_id=_OTHER_SET)
    self.create_game(self.game, set_id=third_set)
    self.create_trophies("00000001", title="Second title", set_id=_OTHER_SET, states=(False, True, False))
    self.create_trophies("00000002", title="Other user's set", set_id=third_set)
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "needs-collection-initialization"})
    self.create_trophies("00000001", title="Third title", set_id=third_set, states=(False, False, True))
    result = self.load()
    self.assertEqual("ready", result["status"])
    self.assertEqual([_SET, _OTHER_SET, third_set], [item["setId"] for item in result["sets"]])
    self.assertEqual([[True, False, True], [False, True, False], [False, False, True]],
                     [[row["unlocked"] for row in item["trophies"]] for item in result["sets"]])
    (self.game / "TROPDIR" / _OTHER_SET / "TROPHY.TRP").write_bytes(bytes(64))
    self.assertEqual({"status": "unmatched"}, self.load())

  def test_only_uses_the_requested_steam_account_and_selected_local_rpcs3_profile(self):
    self.assertEqual(self.load(steam_id=_OTHER_USER), {"status": "unmatched"})
    self.create_trophies("00000002", title="Second local profile", states=(False, True, False))
    self.assertEqual(self.load()["title"], "Fixture game")
    self.gui_settings.write_text("[Users]\nactive_user=00000002\n", encoding="utf-8")
    other = self.load()
    self.assertEqual(other["title"], "Second local profile")
    self.assertEqual([row["unlocked"] for row in other["trophies"]], [False, True, False])
    self.gui_settings.write_text("[Users]\nactive_user=00000003\n", encoding="utf-8")
    self.assertEqual(self.load(), {"status": "unavailable"})
    self.gui_settings.unlink()
    self.assertEqual(self.load(), {"status": "unavailable"})

  def test_provider_discovers_local_profile_names_and_supports_explicit_scope_without_loading_trophy_artwork(self):
    other = self.create_trophies("00000002", title="Other profile", states=(False, True, False))
    for path, name in ((self.trophies, "The default user"), (other, "Second player")):
      (path.parent.parent / "localusername").write_text(name, encoding="utf-8")
    shortcut = rpcs3_trophies._find_shortcut(self.home, _APP_ID, 41)
    first, second = discover_rpcs3_provider_profiles(shortcut, self.home)
    self.assertRegex(first[0], r"^[0-9a-f]{64}$")
    self.assertNotEqual(first[0], second[0])
    self.assertEqual(first[1:], ("The default user", True))
    self.assertEqual(second[1:], ("Second player", False))
    with patch.object(rpcs3_trophies, "_trophy_icons", side_effect=AssertionError("Provider stats loaded badge artwork")):
      result = load_rpcs3_shortcut_trophies(str(_APP_ID), _STEAM_USER, home=self.home,
                                           include_artwork=False, provider_profile_id=second[0])
    self.assertEqual(result["title"], "Other profile")
    self.assertEqual(result["titleId"], _SERIAL)
    self.assertEqual([row["unlocked"] for row in result["trophies"]], [False, True, False])
    self.assertTrue(all("iconUrl" not in row for row in result["trophies"]))
    native = self.load()
    self.assertEqual(native["title"], "Fixture game")
    self.assertNotIn("titleId", native)

    self.gui_settings.unlink()
    self.assertEqual([row[2] for row in discover_rpcs3_provider_profiles(shortcut, self.home)], [False, False])
    self.set_shortcut(self.app, f'--user-id=00000002 "{self.game.as_posix()}"')
    shortcut = rpcs3_trophies._find_shortcut(self.home, _APP_ID, 41)
    self.assertEqual(discover_rpcs3_provider_profiles(shortcut, self.home), [(second[0], "Second player", True)])
    self.assertEqual(load_rpcs3_shortcut_trophies(str(_APP_ID), _STEAM_USER, home=self.home,
                                               include_artwork=False, provider_profile_id=first[0]),
                     {"status": "unavailable"})

  def test_provider_game_art_prefers_icon_without_changing_native_artwork(self):
    (self.game / "PIC1.PNG").write_bytes(_trophy_png(side=1))
    (self.game / "ICON0.PNG").write_bytes(_trophy_png(side=1))
    standard = load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home)
    provider = load_rpcs3_shortcut_game_info(str(_APP_ID), _STEAM_USER, home=self.home, prefer_icon=True)
    self.assertEqual(standard["artworkType"], "background")
    self.assertEqual(provider["artworkType"], "icon")

  def test_refuses_linked_steam_and_rpcs3_user_directories(self):
    shortcut = self.set_shortcut(self.app, f'"{self.game.as_posix()}"', steam_account=42)
    target = self.home / ".local/share/Steam/userdata/41/config/shortcuts.vdf"
    target.unlink()
    try:
      target.symlink_to(shortcut)
    except OSError as error:
      self.skipTest(f"Symbolic links are unavailable: {error}")
    self.assertEqual(self.load(), {"status": "unavailable"})
    target.unlink()
    self.set_shortcut(self.app, f'"{self.game.as_posix()}"')
    user_home = self.hdd / "home"
    (user_home / "00000002").symlink_to(user_home / "00000001", target_is_directory=True)
    self.gui_settings.write_text("[Users]\nactive_user=00000002\n", encoding="utf-8")
    self.assertEqual(self.load(), {"status": "unavailable"})

  def test_invalid_or_mismatched_data_never_becomes_locked_progress(self):
    config = self.trophies / "TROPCONF.SFM"
    config.write_bytes(_config(set_id="NPWR00000_00"))
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "trophy-config-invalid"})
    config.write_bytes(_config().replace(
      b'<!DOCTYPE trophyconf SYSTEM "trophyconf.dtd">',
      b'<!DOCTYPE trophyconf [<!ENTITY private SYSTEM "file:///elsewhere">]>',
    ))
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "trophy-config-invalid"})

    config.unlink()
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "trophy-config-missing"})
    config.write_bytes(_config())
    progress = self.trophies / "TROPUSR.DAT"
    valid = _progress()
    invalid_state = bytearray(valid)
    state_table_offset, = struct.unpack_from(">Q", invalid_state, 0x30 + 0x20 + 0x10)
    struct.pack_into(">I", invalid_state, state_table_offset + 0x14, 2)
    different_ids = bytearray(_progress((True,)))
    row_offset, = struct.unpack_from(">Q", different_ids, 0x30 + 0x20 + 0x10)
    struct.pack_into(">I", different_ids, row_offset + 0x10, 1)
    for broken in (valid[:-1], bytes(120), bytes(invalid_state), bytes(different_ids)):
      progress.write_bytes(broken)
      self.assertEqual(self.load(), {"status": "unavailable", "reason": "trophy-progress-invalid"})
      self.assertEqual(progress.read_bytes(), broken)

    subset = _progress((True,))
    progress.write_bytes(subset)
    self.assertEqual(self.load(), {
      "status": "unavailable", "reason": "trophy-progress-incomplete",
      "progress": {"verifiedEarned": 1, "verifiedTotal": 1, "total": 3},
    })
    self.assertEqual(progress.read_bytes(), subset)
    progress.unlink()
    self.assertEqual(self.load(), {"status": "unavailable", "reason": "trophy-progress-missing"})

  def test_partial_collection_reports_verified_totals_without_native_rows(self):
    self.create_game(self.game, set_id=_OTHER_SET)
    other = self.create_trophies("00000001", title="Other game", set_id=_OTHER_SET)
    progress = _progress((True, False))
    (other / "TROPUSR.DAT").write_bytes(progress)
    self.assertEqual(self.load(), {
      "status": "unavailable", "reason": "trophy-progress-incomplete",
      "progress": {"verifiedEarned": 3, "verifiedTotal": 5, "total": 6},
    })
    self.assertEqual((other / "TROPUSR.DAT").read_bytes(), progress)

  def test_requests_resizes_only_for_visible_trophies_with_oversized_artwork(self):
    large = _trophy_png()
    self.assertGreater(len(large), 96 * 1024)
    originals = [self.trophies / f"TROP{item:03d}.PNG" for item in range(3)]
    for original in originals:
      original.write_bytes(large)

    with patch.object(rpcs3_trophies, "_resize_trophy_icons", return_value={0: _SMALL_PNG}) as resize:
      result = self.load()

    self.assertEqual(result["status"], "ready")
    visible, hidden, unavailable = result["trophies"]
    self.assertEqual(visible["iconUrl"], "data:image/png;base64," + base64.b64encode(_SMALL_PNG).decode())
    self.assertEqual(hidden["title"], "Hidden Trophy")
    self.assertNotIn("iconUrl", hidden)
    self.assertEqual(unavailable["title"], "Revealed trophy")
    self.assertNotIn("iconUrl", unavailable)
    resize.assert_called_once()
    trophy_dir, home, trophy_ids, max_bytes = resize.call_args.args
    self.assertEqual((trophy_dir, home), (self.trophies.resolve(), self.home.resolve()))
    self.assertEqual(list(trophy_ids), [0, 2])
    self.assertGreater(max_bytes, 0)
    self.assertEqual([original.read_bytes() for original in originals], [large] * 3)

  @unittest.skipUnless(sys.platform.startswith("linux"), "Artwork resizing uses the SteamOS libpng runtime.")
  def test_compacts_a_large_trophy_png_through_the_packaged_helper(self):
    try:
      ctypes.CDLL("libpng16.so.16")
    except OSError:
      self.skipTest("libpng16.so.16 is unavailable")
    large = _trophy_png()
    original = self.trophies / "TROP000.PNG"
    original.write_bytes(large)

    with patch.object(rpcs3_trophies, "_SYSTEM_PYTHON", Path(sys.executable)):
      result = self.load()

    self.assertEqual(result["status"], "ready")
    prefix = "data:image/png;base64,"
    artwork = result["trophies"][0]["iconUrl"]
    self.assertTrue(artwork.startswith(prefix))
    compact = base64.b64decode(artwork.removeprefix(prefix), validate=True)
    self.assertTrue(compact.startswith(b"\x89PNG\r\n\x1a\n"))
    self.assertLess(len(compact), len(large))
    self.assertLessEqual(len(compact), 96 * 1024)
    self.assertEqual(original.read_bytes(), large)

  def test_omits_invalid_timestamps_and_artwork(self):
    (self.trophies / "TROPUSR.DAT").write_bytes(_progress(timestamp=0))
    (self.trophies / "TROP000.PNG").write_bytes(b"not an icon")
    (self.trophies / "TROP002.PNG").write_bytes(b"x" * (96 * 1024 + 1))
    result = self.load()
    self.assertEqual(result["status"], "ready")
    self.assertTrue(result["trophies"][0]["unlocked"])
    self.assertNotIn("unlockedAt", result["trophies"][0])
    self.assertTrue(all("iconUrl" not in row for row in result["trophies"]))

  def test_decky_diagnostics_separate_launcher_storage_and_profile_failures(self):
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()
    payload = {"appid": str(_APP_ID), "steamId64": _STEAM_USER}
    target = f'"{self.game.as_posix()}"'

    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(module, "_get_current_steam_id64", return_value=_STEAM_USER),
          patch.object(module, "_log") as log):
      self.set_shortcut(self.app, f"--unknown {target}")
      self.assertEqual({"status": "unmatched"}, asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload)))
      log.assert_called_once_with("info", "RPCS3 shortcut trophy result", appId=str(_APP_ID),
                                  outcome="unmatched", stage="launcher-or-target", reason=None)
      log.reset_mock()
      self.set_shortcut(self.app, f"--user-id 00000002 {target}")
      self.assertEqual({"status": "unavailable"}, asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload)))
      log.assert_called_once_with("info", "RPCS3 shortcut trophy result", appId=str(_APP_ID),
                                  outcome="unavailable", stage="emulator-profile", reason=None)
      log.reset_mock()
      (self.config / "vfs.yml").write_text("/dev_hdd0/: /nonexistent-fixture\n", encoding="utf-8")
      self.assertEqual({"status": "unavailable"}, asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload)))
      log.assert_called_once_with("info", "RPCS3 shortcut trophy result", appId=str(_APP_ID),
                                  outcome="unavailable", stage="emulator-storage", reason=None)

  def test_running_optical_shortcut_requires_the_saved_disc_to_be_inserted(self):
    self.set_shortcut(self.app, "/dev/sr0")
    app_id = str(_APP_ID)
    shortcut = disc_matches.get_disc_shortcut(app_id, _STEAM_USER, home=self.home)
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()
    payload = {"appid": app_id, "steamId64": _STEAM_USER, "useSavedDiscMatch": True}
    running = {**payload, "verifyRunningDisc": True}
    identity = {"serial": _SERIAL, "title": "Game on disc", "setId": _SET}

    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(module, "probe_disc") as probe):
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(running)),
                       {"status": "unavailable", "reason": "needs-disc-match"})
      probe.assert_not_called()

      store = module._disc_matches
      self.assertTrue(store.save(shortcut, store.offer(shortcut, identity)))
      library = asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload))
      self.assertEqual(library["setId"], _SET)
      probe.assert_not_called()

      for inserted in ({"reason": "no-disc"},
                       {"identity": {**identity, "serial": _OTHER_SERIAL}},
                       {"identity": {**identity, "setId": _OTHER_SET}}):
        with self.subTest(inserted=inserted):
          probe.return_value = inserted
          self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(running)),
                           {"status": "unavailable", "reason": "running-disc-unverified"})

      probe.return_value = {"identity": {**identity, "title": "Different display title"}}
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(running)), library)
      probe.assert_called_with(shortcut, home=self.home)
      probe.reset_mock()
      self.assertEqual(
        asyncio.run(plugin.get_rpcs3_shortcut_trophies({**running, "steamId64": _OTHER_USER})),
        {"status": "unavailable"},
      )
      probe.assert_not_called()

      def clear_during_read(*args, **kwargs):
        store.clear(shortcut)
        return library

      with patch.object(module, "load_rpcs3_shortcut_trophies", side_effect=clear_during_read):
        self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(running)),
                         {"status": "unavailable", "reason": "running-disc-unverified"})

  def test_extracted_collection_uses_live_viewer_instead_of_saved_steam_login(self):
    game = self.home / "Emulation/rpcs3/games/Example Collection [BLES01999]/PS3_GAME"
    self.create_game(game, serial=_OTHER_SERIAL)
    self.create_game(game, serial=_OTHER_SERIAL, set_id=_OTHER_SET)
    self.create_trophies("00000001", title="Second game", set_id=_OTHER_SET)
    self.create_trophies("00000002", title="Other profile", states=(False, True, False))
    self.create_trophies("00000002", title="Other profile second game", set_id=_OTHER_SET, states=(False, False, False))
    app = self.home / "Desktop/rpcs3.AppImage"
    app.parent.mkdir()
    app.touch()
    target = f'"{app.as_posix()}" "{(game / "USRDIR/EBOOT.BIN").as_posix()}"'
    self.set_shortcut(app, "").write_bytes(_vdf(_APP_ID, target, '"--no-gui"'))
    other_shortcut = self.set_shortcut(app, "", steam_account=42)
    other_shortcut.write_bytes(_vdf(_APP_ID, target, "--user-id 00000002"))
    login = self.home / ".local/share/Steam/config/loginusers.vdf"
    login.parent.mkdir()
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()

    def load(viewer):
      return asyncio.run(plugin.get_rpcs3_shortcut_trophies({
        "appid": str(_APP_ID), "steamId64": viewer,
      }))

    with patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True):
      for most_recent in (0, 1):
        with self.subTest(most_recent=most_recent):
          login.write_text(
            f'"users"\n{{\n"{_STEAM_USER}"\n{{\n"MostRecent" "0"\n}}\n'
            f'"{_OTHER_USER}"\n{{\n"MostRecent" "{most_recent}"\n}}\n}}\n', encoding="utf-8",
          )
          self.assertEqual(module._get_current_steam_id64(self.home), _OTHER_USER if most_recent else None)
          result = load(_STEAM_USER)
          self.assertEqual(result["status"], "ready")
          self.assertEqual([item["setId"] for item in result["sets"]], [_SET, _OTHER_SET])
          self.assertEqual([[True, False, True], [True, False, True]],
                           [[row["unlocked"] for row in item["trophies"]] for item in result["sets"]])
      login.unlink()
      result = load(_OTHER_USER)
      self.assertEqual(result["status"], "ready")
      self.assertEqual([[False, True, False], [False, False, False]],
                       [[row["unlocked"] for row in item["trophies"]] for item in result["sets"]])

  def test_emulator_rpc_requires_an_owned_shortcut_and_logs_redacted_rejections(self):
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()
    app_id = str(_APP_ID)
    payload = {"appid": app_id, "steamId64": _STEAM_USER}
    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(module, "_get_current_steam_id64", side_effect=AssertionError("Saved login is not proof of ownership")),
          patch.object(module, "_log") as log):
      for provider, route, reader in (
        ("rpcs3", plugin.get_rpcs3_shortcut_trophies, "load_rpcs3_shortcut_trophies"),
        ("shadps4", plugin.get_shadps4_shortcut_trophies, "load_shadps4_shortcut_trophies"),
        ("xenia", plugin.get_xenia_shortcut_achievements, "load_xenia_shortcut_achievements"),
      ):
        with self.subTest(provider=provider), patch.object(module, reader, return_value={"status": "ready"}) as loader:
          log.reset_mock()
          self.assertEqual(asyncio.run(route({"appid": app_id, "steamId64": _OTHER_USER})), {"status": "unavailable"})
          loader.assert_not_called()
          log.assert_called_once_with("info", "Native emulator shortcut result", appId=app_id, provider=provider,
                                      resource="achievements", outcome="unavailable", stage="steam-shortcut-owner",
                                      reason="shortcut-file-missing")
          self.assertEqual(asyncio.run(route(payload)), {"status": "ready"})
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies({"appid": app_id})), {"status": "unavailable"})
      self.assertEqual(log.call_args.kwargs["reason"], "missing-steam-viewer")
      self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies({**payload, "steamId64": "bad"})), {"status": "unavailable"})
      self.assertEqual(log.call_args.kwargs["reason"], "invalid-steam-viewer")

  def test_native_shortcut_reads_discard_results_if_owned_shortcut_changes(self):
    shortcut = self.set_shortcut(self.app, f'"{self.game.as_posix()}"')
    module = load_main_module(self.home / "decky-test-settings")
    plugin = module.Plugin()
    payload = {"appid": str(_APP_ID), "steamId64": _STEAM_USER}
    with (patch.object(module.decky, "DECKY_USER_HOME", str(self.home), create=True),
          patch.object(module, "_log") as log):
      def change_during_read(*args, **kwargs):
        self.set_shortcut(self.app, f'--fullscreen "{self.game.as_posix()}"')
        return {"status": "ready"}

      with patch.object(module, "load_rpcs3_shortcut_trophies", side_effect=change_during_read):
        self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload)), {"status": "unavailable"})
      self.assertEqual((log.call_args.kwargs["stage"], log.call_args.kwargs["reason"]),
                       ("steam-shortcut-recheck", "shortcut-changed"))

      shortcut.write_bytes(b"invalid binary VDF")
      with patch.object(module, "load_rpcs3_shortcut_trophies") as loader:
        self.assertEqual(asyncio.run(plugin.get_rpcs3_shortcut_trophies(payload)), {"status": "unavailable"})
        loader.assert_not_called()
      self.assertEqual((log.call_args.kwargs["stage"], log.call_args.kwargs["reason"]),
                       ("steam-shortcut-owner", "shortcut-file-invalid"))
