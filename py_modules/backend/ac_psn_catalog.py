"""Cache exact PlayStation trophy definitions from PSRay's public API."""

from concurrent.futures import Future, TimeoutError as FutureTimeout
from contextlib import closing
from http.client import HTTPException
import json
from pathlib import Path
import re
import sqlite3
from threading import Lock
from time import monotonic, time
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

from .tls import get_backend_http_ssl_context


_NPWR = re.compile(r"NPWR[0-9]{5,8}_[0-9]{2}")
_LANGUAGES = {
  "en": "en", "en-us": "en", "en-gb": "en", "de": "de", "de-de": "de",
  "es": "es", "es-es": "es", "pl": "pl", "pl-pl": "pl", "ru": "ru", "ru-ru": "ru",
}
_IMAGE_HOSTS = {"image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com"}
_DAY = 86400
_ENTRY_LIMIT = 128
_MAX_ENTRY_BYTES = 256 * 1024
_MAX_RESPONSE_BYTES = 2 * 1024 * 1024
_LOOKUP_TIMEOUT = 7
_INFLIGHT_LIMIT = 3
_LOCK = Lock()
_INFLIGHT = {}
_PAUSE_UNTIL = 0.0


class _NoRedirect(HTTPRedirectHandler):
  def redirect_request(self, req, fp, code, msg, headers, newurl):
    return None


def _request(path: str, deadline: float, **params):
  global _PAUSE_UNTIL
  with _LOCK:
    if _PAUSE_UNTIL > monotonic():
      raise TimeoutError("PSRay requested a pause")
  url = "https://api.psray.net" + path + "?" + urlencode(params)
  request = Request(url, headers={"Accept": "application/json", "User-Agent": "Achievement-Companion/PSN-Catalog"})
  timeout = min(3, deadline - monotonic())
  if timeout <= 0:
    raise TimeoutError
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  try:
    connection = opener.open(request, timeout=timeout)
  except HTTPError as error:
    if error.code == 429:
      delay = error.headers.get("Retry-After", "") if error.headers else ""
      delay_seconds = int(delay) if delay.isascii() and delay.isdigit() and len(delay) <= 6 else 300
      with _LOCK:
        _PAUSE_UNTIL = max(_PAUSE_UNTIL, monotonic() + min(3600, max(60, delay_seconds)))
    error.close()
    raise
  with connection as response:
    if response.status != 200 or response.headers.get_content_type() != "application/json":
      raise ValueError("Invalid PSRay response")
    size = int(response.headers.get("Content-Length", 0))
    if not 0 <= size <= _MAX_RESPONSE_BYTES:
      raise ValueError("PSRay response too large")
    body = bytearray()
    while monotonic() < deadline:
      chunk = response.read1(min(65536, _MAX_RESPONSE_BYTES + 1 - len(body)))
      if not chunk:
        return json.loads(body)["data"]
      body.extend(chunk)
      if len(body) > _MAX_RESPONSE_BYTES:
        raise ValueError("PSRay response too large")
  raise TimeoutError


def _text(row: dict, localized: str, original: str, limit: int) -> str:
  for field in (localized, original):
    value = row.get(field)
    if isinstance(value, str) and value.strip():
      return value.strip()[:limit]
  return ""


def _icon(value) -> str:
  if not isinstance(value, str) or not 1 <= len(value) <= 2048 or any(ord(char) <= 32 for char in value):
    return ""
  try:
    url = urlsplit(value)
    if (url.scheme == "https" and url.netloc in _IMAGE_HOSTS and url.path.startswith("/")
        and not url.query and not url.fragment and "?" not in value and "#" not in value and "\\" not in value):
      return value
  except ValueError:
    pass
  return ""


def _rate(value) -> float | None:
  if type(value) not in (int, float, str):
    return None
  try:
    rate = float(value)
    return rate if 0 < rate <= 100 else None
  except (ValueError, OverflowError):
    return None


