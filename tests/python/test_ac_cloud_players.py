from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudPlayersTests(unittest.TestCase):
  def setUp(self):
    temp = tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.root = Path(temp.name)
    self.viewer = "76561190000000001"
    self.token = "0" * 64
    self.token_path = self.root / f"ac-cloud-device-{self.viewer}"
    self.token_path.write_text(self.token, encoding="ascii")
    self.open_request = self.enterContext(patch.object(ac_cloud_client, "build_opener")).return_value.open
    self.enterContext(patch.object(ac_cloud_client, "get_backend_http_ssl_context"))
    self.response = self.open_request.return_value.__enter__.return_value
    self.player = {"id": "AC-0123456789ABCDEF1234", "name": "PlayerOne", "relation": "favorite", "muted": False}

  def request(self, command, response=None):
    if response is not None:
      self.response.read.return_value = json.dumps(response).encode()
    return ac_cloud_client.cloud_request(self.root, "players", self.viewer, command)

  def test_player_level_is_optional_validated_and_hidden_for_blocks(self):
    for level in (0, -1, True, 1.5, "2", 2**53):
      self.assertNotIn("level", ac_cloud_client._public_player(dict(self.player, level=level)))
    self.assertEqual(ac_cloud_client._public_player(dict(self.player, level=23))["level"], 23)
    self.assertNotIn("level", ac_cloud_client._public_player(dict(self.player, relation="blocked", level=23)))

  def test_aggregate_stats_are_bounded_and_hidden_for_blocks(self):
    stats = {"unlocks": 20, "completions": 2, "streak": 2}
    for unlocks in (-1, True, 2**53, 5.5, "12"):
      self.assertNotIn("stats", ac_cloud_client._public_player(dict(self.player, stats={**stats, "unlocks": unlocks})))
    self.assertNotIn("stats", ac_cloud_client._public_player(dict(self.player, stats={**stats, "game": "secret"})))
    self.assertNotIn("stats", ac_cloud_client._public_player(dict(self.player, relation="blocked", stats=stats)))

  def test_player_actions_use_authenticated_post_without_steam_id(self):
    player_id = self.player["id"]
    updated = {"updated": True}
    actions = [
      ({"action": "read"}, {"players": []}),
      ({"action": "find", "query": "PlayerOne"}, {"player": self.player}),
      ({"action": "find", "query": "PlayerOne", "stats": True},
       {"player": {**self.player, "stats": {"unlocks": 20, "completions": 2, "streak": 2}}}),
      ({"action": "find", "query": "d_"}, {"player": {**self.player, "name": "d_"}}),
      ({"action": "find", "query": player_id.lower()}, {"player": self.player}),
      ({"action": "find", "query": player_id}, {"player": {**self.player, "name": None}}),
      ({"action": "report", "id": player_id, "name": self.player["name"], "reason": "abuse"}, updated),
    ]
    actions.extend(({"action": action, "id": player_id}, updated) for action in
                   ("favorite", "remove", "block", "unblock", "mute", "unmute"))
    for payload, response in actions:
      with self.subTest(payload=payload):
        sent = {**payload, "query": " " + payload["query"] + " "} if payload["action"] == "find" else payload
        self.open_request.reset_mock()
        self.assertEqual(self.request(sent, response), {"ok": True, **response})
        self.open_request.assert_called_once()
        request = self.open_request.call_args.args[0]
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/players")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
        self.assertEqual(json.loads(request.data), payload)

  def test_directory_requests_preserve_only_public_players_and_the_page_cursor(self):
    players = [{**self.player, "id": f"AC-{index:020X}"} for index in range(20)]
    cursor = players[-1]["id"]
    response = {"players": [{**player, "steamId": self.viewer, "lastSeen": 100} for player in players], "nextCursor": cursor}
    self.assertEqual(self.request({"action": "directory", "cursor": None, "query": "   Play "}, response),
                     {"ok": True, "players": players, "nextCursor": cursor})
    self.assertEqual(json.loads(self.open_request.call_args.args[0].data), {
      "action": "directory", "cursor": None, "query": "Play",
    })
    self.assertEqual(self.request({"action": "directory", "cursor": cursor}, {"players": [], "nextCursor": None}),
                     {"ok": True, "players": [], "nextCursor": None})

  def test_directory_rejects_bad_cursors_order_and_hidden_players(self):
    player_id = self.player["id"]
    command = {"action": "directory", "cursor": player_id}
    next_player = {**self.player, "id": "AC-0123456789ABCDEF1235"}
    for response in (
      {"players": []},
      {"players": [], "nextCursor": player_id},
      {"players": [self.player], "nextCursor": None},
      {"players": [next_player], "nextCursor": next_player["id"]},
      {"players": [{**next_player, "muted": True}], "nextCursor": None},
      {"players": [{**next_player, "relation": "blocked"}], "nextCursor": None},
    ):
      self.assertEqual(self.request(command, response), {"ok": False})

  def test_malformed_player_requests_stay_local(self):
    player_id, name = self.player["id"], self.player["name"]
    for payload in (
      {},
      {"action": []},
      {"action": "read", "steamId": self.viewer},
      {"action": "directory"},
      {"action": "directory", "cursor": self.viewer},
      {"action": "directory", "cursor": None, "query": self.viewer},
      {"action": "directory", "cursor": None, "query": None},
      {"action": "directory", "cursor": None, "query": "%"},
      {"action": "directory", "cursor": None, "steamId": self.viewer},
      {"action": "discover", "enabled": True, "version": 1},
      *({"action": action, "id": player_id} for action in ("request", "accept", "decline", "cancel")),
      {"action": "find", "query": self.viewer},
      {"action": "find", "query": "Player*"},
      {"action": "find", "query": "d"},
      {"action": "find", "query": "__"},
      {"action": "find", "query": "Plаyer"},
      {"action": "find", "query": "PlayerOne", "id": player_id},
      {"action": "block", "id": player_id.lower()},
      {"action": "favorite", "id": player_id + "\n"},
      {"action": "favorite", "id": player_id, "name": name},
      {"action": "block", "id": player_id, "steamId": self.viewer},
      {"action": "report", "id": player_id, "name": "123", "reason": "abuse"},
      {"action": "report", "id": player_id, "name": "d_\n", "reason": "abuse"},
      {"action": "report", "id": player_id, "name": name, "reason": "some free text"},
      {"action": "report", "id": player_id, "name": name, "reason": "contact", "note": "some free text"},
      {"action": "other", "id": player_id},
    ):
      with self.subTest(payload=payload):
        self.assertEqual(self.request(payload), {"ok": False})
    self.open_request.assert_not_called()

  def test_returned_player_data_is_limited_to_public_fields(self):
    private_player = {**self.player, "steamId": self.viewer, "token": self.token}
    blocked = {"id": "AC-0123456789ABCDEF9000", "name": None, "relation": "blocked", "muted": False}
    friend = {"id": "AC-0123456789ABCDEF5678", "name": None, "relation": "friend", "muted": True}
    for payload, response, expected in (
      ({"action": "read"}, {"players": [private_player, friend]}, {"players": [self.player, friend]}),
      ({"action": "read"}, {"players": [blocked, private_player]}, {"players": [blocked, self.player]}),
      ({"action": "find", "query": self.player["name"]}, {"player": private_player}, {"player": self.player}),
      ({"action": "block", "id": self.player["id"]}, {"updated": True, "player": private_player}, {"updated": True}),
      ({"action": "find", "query": self.player["name"]}, {"reason": "limited", "player": private_player}, {"reason": "limited"}),
    ):
      with self.subTest(payload=payload):
        self.assertEqual(self.request(payload, {**response, "token": self.token}), {"ok": True, **expected})

  def test_malformed_player_results_are_rejected(self):
    for response in (
      {"ok": 1, "players": []},
      {"players": None},
      {"players": [self.player, self.player]},
      {"players": [self.player] * 129},
      {"players": [{**self.player, "id": self.viewer}]},
      {"players": [{**self.player, "name": "Long name"}]},
      {"players": [{**self.player, "relation": "connected"}]},
      {"players": [{**self.player, "muted": 0}]},
      {"players": [{key: value for key, value in self.player.items() if key != "name"}]},
      {"reason": "unknown"},
    ):
      with self.subTest(response=response):
        self.assertEqual(self.request({"action": "read"}, response), {"ok": False})
    self.assertEqual(self.request({"action": "block", "id": self.player["id"]}, {"updated": 1}), {"ok": False})
    self.assertEqual(self.request({"action": "find", "query": "PlayerOne"}, {"player": None}), {"ok": False})

  def test_player_request_requires_the_viewers_device_token(self):
    self.token_path.unlink()
    self.assertEqual(self.request({"action": "read"}), {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()

  def test_unauthorized_player_request_clears_the_viewers_device_token(self):
    self.open_request.side_effect = HTTPError("", 401, "Unavailable", {}, None)
    self.assertEqual(self.request({"action": "read"}), {"ok": False, "disconnected": True})
    self.assertFalse(self.token_path.exists())
