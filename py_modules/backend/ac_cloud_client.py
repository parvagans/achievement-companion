"""Private device credentials and the fixed AC Cloud pilot transport."""
import json
import os
import re
import tempfile
import threading
import time
from contextlib import ExitStack
from datetime import datetime, timezone
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

from .tls import get_backend_http_ssl_context

_ORIGIN = "https://ac-cloud-pilot.ac-milestones.workers.dev"
_TOKEN = re.compile(r"[a-f0-9]{64}")
_DEVICE = re.compile(r"[a-f0-9]{16}")
_PLAYER_ID = re.compile(r"AC-[A-F0-9]{20}")
_PLAYER_ID_QUERY = re.compile(_PLAYER_ID.pattern, re.IGNORECASE | re.ASCII)
_PLAYER_NAME = re.compile(r"[a-zA-Z0-9_]{2,20}")
_PLAYER_DIRECTORY_QUERY = re.compile(r"(?=.*[a-zA-Z])[a-zA-Z0-9_]{1,20}")
_PLAYER_DIRECTORY_PAGE_SIZE = 20
_PLAYER_ACTIONS = ("favorite", "remove", "block", "unblock", "mute", "unmute")
_PLAYER_RELATIONS = ("none", "favorite", "friend", "blocked")
_PLAYER_REPORT_REASONS = ("abuse", "impersonation", "contact", "other")
_PLAYER_RESULT_REASONS = ("unavailable", "limited", "duplicate", "full", "restricted")
_COMPARISON_KEY = re.compile(r"[a-f0-9]{64}")
_COMPARISON_BITS = re.compile(r"[01]+")
_COMPARISON_MAX_TOTAL = 8192
_COMPARISON_RESULT_REASONS = ("unavailable", "limited", "missing", "disabled")
_SPRINT_ITEM_KEY = re.compile(r"[a-f0-9]{32}")
_CATALOG_PROVIDERS = ("steam", "retroachievements", "psn", "xbox-network", "gog", "xenia", "rpcs3", "shadps4")
_CATALOG_ID = re.compile(r"(?![A-Za-z]:)[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}")
_STEAM_CATALOG_ID = re.compile(r"(?![A-Za-z]:)[\x20-\x7e]{1,160}")
_CATALOG_GRADES = ("bronze", "silver", "gold", "platinum")
_CATALOG_STATUSES = ("provisional", "corroborated", "verified")
_WEEK_MS = 7 * 24 * 60 * 60 * 1000
_WEEKLY_EPOCH = 4 * 24 * 60 * 60 * 1000  # Monday, January 5, 1970 UTC.
_WEEKLY_TARGETS = {
  "unlocks": (5, 7), "days": (2, 3), "bestDay": (3, 4), "sprint": (2, 2), "providers": (2, 2),
}
_LEADERBOARD_NAME = re.compile(r"AC-[A-F0-9]{6}")
_LEADERBOARD_PAGE_SIZE = 10
_LEADERBOARD_MAX_OFFSET = 1_000_000
_LEADERBOARD_XP_PER_LEVEL = 250
_LEADERBOARD_XP_PER_GOAL = 25
_LEADERBOARD_MAX_PROVIDERS = 8
_LEADERBOARD_MILESTONES = (5, 10, 25, 50, 100)
_MAX_SAFE_INTEGER = 2**53 - 1
_LEADERBOARD_MAX_LEVEL = 1 + _MAX_SAFE_INTEGER // _LEADERBOARD_XP_PER_LEVEL
_LOCK = threading.Lock()
_EXPORT_LOCK = threading.Lock()
_LIMIT = 65536
_REQUEST_LIMITS = {"catalog": 1024 * 1024, "sync": 64 * 1024}
_EXPORT_PAGE_LIMIT = 512 * 1024
_EXPORT_MAX_PAGES = 1024
_EXPORT_SIZE_LIMIT = 32 * 1024 * 1024
_EXPORT_TIMEOUT = 90
_ROUTES = {
  "start": "/v1/steam/start",
  "status": "/v1/steam/status",
  "profile": "/v1/profile",
  "players": "/v1/players",
  "comparison": "/v1/comparison",
  "catalog": "/v1/catalog",
  "weekly": "/v1/weekly",
  "leaderboard": "/v1/leaderboard",
  "sprint": "/v1/sprint",
  "steamUnlock": "/v1/steam/unlock",
  "account": "/v1/account",
  "sync": "/v1/sync",
  "disconnect": "/v1/disconnect",
}


class _NoRedirect(HTTPRedirectHandler):
  def redirect_request(self, req, fp, code, msg, headers, newurl):
    return None


def _post(action: str, data: dict, token: str | None = None, *, timeout: float = 12) -> dict:
  body = json.dumps(data, ensure_ascii=True, separators=(",", ":")).encode()
  if len(body) > _REQUEST_LIMITS.get(action, 16 * 1024):
    return {"ok": False}
  headers = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "User-Agent": "AchievementCompanionDecky/0.55.0",
  }
  if token is not None:
    headers["Authorization"] = f"Bearer {token}"
  request = Request(_ORIGIN + _ROUTES[action], data=body, headers=headers, method="POST")
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  large_detail = action == "sprint" and data.get("pageSize") == 100
  limit = _EXPORT_PAGE_LIMIT if large_detail or (action == "account" and data.get("action") == "export") else _LIMIT
  if large_detail and "known" in data:
    limit += 4 * 1024  # Up to 100 parallel response keys in addition to the items.
  with opener.open(request, timeout=timeout) as response:
    payload = response.read(limit + 1)
  if len(payload) > limit:
    return {"ok": False}
  result = json.loads(payload)
  return {"ok": True, **result} if isinstance(result, dict) else {"ok": False}


