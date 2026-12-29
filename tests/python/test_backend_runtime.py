from __future__ import annotations

import asyncio
import base64
import importlib.util
import io
import json
import os
import re
import shutil
import ssl
import sys
import tempfile
import threading
import types
import unittest
import urllib.error
import urllib.request
import uuid
import zipfile
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401
import backend.http as backend_http
import backend.secrets as backend_secrets
import backend.tls as backend_tls


ROOT_DIR = Path(__file__).resolve().parents[2]
SCRIPT_DIR = ROOT_DIR / "scripts"
if str(SCRIPT_DIR) not in sys.path:
  sys.path.insert(0, str(SCRIPT_DIR))

import package_release  # type: ignore  # noqa: E402


class FakeDeckyLogger:
  def info(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    return

  def warning(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    return

  def error(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    return


class CapturingDeckyLogger:
  def __init__(self) -> None:
    self.records: list[tuple[str, str]] = []

  def _capture(self, level: str, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    message = args[0] if args else ""
    if len(args) > 1:
      try:
        message = message % args[1:]
      except Exception:
        message = " ".join(str(arg) for arg in args)
    self.records.append((level, str(message)))

  def info(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    self._capture("info", *args, **kwargs)

  def warning(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    self._capture("warning", *args, **kwargs)

  def error(self, *args, **kwargs) -> None:  # noqa: ANN002, ANN003
    self._capture("error", *args, **kwargs)


FAKE_DECKY = types.SimpleNamespace(
  DECKY_PLUGIN_SETTINGS_DIR="",
  DECKY_PLUGIN_LOG_DIR="",
  logger=FakeDeckyLogger(),
)
sys.modules["decky"] = FAKE_DECKY


def load_main_module(settings_dir: Path, logs_dir: Path | None = None) -> types.ModuleType:
  if logs_dir is None:
    logs_dir = Path(tempfile.gettempdir()) / f"achievement-companion-test-logs-{uuid.uuid4().hex}"
  FAKE_DECKY.DECKY_PLUGIN_SETTINGS_DIR = str(settings_dir)
  FAKE_DECKY.DECKY_PLUGIN_LOG_DIR = str(logs_dir)
  module_name = f"achievement_companion_main_{uuid.uuid4().hex}"
  spec = importlib.util.spec_from_file_location(module_name, ROOT_DIR / "main.py")
  if spec is None or spec.loader is None:
    raise RuntimeError("Unable to load main.py.")

  module = importlib.util.module_from_spec(spec)
  sys.modules[module_name] = module
  spec.loader.exec_module(module)
  scheduler_factory = module.RaScheduler
  module.RaScheduler = lambda **kwargs: scheduler_factory(**{"jitter": lambda: 0, **kwargs})
  return module


def write_legacy_secret_record(module: types.ModuleType, provider_key: str, api_key: str) -> None:
  payload = base64.urlsafe_b64encode(json.dumps({"apiKey": api_key}).encode("utf-8")).decode("ascii")
  module._write_json_file(  # type: ignore[attr-defined]
    module.SECRETS_PATH,
    {
      "version": 1,
      provider_key: {
        "version": 1,
        "payload": payload,
      },
    },
  )


def write_malformed_text(path: Path, text: str) -> None:
  path.parent.mkdir(parents=True, exist_ok=True)
  path.write_text(text, encoding="utf-8")


class BackendRuntimeTests(unittest.TestCase):
  def test_comparison_progress_is_separate_from_signed_in_user(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      module._load_provider_config = lambda _: {"username": "alice"}
      module._load_secret_api_key = lambda _: "stored"
      plugin = module.Plugin()
      calls = []

      async def request(**kwargs):
        calls.append(kwargs)
        return {"ID": 3}

      plugin._request_ra = request
      player = {"viewer": "alice", "action": "game", "user": "bob", "game": "3"}
      self.assertEqual(asyncio.run(plugin.compare_ra_achievements(player)), {"ID": 3})
      self.assertEqual(calls[0]["query"], {"u": "bob", "g": "3", "a": 1})
      self.assertEqual(calls[0]["auth_query"], {"y": "stored"})
      asyncio.run(plugin.compare_ra_achievements({"viewer": "alice", "action": "following"}))
      self.assertEqual(calls[1]["path"], "API_GetUsersIFollow.php")
      for bad in [{"viewer": "other"}, {"user": ""}, {"game": "1&u=alice"}, {"action": "unsupported"}]:
        self.assertIsNone(asyncio.run(plugin.compare_ra_achievements({**player, **bad})))
      self.assertEqual(len(calls), 2)

  def setUp(self) -> None:
    self._original_read_machine_id_text = backend_secrets._read_machine_id_text
    backend_secrets._read_machine_id_text = lambda: "test-machine-id"  # type: ignore[assignment]

  def tearDown(self) -> None:
    backend_secrets._read_machine_id_text = self._original_read_machine_id_text  # type: ignore[assignment]

  def test_unload_cleans_other_services_after_coordinator_failure(self):
    with tempfile.TemporaryDirectory() as root:
      module=load_main_module(Path(root));plugin=module.Plugin();calls=[]
      class Service:
        def __init__(self,name):self.name=name
        async def close(self):
          calls.append(self.name)
          if self.name=="resources":raise OSError("durability failure")
      plugin._ra_resources=Service("resources");plugin._ra_history=Service("history");plugin._ra_requests=Service("scheduler")
      with patch.object(module,"_cleanup_prepared_update_artifacts",lambda:calls.append("artifacts")):
        with self.assertRaises(OSError):asyncio.run(plugin._unload())
      self.assertEqual(calls,["resources","history","scheduler","artifacts"])

  def test_secret_record_fixture_uses_the_machine_id_reader(self) -> None:
    self.assertEqual(backend_secrets._resolve_seed_text("unused-settings-path"), "test-machine-id")

  def test_authenticated_endpoint_lists_cover_current_provider_clients(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))

    for provider, source_path, allowed_paths in (
      (
        "RetroAchievements",
        ROOT_DIR / "src" / "providers" / "retroachievements" / "client" / "client.ts",
        module.RETROACHIEVEMENTS_API_PATHS,
      ),
      (
        "Steam",
        ROOT_DIR / "src" / "providers" / "steam" / "client" / "client.ts",
        module.STEAM_API_PATHS,
      ),
    ):
      with self.subTest(provider=provider):
        client_source = source_path.read_text(encoding="utf-8")
        client_paths = set(re.findall(r'const [A-Z_]+_PATH = "([^"]+)";', client_source))
        self.assertGreater(len(client_paths), 0)
        self.assertEqual(client_paths, allowed_paths)

  def test_authenticated_rpcs_reject_unlisted_paths_before_secret_lookup(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      module._load_secret_api_key = lambda _provider_id: self.fail("Secret was read for an invalid endpoint")  # type: ignore[attr-defined,assignment]
      plugin = module.Plugin()

      for method, path in (
        (plugin.request_retroachievements_json, "https://example.invalid/capture"),
        (plugin.request_retroachievements_json, "//example.invalid/capture"),
        (plugin.request_retroachievements_json, "API_Unknown.php"),
        (plugin.request_steam_json, "https://example.invalid/capture"),
        (plugin.request_steam_json, "//example.invalid/capture"),
        (plugin.request_steam_json, "ISteamUser/Unknown/v1/"),
      ):
        with self.subTest(path=path), self.assertRaisesRegex(RuntimeError, "allowed API endpoint"):
          asyncio.run(method({"path": path}))

  def test_retroachievements_target_user_is_not_overwritten_by_authentication(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      calls: list[dict[str, object]] = []
      module._build_retroachievements_config_view = lambda _config, _has_key: {  # type: ignore[attr-defined,assignment]
        "username": "signed-in-user",
        "hasApiKey": True,
      }
      module._load_provider_config = lambda _provider_id: {}  # type: ignore[attr-defined,assignment]
      module._load_secret_api_key = lambda _provider_id: "stored-key"  # type: ignore[attr-defined,assignment]
      module._request_json = lambda **kwargs: calls.append(kwargs) or {"User": "target-user"}  # type: ignore[attr-defined,assignment]
      original_to_thread = module.asyncio.to_thread  # type: ignore[attr-defined]

      async def run_inline(function, *args, **kwargs):  # noqa: ANN001, ANN002, ANN003
        return function(*args, **kwargs)

      module.asyncio.to_thread = run_inline  # type: ignore[attr-defined,assignment]
      try:
        request = module.Plugin().request_retroachievements_json({
          "path": "API_GetUserProfile.php",
          "query": {"u": "target-user-ulid"},
        })
        response = asyncio.run(request)
        signed_in_request = module.Plugin().request_retroachievements_json({
          "path": "API_GetGameInfoAndUserProgress.php",
          "query": {"i": 1234},
        })
        asyncio.run(signed_in_request)
      finally:
        module.asyncio.to_thread = original_to_thread  # type: ignore[attr-defined,assignment]

      self.assertEqual(response, {"User": "target-user"})
      self.assertEqual(calls[0]["query"], {"u": "target-user-ulid"})
      self.assertEqual(calls[0]["auth_query"], {"y": "stored-key"})
      self.assertEqual(calls[1]["auth_query"], {"u": "signed-in-user", "y": "stored-key"})

  def test_observed_sessions_survive_restart_and_reject_old_account_writes(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      username = "alice"
      module._load_provider_config = lambda _provider_id: {"username": username}
      module._load_secret_api_key = lambda _provider_id: "stored-key"
      plugin = module.Plugin()
      initial = asyncio.run(plugin.read_retroachievements_observed_sessions({}))
      rows = [{"gameId": "42", "observedAt": 1700000000000, "heartbeatAt": 1699999999000, "endedAt": 1700000001000}]
      self.assertTrue(asyncio.run(plugin.write_retroachievements_observed_sessions({"scope": initial["scope"], "sessions": rows})))
      self.assertEqual(asyncio.run(module.Plugin().read_retroachievements_observed_sessions({}))["sessions"], rows)
      username = "bob"
      self.assertEqual(asyncio.run(plugin.read_retroachievements_observed_sessions({}))["sessions"], [])
      self.assertFalse(asyncio.run(plugin.write_retroachievements_observed_sessions({"scope": initial["scope"], "sessions": rows})))
      username = "alice"
      self.assertEqual(asyncio.run(plugin.read_retroachievements_observed_sessions({}))["sessions"], rows)
      self.assertFalse(asyncio.run(plugin.write_retroachievements_observed_sessions({"scope": initial["scope"], "sessions": rows * 13})))

  def test_blocking_provider_and_rom_calls_leave_event_loop_responsive(self) -> None:
    scenarios = (
      ("request_retroachievements_json", {"path": "API_GetUserProfile.php"}),
      ("validate_retroachievements_credentials", {"username": "alice", "apiKey": "draft-key"}),
      ("validate_steam_credentials", {"steamId64": "76561198000000000", "apiKey": "draft-key"}),
      ("get_steam_shortcut_rom_hash", {"appId": "12345", "consoleId": 18}),
    )
    for method_name, payload in scenarios:
      with self.subTest(method=method_name), tempfile.TemporaryDirectory() as temp_dir:
        module = load_main_module(Path(temp_dir))
        started = threading.Event()
        release = threading.Event()

        def blocking_request_json(**kwargs: object) -> dict[str, object]:
          started.set()
          if not release.wait(timeout=5):
            raise TimeoutError("Provider mock was not released while the event loop ran.")
          if kwargs.get("path") == "ISteamUser/GetPlayerSummaries/v2/":
            return {"response": {"players": [{"steamid": "76561198000000000"}]}}
          return {"ok": True}

        def blocking_rom_hash(app_id: str, console_id: int) -> dict[str, str]:
          self.assertEqual(console_id, 18)
          started.set()
          if not release.wait(timeout=5):
            raise TimeoutError("ROM hash mock was not released while the event loop ran.")
          return {"appId": app_id}

        module._build_retroachievements_config_view = lambda _config, _has_key: {  # type: ignore[attr-defined,assignment]
          "username": "alice",
          "hasApiKey": True,
        }
        module._load_provider_config = lambda _provider_id: {}  # type: ignore[attr-defined,assignment]
        module._load_secret_api_key = lambda _provider_id: "stored-key"  # type: ignore[attr-defined,assignment]
        module._request_json = blocking_request_json  # type: ignore[attr-defined,assignment]
        module._load_steam_shortcut_rom_hash = blocking_rom_hash  # type: ignore[attr-defined,assignment]

        async def exercise() -> tuple[object, bool]:
          task = asyncio.create_task(getattr(module.Plugin(), method_name)(payload))
          try:
            responsive = await asyncio.to_thread(started.wait, 3) and not task.done()
          finally:
            release.set()
          return await asyncio.wait_for(task, timeout=3), responsive

        result, responsive = asyncio.run(exercise())
        self.assertTrue(responsive)
        self.assertIsNotNone(result)

  def test_authenticated_requests_load_and_derive_each_secret_once_off_event_loop(self) -> None:
    for provider_key, method_name, path in (
      ("retroAchievements", "request_retroachievements_json", "API_GetUserProfile.php"),
      ("steam", "request_steam_json", "IPlayerService/GetOwnedGames/v1/"),
    ):
      with self.subTest(provider=provider_key), tempfile.TemporaryDirectory() as temp_dir:
        module = load_main_module(Path(temp_dir))
        module._save_secret_api_key(provider_key, "stored-test-key")
        module._load_provider_config = lambda _key: {"username": "alice", "steamId64": "76561198000000000", "hasApiKey": True}
        expected_response = {"User": "alice"} if provider_key == "retroAchievements" else {"ok": True}
        module._request_json = lambda **_kwargs: expected_response
        main_thread = threading.get_ident()
        derivation_threads: list[int] = []
        original_derive = backend_secrets._derive_secret_record_key

        def derive(*args, **kwargs):
          derivation_threads.append(threading.get_ident())
          return original_derive(*args, **kwargs)

        with patch.object(backend_secrets, "_load_secret_store", wraps=backend_secrets._load_secret_store) as reads, patch.object(
          backend_secrets, "_derive_secret_record_key", side_effect=derive,
        ):
          response = asyncio.run(getattr(module.Plugin(), method_name)({"path": path}))
        self.assertEqual(response, expected_response)
        self.assertEqual(reads.call_count, 1)
        self.assertEqual(len(derivation_threads), 1)
        self.assertNotEqual(derivation_threads[0], main_thread)

  def test_credentials_and_shortcut_metadata_leave_event_loop_responsive(self) -> None:
    for method_name, payload in (
      ("request_retroachievements_json", {"path": "API_GetUserProfile.php"}),
      ("request_steam_json", {"path": "IPlayerService/GetOwnedGames/v1/"}),
      ("get_steam_shortcut_metadata", {"appId": "12345"}),
    ):
      with self.subTest(method=method_name), tempfile.TemporaryDirectory() as temp_dir:
        module = load_main_module(Path(temp_dir))
        started, release = threading.Event(), threading.Event()

        def blocking_load(_value):
          started.set()
          if not release.wait(timeout=1):
            raise TimeoutError("The event loop could not release the blocking load.")
          return {"appId": "12345"} if method_name == "get_steam_shortcut_metadata" else "stored-test-key"

        module._load_provider_config = lambda _key: {"username": "alice", "steamId64": "76561198000000000", "hasApiKey": True}
        module._load_secret_api_key = blocking_load
        module._load_steam_shortcut_metadata = blocking_load
        module._request_json = lambda **_kwargs: {"ok": True}

        async def exercise():
          request = asyncio.create_task(getattr(module.Plugin(), method_name)(payload))
          try:
            await asyncio.sleep(0.05)
            responsive = started.is_set() and not request.done()
          finally:
            release.set()
          return await asyncio.wait_for(request, timeout=1), responsive

        response, responsive = asyncio.run(exercise())
        self.assertTrue(responsive)
        self.assertIsNotNone(response)

  def test_disc_match_survives_restart_without_media_and_stays_scoped(self) -> None:
    from backend.disc_matches import DiscShortcut

    with tempfile.TemporaryDirectory() as temp_dir:
      settings = Path(temp_dir)
      owner, other = "76561198000000001", "76561198000000002"
      current = [owner]
      fingerprint = ["optical-launch-v1"]
      app_id = "3221225400"
      media = [{"romHash": "0123456789abcdef0123456789abcdef"}]
      metadata = {"appId": app_id, "exe": "/usr/bin/pcsx2", "launchOptions": "-disc /dev/cdrom"}

      def wire(module):
        module._get_current_steam_id64 = lambda _home: current[0]
        module.get_disc_shortcut = lambda app, steam, *, home: (
          DiscShortcut(steam, app, "retroachievements", fingerprint[0]) if app == app_id else None
        )
        module._load_steam_shortcut_metadata = lambda _app: metadata
        module.probe_disc = lambda _shortcut, *, home: (
          {"identity": media[0]} if media[0] is not None else {"reason": "disc-empty"}
        )
        return module.Plugin()

      def request(plugin, operation, **fields):
        return asyncio.run(plugin.optical_disc_match({"appId": app_id, "operation": operation, **fields}))

      def read(plugin):
        return asyncio.run(plugin.get_steam_shortcut_metadata({"appId": app_id}))["opticalDisc"]

      plugin = wire(load_main_module(settings))
      offer = request(plugin, "probe")
      self.assertEqual(offer["status"], "verified")
      self.assertEqual(read(plugin), {"owner": owner, "savedHash": None})

      # Closing the dialog and removing the disc leaves this shortcut unbound.
      media[0] = None
      plugin = wire(load_main_module(settings))
      self.assertEqual(request(plugin, "probe"), {"status": "unavailable", "reason": "disc-empty", "saved": None})
      self.assertEqual(request(plugin, "save", proof=offer["proof"])["status"], "unavailable")
      self.assertIsNone(read(plugin)["savedHash"])

      media[0] = {"romHash": "0123456789abcdef0123456789abcdef"}
      offer = request(plugin, "probe")
      current[0] = other
      self.assertEqual(request(plugin, "save", proof=offer["proof"])["status"], "unavailable")
      current[0] = owner
      fingerprint[0] = "optical-launch-v2"
      self.assertEqual(request(plugin, "save", proof=offer["proof"])["status"], "unavailable")
      fingerprint[0] = "optical-launch-v1"
      self.assertEqual(request(plugin, "save", proof=offer["proof"])["status"], "saved")

      media[0] = None
      plugin = wire(load_main_module(settings))
      self.assertEqual(read(plugin)["savedHash"], "0123456789abcdef0123456789abcdef")
      current[0] = other
      self.assertIsNone(read(plugin)["savedHash"])
      current[0] = owner
      fingerprint[0] = "optical-launch-v2"
      self.assertIsNone(read(plugin)["savedHash"])
      fingerprint[0] = "optical-launch-v1"
      self.assertEqual(request(plugin, "verify-ps2-launch")["reason"], "steam-account-unavailable")
      self.assertEqual(request(plugin, "verify-ps2-launch", steamId64=other)["reason"], "needs-disc-match")
      self.assertEqual(request(plugin, "verify-ps2-launch", steamId64=owner)["reason"], "disc-empty")
      media[0] = {"romHash": "f" * 32}
      self.assertEqual(request(plugin, "verify-ps2-launch", steamId64=owner)["reason"], "running-disc-unverified")
      expected_hash = "0123456789abcdef0123456789abcdef"
      self.assertEqual(read(plugin)["savedHash"], expected_hash)
      media[0] = {"romHash": expected_hash}
      self.assertEqual(request(plugin, "verify-ps2-launch", steamId64=owner),
                       {"status": "verified", "romHash": expected_hash})
      self.assertEqual(request(plugin, "clear")["status"], "cleared")
      self.assertIsNone(read(plugin)["savedHash"])
      self.assertEqual(request(plugin, "verify-ps2-launch", steamId64=owner)["reason"], "needs-disc-match")

  def test_optical_match_uses_live_steam_viewer_when_login_history_is_ambiguous(self) -> None:
    from backend.disc_matches import DiscShortcut

    with tempfile.TemporaryDirectory() as temp_dir:
      home = Path(temp_dir)
      plugin_dir = home / "settings"
      owner, other = "76561198000000001", "76561198000000002"
      app_id = "3221225400"
      config = home / ".local/share/Steam/config"
      config.mkdir(parents=True)
      (config / "loginusers.vdf").write_text(
        f'"users"\\n{{\\n"{owner}"\\n{{\\n"MostRecent" "0"\\n}}\\n"{other}"\\n{{\\n"MostRecent" "0"\\n}}\\n}}'.replace("\\n", "\n"),
        encoding="utf-8",
      )
      logs = home / "logs"
      logs.mkdir()
      module = load_main_module(plugin_dir, logs)
      self.assertIsNone(module._get_current_steam_id64(home))
      module._load_steam_shortcut_metadata = lambda _app: {
        "appId": app_id, "exe": "/usr/bin/pcsx2", "launchOptions": "/dev/sr0",
      }
      module.get_disc_shortcut = lambda app, steam, *, home: (
        DiscShortcut(steam, app, "retroachievements", "verified-command") if app == app_id else None
      )
      module.probe_disc = lambda _shortcut, *, home: {"identity": {"romHash": "0123456789abcdef0123456789abcdef"}}
      plugin = module.Plugin()

      def request(operation, **payload):
        return asyncio.run(plugin.optical_disc_match({"appId": app_id, "operation": operation, **payload}))

      with patch.object(module.decky, "DECKY_USER_HOME", str(home), create=True):
        self.assertEqual(request("probe")["reason"], "steam-account-unavailable")
        swapped = request("probe", steamId64=owner, expectedIdentity={"romHash": "f" * 32})
        self.assertEqual(swapped, {"status": "unavailable", "reason": "drive-changed"})
        offer = request("probe", steamId64=owner, expectedIdentity={"romHash": "0123456789abcdef0123456789abcdef"})
        self.assertEqual(offer["status"], "verified")
        self.assertEqual(request("save", steamId64=other, proof=offer["proof"])["status"], "unavailable")
        self.assertEqual(request("save", steamId64=owner, proof=offer["proof"])["status"], "saved")

        def read(viewer):
          return asyncio.run(plugin.get_steam_shortcut_metadata({"appId": app_id, "steamId64": viewer}))["opticalDisc"]

        self.assertEqual(read(owner)["savedHash"], "0123456789abcdef0123456789abcdef")
        self.assertIsNone(read(other)["savedHash"])
      recorded = (logs / "achievement-companion.log").read_text(encoding="utf-8")
      self.assertIn('"reason":"steam-account-unavailable"', recorded)
      self.assertIn('"outcome":"verified"', recorded)
      self.assertNotIn(owner, recorded)

  def test_ps2_shortcut_results_are_recorded_without_paths_or_hashes(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      home = Path(temp_dir)
      logs = home / "logs"
      logs.mkdir()
      module = load_main_module(home / "settings", logs)
      module._load_steam_shortcut_rom_hash = lambda _app, _console: {
        "romHashStatus": "resolved", "shortcutRomPathDetected": True,
        "candidateCount": 1, "candidateExtension": ".iso",
        "romPath": "/home/deck/private/game.iso",
        "romHash": "0123456789abcdef0123456789abcdef",
      }
      plugin = module.Plugin()
      asyncio.run(plugin.get_steam_shortcut_rom_hash({"appId": "3221225400", "consoleId": 21}))
      self.assertTrue(module._record_diagnostic_event({
        "event": "ps2_shortcut_resolution", "appId": "3221225400", "matchSource": "file",
        "romPathDetected": True, "hashOutcome": "resolved", "catalogueOutcome": "no-match",
        "errorKind": "hash-not-in-ra-catalogue", "romPath": "/home/deck/private/game.iso",
        "romHash": "0123456789abcdef0123456789abcdef",
      }))
      recorded = (logs / "achievement-companion.log").read_text(encoding="utf-8")
      self.assertIn("PCSX2 ROM hash result", recorded)
      self.assertIn('"mediaExtension":".iso"', recorded)
      self.assertIn("PCSX2 shortcut match result", recorded)
      self.assertIn('"catalogueOutcome":"no-match"', recorded)
      self.assertNotIn("/home/deck/private", recorded)
      self.assertNotIn("0123456789abcdef", recorded)

  def test_storage_paths_follow_temporary_root_and_valid_files_stay_quiet(self) -> None:
    with tempfile.TemporaryDirectory() as settings_root, tempfile.TemporaryDirectory() as logs_root:
      settings_dir = Path(settings_root) / "completely-different" / "settings"
      logs_dir = Path(logs_root) / "decky-exported-logs"
      module = load_main_module(settings_dir, logs_dir)

      self.assertEqual(module.SETTINGS_PATH, settings_dir)  # type: ignore[attr-defined]
      self.assertEqual(module.LOGS_PATH, logs_dir)  # type: ignore[attr-defined]
      self.assertNotEqual(  # type: ignore[attr-defined]
        module.LOGS_PATH,
        module.SETTINGS_PATH.parent.parent / "logs" / "achievement-companion",
      )
      self.assertEqual(module.CONFIG_PATH.parent, settings_dir)  # type: ignore[attr-defined]
      self.assertEqual(module.SECRETS_PATH.parent, settings_dir)  # type: ignore[attr-defined]

      module._write_json_file(  # type: ignore[attr-defined]
        module.CONFIG_PATH,
        {
          "version": 1,
          "retroAchievements": {
            "username": "alice",
            "hasApiKey": True,
            "recentAchievementsCount": 10,
            "recentlyPlayedCount": 7,
          },
        },
      )
      module._save_secret_api_key("retroAchievements", "ra-secret")  # type: ignore[attr-defined]

      provider_configs = asyncio.run(module.Plugin().get_provider_configs())

      self.assertEqual(provider_configs["retroAchievements"]["username"], "alice")
      self.assertEqual(provider_configs["retroAchievements"]["hasApiKey"], True)
      self.assertEqual(provider_configs["retroAchievements"]["recentAchievementsCount"], 10)
      self.assertEqual(provider_configs["retroAchievements"]["recentlyPlayedCount"], 7)
      self.assertEqual(list(settings_dir.glob("provider-config.json.corrupt-*")), [])
      self.assertEqual(list(settings_dir.glob("provider-secrets.json.corrupt-*")), [])

  def test_corrupt_backup_path_stays_in_same_directory(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      backup_path = module._build_corrupt_backup_path(module.CONFIG_PATH)  # type: ignore[attr-defined]

      self.assertEqual(backup_path.parent, module.CONFIG_PATH.parent)  # type: ignore[attr-defined]
      self.assertTrue(backup_path.name.startswith("provider-config.json.corrupt-"))
      self.assertIn(".corrupt-", backup_path.name)

  def test_legacy_secret_migrates_to_protected_record(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      write_legacy_secret_record(module, "retroAchievements", "ra-secret")

      self.assertEqual(module._load_secret_api_key("retroAchievements"), "ra-secret")  # type: ignore[attr-defined]

      secrets_text = module.SECRETS_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      self.assertNotIn('"payload"', secrets_text)
      self.assertNotIn('"apiKey"', secrets_text)

      secrets_json = json.loads(secrets_text)
      self.assertEqual(secrets_json["version"], 2)
      self.assertEqual(secrets_json["retroAchievements"]["version"], 2)
      self.assertEqual(secrets_json["retroAchievements"]["scheme"], "local-obfuscation-v1")
      self.assertEqual(module._load_secret_api_key("retroAchievements"), "ra-secret")  # type: ignore[attr-defined]

  def test_new_secret_record_is_not_base64_json(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))

      module._save_secret_api_key("steam", "steam-secret")  # type: ignore[attr-defined]

      secrets_text = module.SECRETS_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      self.assertNotIn('"payload"', secrets_text)
      self.assertNotIn('"apiKey"', secrets_text)
      self.assertIn('"ciphertext"', secrets_text)

      self.assertEqual(module._load_secret_api_key("steam"), "steam-secret")  # type: ignore[attr-defined]

  def test_retroachievements_credentials_save_persists_counts(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))

      plugin = module.Plugin()
      saved_config = asyncio.run(
        plugin.save_retroachievements_credentials(
          {
            "username": "alice",
            "apiKeyDraft": "ra-secret",
            "recentAchievementsCount": 10,
            "recentlyPlayedCount": 7,
          },
        ),
      )

      self.assertEqual(saved_config["username"], "alice")
      self.assertEqual(saved_config["hasApiKey"], True)
      self.assertEqual(saved_config["recentAchievementsCount"], 10)
      self.assertEqual(saved_config["recentlyPlayedCount"], 7)

      provider_configs = asyncio.run(plugin.get_provider_configs())
      self.assertEqual(
        provider_configs["retroAchievements"],
        {
          "username": "alice",
          "hasApiKey": True,
          "recentAchievementsCount": 10,
          "recentlyPlayedCount": 7,
        },
      )

      config_text = module.CONFIG_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      self.assertIn('"recentAchievementsCount": 10', config_text)
      self.assertIn('"recentlyPlayedCount": 7', config_text)
      self.assertNotIn('"apiKey"', config_text)
      self.assertEqual(list(Path(temp_dir).glob("provider-config.json.corrupt-*")), [])

      fallback_view = module._build_retroachievements_config_view(  # type: ignore[attr-defined]
        {"username": "alice", "hasApiKey": True},
        True,
      )
      self.assertEqual(
        fallback_view,
        {
          "username": "alice",
          "hasApiKey": True,
        },
      )

  def test_backend_log_redaction_masks_secret_like_fields_and_urls(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      try:
        module = load_main_module(Path(temp_dir))
        module._log(  # type: ignore[attr-defined]
          "info",
          "Credentials and URLs apiKey=yikes",
          apiKey="alpha",
          apiKeyDraft="beta",
          key="gamma",
          y="delta",
          token="epsilon",
          password="zeta",
          secret="eta",
          Authorization="Bearer theta",
          url="https://example.invalid/path?key=abc123&y=def456",
        )
      finally:
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertNotIn("alpha", rendered)
      self.assertNotIn("beta", rendered)
      self.assertNotIn("gamma", rendered)
      self.assertNotIn("delta", rendered)
      self.assertNotIn("epsilon", rendered)
      self.assertNotIn("zeta", rendered)
      self.assertNotIn("eta", rendered)
      self.assertNotIn("theta", rendered)
      self.assertNotIn("key=abc123", rendered)
      self.assertNotIn("y=def456", rendered)
      self.assertIn("[redacted]", rendered)

  def test_backend_log_file_contains_general_and_refresh_events_with_rotation(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      root = Path(temp_dir)
      module = load_main_module(root / "settings", root / "logs")
      module.LOGS_PATH.mkdir(parents=True)
      module.LOG_FILE_MAX_BYTES = 280

      module._log("info", "Backend ready", apiKey="private-value")
      module._record_diagnostic_event({
        "event": "resource_refresh_completed",
        "providerId": "retroachievements",
        "resource": "game-detail",
        "entryPoint": "native-game-page",
        "gameId": "12345",
        "forceRefresh": True,
        "durationMs": 42,
        "source": "live",
        "apiKey": "must-not-appear",
      })

      log_text = "\n".join(path.read_text(encoding="utf-8") for path in module.LOGS_PATH.glob("achievement-companion.log*"))
      self.assertIn("Backend ready", log_text)
      self.assertIn("Resource refresh completed", log_text)
      self.assertIn('"entryPoint":"native-game-page"', log_text)
      self.assertNotIn("private-value", log_text)
      self.assertNotIn("must-not-appear", log_text)
      self.assertTrue((module.LOGS_PATH / "achievement-companion.log.1").is_file())

  def test_psn_network_diagnostic_route_invokes_probe_and_writes_sanitized_log(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      root = Path(temp_dir)
      module = load_main_module(root / "settings", root / "logs")
      module.LOGS_PATH.mkdir(parents=True)
      plugin = module.Plugin()
      with patch.object(module, "probe_psn_browser_network", return_value=[
        {"stage": "psn-network-probe", "outcome": "http-response", "site": "sony-sign-in",
         "httpStatus": 200, "durationMs": 16, "url": "https://my.account.sony.com/?state=private"}
      ]) as probe:
        asyncio.run(plugin.run_psn_browser_network_diagnostic())
        asyncio.run(plugin.run_psn_browser_network_diagnostic())
        probe.assert_called_once_with()
      path = module.LOGS_PATH / "psn-native-diagnostics.jsonl"
      rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines()]
      self.assertEqual([row["outcome"] for row in rows], ["started", "http-response"])
      self.assertEqual(rows[1]["httpStatus"], 200)
      self.assertNotIn("url", rows[1])


  def test_tool_events_keep_only_known_outcomes_and_counts(self):
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      plugin = module.Plugin()
      with unittest.mock.patch.object(module, "_log") as log:
        for operation in ("add-rom", "add-disc", "emulator-updates", "milestone"):
          self.assertTrue(asyncio.run(plugin.ac_tool_event(dict(operation=operation, outcome="failed",
              path="private", token="private", total="private", count=2))))
          log.assert_called_with("info", "ac-" + operation, outcome="failed", count=2)
        self.assertFalse(asyncio.run(plugin.ac_tool_event(dict(operation="add-rom", outcome="private"))))
        self.assertEqual(log.call_count, 4)

  def test_backend_diagnostic_event_redacts_secret_like_fields_and_urls(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      try:
        module = load_main_module(Path(temp_dir))
        module._record_diagnostic_event(  # type: ignore[attr-defined]
          {
            "event": "steam_library_scan_started",
            "providerId": "steam",
            "ownedGameCount": 5,
            "apiKey": "alpha",
            "apiKeyDraft": "beta",
            "key": "gamma",
            "y": "delta",
            "token": "epsilon",
            "password": "zeta",
            "secret": "eta",
            "Authorization": "Bearer theta",
            "url": "https://example.invalid/path?key=abc123&y=def456",
            "ignored": "still ignored",
          },
        )
      finally:
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertIn("Steam library scan started", rendered)
      self.assertIn('"ownedGameCount":5', rendered)
      self.assertNotIn("alpha", rendered)
      self.assertNotIn("beta", rendered)
      self.assertNotIn("gamma", rendered)
      self.assertNotIn("delta", rendered)
      self.assertNotIn("epsilon", rendered)
      self.assertNotIn("zeta", rendered)
      self.assertNotIn("eta", rendered)
      self.assertNotIn("theta", rendered)
      self.assertNotIn("ignored", rendered)
      self.assertNotIn("key=abc123", rendered)
      self.assertNotIn("y=def456", rendered)

  def test_malformed_provider_config_is_quarantined_and_recovers_safely(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      try:
        module = load_main_module(Path(temp_dir))
        write_malformed_text(
          module.CONFIG_PATH,  # type: ignore[attr-defined]
          '{"version":1,"retroAchievements":{"username":"alice","hasApiKey":true',
        )

        provider_configs = asyncio.run(module.Plugin().get_provider_configs())
      finally:
        FAKE_DECKY.logger = original_logger

      backup_files = list(Path(temp_dir).glob("provider-config.json.corrupt-*"))
      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertEqual(provider_configs, {"version": 1})
      self.assertEqual(len(backup_files), 1)
      self.assertFalse(module.CONFIG_PATH.exists())  # type: ignore[attr-defined]
      self.assertIn("Recovered malformed plugin state file", rendered)
      self.assertNotIn("alice", rendered)
      self.assertNotIn("hasApiKey", rendered)

  def test_malformed_provider_secrets_is_quarantined_and_reports_no_secrets(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      try:
        module = load_main_module(Path(temp_dir))
        write_malformed_text(
          module.SECRETS_PATH,  # type: ignore[attr-defined]
          '{"version":2,"retroAchievements":{"version":2,"scheme":"local-obfuscation-v1","salt":"oops"',
        )
        module._write_json_file(  # type: ignore[attr-defined]
          module.CONFIG_PATH,
          {
            "version": 1,
            "retroAchievements": {
              "username": "alice",
              "hasApiKey": True,
              "recentAchievementsCount": 10,
              "recentlyPlayedCount": 7,
            },
          },
        )

        provider_configs = asyncio.run(module.Plugin().get_provider_configs())
      finally:
        FAKE_DECKY.logger = original_logger

      backup_files = list(Path(temp_dir).glob("provider-secrets.json.corrupt-*"))
      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertEqual(len(backup_files), 1)
      self.assertIn("Recovered malformed plugin state file", rendered)
      self.assertNotIn("oops", rendered)
      self.assertEqual(provider_configs["retroAchievements"]["username"], "alice")
      self.assertEqual(provider_configs["retroAchievements"]["recentAchievementsCount"], 10)
      self.assertEqual(provider_configs["retroAchievements"]["recentlyPlayedCount"], 7)
      self.assertEqual(provider_configs["retroAchievements"]["hasApiKey"], False)

  def test_malformed_provider_config_quarantine_failure_falls_back_safely(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      original_replace = Path.replace
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger

      def failing_replace(self: Path, target: Path) -> Path:  # noqa: ANN001
        raise OSError("quarantine failed")

      Path.replace = failing_replace  # type: ignore[assignment]
      try:
        module = load_main_module(Path(temp_dir))
        write_malformed_text(
          module.CONFIG_PATH,  # type: ignore[attr-defined]
          '{"version":1,"steam":{"steamId64":"123","hasApiKey":true',
        )

        provider_configs = asyncio.run(module.Plugin().get_provider_configs())
      finally:
        Path.replace = original_replace  # type: ignore[assignment]
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertEqual(provider_configs, {"version": 1})
      self.assertIn("Unable to quarantine malformed plugin state file", rendered)
      self.assertNotIn("steamId64", rendered)

  def test_save_after_corrupted_secret_recovery_writes_fresh_valid_secret_file(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      write_malformed_text(
        module.SECRETS_PATH,  # type: ignore[attr-defined]
        '{"version":2,"steam":{"version":2,"scheme":"local-obfuscation-v1","salt":"oops"',
      )

      plugin = module.Plugin()
      saved_config = asyncio.run(
        plugin.save_steam_credentials(
          {
            "steamId64": "1234567890",
            "apiKeyDraft": "steam-secret",
            "language": "english",
            "recentAchievementsCount": 3,
            "recentlyPlayedCount": 4,
          },
        ),
      )

      secrets_text = module.SECRETS_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      config_text = module.CONFIG_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      self.assertEqual(saved_config["hasApiKey"], True)
      self.assertIn('"version": 2', secrets_text)
      self.assertIn('"scheme": "local-obfuscation-v1"', secrets_text)
      self.assertNotIn('"apiKey"', secrets_text)
      self.assertNotIn("steam-secret", secrets_text)
      self.assertNotIn('"apiKey"', config_text)
      self.assertIn('"steamId64": "1234567890"', config_text)

  def test_save_after_corrupted_config_recovery_writes_fresh_valid_config_file(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      write_malformed_text(
        module.CONFIG_PATH,  # type: ignore[attr-defined]
        '{"version":1,"steam":{"steamId64":"123","hasApiKey":true',
      )

      plugin = module.Plugin()
      saved_config = asyncio.run(
        plugin.save_retroachievements_credentials(
          {
            "username": "alice",
            "apiKeyDraft": "ra-secret",
            "recentAchievementsCount": 10,
            "recentlyPlayedCount": 7,
          },
        ),
      )

      config_text = module.CONFIG_PATH.read_text(encoding="utf-8")  # type: ignore[attr-defined]
      self.assertEqual(saved_config["hasApiKey"], True)
      self.assertIn('"version": 1', config_text)
      self.assertIn('"recentAchievementsCount": 10', config_text)
      self.assertIn('"recentlyPlayedCount": 7', config_text)
      self.assertNotIn('"apiKey"', config_text)
      self.assertEqual(len(list(Path(temp_dir).glob("provider-config.json.corrupt-*"))), 1)

  def test_backend_request_json_handles_expected_http_statuses_without_warning(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      original_build_opener = backend_http.build_opener

      def fake_urlopen(*args, **kwargs):  # noqa: ANN001, ANN002, ANN003
        raise urllib.error.HTTPError(
          url="https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=secret",
          code=403,
          msg="Forbidden",
          hdrs=None,
          fp=io.BytesIO(b"Access is denied."),
        )

      backend_http.build_opener = lambda *handlers: types.SimpleNamespace(open=fake_urlopen)  # type: ignore[assignment]
      try:
        module = load_main_module(Path(temp_dir))

        async def invoke_request() -> dict[str, object]:
          return module._request_json(  # type: ignore[attr-defined]
            provider_id="steam",
            provider_label="Steam",
            base_url="https://api.steampowered.com/",
            path="IPlayerService/GetOwnedGames/v1/",
            query={"language": "english", "key": "secret"},
            auth_query={"steamid": "123", "key": "secret"},
            handled_http_statuses={403},
          )

        handled_response = asyncio.run(invoke_request())
      finally:
        backend_http.build_opener = original_build_opener  # type: ignore[assignment]
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertEqual(handled_response["handledHttpError"], True)
      self.assertEqual(handled_response["status"], 403)
      self.assertEqual(handled_response["statusText"], "Forbidden")
      self.assertIn("Access is denied", handled_response["message"])
      self.assertIsInstance(handled_response["durationMs"], int)
      self.assertNotIn("request failed", rendered)
      self.assertNotIn("key=secret", rendered)
      self.assertNotIn("steamid", rendered)
      self.assertNotIn("Access is denied", rendered)

  def test_steamhunters_callable_is_allowlisted_and_credential_free(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      calls: list[dict[str, object]] = []
      original_request_json = module._request_json  # type: ignore[attr-defined]

      def fake_request_json(**kwargs: object) -> dict[str, object]:
        calls.append(kwargs)
        return {"appId": 275850, "achievementCount": 27}

      module._request_json = fake_request_json  # type: ignore[attr-defined,assignment]
      try:
        response = asyncio.run(
          module.Plugin().request_steamhunters_json(  # type: ignore[attr-defined]
            {"appId": 275850, "resource": "app"},
          ),
        )
        groups_response = asyncio.run(
          module.Plugin().request_steamhunters_json(  # type: ignore[attr-defined]
            {"appId": 275850, "resource": "groups"},
          ),
        )
        profile_response = asyncio.run(
          module.Plugin().request_steamhunters_json(  # type: ignore[attr-defined]
            {"steamId": "76561198000000000", "resource": "profile"},
          ),
        )
        with self.assertRaises(RuntimeError):
          asyncio.run(
            module.Plugin().request_steamhunters_json(  # type: ignore[attr-defined]
              {"appId": 275850, "resource": "https://example.invalid/"},
            ),
          )
      finally:
        module._request_json = original_request_json  # type: ignore[attr-defined,assignment]

      self.assertEqual(response, {"appId": 275850, "achievementCount": 27})
      self.assertEqual(groups_response, {"appId": 275850, "achievementCount": 27})
      self.assertEqual(profile_response, {"appId": 275850, "achievementCount": 27})
      self.assertEqual(len(calls), 3)
      self.assertEqual(calls[0]["provider_id"], "steamhunters")
      self.assertEqual(calls[0]["base_url"], "https://steamhunters.com/api/")
      self.assertEqual(calls[0]["path"], "apps/275850")
      self.assertEqual(calls[0]["auth_query"], {})
      self.assertEqual(calls[0]["handled_http_statuses"], {404})
      self.assertEqual(calls[0]["timeout_seconds"], 8)
      self.assertEqual(calls[1]["path"], "GetAchievementGroups/v1?appid=275850")
      self.assertEqual(calls[1]["auth_query"], {})
      self.assertEqual(calls[2]["path"], "steam-users/76561198000000000")
      self.assertEqual(calls[2]["auth_query"], {})

  def test_steam_callable_does_not_block_the_async_event_loop(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      module = load_main_module(Path(temp_dir))
      started = threading.Event()
      release = threading.Event()

      def blocking_request_json(**kwargs: object) -> dict[str, bool]:
        started.set()
        if not release.wait(timeout=2):
          raise TimeoutError("Test did not release the mocked Steam request.")
        return {"ok": True}

      module._build_steam_config_view = lambda _config, _has_key: {  # type: ignore[attr-defined,assignment]
        "steamId64": "76561198000000000",
        "hasApiKey": True,
      }
      module._load_provider_config = lambda _provider_id: {}  # type: ignore[attr-defined,assignment]
      module._load_secret_api_key = lambda _provider_id: "test-api-key"  # type: ignore[attr-defined,assignment]
      module._request_json = blocking_request_json  # type: ignore[attr-defined,assignment]

      async def exercise_callable() -> tuple[dict[str, bool], bool]:
        request = asyncio.create_task(
          module.Plugin().request_steam_json(  # type: ignore[attr-defined]
            {"path": "IPlayerService/GetOwnedGames/v1/"},
          ),
        )
        await asyncio.sleep(0.02)
        event_loop_remained_responsive = started.is_set() and not request.done()
        release.set()
        response = await asyncio.wait_for(request, timeout=1)
        return response, event_loop_remained_responsive

      response, event_loop_remained_responsive = asyncio.run(exercise_callable())

      self.assertEqual(response, {"ok": True})
      self.assertTrue(event_loop_remained_responsive)

  def test_backend_request_json_uses_injected_urlopen_for_successful_json(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      original_build_opener = backend_http.build_opener
      calls: list[tuple[str, int | None]] = []

      class FakeResponse:
        def __init__(self, body: bytes) -> None:
          self._body = body

        def __enter__(self) -> "FakeResponse":
          return self

        def __exit__(self, exc_type, exc, tb) -> bool:  # noqa: ANN001, ANN002, ANN003
          return False

        def read(self) -> bytes:
          return self._body

      def fake_urlopen(request, timeout=None):  # noqa: ANN001, ANN002
        calls.append((request.full_url, timeout))
        return FakeResponse(b'{"ok": true, "count": 3}')

      def fake_build_opener(*handlers: object) -> object:
        self.assertTrue(any(isinstance(handler, urllib.request.HTTPSHandler) for handler in handlers))
        self.assertTrue(any(isinstance(handler, backend_http._ProviderRedirectHandler) for handler in handlers))  # type: ignore[attr-defined]
        return types.SimpleNamespace(open=fake_urlopen)

      backend_http.build_opener = fake_build_opener  # type: ignore[assignment]
      try:
        module = load_main_module(Path(temp_dir))

        async def invoke_request() -> dict[str, object]:
          return module._request_json(  # type: ignore[attr-defined]
            provider_id="steam",
            provider_label="Steam",
            base_url="https://api.steampowered.com/",
            path="IPlayerService/GetOwnedGames/v1/",
            query={"language": "english"},
            auth_query={"steamid": "123", "key": "secret"},
          )

        result = asyncio.run(invoke_request())
      finally:
        backend_http.build_opener = original_build_opener  # type: ignore[assignment]
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertEqual(result, {"ok": True, "count": 3})
      self.assertEqual(len(calls), 1)
      self.assertIn("IPlayerService/GetOwnedGames/v1/", calls[0][0])
      self.assertNotIn("secret", rendered)
      self.assertNotIn("steamid", rendered)
      self.assertNotIn("key=secret", rendered)

  def test_backend_request_json_logs_failure_duration_without_query_params(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      original_build_opener = backend_http.build_opener

      def fake_urlopen(*args, **kwargs):  # noqa: ANN001, ANN002, ANN003
        raise urllib.error.HTTPError(
          url="https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/?key=secret",
          code=403,
          msg="Forbidden",
          hdrs=None,
          fp=io.BytesIO(b"Access is denied."),
        )

      backend_http.build_opener = lambda *handlers: types.SimpleNamespace(open=fake_urlopen)  # type: ignore[assignment]
      try:
        module = load_main_module(Path(temp_dir))

        async def invoke_request() -> None:
          with self.assertRaises(RuntimeError):
            module._request_json(  # type: ignore[attr-defined]
              provider_id="steam",
              provider_label="Steam",
              base_url="https://api.steampowered.com/",
              path="IPlayerService/GetOwnedGames/v1/",
              query={"language": "english", "key": "secret"},
              auth_query={"steamid": "123", "key": "secret"},
            )

        asyncio.run(invoke_request())
      finally:
        backend_http.build_opener = original_build_opener  # type: ignore[assignment]
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertIn('"durationMs":', rendered)
      self.assertIn('"path":"IPlayerService/GetOwnedGames/v1/"', rendered)
      self.assertNotIn("key=secret", rendered)
      self.assertNotIn("steamid", rendered)
      self.assertNotIn("Access is denied", rendered)

  def test_backend_request_json_invalid_json_raises_safe_error_without_leaking_body(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      original_build_opener = backend_http.build_opener

      class FakeResponse:
        def __enter__(self) -> "FakeResponse":
          return self

        def __exit__(self, exc_type, exc, tb) -> bool:  # noqa: ANN001, ANN002, ANN003
          return False

        def read(self) -> bytes:
          return b'{"apiKey":"secret","steamid":"123"'

      def fake_urlopen(request, timeout=None, context=None):  # noqa: ANN001, ANN002, ANN003
        return FakeResponse()

      backend_http.build_opener = lambda *handlers: types.SimpleNamespace(open=fake_urlopen)  # type: ignore[assignment]
      try:
        module = load_main_module(Path(temp_dir))

        async def invoke_request() -> None:
          with self.assertRaises(RuntimeError):
            module._request_json(  # type: ignore[attr-defined]
              provider_id="steam",
              provider_label="Steam",
              base_url="https://api.steampowered.com/",
              path="IPlayerService/GetOwnedGames/v1/",
              query={"language": "english", "key": "secret"},
              auth_query={"steamid": "123", "key": "secret"},
            )

        asyncio.run(invoke_request())
      finally:
        backend_http.build_opener = original_build_opener  # type: ignore[assignment]
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertIn("Steam response decode failed", rendered)
      self.assertIn('"durationMs":', rendered)
      self.assertNotIn("apiKey", rendered)
      self.assertNotIn("secret", rendered)
      self.assertNotIn("steamid", rendered)
      self.assertNotIn("key=secret", rendered)

  def test_backend_main_logs_storage_and_tls_readiness(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir, tempfile.TemporaryDirectory() as logs_dir:
      original_logger = FAKE_DECKY.logger
      capture_logger = CapturingDeckyLogger()
      FAKE_DECKY.logger = capture_logger
      try:
        module = load_main_module(Path(temp_dir), Path(logs_dir))
        plugin = module.Plugin()
        asyncio.run(plugin._main())
      finally:
        FAKE_DECKY.logger = original_logger

      rendered = "\n".join(message for _, message in capture_logger.records)
      self.assertIn("Achievement Companion storage ready", rendered)
      self.assertIn("Achievement Companion backend TLS context ready", rendered)
      self.assertIn("settingsPath", rendered)
      self.assertIn("logPath", rendered)

  def test_backend_tls_helper_sanitizes_ld_library_path_and_uses_cafile(self) -> None:
    original_ld_library_path = os.environ.get("LD_LIBRARY_PATH")
    os.environ["LD_LIBRARY_PATH"] = "/tmp/_MEIabcdef:/usr/lib"
    try:
      with tempfile.TemporaryDirectory() as temp_dir:
        module = load_main_module(Path(temp_dir))
        self.assertNotIn("LD_LIBRARY_PATH", os.environ)

        cafile = Path(temp_dir) / "custom-ca.pem"
        cafile.write_text("dummy ca file", encoding="utf-8")
        original_select_backend_ca_source = backend_tls.select_backend_ca_source
        backend_tls.select_backend_ca_source = lambda candidates=None: (str(cafile), "custom-ca")  # type: ignore[assignment]
        backend_tls._backend_http_ssl_context = None  # type: ignore[attr-defined]
        backend_tls._backend_http_ssl_context_source = None  # type: ignore[attr-defined]

        captured: dict[str, str | None] = {}
        original_create_default_context = ssl.create_default_context

        def fake_create_default_context(*, cafile: str | None = None, **kwargs):  # noqa: ANN001
          captured["cafile"] = cafile
          captured["kwargs"] = repr(kwargs)
          return types.SimpleNamespace(verify_mode=ssl.CERT_REQUIRED, check_hostname=True)

        ssl.create_default_context = fake_create_default_context  # type: ignore[assignment]
        try:
          context = backend_tls.get_backend_http_ssl_context()
        finally:
          ssl.create_default_context = original_create_default_context  # type: ignore[assignment]
          backend_tls.select_backend_ca_source = original_select_backend_ca_source  # type: ignore[assignment]

        self.assertEqual(captured["cafile"], str(cafile))
        self.assertEqual(backend_tls.get_backend_http_ssl_context_source(), "custom-ca")
        self.assertEqual(context.verify_mode, ssl.CERT_REQUIRED)
        self.assertTrue(context.check_hostname)
    finally:
      if original_ld_library_path is None:
        os.environ.pop("LD_LIBRARY_PATH", None)
      else:
        os.environ["LD_LIBRARY_PATH"] = original_ld_library_path

  def test_release_package_includes_main_py(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      source_dir = Path(temp_dir) / "source"
      for relative_path in package_release.REQUIRED_RELATIVE_PATHS:
        destination = source_dir / relative_path
        destination.parent.mkdir(parents=True, exist_ok=True)
        if relative_path == Path("bin/ac-rhash"):
          helper_header = bytearray(64)
          helper_header[:6] = b"\x7fELF\x02\x01"
          helper_header[18:20] = (62).to_bytes(2, "little")
          helper_header[32:40] = (64).to_bytes(8, "little")
          helper_header[54:56] = (56).to_bytes(2, "little")
          destination.write_bytes(helper_header)
        else:
          shutil.copy2(ROOT_DIR / relative_path, destination)
      bundle_path = source_dir / "dist" / "index.js"
      bundle_path.parent.mkdir(parents=True, exist_ok=True)
      bundle_path.write_text("AchievementCompanionGamePageBadge\n", encoding="utf-8")

      release_dir = Path(temp_dir) / "release"
      stage_dir = Path(temp_dir) / "stage" / "achievement-companion"
      staged_dir = package_release.stage_release_package(root_dir=source_dir, stage_dir=stage_dir)
      self.assertTrue((staged_dir / "main.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "__init__.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "diagnostics.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "redaction.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "secrets.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "storage.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "provider_config.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "http.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "tls.py").exists())
      self.assertTrue((staged_dir / "py_modules" / "backend" / "ra_hash.py").exists())
      self.assertTrue((staged_dir / "bin" / "ac-rhash").exists())
      self.assertTrue((staged_dir / "licenses" / "rcheevos-MIT.txt").exists())

      zip_path = package_release.create_release_zip(
        root_dir=source_dir,
        release_dir=release_dir,
        stage_dir=staged_dir,
      )
      with zipfile.ZipFile(zip_path) as archive:
        helper = archive.getinfo("achievement-companion/bin/ac-rhash")
        self.assertEqual(helper.create_system, 3)
        self.assertEqual((helper.external_attr >> 16) & 0o111, 0o111)
        self.assertIn("achievement-companion/main.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/__init__.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/diagnostics.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/redaction.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/secrets.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/provider_config.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/storage.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/http.py", set(archive.namelist()))
        self.assertIn("achievement-companion/py_modules/backend/tls.py", set(archive.namelist()))


if __name__ == "__main__":
  unittest.main()
