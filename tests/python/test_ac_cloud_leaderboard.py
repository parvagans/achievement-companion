from __future__ import annotations

import json
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudLeaderboardTests(unittest.TestCase):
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
    self.start = int(datetime(2026, 12, 21, tzinfo=timezone.utc).timestamp() * 1000)
    self.command = {"action": "read", "scope": "community", "offset": 0, "includeIds": True, "verified": True, "scoring": "ac"}
    self.first = {"id": "AC-00000000000000AB1234", "name": "AC-AB1234", "weeklyXp": 270, "points": 0, "rank": 1, "level": 2, "self": False}
    self.own_entry = {"id": "AC-00000000000000AB1235", "name": "d_", "weeklyXp": 270, "points": 2, "rank": 1, "level": 3, "self": True}
    self.third = {"id": "AC-00000000000000AB1236", "name": "OtherPlayer", "weeklyXp": 150, "points": 2, "rank": 3, "level": 4, "self": False}
    self.board = {"now": self.start + 1, "start": self.start, "total": 3, "position": 2, "rank": 1, "points": 2,
                  "weeklyXp": 270, "unlocks": 12, "milestones": 2, "providers": 3, "level": 3, "xp": 512,
                  "entries": [self.first, self.own_entry, self.third]}

  def request(self, response, command=None):
    self.response.read.return_value = json.dumps(response).encode()
    return ac_cloud_client.cloud_request(self.root, "leaderboard", self.viewer, self.command if command is None else command)

  def test_authenticates_the_ac_scoring_read_and_accepts_an_xp_tie_across_different_challenge_totals(self):
    for scope in ("community", "following", "friends"):
      with self.subTest(scope=scope):
        self.open_request.reset_mock()
        command = {**self.command, "scope": scope}
        self.assertEqual(self.request(self.board, command), {"ok": True, **self.board})
        self.open_request.assert_called_once()
        request = self.open_request.call_args.args[0]
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/leaderboard")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
        self.assertEqual(json.loads(request.data), command)

  def test_accepts_lifetime_ordering_and_checks_the_viewers_score(self):
    command = {**self.command, "period": "lifetime"}
    entries = [
      {**self.third, "rank": 1, "xp": 777},
      {**self.own_entry, "rank": 2, "xp": 512},
      {**self.first, "rank": 3, "xp": 411},
    ]
    board = {**self.board, "rank": 2, "entries": entries}
    self.assertEqual(self.request(board, command), {"ok": True, **board})
    self.assertEqual(json.loads(self.open_request.call_args.args[0].data), command)
    self.assertEqual(self.request(board), {"ok": False})
    board["entries"][1]["xp"] = 511
    self.assertEqual(self.request(board, command), {"ok": False})

  def test_actionable_rankings_accept_only_distinct_public_player_ids(self):
    missing_id = {key: value for key, value in self.first.items() if key != "id"}
    for first in (missing_id, {**self.first, "id": self.viewer}, {**self.first, "id": self.own_entry["id"]}):
      wrong = {**self.board, "entries": [first, self.own_entry, self.third]}
      self.assertEqual(self.request(wrong), {"ok": False})

  def test_accepts_a_tied_rank_on_a_later_page_and_a_page_beyond_the_end(self):
    own_entry = {**self.own_entry, "rank": 3}
    later = {**self.board, "total": 11, "rank": 3, "position": 11, "entries": [own_entry]}
    self.assertEqual(self.request(later, {**self.command, "offset": 10}), {"ok": True, **later})
    past_end = {**later, "entries": []}
    self.assertEqual(self.request(past_end, {**self.command, "offset": 1_000_000}), {"ok": True, **past_end})

  def test_accepts_an_unranked_player_and_an_empty_leaderboard(self):
    unranked = {**self.board, "total": 2, "rank": 0, "position": 0,
                "entries": [self.first, {**self.third, "rank": 2}]}
    empty = {**unranked, "total": 0, "level": 1, "xp": 0, "points": 0, "weeklyXp": 0, "unlocks": 0,
             "milestones": 0, "providers": 0, "entries": []}
    for board in (unranked, empty):
      self.assertEqual(self.request(board), {"ok": True, **board})

  def test_accepts_all_milestone_bonuses_and_eight_active_providers_at_the_correct_lifetime_level(self):
    board = {**self.board, "total": 1, "position": 1, "points": 3, "unlocks": 100, "milestones": 5, "providers": 8,
             "weeklyXp": 1325, "xp": 1500, "level": 7,
             "entries": [{**self.own_entry, "points": 3, "weeklyXp": 1325, "level": 7}]}
    self.assertEqual(self.request(board), {"ok": True, **board})

  def test_rejects_mutations_invalid_offsets_and_extra_request_fields_locally(self):
    for command in (
      {},
      {**self.command, "action": "join"},
      {**self.command, "action": "leave"},
      {**self.command, "scope": "all"},
      {**self.command, "offset": -10},
      {**self.command, "offset": 1_000_010},
      {**self.command, "offset": 11},
      {**self.command, "offset": 10.0},
      {**self.command, "offset": False},
      {**self.command, "steamId": self.viewer},
      {key: value for key, value in self.command.items() if key != "includeIds"},
      {key: value for key, value in self.command.items() if key != "verified"},
      {key: value for key, value in self.command.items() if key != "scoring"},
      {**self.command, "includeIds": False},
      {**self.command, "includeIds": 1},
      {**self.command, "verified": False},
      {**self.command, "verified": 1},
      {**self.command, "scoring": "steam"},
    ):
      with self.subTest(command=command):
        self.assertEqual(self.request({}, command), {"ok": False})
    self.open_request.assert_not_called()

  def test_rejects_disabled_or_malformed_responses_without_returning_scores(self):
    legacy = {key: value for key, value in self.board.items() if key not in ("weeklyXp", "unlocks", "milestones", "providers")}
    legacy["verification"] = "verified"
    legacy["entries"] = [{key: value for key, value in entry.items() if key != "weeklyXp"} for entry in self.board["entries"]]
    for reply in (
      {"reason": "disabled"},
      legacy,
      {**self.board, "joined": True},
      {**self.board, "now": self.start - 1},
      {**self.board, "now": 8_640_000_000_000_001},
      {**self.board, "start": self.start + 1},
      {**self.board, "start": float(self.start)},
      {**self.board, "total": 2**53},
      {**self.board, "rank": None},
      {**self.board, "rank": 3},
      {**self.board, "rank": 0},
      {**self.board, "rank": 0, "position": 0},
      {**self.board, "position": 4},
      {**self.board, "points": True},
      {**self.board, "points": 4},
      {**self.board, "verification": "verified"},
      {**self.board, "level": 2},
      {**self.board, "level": 3.0},
      {**self.board, "xp": -1},
      {**self.board, "xp": True},
      {**self.board, "xp": 10.1},
      {**self.board, "xp": 2**53},
      {**self.board, "xp": 250, "level": 2},
      {**self.board, "weeklyXp": 269},
      {**self.board, "weeklyXp": 270.0},
      {**self.board, "unlocks": -1},
      {**self.board, "unlocks": 13},
      {**self.board, "milestones": 1, "weeklyXp": 220},
      {**self.board, "providers": 9},
      {**self.board, "providers": True},
      {**self.board, "entries": [self.first, self.own_entry]},
      {**self.board, "entries": [{**self.first, "name": "AC-ab1234"}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "name": "AC-0123456789ABCDEF1234"}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "steamId": self.viewer}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "weeklyXp": None}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "weeklyXp": 269}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "weeklyXp": 150, "points": 1}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "level": 1}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "level": 0}, self.own_entry, self.third]},
      {**self.board, "entries": [{**self.first, "level": True}, self.own_entry, self.third]},
      {**self.board, "entries": [self.first, {**self.own_entry, "level": 4}, self.third]},
      {**self.board, "entries": [self.first, {**self.own_entry, "self": False}, self.third]},
      {**self.board, "entries": [self.own_entry, self.first, self.third]},
      {**self.board, "entries": [self.first, {**self.own_entry, "points": 1}, self.third]},
      {**self.board, "entries": [{**self.first, "weeklyXp": 275}, {**self.own_entry, "weeklyXp": 275}, self.third]},
      {**self.board, "entries": [self.first, self.own_entry, {**self.third, "rank": 2}]},
    ):
      with self.subTest(reply=reply):
        self.assertEqual(self.request(reply), {"ok": False})

  def test_revoked_device_cannot_read_the_leaderboard(self):
    self.open_request.side_effect = HTTPError("", 401, "Unavailable", {}, None)
    self.assertEqual(self.request(None), {"ok": False, "disconnected": True})
    self.assertFalse(self.token_path.exists())
    self.open_request.reset_mock()
    self.assertEqual(self.request(self.board), {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()
