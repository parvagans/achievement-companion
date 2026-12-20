"""Read GOG achievements already synchronized by Heroic for Steam shortcuts."""

from __future__ import annotations

import json
import os
import re
import shlex
import stat
from datetime import datetime
from pathlib import Path
from typing import Any, Mapping
from urllib.parse import parse_qs, urlsplit

from .http import ProviderRequestError, request_json
from .tls import get_backend_http_ssl_context
from .steam_shortcuts import _STEAM_INDIVIDUAL_ID_BASE, iter_steam_account_shortcut_rows, load_steam_account_shortcut

_FLATPAK = "com.heroicgameslauncher.hgl"
_PRODUCT_ID = re.compile(r"[1-9][0-9]{0,19}")
_ACHIEVEMENT_ID = re.compile(r"[1-9][0-9]{0,31}")
_PROFILE = "gog_store/config.json"
_CACHE = "store_cache/gog_achievements.json"
_LIBRARY = "store_cache/gog_library.json"
_MAX_ACHIEVEMENTS = 4096


def _shortcut_identity(shortcut: Mapping[str, Any]) -> tuple[str, bool] | None:
  exe = shortcut.get("exe", shortcut.get("Exe"))
  options = shortcut.get("LaunchOptions", shortcut.get("launchoptions", ""))
  if not isinstance(exe, str) or not isinstance(options, str) or len(exe) + len(options) > 16384:
    return None
  try:
    command = shlex.split(f"{exe} {options}")
    launchers = [arg for arg in command if arg.startswith("heroic://")]
    if not command or len(launchers) != 1:
      return None
    target = Path(command[0]).name
    flatpak = target in ("flatpak", "flatpak-spawn") and _FLATPAK in command
    if not flatpak and not re.fullmatch(r"heroic(?:-games-launcher|-.*\.appimage|\.appimage)?", target, re.IGNORECASE):
      return None
    url = urlsplit(launchers[0])
    if url.netloc != "launch" or url.fragment:
      return None
    if url.path in ("", "/"):
      query = parse_qs(url.query, keep_blank_values=True, max_num_fields=64)
      if query.get("runner") != ["gog"] or len(ids := query.get("appName", [])) != 1:
        return None
      product_id = ids[0]
    else:
      path = re.fullmatch(r"/gog/([1-9][0-9]{0,19})/?", url.path)
      if path is None or url.query:
        return None
      product_id = path[1]
    return (product_id, flatpak) if _PRODUCT_ID.fullmatch(product_id) else None
  except ValueError:
    return None


def _heroic_root(home: Path, flatpak: bool) -> Path:
  config = home / ".var/app" / _FLATPAK / "config" if flatpak else home / ".config"
  return config / "heroic"


def _read_store(path: Path, limit: int) -> dict[str, Any]:
  # Decky's backend can run with elevated privileges. Read only the expected
  # regular files inside the selected Heroic installation.
  flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0)
  try:
    if path.resolve(strict=True) != path:
      return {}
    before = path.stat(follow_symlinks=False)
    with os.fdopen(os.open(path, flags), "rb") as stream:
      info = os.fstat(stream.fileno())
      if (not stat.S_ISREG(info.st_mode) or info.st_size > limit
          or (before.st_dev, before.st_ino) != (info.st_dev, info.st_ino)):
        return {}
      raw = stream.read(limit + 1)
      current = path.stat(follow_symlinks=False)
      if (len(raw) != info.st_size or (current.st_dev, current.st_ino, current.st_mtime_ns, current.st_ctime_ns)
          != (before.st_dev, before.st_ino, before.st_mtime_ns, before.st_ctime_ns)
          or path.resolve(strict=True) != path):
        return {}
    data = json.loads(raw)
    return data if isinstance(data, dict) else {}
  except (OSError, ValueError, RuntimeError):
    return {}


def _read_account(root: Path) -> tuple[str, dict[str, Any]] | None:
  config = _read_store(root / _PROFILE, 256 * 1024)
  user = config.get("userData")
  if config.get("isLoggedIn") is not True or not isinstance(user, dict):
    return None
  account_id = user.get("galaxyUserId", user.get("id"))
  if not isinstance(account_id, str) or not _PRODUCT_ID.fullmatch(account_id):
    return None
  return account_id, user


