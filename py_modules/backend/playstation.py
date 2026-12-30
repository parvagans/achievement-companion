"""Read-only PlayStation Network sessions and trophy data for Decky.

The unofficial OAuth and trophy endpoints follow the psn-api documentation.
Only the backend sees the session credentials after exchanging the browser authorization code.
"""
from __future__ import annotations

import json
import re
import secrets
import socket
import ssl
import threading
import time
import unicodedata
from datetime import datetime
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urljoin, urlsplit
from urllib.request import HTTPSHandler, HTTPRedirectHandler, Request, build_opener

from backend.secrets import clear_secret_api_key, load_secret_api_key, save_secret_api_key
from backend.tls import get_backend_http_ssl_context


_AUTH = "https://ca.account.sony.com/api/authz/v3/oauth"
_TROPHY = "https://m.np.playstation.com/api/trophy/v1"
_GAME_LIST = "https://m.np.playstation.com/api/gamelist/v2"
_ACCOUNT = "https://dms.api.playstation.com/api/v1/devices/accounts/me"
_PROFILE = "https://m.np.playstation.com/api/userProfile/v1/internal/users"
_CLIENT_ID = "09515159-7237-4370-9b40-3806e67c0891"
_CLIENT_AUTH = "Basic MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A="
_REDIRECT = "com.scee.psxandroid.scecompcall://redirect"
_SCOPE = "psn:mobile.v2.core psn:clientapp"
_LANGUAGES = {"en": "en-US", "de": "de-DE", "es": "es-ES", "pl": "pl-PL", "ru": "ru-RU"}
_NPWR = re.compile(r"NPWR\d{5,8}_\d{2}")
_GAME_TITLE_ID = re.compile(r"[A-Z]{4}\d{5}_\d{2}")
_STEAM_ID = re.compile(r"[1-9]\d{16}")
_PSN_ID = re.compile(r"\d{1,20}")
_ONLINE_ID = re.compile(r"[A-Za-z0-9_-]{1,32}")
_AUTH_CODE = re.compile(r"[A-Za-z0-9._~-]{1,512}")
_MANUAL_TOKEN = re.compile(r"[A-Za-z0-9_-]{64}")
_LOGIN_LIFETIME = 600
_SERVICES = {"trophy", "trophy2"}
_PAGE_SIZE = 100
_MAX_LIBRARY_PAGES = 100
_RECENT_GAME_LIMIT = 40
_TITLE_LOOKUP_BATCH = 5
_TROPHY_GRADES = ("bronze", "silver", "gold", "platinum")


class PlayStationError(Exception):
  def __init__(self, status: str):
    super().__init__(status)
    self.status = status


class _NoRedirect(HTTPRedirectHandler):
  def redirect_request(self, *args, **kwargs):
    return None


def _authorization_url(state: str) -> str:
  query = urlencode({"access_type": "offline", "client_id": _CLIENT_ID, "redirect_uri": _REDIRECT,
                     "response_type": "code", "scope": _SCOPE, "state": state})
  return f"{_AUTH}/authorize?{query}"


def _manual_authorization_code(token: str, state: str) -> str:
  # Sony issues the short-lived code for a user who already signed in.
  # Don't follow redirects carrying the supplied credential.
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  request = Request(_authorization_url(state), headers={"Cookie": f"npsso={token}"})
  try:
    with opener.open(request, timeout=10):
      raise PlayStationError("invalid-authorization")
  except HTTPError as error:
    with error:
      if error.code == 429:
        raise PlayStationError("rate-limited") from None
      if error.code >= 500:
        raise PlayStationError("unavailable") from None
      if error.code != 302:
        raise PlayStationError("invalid-authorization") from None
      location = error.headers.get("Location", "")
  except OSError:
    raise PlayStationError("unavailable") from None
  parsed = urlsplit(location)
  if (f"{parsed.scheme}://{parsed.netloc}" != _REDIRECT or parsed.path not in ("", "/") or parsed.fragment):
    raise PlayStationError("invalid-authorization")
  fields = parse_qs(parsed.query, keep_blank_values=True, max_num_fields=16)
  codes = fields.get("code", [])
  if fields.get("state") != [state] or "error" in fields or len(codes) != 1 or not _AUTH_CODE.fullmatch(codes[0]):
    raise PlayStationError("invalid-authorization")
  return codes[0]


