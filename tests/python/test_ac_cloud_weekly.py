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


class AcCloudWeeklyTests(unittest.TestCase):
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
    self.current = {"start": self.start, "goals": [
      {"kind": "unlocks", "target": 5, "progress": 5},
      {"kind": "days", "target": 2, "progress": 1},
      {"kind": "bestDay", "target": 3, "progress": 3},
      {"kind": "sprint", "target": 2, "progress": 1, "minutes": 30},
      {"kind": "providers", "target": 2, "progress": 0},
    ]}
    self.previous = {"start": self.start - 7 * 24 * 60 * 60 * 1000, "goals": [
      {"kind": "unlocks", "target": 7, "progress": 5},
      {"kind": "days", "target": 2, "progress": 2},
      {"kind": "bestDay", "target": 4, "progress": 3},
      {"kind": "sprint", "target": 2, "progress": 1, "minutes": 45},
      {"kind": "providers", "target": 2, "progress": 1},
    ]}
    self.board = {"now": self.start, "weeks": [self.current, self.previous]}

  def request(self, response, payload=None):
    self.response.read.return_value = json.dumps(response).encode()
    command = {"action": "read", "scoring": "ac"} if payload is None else payload
    return ac_cloud_client.cloud_request(self.root, "weekly", self.viewer, command)

  def test_authenticates_the_read_without_sending_the_steam_id(self):
    self.assertEqual(self.request(self.board), {"ok": True, **self.board})
    self.open_request.assert_called_once()
    request = self.open_request.call_args.args[0]
    self.assertEqual(request.get_method(), "POST")
    self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/weekly")
    self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
    self.assertEqual(json.loads(request.data), {"action": "read", "scoring": "ac"})

  def test_accepts_legacy_read(self):
    self.assertEqual(self.request(self.board, {"action": "read"}), {"ok": True, **self.board})

  def test_rejects_other_commands_or_any_additional_arguments_locally(self):
    for payload in (
      {}, {"action": "list"}, {"action": "read", "scoring": "steam"}, {"action": "read", "viewer": self.viewer},
      {"action": "read", "scoring": "ac", "start": self.start},
    ):
      with self.subTest(payload=payload):
        self.assertEqual(ac_cloud_client.cloud_request(self.root, "weekly", self.viewer, payload), {"ok": False})
    self.open_request.assert_not_called()

  def test_rejects_disabled_or_invalid_responses_without_returning_scores(self):
    for reply in (
      [],
      {"reason": "disabled"},
      {**self.board, "reason": "disabled"},
      {**self.board, "viewer": self.viewer},
      {**self.board, "now": True},
      {**self.board, "now": 8_640_000_000_000_001},
      {**self.board, "now": self.start - 1},
      {**self.board, "weeks": [self.previous, self.current]},
      {**self.board, "weeks": [self.current, self.current]},
      {**self.board, "weeks": [{**self.current, "start": self.start + 1}, self.previous]},
      {**self.board, "weeks": [{**self.current, "start": float(self.start)}, self.previous]},
      {**self.board, "weeks": [{**self.current, "unlockDates": [self.start]}, self.previous]},
    ):
      with self.subTest(reply=reply):
        self.assertEqual(self.request(reply), {"ok": False})

  def test_requires_exact_goal_shapes_and_bounded_progress(self):
    unlocks, days, best_day, sprint, providers = self.current["goals"]
    for goals in (
      [days, unlocks, best_day, sprint, providers],
      [unlocks, days, best_day, sprint],
      [{**unlocks, "target": 8}, days, best_day, sprint, providers],
      [unlocks, {**days, "progress": True}, best_day, sprint, providers],
      [unlocks, days, {**best_day, "progress": 4}, sprint, providers],
      [unlocks, days, best_day, {**sprint, "minutes": 35}, providers],
      [unlocks, days, best_day, {"kind": "sprint", "target": 2, "progress": 0}, providers],
      [unlocks, days, best_day, sprint, {**providers, "target": 3}],
      [unlocks, days, best_day, sprint, {**providers, "provider": "RA"}],
    ):
      with self.subTest(goals=goals):
        self.assertEqual(self.request({**self.board, "weeks": [{**self.current, "goals": goals}, self.previous]}), {"ok": False})

  def test_rejects_an_unauthorized_device_and_removes_its_local_token(self):
    self.open_request.side_effect = HTTPError("", 401, "Unavailable", {}, None)
    self.assertEqual(self.request(None), {"ok": False, "disconnected": True})
    self.assertFalse(self.token_path.exists())
    self.open_request.reset_mock()
    self.assertEqual(self.request(self.board), {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()