def _account_id(root: Path) -> str | None:
  account = _read_account(root)
  return account[0] if account is not None else None


def _achievement_rows(cache: Mapping[str, Any], product_id: str) -> list[dict[str, Any]] | None:
  # Heroic 2.21 uses a raw array. Later versions include the cache locale.
  rows = cache.get(product_id)
  if isinstance(rows, dict):
    rows = rows.get("achievements")
  if (not isinstance(rows, list) or len(rows) > _MAX_ACHIEVEMENTS
      or any(not isinstance(row, dict) for row in rows)):
    return None
  return rows


def _unlock_time(row: Mapping[str, Any]) -> int:
  date = row.get("date_unlocked")
  if not isinstance(date, str) or len(date) > 64:
    return 0
  try:
    timestamp = datetime.fromisoformat(date.replace("Z", "+00:00"))
    if timestamp.utcoffset() is None:
      return 0
    return max(0, min(int(timestamp.timestamp()), 0xffffffff))
  except (ValueError, OverflowError, OSError):
    return 0


def _gog_image(value: Any) -> str:
  if not isinstance(value, str) or len(value) > 2048:
    return ""
  try:
    url = urlsplit(value)
    host = url.hostname or ""
    if (url.scheme == "https" and url.netloc == host
        and (host.endswith(".gog.com") or host.endswith(".gog-statics.com"))):
      return value
  except ValueError:
    pass
  return ""


def _project_achievement(row: Mapping[str, Any]) -> dict[str, Any] | None:
  key, name, description = row.get("achievement_id"), row.get("name"), row.get("description")
  if (not isinstance(key, str) or not _ACHIEVEMENT_ID.fullmatch(key)
      or not isinstance(name, str) or not name.strip() or len(name) > 512
      or not isinstance(description, str) or len(description) > 4096 or type(row.get("visible")) is not bool):
    return None
  unlocked_at = _unlock_time(row)
  return {
    "id": key, "title": name, "description": description,
    "hidden": not row["visible"], "unlockedAt": unlocked_at,
    "image": _gog_image(row.get("image_url_unlocked" if unlocked_at else "image_url_locked")),
    "revealImage": _gog_image(row.get("image_url_unlocked")) if not row["visible"] and not unlocked_at else "",
  }


def _public_profile(user: Mapping[str, Any]) -> dict[str, str] | None:
  name = user.get("username")
  if not isinstance(name, str) or not name.strip() or len(name) > 128:
    return None
  profile = {"name": name.strip()}
  avatar = user.get("avatar")
  if isinstance(avatar, dict):
    avatar = next((url for size in ("medium", "large", "small") if (url := _gog_image(avatar.get(size)))), "")
  else:
    avatar = _gog_image(avatar)
  if avatar:
    profile["avatarUrl"] = avatar
  return profile


def load_gog_shortcut_achievements(
  app_id: str, steam_id: str, *, home: Path, expected_title_id: str | None = None,
) -> dict[str, Any]:
  shortcut = load_steam_account_shortcut(app_id, steam_id, home=home)
  identity = _shortcut_identity(shortcut) if shortcut is not None else None
  if identity is None or (expected_title_id is not None and expected_title_id != identity[0]):
    return {"status": "unmatched"}
  product_id, flatpak = identity
  root = _heroic_root(home.resolve(strict=True), flatpak)
  account_id = _account_id(root)
  if account_id is None:
    return {"status": "unavailable"}
  rows = _achievement_rows(_read_store(root / _CACHE, 32 * 1024 * 1024), product_id)
  if rows is None or _account_id(root) != account_id:
    return {"status": "unavailable"}
  achievements = [_project_achievement(row) for row in rows]
  if (any(row is None for row in achievements)
      or len({row["id"] for row in achievements if row is not None}) != len(achievements)):
    return {"status": "unavailable"}
  return {"status": "ok", "titleId": product_id, "accountId": account_id, "achievements": achievements}