def probe_psn_browser_network() -> list[dict[str, Any]]:
  """Check Sony's public sign-in redirects without touching an account or a live login."""
  url = _authorization_url(secrets.token_urlsafe(24))
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  events = []
  for site in ("sony-authorization", "sony-sign-in"):
    started = time.monotonic()
    fields: dict[str, Any] = {"stage": "psn-network-probe", "site": site, "surface": "qam"}
    try:
      try:
        response = opener.open(Request(url, headers={"Accept": "text/html"}), timeout=5)
      except HTTPError as error:
        # HTTP redirects are intentionally surfaced by _NoRedirect.
        response = error
      with response:
        fields["httpStatus"] = response.code
        redirect = response.headers.get("Location", "") if 300 <= response.code < 400 else ""
      fields["outcome"] = "http-response"
    except (OSError, ValueError) as error:
      reason = error.reason if isinstance(error, URLError) else error
      fields["outcome"] = ("dns-error" if isinstance(reason, socket.gaierror) else
                           "tls-error" if isinstance(reason, ssl.SSLError) else
                           "timeout" if isinstance(reason, TimeoutError) else "connection-error")
      redirect = ""
    fields["durationMs"] = (time.monotonic() - started) * 1000
    events.append(fields)
    if not redirect or site == "sony-sign-in":
      break
    try:
      target = urljoin(url, redirect)
      parsed = urlsplit(target)
    except ValueError:
      fields["outcome"] = "unexpected-redirect"
      break
    if parsed.scheme != "https" or parsed.netloc != "my.account.sony.com":
      fields["outcome"] = "unexpected-redirect"
      break
    url = target
  return events


def _request(url: str, *, headers: dict | None = None, form: dict | None = None) -> dict:
  fields = {"Accept": "application/json", **(headers or {})}
  if form is not None:
    fields["Content-Type"] = "application/x-www-form-urlencoded"
  request = Request(url, headers=fields, data=urlencode(form).encode() if form is not None else None)
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  try:
    with opener.open(request, timeout=10) as response:
      body = response.read(4 * 1024 * 1024 + 1)
      if len(body) > 4 * 1024 * 1024:
        raise PlayStationError("invalid-response")
      data = json.loads(body)
  except HTTPError as error:
    with error:
      status = {401: "unauthorized", 403: "forbidden", 404: "not-found", 429: "rate-limited"}.get(error.code)
      if form is not None and error.code == 400:
        status = "unauthorized"
      raise PlayStationError(status or "unavailable") from None
  except (URLError, OSError, ValueError):
    raise PlayStationError("unavailable") from None
  if not isinstance(data, dict):
    raise PlayStationError("invalid-response")
  return data


def _items(payload: dict, key: str) -> list[dict]:
  rows = payload.get(key)
  if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
    raise PlayStationError("invalid-response")
  return rows


def _trophy_ids(rows: list[dict]) -> set[int]:
  ids: set[int] = set()
  for row in rows:
    trophy_id = row.get("trophyId")
    if type(trophy_id) is not int or trophy_id < 0 or trophy_id in ids:
      raise PlayStationError("invalid-response")
    ids.add(trophy_id)
  return ids


def _next_offset(payload: dict, offset: int, count: int) -> int | None:
  next_offset = payload.get("nextOffset")
  total = payload.get("totalItemCount")
  if next_offset is None and type(total) is int and offset + count < total:
    next_offset = offset + count
  if next_offset is not None and (type(next_offset) is not int or next_offset != offset + count or count == 0):
    raise PlayStationError("invalid-response")
  return next_offset


def _token_fields(reply: dict, previous: dict | None = None) -> dict:
  now = time.time()
  access, access_seconds = reply.get("access_token"), reply.get("expires_in")
  if not isinstance(access, str) or not access or type(access_seconds) is not int or access_seconds <= 0:
    raise PlayStationError("invalid-response")
  refresh, refresh_seconds = reply.get("refresh_token"), reply.get("refresh_token_expires_in")
  old = previous or {}
  refresh = refresh or old.get("refresh")
  expiry = now + refresh_seconds if type(refresh_seconds) is int and refresh_seconds > 0 else old.get("refreshUntil")
  if not isinstance(refresh, str) or not refresh or not isinstance(expiry, (int, float)):
    raise PlayStationError("invalid-response")
  return {"access": access, "accessUntil": now + access_seconds, "refresh": refresh, "refreshUntil": expiry}