def _read_token(path: Path) -> str | None:
  try:
    with os.fdopen(os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)), encoding="ascii") as file:
      token = file.read(65)
  except FileNotFoundError:
    return None
  return token if _TOKEN.fullmatch(token) else None


def _save_token(path: Path, token: str):
  path.parent.mkdir(parents=True, exist_ok=True)
  descriptor, temp = tempfile.mkstemp(prefix=".ac-cloud-", dir=path.parent)
  try:
    with os.fdopen(descriptor, "w", encoding="ascii") as file:
      file.write(token)
    os.replace(temp, path)
  finally:
    Path(temp).unlink(missing_ok=True)


def _valid_profile_payload(payload: dict) -> bool:
  operation = payload.get("action")
  if operation in ("read", "ensure", "later"):
    return payload.keys() == {"action"} or (
      operation == "read" and payload.keys() == {"action", "stats"} and payload["stats"] is True)
  if operation != "rename" or payload.keys() != {"action", "name", "revision"}:
    return False
  name = payload["name"]
  revision = payload["revision"]
  return isinstance(name, str) and len(name) <= 128 and type(revision) is int and 0 <= revision <= 2**53 - 1


def _valid_account_payload(payload: dict) -> bool:
  operation = payload.get("action")
  if operation in ("read", "stopAll", "beginDelete", "cancelDelete", "delete", "pause", "stopImport", "export"):
    return payload.keys() == {"action"}
  if operation == "revoke" and payload.keys() == {"action", "device"}:
    return isinstance(payload["device"], str) and _DEVICE.fullmatch(payload["device"]) is not None
  if operation == "enable" and payload.keys() == {"action", "version"}:
    return type(payload["version"]) is int and payload["version"] == 4
  return False


def _valid_player_id(player_id: object) -> bool:
  return isinstance(player_id, str) and _PLAYER_ID.fullmatch(player_id) is not None


def _valid_player_name(name: object) -> bool:
  return isinstance(name, str) and _PLAYER_NAME.fullmatch(name) is not None and re.search(r"[a-zA-Z]", name) is not None


def _players_payload(payload: dict) -> dict | None:
  operation = payload.get("action")
  if operation == "read" and payload.keys() == {"action"}:
    return payload
  if operation == "directory" and payload.keys() in ({"action", "cursor"}, {"action", "cursor", "query"}):
    cursor, query = payload["cursor"], payload.get("query", "")
    if (cursor is None or _valid_player_id(cursor)) and isinstance(query, str):
      query = query.strip()
      if not query:
        return {"action": operation, "cursor": cursor}
      if _PLAYER_DIRECTORY_QUERY.fullmatch(query) or _PLAYER_ID_QUERY.fullmatch(query):
        return {"action": operation, "cursor": cursor, "query": query}
  if (operation == "find" and isinstance(payload.get("query"), str)
      and (payload.keys() == {"action", "query"} or (
        payload.keys() == {"action", "query", "stats"} and payload["stats"] is True))):
    query = payload["query"].strip()
    if _valid_player_name(query) or _PLAYER_ID_QUERY.fullmatch(query):
      return {**payload, "query": query}
  if operation in _PLAYER_ACTIONS and payload.keys() == {"action", "id"} and _valid_player_id(payload["id"]):
    return payload
  if operation == "report" and payload.keys() == {"action", "id", "name", "reason"}:
    if _valid_player_id(payload["id"]) and _valid_player_name(payload["name"]) and payload["reason"] in _PLAYER_REPORT_REASONS:
      return payload
  return None


def _valid_player_stats(value: object) -> bool:
  return (isinstance(value, dict) and value.keys() == {"unlocks", "completions", "streak"}
          and all(type(count) is int and 0 <= count <= _MAX_SAFE_INTEGER for count in value.values()))


def _public_player(value: object) -> dict | None:
  if not isinstance(value, dict):
    return None
  player_id, name, relation, muted = (value.get(key) for key in ("id", "name", "relation", "muted"))
  if (_valid_player_id(player_id) and "name" in value and (name is None or _valid_player_name(name))
      and relation in _PLAYER_RELATIONS and type(muted) is bool):
    player = {"id": player_id, "name": name, "relation": relation, "muted": muted}
    level = value.get("level")
    if relation != "blocked" and type(level) is int and 1 <= level <= _LEADERBOARD_MAX_LEVEL:
      player["level"] = level
    if relation != "blocked" and value.get("sprintBadge") is True:
      player["sprintBadge"] = True
    if relation != "blocked" and _valid_player_stats(value.get("stats")):
      player["stats"] = value["stats"]
    return player
  return None


def _players_result(payload: dict, result: dict) -> dict:
  if result.get("ok") is not True:
    return {"ok": False}
  if "reason" in result:
    reason = result["reason"]
    return {"ok": True, "reason": reason} if reason in _PLAYER_RESULT_REASONS else {"ok": False}
  operation = payload["action"]
  if operation in ("read", "directory"):
    directory = operation == "directory"
    players = result.get("players")
    limit = _PLAYER_DIRECTORY_PAGE_SIZE if directory else 128
    if isinstance(players, list) and len(players) <= limit:
      entries = []
      seen = set()
      previous_id = payload.get("cursor") or ""
      for value in players:
        player = _public_player(value)
        if player is None or player["id"] in seen:
          return {"ok": False}
        if directory and (player["id"] <= previous_id or player["muted"] or player["relation"] == "blocked"):
          return {"ok": False}
        entries.append(player)
        seen.add(player["id"])
        previous_id = player["id"]
      if directory:
        if "nextCursor" not in result:
          return {"ok": False}
        cursor = result["nextCursor"]
        if cursor is not None and (len(entries) != limit or cursor != previous_id):
          return {"ok": False}
        return {"ok": True, "players": entries, "nextCursor": cursor}
      return {"ok": True, "players": entries}
  elif operation == "find":
    player = _public_player(result.get("player"))
    if player is not None:
      return {"ok": True, "player": player}
  elif result.get("updated") is True:
    return {"ok": True, "updated": True}
  return {"ok": False}


