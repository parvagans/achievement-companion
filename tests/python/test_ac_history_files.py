import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py_modules"))
from backend.ac_history_files import history_file


class HistoryTests(unittest.TestCase):
  def test_backup(self):
    with tempfile.TemporaryDirectory() as folder:
      root = Path(folder)
      user = "76561198000000000"
      def run(action, pos=0, text=""):
        return history_file(root, action, user, pos, text)
      self.assertFalse(history_file(root, "begin", "../", 0, "")["ok"])
      self.assertTrue(run("begin")["ok"])
      self.assertFalse(run("append", 0, '[{"viewer":"other"}]')["ok"])
      line = json.dumps([{"viewer": user, "game": "Łódź"}], ensure_ascii=False)
      size = run("append", 0, line)["offset"]
      self.assertFalse(run("append", 0, line)["ok"])
      self.assertTrue(run("finish", size)["ok"])
      self.assertTrue(run("begin")["ok"])
      self.assertEqual(run("read")["payload"], line + "\n")
      self.assertEqual(run("read", size)["payload"], "")
      self.assertTrue(run("delete")["ok"])
      self.assertFalse(run("read")["ok"])