def _title(row: dict) -> dict:
  npwr, service, title = row.get("npCommunicationId"), row.get("npServiceName"), row.get("trophyTitleName")
  if (not isinstance(npwr, str) or not _NPWR.fullmatch(npwr) or not isinstance(service, str)
      or service not in _SERVICES or not isinstance(title, str) or not title.strip()):
    raise PlayStationError("invalid-response")
  raw_platforms = row.get("trophyTitlePlatform")
  platforms = [item.strip().upper() for item in raw_platforms.split(",") if item.strip()] if isinstance(raw_platforms, str) else []
  result = {"npwr": npwr, "service": service, "title": title, "platforms": platforms}
  icon = row.get("trophyTitleIconUrl")
  if isinstance(icon, str) and len(icon) <= 2048:
    result["artworkUrl"] = icon
  for field in ("earnedTrophies", "definedTrophies"):
    counts = row.get(field)
    if isinstance(counts, dict) and all(type(counts.get(grade)) is int and 0 <= counts[grade] <= 10_000 for grade in _TROPHY_GRADES):
      result[field] = {grade: counts[grade] for grade in _TROPHY_GRADES}
  return result


def _search_text(value: str) -> str:
  normalized = unicodedata.normalize("NFKD", value.casefold())
  return "".join(char for char in normalized if char.isalnum())


def _search_words(value: str) -> set[str]:
  normalized = unicodedata.normalize("NFKD", value.casefold())
  without_accents = "".join(char for char in normalized if not unicodedata.combining(char))
  words = "".join(char if char.isalnum() else " " for char in without_accents).split()
  return set(words) - {"a", "an", "and", "in", "into", "of", "the", "to", "ps3", "ps4", "ps5"}


def _play_date(value: Any) -> int | None:
  if not isinstance(value, str) or len(value) > 40:
    return None
  try:
    date = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return int(date.timestamp() * 1000) if date.tzinfo is not None and date.year >= 2000 else None
  except (ValueError, OverflowError, OSError):
    return None