def _valid_comparison_bits(bits: object, total: int) -> bool:
  return isinstance(bits, str) and len(bits) == total and _COMPARISON_BITS.fullmatch(bits) is not None


def _valid_matchup_cursor(value: object) -> bool:
  return (isinstance(value,list) and len(value)==3 and type(value[0]) is int and value[0]>0
          and isinstance(value[1],str) and _COMPARISON_KEY.fullmatch(value[1]) is not None
          and type(value[2]) is int and 1 <= value[2] <= _COMPARISON_MAX_TOTAL)


def _valid_comparison_payload(payload: dict) -> bool:
  operation = payload.get("action")
  if operation == "matchup":
    if payload.keys() - {"action", "id", "after"} or ("id" in payload and not _valid_player_id(payload["id"])):
      return False
    return "after" not in payload or _valid_matchup_cursor(payload["after"])
  if operation == "missingSets":
    keys = payload.get("keys")
    return (len(payload) == 3 and _valid_player_id(payload.get("id")) and isinstance(keys, list)
            and len(keys) <= 128 and all(isinstance(key, str) and _COMPARISON_KEY.fullmatch(key) for key in keys))
  if operation == "pin":
    return (payload.keys() == {"action","key","total","award","slot"}
            and isinstance(payload["key"], str) and _COMPARISON_KEY.fullmatch(payload["key"]) is not None
            and type(payload["total"]) is int and 1 <= payload["total"] <= _COMPARISON_MAX_TOTAL
            and type(payload["award"]) is int and -3 <= payload["award"] < payload["total"]
            and (payload["award"] != -3 or payload["total"] == 1)
            and type(payload["slot"]) is int and 0 <= payload["slot"] < 3)
  if operation == "raceList":
    return len(payload) == 1
  if operation in ("raceAccept", "raceDismiss", "raceRematch"):
    return len(payload) == 2 and isinstance(payload.get("id"), str) and bool(re.fullmatch("[a-f0-9]{32}", payload["id"]))
  if operation == "raceInvite":
    return (len(payload) == 3 and _valid_player_id(payload.get("id")) and isinstance(payload.get("key"), str)
            and bool(_COMPARISON_KEY.fullmatch(payload["key"])))
  key, total = payload.get("key"), payload.get("total")
  if (not isinstance(key, str) or _COMPARISON_KEY.fullmatch(key) is None
      or type(total) is not int or not 1 <= total <= _COMPARISON_MAX_TOTAL):
    return False
  if operation == "publish" and payload.keys() == {"action", "key", "total", "bits"}:
    return _valid_comparison_bits(payload["bits"], total)
  return operation == "read" and payload.keys() == {"action", "id", "key", "total"} and _valid_player_id(payload["id"])


def _valid_race(row: object) -> bool:
  return (isinstance(row, dict) and len(row) == 9 and _valid_player_id(row.get("peer"))
          and isinstance(row.get("id"), str) and bool(re.fullmatch("[a-f0-9]{32}", row["id"]))
          and isinstance(row.get("key"), str) and bool(_COMPARISON_KEY.fullmatch(row["key"]))
          and isinstance(row.get("name"), str) and 1 <= len(row["name"]) <= 23
          and type(row.get("out")) is bool and type(row.get("expires")) is int
          and type(row.get("target")) is int and 0 <= row["target"] <= 3
          and all(type(row.get(k)) is int and 0 <= row[k] <= row["target"] for k in ("mine", "theirs")))


def _matchup_result(payload: dict, result: dict) -> dict:
  invalid = {"ok": False}
  if (result.get("self") is not ("id" not in payload)
      or any(type(result.get(k)) is not int or not 0 <= result[k] <= limit
             for k, limit in (("xp", 2**53-1), ("myXp", 2**53-1), ("goals", 3), ("myGoals", 3)))):
    return invalid
  for field, cap in (("games", 128), ("pins", 3)):
    rows = result.get(field)
    if not isinstance(rows, list) or len(rows) > cap:
      return invalid
    for row in rows:
      if (not isinstance(row, list) or len(row) != 4 or not isinstance(row[0], str)
          or not _COMPARISON_KEY.fullmatch(row[0]) or any(type(x) is not int for x in row[1:])
          or not 1 <= row[1] <= _COMPARISON_MAX_TOTAL):
        return invalid
      _, total, first, second = row
      if field == "games" and not (0 <= first <= total and 0 <= second <= total):
        return invalid
      if field == "pins" and not ((first == -3 and total == 1 or -1 <= first < total) and 0 <= second < 3):
        return invalid
  if "next" in result and not _valid_matchup_cursor(result["next"]):
    return invalid
  matchup = {k: result[k] for k in ("ok", "self", "myXp", "myGoals", "xp", "goals", "games", "pins", "next") if k in result}
  awards = result.get("pinAwards")
  if isinstance(awards, list) and len(awards) <= 3:
    slots = {pin[3] for pin in result["pins"] if pin[2] == -3}
    for award in awards:
      if not isinstance(award, dict):
        continue
      slot, provider, game, achievement = (award.get(key) for key in ("slot", "provider", "game", "achievement"))
      if (type(slot) is not int or slot not in slots or provider not in _CATALOG_PROVIDERS
          or not _valid_catalog_id(game) or not _valid_catalog_id(achievement, steam=provider == "steam")):
        continue
      slots.remove(slot)
      entry = {"slot": slot, "provider": provider, "game": game, "achievement": achievement}
      display = award.get("display")
      if isinstance(display, dict):
        metadata = {k: display[k] for k, limit in (("name", 256), ("game", 256), ("description", 800), ("icon", 2048))
                    if isinstance(display.get(k), str) and len(display[k]) <= limit}
        rate = display.get("rate")
        if type(rate) in (int, float) and 0 < rate <= 100:
          metadata["rate"] = rate
        if metadata:
          entry["display"] = metadata
      matchup.setdefault("pinAwards", []).append(entry)
  return matchup


