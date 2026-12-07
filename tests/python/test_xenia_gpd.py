"""Synthetic records for the layout published by Xenia Canary."""

import base64
import importlib.util
import struct
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch


def _load_parser():
  here = Path(__file__).resolve()
  candidates = [here.with_name("ac-xenia-gpd.py"), here.parents[2] / "bin" / "ac-xenia-gpd.py"]
  path = next(path for path in candidates if path.is_file())
  spec = importlib.util.spec_from_file_location("ac_xenia_gpd", path)
  module = importlib.util.module_from_spec(spec)
  spec.loader.exec_module(module)
  return module


_parser = _load_parser()
parse_gpd = _parser.parse_gpd
parse_gpd_game_info = _parser.parse_gpd_game_info
TITLE_ID = "4D5307E6"
FILETIME = 116444736000000000 + 1735689600 * 10_000_000


def _text(*parts):
  return ("\0".join(parts) + "\0").encode("utf-16-be")


def _achievement(achievement_id, *, flags, image=1, time=0):
  header = struct.pack(">IIIIIQ", 28, achievement_id, image, 25, flags, time)
  return header + _text("Example 🎮", "Earned details", "Locked hint")


def _container(rows, *, spare_entries=3, spare_free=2):
  capacity = spare_entries + len(rows)
  header = struct.pack(">4sIIIII", b"XDBF", 0x10000, capacity, len(rows), spare_free, 0)
  records = bytearray()
  payload = bytearray()
  for section, entry_id, content in rows:
    records.extend(struct.pack(">HQII", section, entry_id, len(payload), len(content)))
    payload.extend(content)
  return bytes(header + records + bytes(spare_entries * 18 + spare_free * 8) + payload)


def _png(padding=0):
  def chunk(kind, payload):
    data = kind + payload
    return struct.pack(">I", len(payload)) + data + struct.pack(">I", zlib.crc32(data))

  return (
    b"\x89PNG\r\n\x1a\n"
    + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 6, 0, 0, 0))
    + chunk(b"IDAT", zlib.compress(b"\x00\xFF\x00\x00\xFF"))
    + (chunk(b"tEXt", b"Comment\0" + b"A" * padding) if padding else b"")
    + chunk(b"IEND", b"")
  )