def _lookup(npwr: str, language: str) -> dict[str, dict]:
  deadline = monotonic() + _LOOKUP_TIMEOUT
  matches = _request("/trophies", deadline, q=npwr, lang=language, per_page=5)
  if not isinstance(matches, list) or len(matches) > 5:
    raise ValueError("Invalid PSRay search response")
  ids = {row.get("id") for row in matches if isinstance(row, dict) and row.get("np_communication_id") == npwr
         and type(row.get("id")) is int and 0 < row["id"] <= 2_147_483_647}
  if not ids:
    return {}
  if len(ids) != 1:
    raise ValueError("Ambiguous PSRay trophy set")
  set_id = ids.pop()
  details = _request(f"/trophies/{set_id}", deadline, lang=language)
  trophy_set = details.get("trophy_set") if isinstance(details, dict) else None
  if not isinstance(trophy_set, dict) or trophy_set.get("id") != set_id or trophy_set.get("np_communication_id") != npwr:
    raise ValueError("PSRay trophy set did not match")
  groups = details.get("groups")
  if not isinstance(groups, list) or len(groups) > 8192:
    raise ValueError("Invalid PSRay trophy groups")

  game = _text(trophy_set, "localized_name", "name", 256)
  rows = {}
  seen = set()
  for group in groups:
    trophies = group.get("trophies") if isinstance(group, dict) else None
    if not isinstance(trophies, list):
      raise ValueError("Invalid PSRay trophies")
    for trophy in trophies:
      trophy_id = trophy.get("psn_trophy_id") if isinstance(trophy, dict) else None
      if (type(trophy_id) is not int or not 0 <= trophy_id <= 9_999_999_999 or trophy_id in seen
          or trophy.get("np_communication_id") != npwr or len(seen) >= 8192):
        raise ValueError("Invalid PSRay trophy identity")
      seen.add(trophy_id)
      name = _text(trophy, "localized_name", "name", 256)
      if not name:
        continue
      item = {"name": name}
      if game:
        item["game"] = game
      description = _text(trophy, "localized_detail", "detail", 800)
      if description:
        item["description"] = description
      icon = _icon(trophy.get("icon_url"))
      if icon:
        item["icon"] = icon
      rate = _rate(trophy.get("psn_earned_rate"))
      if rate is not None:
        item["rate"] = rate
      rows[f"psn:{trophy_id}"] = item
  return rows


def _open_cache(path: Path) -> sqlite3.Connection:
  db = sqlite3.connect(path, timeout=0.2)
  try:
    db.execute("""CREATE TABLE IF NOT EXISTS trophy_sets (
      npwr TEXT, language TEXT, payload TEXT NOT NULL, updated INTEGER NOT NULL, retry INTEGER NOT NULL,
      PRIMARY KEY (npwr, language)
    )""")
  except sqlite3.Error:
    db.close()
    raise
  return db


def _read_cache(path: Path, npwr: str, language: str, now: int) -> tuple[dict, int, int]:
  try:
    with closing(_open_cache(path)) as db:
      row = db.execute("SELECT payload, updated, retry FROM trophy_sets WHERE npwr=? AND language=?",
                       (npwr, language)).fetchone()
    if row:
      payload, updated, retry = row
      return (json.loads(payload) if updated > now - 30 * _DAY else {}, updated, retry)
  except (sqlite3.Error, OSError, ValueError, TypeError):
    pass
  return {}, 0, 0


def _write_cache(path: Path, npwr: str, language: str, rows: dict, updated: int, retry: int) -> None:
  payload = json.dumps(rows, ensure_ascii=True, separators=(",", ":"))
  if len(payload) > _MAX_ENTRY_BYTES:
    return
  try:
    with closing(_open_cache(path)) as db, db:
      db.execute("""INSERT INTO trophy_sets VALUES(?,?,?,?,?)
        ON CONFLICT(npwr,language) DO UPDATE SET payload=excluded.payload, updated=excluded.updated, retry=excluded.retry
        WHERE trophy_sets.updated<=excluded.updated""",
                 (npwr, language, payload, updated, retry))
      db.execute("""DELETE FROM trophy_sets WHERE rowid IN
        (SELECT rowid FROM trophy_sets ORDER BY max(updated,retry) DESC, rowid DESC LIMIT -1 OFFSET ?)""",
                 (_ENTRY_LIMIT,))
  except (sqlite3.Error, OSError):
    pass


def psn_catalog(settings: Path, npwr: str, language: str) -> dict[str, dict]:
  if not isinstance(npwr, str) or not _NPWR.fullmatch(npwr) or not isinstance(language, str) or len(language) > 5:
    return {}
  language = _LANGUAGES.get(language.lower())
  if not language:
    return {}
  path = settings / "ac-psn-catalog.sqlite3"
  now = int(time())
  cached, updated, retry = _read_cache(path, npwr, language, now)
  if retry > now or (cached and updated > now - 7 * _DAY):
    return cached

  key = (path, npwr, language)
  with _LOCK:
    pending = _INFLIGHT.get(key)
    leader = pending is None
    if leader:
      if _PAUSE_UNTIL > monotonic() or len(_INFLIGHT) >= _INFLIGHT_LIMIT:
        return cached
      pending = _INFLIGHT[key] = Future()
  if not leader:
    try:
      return pending.result(timeout=_LOOKUP_TIMEOUT)
    except FutureTimeout:
      return cached

  result = cached
  try:
    cached, updated, retry = _read_cache(path, npwr, language, now)
    result = cached
    if retry <= now and (not cached or updated <= now - 7 * _DAY):
      try:
        rows = _lookup(npwr, language)
      except (OSError, HTTPException, ValueError, KeyError, TypeError, RecursionError):
        _write_cache(path, npwr, language, cached, updated, now + 300)
      else:
        if rows:
          _write_cache(path, npwr, language, rows, now, 0)
          result = rows
        else:
          _write_cache(path, npwr, language, cached, updated, now + _DAY)
    return result
  finally:
    pending.set_result(result)
    with _LOCK:
      del _INFLIGHT[key]