def _comparison_result(payload: dict, result: dict) -> dict:
  if payload["action"].startswith("race"):
    if result.get("reason") in ("empty", "unavailable", "limited"):
      return {"ok": False, "reason": result["reason"]}
    rows = result.get("races")
    if result.get("ok") is True and isinstance(rows, list) and len(rows) <= 8 and all(map(_valid_race, rows)):
      return {"ok": True, "races": rows}
    return {"ok": False}
  if result.get("ok") is not True:
    return {"ok": False}
  if "reason" in result:
    reason = result["reason"]
    return {"ok": True, "reason": reason} if reason in _COMPARISON_RESULT_REASONS else {"ok": False}
  if payload["action"] == "missingSets":
    rows = result.get("sets")
    if (isinstance(rows, list) and len(rows) <= 12
        and all(isinstance(row, list) and len(row) == 2 and row[0] in payload["keys"]
                and type(row[1]) is int and 1 <= row[1] <= _COMPARISON_MAX_TOTAL for row in rows)):
      return {"ok": True, "sets": rows}
    return {"ok": False}
  if payload["action"] == "matchup":
    return _matchup_result(payload, result)
  if payload["action"] in ("publish", "pin"):
    return {"ok": True, "updated": True} if result.get("updated") is True else {"ok": False}
  bits = result.get("bits")
  return {"ok": True, "bits": bits} if _valid_comparison_bits(bits, payload["total"]) else {"ok": False}


def _valid_catalog_id(value: object, *, steam: bool = False) -> bool:
  if not isinstance(value, str):
    return False
  if steam:
    return (_STEAM_CATALOG_ID.fullmatch(value) is not None and value.strip() == value
            and value not in (".", "..") and "/" not in value and "\\" not in value)
  return _CATALOG_ID.fullmatch(value) is not None


def _valid_catalog_payload(payload: dict) -> bool:
  required = {"provider", "game", "group", "rows"}
  if (payload.keys() not in (required, required | {"completion"}) or payload["provider"] not in _CATALOG_PROVIDERS
      or not _valid_catalog_id(payload["game"]) or not _valid_catalog_id(payload["group"])):
    return False
  rows = payload["rows"]
  if not isinstance(rows, list) or not 1 <= len(rows) <= 8192:
    return False
  steam = payload["provider"] == "steam"
  if "completion" in payload:
    completion = payload["completion"]
    if (steam or not isinstance(completion, dict) or completion.keys() not in ({"id", "at"}, {"id", "at", "platinum"})
        or not _valid_catalog_id(completion["id"]) or type(completion["at"]) is not int
        or ("platinum" in completion and (completion["platinum"] is not True
            or payload["provider"] not in ("psn", "rpcs3", "shadps4")))
        or not 1 <= completion["at"] <= _MAX_SAFE_INTEGER):
      return False
  previous = ""
  for row in rows:
    if (not isinstance(row, dict) or row.keys() - {"id", "points", "grade", "hidden", "requirement", "psnDisplay", "display"}
        or not _valid_catalog_id(row.get("id"), steam=steam) or row["id"] <= previous
        or ("points" in row and (type(row["points"]) is not int or not 0 <= row["points"] <= 100_000))
        or ("grade" in row and row["grade"] not in _CATALOG_GRADES)
        or ("hidden" in row and type(row["hidden"]) is not bool)
        or ("requirement" in row and (type(row["requirement"]) is not int or not 2 <= row["requirement"] <= 2_147_483_647))):
      return False
    for key in ("psnDisplay", "display"):
      if key not in row:
        continue
      display = row[key]
      if (payload["provider"] == "steam" or (key == "psnDisplay" and payload["provider"] != "psn")
          or not isinstance(display, dict)
          or display.keys() - {"name", "game", "description", "icon", "rate"}
          or not isinstance(display.get("name"), str) or not display["name"].strip()
          or any(not isinstance(display[key], str) or len(display[key]) > limit
                 for key, limit in (("name", 256), ("game", 256), ("description", 800), ("icon", 2048))
                 if key in display)
          or ("rate" in display and (type(display["rate"]) not in (int, float) or not 0 < display["rate"] <= 100))):
        return False
    previous = row["id"]
  return True


def _catalog_result(payload: dict, result: dict) -> dict:
  revision, total, status = (result.get(key) for key in ("revision", "total", "status"))
  if (result.get("ok") is True and isinstance(revision, str) and _COMPARISON_KEY.fullmatch(revision)
      and type(total) is int and total == len(payload["rows"]) and status in _CATALOG_STATUSES):
    return {"ok": True, "revision": revision, "total": total, "status": status}
  return {"ok": False}


