from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudComparisonTests(unittest.TestCase):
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
    self.player_id = "AC-0123456789ABCDEF1234"
    self.set = {"key": "ab" * 32, "total": 4}
    self.read = {"action": "read", "id": self.player_id, **self.set}
    self.publish = {"action": "publish", **self.set, "bits": "1010"}

  def request(self, command, response=None):
    if response is not None:
      self.response.read.return_value = json.dumps(response).encode()
    return ac_cloud_client.cloud_request(self.root, "comparison", self.viewer, command)

  def test_showcase_and_head_to_head_use_only_the_active_device(self):
    peer = {"action": "matchup", "id": self.player_id}
    own = {"action": "matchup"}
    recovery = {"action":"missingSets","id":self.player_id,"keys":[self.set["key"]]}
    sets = {"sets":[[self.set["key"],4]]}
    self.assertEqual(self.request(recovery, sets), {"ok":True, **sets})
    self.assertFalse(self.request(recovery, {"sets":[["f"*64,4]]})["ok"])
    pin = {"action": "pin", **self.set, "award": 0, "slot": 2}
    response = {"self": False, "xp": 30, "goals": 0, "myXp": 35, "myGoals": 1,
                "games": [[self.set["key"], 4, 1, 3]], "pins": [[self.set["key"], 4, 0, 2]]}
    self.assertEqual(self.request(peer, response), {"ok": True, **response})
    self.assertEqual(self.request(own, {**response,"self": True})["xp"], 30)
    for award in (-2, -1, 0, 3):
      self.assertEqual(self.request({**pin,"award":award}, {"updated":True}), {"ok":True,"updated":True})
    for invalid in ({**pin,"slot":True}, {**pin,"slot":3}, {**pin,"award":4}, {**peer,"id":""}, {**pin,"title":"custom"}):
      self.open_request.reset_mock()
      self.assertFalse(self.request(invalid)["ok"])
      self.open_request.assert_not_called()
    for change in ({"self":True}, {"goals":4}, {"myXp":-1}, {"pins":[["a",3,1,1]]},
                   {"games":[[self.set["key"],4,5,0]]}):
      self.assertFalse(self.request(peer, {**response, **change})["ok"])

  def test_matchup_preserves_public_pin_details_without_private_unlock_fields(self):
    peer = {"action": "matchup", "id": self.player_id}
    award = {"slot": 2, "provider": "psn", "game": "NPWR00001_00", "achievement": "psn:1",
             "display": {"name": "First Victory", "rate": 0.6}}
    response = {"self": False, "xp": 30, "goals": 0, "myXp": 35, "myGoals": 1,
                "games": [], "pins": [[self.set["key"], 1, -3, 2]],
                "pinAwards": [{**award, "slot": 0}, {**award, "at": 1780000000000, "hash": self.set["key"]}]}
    self.assertEqual(self.request(peer, response)["pinAwards"], [award])

  def test_commands_use_authenticated_post_without_steam_id(self):
    updated = {"updated": True}
    for payload, response in (
      (self.read, {"bits": "0000"}),
      (self.publish, updated),
      ({**self.publish, "total": 8192, "bits": "1" * 8192}, updated),
    ):
      with self.subTest(action=payload["action"], total=payload.get("total")):
        self.open_request.reset_mock()
        self.assertEqual(self.request(payload, response), {"ok": True, **response})
        self.open_request.assert_called_once()
        request = self.open_request.call_args.args[0]
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/comparison")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
        self.assertEqual(json.loads(request.data), payload)

  def test_malformed_commands_are_rejected_before_network_access(self):
    for payload in (
      None,
      {**self.read, "name": "PlayerOne"},
      {**self.read, "id": self.player_id.lower()},
      {**self.read, "id": self.player_id + "\n"},
      {**self.read, "bits": "1010"},
      {**self.read, "key": self.read["key"].upper()},
      {**self.read, "key": self.read["key"] + "\n"},
      {**self.read, "total": 0},
      {**self.read, "total": 8193},
      {**self.read, "total": True},
      {**self.read, "total": 4.0},
      {**self.read, "action": "stopAll"},
      {"action": "list", **self.set, "offset": 0},
      {**self.read, "action": []},
      {**self.publish, "action": "share"},
      {**self.publish, "id": self.player_id},
      {**self.publish, "count": 2},
      {**self.publish, "scope": "details", "version": 1},
      {"action": "publish", **self.set},
      {**self.publish, "bits": "10100"},
      {**self.publish, "bits": "10\n1"},
      {**self.publish, "bits": None},
    ):
      with self.subTest(payload=payload):
        self.assertEqual(self.request(payload), {"ok": False})
    self.open_request.assert_not_called()

  def test_reply_exposes_only_completion_bits_or_the_command_outcome(self):
    private = {"name": "PlayerOne", "steamId": self.viewer, "token": self.token, "provider": "RA", "achievementIds": [1, 2]}
    for payload, response, expected in (
      (self.read, {"bits": "0101", "count": 2, "expiresAt": 1780000000000}, {"bits": "0101"}),
      (self.publish, {"updated": True, "bits": "1010"}, {"updated": True}),
    ):
      with self.subTest(payload=payload):
        self.assertEqual(self.request(payload, {**response, **private}), {"ok": True, **expected})
    for reason in ("unavailable", "limited", "missing", "disabled"):
      with self.subTest(reason=reason):
        self.assertEqual(self.request(self.read, {"reason": reason, "bits": "0101", **private}), {"ok": True, "reason": reason})

  def test_reply_rejects_malformed_values_and_mismatches_with_the_command(self):
    for payload, response in (
      (self.read, []),
      (self.read, {"ok": 1, "bits": "1010"}),
      (self.read, {"bits": "010"}),
      (self.read, {"bits": "010\n"}),
      (self.read, {"bits": [0, 1, 0, 1]}),
      (self.read, {"bits": None}),
      (self.read, {"reason": "full", "bits": "1010"}),
      (self.read, {"updated": True}),
      (self.publish, {"updated": 1}),
      (self.publish, {"bits": "1010"}),
    ):
      with self.subTest(response=response):
        self.assertEqual(self.request(payload, response), {"ok": False})

  def test_comparison_requires_the_viewers_device_token(self):
    self.token_path.unlink()
    self.assertEqual(self.request(self.read), {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()
