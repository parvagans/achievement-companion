"""Read-only Xbox Network access through a personal OpenXBL API key."""
from __future__ import annotations

import json
import math
import re
import secrets
import threading
import time
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit, urlunsplit
from urllib.request import HTTPSHandler, HTTPRedirectHandler, Request, build_opener

from backend.http import BACKEND_HTTP_USER_AGENT
from backend.secrets import clear_secret_api_key, load_secret_api_key, save_secret_api_key
from backend.tls import get_backend_http_ssl_context


_API = "https://api.xbl.io/v2"
_LANGUAGES = {"en": "en-US", "de": "de-DE", "es": "es-ES", "pl": "pl-PL", "ru": "ru-RU"}
_IMAGE_DOMAINS = ("xboxlive.com", "xbox.com", "microsoft.com", "s-microsoft.com", "live.com", "msgamestudios.com", "xboxservices.com")
_IMAGE_HOSTS = {"img-prod-cms-rt-microsoft-com.akamaized.net"}
_STEAM_ID = re.compile(r"[1-9][0-9]{16}")
_OPAQUE = re.compile(r"[!-~]{1,32768}")
_MAX_RESPONSE_BYTES = 12 * 1024 * 1024
_MAX_TITLES = 10_000
_MAX_ACHIEVEMENTS = 2_500


class XboxNetworkError(Exception):
  def __init__(self, status: str):
    super().__init__(status)
    self.status = status


class _NoRedirect(HTTPRedirectHandler):
  def redirect_request(self, *args, **kwargs):
    return None


def _request(url: str, *, headers: dict) -> dict:
  request = Request(url, headers={"Accept": "application/json", "User-Agent": BACKEND_HTTP_USER_AGENT, **headers})
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  try:
    with opener.open(request, timeout=10) as response:
      raw = response.read(_MAX_RESPONSE_BYTES + 1)
    if len(raw) > _MAX_RESPONSE_BYTES:
      raise XboxNetworkError("invalid-response")
    reply = json.loads(raw)
  except HTTPError as error:
    with error:
      status = {401: "unauthorized", 403: "forbidden", 404: "not-found", 429: "rate-limited"}.get(error.code, "unavailable")
      raise XboxNetworkError(status) from None
  except (URLError, OSError):
    raise XboxNetworkError("unavailable") from None
  except ValueError:
    raise XboxNetworkError("invalid-response") from None
  if not isinstance(reply, dict):
    raise XboxNetworkError("invalid-response")
  return reply


def _uint(value: Any, bits: int = 32) -> int | None:
  if isinstance(value, str) and re.fullmatch(r"[0-9]{1,20}", value):
    value = int(value)
  return value if type(value) is int and 0 <= value < 2 ** bits else None


def _id(value: Any, bits: int = 32, allow_zero: bool = False) -> str | None:
  number = _uint(value, bits)
  return str(number) if number is not None and (allow_zero or number > 0) else None


def _text(value: Any, limit: int = 512) -> str:
  return value.strip()[:limit] if isinstance(value, str) else ""


def _opaque(value: Any) -> str | None:
  return value if isinstance(value, str) and _OPAQUE.fullmatch(value) else None


def _date(value: Any) -> int | None:
  if not isinstance(value, str) or len(value) > 40:
    return None
  try:
    date = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return int(date.timestamp()) if date.tzinfo is not None and date.year >= 2000 else None
  except (ValueError, OverflowError, OSError):
    return None


def _url(value: Any) -> str | None:
  if (not isinstance(value, str) or len(value) > 2048
      or any(ord(char) < 33 or char == "\\" for char in value)):
    return None
  try:
    url = urlsplit(value)
    host = url.hostname or ""
    if url.username is not None or url.password is not None or url.port is not None or url.fragment:
      return None
  except ValueError:
    return None
  if url.scheme not in ("http", "https") or not (host in _IMAGE_HOSTS or any(
      host == domain or host.endswith("." + domain) for domain in _IMAGE_DOMAINS)):
    return None
  return urlunsplit(("https", host, url.path, url.query, ""))


def _rows(reply: dict, key: str) -> list[dict]:
  rows = reply.get(key)
  if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
    raise XboxNetworkError("invalid-response")
  return rows


def _next_token(reply: dict) -> str | None:
  paging = reply.get("pagingInfo")
  raw = paging.get("continuationToken") if isinstance(paging, dict) else None
  raw = raw or reply.get("continuationToken")
  if raw in (None, ""):
    return None
  token = _opaque(raw)
  if token is None or len(token) > 4096:
    raise XboxNetworkError("invalid-response")
  return token


