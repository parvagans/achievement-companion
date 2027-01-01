from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401
from backend import ac_psn_catalog as catalog


class PsnCatalogTests(unittest.TestCase):
  npwr = "NPWR11556_00"
  other = "NPWR11556_01"
  icon = "https://image.api.playstation.com/trophy/NPWR11556_00/icon.png"

  def setUp(self):
    self.settings = Path(self.enterContext(TemporaryDirectory()))
    self.now = 2_000_000_000
    self.enterContext(patch.object(catalog, "time", lambda: self.now))

  def responses(self):
    search = [{"id": 9, "np_communication_id": self.other}, {"id": 25, "np_communication_id": self.npwr}]
    detail = {
      "trophy_set": {"id": 25, "np_communication_id": self.npwr, "name": "Game", "localized_name": None},
      "groups": [{"trophies": [{
        "psn_trophy_id": 0, "np_communication_id": self.npwr, "name": "Fallback", "localized_name": "Local",
        "localized_detail": None, "detail": "Description", "icon_url": self.icon, "psn_earned_rate": "75.4",
      }]}, {"trophies": [{
        "psn_trophy_id": 14, "np_communication_id": self.npwr, "name": "DLC",
        "icon_url": f"{self.icon}?token=remove", "psn_earned_rate": "NaN",
      }]}],
      "recent_players": [{"name": "discard", "id": "discard"}],
      "viewer_progress": {"token": "discard"},
    }
    return search, detail

  def test_exact_lookup_caches_only_normalized_definitions_per_language(self):
    with patch.object(catalog, "_request", side_effect=self.responses()) as request:
      expected = {
        "psn:0": {"name": "Local", "game": "Game", "description": "Description", "icon": self.icon, "rate": 75.4},
        "psn:14": {"name": "DLC", "game": "Game"},
      }
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "de-DE"), expected)
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "de"), expected)
      self.assertEqual([call.args[0] for call in request.call_args_list], ["/trophies", "/trophies/25"])
      self.assertEqual(request.call_args_list[0].kwargs, {"q": self.npwr, "lang": "de", "per_page": 5})
      self.assertEqual(request.call_args_list[1].kwargs, {"lang": "de"})
    self.assertNotIn(b"discard", (self.settings / "ac-psn-catalog.sqlite3").read_bytes())
    with patch.object(catalog, "_request", side_effect=self.responses()) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "es"), expected)
      self.assertEqual(request.call_args_list[1].kwargs, {"lang": "es"})

  def test_rejects_mismatched_set_and_trophy_ids_with_short_retry(self):
    search, details = self.responses()
    details["trophy_set"]["np_communication_id"] = self.other
    with patch.object(catalog, "_request", side_effect=[search, details]) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      self.assertEqual(request.call_count, 2)
    self.now += 301
    search, details = self.responses()
    details["groups"][0]["trophies"][0]["np_communication_id"] = self.other
    with patch.object(catalog, "_request", side_effect=[search, details]) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      self.assertEqual(request.call_count, 2)
    self.now += 301
    with patch.object(catalog, "_request", side_effect=self.responses()) as request:
      self.assertTrue(catalog.psn_catalog(self.settings, self.npwr, "en"))
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en")["psn:0"]["name"], "Local")
      self.assertEqual(request.call_count, 2)

  def test_misses_are_cached_and_invalid_input_does_not_query(self):
    with patch.object(catalog, "_request", return_value=[{"id": 9, "np_communication_id": self.other}]) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "ja"), {})
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr + "/", "en"), {})
      request.assert_not_called()
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      request.assert_called_once()

  def test_serves_stale_definitions_on_outage_and_bounds_entries(self):
    with patch.object(catalog, "_request", side_effect=self.responses()):
      saved = catalog.psn_catalog(self.settings, self.npwr, "en")
    self.now += 8 * catalog._DAY
    with patch.object(catalog, "_request", side_effect=TimeoutError) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), saved)
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), saved)
      request.assert_called_once()
    with patch.object(catalog, "_ENTRY_LIMIT", 1), patch.object(catalog, "_request", return_value=[]):
      self.now += catalog._DAY
      self.assertEqual(catalog.psn_catalog(self.settings, self.other, "en"), {})
    with patch.object(catalog, "_request", return_value=[]) as request:
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      request.assert_called_once()

  def test_concurrent_requests_for_the_same_set_share_a_lookup(self):
    entered, finish = Event(), Event()
    search, details = self.responses()

    def request(path, *args, **kwargs):
      if path == "/trophies":
        entered.set()
        if not finish.wait(3):
          raise TimeoutError
        return search
      return details

    with patch.object(catalog, "_request", side_effect=request) as fetch, ThreadPoolExecutor(4) as threads:
      first = threads.submit(catalog.psn_catalog, self.settings, self.npwr, "en")
      try:
        self.assertTrue(entered.wait(2))
        others = [threads.submit(catalog.psn_catalog, self.settings, self.npwr, "en") for _ in range(3)]
      finally:
        finish.set()
      expected = first.result(timeout=3)
      self.assertTrue(expected)
      self.assertTrue(all(result.result(timeout=3) == expected for result in others))
      self.assertEqual(fetch.call_count, 2)

  def test_rate_limit_pauses_other_misses_without_hiding_cached_details(self):
    with patch.object(catalog, "_request", side_effect=self.responses()):
      cached = catalog.psn_catalog(self.settings, self.npwr, "en")
    with patch.object(catalog, "_PAUSE_UNTIL", 0), patch.object(catalog, "monotonic", lambda: 100.0), \
         patch.object(catalog, "build_opener") as opener, patch.object(catalog, "get_backend_http_ssl_context"):
      connection = opener.return_value.open
      connection.side_effect = HTTPError("https://api.psray.net/trophies", 429, "Too Many Requests",
                                        {"Retry-After": "120"}, BytesIO())
      self.assertEqual(catalog.psn_catalog(self.settings, self.other, "en"), {})
      self.assertEqual(catalog.psn_catalog(self.settings, self.other, "es"), {})
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), cached)
      self.assertEqual(catalog._PAUSE_UNTIL, 220.0)
      connection.assert_called_once()

  def test_fixed_https_request_rejects_oversized_response(self):
    with patch.object(catalog, "build_opener") as opener, patch.object(catalog, "get_backend_http_ssl_context"):
      connection = opener.return_value.open
      response = connection.return_value.__enter__.return_value
      response.status = 200
      response.headers.get_content_type.return_value = "application/json"
      response.headers.get.return_value = str(catalog._MAX_RESPONSE_BYTES + 1)
      self.assertEqual(catalog.psn_catalog(self.settings, self.npwr, "en"), {})
      request = connection.call_args.args[0]
      self.assertEqual(request.full_url, f"https://api.psray.net/trophies?q={self.npwr}&lang=en&per_page=5")
      self.assertEqual(request.get_method(), "GET")
      self.assertIsNone(request.get_header("Authorization"))
      self.assertIsInstance(opener.call_args.args[0], catalog._NoRedirect)
      response.read1.assert_not_called()
