from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from backend.steam_hardware import classify_steam_hardware


class SteamHardwareTests(unittest.TestCase):
  def classify(self, fields: dict[str, str], os_id: str = "steamos") -> dict[str, str | bool]:
    with TemporaryDirectory() as folder:
      root = Path(folder)
      dmi = root / "dmi"
      dmi.mkdir()
      os_release = root / "os-release"
      os_release.write_text(f'NAME="Fixture"\nID="{os_id}"\n', encoding="utf-8")
      for field, value in fields.items():
        (dmi / field).write_text(value, encoding="utf-8")
      return classify_steam_hardware(dmi, os_release)

  def test_valve_models_use_exact_product_or_board_matches(self):
    models = {
      "Jupiter": ("steam-deck-lcd", "handheld"),
      "Galileo": ("steam-deck-oled", "handheld"),
      "Fremont": ("steam-machine", "computer"),
    }
    for model, (kind, form_factor) in models.items():
      with self.subTest(model=model):
        expected = {"kind": kind, "formFactor": form_factor, "isSteamOS": True}
        self.assertEqual(self.classify({"sys_vendor": "Valve\n", "product_name": model}), expected)
        self.assertEqual(self.classify({"board_vendor": "Valve", "board_name": model}), expected)
    self.assertEqual(self.classify({"sys_vendor": "Vendor", "product_name": "Fremont"})["kind"], "steamos-computer")
    self.assertEqual(self.classify({"sys_vendor": "Valve", "product_name": "Fremont Pro"})["kind"], "steamos-computer")

  def test_non_valve_handheld_computer_and_fallback(self):
    self.assertEqual(self.classify({"sys_vendor": "LENOVO", "product_name": "Legion Go S"})["kind"], "steamos-handheld")
    self.assertEqual(self.classify({"chassis_type": "11", "product_name": "Custom"})["kind"], "steamos-handheld")
    self.assertEqual(self.classify({"chassis_type": "10", "product_name": "Custom"})["kind"], "steamos-computer")
    self.assertEqual(self.classify({"product_name": "ROG Ally"}, "arch")["kind"], "unknown")
    self.assertEqual(self.classify({}), {"kind": "unknown", "formFactor": "unknown", "isSteamOS": True})

  def test_denied_reads_are_unknown_without_probing_other_fields(self):
    with patch.object(Path, "read_text", side_effect=PermissionError) as read:
      self.assertEqual(classify_steam_hardware(Path("/dmi"), Path("/os-release")),
        {"kind": "unknown", "formFactor": "unknown", "isSteamOS": False})
    self.assertEqual(read.call_count, 5)


if __name__ == "__main__":
  unittest.main()
