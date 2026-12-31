from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudCatalogTests(unittest.TestCase):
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
    self.catalog = {"provider": "steam", "game": "1234", "group": "base", "rows": [
      {"id": "ACH_1", "hidden": False}, {"id": 'Win a "Game"!', "points": 0, "requirement": 50}, {"id": "_HIDDEN", "grade": "gold"},
    ]}
    self.result = {"ok": True, "revision": "ae" * 32, "total": 3, "status": "provisional"}

  def request(self, payload, result=None, *, action="catalog"):
    self.response.read.return_value = json.dumps(self.result if result is None else result).encode()
    return ac_cloud_client.cloud_request(self.root, action, self.viewer, payload)

  def test_catalog_does_not_hold_the_cloud_lock_and_discards_an_obsolete_result(self):
    def disconnect(*args, **kwargs):
      self.assertFalse(ac_cloud_client._LOCK.locked())
      self.token_path.unlink()
      return self.open_request.return_value
    self.open_request.side_effect = disconnect
    self.assertEqual(self.request(self.catalog), {"ok": False})
    self.open_request.assert_called_once()

  def test_authenticates_the_catalog_post_and_filters_response(self):
    self.assertEqual(self.request(self.catalog, {**self.result, "steamId": self.viewer}), self.result)
    self.open_request.assert_called_once()
    request = self.open_request.call_args.args[0]
    self.assertEqual(request.get_method(), "POST")
    self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/catalog")
    self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
    self.assertEqual(json.loads(request.data), self.catalog)

  def test_accepts_a_full_catalog_and_enforces_its_byte_limit(self):
    rows = [{"id": f"{i:08d}"} for i in range(8192)]
    response = {**self.result, "total": len(rows), "status": "corroborated"}
    self.assertEqual(self.request({**self.catalog, "rows": rows}, response), response)
    self.assertGreater(len(self.open_request.call_args.args[0].data), 16 * 1024)
    self.open_request.reset_mock()
    too_large = [{"id": row["id"].rjust(160, "0")} for row in rows]
    self.assertEqual(self.request({**self.catalog, "rows": too_large}, response), {"ok": False})
    self.open_request.assert_not_called()

  def test_rejects_malformed_and_noncanonical_catalogs_before_http(self):
    for payload in (
      {**self.catalog, "provider": "unknown"},
      {**self.catalog, "game": "C:\\games"},
      {**self.catalog, "group": "base\n"},
      {**self.catalog, "steamId": self.viewer},
      {**self.catalog, "rows": []},
      {**self.catalog, "rows": list(reversed(self.catalog["rows"]))},
      {**self.catalog, "rows": [{"id": "DUPLICATE"}, {"id": "DUPLICATE"}]},
      {**self.catalog, "rows": [{"id": ".."}]},
      {**self.catalog, "rows": [{"id": "path/more"}]},
      {**self.catalog, "rows": [{"id": "A\n"}]},
      {**self.catalog, "rows": [{"id": "A" * 161}]},
      {**self.catalog, "rows": [{"id": "A", "points": 100_001}]},
      {**self.catalog, "rows": [{"id": "A", "points": True}]},
      {**self.catalog, "rows": [{"id": "A", "requirement": 1}]},
      {**self.catalog, "rows": [{"id": "A", "requirement": 2_147_483_648}]},
      {**self.catalog, "rows": [{"id": "A", "requirement": 2.5}]},
      {**self.catalog, "rows": [{"id": "A", "grade": "Diamond"}]},
      {**self.catalog, "rows": [{"id": "A", "hidden": 1}]},
      {**self.catalog, "rows": [{"id": "A", "earnedAt": 123}]},
      {**self.catalog, "provider": "retroachievements"},
    ):
      with self.subTest(payload=payload):
        self.assertEqual(self.request(payload), {"ok": False})
    self.open_request.assert_not_called()

  def test_rejects_failed_and_mismatched_results(self):
    for result in (
      {"error": "invalid_catalog"}, {**self.result, "ok": False}, {**self.result, "total": 2},
      {**self.result, "total": 3.0}, {**self.result, "revision": "a" * 64 + "\n"}, {**self.result, "status": "unknown"},
    ):
      with self.subTest(result=result):
        self.assertEqual(self.request(self.catalog, result), {"ok": False})

  def test_requires_device_token_and_handles_withdrawn_consent(self):
    self.open_request.side_effect = HTTPError("", 403, "Forbidden", {}, None)
    self.assertEqual(self.request(self.catalog), {"ok": False, "consentRequired": True})
    self.assertTrue(self.token_path.exists())
    self.token_path.unlink()
    self.open_request.reset_mock()
    self.assertEqual(self.request(self.catalog), {"ok": False, "disconnected": True})
    self.open_request.assert_not_called()

  def test_sync_accepts_references_within_the_worker_body_limit(self):
    unlock = {"identity": ["psn", "a" * 64, "base", "default", "unlock"], "earnedAt": 123, "evidence": {
      "objective": "b" * 64, "game": "c" * 64, "source": "observed", "total": 24, "position": 21,
      "reference": {"game": "g" * 160, "group": "b" * 160, "id": "a" * 160},
    }}
    payload = {"cursor": 1, "unlocks": [unlock] * 32}
    response = {"ok": True, "cursor": 2, "unlocks": []}
    self.assertEqual(self.request(payload, response, action="sync"), response)
    self.assertEqual(json.loads(self.open_request.call_args.args[0].data), payload)
    self.assertGreater(len(self.open_request.call_args.args[0].data), 16 * 1024)
    self.assertLessEqual(len(self.open_request.call_args.args[0].data), 64 * 1024)
    self.open_request.reset_mock()
    self.assertEqual(self.request({**payload, "unlocks": [unlock] * 100}, action="sync"), {"ok": False})
    self.open_request.assert_not_called()
    unlock["evidence"]["reference"]["group"] = "C:\\base"
    self.assertEqual(self.request(payload, action="sync"), {"ok": False})
    self.open_request.assert_not_called()