def _search_key(value: str) -> str:
  return "".join(char for char in unicodedata.normalize("NFKD", value.casefold()) if char.isalnum())


def _title(row: dict) -> dict | None:
  title_id, name = _id(row.get("titleId")), _text(row.get("name"), 256)
  if not title_id or not name or row.get("type", "Game") not in ("Game", "Dlc", "DLC"):
    return None
  counts = row.get("achievement")
  counts = counts if isinstance(counts, dict) else row
  devices = row.get("devices", row.get("platforms", []))
  platforms = list(dict.fromkeys(_text(item, 32) for item in devices[:12] if isinstance(item, str) and item.strip())) if isinstance(devices, list) else []
  legacy = _uint(counts.get("sourceVersion")) == 1 or any(
    _search_key(platform) in ("xbox360", "x360") for platform in platforms)
  item = {"id": title_id, "title": name, "platforms": platforms, "legacy": legacy}
  history = row.get("titleHistory")
  last_played = _date(history.get("lastTimePlayed")) if isinstance(history, dict) else None
  if last_played is not None:
    item["lastPlayedAt"] = last_played * 1000
  images = row.get("images")
  artwork = _url(row.get("displayImage"))
  if not artwork and isinstance(images, list):
    artwork = next((url for image in images if isinstance(image, dict)
                    and (url := _url(image.get("url")))), None)
  if artwork:
    item["artworkUrl"] = artwork
  for field, names in {
    "earnedGamerscore": ("currentGamerscore",), "totalGamerscore": ("totalGamerscore", "maxGamerscore"),
    "earnedAchievements": ("currentAchievements", "earnedAchievements"), "totalAchievements": ("totalAchievements",),
  }.items():
    value = next((value for name in names if (value := _uint(counts.get(name))) is not None), None)
    if value is not None:
      item[field] = value
  total_achievements = item.get("totalAchievements")
  if total_achievements is not None and (total_achievements < item.get("earnedAchievements", 0)
      or total_achievements == 0 and item.get("totalGamerscore", 0) > 0):
    del item["totalAchievements"]
  return item


def _progress(progression: dict) -> dict | None:
  requirements = progression.get("requirements")
  if not isinstance(requirements, list) or len(requirements) != 1 or not isinstance(requirements[0], dict):
    return None
  requirement = requirements[0]
  raw_current, raw_target = requirement.get("current"), requirement.get("target")
  if type(raw_current) not in (int, float, str) or type(raw_target) not in (int, float, str):
    return None
  try:
    current, target = float(raw_current), float(raw_target)
  except (ValueError, OverflowError):
    return None
  if math.isfinite(current) and math.isfinite(target) and 0 <= current <= target and target > 0:
    return {"current": current, "target": target}
  return None


def _rarity_percent(row: dict) -> int | float | None:
  rarity = row.get("rarity")
  rate = rarity.get("currentPercentage") if isinstance(rarity, dict) else None
  return rate if type(rate) in (int, float) and 0 <= rate <= 100 else None


def _achievement(row: dict, title_id: str, legacy: bool) -> dict | None:
  achievement_id = _id(row.get("id"), allow_zero=True)
  if not achievement_id or row.get("isRevoked") is True:
    return None
  state = row.get("progressState")
  if legacy:
    unlocked = row.get("unlocked") is True or row.get("unlockedOnline") is True
  else:
    unlocked = type(state) is int and state == 1 or isinstance(state, str) and state.casefold() == "achieved"
  hidden = row.get("isSecret") is True
  title = _text(row.get("name"), 256)
  if not title and not hidden:
    return None
  progression = row.get("progression")
  progression = progression if isinstance(progression, dict) else {}
  item = {"id": achievement_id, "title": title, "description": _text(row.get("description"), 2048),
          "lockedDescription": _text(row.get("lockedDescription"), 2048), "unlocked": unlocked, "hidden": hidden}
  if legacy:
    gamerscore = _uint(row.get("gamerscore"))
    image_id = _uint(row.get("imageId"))
    artwork = f"https://image-ssl.xboxlive.com/global/t.{int(title_id):08x}/ach/0/{image_id:x}" if image_id else None
    unlocked_at = _date(row.get("timeUnlocked"))
  else:
    rewards, media = row.get("rewards"), row.get("mediaAssets")
    gamerscore = next((score for reward in rewards if isinstance(reward, dict)
                       and str(reward.get("type", "")).casefold() == "gamerscore"
                       and (score := _uint(reward.get("value"))) is not None), None) if isinstance(rewards, list) else None
    if gamerscore is None and isinstance(rewards, list) and all(
        isinstance(reward, dict) and _text(reward.get("type"))
        and reward["type"].casefold() != "gamerscore" for reward in rewards):
      gamerscore = 0
    artwork = next((url for asset in media if isinstance(asset, dict)
                    and (url := _url(asset.get("url")))), None) if isinstance(media, list) else None
    unlocked_at = _date(progression.get("timeUnlocked"))
  rate = _rarity_percent(row)
  if rate is not None:
    item["rarityPercent"] = rate
  if gamerscore is not None:
    item["gamerscore"] = gamerscore
  if artwork:
    item["artworkUrl"] = artwork
  if unlocked and unlocked_at is not None:
    item["unlockedAt"] = unlocked_at
  if not unlocked and (progress := _progress(progression)):
    item["progress"] = progress
  return item


