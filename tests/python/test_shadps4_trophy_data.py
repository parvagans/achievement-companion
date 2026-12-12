from __future__ import annotations

import base64
import json
import os
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
import backend.ac_shadps4_trophies as shadps4
from backend.ac_shadps4_trophies import read_shadps4_file, read_shadps4_trophy_sets


_SET_ID = "NPWR12345_00"
_OTHER_SET_ID = "NPWR34567_01"


def _schema(set_id: str, trophies: str, title: str = "Local PS4 Game", groups: str = "") -> str:
  return f'''<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE trophyconf SYSTEM "trophyconf.dtd">
<trophyconf><npcommid>{set_id}</npcommid><title-name>{title}</title-name>{groups}{trophies}</trophyconf>'''


def _progress(set_id: str, trophies: str) -> str:
  return f'<?xml version="1.0"?><trophyconf><npcommid>{set_id}</npcommid>{trophies}</trophyconf>'


def _png(padding: int = 0) -> bytes:
  def chunk(kind: bytes, payload: bytes) -> bytes:
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload))

  return (
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0))
    + (chunk(b"tEXt", b"fixture\0" + b"x" * padding) if padding else b"")
    + chunk(b"IDAT", zlib.compress(b"\x00\xfb\xa2\x5d"))
    + chunk(b"IEND", b"")
  )


