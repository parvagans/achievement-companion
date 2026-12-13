import sys
import tempfile
import unittest
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py_modules"))

from backend.playstation import PlayStationError, PlayStationNetwork


class PlayStationTests(unittest.TestCase):
  viewer = "76561198000000001"
  code = "ephemeral-code"

  def setUp(self):
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.settings = Path(directory.name)
    self.time = 10_000
    self.calls = []
    self.logs = []
    self.fail_refresh = False
    self.trophy_ids = (0, 1)
    self.clock = patch("backend.playstation.time.time", side_effect=lambda: self.time)
    self.clock.start()
    self.addCleanup(self.clock.stop)
    self.api = PlayStationNetwork(self.settings, self.log, self.request)

  def log(self, *args, **kwargs):
    self.logs.append((args, kwargs))

  def request(self, url, *, headers=None, form=None):
    path = urlsplit(url).path
    query = parse_qs(urlsplit(url).query)
    self.calls.append((path, query))
    if path.endswith("/token"):
      self.assertTrue(headers["Authorization"].startswith("Basic "))
      if form["grant_type"] == "refresh_token":
        self.assertEqual(form["refresh_token"], "secret-refresh")
        if self.fail_refresh:
          raise PlayStationError("unauthorized")
        # Sony can renew the access token without returning a replacement refresh token.
        return {"access_token": "new-access", "expires_in": 3600}
      self.assertEqual(form["code"], self.code)
      return {"access_token": "secret-access", "expires_in": 3600,
              "refresh_token": "secret-refresh", "refresh_token_expires_in": 5_184_000}
    if path.endswith("/devices/accounts/me"):
      return {"accountId": "12345"}
    if path.endswith("/12345/profiles"):
      return {"onlineId": "Player"}
    self.assertTrue(headers["Authorization"].startswith("Bearer "))
    if path == "/api/gamelist/v2/users/me/titles":
      self.assertEqual(query, {"limit": ["40"], "offset": ["0"]})
      return {"titles": [
        {"titleId": "PPSA01234_00", "lastPlayedDateTime": "2026-12-10T00:00:00Z"},
        {"titleId": "CUSA56789_00", "lastPlayedDateTime": "2026-12-09T00:00:00Z"},
        {"titleId": "CUSA00000_00", "lastPlayedDateTime": "0001-01-01T00:00:00Z"},
      ]}
    if path.endswith("/titles/trophyTitles"):
      self.assertEqual(query, {"npTitleIds": ["PPSA01234_00,CUSA56789_00"]})
      return {"titles": [
        {"npTitleId": "PPSA01234_00", "trophyTitles": [{"npServiceName": "trophy2", "npCommunicationId": "NPWR00002_00"}]},
        {"npTitleId": "CUSA56789_00", "trophyTitles": [{"npServiceName": "trophy", "npCommunicationId": "NPWR00001_00"}]},
        {"npTitleId": "PPSA99999_00", "trophyTitles": [{"npServiceName": "trophy2", "npCommunicationId": "NPWR00003_00"}]},
      ]}
    if path.endswith("/trophyTitles"):
      offset = int(query["offset"][0])
      return {"trophyTitles": [{
        "npCommunicationId": f"NPWR0000{offset + 1}_00", "npServiceName": "trophy2",
        "trophyTitleName": "Another Game" if offset == 0 else "Le Jeu Français", "trophyTitlePlatform": "PS5,PC",
        "trophyTitleIconUrl": "https://image.api.playstation.com/example.png",
        "earnedTrophies": {"bronze": 1, "silver": 0, "gold": 1, "platinum": 0},
        "definedTrophies": {"bronze": 4, "silver": 2, "gold": 1, "platinum": 1},
      }], "totalItemCount": 2}
    if path.endswith("/trophyGroups"):
      return {"trophyGroups": [{"trophyGroupId": "001", "trophyGroupName": "DLC"}]}
    if path.endswith("/trophyGroups/all/trophies"):
      self.assertEqual(query["npServiceName"], ["trophy"])
      offset = int(query.get("offset", ["0"])[0])
      trophy_id = self.trophy_ids[offset]
      row = ({"trophyId": trophy_id, "earned": offset == 1} if "/users/me/" in path
             else {"trophyId": trophy_id, "trophyGroupId": "001" if offset == 1 else "default"})
      return {"trophySetVersion": "01.00", "hasTrophyGroups": True, "trophies": [row], "totalItemCount": 2}
    raise AssertionError(path)

  def call(self, action, **kwargs):
    return self.api.handle({"action": action, "viewer": self.viewer, **kwargs})

  def connect(self):
    session = self.call("begin-sign-in")
    return self.call("finish-sign-in", state=session["state"], authorizationCode=self.code)

  def test_connection_verifies_account_and_renews_after_restart(self):
    connected = self.connect()
    self.assertEqual(connected, {"status": "ok", "account": {"id": "12345", "onlineId": "Player"}})
    stored = (self.settings / "playstation-sessions.json").read_text()
    for secret in (self.code, "secret-refresh", "secret-access"):
      self.assertNotIn(secret, stored)
      self.assertNotIn(secret, str(connected))
    self.time += 3600
    self.api = PlayStationNetwork(self.settings, self.log, self.request)
    results = self.call("search", account="12345", query="jeu francais", language="de")
    self.assertEqual(results["titles"][0]["npwr"], "NPWR00002_00")
    self.assertEqual(results["titles"][0]["platforms"], ["PS5", "PC"])
    self.assertEqual(sum(path.endswith("/token") for path, _ in self.calls), 2)
    self.assertEqual(self.call("disconnect"), {"status": "disconnected"})
    self.assertEqual(self.call("status"), {"status": "disconnected"})

  def test_revoked_session_requests_reconnect_without_logging_credentials(self):
    self.connect()
    self.time += 3600
    self.fail_refresh = True
    self.assertEqual(self.call("search", account="12345", query="game"), {"status": "reconnect"})
    self.assertEqual(self.call("status")["status"], "reconnect")
    self.assertNotIn("secret-refresh", str(self.logs))
    self.assertEqual(self.call("search", account="other", query="game"), {"status": "disconnected"})

  def test_profile_library_reuses_search_data_and_refreshes_when_requested(self):
    self.connect()
    first = self.call("library", account="12345")
    self.assertEqual(first["status"], "ok")
    self.assertEqual([title["npwr"] for title in first["titles"]], ["NPWR00001_00", "NPWR00002_00"])
    self.assertEqual(first["titles"][0]["earnedTrophies"]["gold"], 1)
    self.assertEqual(first["titles"][0]["definedTrophies"]["bronze"], 4)
    self.assertEqual(first["titles"][0]["artworkUrl"], "https://image.api.playstation.com/example.png")
    start = len(self.calls)
    self.assertEqual(self.call("search", account="12345", query="game")["titles"], first["titles"][:1])
    self.assertEqual(len(self.calls), start)
    self.assertEqual(self.call("library", account="12345", force=True), first)
    self.assertEqual(len(self.calls) - start, 2)
    self.assertEqual(self.call("library", account="12346"), {"status": "disconnected"})

  def test_all_trophies_paginate_and_metadata_is_reused(self):
    self.connect()
    payload = {"account": "12345", "npwr": "NPWR00001_00", "service": "trophy", "language": "pl"}
    result = self.call("trophies", **payload)
    self.assertEqual(result["status"], "ok")
    self.assertEqual([row["trophyId"] for row in result["data"]["trophies"]], [0, 1])
    self.assertEqual(result["data"]["groups"][0]["trophyGroupName"], "DLC")
    self.assertTrue(result["data"]["earned"][1]["earned"])
    start = len(self.calls)
    self.assertEqual(self.call("trophies", **payload), result)
    self.assertEqual(len(self.calls) - start, 2)
    self.assertTrue(all("/users/me/" in path for path, _ in self.calls[start:]))

  def test_play_history_maps_dates_to_trophy_sets_and_reuses_fresh_results(self):
    self.connect()
    expected = {"status": "ok", "data": {
      "trophy2:NPWR00002_00": 1796860800000,
      "trophy:NPWR00001_00": 1796774400000,
    }}
    self.assertEqual(self.call("play-history", account="12345"), expected)
    start = len(self.calls)
    self.assertEqual(self.call("play-history", account="12345"), expected)
    self.assertEqual(len(self.calls), start)
    self.assertEqual(self.call("play-history", account="12346"), {"status": "disconnected"})

  def test_cached_definitions_refresh_when_trophy_ids_change_without_a_version_change(self):
    self.connect()
    payload = {"account": "12345", "npwr": "NPWR00001_00", "service": "trophy"}
    initial = self.call("trophies", **payload)
    self.assertEqual([row["trophyId"] for row in initial["data"]["trophies"]], [0, 1])

    self.trophy_ids = (0, 2)
    refreshed = self.call("trophies", **payload)
    self.assertEqual(refreshed["status"], "ok")
    self.assertEqual([row["trophyId"] for row in refreshed["data"]["trophies"]], [0, 2])
    self.assertEqual([row["trophyId"] for row in refreshed["data"]["earned"]], [0, 2])

    start = len(self.calls)
    self.assertEqual(self.call("trophies", **payload), refreshed)
    self.assertEqual(len(self.calls) - start, 2)
    self.assertTrue(all("/users/me/" in path for path, _ in self.calls[start:]))

  def test_browser_sign_in_requires_live_single_use_state_for_the_same_steam_user(self):
    session = self.call("begin-sign-in")
    authorization_url = urlsplit(session["authorizationUrl"])
    self.assertEqual(authorization_url.hostname, "ca.account.sony.com")
    params = parse_qs(authorization_url.query)
    self.assertEqual(params["state"], [session["state"]])
    self.assertEqual(params["response_type"], ["code"])
    self.assertEqual(params["redirect_uri"], ["com.scee.psxandroid.scecompcall://redirect"])
    fields = {"state": session["state"], "authorizationCode": self.code}
    self.assertEqual(self.call("finish-sign-in", **{**fields, "state": "forged"}), {"status": "invalid-authorization"})
    self.assertEqual(self.api.handle({"action": "finish-sign-in", "viewer": "76561198000000002", **fields}),
                     {"status": "invalid-authorization"})
    self.assertEqual(self.calls, [])
    self.assertEqual(self.call("finish-sign-in", **fields)["status"], "ok")
    self.assertEqual(self.call("finish-sign-in", **fields), {"status": "invalid-authorization"})
    self.assertNotIn(self.code, str(self.logs))

  def test_cancelled_and_expired_browser_sign_in_attempts_cannot_connect(self):
    session = self.call("begin-sign-in")
    self.call("cancel-sign-in", state=session["state"])
    self.assertEqual(self.call("finish-sign-in", state=session["state"], authorizationCode=self.code),
                     {"status": "invalid-authorization"})
    with patch("backend.playstation.time.monotonic", side_effect=[100, 701]):
      session = self.call("begin-sign-in")
      self.assertEqual(self.call("finish-sign-in", state=session["state"], authorizationCode=self.code),
                       {"status": "invalid-authorization"})
    self.assertEqual(self.calls, [])


if __name__ == "__main__":
  unittest.main()