class PlayStationNetwork:
  def __init__(self, settings: Path, log, request=_request):
    self._path = settings / "playstation-sessions.json"
    self._log = log
    self._http = request
    self._lock = threading.Lock()
    self._sessions: dict[str, dict] = {}
    self._titles: dict[tuple[str, str], tuple[float, list[dict]]] = {}
    self._recently_played: dict[tuple[str, str], tuple[float, dict[str, int]]] = {}
    self._metadata: dict[tuple[str, str, str, str], dict] = {}
    self._browser_login: tuple[str, str, float] | None = None

  def _read_session(self, viewer: str) -> dict:
    if viewer not in self._sessions:
      saved = load_secret_api_key(self._path, viewer, settings_dir_text=str(self._path.parent))
      self._sessions[viewer] = json.loads(saved) if saved else {}
    return self._sessions[viewer]

  def _save_session(self, viewer: str, session: dict) -> None:
    save_secret_api_key(self._path, viewer, json.dumps(session), settings_dir_text=str(self._path.parent))
    self._sessions[viewer] = session

  def _token_request(self, form: dict) -> dict:
    return self._http(f"{_AUTH}/token", headers={"Authorization": _CLIENT_AUTH}, form=form)

  def _read(self, url: str, access: str, lang: str, **params) -> dict:
    query = "?" + urlencode(params) if params else ""
    return self._http(url + query, headers={"Authorization": f"Bearer {access}", "Accept-Language": lang})

  def _begin_browser_login(self, viewer: str) -> dict:
    state = secrets.token_urlsafe(24)
    with self._lock:
      self._browser_login = (viewer, state, time.monotonic() + _LOGIN_LIFETIME)
    return {"status": "ok", "authorizationUrl": _authorization_url(state), "state": state}

  def _finish_browser_login(self, viewer: str, state: Any, code: Any) -> dict:
    if not isinstance(state, str) or not isinstance(code, str) or not _AUTH_CODE.fullmatch(code):
      raise PlayStationError("invalid-authorization")
    with self._lock:
      pending = self._browser_login
      if pending is None or pending[:2] != (viewer, state) or pending[2] <= time.monotonic():
        raise PlayStationError("invalid-authorization")
      self._browser_login = None
      return self._exchange_sign_in(viewer, code)

  def _finish_manual_login(self, viewer: str, raw: Any) -> dict:
    token = raw.strip() if isinstance(raw, str) else ""
    if not _MANUAL_TOKEN.fullmatch(token):
      raise PlayStationError("invalid-authorization")
    with self._lock:
      code = _manual_authorization_code(token, secrets.token_urlsafe(24))
      result = self._exchange_sign_in(viewer, code)
      if self._browser_login is not None and self._browser_login[0] == viewer:
        self._browser_login = None
      return result

  def _exchange_sign_in(self, viewer: str, code: str) -> dict:
    try:
      session = _token_fields(self._token_request({"code": code, "redirect_uri": _REDIRECT,
                              "grant_type": "authorization_code", "token_format": "jwt"}))
    except PlayStationError as error:
      if error.status == "unauthorized":
        raise PlayStationError("invalid-authorization") from None
      raise
    account = self._read(_ACCOUNT, session["access"], "en-US").get("accountId")
    if not isinstance(account, str) or not _PSN_ID.fullmatch(account):
      raise PlayStationError("invalid-response")
    online_id = self._read(f"{_PROFILE}/{account}/profiles", session["access"], "en-US").get("onlineId")
    if not isinstance(online_id, str) or not _ONLINE_ID.fullmatch(online_id):
      raise PlayStationError("invalid-response")
    session.update(accountId=account, onlineId=online_id)
    self._save_session(viewer, session)
    return self._public_session(session)

  @staticmethod
  def _public_session(session: dict) -> dict:
    if not session:
      return {"status": "disconnected"}
    return {"status": "ok" if session.get("refreshUntil", 0) > time.time() else "reconnect",
            "account": {"id": session["accountId"], "onlineId": session["onlineId"]}}

  def _access(self, viewer: str, account: str, rejected: str | None = None) -> str:
    with self._lock:
      session = self._read_session(viewer)
      if not session or session.get("accountId") != account:
        raise PlayStationError("disconnected")
      access = session.get("access")
      if isinstance(access, str) and access != rejected and session.get("accessUntil", 0) > time.time() + 30:
        return access
      if session.get("refreshUntil", 0) <= time.time():
        raise PlayStationError("reconnect")
      try:
        tokens = _token_fields(self._token_request({"refresh_token": session["refresh"], "grant_type": "refresh_token",
                               "token_format": "jwt", "scope": _SCOPE}), session)
      except PlayStationError as error:
        if error.status == "unauthorized":
          self._save_session(viewer, {**session, "access": "", "refresh": "", "accessUntil": 0, "refreshUntil": 0})
          raise PlayStationError("reconnect") from None
        raise
      self._save_session(viewer, {**session, **tokens})
      return tokens["access"]

  def _api(self, viewer: str, account: str, lang: str, base: str = _TROPHY):
    def request(path: str, **params) -> dict:
      access = self._access(viewer, account)
      try:
        return self._read(base + path, access, lang, **params)
      except PlayStationError as error:
        if error.status != "unauthorized":
          raise
      return self._read(base + path, self._access(viewer, account, rejected=access), lang, **params)
    return request

  def _play_history(self, viewer: str, account: str, lang: str) -> dict[str, int]:
    key = (viewer, account)
    with self._lock:
      cached = self._recently_played.get(key)
      if cached and cached[0] > time.monotonic():
        return cached[1]
    request_games = self._api(viewer, account, lang, _GAME_LIST)
    response = request_games("/users/me/titles", limit=_RECENT_GAME_LIMIT, offset=0)
    played: dict[str, int] = {}
    for game in _items(response, "titles")[:_RECENT_GAME_LIMIT]:
      title_id = game.get("titleId")
      last_played = _play_date(game.get("lastPlayedDateTime"))
      if isinstance(title_id, str) and _GAME_TITLE_ID.fullmatch(title_id) and last_played is not None:
        played[title_id] = max(last_played, played.get(title_id, 0))
    request_trophies = self._api(viewer, account, lang)
    title_ids = list(played)
    result: dict[str, int] = {}
    # Sony's trophy lookup accepts five game IDs per call and returns their trophy-set IDs.
    for start in range(0, len(title_ids), _TITLE_LOOKUP_BATCH):
      batch = title_ids[start:start + _TITLE_LOOKUP_BATCH]
      try:
        response = request_trophies("/users/me/titles/trophyTitles", npTitleIds=",".join(batch))
      except PlayStationError as error:
        if error.status == "not-found":
          continue
        raise
      for game in _items(response, "titles"):
        title_id = game.get("npTitleId")
        if not isinstance(title_id, str) or title_id not in batch or not isinstance(game.get("trophyTitles"), list):
          continue
        for trophy in game["trophyTitles"]:
          if not isinstance(trophy, dict):
            continue
          service, npwr = trophy.get("npServiceName"), trophy.get("npCommunicationId")
          if isinstance(service, str) and service in _SERVICES and isinstance(npwr, str) and _NPWR.fullmatch(npwr):
            trophy_id = f"{service}:{npwr}"
            result[trophy_id] = max(played[title_id], result.get(trophy_id, 0))
    with self._lock:
      if self._read_session(viewer).get("accountId") != account:
        raise PlayStationError("disconnected")
      if len(self._recently_played) >= 16:
        self._recently_played.clear()
      self._recently_played[key] = (time.monotonic() + 120, result)
    return result

  def _library(self, viewer: str, account: str, lang: str, force: bool = False) -> list[dict]:
    request = self._api(viewer, account, lang)
    key = (account, lang)
    now = time.monotonic()
    cached = self._titles.get(key)
    if cached and cached[0] > now and not force:
      return cached[1]
    titles: dict[tuple[str, str], dict] = {}
    offset = 0
    for _ in range(_MAX_LIBRARY_PAGES):
      page = request("/users/me/trophyTitles", limit=_PAGE_SIZE, offset=offset)
      rows = _items(page, "trophyTitles")
      for row in rows:
        # A new service or malformed unrelated entry must not hide valid games.
        try:
          title = _title(row)
        except PlayStationError:
          continue
        titles.setdefault((title["service"], title["npwr"]), title)
      next_offset = _next_offset(page, offset, len(rows))
      if next_offset is None:
        break
      offset = next_offset
    else:
      raise PlayStationError("invalid-response")
    result = list(titles.values())
    if len(self._titles) >= 16:
      self._titles.clear()
    self._titles[key] = (time.monotonic() + 120, result)
    return result

  def _search(self, viewer: str, account: str, lang: str, query: str, npwr: str | None) -> list:
    name = _search_text(query)
    words = _search_words(query)
    typed_id = query.strip().upper()
    if _NPWR.fullmatch(typed_id):
      npwr = typed_id

    def ranked(titles: list[dict]) -> list[dict]:
      matches: list[tuple[int, dict]] = []
      for title in titles:
        label = _search_text(title["title"])
        if title["npwr"] == npwr:
          rank = 0
        elif label == name and name:
          rank = 1
        elif name and name in label:
          rank = 2
        elif len(words) >= 2 and words <= _search_words(title["title"]):
          rank = 3
        else:
          continue
        matches.append((rank, title))
      return [title for _, title in sorted(matches, key=lambda match: match[0])[:20]]

    # A search soon after opening a game can see a cached library from before
    # Sony added its trophy list. Refresh an older snapshot once on a miss.
    titles = self._library(viewer, account, lang)
    matches = ranked(titles)
    cached = self._titles.get((account, lang))
    if not matches and (name or npwr) and cached and cached[0] - time.monotonic() <= 90:
      matches = ranked(self._library(viewer, account, lang, force=True))
    with self._lock:
      if self._read_session(viewer).get("accountId") != account:
        raise PlayStationError("disconnected")
    return matches

  def _trophy_pages(self, request, path: str, service: str) -> tuple[dict, list[dict]]:
    first = request(path, npServiceName=service)
    rows = list(_items(first, "trophies"))
    page, offset, count = first, 0, len(rows)
    while (next_offset := _next_offset(page, offset, count)) is not None:
      offset = next_offset
      page = request(path, npServiceName=service, offset=offset)
      batch = _items(page, "trophies")
      rows.extend(batch)
      count = len(batch)
    return first, rows

  def _friends(self, viewer: str, account: str, lang: str, offset: int) -> dict:
    request = self._api(viewer, account, lang, _PROFILE)
    page = request("/me/friends", limit=50, offset=offset)
    ids = page.get("friends")
    if not isinstance(ids, list) or len(ids) > 50 or any(
        not isinstance(uid, str) or not _PSN_ID.fullmatch(uid) for uid in ids):
      raise PlayStationError("invalid-response")
    # Profiles may omit accountId, and batch order is not proof of identity.
    # In that case bind a name only to the account-specific endpoint.
    pending = dict.fromkeys(uid for uid in ids if uid != account)
    players = []
    def accept(profile, expected=None):
      if not isinstance(profile, dict):
        return
      uid = profile.get("accountId", expected)
      if type(uid) is int:
        uid = str(uid)
      name = profile.get("onlineId")
      if (isinstance(uid, str) and uid in pending and (expected is None or uid == expected)
          and isinstance(name, str) and _ONLINE_ID.fullmatch(name)):
        players.append({"id": uid, "name": name})
        del pending[uid]

    if pending:
      try:
        batch = request("/profiles", accountIds=",".join(pending))
        profiles = batch.get("profiles")
        if isinstance(profiles, list):
          for profile in profiles:
            accept(profile)
      except PlayStationError as error:
        if error.status not in ("not-found", "invalid-response", "forbidden"):
          raise
    matched = len(players)
    next_offset = _next_offset(page, offset, len(ids))
    attempts = 0
    for index, uid in enumerate(ids):
      if uid not in pending:
        continue
      if attempts >= 5:
        next_offset = offset + index
        break
      attempts += 1
      try:
        profile = request(f"/{uid}/profiles")
        accept(profile.get("profile", profile), uid)
      except PlayStationError as error:
        if error.status not in ("forbidden", "not-found"):
          raise
    self._log("info", "PlayStation friend lookup", operation="friends", received=len(ids),
              matched=matched, individual=attempts, resolved=len(players), more=next_offset is not None)
    return {"players": players, "next": next_offset, "individual": bool(attempts), "received": len(ids)}

  def _friend_trophies(self, viewer: str, account: str, lang: str, peer: str, npwr: str, service: str) -> dict:
    request = self._api(viewer, account, lang)
    path = f"/users/{peer}/npCommunicationIds/{npwr}/trophyGroups/all/trophies"
    _, rows = self._trophy_pages(request, path, service)
    _trophy_ids(rows)
    progress = []
    for row in rows:
      if type(row.get("earned")) is not bool:
        raise PlayStationError("invalid-response")
      stamp = _play_date(row.get("earnedDateTime")) if row["earned"] else None
      at = stamp // 1000 if stamp else 0
      progress.append({"id": str(row["trophyId"]), "earned": row["earned"], "time": at})
    return {"progress": progress}

  def _trophies(self, viewer: str, account: str, lang: str, npwr: str, service: str) -> dict:
    request = self._api(viewer, account, lang)
    route = f"/npCommunicationIds/{npwr}/trophyGroups"

    personal, earned = self._trophy_pages(request, f"/users/me{route}/all/trophies", service)
    earned_ids = _trophy_ids(earned)
    version = personal.get("trophySetVersion")
    metadata_key = (npwr, service, lang, str(version))
    metadata = self._metadata.get(metadata_key) if isinstance(version, str) else None
    if metadata is not None and _trophy_ids(metadata["trophies"]) != earned_ids:
      self._metadata.pop(metadata_key, None)
      metadata = None
    if metadata is None:
      definitions, trophies = self._trophy_pages(request, f"{route}/all/trophies", service)
      if (_trophy_ids(trophies) != earned_ids
          or version and definitions.get("trophySetVersion") not in (None, version)):
        raise PlayStationError("invalid-response")
      groups = _items(request(route, npServiceName=service), "trophyGroups") if definitions.get("hasTrophyGroups") else []
      metadata = {"trophies": trophies, "groups": groups}
      if len(self._metadata) >= 32:
        self._metadata.clear()
      if isinstance(version, str):
        self._metadata[metadata_key] = metadata
    return {**metadata, "earned": earned}

  def handle(self, payload: Any) -> dict:
    if not isinstance(payload, dict):
      return {"status": "invalid-request"}
    action, viewer = payload.get("action"), payload.get("viewer")
    if action not in ("begin-sign-in", "finish-sign-in", "manual-sign-in", "cancel-sign-in", "disconnect", "status", "search", "library", "play-history", "trophies", "friends", "compare") or not isinstance(viewer, str) or not _STEAM_ID.fullmatch(viewer):
      return {"status": "invalid-request"}
    try:
      if action == "begin-sign-in":
        return self._begin_browser_login(viewer)
      if action == "finish-sign-in":
        return self._finish_browser_login(viewer, payload.get("state"), payload.get("authorizationCode"))
      if action == "manual-sign-in":
        return self._finish_manual_login(viewer, payload.get("npssoToken"))
      if action == "cancel-sign-in":
        with self._lock:
          if self._browser_login is not None and self._browser_login[:2] == (viewer, payload.get("state")):
            self._browser_login = None
        return {"status": "ok"}
      if action == "disconnect":
        with self._lock:
          if self._browser_login is not None and self._browser_login[0] == viewer:
            self._browser_login = None
          clear_secret_api_key(self._path, viewer)
          session = self._sessions.pop(viewer, None)
          if session is not None:
            self._recently_played.pop((viewer, session.get("accountId")), None)
        return {"status": "disconnected"}
      if action == "status":
        with self._lock:
          return self._public_session(self._read_session(viewer))
      account, language = payload.get("account"), payload.get("language")
      with self._lock:
        if not isinstance(account, str) or self._read_session(viewer).get("accountId") != account:
          return {"status": "disconnected"}
      lang = _LANGUAGES.get(language, "en-US") if isinstance(language, str) else "en-US"
      npwr = payload.get("npwr")
      if npwr is not None and (not isinstance(npwr, str) or not _NPWR.fullmatch(npwr)):
        return {"status": "invalid-request"}
      if action == "search" and isinstance(payload.get("query"), str):
        return {"status": "ok", "titles": self._search(viewer, account, lang, payload["query"][:120], npwr)}
      if action == "library":
        titles = self._library(viewer, account, lang, force=payload.get("force") is True)
        with self._lock:
          if self._read_session(viewer).get("accountId") != account:
            return {"status": "disconnected"}
        return {"status": "ok", "titles": titles}
      if action == "play-history":
        return {"status": "ok", "data": self._play_history(viewer, account, lang)}
      service = payload.get("service")
      if action in ("friends", "compare"):
        if action == "friends":
          offset = payload.get("offset", 0)
          if type(offset) is not int or not 0 <= offset < 10000:
            return {"status": "invalid-request"}
          data = self._friends(viewer, account, lang, offset)
        else:
          peer = payload.get("peer")
          if (not isinstance(peer, str) or not _PSN_ID.fullmatch(peer) or peer == account or not npwr
              or not isinstance(service, str) or service not in _SERVICES):
            return {"status": "invalid-request"}
          data = self._friend_trophies(viewer, account, lang, peer, npwr, service)
        with self._lock:
          if self._read_session(viewer).get("accountId") != account:
            return {"status": "disconnected"}
        return {"status": "ok", "data": data}
      if action == "trophies" and npwr and isinstance(service, str) and service in _SERVICES:
        return {"status": "ok", "data": self._trophies(viewer, account, lang, npwr, service)}
      return {"status": "invalid-request"}
    except (OSError, ValueError, KeyError, TypeError) as error:
      self._log("warn", "PlayStation request failed", operation=action, outcome="unavailable", errorType=type(error).__name__)
      return {"status": "unavailable"}
    except PlayStationError as error:
      outcome = {"unauthorized": "reconnect", "not-found": "no-progress"}.get(error.status, error.status)
      self._log("warn", "PlayStation request failed", operation=action, outcome=outcome)
      return {"status": outcome}