class GpdTest(unittest.TestCase):
  def test_decodes_progress_title_and_art(self):
    art = _png()
    data = _container([
      (1, 1, _achievement(1, flags=0x20008, time=FILETIME)),
      (1, 2, _achievement(2, flags=0x8)),
      (1, 0x100000000, bytes(16)),
      (2, 1, art),
      (5, 0x8000, _text("Xenia title Å")),
    ])
    result = parse_gpd(data, expected_title_id=TITLE_ID)
    earned, locked = result["achievements"]
    self.assertEqual(result["title"], "Xenia title Å")
    self.assertEqual(earned["title"], "Example 🎮")
    self.assertEqual(earned["description"], "Earned details")
    self.assertEqual(earned["gamerscore"], 25)
    self.assertTrue(earned["unlocked"])
    self.assertEqual(earned["unlockedAt"], 1735689600)
    self.assertEqual(earned["iconUrl"], "data:image/png;base64," + base64.b64encode(art).decode("ascii"))
    self.assertEqual(locked["description"], "Locked hint")
    self.assertFalse(locked["unlocked"])
    self.assertNotIn("unlockedAt", locked)

  def test_title_art_uses_the_dashboard_id_and_needs_no_unlock(self):
    art = _png()
    data = _container([(2, 1, art), (2, 0x8000, art), (5, 0x8000, _text("Title from profile"))])
    self.assertEqual(parse_gpd_game_info(data, expected_title_id=TITLE_ID), {
      "title": "Title from profile",
      "artwork": "data:image/png;base64," + base64.b64encode(art).decode("ascii"),
      "artworkType": "icon",
    })
    self.assertEqual(parse_gpd_game_info(_container([(2, 1, art)]), expected_title_id=TITLE_ID), {})

  def test_discards_invalid_title_art_and_does_not_read_dashboard_gpd(self):
    data = _container([(2, 0x8000, b"bad icon"), (5, 0x8000, _text("Game"))])
    self.assertEqual(parse_gpd_game_info(data, expected_title_id=TITLE_ID), {"title": "Game"})
    dashboard = _container([(4, int(TITLE_ID, 16), bytes(40)), (2, 0x8000, _png())])
    with self.assertRaises(ValueError):
      parse_gpd_game_info(dashboard, expected_title_id=TITLE_ID)

  def test_locked_secret_hides_art_and_text_but_reports_points(self):
    data = _container([
      (1, 1, _achievement(1, flags=0, time=FILETIME)),
      (1, 2, _achievement(2, flags=0x20000, time=FILETIME)),
      (2, 1, _png()),
    ])
    result = parse_gpd(data, expected_title_id=TITLE_ID)
    secret, earned = result["achievements"]
    self.assertEqual(result["title"], TITLE_ID)
    self.assertEqual(secret["title"], "Secret Achievement")
    self.assertEqual(secret["description"], "")
    self.assertEqual(secret["gamerscore"], 25)
    self.assertTrue(secret["hidden"])
    self.assertNotIn("iconUrl", secret)
    self.assertNotIn("unlockedAt", secret)
    self.assertNotIn("hiddenDetails", secret)
    revealed = parse_gpd(data, expected_title_id=TITLE_ID, include_hidden_details=True)["achievements"][0]
    self.assertEqual(revealed["hiddenDetails"], {"title": "Example 🎮", "description": "Locked hint"})
    self.assertNotIn("iconUrl", revealed)
    self.assertEqual(earned["title"], "Example 🎮")
    self.assertIn("iconUrl", earned)

  def test_rejects_truncated_table_and_payload(self):
    data = _container([(1, 1, _achievement(1, flags=0))])
    for truncated in (data[:14], data[:60], data[:-1]):
      with self.subTest(size=len(truncated)), self.assertRaises(ValueError):
        parse_gpd(truncated, expected_title_id=TITLE_ID)

  def test_rejects_malformed_records_and_dashboard(self):
    rows_with_errors = [
      [(1, 1, _achievement(2, flags=0))],
      [(1, 1, _achievement(1, flags=0)[:-2])],
      [(1, 1, _achievement(1, flags=0)), (1, 1, _achievement(1, flags=0))],
      [(4, int(TITLE_ID, 16), bytes(40))],
    ]
    for rows in rows_with_errors:
      with self.subTest(rows=len(rows)), self.assertRaises(ValueError):
        parse_gpd(_container(rows), expected_title_id=TITLE_ID)

  def test_ignores_corrupt_art_without_losing_progress(self):
    art = _png()
    data = _container([(1, 1, _achievement(1, flags=0x20000)), (2, 1, art[:-1] + b"\0")])
    row, = parse_gpd(data, expected_title_id=TITLE_ID)["achievements"]
    self.assertTrue(row["unlocked"])
    self.assertNotIn("iconUrl", row)

  def test_large_profile_and_embedded_icons_all_fit_after_compaction(self):
    for padding in (52 * 1024, 100 * 1024):
      for profile_count in (0, 22, 44):
        with self.subTest(padding=padding, profile_count=profile_count):
          art = _png(padding=padding)
          records = [(1, i, _achievement(i, flags=0x8, image=i)) for i in range(1, 45)]
          records += [(2, i, art) for i in range(1, profile_count + 1)]
          data = _container(records)
          small = _png()
          requested = []

          def read_missing(image_ids):
            requested.append(image_ids)
            return dict.fromkeys(image_ids, memoryview(art))

          def thumbnail(image, budget):
            self.assertEqual(image, art)
            self.assertGreater(len(image), budget)
            self.assertLessEqual(len(small), budget)
            return small

          with patch.object(_parser, "_load_thumbnail_codec", return_value=thumbnail) as load_codec:
            rows = parse_gpd(data, expected_title_id=TITLE_ID, read_missing_icons=read_missing)["achievements"]

          load_codec.assert_called_once()
          self.assertEqual(len(rows), 44)
          self.assertEqual(requested, [set(range(profile_count + 1, 45))] if profile_count != 44 else [])
          artwork = [base64.b64decode(row["iconUrl"].split(",")[1]) for row in rows]
          self.assertEqual(artwork, [small] * 44)
          self.assertLessEqual(sum(map(len, artwork)), _parser._MAX_ALL_ICON_BYTES)

  def test_prefers_valid_profile_art_and_preserves_trophies_without_the_codec(self):
    small = _png()
    duplicate = _png(padding=100)
    large = _png(padding=100 * 1024)
    records = _container([
      (1, 1, _achievement(1, flags=0x8, image=1)),
      (1, 2, _achievement(2, flags=0x20008, image=2)),
      (1, 3, _achievement(3, flags=0, image=3)),
      (2, 1, small),
      (2, 2, large),
      (2, 3, large),
    ])

    def read_missing(ids):
      self.assertEqual(ids, {2})
      return {1: memoryview(duplicate), 2: memoryview(duplicate), 3: memoryview(duplicate)}

    with patch.object(_parser, "_load_thumbnail_codec", return_value=None):
      first, second, secret = parse_gpd(
        records, expected_title_id=TITLE_ID, read_missing_icons=read_missing,
      )["achievements"]
    self.assertEqual(base64.b64decode(first["iconUrl"].split(",")[1]), small)
    self.assertEqual(base64.b64decode(second["iconUrl"].split(",")[1]), duplicate)
    self.assertTrue(second["unlocked"])
    self.assertEqual(second["gamerscore"], 25)
    self.assertNotIn("iconUrl", secret)

  def test_empty_valid_title_and_invalid_requested_identity(self):
    data = _container([])
    self.assertEqual(parse_gpd(data, expected_title_id=TITLE_ID), {"title": TITLE_ID, "achievements": []})
    with self.assertRaises(ValueError):
      parse_gpd(data, expected_title_id="00000000")


if __name__ == "__main__":
  unittest.main()
