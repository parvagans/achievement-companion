import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py_modules"))
from backend.milestone_files import milestone_files


class MilestoneFilesTests(unittest.TestCase):
  def test_backup_sync_and_isolation(self):
    with tempfile.TemporaryDirectory() as root:
      home = Path(root).resolve()
      account = "7" * 17
      a, b = {"seen": ["a"]}, {"seen": ["b"]}
      def run(op, history=a, device="a", viewer=account, location=home):
        return milestone_files(home, op, viewer, str(location), device * 32, history)
      backup = home / run("backup")["name"]
      self.assertEqual(run("restore", location=backup)["states"], [a])
      self.assertFalse(run("restore", location=backup, viewer="8"*17)["ok"])
      self.assertFalse(run("backup", location=home.parent)["ok"])
      self.assertFalse(run("backup", location=home/"missing")["ok"])
      self.assertEqual(run("sync")["states"], [])
      self.assertTrue(run("publish")["ok"])
      self.assertTrue(run("publish", b, "b")["ok"])
      self.assertEqual(run("sync")["states"], [b])
      self.assertEqual(run("sync", b, "b")["states"], [a])
      self.assertEqual(run("sync", viewer="8"*17)["states"], [])
      self.assertEqual(json.loads(backup.read_text())["history"], a)
      backup.write_text("{bad")
      self.assertFalse(run("restore", location=backup)["ok"])
      self.assertTrue(run("sync")["ok"])

  def test_limit_counts_identical_snapshots_too(self):
    with tempfile.TemporaryDirectory() as root:
      home = Path(root).resolve()
      viewer = "7" * 17
      history = {"seen": []}
      for device in range(17):
        self.assertTrue(milestone_files(home, "publish", viewer, root, f"{device:032x}", history)["ok"])
      self.assertFalse(milestone_files(home, "sync", viewer, root, "0" * 32, history)["ok"])