def _valid_sync_references(payload: dict) -> bool:
  # Older sync requests carry no public provider reference.
  rows = payload.get("unlocks", [])
  if not isinstance(rows, list):
    return False
  for row in rows:
    evidence = row.get("evidence") if isinstance(row, dict) else None
    if not isinstance(evidence, dict) or "reference" not in evidence:
      continue
    identity, reference = row.get("identity"), evidence["reference"]
    if (not isinstance(identity, list) or len(identity) != 5 or identity[0] == "steam"
        or identity[0] not in _CATALOG_PROVIDERS or not isinstance(reference, dict)
        or reference.keys() != {"game", "group", "id"} or not all(_valid_catalog_id(value) for value in reference.values())):
      return False
  return True


def _valid_weekly_goal(value: object, kind: str, minimum: int, maximum: int) -> bool:
  expected_keys = {"kind", "target", "progress", "minutes"} if kind == "sprint" else {"kind", "target", "progress"}
  if not isinstance(value, dict) or value.keys() != expected_keys or value["kind"] != kind:
    return False
  target, progress = value["target"], value["progress"]
  if type(target) is not int or not minimum <= target <= maximum or type(progress) is not int or not 0 <= progress <= target:
    return False
  if kind != "sprint":
    return True
  minutes = value["minutes"]
  return type(minutes) is int and minutes in (30, 45, 60)


def _weekly_result(result: dict) -> dict:
  now, weeks = result.get("now"), result.get("weeks")
  if (result.get("ok") is not True or result.keys() != {"ok", "now", "weeks"}
      or type(now) is not int or not _WEEKLY_EPOCH + _WEEK_MS <= now <= 8_640_000_000_000_000
      or not isinstance(weeks, list) or len(weeks) != 2):
    return {"ok": False}
  current = now - (now - _WEEKLY_EPOCH) % _WEEK_MS
  for week, start in zip(weeks, (current, current - _WEEK_MS)):
    if not isinstance(week, dict) or week.keys() != {"start", "goals"} or type(week["start"]) is not int or week["start"] != start:
      return {"ok": False}
    goals = week["goals"]
    if not isinstance(goals, list) or len(goals) != len(_WEEKLY_TARGETS):
      return {"ok": False}
    if not all(_valid_weekly_goal(goal, kind, *bounds) for goal, (kind, bounds) in zip(goals, _WEEKLY_TARGETS.items())):
      return {"ok": False}
  return {"ok": True, "now": now, "weeks": weeks}


def _valid_leaderboard_payload(payload: dict) -> bool:
  fields = {"action", "scope", "offset", "includeIds", "verified", "scoring"}
  if "period" in payload:
    if payload["period"] != "lifetime":
      return False
    fields.add("period")
  if (payload.keys() != fields or payload["includeIds"] is not True
      or payload["verified"] is not True or payload["scoring"] != "ac"):
    return False
  scope, offset = payload["scope"], payload["offset"]
  return (payload["action"] == "read" and scope in ("community", "following", "friends") and type(offset) is int
          and 0 <= offset <= _LEADERBOARD_MAX_OFFSET and offset % _LEADERBOARD_PAGE_SIZE == 0)


def _valid_leaderboard_points(points: object) -> bool:
  return type(points) is int and 0 <= points <= 3


def _valid_leaderboard_name(name: object) -> bool:
  return isinstance(name, str) and (_valid_player_name(name) or _LEADERBOARD_NAME.fullmatch(name) is not None)


