"""Classify the host using only non-identifying public model information."""

from functools import lru_cache
from pathlib import Path
from typing import TypedDict
import re
import sys


class SteamHardware(TypedDict):
  kind: str
  formFactor: str
  isSteamOS: bool


_VALVE_MODELS = {
  "jupiter": ("steam-deck-lcd", "handheld"),
  "galileo": ("steam-deck-oled", "handheld"),
  "fremont": ("steam-machine", "computer"),
}
_VALVE_VENDORS = {"valve", "valve corporation", "valve software"}
_HANDHELD_MODELS = re.compile(
  r"\b(?:rog (?:xbox )?ally|legion go|msi claw|ayaneo|onexplayer|zotac zone)\b",
  re.IGNORECASE,
)
_GENERIC_VALUES = {"", "unknown", "none", "default string", "system product name", "to be filled by o.e.m."}


def _read_model_field(path: Path) -> str:
  try:
    return path.read_text(encoding="utf-8", errors="replace").strip().casefold()
  except OSError:
    return ""


def classify_steam_hardware(dmi: Path, os_release: Path) -> SteamHardware:
  os_id = re.search(r'^id=["\']?([a-z0-9_-]+)["\']?\s*$', _read_model_field(os_release), re.MULTILINE)
  is_steamos = os_id is not None and os_id[1] == "steamos"
  board_vendor = _read_model_field(dmi / "board_vendor")
  system_vendor = _read_model_field(dmi / "sys_vendor")
  board = _read_model_field(dmi / "board_name")
  product = _read_model_field(dmi / "product_name")

  if {board_vendor, system_vendor} & _VALVE_VENDORS:
    for model in (product, board):
      if model in _VALVE_MODELS:
        kind, form_factor = _VALVE_MODELS[model]
        return {"kind": kind, "formFactor": form_factor, "isSteamOS": is_steamos}

  if is_steamos:
    chassis_type = _read_model_field(dmi / "chassis_type")
    if chassis_type == "11" or _HANDHELD_MODELS.search(f"{system_vendor} {product} {board}"):
      return {"kind": "steamos-handheld", "formFactor": "handheld", "isSteamOS": True}
    if {product, board} - _GENERIC_VALUES:
      return {"kind": "steamos-computer", "formFactor": "computer", "isSteamOS": True}

  return {"kind": "unknown", "formFactor": "unknown", "isSteamOS": is_steamos}


@lru_cache(maxsize=1)
def get_steam_hardware() -> SteamHardware:
  if sys.platform != "linux":
    return {"kind": "unknown", "formFactor": "unknown", "isSteamOS": False}
  return classify_steam_hardware(Path("/sys/class/dmi/id"), Path("/etc/os-release"))