class ShadPs4TrophyDataTests(unittest.TestCase):
  def setUp(self) -> None:
    workspace = tempfile.TemporaryDirectory()
    self.addCleanup(workspace.cleanup)
    self.root = Path(workspace.name).resolve()
    self.trophy_root = self.root / "trophy"
    self.user_root = self.root / "home"
    self.current_user = self.user_root / "1001" / "trophy"
    self.other_user = self.user_root / "1002" / "trophy"

  def write(self, path: Path, value: str | bytes) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value.encode("utf-8") if isinstance(value, str) else value)
    return path

  def read(self, *set_ids: str, language: int | None = None) -> list[dict]:
    return read_shadps4_trophy_sets(
      trophy_root=self.trophy_root,
      user_trophy_root=self.current_user,
      set_ids=set_ids or (_SET_ID,),
      language=language,
    )

  def write_set(self, set_id: str = _SET_ID) -> None:
    trophies = '''
<trophy id="002" hidden="yes" ttype="G"><name>Secret</name><detail>Spoiler</detail></trophy>
<trophy id="000" hidden="no" ttype="P"><name>Platinum</name><detail>Earn all base trophies</detail></trophy>
<trophy id="001" hidden="no" ttype="B" gid="003"><name>Daybreak</name><detail>Finish a chapter</detail></trophy>
<trophy id="003" hidden="yes" ttype="S" gid="-1"><name>Shown after unlock</name><detail>Earned secret</detail></trophy>'''
    self.write(
      self.trophy_root / set_id / "Xml" / "TROP.XML",
      _schema(set_id, trophies, groups='<group id="003"><name>Expansion</name></group>'),
    )
    self.write(
      self.current_user / f"{set_id}.xml",
      _progress(
        set_id,
        '<trophy id="000" ttype="P"/><trophy id="001" ttype="B" gid="003" unlockstate="true" timestamp="1795000000"/>'
        '<trophy id="002" ttype="G" hidden="yes"/><trophy id="003" ttype="S" hidden="yes" unlockstate="true" timestamp="1795000100"/>',
      ),
    )
    for trophy_id in range(4):
      self.write(self.trophy_root / set_id / "Icons" / f"TROP{trophy_id:03d}.PNG", _png())

  def test_reads_the_selected_profile_and_preserves_trophy_details(self) -> None:
    self.write_set()
    self.write(
      self.other_user / f"{_SET_ID}.xml",
      _progress(
        _SET_ID,
        '<trophy id="000" unlockstate="true" timestamp="1795009999"/>'
        '<trophy id="001"/><trophy id="002" unlockstate="true"/><trophy id="003"/>',
      ),
    )
    result = self.read()[0]
    self.assertEqual((result["setId"], result["title"]), (_SET_ID, "Local PS4 Game"))
    self.assertEqual(result["groups"], [{"id": 3, "title": "Expansion"}])
    rows = {row["id"]: row for row in result["trophies"]}
    self.assertEqual(rows[0]["grade"], "platinum")
    self.assertFalse(rows[0]["unlocked"])
    self.assertTrue(rows[1]["unlocked"])
    self.assertEqual(rows[1]["unlockedAt"], 1795000000)
    self.assertEqual(rows[1]["groupId"], 3)
    self.assertEqual(rows[2]["title"], "Hidden Trophy")
    self.assertEqual(rows[2]["description"], "")
    self.assertEqual(rows[2]["hiddenDetails"], {"title": "Secret", "description": "Spoiler"})
    self.assertTrue(rows[2]["hidden"])
    self.assertEqual(base64.b64decode(rows[2]["iconUrl"].split(",")[1]), _png())
    self.assertTrue(rows[3]["unlocked"])
    self.assertEqual(rows[3]["title"], "Shown after unlock")
    for trophy_id in (0, 1, 3):
      self.assertEqual(base64.b64decode(rows[trophy_id]["iconUrl"].split(",")[1]), _png())

  def test_keeps_artwork_for_large_sets_beyond_the_old_512_kib_budget(self) -> None:
    definitions = "".join(
      f'<trophy id="{index}" ttype="B"><name>Trophy {index}</name></trophy>' for index in range(50)
    )
    progress = "".join(f'<trophy id="{index}" ttype="B"/>' for index in range(50))
    self.write(self.trophy_root / _SET_ID / "Xml" / "TROP.XML", _schema(_SET_ID, definitions))
    self.write(self.current_user / f"{_SET_ID}.xml", _progress(_SET_ID, progress))
    icon = _png(padding=12 * 1024)
    for index in range(50):
      self.write(self.trophy_root / _SET_ID / "Icons" / f"TROP{index:03d}.PNG", icon)
    rows = self.read()[0]["trophies"]
    self.assertEqual(len(rows), 50)
    self.assertTrue(all(base64.b64decode(row["iconUrl"].split(",")[1]) == icon for row in rows))

  def test_profile_summary_reads_progress_without_opening_trophy_artwork(self) -> None:
    self.write_set()
    with patch.object(shadps4, "_open_regular_path", wraps=shadps4._open_regular_path) as open_path:
      [result] = read_shadps4_trophy_sets(
        trophy_root=self.trophy_root, user_trophy_root=self.current_user, set_ids=(_SET_ID,), include_artwork=False,
      )
    self.assertFalse(any("Icons" in call.args[0].parts for call in open_path.call_args_list))
    self.assertEqual(4, len(result["trophies"]))
    self.assertSetEqual({"bronze", "silver"}, {row["grade"] for row in result["trophies"] if row["unlocked"]})
    self.assertTrue(all("iconUrl" not in row for row in result["trophies"]))

  def test_compacts_oversized_art_and_shares_budget_across_visible_trophies(self) -> None:
    count = 44
    definitions = "".join(
      f'<trophy id="{i:03d}" ttype="B"><name>Trophy {i}</name></trophy>' for i in range(count)
    )
    progress = "".join(f'<trophy id="{i:03d}" ttype="B" unlockstate="true"/>' for i in range(count))
    self.write(self.trophy_root / _SET_ID / "Xml" / "TROP.XML", _schema(_SET_ID, definitions))
    self.write(self.current_user / f"{_SET_ID}.xml", _progress(_SET_ID, progress))
    oversized = _png(padding=100 * 1024)
    under_limit = _png(padding=52 * 1024)
    small = _png()
    icons = self.trophy_root / _SET_ID / "Icons"
    for i in range(count):
      self.write(icons / f"TROP{i:03d}.PNG", oversized if i == 0 else under_limit)

    with patch.object(shadps4.sys, "platform", "win32"):
      original = self.read()[0]["trophies"]
    self.assertNotIn("iconUrl", original[0])
    self.assertNotIn("iconUrl", original[-1])

    converted = []

    def thumbnail(image: bytes, budget: int) -> bytes:
      converted.append((len(image), budget))
      return small

    with patch.object(shadps4, "_load_thumbnail_codec", return_value=thumbnail) as load_codec:
      rows = shadps4._read_trophy_sets(
        self.trophy_root, self.current_user, (_SET_ID,), None, compact_artwork=True,
      )[0]["trophies"]
    self.assertEqual(len(converted), count)
    load_codec.assert_called_once()
    self.assertTrue(all(base64.b64decode(row["iconUrl"].split(",")[1]) == small for row in rows))
    self.assertLessEqual(sum(len(small) for row in rows), shadps4._MAX_ICON_BYTES_TOTAL)

  def test_uses_the_system_reader_only_when_icons_need_compacting(self) -> None:
    self.write_set()
    icon = self.trophy_root / _SET_ID / "Icons" / "TROP001.PNG"
    with patch.object(shadps4.sys, "platform", "linux"), patch.object(
      shadps4, "_read_trophy_sets_with_system_python", side_effect=ValueError("Artwork unavailable"),
    ) as read_system:
      normal = self.read()[0]["trophies"]
      self.assertEqual(sum("iconUrl" in row for row in normal), 4)
      read_system.assert_not_called()

      self.write(icon, _png(padding=100 * 1024))
      fallback = {row["id"]: row for row in self.read()[0]["trophies"]}
      read_system.assert_called_once_with(self.trophy_root, self.current_user, (_SET_ID,), None)
      self.assertNotIn("iconUrl", fallback[1])
      self.assertTrue(fallback[1]["unlocked"])
      self.assertIn("iconUrl", fallback[0])
      self.assertIn("iconUrl", fallback[2])

  def test_slow_artwork_keeps_normal_pngs_and_trophy_data(self) -> None:
    self.write_set()
    self.write(self.trophy_root / _SET_ID / "Icons" / "TROP001.PNG", _png(padding=100 * 1024))
    with (
      patch.object(shadps4, "monotonic", side_effect=[0, 3, 3, 3, 3]),
      patch.object(shadps4, "_load_thumbnail_codec") as codec,
    ):
      rows = {row["id"]: row for row in shadps4._read_trophy_sets(
        self.trophy_root, self.current_user, (_SET_ID,), None, compact_artwork=True,
      )[0]["trophies"]}
    codec.assert_not_called()
    self.assertTrue(rows[1]["unlocked"])
    self.assertNotIn("iconUrl", rows[1])
    self.assertIn("iconUrl", rows[0])
    self.assertIn("iconUrl", rows[3])

  def test_resizes_valid_png_for_visible_and_revealable_trophies(self) -> None:
    if shadps4._load_thumbnail_codec() is None:
      self.skipTest("System libpng is unavailable.")
    self.write_set()
    oversized = _png(padding=100 * 1024)
    icons = self.trophy_root / _SET_ID / "Icons"
    for trophy_id in (1, 2):
      self.write(icons / f"TROP{trophy_id:03d}.PNG", oversized)

    rows = {row["id"]: row for row in shadps4._read_trophy_sets(
      self.trophy_root, self.current_user, (_SET_ID,), None, compact_artwork=True,
    )[0]["trophies"]}
    resized = base64.b64decode(rows[1]["iconUrl"].split(",")[1])
    self.assertTrue(shadps4._png_is_valid(resized))
    self.assertLess(len(resized), shadps4._MAX_ICON_BYTES)
    self.assertEqual(struct.unpack_from(">II", resized, 16), (1, 1))
    self.assertTrue(shadps4._png_is_valid(base64.b64decode(rows[2]["iconUrl"].split(",")[1])))

  def test_reads_all_trophies_from_eight_full_verified_sets(self) -> None:
    set_ids = tuple(f"NPWR{10000 + i}_00" for i in range(8))
    definitions = "".join(
      f'<trophy id="{i:03d}" ttype="B"><name>Trophy {i}</name></trophy>' for i in range(128)
    )
    progress = "".join(
      f'<trophy id="{i:03d}" unlockstate="{str(i % 2 == 0).lower()}"/>' for i in range(128)
    )
    for set_id in set_ids:
      self.write(self.trophy_root / set_id / "Xml" / "TROP.XML", _schema(set_id, definitions))
      self.write(self.current_user / f"{set_id}.xml", _progress(set_id, progress))

    sets = self.read(*set_ids)
    self.assertEqual([entry["setId"] for entry in sets], list(set_ids))
    self.assertTrue(all(len(entry["trophies"]) == 128 for entry in sets))
    self.assertEqual(sum(row["unlocked"] for entry in sets for row in entry["trophies"]), 512)

  def test_reads_multiple_sets_without_merging_their_ids(self) -> None:
    self.write_set()
    self.write_set(_OTHER_SET_ID)
    results = self.read(_SET_ID, _OTHER_SET_ID)
    self.assertEqual([row["setId"] for row in results], [_SET_ID, _OTHER_SET_ID])
    self.assertEqual([len(row["trophies"]) for row in results], [4, 4])

  def test_uses_localized_schema_with_fallback_to_verified_default(self) -> None:
    self.write_set()
    xml_dir = self.trophy_root / _SET_ID / "Xml"
    source = (xml_dir / "TROP.XML").read_text(encoding="utf-8")
    self.write(
      xml_dir / "TROP_02.XML",
      source.replace("Local PS4 Game", "Jeu PS4 local").replace('hidden="yes"', ""),
    )
    localized = self.read(language=2)[0]
    self.assertEqual(localized["title"], "Jeu PS4 local")
    secret = next(row for row in localized["trophies"] if row["id"] == 2)
    self.assertTrue(secret["hidden"])
    self.assertIn("iconUrl", secret)
    self.assertEqual(self.read(language=7)[0]["title"], "Local PS4 Game")

  def test_missing_progress_never_uses_the_other_profile_or_shared_xml(self) -> None:
    self.write_set()
    progress = self.current_user / f"{_SET_ID}.xml"
    self.write(self.other_user / progress.name, progress.read_bytes())
    self.write(self.trophy_root / _SET_ID / "Xml" / "TROPCONF.XML", progress.read_bytes())
    progress.unlink()
    with self.assertRaises(FileNotFoundError):
      self.read()
    self.write_set()
    with self.assertRaises(FileNotFoundError):
      self.read(_SET_ID, _OTHER_SET_ID)

  def test_rejects_wrong_set_incomplete_rows_invalid_flags_and_xml_entities(self) -> None:
    self.write_set()
    progress = self.current_user / f"{_SET_ID}.xml"
    original = progress.read_text(encoding="utf-8")
    cases = (
      original.replace(_SET_ID, _OTHER_SET_ID),
      original.replace('<trophy id="000" ttype="P"/>', ''),
      original.replace('id="000"', 'id="001"'),
      original.replace('unlockstate="true"', 'unlockstate="garbage"'),
      original.replace("?><trophyconf>", '?><!DOCTYPE trophyconf [<!ENTITY x SYSTEM "secret">]><trophyconf>'),
      original[:-4],
    )
    for text in cases:
      with self.subTest(text=text):
        self.write(progress, text)
        with self.assertRaises(ValueError):
          self.read()

  def test_ignores_bad_png_and_prioritizes_earned_art_within_budget(self) -> None:
    self.write_set()
    icons = self.trophy_root / _SET_ID / "Icons"
    good_png = _png()
    self.write(icons / "TROP001.PNG", good_png[:-1])
    # Run the compaction reader in this process so it uses the fixture's budget.
    # A Linux subprocess would reload the module with the production budget.
    with patch.object(shadps4, "_MAX_ICON_BYTES_TOTAL", len(good_png)):
      sets = shadps4._read_trophy_sets(self.trophy_root, self.current_user, (_SET_ID,), None, compact_artwork=True)
    rows = {row["id"]: row for row in sets[0]["trophies"]}
    self.assertNotIn("iconUrl", rows[0])
    self.assertNotIn("iconUrl", rows[1])
    self.assertNotIn("iconUrl", rows[2])
    self.assertIn("iconUrl", rows[3])
    self.assertTrue(rows[1]["unlocked"])

  def test_refuses_oversized_files_and_path_shaped_ids(self) -> None:
    self.write_set()
    with self.assertRaises(ValueError):
      self.read(_SET_ID, "../../choose-another-user")
    with self.assertRaises(ValueError):
      self.read(_SET_ID, _SET_ID)
    with self.assertRaises(ValueError):
      read_shadps4_file(self.current_user / f"{_SET_ID}.xml", 5)

  @unittest.skipIf(os.name == "nt", "POSIX symlinks and FIFOs")
  def test_refuses_links_non_regular_files_and_unexpected_copy(self) -> None:
    safe = self.write(self.root / "safe", "private fixture")
    fifo = self.root / "pipe"
    os.mkfifo(fifo)
    with self.assertRaises(ValueError):
      read_shadps4_file(fifo, 100)
    symlink = self.root / "alias"
    symlink.symlink_to(safe)
    with self.assertRaises(ValueError):
      read_shadps4_file(symlink, 100)
    os.link(safe, self.root / "hardlink")
    with self.assertRaises(ValueError):
      read_shadps4_file(safe, 100)

  def test_system_python_process_reads_the_same_fixture(self) -> None:
    self.write_set()
    args = [
      sys.executable, "-I", "-B", shadps4.__file__, str(self.trophy_root),
      str(self.current_user), "-", _SET_ID,
    ]
    result = subprocess.run(args, check=True, capture_output=True, timeout=4)
    self.assertEqual(json.loads(result.stdout), self.read())
    (self.current_user / f"{_SET_ID}.xml").unlink()
    result = subprocess.run(args, check=False, capture_output=True, timeout=4)
    self.assertEqual(result.returncode, 2)
    self.assertEqual(result.stdout, b"")


if __name__ == "__main__":
  unittest.main()