def load_gog_public_game_info(product_id: Any) -> dict[str, Any]:
  if not isinstance(product_id, str) or not _PRODUCT_ID.fullmatch(product_id):
    return {}
  try:
    data = request_json(provider_id="gog", provider_label="GOG", base_url="https://api.gog.com/",
                        path=f"products/{product_id}", query={"expand": "description"}, auth_query={},
                        get_ssl_context=get_backend_http_ssl_context, timeout_seconds=6)
  except (OSError, ProviderRequestError, ValueError):
    return {}
  if not isinstance(data, dict) or str(data.get("id")) != product_id:
    return {}
  description = data.get("description")
  return {
    "id": product_id,
    "description": {key: value for key in ("lead", "full")
                    if isinstance(description, dict) and isinstance(value := description.get(key), str) and len(value) <= 48_000},
    "slug": data.get("slug") if isinstance(data.get("slug"), str) else None,
    "release_date": data.get("release_date") if isinstance(data.get("release_date"), str) else None,
  }


def load_gog_library(steam_id: str, *, home: Path) -> dict[str, Any]:
  if not re.fullmatch(r"[0-9]{17}", steam_id):
    return {"status": "unavailable"}
  account = int(steam_id) - _STEAM_INDIVIDUAL_ID_BASE
  if not 0 < account < (1 << 32):
    return {"status": "unavailable"}
  home = home.resolve(strict=True)
  candidates: dict[bool, list[dict[str, Any]]] = {}
  seen_app_ids: set[int] = set()
  ambiguous_app_ids: set[int] = set()
  for shortcut in iter_steam_account_shortcut_rows(home, account):
    app_id = shortcut.get("appid")
    if type(app_id) is not int or not (1 << 31) <= app_id < (1 << 32):
      continue
    if app_id in seen_app_ids:
      ambiguous_app_ids.add(app_id)
    seen_app_ids.add(app_id)
    identity = _shortcut_identity(shortcut)
    title = shortcut.get("appname", shortcut.get("AppName"))
    if identity is not None and isinstance(title, str) and title.strip() and len(title) <= 512:
      product_id, flatpak = identity
      candidates.setdefault(flatpak, []).append({"appId": app_id, "titleId": product_id, "title": title})
  if not candidates:
    return {"status": "unmatched"}
  games = []
  profiles: dict[str, dict[str, str] | None] = {}
  for flatpak, shortcuts in candidates.items():
    shortcuts = [shortcut for shortcut in shortcuts if shortcut["appId"] not in ambiguous_app_ids]
    if not shortcuts:
      continue
    root = _heroic_root(home, flatpak)
    account_id = _account_id(root)
    cache = _read_store(root / _CACHE, 32 * 1024 * 1024) if account_id is not None else {}
    library = _read_store(root / _LIBRARY, 16 * 1024 * 1024).get("games")
    art = {}
    if isinstance(library, list):
      for game in library:
        if isinstance(game, dict) and game.get("runner") == "gog" and isinstance(game.get("app_name"), str):
          art[game["app_name"]] = _gog_image(game.get("art_square")) or _gog_image(game.get("art_cover"))
    account_snapshot = _read_account(root)
    if (account_snapshot[0] if account_snapshot is not None else None) != account_id:
      continue
    if account_snapshot is not None:
      profile = _public_profile(account_snapshot[1])
      if profile is not None or account_snapshot[0] not in profiles:
        profiles[account_snapshot[0]] = profile
    for shortcut in shortcuts:
      artwork = art.get(shortcut["titleId"])
      if artwork:
        shortcut["artworkUrl"] = artwork
      rows = _achievement_rows(cache, shortcut["titleId"])
      if rows is not None:
        shortcut["total"] = len(rows)
        shortcut["earned"] = sum(_unlock_time(row) > 0 for row in rows)
      games.append(shortcut)
  result: dict[str, Any] = {"status": "ok", "games": games}
  if len(profiles) == 1 and (profile := next(iter(profiles.values()))) is not None:
    result["profile"] = profile
  return result
