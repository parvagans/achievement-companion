from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudProfileTests(unittest.TestCase):
  def setUp(self):
    temp = tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.root = Path(temp.name)
    self.viewer = "76561190000000001"
    self.test_token = "0" * 64
    self.token_path = self.root / f"ac-cloud-device-{self.viewer}"
    self.token_path.write_text(self.test_token, encoding="ascii")
    self.open_request = self.enterContext(patch.object(ac_cloud_client, "build_opener")).return_value.open
    self.enterContext(patch.object(ac_cloud_client, "get_backend_http_ssl_context"))
    self.response = self.open_request.return_value.__enter__.return_value

  def test_profile_actions_use_authenticated_post_without_steam_id(self):
    profile = {"id": "test-profile", "name": "New Name", "prompted": True, "revision": 2}
    for payload, expected in (
      ({"action": "read"}, {"profile": None}),
      ({"action": "read", "stats": True}, {"profile": {**profile, "stats": {"unlocks": 4, "completions": 1, "streak": 0}}}),
      ({"action": "ensure"}, {"profile": profile}),
      ({"action": "later"}, {"profile": profile}),
      ({"action": "rename", "name": "d_", "revision": 0}, {"profile": {**profile, "name": "d_"}}),
      ({"action": "rename", "name": "é" * 128, "revision": 2**53 - 1}, {"profile": profile}),
    ):
      with self.subTest(operation=payload["action"]):
        self.open_request.reset_mock()
        self.response.read.return_value = json.dumps(expected).encode()
        result = ac_cloud_client.cloud_request(self.root, "profile", self.viewer, payload)
        self.assertEqual(result, {"ok": True, **expected})
        self.open_request.assert_called_once()
        request = self.open_request.call_args.args[0]
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/profile")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {self.test_token}")
        self.assertEqual(json.loads(request.data), payload)

  def test_rejects_malformed_profiles_before_network_request(self):
    for payload in (
      {},
      {"action": []},
      {"action": "unknown"},
      {"action": "read", "steamId": self.viewer},
      {"action": "read", "stats": False},
      {"action": "ensure", "stats": True},
      {"action": "ensure", "name": "New Name"},
      {"action": "later", "revision": 0},
      {"action": "rename", "name": "New Name"},
      {"action": "rename", "name": "New Name", "revision": 0, "steamId": self.viewer},
      {"action": "rename", "name": "a" * 129, "revision": 0},
      {"action": "rename", "name": 1, "revision": 0},
      {"action": "rename", "name": "New Name", "revision": True},
      {"action": "rename", "name": "New Name", "revision": 1.0},
      {"action": "rename", "name": "New Name", "revision": -1},
      {"action": "rename", "name": "New Name", "revision": 2**53},
    ):
      with self.subTest(payload=payload):
        result = ac_cloud_client.cloud_request(self.root, "profile", self.viewer, payload)
        self.assertEqual(result, {"ok": False})
    self.open_request.assert_not_called()

  def test_passes_through_user_correctable_responses(self):
    for expected in (
      {"reason": "invalid"},
      {"reason": "blocked"},
      {"reason": "limited", "retryAt": 123},
      {"reason": "taken"},
      {"reason": "stale", "profile": {"id": "test-profile", "name": "Current", "prompted": True, "revision": 3}},
    ):
      with self.subTest(reason=expected["reason"]):
        self.response.read.return_value = json.dumps(expected).encode()
        result = ac_cloud_client.cloud_request(
          self.root, "profile", self.viewer, {"action": "rename", "name": "New Name", "revision": 2}
        )
        self.assertEqual(result, {"ok": True, **expected})

  def test_profile_unauthorized_clears_device_token(self):
    self.open_request.side_effect = HTTPError("", 401, "Unavailable", {}, None)
    result = ac_cloud_client.cloud_request(self.root, "profile", self.viewer, {"action": "read"})
    self.assertEqual(result, {"ok": False, "disconnected": True})
    self.assertFalse(self.token_path.exists())

  def test_profile_without_device_token_is_disconnected(self):
    result = ac_cloud_client.cloud_request(self.root, "profile", "76561190000000002", {"action": "read"})
    self.assertEqual(result, {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()
