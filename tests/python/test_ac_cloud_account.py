from __future__ import annotations

import json
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_cloud_client


class AcCloudAccountTests(unittest.TestCase):
  def setUp(self):
    self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
    self.downloads = self.root / "Downloads"
    self.viewer = "76561190000000001"
    self.token = "a" * 64
    self.token_path = self.root / f"ac-cloud-device-{self.viewer}"
    self.token_path.write_text(self.token, encoding="ascii")
    self.open_request = self.enterContext(patch.object(ac_cloud_client, "build_opener")).return_value.open
    self.enterContext(patch.object(ac_cloud_client, "get_backend_http_ssl_context"))
    self.response = self.open_request.return_value.__enter__.return_value

  def account_request(self, action, **fields):
    return ac_cloud_client.cloud_request(
      self.root, "account", self.viewer, {"action": action, **fields}, downloads=self.downloads,
    )

  def test_steam_live_hint_preserves_sync_with_older_worker(self):
    self.response.read.return_value = b'{"unlocks":[],"cursor":0,"hasMore":false}'
    self.open_request.side_effect = [
      HTTPError("https://example.test", 400, "old Worker", None, None),
      self.open_request.return_value,
    ]
    payload = {"cursor": 0, "unlocks": [], "liveSteam": True}
    result = ac_cloud_client.cloud_request(self.root, "sync", self.viewer, payload)
    self.assertTrue(result["ok"])
    self.assertEqual(json.loads(self.open_request.call_args.args[0].data), {"cursor": 0, "unlocks": []})
    self.assertTrue(self.token_path.exists())

  def test_live_steam_check_uses_only_the_current_device(self):
    self.response.read.return_value = b'{"confirmed":true,"retry":false,"updated":true}'
    payload = {"key": "b" * 64, "appId": 268910, "earnedAt": 1798722367000}
    result = ac_cloud_client.cloud_request(self.root, "steamUnlock", self.viewer, payload)
    request = self.open_request.call_args.args[0]
    self.assertTrue(request.full_url.endswith("/v1/steam/unlock"))
    self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
    self.assertEqual(result, {"ok": True, "confirmed": True, "retry": False, "updated": True})

  def test_account_actions_use_authenticated_post(self):
    sign_in_url = "https://steamcommunity.com/openid/login?openid.mode=checkid_setup"
    for action, fields in (
      ("read", {}), ("pause", {}), ("stopImport", {}), ("stopAll", {}),
      ("beginDelete", {}), ("cancelDelete", {}), ("delete", {}),
      ("revoke", {"device": "0123456789abcdef"}), ("enable", {"version": 4}),
    ):
      with self.subTest(action=action):
        response = {"signInUrl": sign_in_url} if action == "beginDelete" else {}
        self.response.read.return_value = json.dumps(response).encode()
        self.assertEqual(self.account_request(action, **fields), {"ok": True, **response})
        request = self.open_request.call_args.args[0]
        self.assertEqual(request.full_url, ac_cloud_client._ORIGIN + "/v1/account")
        self.assertEqual(request.get_method(), "POST")
        self.assertEqual(request.get_header("Authorization"), f"Bearer {self.token}")
        self.assertEqual(json.loads(request.data), {"action": action, **fields})
        self.assertTrue(self.token_path.exists())

  def test_invalid_account_requests_do_not_reach_worker(self):
    for action, fields in (
      (None, {}), ([], {}), ("invalid", {}), ("read", {"steamId": self.viewer}),
      ("beginDelete", {"token": self.token}), ("export", {"cursor": 1}), ("export", {"path": "test.json"}),
      ("enable", {}), ("enable", {"version": True}), ("enable", {"version": 4.0}),
      ("enable", {"version": 2}), ("enable", {"version": 3}), ("import", {"version": 3}), ("import", {"version": 4}),
      ("revoke", {}), ("revoke", {"device": 1}), ("revoke", {"device": "A" * 16}),
      ("revoke", {"device": "0" * 15}), ("revoke", {"device": "a" * 16, "version": 1}),
    ):
      with self.subTest(action=action, fields=fields):
        self.assertEqual(self.account_request(action, **fields), {"ok": False})
    self.open_request.assert_not_called()

  def test_stop_all_and_delete_remove_only_the_current_credential_after_success(self):
    local_history = self.root / "ac-history.jsonl"
    local_history.write_text("local history", encoding="utf-8")
    other_device = self.root / "ac-cloud-device-76561190000000002"
    other_device.write_text("b" * 64, encoding="ascii")
    for action in ("stopAll", "delete"):
      with self.subTest(action=action):
        self.token_path.write_text(self.token, encoding="ascii")
        self.response.read.return_value = b'{"ok":false,"revoked":true}'
        self.assertFalse(self.account_request(action)["ok"])
        self.assertTrue(self.token_path.exists())
        self.response.read.return_value = b'{"revoked":true}'
        self.assertEqual(self.account_request(action), {"ok": True, "revoked": True})
        self.assertFalse(self.token_path.exists())
    self.assertEqual(local_history.read_text(encoding="utf-8"), "local history")
    self.assertTrue(other_device.exists())

  def test_delete_requires_a_steam_openid_url(self):
    for url in (None, "http://steamcommunity.com/openid/login", "https://steamcommunity.com/other",
                "https://steamcommunity.com@example.com/openid/login", "https://steamcommunity.com:443/openid/login"):
      with self.subTest(url=url):
        self.response.read.return_value = json.dumps({"signInUrl": url}).encode()
        self.assertEqual(self.account_request("beginDelete"), {"ok": False})
    self.assertTrue(self.token_path.exists())

  def test_unauthorized_clears_the_credential_on_authenticated_routes(self):
    for action, payload in (("status", {}), ("sync", {}), ("account", {"action": "read"}), ("disconnect", {})):
      with self.subTest(action=action):
        self.token_path.write_text(self.token, encoding="ascii")
        self.open_request.side_effect = HTTPError("", 401, "Unauthorized", {}, None)
        result = ac_cloud_client.cloud_request(self.root, action, self.viewer, payload)
        self.assertEqual(result, {"ok": False, "disconnected": True})
        self.assertFalse(self.token_path.exists())

  def test_consent_required_preserves_device(self):
    self.open_request.side_effect = HTTPError("", 403, "Forbidden", {}, None)
    result = ac_cloud_client.cloud_request(self.root, "sync", self.viewer, {})
    self.assertEqual(result, {"ok": False, "consentRequired": True})
    self.assertTrue(self.token_path.exists())

  def test_signing_in_again_replaces_an_expired_credential(self):
    new_token = "b" * 64
    sign_in_url = "https://steamcommunity.com/openid/login?openid.mode=checkid_setup"
    self.open_request.side_effect = [HTTPError("", 401, "Unauthorized", {}, None), self.open_request.return_value]
    self.response.read.return_value = json.dumps({"token": new_token, "signInUrl": sign_in_url}).encode()
    result = ac_cloud_client.cloud_request(self.root, "start", self.viewer, {})
    self.assertEqual(result, {"ok": True, "signInUrl": sign_in_url})
    self.assertEqual(self.token_path.read_text(encoding="ascii"), new_token)

  def test_status_passes_through_account_access(self):
    for access in ("sync", "off", "import"):
      with self.subTest(access=access):
        expected = {"verified": True, "access": access}
        self.response.read.return_value = json.dumps(expected).encode()
        self.assertEqual(ac_cloud_client.cloud_request(self.root, "status", self.viewer, {}), {"ok": True, **expected})

  def test_export_writes_one_private_file_with_all_pages(self):
    account = {"steamId": self.viewer, "profile": {"name": "Player"}}
    first = {"sequence": 7, "identity": ["steam", "game", "set", "mode", "achievement"], "earnedAt": 123}
    second = {**first, "sequence": 15, "earnedAt": 456, "catalog": {
      "game": "123", "group": "base", "id": "Win a Game!", "revision": "f" * 64, "status": "accepted",
    }}
    self.response.read.side_effect = [
      json.dumps({"account": account, "unlocks": [first], "cursor": 7, "hasMore": True}).encode(),
      json.dumps({"unlocks": [second], "cursor": 15, "hasMore": False}).encode(),
    ]
    result = self.account_request("export")
    self.assertEqual(set(result), {"ok", "path", "count"})
    self.assertTrue(result["ok"])
    self.assertEqual(result["count"], 2)
    self.assertEqual([json.loads(call.args[0].data) for call in self.open_request.call_args_list], [
      {"action": "export", "cursor": 0, "catalog": True, "comparisonPages": True},
      {"action": "export", "cursor": 7, "catalog": True, "comparisonPages": True},
    ])
    target = Path(result["path"])
    self.assertEqual(target.parent, self.downloads)
    self.assertTrue(target.name.startswith("ac-") and target.name.endswith(".json"))
    self.assertNotIn(self.viewer, target.name)
    self.assertNotIn(self.token, target.read_text(encoding="utf-8"))
    if os.name == "posix":
      self.assertEqual(stat.S_IMODE(target.stat().st_mode), 0o600)
      self.assertEqual(target.stat().st_uid, self.root.stat().st_uid)
    document = json.loads(target.read_text(encoding="utf-8"))
    self.assertEqual(document.pop("account"), account)
    self.assertEqual(document.pop("unlocks"), [first, second])
    self.assertTrue(document.pop("exportedAt").endswith("Z"))
    self.assertEqual(document, {})
    self.assertEqual(list(self.downloads.iterdir()), [target])

  def test_empty_exports_use_unique_file_names(self):
    self.response.read.return_value = b'{"account":{},"unlocks":[],"cursor":0,"hasMore":false}'
    first = self.account_request("export")
    second = self.account_request("export")
    self.assertEqual(first["count"], 0)
    self.assertEqual(second["count"], 0)
    self.assertNotEqual(first["path"], second["path"])
    self.assertEqual(sorted(self.downloads.iterdir()), sorted((Path(first["path"]), Path(second["path"]))))

  def test_invalid_pagination_and_revoked_token_never_write_file(self):
    first = {"sequence": 1, "identity": ["steam", "game", "set", "mode", "achievement"], "earnedAt": 123}
    initial = json.dumps({"account": {}, "unlocks": [first], "cursor": 1, "hasMore": True}).encode()
    invalid_catalog = {**first, "sequence": 2, "catalog": {
      "game": "123", "group": "base", "id": "Win a Game!", "revision": None, "status": "pending", "token": self.token,
    }}
    for response in (
      b'{"unlocks":[],"cursor":1,"hasMore":true}',
      b'{"unlocks":[],"cursor":2,"hasMore":false}',
      json.dumps({"unlocks": [first], "cursor": 1, "hasMore": False}).encode(),
      json.dumps({"unlocks": [invalid_catalog], "cursor": 2, "hasMore": False}).encode(),
      b'invalid json',
      HTTPError("", 401, "Unauthorized", {}, None),
    ):
      with self.subTest(response=response):
        self.token_path.write_text(self.token, encoding="ascii")
        self.response.read.side_effect = [initial, response]
        result = self.account_request("export")
        self.assertFalse(result["ok"])
        if isinstance(response, HTTPError):
          self.assertTrue(result["disconnected"])
          self.assertFalse(self.token_path.exists())
        self.assertFalse(self.downloads.exists())

  def test_export_bounds_and_failed_publication_leave_no_partial_file(self):
    self.response.read.return_value = b'{"account":{},"unlocks":[],"cursor":0,"hasMore":false}'
    with patch.object(ac_cloud_client, "_EXPORT_SIZE_LIMIT", 1):
      self.assertEqual(self.account_request("export"), {"ok": False})
    with patch.object(ac_cloud_client, "_EXPORT_PAGE_LIMIT", 1):
      self.assertEqual(self.account_request("export"), {"ok": False})
    with patch.object(ac_cloud_client, "_EXPORT_TIMEOUT", 0):
      self.assertEqual(self.account_request("export"), {"ok": False})
    self.assertFalse(self.downloads.exists())
    with patch.object(ac_cloud_client.os, "link", side_effect=OSError):
      self.assertEqual(self.account_request("export"), {"ok": False})
    self.assertEqual(list(self.downloads.iterdir()), [])

  def test_export_leaves_other_device_requests_unblocked_and_checks_token_before_publication(self):
    def replace_token(_size):
      self.assertTrue(ac_cloud_client._LOCK.acquire(blocking=False))
      ac_cloud_client._LOCK.release()
      self.token_path.write_text("b" * 64, encoding="ascii")
      return b'{"account":{},"unlocks":[],"cursor":0,"hasMore":false}'

    self.response.read.side_effect = replace_token
    self.assertEqual(self.account_request("export"), {"ok": False})
    self.assertFalse(self.downloads.exists())

  def test_export_does_not_publish_when_device_is_revoked_during_file_write(self):
    self.response.read.return_value = b'{"account":{},"unlocks":[],"cursor":0,"hasMore":false}'

    def revoke_token(_descriptor):
      self.assertTrue(ac_cloud_client._LOCK.acquire(blocking=False))
      ac_cloud_client._LOCK.release()
      self.token_path.unlink()

    with patch.object(ac_cloud_client.os, "fsync", side_effect=revoke_token):
      self.assertEqual(self.account_request("export"), {"ok": False})
    self.assertEqual(list(self.downloads.iterdir()), [])
