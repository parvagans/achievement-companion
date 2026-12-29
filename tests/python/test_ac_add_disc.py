from importlib import import_module
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import _test_support  # noqa: F401
from backend import disc_matches, ra_hash, rpcs3_trophies

disc = import_module("backend.ac-add-disc")
VIEWER = "76561197960265769"
DRIVE = "/dev/sr1"
PS3 = {"serial": "BLUS30443", "title": "Disc Title", "setIds": ["NPWR01234_00", "NPWR04321_00"]}


class AddDiscTests(unittest.TestCase):
  def setUp(self):
    temp = tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.home = Path(temp.name).resolve()
    self.store = disc_matches.DiscMatchStore(self.home / "matches.json")
    drives = patch.object(disc, "_drives", return_value=["/dev/sr0", DRIVE])
    drives.start()
    self.addCleanup(drives.stop)
    self.exe = self.home / "Emulation/tools/launchers"
    self.exe.mkdir(parents=True)
    for name in ("pcsx2-qt.sh", "rpcs3.sh"):
      path = self.exe / name
      path.write_text("#!/bin/sh\n")
      path.chmod(0o755)

  def read(self, **args):
    return disc.prepare(self.home, dict({"operation": "read", "viewer": VIEWER, "drive": DRIVE, "system": "ps2"}, **args), self.store)

  def test_list_and_reject_unlisted_targets(self):
    with patch.object(ra_hash, "read_ps2_disc") as probe:
      self.assertEqual(self.read(operation="list")["drives"], ["/dev/sr0", DRIVE])
      for invalid in [dict(viewer="0"), dict(system="ps4"), dict(drive="/dev/sda"), dict(drive="/dev/sr9")]:
        self.assertEqual(self.read(**invalid)["status"], "unavailable")
      probe.assert_not_called()

  def test_ps2_disc_change_and_launch(self):
    with patch.object(ra_hash, "read_ps2_disc", side_effect=[{"romHash": letter * 32} for letter in "aab"]):
      first = self.read()
      self.assertEqual(first["revision"], self.read()["revision"])
      self.assertNotEqual(first["revision"], self.read()["revision"])
      core = first["cores"][0]
      self.assertIn("-disc /dev/sr1", core["options"])
      self.assertEqual(ra_hash.parse_pcsx2_optical_target({"exe": '"' + core["exe"] + '"', "LaunchOptions": core["options"]}), Path(DRIVE))

  def test_ps3_preserves_collection_identity_and_recognizes_existing_game(self):
    with patch.object(rpcs3_trophies, "read_ps3_disc", return_value={"identity": PS3}) as read:
      plan = self.read(system="ps3")
      self.assertEqual(plan["identity"], PS3)
      read.assert_called_once_with(Path(DRIVE), self.home, self.home / ".config/rpcs3")
      key = disc_matches.DiscShortcut(VIEWER, "3397000123", "rpcs3", "fingerprint")
      self.assertTrue(self.store.save(key, self.store.offer(key, PS3)))
      with patch.object(disc, "iter_steam_account_shortcut_rows", return_value=[{"appid": 3397000123, "LaunchOptions": DRIVE}]), \
           patch.object(disc, "get_disc_shortcut", return_value=key):
        self.assertEqual(self.read(system="ps3"), {"status": "duplicate", "appId": 3397000123})

  def test_missing_emulator_and_drive_errors(self):
    with patch.object(disc, "_launchers", return_value=iter(())):
      self.assertEqual(self.read()["status"], "emulator-unavailable")
    with patch.object(ra_hash, "read_ps2_disc", return_value={"reason": "drive-busy"}):
      self.assertEqual(self.read()["reason"], "drive-busy")
