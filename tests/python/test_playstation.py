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
  token = "n" * 64

  def setUp(self):
    directory = tempfile.TemporaryDirectory()
    self.addCleanup(directory.cleanup)
    self.settings = Path(directory.name)
    self.time = 10_000
    self.calls = []
    self.logs = []
    self.fail_refresh = False
    self.clock = patch("backend.playstation.time.time", side_effect=lambda: self.time)
    self.clock.start()
    self.addCleanup(self.clock.stop)
    self.api = PlayStationNetwork(self.settings, self.log, self.request)

  def log(self, *args, **kwargs):
    self.logs.append((args, kwargs))

  def request(self, url, *, headers=None, form=None, authorization_code=False):
    path = urlsplit(url).path
    query = parse_qs(urlsplit(url).query)
    self.calls.append((path, query))
    if path.endswith("/authorize"):
      self.assertEqual(headers["Cookie"], f"npsso={self.token}")
      self.assertTrue(authorization_code)
      return {"code": "ephemeral-code"}
    if path.endswith("/token"):
      self.assertTrue(headers["Authorization"].startswith("Basic "))
      if form["grant_type"] == "refresh_token":
        self.assertEqual(form["refresh_token"], "secret-refresh")
        if self.fail_refresh:
          raise PlayStationError("unauthorized")
        # Sony can renew the access token without returning a replacement refresh token.
        return {"access_token": "new-access", "expires_in": 3600}
      self.assertEqual(form["code"], "ephemeral-code")
      return {"access_token": "secret-access", "expires_in": 3600,
              "refresh_token": "secret-refresh", "refresh_token_expires_in": 5_184_000}
    if path.endswith("/devices/accounts/me"):
      return {"accountId": "12345"}
    if path.endswith("/12345/profiles"):
      return {"onlineId": "Player"}
    self.assertTrue(headers["Authorization"].startswith("Bearer "))
    if path.endswith("/trophyTitles"):
      offset = int(query["offset"][0])
      return {"trophyTitles": [{
        "npCommunicationId": f"NPWR0000{offset + 1}_00", "npServiceName": "trophy2",
        "trophyTitleName": "Another Game" if offset == 0 else "Le Jeu Français", "trophyTitlePlatform": "PS5,PC",
      }], "totalItemCount": 2}
    if path.endswith("/trophyGroups"):
      return {"trophyGroups": [{"trophyGroupId": "001", "trophyGroupName": "DLC"}]}
    if path.endswith("/trophyGroups/all/trophies"):
      self.assertEqual(query["npServiceName"], ["trophy"])
      offset = int(query.get("offset", ["0"])[0])
      row = ({"trophyId": offset, "earned": offset == 1} if "/users/me/" in path
             else {"trophyId": offset, "trophyGroupId": "001" if offset == 1 else "default"})
      return {"trophySetVersion": "01.00", "hasTrophyGroups": True, "trophies": [row], "totalItemCount": 2}
    raise AssertionError(path)

  def call(self, action, **kwargs):
    return self.api.handle({"action": action, "viewer": self.viewer, **kwargs})

  def test_connection_verifies_account_and_renews_after_restart(self):
    connected = self.call("connect", npssoToken=self.token)
    self.assertEqual(connected, {"status": "ok", "account": {"id": "12345", "onlineId": "Player"}})
    stored = (self.settings / "playstation-sessions.json").read_text()
    for secret in (self.token, "secret-refresh", "secret-access"):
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
    self.call("connect", npssoToken=self.token)
    self.time += 3600
    self.fail_refresh = True
    self.assertEqual(self.call("search", account="12345", query="game"), {"status": "reconnect"})
    self.assertEqual(self.call("status")["status"], "reconnect")
    self.assertNotIn("secret-refresh", str(self.logs))
    self.assertEqual(self.call("search", account="other", query="game"), {"status": "disconnected"})

  def test_all_trophies_paginate_and_metadata_is_reused(self):
    self.call("connect", npssoToken=self.token)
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


if __name__ == "__main__":
  unittest.main()