def _leaderboard_result(offset: int, result: dict, lifetime: bool = False) -> dict:
  fields = {"ok", "now", "start", "total", "rank", "position", "points", "level", "xp", "weeklyXp",
            "unlocks", "milestones", "providers", "entries"}
  if result.get("ok") is not True or result.keys() != fields:
    return {"ok": False}
  now, start = result["now"], result["start"]
  total, rank, position = result["total"], result["rank"], result["position"]
  points, entries = result["points"], result["entries"]
  level, xp, weekly_xp = result["level"], result["xp"], result["weeklyXp"]
  unlocks, milestones, providers = result["unlocks"], result["milestones"], result["providers"]
  if (type(now) is not int or not _WEEKLY_EPOCH <= now <= 8_640_000_000_000_000
      or type(start) is not int or start != now - (now - _WEEKLY_EPOCH) % _WEEK_MS
      or type(total) is not int or not 0 <= total <= _MAX_SAFE_INTEGER
      or type(position) is not int or not 0 <= position <= total
      or type(rank) is not int or not (0 if position == 0 else 1) <= rank <= position
      or not _valid_leaderboard_points(points)
      or type(xp) is not int or not 0 <= xp <= _MAX_SAFE_INTEGER
      or type(level) is not int or level != 1 + xp // _LEADERBOARD_XP_PER_LEVEL
      or type(weekly_xp) is not int or not 0 <= weekly_xp <= xp
      or type(unlocks) is not int or not 0 <= unlocks <= _MAX_SAFE_INTEGER
      or type(milestones) is not int or milestones != sum(unlocks >= target for target in _LEADERBOARD_MILESTONES)
      or type(providers) is not int or not 0 <= providers <= min(_LEADERBOARD_MAX_PROVIDERS, unlocks)
      or weekly_xp != 10 * unlocks + _LEADERBOARD_XP_PER_GOAL * points + 50 * milestones
      or not isinstance(entries, list)
      or len(entries) != min(_LEADERBOARD_PAGE_SIZE, max(0, total - offset))):
    return {"ok": False}
  previous_xp, previous_rank = None, None
  entry_fields = {"id", "name", "weeklyXp", "points", "rank", "level", "self"}
  if lifetime:
    entry_fields.add("xp")
  seen = set()
  for row_position, entry in enumerate(entries, offset + 1):
    if not isinstance(entry, dict) or entry.keys() != entry_fields:
      return {"ok": False}
    entry_id = entry["id"]
    if not _valid_player_id(entry_id) or entry_id in seen:
      return {"ok": False}
    seen.add(entry_id)
    entry_rank, entry_points, entry_level, is_self = entry["rank"], entry["points"], entry["level"], entry["self"]
    entry_xp = entry["weeklyXp"]
    if (not _valid_leaderboard_name(entry["name"]) or not _valid_leaderboard_points(entry_points)
        or type(entry_xp) is not int or not _LEADERBOARD_XP_PER_GOAL * entry_points <= entry_xp <= _MAX_SAFE_INTEGER
        or type(entry_rank) is not int or not 1 <= entry_rank <= total
        or type(entry_level) is not int or not 1 + entry_xp // _LEADERBOARD_XP_PER_LEVEL <= entry_level <= _LEADERBOARD_MAX_LEVEL
        or type(is_self) is not bool
        or is_self != (row_position == position)
        or (is_self and (entry_rank != rank or entry_xp != weekly_xp or entry_points != points or entry_level != level))):
      return {"ok": False}
    if lifetime:
      score = entry["xp"]
      if (type(score) is not int or not max(1, entry_xp) <= score <= _MAX_SAFE_INTEGER
          or entry_level != 1 + score // _LEADERBOARD_XP_PER_LEVEL or (is_self and score != xp)):
        return {"ok": False}
      entry_xp = score
    if previous_xp is None:
      if entry_rank > row_position:
        return {"ok": False}
    elif entry_xp > previous_xp or entry_rank != (previous_rank if entry_xp == previous_xp else row_position):
      return {"ok": False}
    previous_xp, previous_rank = entry_xp, entry_rank
  return result


def _steam_sign_in(result: dict) -> str | None:
  url_text = result.get("signInUrl")
  if not isinstance(url_text, str) or any(character.isspace() or ord(character) < 32 for character in url_text):
    return None
  url = urlsplit(url_text)
  if url.scheme == "https" and url.netloc == "steamcommunity.com" and url.path == "/openid/login":
    return url_text
  return None


def _start_sign_in(path: Path, viewer: str, previous_token: str | None) -> dict:
  if previous_token:
    try:
      _post("disconnect", {}, previous_token)
    except HTTPError as error:
      if error.code != 401:
        raise
      error.close()
    path.unlink(missing_ok=True)
  result = _post("start", {"steamId": viewer})
  token = result.get("token")
  sign_in = _steam_sign_in(result)
  if result.get("ok") is not True or not isinstance(token, str) or not _TOKEN.fullmatch(token) or sign_in is None:
    return {"ok": False}
  _save_token(path, token)
  return {"ok": True, "signInUrl": sign_in}


def _json_bytes(data: object) -> bytes:
  return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def _write_export(downloads: Path, contents: bytearray, path: Path, token: str, deadline: float) -> Path | None:
  if not downloads.is_absolute():
    raise ValueError("Downloads path must be absolute")
  with ExitStack() as resources:
    staging_dir = downloads
    created = False
    try:
      downloads.mkdir(mode=0o700)
      created = True
    except FileExistsError:
      pass
    if hasattr(os, "fchown"):
      # Pin the SteamOS directory so a concurrent rename cannot redirect a privileged write.
      home_owner = downloads.parent.stat()
      directory = os.open(downloads, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
      resources.callback(os.close, directory)
      directory_owner = os.fstat(directory).st_uid
      if directory_owner != home_owner.st_uid:
        if not created or directory_owner != os.geteuid():
          raise PermissionError("Downloads must belong to the Deck user")
        os.fchown(directory, home_owner.st_uid, home_owner.st_gid)
      staging_dir = Path("/proc/self/fd") / str(directory)
    elif downloads.is_symlink():
      raise PermissionError("Downloads must be a directory")
    descriptor, temporary = tempfile.mkstemp(prefix=".ac-cloud-export-", suffix=".partial", dir=staging_dir)
    stage = Path(temporary)
    resources.callback(stage.unlink, missing_ok=True)
    with os.fdopen(descriptor, "wb") as stream:
      stream.write(contents)
      if hasattr(os, "fchown"):
        if os.geteuid() != home_owner.st_uid:
          os.fchown(stream.fileno(), home_owner.st_uid, home_owner.st_gid)
        os.fchmod(stream.fileno(), 0o600)
      stream.flush()
      os.fsync(stream.fileno())
    name = stage.name.removeprefix(".").removesuffix(".partial") + ".json"
    with _LOCK:
      if time.monotonic() >= deadline or _read_token(path) != token:
        return None
      os.link(stage, staging_dir / name, follow_symlinks=False)
    return downloads / name


def _valid_export_row(row: object, cursor: int) -> bool:
  fields = {"sequence", "identity", "earnedAt"}
  if not isinstance(row, dict) or row.keys() not in (fields, fields | {"catalog"}):
    return False
  identity = row["identity"]
  return (type(row["sequence"]) is int and cursor < row["sequence"] <= 2**53 - 1
      and isinstance(identity, list) and len(identity) == 5 and all(isinstance(part, str) for part in identity)
      and type(row["earnedAt"]) is int and 0 < row["earnedAt"] <= 2**53 - 1
      and ("catalog" not in row or _valid_export_catalog(row["catalog"], identity[0])))


def _valid_export_catalog(catalog: object, provider: str) -> bool:
  if (provider not in _CATALOG_PROVIDERS or not isinstance(catalog, dict)
      or catalog.keys() != {"game", "group", "id", "revision", "status"}):
    return False
  revision = catalog["revision"]
  return (_valid_catalog_id(catalog["game"]) and _valid_catalog_id(catalog["group"])
          and _valid_catalog_id(catalog["id"], steam=provider == "steam")
          and (revision is None or (isinstance(revision, str) and _COMPARISON_KEY.fullmatch(revision) is not None))
          and catalog["status"] in ("accepted", "pending", "held"))


def _export_comparison_pages(path: Path, token: str, deadline: float) -> list | None:
  rows = []
  size = 0
  for index in range(_EXPORT_MAX_PAGES):
    if time.monotonic() >= deadline or _read_token(path) != token:
      return None
    page = _post("account", {"action": "exportSets", "offset": index * 64}, token,
                 timeout=min(deadline-time.monotonic(),8))
    sets = page.get("comparisons")
    next_offset = page.get("next")
    if (page.get("ok") is not True or not isinstance(sets,list) or len(sets)>64
        or (next_offset is not None and (len(sets)!=64 or next_offset != (index+1)*64))):
      return None
    size += len(_json_bytes(sets))
    if size > _EXPORT_SIZE_LIMIT:
      return None
    rows.extend(sets)
    if next_offset is None:
      return rows
  return None


def _export_account(path: Path, token: str, downloads: Path) -> dict:
  deadline = time.monotonic() + _EXPORT_TIMEOUT
  contents = bytearray()
  cursor = count = 0
  for page_number in range(_EXPORT_MAX_PAGES):
    with _LOCK:
      if _read_token(path) != token:
        return {"ok": False}
    remaining = deadline - time.monotonic()
    if remaining <= 0:
      return {"ok": False}
    page = _post("account", {"action":"export","cursor":cursor,"catalog":True,"comparisonPages":True},
                 token, timeout=min(remaining,8))
    rows = page.get("unlocks")
    has_more = page.get("hasMore")
    if page.get("ok") is not True or not isinstance(rows, list) or type(has_more) is not bool:
      return {"ok": False}
    if page_number == 0:
      account = page.get("account")
      if not isinstance(account, dict):
        return {"ok": False}
      if page.get("comparisonPages") is True:
        comparisons = _export_comparison_pages(path,token,deadline)
        if comparisons is None:
          return {"ok":False}
        account["comparisons"] = comparisons
      contents.extend(b'{"account":' + _json_bytes(account) + b',"unlocks":[')
    for row in rows:
      if not _valid_export_row(row, cursor):
        return {"ok": False}
      cursor = row["sequence"]
    if type(page.get("cursor")) is not int or page["cursor"] != cursor or (has_more and not rows):
      return {"ok": False}
    if rows:
      if count:
        contents.extend(b",")
      contents.extend(_json_bytes(rows)[1:-1])
      count += len(rows)
    if len(contents) > _EXPORT_SIZE_LIMIT or time.monotonic() >= deadline:
      return {"ok": False}
    if not has_more:
      exported_at = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
      contents.extend(b'],"exportedAt":' + _json_bytes(exported_at) + b"}\n")
      if len(contents) > _EXPORT_SIZE_LIMIT:
        return {"ok": False}
      with _LOCK:
        if _read_token(path) != token:
          return {"ok": False}
      target = _write_export(downloads, contents, path, token, deadline)
      if target is None:
        return {"ok": False}
      return {"ok": True, "path": str(target), "count": count}
  return {"ok": False}


def _sprint_delta_result(result: dict, known: list[str]) -> dict:
  if result.get("ok") is not True:
    return result
  items = result.get("items")
  if not isinstance(items, list) or len(items) > 100:
    return {"ok": False}
  if "keys" not in result:
    return result if all(isinstance(item, dict) for item in items) else {"ok": False}
  keys = result["keys"]
  if (not isinstance(keys, list) or len(keys) != len(items)
      or any(not isinstance(key, str) or not _SPRINT_ITEM_KEY.fullmatch(key) for key in keys)):
    return {"ok": False}
  accepted = set(known)
  if any(not isinstance(item, dict) and (item != key or key not in accepted) for item, key in zip(items, keys)):
    return {"ok": False}
  return result


def cloud_request(root: Path, action: str, viewer: str, payload: dict, *, downloads: Path | None = None) -> dict:
  if not isinstance(viewer, str) or not re.fullmatch(r"7656119[0-9]{10}", viewer):
    return {"ok": False}
  if not isinstance(action, str) or action not in _ROUTES or not isinstance(payload, dict):
    return {"ok": False}
  if action == "profile" and not _valid_profile_payload(payload):
    return {"ok": False}
  if action == "account" and not _valid_account_payload(payload):
    return {"ok": False}
  if action == "players":
    players_payload = _players_payload(payload)
    if players_payload is None:
      return {"ok": False}
    payload = players_payload
  if action == "comparison" and not _valid_comparison_payload(payload):
    return {"ok": False}
  if action == "catalog" and not _valid_catalog_payload(payload):
    return {"ok": False}
  if action == "sync" and not _valid_sync_references(payload):
    return {"ok": False}
  if action == "weekly" and payload not in ({"action": "read"}, {"action": "read", "scoring": "ac"}):
    return {"ok": False}
  if action == "steamUnlock" and (payload.keys() != {"appId", "key", "earnedAt"}
      or type(payload["appId"]) is not int or not 1 <= payload["appId"] <= 0xffffffff
      or not isinstance(payload["key"], str) or re.fullmatch(r"[a-f0-9]{64}", payload["key"]) is None
      or type(payload["earnedAt"]) is not int or not 0 < payload["earnedAt"] <= 9007199254740991):
    return {"ok": False}
  if action == "sprint" and payload not in ({"action": "read"}, {"action": "weekly_activity"}, {"action": "monthly_completions"}):
    if payload.get("action") in ("weekly_activity", "monthly_completions"):
      offset = payload.get("offset", 0)
      if (payload.keys() - {"action", "provider", "start", "offset"}
          or not isinstance(payload.get("provider"), str) or not re.fullmatch(r"[a-z0-9-]{1,32}", payload["provider"])
          or type(payload.get("start")) is not int or not 0 < payload["start"] <= 9007199254740991
          or type(offset) is not int or not 0 <= offset <= 1000000 or offset % 10):
        return {"ok": False}
    elif payload.get("action") == "event":
      offset = payload.get("offset", 0)
      if payload.keys() - {"action", "offset"} or type(offset) is not int or not 0 <= offset <= 1000000 or offset % 10:
        return {"ok": False}
    elif payload.get("action") in ("detail", "weekly_detail", "monthly_detail"):
      start = payload.get("start", 1)
      offset = payload.get("offset", 0)
      player_id = payload.get("id")
      if (payload.keys() - {"action", "id", "start", "offset", "provider", "pageSize", "known"}
          or ("provider" in payload and (payload["action"] == "detail" or not isinstance(payload["provider"], str)
              or not re.fullmatch(r"[a-z0-9-]{1,32}", payload["provider"])))
          or ("pageSize" in payload and (type(payload["pageSize"]) is not int or payload["pageSize"] != 100
              or type(offset) is not int or offset % 100))
          or type(start) is not int or not 0 < start <= 9007199254740991
          or type(offset) is not int or not 0 <= offset <= 1000000 or offset % 10
          or ("id" in payload and (not isinstance(player_id, str) or not re.fullmatch(r"AC-[A-F0-9]{20}", player_id)))):
        return {"ok": False}
      if "known" in payload:
        known = payload["known"]
        if (payload["action"] == "monthly_detail" or payload.get("pageSize") != 100
            or not isinstance(known, list) or len(known) > 100
            or any(not isinstance(key, str) or not _SPRINT_ITEM_KEY.fullmatch(key) for key in known)
            or len(set(known)) != len(known)):
          return {"ok": False}
    elif payload.get("action") == "case":
      before = payload.get("before", 1)
      if (payload.keys() - {"action", "id", "before"} or type(before) is not int or not 0 < before <= 9007199254740991
          or ("id" in payload and (not isinstance(payload["id"], str) or not re.fullmatch(r"AC-[A-F0-9]{20}", payload["id"])))):
        return {"ok": False}
    else:
      return {"ok": False}
  if action == "leaderboard" and not _valid_leaderboard_payload(payload):
    return {"ok": False}
  operation = payload.get("action") if action == "account" else None
  path = root / f"ac-cloud-device-{viewer}"
  token = None
  try:
    try:
      with _LOCK:
        if action == "start":
          return _start_sign_in(path, viewer, _read_token(path))
        token = _read_token(path)
        if token is None:
          return {"ok": False, "disconnected": True}
        if action not in ("catalog", "steamUnlock") and operation != "export":
          request_payload = payload if action in ("sync", "profile", "account", "players", "comparison",
                                                   "weekly", "leaderboard", "sprint") else {}
          try:
            result = _post(action, request_payload, token)
          except HTTPError as error:
            if action != "sync" or request_payload.get("liveSteam") is not True or error.code != 400:
              raise
            # A Deck can receive its build before the pilot Worker is updated.
            error.close()
            result = _post(action, {k: v for k, v in request_payload.items() if k != "liveSteam"}, token)
          if action == "players":
            return _players_result(payload, result)
          if action == "comparison":
            return _comparison_result(payload, result)
          if action == "weekly":
            return _weekly_result(result)
          if action == "leaderboard":
            return _leaderboard_result(payload["offset"], result, payload.get("period") == "lifetime")
          if action == "sprint" and "known" in payload:
            return _sprint_delta_result(result, payload["known"])
          if operation == "beginDelete" and result.get("ok") is True:
            if result.get("deletion") == "verified":
              return {"ok": True, "deletion": "verified"}
            sign_in = _steam_sign_in(result)
            return {"ok": True, "signInUrl": sign_in} if sign_in is not None else {"ok": False}
          if (action == "disconnect" and result.get("disconnected") is True
              or operation in ("stopAll", "delete") and result.get("ok") is True and result.get("revoked") is True):
            path.unlink(missing_ok=True)
          return result
      if action in ("catalog", "steamUnlock"):
        # Background game checks must not hold the Cloud lock during provider I/O.
        result = _post(action, payload, token)
        with _LOCK:
          if _read_token(path) != token:
            return {"ok": False}
        if action == "steamUnlock":
          fields = ("confirmed", "retry", "updated")
          if result.get("ok") is not True or any(type(result.get(key)) is not bool for key in fields):
            return {"ok": False}
          return {"ok": True, **{key: result[key] for key in fields}}
        return _catalog_result(payload, result)
      if downloads is None or not _EXPORT_LOCK.acquire(blocking=False):
        return {"ok": False}
      try:
        return _export_account(path, token, downloads)
      finally:
        _EXPORT_LOCK.release()
    except HTTPError as error:
      error.close()
      if error.code == 429 and action in ("players", "comparison"):
        return {"ok": True, "reason": "limited"}
      if action == "steamUnlock" and error.code == 404:
        return {"ok": True, "confirmed": False, "retry": False, "updated": False}
      if token is not None and error.code == 401:
        with _LOCK:
          current_token = _read_token(path)
          if current_token == token:
            path.unlink(missing_ok=True)
          elif current_token is not None:
            return {"ok": False}
        return {"ok": False, "disconnected": True}
      if token is not None and error.code == 403:
        return {"ok": False, "consentRequired": True}
      return {"ok": False}
  except (OSError, ValueError, HTTPException, RecursionError):
    return {"ok": False}