class XboxNetwork:
  def __init__(self, settings: Path, log, *, request=_request):
    self._path = settings / "xbox-openxbl-sessions.json"
    self._log = log
    self._http = request
    self._store_lock = threading.Lock()
    self._viewer_locks = tuple(threading.RLock() for _ in range(16))
    self._sessions: dict[str, dict] = {}
    self._history: dict[tuple[str, str], tuple[float, list[dict]]] = {}
    self._history_lock = threading.Lock()

  def _lock(self, viewer: str):
    return self._viewer_locks[int(viewer) % len(self._viewer_locks)]

  def _load_session(self, viewer: str) -> dict:
    if viewer not in self._sessions:
      with self._store_lock:
        raw = load_secret_api_key(self._path, viewer, settings_dir_text=str(self._path.parent))
        parsed = json.loads(raw) if raw else {}
        self._sessions[viewer] = parsed if isinstance(parsed, dict) else {}
    return self._sessions[viewer]

  def _save_session(self, viewer: str, session: dict) -> None:
    serialized = json.dumps(session)
    settings_dir = str(self._path.parent)
    with self._store_lock:
      save_secret_api_key(self._path, viewer, serialized, settings_dir_text=settings_dir)
      if load_secret_api_key(self._path, viewer, settings_dir_text=settings_dir) != serialized:
        raise XboxNetworkError("save-failed")
    self._sessions[viewer] = session

  def _disconnect(self, viewer: str) -> dict:
    with self._store_lock:
      clear_secret_api_key(self._path, viewer)
      if load_secret_api_key(self._path, viewer, settings_dir_text=str(self._path.parent)):
        raise XboxNetworkError("save-failed")
    self._sessions.pop(viewer, None)
    return {"status": "disconnected"}

  def _read(self, route: str, api_key: str, lang: str, **params) -> dict:
    suffix = "?" + urlencode(params) if params else ""
    reply = self._http(_API + route + suffix, headers={"X-Authorization": api_key, "Accept-Language": lang})
    code = _uint(reply.get("code"))
    if code is not None and not 200 <= code < 300:
      status = {401: "unauthorized", 403: "forbidden", 404: "not-found", 429: "rate-limited"}.get(code, "unavailable")
      raise XboxNetworkError(status)
    content = reply.get("content", reply)
    if not isinstance(content, dict):
      raise XboxNetworkError("invalid-response")
    if content is not reply and "continuationToken" not in content and "continuationToken" in reply:
      return {**content, "continuationToken": reply["continuationToken"]}
    return content

  def _profile(self, api_key: str, lang: str) -> dict:
    accounts = _rows(self._read("/account", api_key, lang), "profileUsers")
    if len(accounts) != 1:
      raise XboxNetworkError("invalid-response")
    user = accounts[0]
    account_id = _id(user.get("id"), 64)
    settings = {row["id"]: row.get("value") for row in _rows(user, "settings") if isinstance(row.get("id"), str)}
    gamertag = _text(settings.get("Gamertag"), 64)
    if not gamertag or not account_id:
      raise XboxNetworkError("invalid-response")
    account = {"id": account_id, "gamertag": gamertag}
    score = _uint(settings.get("Gamerscore"))
    if score is not None:
      account["gamerscore"] = score
    if avatar := _url(settings.get("GameDisplayPicRaw")):
      account["avatarUrl"] = avatar
    return account

  def _connect(self, viewer: str, api_key: Any, lang: str) -> dict:
    key = _opaque(api_key)
    if not key or len(key) > 1024:
      return {"status": "invalid-request"}
    profile = self._profile(key, lang)
    self._save_session(viewer, {"apiKey": key, "connectionId": secrets.token_urlsafe(24), "account": profile})
    return {"status": "ok", "account": profile}

  def _active(self, viewer: str, account_id: str, connection_id: str | None = None) -> dict:
    session = self._load_session(viewer)
    if not session or session["account"]["id"] != account_id:
      raise XboxNetworkError("disconnected")
    if connection_id is not None and session["connectionId"] != connection_id:
      raise XboxNetworkError("cancelled")
    if not _opaque(session.get("apiKey")):
      raise XboxNetworkError("reconnect")
    return session

  def _pages(self, request, route: str, key: str, maximum: int, **params):
    seen = set()
    count = 0
    for _ in range(80):
      reply = request(route, **params)
      rows = _rows(reply, key)
      count += len(rows)
      if count > maximum:
        raise XboxNetworkError("invalid-response")
      yield from rows
      continuation = _next_token(reply)
      if continuation is None:
        return
      if continuation in seen or count >= maximum or not rows:
        raise XboxNetworkError("invalid-response")
      seen.add(continuation)
      params["continuationToken"] = continuation
    raise XboxNetworkError("invalid-response")

  def _titles(self, request, connection: str, lang: str, force: bool) -> list[dict]:
    key = (connection, lang)
    with self._history_lock:
      cached = self._history.get(key)
      if cached and cached[0] > time.monotonic() and not force:
        return cached[1]
    route = "/achievements"
    titles = {}
    for row in self._pages(request, route, "titles", _MAX_TITLES):
      if item := _title(row):
        titles.setdefault(item["id"], item)
    result = list(titles.values())
    with self._history_lock:
      if len(self._history) >= 8:
        self._history.pop(next(iter(self._history)))
      self._history[key] = (time.monotonic() + 120, result)
    return result

  def _achievements(self, request, account: str, title_id: str, legacy: bool) -> list[dict]:
    route = (f"/achievements/x360/{account}/title/{title_id}" if legacy
             else f"/achievements/player/{account}/{title_id}")
    rows = {}
    for row in self._pages(request, route, "achievements", _MAX_ACHIEVEMENTS):
      if item := _achievement(row, title_id, legacy):
        rows.setdefault(item["id"], item)
    return list(rows.values())

  def _data(self, viewer: str, action: str, lang: str, payload: dict) -> dict:
    account = _id(payload.get("account"), 64)
    if account is None:
      return {"status": "invalid-request"}
    with self._lock(viewer):
      session = self._active(viewer, account)
      connection, api_key = session["connectionId"], session["apiKey"]
    def request(route, **params):
      with self._lock(viewer):
        key = self._active(viewer, account, connection)["apiKey"]
      return self._read(route, key, lang, **params)

    if action == "refresh":
      profile = self._profile(api_key, lang)
      if profile["id"] != account:
        raise XboxNetworkError("reconnect")
      with self._lock(viewer):
        session = self._active(viewer, account, connection)
        if session["account"] != profile:
          self._save_session(viewer, {**session, "account": profile})
      return {"status": "ok", "account": profile}
    title_id = _id(payload.get("titleId"))
    if payload.get("titleId") is not None and not title_id:
      return {"status": "invalid-request"}
    if action == "friends":
      players = {}
      for person in self._pages(request, "/friends", "people", 5000):
        uid = _id(person.get("xuid"), 64)
        name = _text(person.get("gamertag"), 64)
        if uid and name and uid != account and person.get("isFollowingCaller") is not False:
          players[uid] = {"id": uid, "name": name}
      with self._lock(viewer):
        self._active(viewer, account, connection)
      return {"status": "ok", "data": {"players": list(players.values())}}
    if action == "compare":
      peer = _id(payload.get("peer"), 64)
      if not title_id or not peer or peer == account:
        return {"status": "invalid-request"}
      # The full title endpoint includes locked rows even on 360 games.
      route = f"/achievements/player/{peer}/{title_id}"
      progress = []
      for row in self._pages(request, route, "achievements", _MAX_ACHIEVEMENTS):
        if row.get("isRevoked") is True:
          continue
        associations = row.get("titleAssociations")
        if ((row.get("titleId") is not None and _id(row["titleId"]) != title_id)
            or (isinstance(associations, list) and associations and not any(
                isinstance(title, dict) and _id(title.get("id")) == title_id for title in associations))):
          raise XboxNetworkError("invalid-response")
        key = _id(row.get("id"), allow_zero=True)
        state = row.get("progressState")
        if isinstance(state, str):
          state = {"achieved": 1, "notstarted": 2, "inprogress": 3}.get(state.lower())
        if key is None or type(state) is not int or state not in (1, 2, 3):
          raise XboxNetworkError("invalid-response")
        details = row.get("progression")
        stamp = _date(details.get("timeUnlocked")) if state == 1 and isinstance(details, dict) else None
        progress.append({"id": key, "earned": state == 1, "time": stamp or 0})
      with self._lock(viewer):
        self._active(viewer, account, connection)
      return {"status": "ok", "data": {"progress": progress}}
    if action == "achievements":
      legacy = payload.get("legacy", False)
      if not title_id or type(legacy) is not bool:
        return {"status": "invalid-request"}
      if legacy and payload.get("ratesOnly") is True:
        # The x360 profile route can omit every unearned achievement.
        # Use the complete title list only for rates, never for local progress.
        route = f"/achievements/player/{account}/title/{title_id}"
        achievements = []
        for row in self._pages(request, route, "achievements", _MAX_ACHIEVEMENTS):
          if _id(row.get("titleId")) != title_id or row.get("isRevoked") is True:
            continue
          key = _id(row.get("id"), allow_zero=True)
          rate = _rarity_percent(row)
          if key and rate is not None:
            achievements.append({"id": key, "rarityPercent": rate})
      else:
        achievements = self._achievements(request, account, title_id, legacy)
      with self._lock(viewer):
        self._active(viewer, account, connection)
      return {"status": "ok", "data": {"achievements": achievements}}
    if action == "search":
      query = _search_key(_text(payload.get("query"), 120))
      if not query and not title_id:
        return {"status": "ok", "titles": []}
      titles = self._titles(request, connection, lang, payload.get("force") is True)
      matches = [title for title in titles if title["id"] == title_id or query and query in _search_key(title["title"])]
      matches.sort(key=lambda title: (title["id"] != title_id, _search_key(title["title"]) != query))
      result = {"status": "ok", "titles": matches[:20]}
    elif action == "library":
      result = {"status": "ok", "titles": self._titles(request, connection, lang, payload.get("force") is True)}
    else:
      cursor, limit = _uint(payload.get("cursor", "0")), _uint(payload.get("limit", 30))
      if cursor is None or cursor >= _MAX_TITLES or not limit or limit > 100:
        return {"status": "invalid-request"}
      titles = self._titles(request, connection, lang, payload.get("force") is True and cursor == 0)
      result = {"status": "ok", "titles": titles[cursor:cursor + limit]}
      if cursor + limit < len(titles):
        result["nextCursor"] = str(cursor + limit)
    with self._lock(viewer):
      self._active(viewer, account, connection)
    return result

  def handle(self, payload: Any) -> dict:
    if not isinstance(payload, dict):
      return {"status": "invalid-request"}
    action, viewer = payload.get("action"), payload.get("viewer")
    if action not in ("status", "connect", "disconnect", "refresh", "history", "library", "search", "achievements", "friends", "compare") or not isinstance(viewer, str) or not _STEAM_ID.fullmatch(viewer):
      return {"status": "invalid-request"}
    try:
      language = payload.get("language")
      lang = _LANGUAGES.get(language, "en-US") if isinstance(language, str) else "en-US"
      with self._lock(viewer):
        if action == "disconnect":
          return self._disconnect(viewer)
        if action == "status":
          account = self._load_session(viewer).get("account")
          return {"status": "ok", "account": account} if account else {"status": "disconnected"}
        if action == "connect":
          return self._connect(viewer, payload.get("apiKey"), lang)
      return self._data(viewer, action, lang, payload)
    except XboxNetworkError as error:
      status = error.status
      if status == "unauthorized":
        status = "invalid-key" if action == "connect" else "reconnect"
      self._log("warn", "Xbox Network request failed", operation=action, outcome=status)
      return {"status": status}
    except (OSError, ValueError, TypeError, KeyError) as error:
      self._log("warn", "Xbox Network request failed", operation=action, outcome="unavailable", errorType=type(error).__name__)
      return {"status": "unavailable"}
