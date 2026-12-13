"""Build read-only trophy summaries for Steam-linked local emulator profiles."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Mapping

from .disc_matches import DiscMatchStore, get_disc_shortcut
from .rpcs3_trophies import (
  discover_rpcs3_provider_profiles, load_rpcs3_shortcut_game_info, load_rpcs3_shortcut_trophies,
)
from .shadps4_trophies import (
  discover_shadps4_provider_profiles, load_shadps4_shortcut_game_info, load_shadps4_shortcut_trophies,
)
from .steam_shortcuts import _STEAM_INDIVIDUAL_ID_BASE, iter_steam_account_shortcut_rows


_PROFILE = re.compile(r"[a-f0-9]{64}")
_SET = re.compile(r"NPWR[0-9]{5}_[0-9]{2}")
_TITLE = re.compile(r"[A-Z]{4}[0-9]{5}")
_GRADES = ("platinum", "gold", "silver", "bronze")
_MAX_SHORTCUTS = 8192
_MAX_EMULATOR_SHORTCUTS = 256
_MAX_PROFILES = 64
_MAX_TROPHIES = 1024
_PNG_PREFIX = "data:image/png;base64,"
_MAX_ICON = len(_PNG_PREFIX) + ((576 * 1024 + 2) // 3) * 4
_MAX_ARTWORK = 5 * 512 * 1024


def _account_shortcuts(home: Path, account_id: int) -> dict[int, Mapping[str, Any] | None]:
  shortcuts: dict[int, Mapping[str, Any] | None] = {}
  for index, row in enumerate(iter_steam_account_shortcut_rows(home, account_id), 1):
    if index > _MAX_SHORTCUTS:
      raise ValueError("Too many Steam shortcuts.")
    app_id = row.get("appid")
    if isinstance(app_id, int) and 1 << 31 <= app_id < 1 << 32:
      shortcuts[app_id] = None if app_id in shortcuts else row
  return shortcuts


def _sets(provider: str, result: dict[str, Any]) -> dict[str, list[dict[str, Any]]]:
  if provider == "rpcs3" and result.get("status") == "ready":
    return {entry["setId"]: entry["trophies"] for entry in result.get("sets", [result])}
  if provider == "shadps4" and result.get("status") == "matched":
    groups: dict[str, list[dict[str, Any]]] = {}
    for trophy in result["trophies"]:
      groups.setdefault(trophy["setId"], []).append(trophy)
    return groups
  return {}


def _game_rows(
  provider: str, shortcuts: list[int], steam_id64: str, profile_id: str, home: Path, disc_matches: DiscMatchStore | None,
) -> list[dict[str, Any]]:
  is_ps3 = provider == "rpcs3"
  load_trophies = load_rpcs3_shortcut_trophies if is_ps3 else load_shadps4_shortcut_trophies
  artwork_left = _MAX_ARTWORK
  rows: dict[str, dict[str, Any]] = {}
  seen_sets: set[str] = set()
  for app_id in shortcuts:
    shortcut_id = str(app_id)
    result = load_trophies(shortcut_id, steam_id64, home=home, include_artwork=False, provider_profile_id=profile_id)
    identity = None
    if is_ps3 and disc_matches is not None and result.get("reason") == "needs-disc-match":
      shortcut = get_disc_shortcut(shortcut_id, steam_id64, home=home)
      if shortcut is None or shortcut.provider != "rpcs3" or (identity := disc_matches.read(shortcut)) is None:
        continue
      result = load_rpcs3_shortcut_trophies(
        shortcut_id, steam_id64, home=home, include_artwork=False, provider_profile_id=profile_id,
        saved_disc_identity=identity, expected_title_id=identity["serial"],
      )
      if get_disc_shortcut(shortcut_id, steam_id64, home=home) != shortcut or disc_matches.read(shortcut) != identity:
        continue
    verified_sets = {key: trophies for key, trophies in _sets(provider, result).items() if _SET.fullmatch(key) and trophies}
    if not verified_sets:
      continue
    sets = {key: trophies for key, trophies in verified_sets.items() if key not in seen_sets}
    serial = result.get("titleId")
    has_serial = isinstance(serial, str) and _TITLE.fullmatch(serial) is not None
    title_id = serial if has_serial else next(iter(verified_sets))
    game = rows.get(title_id)
    if not sets:
      # A duplicate may still supply a link or icon for the same verified game.
      if not has_serial or game is None or ("shortcutAppId" in game and ("iconUrl" in game or artwork_left <= 0)):
        continue
    trophies = [row for group in sets.values() for row in group]
    if (game["totalAchievements"] if game is not None else 0) + len(trophies) > _MAX_TROPHIES:
      continue

    if identity is not None:
      # The match already verifies the shortcut and title without reading the drive.
      media = {"status": "ready", "appId": app_id, "titleId": identity["serial"], "title": identity["title"]}
    elif is_ps3:
      media = load_rpcs3_shortcut_game_info(shortcut_id, steam_id64, home=home, prefer_icon=True)
    else:
      media = load_shadps4_shortcut_game_info(shortcut_id, steam_id64, home=home, provider_icon=True)
    media_matches = (has_serial and media.get("status") == "ready"
                     and media.get("appId") == app_id and media.get("titleId") == serial)
    if game is None:
      title = (media.get("title") if media_matches else None) or result.get("title")
      if not isinstance(title, str) or not title.strip():
        continue
      game = {"titleId": title_id, "title": title.strip()[:256], "unlocked": 0, "totalAchievements": 0,
              "trophyCounts": dict.fromkeys(_GRADES, 0)}
      rows[title_id] = game
    if media_matches:
      game.setdefault("shortcutAppId", str(app_id))
    seen_sets.update(sets)
    game["totalAchievements"] += len(trophies)
    for trophy in trophies:
      if trophy.get("unlocked") is True:
        game["unlocked"] += 1
        grade = trophy.get("grade")
        if grade in game["trophyCounts"]:
          game["trophyCounts"][grade] += 1

    icon = media.get("artwork")
    if ("iconUrl" not in game and isinstance(icon, str) and media_matches and icon.startswith(_PNG_PREFIX)
        and len(icon) <= min(artwork_left, _MAX_ICON)):
      game["iconUrl"] = icon
      artwork_left -= len(icon)
  return sorted(rows.values(), key=lambda row: (row["title"].casefold(), row["titleId"]))


def load_local_trophy_profile_summary(
  provider: str, steam_id64: str, profile_id: str | None = None, *, home: Path, disc_matches: DiscMatchStore | None = None,
) -> dict[str, Any]:
  if (provider not in ("rpcs3", "shadps4") or not re.fullmatch(r"[0-9]{17}", steam_id64)
      or (profile_id is not None and not _PROFILE.fullmatch(profile_id))):
    return {"status": "unavailable"}
  account_id = int(steam_id64) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account_id < (1 << 32):
    return {"status": "unavailable"}
  discover = discover_rpcs3_provider_profiles if provider == "rpcs3" else discover_shadps4_provider_profiles

  try:
    home = home.resolve(strict=True)
    shortcuts = _account_shortcuts(home, account_id)

    discovered = False
    profile_shortcuts: dict[str, list[int]] = {}
    names: dict[str, set[str]] = {}
    automatic: set[str] = set()
    matched_shortcuts = 0
    for app_id, row in sorted(shortcuts.items()):
      if row is None:
        continue
      candidates = discover(row, home)
      if candidates is None:
        continue
      discovered = True
      matched_shortcuts += 1
      if matched_shortcuts > _MAX_EMULATOR_SHORTCUTS:
        return {"status": "unavailable"}
      for identity, name, active in candidates:
        profile_shortcuts.setdefault(identity, []).append(app_id)
        aliases = names.setdefault(identity, set())
        if name:
          aliases.add(name)
        if active:
          automatic.add(identity)
      if len(profile_shortcuts) > _MAX_PROFILES:
        return {"status": "unavailable"}

    if not discovered:
      return {"status": "no-shortcuts"}
    if not profile_shortcuts:
      return {"status": "no-profile"}

    profiles = [{"id": identity, **({"name": next(iter(aliases))} if len(aliases) == 1 else {})}
                for identity, aliases in names.items()]
    if profile_id is None:
      choices = automatic if automatic else profile_shortcuts
      if len(choices) == 1:
        profile_id = next(iter(choices))
    if profile_id is None or profile_id not in profile_shortcuts:
      return {"status": "choose-profile", "profiles": profiles}

    games = _game_rows(provider, profile_shortcuts[profile_id], steam_id64, profile_id, home, disc_matches)
    if any("shortcutAppId" in game for game in games):
      current_shortcuts = _account_shortcuts(home, account_id)
      for game in games:
        shortcut_app_id = game.get("shortcutAppId")
        if shortcut_app_id is not None and current_shortcuts.get(int(shortcut_app_id)) != shortcuts.get(int(shortcut_app_id)):
          del game["shortcutAppId"]
    return {"status": "ready", "profiles": profiles, "profileId": profile_id, "games": games}
  except (OSError, ValueError, RuntimeError):
    return {"status": "unavailable"}
