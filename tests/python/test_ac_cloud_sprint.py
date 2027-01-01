from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudSprintTests(unittest.TestCase):
  def setUp(self):
    root = self.enterContext(tempfile.TemporaryDirectory())
    self.root = Path(root)
    self.viewer = "76561190000000001"
    (self.root / f"ac-cloud-device-{self.viewer}").write_text("0" * 64, encoding="ascii")
    self.open_request = self.enterContext(patch.object(ac_cloud_client, "build_opener")).return_value.open
    self.enterContext(patch.object(ac_cloud_client, "get_backend_http_ssl_context"))
    self.reply = self.open_request.return_value.__enter__.return_value
    self.page = {"action": "detail", "pageSize": 100}
    self.key = "a" * 32
    self.other_key = "b" * 32
    self.item = {"provider": "psn", "game": "NPWR00432_00", "achievement": "psn:2"}

  def request(self, payload, response=None):
    self.reply.read.return_value = json.dumps(response).encode()
    return ac_cloud_client.cloud_request(self.root, "sprint", self.viewer, payload)

  def test_passes_through_full_delta_and_legacy_pages(self):
    for action in ("detail", "weekly_detail"):
      for known, result in (
        ([], {"keys": [self.key], "items": [self.item]}),
        ([self.key], {"keys": [self.key, self.other_key, self.key], "items": [self.key, self.item, self.key]}),
        ([], {"items": [self.item]}),
      ):
        payload = {**self.page, "action": action, "known": known}
        with self.subTest(payload=payload, result=result):
          self.assertEqual(self.request(payload, result), {"ok": True, **result})
          self.assertEqual(json.loads(self.open_request.call_args.args[0].data), payload)
    legacy = {"items": [self.item]}
    self.assertEqual(self.request(self.page, legacy), {"ok": True, **legacy})

  def test_rejects_invalid_known_before_posting(self):
    limit = [f"{i:032x}" for i in range(100)]
    for known in (None, {}, self.key, [1], [self.key + "\n"], ["A" * 32], [self.key, self.key], [*limit, self.key]):
      self.assertEqual(self.request({**self.page, "known": known}), {"ok": False})
    for payload in (
      {"action": "detail", "known": []},
      {**self.page, "offset": 10, "known": []},
      {**self.page, "action": "monthly_detail", "known": []},
      {"action": "event", "known": []},
    ):
      self.assertEqual(self.request(payload), {"ok": False})
    self.open_request.assert_not_called()
    self.assertEqual(self.request({**self.page, "known": limit}, {"items": [], "keys": []}),
                     {"ok": True, "items": [], "keys": []})

  def test_rejects_invalid_delta_responses(self):
    payload = {**self.page, "known": [self.key]}
    for response in (
      {"keys": [self.key], "items": []},
      {"keys": [self.key], "items": [self.other_key]},
      {"keys": [self.other_key], "items": [self.other_key]},
      {"keys": [self.key + "\n"], "items": [self.item]},
      {"keys": [self.key], "items": [None]},
      {"items": [self.key]},
      {"items": [self.item] * 101},
    ):
      with self.subTest(response=response):
        self.assertEqual(self.request(payload, response), {"ok": False})
