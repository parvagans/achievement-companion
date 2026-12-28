import json
import tempfile
import threading
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from backend.http import BACKEND_HTTP_USER_AGENT
from backend.xbox_network import XboxNetwork, XboxNetworkError, _request


class XboxNetworkTests(unittest.TestCase):
  viewer = "76561198000000000"
  other_viewer = "76561198000000001"
  account = "2533274792093122"
  key = "test-personal-key"

  def setUp(self):
    folder = tempfile.TemporaryDirectory()
    self.addCleanup(folder.cleanup)
    self.settings = Path(folder.name)
    self.requests = []
    self.logs = []
    self.unlocked = False
    self.service = self.new_service()

  def new_service(self):
    return XboxNetwork(self.settings, lambda *args, **fields: self.logs.append((args, fields)), request=self.request)

  def request(self, url, *, headers):
    parsed = urlsplit(url)
    self.assertEqual((parsed.scheme, parsed.hostname), ("https", "api.xbl.io"))
    self.assertEqual(headers, {"X-Authorization": self.key, "Accept-Language": "pl-PL"})
    self.requests.append((parsed.path, parse_qs(parsed.query)))
    match parsed.path:
      case "/v2/account":
        content = {"profileUsers": [{"id": self.account, "settings": [
          {"id": "Gamertag", "value": "TestPlayer"}, {"id": "Gamerscore", "value": "1400"},
        ]}]}
      case "/v2/achievements":
        if parsed.query:
          self.assertEqual(parse_qs(parsed.query), {"continuationToken": ["a+b/c="]})
          return {"titles": [{"titleId": 20, "name": "Nowoczesna gra", "devices": ["XboxOne"],
                              "achievement": {"currentAchievements": 43, "totalAchievements": 0, "totalGamerscore": 3000}}]}
        return {"code": 200, "content": {"titles": [{"titleId": 10, "name": "Klasyczna gra",
                                                     "devices": ["Xbox360"],
                                                     "titleHistory": {"lastTimePlayed": "2026-12-10T00:00:00.0000000Z"}}]}, "continuationToken": "a+b/c="}
      case path if path == f"/v2/achievements/x360/{self.account}/title/10":
        content = {"achievements": [{"id": 0, "name": "Trophy", "unlockedOnline": self.unlocked,
                                    "gamerscore": 10, "timeUnlocked": "2026-12-10T00:00:00Z", "imageId": 1}]}
      case path if path == f"/v2/achievements/player/{self.account}/20":
        content = {"achievements": [{"id": "1", "name": "Progress", "progressState": "InProgress",
                                    "progression": {"requirements": [{"current": "5", "target": "20"}]},
                                    "rewards": [{"type": "Gamerscore", "value": "15"}], "rarity": {"currentPercentage": 6.5}, "isSecret": True}]}
      case _:
        self.fail(f"Unexpected OpenXBL route {parsed.path}")
    return {"code": 200, "content": content}

  def handle(self, action, viewer=None, **fields):
    return self.service.handle({"viewer": viewer or self.viewer, "language": "pl", "action": action, **fields})

  def connect(self, viewer=None):
    return self.handle("connect", viewer, apiKey=self.key)

  def test_friend_progress_uses_full_title_not_sparse_player_feed(self):
    self.connect()
    peer = "2533274792093123"
    def request(route, key, lang, **params):
      self.assertEqual(key, self.key)
      if route == "/friends":
        return {"people": [{"xuid": peer, "gamertag": "Friend", "realName": "omit"}, {"xuid": self.account, "gamertag": "Self"}]}
      self.assertEqual(route, f"/achievements/player/{peer}/10")
      return {"achievements": [{"id": "0", "progressState": "Achieved", "progression": {"timeUnlocked": "2025-01-01T00:00:00Z"}},
                               {"id": "1", "progressState": "InProgress"}]}
    with patch.object(self.service, "_read", side_effect=request):
      self.assertEqual(self.handle("friends", account=self.account)["data"]["players"], [{"id": peer, "name": "Friend"}])
      reply = self.handle("compare", account=self.account, titleId="10", peer=peer)
      self.assertEqual(reply["data"]["progress"], [
        {"id": "0", "earned": True, "time": 1735689600}, {"id": "1", "earned": False, "time": 0}])
    for uid in (self.account, None, "../me", True, "1/2"):
      self.assertEqual(self.handle("compare", peer=uid, account=self.account, titleId="10")["status"], "invalid-request")
    with patch.object(self.service, "_read") as read:
      for row in ({"id": 0}, {"id": 0, "titleId": 12, "progressState": "Achieved"}):
        read.return_value = {"achievements": [row]}
        self.assertNotEqual(self.handle("compare", peer=peer, account=self.account, titleId="10")["status"], "ok")

  def test_connect_persists_key_across_backend_restart_and_only_returns_public_profile(self):
    self.assertEqual(self.handle("status"), {"status": "disconnected"})
    response = self.connect()
    self.assertEqual(response, {"status": "ok",
                                "account": {"id": self.account, "gamertag": "TestPlayer", "gamerscore": 1400}})
    self.assertNotIn(self.key, (self.settings / "xbox-openxbl-sessions.json").read_text())
    self.assertEqual(self.connect(self.other_viewer)["status"], "ok")
    self.service = self.new_service()
    self.assertEqual(self.handle("status"), response)
    self.assertEqual(self.handle("refresh", account=self.account), response)
    self.assertEqual(self.handle("disconnect"), {"status": "disconnected"})
    self.service = self.new_service()
    self.assertEqual(self.handle("status"), {"status": "disconnected"})
    self.assertEqual(self.handle("status", self.other_viewer), response)

  def test_emulator_rates_include_unearned_rows_but_never_other_titles_or_account_progress(self):
    self.connect()
    def request(url, **kwargs):
      self.assertEqual(urlsplit(url).path, f"/v2/achievements/player/{self.account}/title/1480657151")
      row = {"id": 4, "titleId": 1480657151, "unlocked": False, "rarity": {"currentPercentage": 22.91}}
      return {"achievements": [row, {**row, "id": 5, "titleId": 2}, {**row, "id": 6, "rarity": {}},
                               {**row, "id": 7, "isRevoked": True}, {**row, "id": 8, "rarity": {"currentPercentage": False}}]}
    self.service._http = request
    result = self.handle("achievements", account=self.account, titleId="1480657151", legacy=True, ratesOnly=True)
    self.assertEqual(result["data"]["achievements"], [{"id": "4", "rarityPercent": 22.91}])

  def test_invalid_key_leaves_existing_account_and_is_never_logged(self):
    self.connect()
    response = self.handle("connect", apiKey="invalid\r\nheader")
    self.assertEqual(response, {"status": "invalid-request"})
    self.service._http = lambda url, **kwargs: {"code": 401, "content": {"error": kwargs["headers"]["X-Authorization"]}}
    self.assertEqual(self.handle("connect", apiKey="refused-key"), {"status": "invalid-key"})
    self.assertEqual(self.handle("refresh", account=self.account), {"status": "reconnect"})
    self.assertEqual(self.handle("status")["account"]["id"], self.account)
    self.assertNotIn(self.key, json.dumps(self.logs))

  def test_openxbl_requests_use_the_plugin_user_agent(self):
    with patch("backend.xbox_network.build_opener") as make_opener:
      make_opener.return_value.open.return_value = BytesIO(b'{"profileUsers": []}')
      _request("https://api.xbl.io/v2/account", headers={"X-Authorization": self.key})
      request = make_opener.return_value.open.call_args.args[0]
      self.assertEqual(request.get_header("User-agent"), BACKEND_HTTP_USER_AGENT)
      self.assertEqual(request.get_header("X-authorization"), self.key)

  def test_access_block_is_distinct_from_rejected_key(self):
    self.service = XboxNetwork(self.settings, lambda *args, **fields: self.logs.append((args, fields)))
    with patch("backend.xbox_network.build_opener") as make_opener:
      make_opener.return_value.open.side_effect = HTTPError(
        "https://api.xbl.io/v2/account", 403, "Forbidden", {}, BytesIO(b'{}'),
      )
      self.assertEqual(self.connect(), {"status": "forbidden"})
    self.assertEqual(self.handle("status"), {"status": "disconnected"})
    self.assertNotIn(self.key, json.dumps(self.logs))

  def test_title_history_follows_continuation_and_search_reuses_it(self):
    self.connect()
    history = self.handle("history", account=self.account, limit=1)
    self.assertEqual(history["nextCursor"], "1")
    self.assertEqual(history["titles"][0]["id"], "10")
    self.assertTrue(history["titles"][0]["legacy"])
    self.assertEqual(history["titles"][0]["lastPlayedAt"], 1796860800000)
    found = self.handle("search", account=self.account, query="Nowoczesna")
    self.assertEqual(found["titles"][0]["id"], "20")
    self.assertFalse(found["titles"][0]["legacy"])
    self.assertEqual(found["titles"][0]["earnedAchievements"], 43)
    self.assertNotIn("totalAchievements", found["titles"][0])
    self.assertNotIn("lastPlayedAt", found["titles"][0])
    self.assertEqual(len(self.requests), 3)
    library = self.handle("library", account=self.account, force=True)
    self.assertEqual([title["id"] for title in library["titles"]], ["10", "20"])
    self.assertEqual(len(self.requests), 5)

  def test_fresh_requests_return_legacy_unlocks_and_modern_progress(self):
    self.connect()
    fields = {"account": self.account, "titleId": "10", "legacy": True}
    locked = self.handle("achievements", **fields)["data"]["achievements"][0]
    self.assertFalse(locked["unlocked"])
    self.assertNotIn("unlockedAt", locked)
    self.unlocked = True
    unlocked = self.handle("achievements", **fields)["data"]["achievements"][0]
    self.assertTrue(unlocked["unlocked"])
    self.assertGreater(unlocked["unlockedAt"], 0)
    self.assertEqual(unlocked["gamerscore"], 10)
    modern = self.handle("achievements", account=self.account, titleId="20")["data"]["achievements"][0]
    self.assertEqual(modern["rarityPercent"], 6.5)
    self.assertFalse(modern["unlocked"])
    self.assertTrue(modern["hidden"])
    self.assertEqual(modern["progress"], {"current": 5, "target": 20})
    self.assertEqual(modern["gamerscore"], 15)

  def test_disconnect_discards_in_flight_response(self):
    self.connect()
    started = threading.Event()
    release = threading.Event()

    def delayed(url, **kwargs):
      started.set()
      if not release.wait(5):
        raise XboxNetworkError("unavailable")
      return self.request(url, **kwargs)

    self.service._http = delayed
    result = []
    worker = threading.Thread(target=lambda: result.append(self.handle("achievements", account=self.account, titleId="20")))
    worker.start()
    try:
      self.assertTrue(started.wait(5))
      self.assertEqual(self.handle("disconnect"), {"status": "disconnected"})
    finally:
      release.set()
      worker.join(5)
    self.assertEqual(result, [{"status": "disconnected"}])
