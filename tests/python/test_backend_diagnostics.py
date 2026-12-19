from __future__ import annotations

import unittest

import _test_support  # noqa: F401
from backend import diagnostics


class BackendDiagnosticsTests(unittest.TestCase):
  def test_sanitize_known_event_preserves_safe_fields_and_drops_unsafe_fields(self) -> None:
    result = diagnostics.sanitize_diagnostic_event(
      {
        "event": " dashboard_refresh_completed ",
        "providerId": " steam ",
        "mode": " manual ",
        "durationMs": 12.9,
        "source": " live ",
        "apiKey": "secret",
        "apiKeyDraft": "draft",
        "token": "token",
        "password": "password",
        "secret": "secret",
        "Authorization": "Bearer theta",
        "url": "https://example.invalid/path?key=secret",
      },
    )

    self.assertIsNotNone(result)
    assert result is not None
    self.assertEqual(result["event"], "dashboard_refresh_completed")
    self.assertEqual(result["message"], "Dashboard refresh completed")
    self.assertEqual(
      result["fields"],
      {
        "providerId": "steam",
        "mode": "manual",
        "durationMs": 12,
        "source": "live",
      },
    )

  def test_unknown_event_returns_none(self) -> None:
    self.assertIsNone(diagnostics.sanitize_diagnostic_event({"event": "something_else"}))

  def test_resource_refresh_event_keeps_only_safe_context(self) -> None:
    result = diagnostics.sanitize_diagnostic_event({
      "event": "resource_refresh_failed",
      "providerId": "retroachievements",
      "resource": "badge-summary",
      "entryPoint": "native-game-page",
      "appId": "123",
      "forceRefresh": True,
      "durationMs": 55,
      "errorKind": "TimeoutError",
      "apiKey": "secret",
    })
    self.assertIsNotNone(result)
    assert result is not None
    self.assertEqual(result["message"], "Resource refresh failed")
    self.assertEqual(result["fields"], {
      "providerId": "retroachievements",
      "resource": "badge-summary",
      "entryPoint": "native-game-page",
      "appId": "123",
      "forceRefresh": True,
      "durationMs": 55,
      "errorKind": "TimeoutError",
    })


  def test_psn_native_diagnostics_only_accept_known_vocabulary_and_measurements(self) -> None:
    result = diagnostics.sanitize_psn_native_diagnostic({
      "stage": "psn-request",
      "outcome": "ok",
      "operation": "search",
      "appId": 2**31 + 1,
      "surface": "library",
      "durationMs": 12.9,
      "count": 10**400,
      "flags": True,
      "platform": "TOKEN",
      "viewer": "76561198000000000",
      "query": "Game title",
      "launchOptions": "/home/deck/private",
      "token": "secret",
    })
    self.assertEqual(result, {"stage": "psn-request", "outcome": "ok", "operation": "search",
                              "surface": "library", "appId": 2**31 + 1, "durationMs": 12})
    self.assertIsNone(diagnostics.sanitize_psn_native_diagnostic({"stage": "psn-request", "outcome": "private text"}))
    self.assertIsNone(diagnostics.sanitize_psn_native_diagnostic({"stage": ["psn-request"], "outcome": "ok"}))


  def test_psn_browser_trace_keeps_only_the_host_class_and_error_number(self) -> None:
    result = diagnostics.sanitize_psn_native_diagnostic({
      "stage": "psn-browser",
      "outcome": "navigation-error",
      "site": "sony-sign-in",
      "errorCode": -118,
      "surface": "qam",
      "durationMs": 20000,
      "url": "https://my.account.sony.com/?code=private",
      "state": "private",
    })
    self.assertEqual(result, {"stage": "psn-browser", "outcome": "navigation-error", "site": "sony-sign-in",
                              "errorCode": -118, "surface": "qam", "durationMs": 20000})


if __name__ == "__main__":
  unittest.main()
