from __future__ import annotations

from importlib import import_module
import asyncio
import hashlib
import json
import re
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping

_PLUGIN_DIR = Path(__file__).resolve().parent
_PLUGIN_PY_MODULES_DIR = _PLUGIN_DIR / "py_modules"
_PLUGIN_PY_MODULES_DIR_TEXT = str(_PLUGIN_PY_MODULES_DIR)
if _PLUGIN_PY_MODULES_DIR_TEXT not in sys.path:
  sys.path.insert(0, _PLUGIN_PY_MODULES_DIR_TEXT)

import decky
from backend.milestone_files import milestone_files
from backend.ac_history_files import history_file
from backend.ac_cloud_client import cloud_request
from backend.ac_award_artwork import award_artwork
from backend.ac_psn_catalog import psn_catalog
from backend.achievement_clip_export import compose_clip_export, prepare_clip_export
from backend.disc_matches import DiscMatchStore, get_disc_shortcut, probe_disc
from backend.gog_heroic import load_gog_library, load_gog_public_game_info, load_gog_shortcut_achievements
from backend.http import ProviderRequestError as _ProviderRequestError
from backend.http import request_json as _backend_request_json
from backend.ra_scheduler import RaScheduler
from backend.ra_state import RaStateStore
from backend.ra_coordinator import RaCoordinator, account_scope, resource_identity
from backend.ra_history import RaHistorySynchronizer
from backend.playstation import PlayStationNetwork, probe_psn_browser_network
from backend.xbox_network import XboxNetwork
from backend.tls import get_backend_http_ssl_context as _backend_get_backend_http_ssl_context
from backend.tls import get_backend_http_ssl_context_source as _backend_get_backend_http_ssl_context_source
from backend.tls import sanitize_backend_runtime_environment as _sanitize_backend_runtime_environment
from backend.redaction import is_secret_key as _is_secret_key
from backend.redaction import redact_text as _redact_text
from backend.redaction import redact_value as _redact_value
from backend.diagnostics import sanitize_diagnostic_event as _sanitize_diagnostic_event
from backend.diagnostics import sanitize_psn_native_diagnostic as _sanitize_psn_native_diagnostic
from backend.provider_config import build_retroachievements_config_view as _build_retroachievements_config_view
from backend.provider_config import build_steam_config_view as _build_steam_config_view
from backend.provider_config import clear_provider_config as _provider_clear_provider_config
from backend.provider_config import PLUGIN_CONFIG_VERSION
from backend.provider_config import load_provider_config as _provider_load_provider_config
from backend.provider_config import save_provider_config as _provider_save_provider_config
from backend.provider_config import _normalize_optional_positive_count as _normalize_optional_positive_count
from backend.provider_config import _normalize_positive_count as _normalize_positive_count
from backend.secrets import clear_secret_api_key as _provider_clear_secret_api_key
from backend.secrets import load_secret_api_key as _provider_load_secret_api_key
from backend.secrets import save_secret_api_key as _provider_save_secret_api_key
from backend.rpcs3_trophies import load_rpcs3_shortcut_game_info, load_rpcs3_shortcut_trophies
from backend.local_trophy_profiles import load_local_trophy_profile_summary
from backend.emulator_toast_sound import (
  import_emulator_toast_sound, load_emulator_toast_sound, load_rpcs3_unlock_chime, load_shadps4_unlock_chime,
)
from backend.emulator_toast_config import EmulatorToastConfig
from backend.pcsx2_toasts import Pcsx2ToastReader, resolve_pcsx2_shortcut_config
from backend.shadps4_trophies import load_shadps4_shortcut_game_info, load_shadps4_shortcut_trophies
from backend.xenia_achievements import (
  XeniaToastReader, load_xenia_profile_summary, load_xenia_shortcut_achievements,
  load_xenia_shortcut_game_info, load_xenia_shortcut_popup_config, load_xenia_unlock_chime,
)
from backend.steam_shortcuts import load_steam_account_shortcut, load_steam_shortcut_metadata as _load_steam_shortcut_metadata
from backend.steam_hardware import SteamHardware, get_steam_hardware
from backend.ra_hash import load_steam_shortcut_rom_hash as _load_steam_shortcut_rom_hash
from backend.ra_hash import parse_pcsx2_optical_target

from backend.storage import build_corrupt_backup_path as _build_corrupt_backup_path
from backend.storage import quarantine_corrupt_json_file as _quarantine_corrupt_json_file
from backend.storage import read_json_file as _read_json_file
from backend.storage import write_json_file as _write_json_file
from backend.update import cleanup_prepared_update_artifacts as _cleanup_prepared_update_artifacts
from backend.update import prepare_update_artifact as _prepare_update_artifact
from backend.update import fetch_update_manifest as _fetch_update_manifest
from backend.version import get_application_version as _get_application_version

SETTINGS_PATH = Path(decky.DECKY_PLUGIN_SETTINGS_DIR)
_emulator_toast_config = EmulatorToastConfig(SETTINGS_PATH / "emulator-toast-popup-backup.json")
LOGS_PATH = Path(decky.DECKY_PLUGIN_LOG_DIR)
LOG_FILE_PATH = LOGS_PATH / "achievement-companion.log"
LOG_FILE_MAX_BYTES = 2 * 1024 * 1024
LOG_FILE_BACKUPS = 3
_LOG_FILE_LOCK = threading.Lock()
_log_file_failure_reported = False
CONFIG_PATH = SETTINGS_PATH / "provider-config.json"
SECRETS_PATH = SETTINGS_PATH / "provider-secrets.json"
_disc_matches = DiscMatchStore(SETTINGS_PATH / "disc-matches.json")
STEAM_HUNTERS_REQUEST_TIMEOUT_SECONDS = 8
_ac_add_disc = import_module("backend.ac-add-disc")
_ac_add_game = import_module("backend.ac-add-game")
_ac_emulator_updates = import_module("backend.ac-emulator-updates")

RETROACHIEVEMENTS_API_PATHS = frozenset({
  "API_GetUserProfile.php",
  "API_GetUserSummary.php",
  "API_GetConsoleIDs.php",
  "API_GetGameList.php",
  "API_GetGameExtended.php",
  "API_GetUserProgress.php",
  "API_GetUserCompletionProgress.php",
  "API_GetAchievementsEarnedBetween.php",
  "API_GetUserRecentAchievements.php",
  "API_GetUserRecentlyPlayedGames.php",
  "API_GetGameInfoAndUserProgress.php",
  "API_GetAchievementDistribution.php",
  "API_GetGameProgression.php",
  "API_GetGameRankAndScore.php",
})
STEAM_API_PATHS = frozenset({
  "ISteamUser/GetPlayerSummaries/v2/",
  "IPlayerService/GetSteamLevel/v1/",
  "IPlayerService/GetBadges/v1/",
  "IPlayerService/GetOwnedGames/v1/",
  "IPlayerService/GetRecentlyPlayedGames/v1/",
  "ISteamUserStats/GetPlayerAchievements/v1/",
  "ISteamUserStats/GetSchemaForGame/v2/",
  "ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/",
})
_STEAM_USER_ENTRY_PATTERN = re.compile(
  r'"(?P<steam_id64>\d{17})"\s*\{(?P<body>[^{}]*)\}',
  re.DOTALL,
)
_MOST_RECENT_STEAM_USER_PATTERN = re.compile(
  r'(?m)^\s*"MostRecent"\s+"1"\s*$',
  re.IGNORECASE,
)


def _get_current_steam_id64(home: Path | None = None) -> str | None:
  """Return the unambiguous Steam account ID saved by the local Steam client."""
  resolved_home = home if home is not None else Path.home()
  roots = (
    resolved_home / ".local" / "share" / "Steam",
    resolved_home / ".steam" / "steam",
    resolved_home / ".steam" / "root",
  )
  entries: dict[str, bool] = {}
  seen_paths: set[Path] = set()

  for root in roots:
    path = root / "config" / "loginusers.vdf"
    resolved_path = path.resolve(strict=False)
    if resolved_path in seen_paths or not resolved_path.is_file():
      continue
    seen_paths.add(resolved_path)

    try:
      text = resolved_path.read_text(encoding="utf-8-sig", errors="replace")
    except OSError:
      continue

    for match in _STEAM_USER_ENTRY_PATTERN.finditer(text):
      steam_id64 = match.group("steam_id64")
      is_most_recent = _MOST_RECENT_STEAM_USER_PATTERN.search(match.group("body")) is not None
      entries[steam_id64] = entries.get(steam_id64, False) or is_most_recent

  most_recent_ids = [steam_id64 for steam_id64, is_most_recent in entries.items() if is_most_recent]
  if len(most_recent_ids) == 1:
    return most_recent_ids[0]
  if len(entries) == 1:
    return next(iter(entries))
  return None


_sanitize_backend_runtime_environment()


def _storage_warning(message: str, fields: Mapping[str, Any]) -> None:
  _log("warning", message, **dict(fields))


def _load_provider_config(provider_key: str) -> dict[str, Any] | None:
  return _provider_load_provider_config(CONFIG_PATH, provider_key, warn=_storage_warning)


def _save_provider_config(provider_key: str, config: dict[str, Any]) -> None:
  _provider_save_provider_config(CONFIG_PATH, provider_key, config, warn=_storage_warning)


def _clear_provider_config(provider_key: str) -> None:
  _provider_clear_provider_config(CONFIG_PATH, provider_key, warn=_storage_warning)


def _load_secret_api_key(provider_key: str) -> str | None:
  return _provider_load_secret_api_key(
    SECRETS_PATH,
    provider_key,
    warn=_storage_warning,
    settings_dir_text=decky.DECKY_PLUGIN_SETTINGS_DIR,
  )


def _save_secret_api_key(provider_key: str, api_key: str) -> None:
  _provider_save_secret_api_key(
    SECRETS_PATH,
    provider_key,
    api_key,
    warn=_storage_warning,
    settings_dir_text=decky.DECKY_PLUGIN_SETTINGS_DIR,
  )


def _clear_secret_api_key(provider_key: str) -> None:
  _provider_clear_secret_api_key(SECRETS_PATH, provider_key, warn=_storage_warning)


def _coerce_string(value: Any) -> str | None:
  if isinstance(value, str):
    trimmed = value.strip()
    return trimmed if trimmed != "" else None
  return None


def _record_diagnostic_event(payload: Mapping[str, Any]) -> bool:
  diagnostic_event = _sanitize_diagnostic_event(payload)
  if diagnostic_event is None:
    return False

  _log("info", diagnostic_event["message"], **diagnostic_event["fields"])
  return True


def _log(level: str, message: str, **fields: Any) -> None:
  global _log_file_failure_reported
  message = _redact_text(message)
  payload = json.dumps(_redact_value(fields), ensure_ascii=False, separators=(",", ":")) if fields else ""
  rendered = f"{message} {payload}" if payload else message
  if payload:
    getattr(decky.logger, level)("%s %s", message, payload)
  else:
    getattr(decky.logger, level)(message)

  if not LOGS_PATH.is_dir():
    return
  try:
    timestamp = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S,%f%z")
    line = f"[{timestamp}][{level.upper()}]: {rendered}\n"
    with _LOG_FILE_LOCK:
      if LOG_FILE_PATH.is_file() and LOG_FILE_PATH.stat().st_size + len(line.encode("utf-8")) > LOG_FILE_MAX_BYTES:
        for index in range(LOG_FILE_BACKUPS, 1, -1):
          older = LOG_FILE_PATH.with_name(f"{LOG_FILE_PATH.name}.{index - 1}")
          newer = LOG_FILE_PATH.with_name(f"{LOG_FILE_PATH.name}.{index}")
          if older.is_file():
            older.replace(newer)
        LOG_FILE_PATH.replace(LOG_FILE_PATH.with_name(f"{LOG_FILE_PATH.name}.1"))
      with LOG_FILE_PATH.open("a", encoding="utf-8") as log_file:
        log_file.write(line)
  except OSError as error:
    if not _log_file_failure_reported:
      _log_file_failure_reported = True
      decky.logger.warning("Achievement Companion file logging unavailable: %s", type(error).__name__)


def _resolve_api_key(payload: Mapping[str, Any], provider_key: str) -> str | None:
  api_key = _coerce_string(payload.get("apiKey"))
  if api_key is not None:
    return api_key

  draft_api_key = _coerce_string(payload.get("apiKeyDraft"))
  if draft_api_key is not None:
    return draft_api_key

  existing_api_key = _load_secret_api_key(provider_key)
  return existing_api_key


def _get_backend_http_ssl_context():
  return _backend_get_backend_http_ssl_context(log=_log)


def _get_backend_http_ssl_context_source() -> str:
  return _backend_get_backend_http_ssl_context_source()


def _request_json(
  *,
  provider_id: str,
  provider_label: str,
  base_url: str,
  path: str,
  query: Mapping[str, Any] | None,
  auth_query: Mapping[str, Any],
  handled_http_statuses: set[int] | None = None,
  timeout_seconds: int | None = None,
) -> Any:
  return _backend_request_json(
    provider_id=provider_id,
    provider_label=provider_label,
    base_url=base_url,
    path=path,
    query=query,
    auth_query=auth_query,
    handled_http_statuses=handled_http_statuses,
    log=_log,
    get_ssl_context=_get_backend_http_ssl_context,
    **({"timeout_seconds": timeout_seconds} if timeout_seconds is not None else {}),
  )


class Plugin:
  async def get_native_steam_hardware(self) -> SteamHardware:
    return get_steam_hardware()

  async def ac_award_artwork(self, provider: str, url: str) -> str | None:
    return await asyncio.to_thread(award_artwork, provider, url)

  async def ac_psn_catalog(self, npwr: str, language: str) -> dict:
    return await asyncio.to_thread(psn_catalog, SETTINGS_PATH, npwr, language)

  async def ac_cloud_request(self, action: str, viewer: str, payload: dict) -> dict:
    home = getattr(decky, "DECKY_USER_HOME", None)
    return await asyncio.to_thread(
      cloud_request, SETTINGS_PATH, action, viewer, payload, downloads=Path(home) / "Downloads" if home else None,
    )

  async def transfer_ac_history(self, action: str, viewer: str, offset: int, payload: str) -> dict:
    return await asyncio.to_thread(history_file, SETTINGS_PATH, action, viewer, offset, payload)

  async def transfer_milestones(self, action: str, viewer: str, location: str, device: str, history: dict) -> dict:
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(milestone_files, home, action, viewer, location, device, history)

  async def prepare_achievement_clip_export(self, directory: str) -> str | None:
    if getattr(self, "_achievement_clip_export", None) is not None:
      return None
    stage = prepare_clip_export(directory)
    self._achievement_clip_export = stage
    return stage.name if stage is not None else None

  async def finish_achievement_clip_export(self, job: str, name: str, png: str, start_ms: int, end_ms: int) -> bool:
    stage = getattr(self, "_achievement_clip_export", None)
    if stage is None or stage.name != job or getattr(self, "_achievement_clip_composing", False):
      return False
    self._achievement_clip_composing = True
    try:
      return await asyncio.to_thread(compose_clip_export, Path(stage.name), name, png, start_ms, end_ms)
    finally:
      self._achievement_clip_composing = False
      await self.cancel_achievement_clip_export(job)

  async def cancel_achievement_clip_export(self, job: str) -> None:
    stage = getattr(self, "_achievement_clip_export", None)
    if stage is not None and stage.name == job and not getattr(self, "_achievement_clip_composing", False):
      self._achievement_clip_export = None
      stage.cleanup()

  async def playstation_network(self, payload: dict[str, Any]) -> dict[str, Any]:
    service = getattr(self, "_playstation_network", None)
    if service is None:
      service = PlayStationNetwork(SETTINGS_PATH, _log)
      self._playstation_network = service
    return await asyncio.to_thread(service.handle, payload)

  async def xbox_network(self, payload: dict[str, Any]) -> dict[str, Any]:
    service = getattr(self, "_xbox_network", None)
    if service is None:
      service = XboxNetwork(SETTINGS_PATH, _log)
      self._xbox_network = service
    return await asyncio.to_thread(service.handle, payload)

  async def _request_ra(self, *, path: str, query, auth_query, handled_http_statuses: set[int]) -> Any:
    scheduler = getattr(self, "_ra_requests", None)
    if scheduler is None:
      scheduler = RaScheduler(store=RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3"), log=_log)
      self._ra_requests = scheduler
    # Credentials are used only to derive an opaque, nonpersisted request identity.
    parameters = {**(query or {}), **auth_query}
    identity = hashlib.sha256(json.dumps([path, parameters], sort_keys=True, default=str).encode()).hexdigest()
    low = path in {"API_GetAchievementDistribution.php", "API_GetGameProgression.php",
                   "API_GetGameRankAndScore.php", "API_GetGameList.php", "API_GetGameExtended.php",
                   "API_GetAchievementsEarnedBetween.php"}
    return await scheduler.submit(identity, path, lambda: asyncio.to_thread(
      _request_json, provider_id="retroachievements", provider_label="RetroAchievements",
      base_url="https://retroachievements.org/API/", path=path, query=query,
      auth_query=auth_query, handled_http_statuses=handled_http_statuses | {408, 425, 500, 502, 503, 504},
    ), priority=3 if low else 1)

  async def _ensure_ra_resource(self, *, path: str, query, auth_query, username: str,
                                force: bool = False, active: bool = False, entry_point: str | None = None) -> Any:
    # The legacy callable and the resource protocol share the same backend authority.
    scheduler = getattr(self, "_ra_requests", None)
    if scheduler is None:
      scheduler = RaScheduler(store=RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3"), log=_log)
      self._ra_requests = scheduler
    coordinator = getattr(self, "_ra_resources", None)
    if coordinator is None:
      coordinator = RaCoordinator(scheduler.store, scheduler, log=_log)
      self._ra_resources = coordinator
    if path == "API_GetUserCompletionProgress.php" and str((query or {}).get("o", 0)) == "0" and str((query or {}).get("c")) == "500":
      async def fetch_page(offset):
        return await asyncio.to_thread(_request_json, provider_id="retroachievements", provider_label="RetroAchievements",
          base_url="https://retroachievements.org/API/", path=path, query={**(query or {}), "o": offset, "c": 500},
          auth_query=auth_query, handled_http_statuses={401, 403, 404, 408, 425, 429, 500, 502, 503, 504})
      return await coordinator.ensure_completion_collection({**(query or {}), "u": username}, account_scope(username, auth_query["y"]),
        fetch_page, force=force, entry_point=entry_point or "provider")
    parameters = {**(query or {}), **{key: value for key, value in auth_query.items() if key != "y"}}
    low = path in {"API_GetAchievementDistribution.php", "API_GetGameProgression.php",
                   "API_GetGameRankAndScore.php", "API_GetGameList.php", "API_GetGameExtended.php",
                   "API_GetAchievementsEarnedBetween.php"}
    low = low or entry_point == "game-playtime" or (path == "API_GetUserProfile.php" and query and query.get("u") not in (None, username))
    return await coordinator.ensure(path, parameters, account_scope(username, auth_query["y"]),
      lambda: asyncio.to_thread(_request_json, provider_id="retroachievements", provider_label="RetroAchievements",
        base_url="https://retroachievements.org/API/", path=path, query=query, auth_query=auth_query,
        handled_http_statuses={401, 403, 404, 408, 425, 429, 500, 502, 503, 504}),
      force=force, active=active, priority=3 if low else 2 if path == "API_GetUserRecentlyPlayedGames.php" and not force else 1,
      entry_point=entry_point or "provider")

  async def _main(self) -> None:
    self.loop = asyncio.get_event_loop()
    SETTINGS_PATH.mkdir(parents=True, exist_ok=True)
    LOGS_PATH.mkdir(parents=True, exist_ok=True)
    CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
    SECRETS_PATH.parent.mkdir(parents=True, exist_ok=True)
    _log(
      "info",
      "Achievement Companion storage ready",
      settingsPath=str(SETTINGS_PATH),
      logPath=str(LOGS_PATH),
    )
    _get_backend_http_ssl_context()
    _log("info", "Achievement Companion backend TLS context ready", caSource=_get_backend_http_ssl_context_source())
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    self._emulator_updates = _ac_emulator_updates.EmulatorUpdates(home, SETTINGS_PATH)
    self._emulator_updates.log = _log
    self._emulator_updates.start()
    _log("info", "Achievement Companion backend loaded")

  async def _unload(self) -> None:
    failures = []
    for attribute in ("_emulator_updates", "_ra_resources", "_ra_history", "_ra_requests"):
      service = getattr(self, attribute, None)
      if service is not None:
        try:
          await service.close()
        except BaseException as error:
          failures.append(error)
          _log("error", "Achievement Companion shutdown step failed", resource=attribute)
    try:
      _cleanup_prepared_update_artifacts()
      stage = getattr(self, "_achievement_clip_export", None)
      if stage is not None:
        await self.cancel_achievement_clip_export(stage.name)
    finally:
      _log("info", "Achievement Companion backend unloaded")
    if failures:
      raise failures[0]

  async def _uninstall(self) -> None:
    _log("info", "Achievement Companion backend uninstalled")

  async def get_plugin_version(self) -> str:
    return _get_application_version(_PLUGIN_DIR)

  async def fetch_update_manifest(self) -> dict[str, Any]:
    return await asyncio.to_thread(
      _fetch_update_manifest,
      ssl_context=_get_backend_http_ssl_context(),
    )

  async def prepare_update_artifact(self, payload: dict[str, Any]) -> dict[str, str]:
    return await asyncio.to_thread(
      _prepare_update_artifact,
      payload,
      ssl_context=_get_backend_http_ssl_context(),
    )

  async def get_provider_configs(self) -> dict[str, Any]:
    retroachievements_config = _build_retroachievements_config_view(
      _load_provider_config("retroAchievements"),
      _load_secret_api_key("retroAchievements") is not None,
    )
    steam_config = _build_steam_config_view(
      _load_provider_config("steam"),
      _load_secret_api_key("steam") is not None,
    )

    result: dict[str, Any] = {"version": PLUGIN_CONFIG_VERSION}
    if retroachievements_config is not None:
      result["retroAchievements"] = retroachievements_config
    if steam_config is not None:
      result["steam"] = steam_config
    return result

  async def get_current_steam_id64(self) -> dict[str, str | None]:
    return {"steamId64": _get_current_steam_id64()}

  async def save_retroachievements_credentials(self, payload: dict[str, Any]) -> dict[str, Any] | None:
    username = _coerce_string(payload.get("username"))
    if username is None:
      return None

    api_key = _resolve_api_key(payload, "retroAchievements")
    if api_key is None:
      return None

    existing_config = _load_provider_config("retroAchievements") or {}
    recent_achievements_count = _normalize_optional_positive_count(payload.get("recentAchievementsCount"))
    if recent_achievements_count is None:
      recent_achievements_count = _normalize_optional_positive_count(
        existing_config.get("recentAchievementsCount"),
      )

    recently_played_count = _normalize_optional_positive_count(payload.get("recentlyPlayedCount"))
    if recently_played_count is None:
      recently_played_count = _normalize_optional_positive_count(existing_config.get("recentlyPlayedCount"))

    _save_secret_api_key("retroAchievements", api_key)
    config: dict[str, Any] = {
      "username": username,
      "hasApiKey": True,
    }
    if recent_achievements_count is not None:
      config["recentAchievementsCount"] = recent_achievements_count
    if recently_played_count is not None:
      config["recentlyPlayedCount"] = recently_played_count
    _save_provider_config("retroAchievements", config)
    _log(
      "info",
      "Saved RetroAchievements credentials",
      providerId="retroachievements",
      status="saved",
      hasApiKey=True,
    )
    return config

  async def save_steam_credentials(self, payload: dict[str, Any]) -> dict[str, Any] | None:
    steam_id64 = _coerce_string(payload.get("steamId64"))
    if steam_id64 is None:
      return None

    api_key = _resolve_api_key(payload, "steam")
    if api_key is None:
      return None

    language = _coerce_string(payload.get("language")) or "english"
    recent_achievements_count = _normalize_positive_count(payload.get("recentAchievementsCount"), 5)
    recently_played_count = _normalize_positive_count(payload.get("recentlyPlayedCount"), 5)

    _save_secret_api_key("steam", api_key)
    config = {
      "steamId64": steam_id64,
      "hasApiKey": True,
      "language": language,
      "recentAchievementsCount": recent_achievements_count,
      "recentlyPlayedCount": recently_played_count,
    }
    _save_provider_config("steam", config)
    _log("info", "Saved Steam credentials", providerId="steam", status="saved", hasApiKey=True)
    return config

  async def clear_provider_credentials(self, payload: dict[str, Any]) -> bool:
    provider_id = _coerce_string(payload.get("providerId"))
    if provider_id is None:
      return False

    if provider_id == "retroachievements":
      removed_any = False
      if _load_provider_config("retroAchievements") is not None:
        _clear_provider_config("retroAchievements")
        removed_any = True
      if _load_secret_api_key("retroAchievements") is not None:
        _clear_secret_api_key("retroAchievements")
        removed_any = True
      if removed_any:
        _log(
          "info",
          "Cleared RetroAchievements credentials",
          providerId="retroachievements",
          status="cleared",
        )
      return removed_any

    if provider_id == "steam":
      removed_any = False
      if _load_provider_config("steam") is not None:
        _clear_provider_config("steam")
        removed_any = True
      if _load_secret_api_key("steam") is not None:
        _clear_secret_api_key("steam")
        removed_any = True
      if removed_any:
        _log("info", "Cleared Steam credentials", providerId="steam", status="cleared")
      return removed_any

    return False

  async def run_psn_browser_network_diagnostic(self) -> None:
    now = time.monotonic()
    if now < getattr(self, "_psn_browser_probe_next", 0):
      return
    self._psn_browser_probe_next = now + 15
    await self.record_psn_native_diagnostic({"stage": "psn-network-probe", "outcome": "started", "surface": "qam"})
    for result in await asyncio.to_thread(probe_psn_browser_network):
      await self.record_psn_native_diagnostic(result)

  async def record_psn_native_diagnostic(self, payload: dict[str, Any]) -> bool:
    event = _sanitize_psn_native_diagnostic(payload)
    if event is None:
      return False
    destination = LOGS_PATH / "psn-native-diagnostics.jsonl"
    event["timeUtc"] = datetime.now(timezone.utc).isoformat()
    line = json.dumps(event, separators=(",", ":")) + "\n"
    try:
      with _LOG_FILE_LOCK:
        if destination.is_file() and destination.stat().st_size >= 1024 * 1024:
          destination.replace(destination.with_suffix(".jsonl.1"))
        with destination.open("a", encoding="utf-8") as file:
          file.write(line)
      return True
    except OSError:
      return False

  async def record_diagnostic_event(self, payload: dict[str, Any]) -> bool:
    return _record_diagnostic_event(payload)

  async def get_retroachievements_diagnostics(self, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    scheduler = getattr(self, "_ra_requests", None)
    store = scheduler.store if scheduler else RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3")
    cache = await asyncio.to_thread(store.diagnostics)
    failure = await asyncio.to_thread(store.read, "ra-last-failure")
    cooldown = await asyncio.to_thread(store.read, "ra-cooldown")
    requests = scheduler.diagnostics() if scheduler else {"pending": 0, "active": 0, "sent": 0,
      "cooldownUntil": round(cooldown.get("until", 0) * 1000) if isinstance(cooldown, dict) else 0}
    resources = getattr(self, "_ra_resources", None)
    counts = dict(resources.counts) if resources else {"hits": 0, "misses": 0}
    total = counts["hits"] + counts["misses"]
    return {"cache": cache, "requests": requests, "coordinator": {**counts,
      "hitRatio": counts["hits"] / total if total else None}, "lastFailure": failure,
      "historyActive": len(getattr(getattr(self, "_ra_history", None), "loads", {}))}

  async def read_retroachievements_calendar(self, payload: dict[str, Any] | None = None) -> dict[str, Any] | None:
    def read():
      config = _load_provider_config("retroAchievements")
      secret = _load_secret_api_key("retroAchievements")
      if not config or not secret:
        return None
      scope = account_scope(config["username"], secret)
      store = RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3")
      return store.calendar(scope, int(datetime.now(timezone.utc).timestamp()) - 366 * 86400)
    return await asyncio.to_thread(read)

  async def read_retroachievements_observed_sessions(self, payload: dict[str, Any] | None = None) -> dict[str, Any] | None:
    def read():
      config, secret = _load_provider_config("retroAchievements"), _load_secret_api_key("retroAchievements")
      if not config or not secret:
        return None
      scope = account_scope(config["username"], secret)
      store = RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3")
      return {"scope": scope, "sessions": store.read(f"observed-sessions:{scope}") or []}
    return await asyncio.to_thread(read)

  async def write_retroachievements_observed_sessions(self, payload: dict[str, Any]) -> bool:
    def write():
      config, secret = _load_provider_config("retroAchievements"), _load_secret_api_key("retroAchievements")
      if not config or not secret:
        return False
      scope = account_scope(config["username"], secret)
      # A delayed write from an old account/credential revision cannot cross scopes.
      if payload.get("scope") != scope:
        return False
      rows = payload.get("sessions")
      if not isinstance(rows, list) or len(rows) > 12:
        return False
      sanitized = []
      now = datetime.now(timezone.utc).timestamp() * 1000
      for row in rows:
        if not isinstance(row, dict) or not str(row.get("gameId", "")).isdigit() or int(row["gameId"]) <= 0:
          return False
        times = {key: row[key] for key in ("observedAt", "heartbeatAt", "endedAt") if key in row}
        if not all(isinstance(value, (int, float)) and 0 < value <= now for value in times.values()):
          return False
        if not {"observedAt", "heartbeatAt"}.issubset(times) or times["heartbeatAt"] > times["observedAt"]:
          return False
        sanitized.append({"gameId": str(int(row["gameId"])), **times, **({"localOwnership": row["localOwnership"]} if row.get("localOwnership") in ("mapped", "emulator") else {}), **({"localAppId": row["localAppId"]} if isinstance(row.get("localAppId"), str) and row["localAppId"].isdigit() else {})})
      return RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3").write(f"observed-sessions:{scope}", sanitized)
    return await asyncio.to_thread(write)

  async def export_retroachievements_diagnostics(self, payload: dict[str, Any] | None = None) -> dict[str, Any]:
    # Export aggregate, allowlisted data only. Never include account payloads,
    # resource queries, paths, credentials, or arbitrary log/provider bodies.
    report = await self.get_retroachievements_diagnostics()
    destination = LOGS_PATH / "retroachievements-diagnostics.json"
    def save():
      destination.parent.mkdir(parents=True, exist_ok=True)
      temporary = destination.with_suffix(".tmp")
      temporary.write_text(json.dumps(report, indent=2, allow_nan=False), encoding="utf-8")
      temporary.chmod(0o600)
      temporary.replace(destination)
    try:
      await asyncio.to_thread(save)
      return {"ok": True, "location": "Decky plugin logs/retroachievements-diagnostics.json"}
    except OSError:
      return {"ok": False, "message": "Could not write diagnostic export."}

  async def recover_retroachievements_resource(self, payload: dict[str, Any]) -> dict[str, Any]:
    target = payload.get("target")
    if target not in ("profile", "game", "history-checkpoint"):
      return {"ok": False, "message": "Choose a supported resource."}
    def credentials():
      return _load_provider_config("retroAchievements"), _load_secret_api_key("retroAchievements")
    config, secret = await asyncio.to_thread(credentials)
    if not config or not secret:
      return {"ok": False, "message": "Set up RetroAchievements in account settings."}
    scope = account_scope(config["username"], secret)
    scheduler = getattr(self, "_ra_requests", None)
    store = scheduler.store if scheduler else RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3")
    coordinator = getattr(self, "_ra_resources", None)
    if target == "history-checkpoint":
      history = getattr(self, "_ra_history", None)
      if history and scope in history.loads:
        return {"ok": False, "message": "History synchronization is already running."}
      ok = await asyncio.to_thread(store.rebuild_history_checkpoint, scope)
      return {"ok": ok, "message": "Coverage checkpoint rebuilt; verified events retained. Open Activity to resume."}
    if target == "game":
      game_id = str(payload.get("gameId", ""))
      if not re.fullmatch(r"[0-9]+", game_id):
        return {"ok": False, "message": "Enter a valid RetroAchievements game ID."}
      await self.invalidate_retroachievements_game({"gameId": game_id})
    else:
      kinds = ("profile", "summary", "recent-achievements", "recent-games", "completion-library")
      if coordinator:
        await coordinator.invalidate_kinds(scope, kinds)
      else:
        def invalidate_saved_group():
          for kind in kinds:
            store.invalidate(scope=scope, kind=kind)
        await asyncio.to_thread(invalidate_saved_group)
    return {"ok": True, "message": "Resource marked for revalidation on next entry. Saved data and cooldown retained."}

  async def compare_ra_achievements(self, payload: dict[str, Any]) -> Any:
    """Read another player's progress without publishing it into the viewer's game cache."""
    def credentials():
      key = _load_secret_api_key("retroAchievements")
      return _build_retroachievements_config_view(_load_provider_config("retroAchievements"), bool(key)), key

    config, key = await asyncio.to_thread(credentials)
    if not key or not config or config.get("username") != payload.get("viewer"):
      return None
    if payload.get("action") == "following":
      offset = payload.get("offset", 0)
      if type(offset) is not int or not 0 <= offset <= 100000:
        return None
      path = "API_GetUsersIFollow.php"
      query = {"o": offset, "c": 500}
    elif payload.get("action") == "game":
      user, game = payload.get("user"), payload.get("game")
      if not isinstance(user, str) or not re.fullmatch(r"[a-zA-Z0-9_.-]{1,64}", user):
        return None
      if not isinstance(game, str) or not re.fullmatch(r"[1-9][0-9]{0,9}", game):
        return None
      path = "API_GetGameInfoAndUserProgress.php"
      query = {"u": user, "g": game, "a": 1}
    else:
      return None
    return await self._request_ra(path=path, query=query, auth_query={"y": key},
                                  handled_http_statuses={401, 403, 404, 429})

  async def request_retroachievements_json(self, payload: dict[str, Any]) -> Any:
    path = _coerce_string(payload.get("path"))
    if path is None:
      raise RuntimeError("RetroAchievements request requires a path.")
    if path not in RETROACHIEVEMENTS_API_PATHS:
      raise RuntimeError("RetroAchievements request requires an allowed API endpoint.")

    def load_credentials() -> tuple[dict[str, Any] | None, str | None]:
      secret = _load_secret_api_key("retroAchievements")
      config = _build_retroachievements_config_view(_load_provider_config("retroAchievements"), secret is not None)
      return config, secret

    config, secret = await asyncio.to_thread(load_credentials)
    if config is None or config.get("hasApiKey") is not True:
      raise RuntimeError("RetroAchievements credentials are missing.")

    if secret is None:
      raise RuntimeError("RetroAchievements API key is missing.")

    query = payload.get("query")
    query_mapping = query if isinstance(query, Mapping) else None
    response = await self._ensure_ra_resource(
      path=path,
      query=query_mapping,
      auth_query=(
        {"y": secret}
        if path == "API_GetUserProfile.php"
        else {"u": config["username"], "y": secret}
      ),
      username=config["username"],
      force=payload.get("refreshIntent") == "explicit",
      active=payload.get("activeViewing") is True,
      entry_point=payload.get("entryPoint") if isinstance(payload.get("entryPoint"), str) else None,
    )
    if payload.get("resourceProtocol") == 1:
      return response
    return response.get("payload") if isinstance(response, dict) and response.get("raResource") == 1 else response


  async def synchronize_retroachievements_history(self, payload: dict[str, Any]) -> Any:
    def credentials():
      secret = _load_secret_api_key("retroAchievements")
      config = _load_provider_config("retroAchievements")
      return (config, secret)

    config, secret = await asyncio.to_thread(credentials)
    if not config or not config.get("username") or not secret:
      return {"handledHttpError": True, "status": 401, "category": "authentication"}
    username = config["username"]
    auth = {"u": username, "y": secret}
    profile = await self._ensure_ra_resource(path="API_GetUserProfile.php", query=None,
                                              auth_query=auth, username=username)
    if not isinstance(profile, dict) or profile.get("raResource") != 1:
      return profile
    raw = profile["payload"]
    member_since = raw.get("MemberSince", raw.get("memberSince"))
    try:
      parsed = datetime.fromisoformat(member_since.replace("Z", "+00:00"))
      if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
      start = int(parsed.timestamp())
      if start < 0 or start > int(datetime.now(timezone.utc).timestamp()):
        raise ValueError("Invalid membership date")
    except (AttributeError, TypeError, ValueError, OverflowError):
      return {"handledHttpError": True, "status": 422, "category": "history_membership_unavailable"}
    synchronizer = getattr(self, "_ra_history", None)
    if synchronizer is None:
      synchronizer = RaHistorySynchronizer(self._ra_resources.store, self._ra_resources)
      self._ra_history = synchronizer

    async def fetch_range(begin, end):
      return await asyncio.to_thread(_request_json, provider_id="retroachievements", provider_label="RetroAchievements",
        base_url="https://retroachievements.org/API/", path="API_GetAchievementsEarnedBetween.php",
        query={"f": begin, "t": end}, auth_query=auth,
        handled_http_statuses={401, 403, 404, 408, 425, 429, 500, 502, 503, 504})

    return await synchronizer.ensure(account_scope(username, secret), start, username, fetch_range,
                                     force=payload.get("refreshIntent") == "explicit")

  async def invalidate_retroachievements_game(self, payload: dict[str, Any]) -> bool:
    game_id = str(payload.get("gameId", ""))
    if not game_id.isdigit() or int(game_id) <= 0:
      return False

    def identity():
      secret = _load_secret_api_key("retroAchievements")
      config = _load_provider_config("retroAchievements")
      if secret is None or not config or not config.get("username"):
        return None
      return config["username"], account_scope(config["username"], secret)

    account = await asyncio.to_thread(identity)
    if account is None:
      return False
    username, scope = account
    query = {"g": game_id, "a": 1, "u": username}
    coordinator = getattr(self, "_ra_resources", None)
    if coordinator:
      await coordinator.invalidate_resource("API_GetGameInfoAndUserProgress.php", query, scope)
    else:
      key = resource_identity("API_GetGameInfoAndUserProgress.php", query, scope)[0]
      await asyncio.to_thread(RaStateStore(SETTINGS_PATH / "retroachievements.sqlite3").invalidate_key, key)
    return True

  async def validate_retroachievements_credentials(self, payload: dict[str, Any]) -> dict[str, Any]:
    username = _coerce_string(payload.get("username"))
    api_key = _coerce_string(payload.get("apiKey"))
    if username is None or api_key is None:
      return {"ok": False, "failure": {"category": "authentication"}}

    try:
      # API_GetUserProfile is a small authenticated endpoint and does not persist draft credentials.
      response = await self._request_ra(
        path="API_GetUserProfile.php",
        query=None,
        auth_query={"u": username, "y": api_key},
        handled_http_statuses={400, 401, 403, 404, 429},
      )
      if isinstance(response, Mapping) and response.get("handledHttpError") is True:
        return {
          "ok": False,
          "failure": {
            "category": "http",
            "statusCode": response.get("status"),
          },
        }
      # RetroAchievements can return a JSON error object for an unknown user without a HTTP error.
      if isinstance(response, Mapping) and any(
        key in response for key in ("Error", "error", "ErrorCode", "errorCode")
      ):
        return {"ok": False, "failure": {"category": "authentication"}}
      return {"ok": True}
    except _ProviderRequestError as cause:
      return {
        "ok": False,
        "failure": {
          "category": cause.category,
          **({"statusCode": cause.status_code} if cause.status_code is not None else {}),
        },
      }

  async def request_steam_json(self, payload: dict[str, Any]) -> Any:
    path = _coerce_string(payload.get("path"))
    if path is None:
      raise RuntimeError("Steam request requires a path.")
    if path not in STEAM_API_PATHS:
      raise RuntimeError("Steam request requires an allowed API endpoint.")

    def load_credentials() -> tuple[dict[str, Any] | None, str | None]:
      secret = _load_secret_api_key("steam")
      config = _build_steam_config_view(_load_provider_config("steam"), secret is not None)
      return config, secret

    config, secret = await asyncio.to_thread(load_credentials)
    if config is None or config.get("hasApiKey") is not True:
      raise RuntimeError("Steam credentials are missing.")

    if secret is None:
      raise RuntimeError("Steam Web API key is missing.")

    query = payload.get("query")
    query_mapping = query if isinstance(query, Mapping) else None
    handled_http_statuses_value = payload.get("handledHttpStatuses")
    handled_http_statuses: set[int] | None = None
    if isinstance(handled_http_statuses_value, list):
      handled_http_statuses = set()
      for status_value in handled_http_statuses_value:
        if isinstance(status_value, bool):
          continue
        if isinstance(status_value, (int, float)) and status_value >= 0:
          handled_http_statuses.add(int(status_value))
      if len(handled_http_statuses) == 0:
        handled_http_statuses = None
    if handled_http_statuses is None:
      handled_http_statuses = {401, 403, 429}
    else:
      handled_http_statuses.update({401, 403, 429})
    return await asyncio.to_thread(
      _request_json,
      provider_id="steam",
      provider_label="Steam",
      base_url="https://api.steampowered.com/",
      path=path,
      query=query_mapping,
      auth_query={
        "steamid": config["steamId64"],
        "key": secret,
      },
      handled_http_statuses=handled_http_statuses,
    )

  async def ac_steam_trophy_rates(self, app_id: int) -> dict[str, float]:
    if type(app_id) is not int or not 1 <= app_id <= 0xffffffff:
      return {}
    response = await asyncio.to_thread(
      _request_json, provider_id="steam", provider_label="Steam",
      base_url="https://api.steampowered.com/",
      path="ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/",
      query={"gameid": app_id}, auth_query={}, handled_http_statuses={404, 429},
      timeout_seconds=4,
    )
    percentages = response.get("achievementpercentages") if isinstance(response, Mapping) else None
    rows = percentages.get("achievements") if isinstance(percentages, Mapping) else None
    if not isinstance(rows, list) or len(rows) > 8192:
      return {}
    rates = {}
    for row in rows:
      if not isinstance(row, Mapping) or not isinstance(row.get("name"), str):
        continue
      value = row.get("percent")
      if type(value) not in (str, int, float):
        continue
      try:
        rate = float(value)
      except (ValueError, OverflowError):
        continue
      if 0 < rate <= 100:
        rates[row["name"]] = rate
    return rates

  async def request_steamhunters_json(self, payload: dict[str, Any]) -> Any:
    resource = _coerce_string(payload.get("resource"))
    if resource == "profile":
      steam_id = _coerce_string(payload.get("steamId"))
      if steam_id is None or not steam_id.isdigit() or not 15 <= len(steam_id) <= 20:
        raise RuntimeError("SteamHunters profile request requires a SteamID64.")
      path = f"steam-users/{steam_id}"
    else:
      raw_app_id = payload.get("appId")
      if isinstance(raw_app_id, bool) or not isinstance(raw_app_id, int) or raw_app_id <= 0:
        raise RuntimeError("SteamHunters request requires a positive Steam AppID.")

      if resource == "app":
        path = f"apps/{raw_app_id}"
      elif resource == "achievements":
        path = f"apps/{raw_app_id}/achievements"
      elif resource == "groups":
        path = f"GetAchievementGroups/v1?appid={raw_app_id}"
      else:
        raise RuntimeError("SteamHunters request requires an allowed resource.")

    return await asyncio.to_thread(
      _request_json,
      provider_id="steamhunters",
      provider_label="SteamHunters",
      base_url="https://steamhunters.com/api/",
      path=path,
      query=None,
      auth_query={},
      handled_http_statuses={404},
      timeout_seconds=STEAM_HUNTERS_REQUEST_TIMEOUT_SECONDS,
    )

  async def validate_steam_credentials(self, payload: dict[str, Any]) -> dict[str, Any]:
    steam_id64 = _coerce_string(payload.get("steamId64"))
    api_key = _coerce_string(payload.get("apiKey"))
    if steam_id64 is None or api_key is None:
      return {"ok": False, "failure": {"category": "account"}}
    if not steam_id64.isdigit() or not 15 <= len(steam_id64) <= 20:
      return {"ok": False, "failure": {"category": "account"}}

    try:
      response = await asyncio.to_thread(
        _request_json,
        provider_id="steam",
        provider_label="Steam",
        base_url="https://api.steampowered.com/",
        path="ISteamUser/GetPlayerSummaries/v2/",
        query={"steamids": steam_id64, "format": "json"},
        auth_query={"steamid": steam_id64, "key": api_key},
        handled_http_statuses={401, 403, 429},
      )
      if isinstance(response, Mapping) and response.get("handledHttpError") is True:
        return {"ok": False, "failure": {"category": "http", "statusCode": response.get("status")}}
      players = response.get("response", {}).get("players") if isinstance(response, Mapping) else None
      if not isinstance(players, list) or len(players) == 0:
        return {"ok": False, "failure": {"category": "account"}}
      return {"ok": True}
    except _ProviderRequestError as cause:
      return {"ok": False, "failure": {"category": cause.category, **({"statusCode": cause.status_code} if cause.status_code is not None else {})}}

  async def get_rpcs3_shortcut_trophies(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._rpcs3_shortcut_trophies(payload)

  async def get_rpcs3_achievement_toast_progress(self, payload: dict[str, Any]) -> dict[str, Any]:
    revision = payload.get("revision") if isinstance(payload, dict) else None
    if not isinstance(revision, str) or (revision and not re.fullmatch(r"[a-f0-9]{64}", revision)):
      return {"status": "unavailable"}
    return await self._rpcs3_shortcut_trophies(payload, toast_revision=revision)

  async def _rpcs3_shortcut_trophies(
    self, payload: dict[str, Any], *, toast_revision: str | None = None,
  ) -> dict[str, Any]:
    use_disc = isinstance(payload, dict) and payload.get("useSavedDiscMatch") is True
    verify_running_disc = use_disc and (payload.get("verifyRunningDisc") is True or toast_revision == "")

    def load(
      app_id: str, steam_id: str, *, home: Path, expected_title_id: str | None = None, include_artwork: bool = True,
    ) -> dict[str, Any]:
      saved = None
      # A Quick Access request may reach the backend before Steam has loaded the shortcut details.
      shortcut = get_disc_shortcut(app_id, steam_id, home=home) if use_disc or expected_title_id is not None else None
      if use_disc and (shortcut is None or shortcut.provider != "rpcs3"):
        _log("info", "RPCS3 shortcut trophy result", appId=app_id, outcome="unavailable",
             stage="optical-shortcut", reason="optical-shortcut-unrecognized")
        return {"status": "unavailable"}
      if shortcut is not None and shortcut.provider == "rpcs3":
        saved = _disc_matches.read(shortcut)
      if verify_running_disc:
        if shortcut is None or saved is None:
          return {"status": "unavailable", "reason": "needs-disc-match"}
        inserted = probe_disc(shortcut, home=home).get("identity")
        # The title is display metadata. The serial and trophy set IDs identify the disc.
        identity_fields = ("serial", "setId", "setIds")
        if inserted is None or any(inserted.get(field) != saved.get(field) for field in identity_fields):
          return {"status": "unavailable", "reason": "running-disc-unverified"}
      failures: list[str] = []
      result = load_rpcs3_shortcut_trophies(
        app_id, steam_id, home=home, saved_disc_identity=saved, diagnose=failures.append,
        toast_revision=toast_revision, include_hidden_details=toast_revision is None, expected_title_id=expected_title_id,
        include_artwork=include_artwork,
      )
      if failures and re.fullmatch(r"[0-9]{1,10}", app_id):
        _log("info", "RPCS3 shortcut trophy result", appId=app_id,
             outcome=result.get("status"), stage=failures[0], reason=result.get("reason"))
      if (saved is not None and shortcut is not None
          and (get_disc_shortcut(app_id, steam_id, home=home) != shortcut
               or _disc_matches.read(shortcut) != saved)):
        return {"status": "unavailable", "reason": "running-disc-unverified" if verify_running_disc else "needs-disc-match"}
      return result

    return await self._get_local_shortcut_data(
      payload, load, provider="rpcs3", resource="achievements" if toast_revision is None else "achievement-toast",
    )

  async def get_xenia_shortcut_achievements(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._get_local_shortcut_data(payload, load_xenia_shortcut_achievements, provider="xenia")

  async def get_gog_shortcut_achievements(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._get_local_shortcut_data(payload, load_gog_shortcut_achievements, provider="gog")

  async def get_gog_public_game_info(self, payload: dict[str, Any]) -> dict[str, Any]:
    product_id = payload.get("productId") if isinstance(payload, dict) else None
    return await asyncio.to_thread(load_gog_public_game_info, product_id)

  async def get_gog_library(self, payload: dict[str, Any]) -> dict[str, Any]:
    viewer = payload.get("steamId64") if isinstance(payload, dict) else None
    if not isinstance(viewer, str):
      return {"status": "unavailable"}
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    try:
      return await asyncio.to_thread(load_gog_library, viewer, home=home)
    except (OSError, ValueError, RuntimeError):
      return {"status": "unavailable"}

  async def get_xenia_profile_summary(self, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict) or not isinstance(payload.get("steamId64"), str):
      return {"status": "unavailable"}
    profile_id = payload.get("profileId")
    if profile_id is not None and not isinstance(profile_id, str):
      return {"status": "unavailable"}
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(load_xenia_profile_summary, payload["steamId64"], profile_id, home=home)

  async def get_xenia_unlock_chime(self) -> str | None:
    return await asyncio.to_thread(load_xenia_unlock_chime, SETTINGS_PATH)

  async def get_local_trophy_profile_summary(self, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict) or not isinstance(payload.get("steamId64"), str):
      return {"status": "unavailable"}
    provider, profile_id = payload.get("provider"), payload.get("profileId")
    if provider not in ("rpcs3", "shadps4") or (profile_id is not None and not isinstance(profile_id, str)):
      return {"status": "unavailable"}
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(
      load_local_trophy_profile_summary, provider, payload["steamId64"], profile_id, home=home, disc_matches=_disc_matches,
    )

  async def set_emulator_toast_sound(self, path: str, console: str | None = None, completion: bool = False) -> str | None:
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(import_emulator_toast_sound, path, home=home, settings=SETTINGS_PATH, console=console, completion=completion is True)

  async def get_emulator_toast_sound(self, console: str | None = None, completion: bool = False) -> str | None:
    return await asyncio.to_thread(load_emulator_toast_sound, SETTINGS_PATH, console, completion is True)

  async def get_rpcs3_unlock_chime(self) -> str | None:
    return await asyncio.to_thread(load_rpcs3_unlock_chime, SETTINGS_PATH)

  async def get_shadps4_unlock_chime(self) -> str | None:
    return await asyncio.to_thread(load_shadps4_unlock_chime, SETTINGS_PATH)

  @staticmethod
  def _pcsx2_retroachievements_username() -> str:
    config = _load_provider_config("retroAchievements")
    return _coerce_string(config.get("username")) or "" if isinstance(config, dict) else ""

  async def prepare_emulator_toast_config(self, payload: dict[str, Any]) -> dict[str, Any]:
    provider = payload.get("provider") if isinstance(payload, dict) else None
    if provider not in ("pcsx2", "rpcs3", "shadps4", "xenia"):
      return {"status": "unmatched"}
    allow_ps4 = payload.get("allowShadPs4Notifications") is True

    def load(app_id: str, steam_id: str, *, home: Path) -> dict[str, Any]:
      def disable(path: Path, kind: str) -> str:
        return _emulator_toast_config.disable(path, kind, home=home, allow_ps4_notifications=allow_ps4)

      if provider == "pcsx2":
        pcsx2 = resolve_pcsx2_shortcut_config(app_id, steam_id, home=home, username=self._pcsx2_retroachievements_username())
        if pcsx2 is None:
          return {"status": "unavailable"}
        return {"status": "ready" if pcsx2.popups_off else disable(pcsx2.path, "pcsx2")}
      if provider == "rpcs3":
        return load_rpcs3_shortcut_trophies(app_id, steam_id, home=home, configure_popup=disable)
      if provider == "shadps4":
        return load_shadps4_shortcut_trophies(
          app_id, steam_id, home=home, configure_popup=disable, allow_shared_popup_mute=allow_ps4,
        )
      config = load_xenia_shortcut_popup_config(app_id, steam_id, home=home)
      path = config.get("path")
      if config.get("status") == "needs-edit" and isinstance(path, str):
        return {"status": disable(Path(path), "xenia")}
      return {"status": "ready" if config.get("status") == "ready" else "unavailable"}

    return await self._get_local_shortcut_data(payload, load, provider=provider, resource="achievement-toast-config")

  async def get_pcsx2_achievement_toast_progress(self, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
      return {"status": "unmatched"}
    app_id, viewer, launch = (payload.get(key) for key in ("appid", "steamId64", "launch"))
    if not all(isinstance(value, str) for value in (app_id, viewer, launch)):
      return {"status": "unmatched"}
    reader = getattr(self, "_pcsx2_toast_reader", None)
    if reader is None:
      reader = Pcsx2ToastReader()
      self._pcsx2_toast_reader = reader
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(reader.read, app_id, viewer, launch, home=home,
                                   read_username=self._pcsx2_retroachievements_username)

  async def restore_emulator_toast_config(self, shadps4_notifications_only: bool = False) -> bool:
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    try:
      return await asyncio.to_thread(_emulator_toast_config.restore, home=home,
                                     ps4_notifications_only=shadps4_notifications_only is True)
    except (OSError, ValueError):
      return False

  async def get_xenia_achievement_toast_progress(self, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
      return {"status": "unmatched"}
    app_id, viewer, launch = (payload.get(key) for key in ("appid", "steamId64", "launch"))
    if not all(isinstance(value, str) for value in (app_id, viewer, launch)):
      return {"status": "unmatched"}
    reader = getattr(self, "_xenia_toast_reader", None)
    if reader is None:
      reader = XeniaToastReader()
      self._xenia_toast_reader = reader
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    return await asyncio.to_thread(reader.read, app_id, viewer, launch, home=home)

  async def get_shadps4_shortcut_trophies(self, payload: dict[str, Any]) -> dict[str, Any]:
    def load(
      app_id: str, steam_id: str, *, home: Path, expected_title_id: str | None = None, include_artwork: bool = True,
    ) -> dict[str, Any]:
      failures: list[str] = []
      result = load_shadps4_shortcut_trophies(
        app_id, steam_id, home=home, diagnose=failures.append, expected_title_id=expected_title_id,
        include_artwork=include_artwork,
      )
      _log("info", "shadPS4 shortcut trophy result", engine="ac-shadps4-trophies", appId=app_id,
           outcome=result.get("status"), stage=failures[0] if failures else "complete",
           total=result.get("total"))
      return result

    return await self._get_local_shortcut_data(payload, load, provider="shadps4")

  async def get_shadps4_achievement_toast_progress(self, payload: dict[str, Any]) -> dict[str, Any]:
    revision = payload.get("revision") if isinstance(payload, dict) else None
    if not isinstance(revision, str) or (revision and not re.fullmatch(r"[a-f0-9]{64}", revision)):
      return {"status": "unavailable"}

    def load(app_id: str, steam_id: str, *, home: Path) -> dict[str, Any]:
      return load_shadps4_shortcut_trophies(app_id, steam_id, home=home, toast_revision=revision)

    return await self._get_local_shortcut_data(payload, load, provider="shadps4", resource="achievement-toast")

  async def get_rpcs3_shortcut_game_info(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._get_local_shortcut_data(payload, load_rpcs3_shortcut_game_info, provider="rpcs3", resource="game-info")

  async def get_shadps4_shortcut_game_info(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._get_local_shortcut_data(payload, load_shadps4_shortcut_game_info, provider="shadps4", resource="game-info")

  async def get_xenia_shortcut_game_info(self, payload: dict[str, Any]) -> dict[str, Any]:
    return await self._get_local_shortcut_data(payload, load_xenia_shortcut_game_info, provider="xenia", resource="game-info")

  async def _get_local_shortcut_data(
    self, payload: dict[str, Any], load: Callable[..., dict[str, Any]], *,
    provider: str, resource: str = "achievements",
  ) -> dict[str, Any]:
    if not isinstance(payload, dict):
      return {"status": "unavailable"}
    read_options: dict[str, Any] = {}
    if resource == "achievements" and "expectedTitleId" in payload:
      title = payload["expectedTitleId"]
      if not isinstance(title, str):
        return {"status": "unavailable"}
      read_options["expected_title_id"] = title
      if provider in ("rpcs3", "shadps4") and payload.get("includeArtwork") is False:
        read_options["include_artwork"] = False
    app_id = _coerce_string(payload.get("appid"))
    steam_id = _coerce_string(payload.get("steamId64"))
    if app_id is None or not re.fullmatch(r"[0-9]{10}", app_id) or not (1 << 31) <= int(app_id) < (1 << 32):
      return {"status": "unmatched"}
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())

    def reject(stage: str, reason: str) -> dict[str, Any]:
      _log("info", "Native emulator shortcut result", appId=app_id, provider=provider,
           resource=resource, outcome="unavailable", stage=stage, reason=reason)
      return {"status": "unavailable"}

    if steam_id is None:
      return reject("steam-shortcut-owner", "missing-steam-viewer")

    def load_for_current_user() -> dict[str, Any]:
      # The live Steam UI supplies its viewer. Saved login history can be
      # missing or stale and is not the owner of a native game-page request.
      failures: list[str] = []
      before = load_steam_account_shortcut(app_id, steam_id, home=home, diagnose=failures.append)
      if before is None:
        return reject("steam-shortcut-owner", failures[0] if failures else "shortcut-unavailable")
      try:
        result = load(app_id, steam_id, home=home, **read_options)
      except (OSError, ValueError, RuntimeError):
        return reject("local-emulator-data", "reader-failed")
      after = load_steam_account_shortcut(app_id, steam_id, home=home, diagnose=failures.append)
      if after != before:
        return reject("steam-shortcut-recheck", failures[0] if failures else "shortcut-changed")
      return result

    return await asyncio.to_thread(load_for_current_user)

  async def optical_disc_match(self, payload: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(payload, dict):
      return {"status": "unavailable"}
    app_id = _coerce_string(payload.get("appId"))
    operation = payload.get("operation")
    if app_id is None or operation not in ("probe", "save", "clear", "verify-ps2-launch"):
      return {"status": "unavailable"}
    verify_launch = operation == "verify-ps2-launch"
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    provider: str | None = None

    def report(result: dict[str, Any]) -> dict[str, Any]:
      if operation == "probe":
        boot_probe = result.pop("ps3BootProbe", None)
        identity = result.get("identity") if provider == "rpcs3" else None
        media = {
          "serial": identity["serial"], "trophySetCount": len(identity["setIds"]) if "setIds" in identity else 1,
        } if isinstance(identity, dict) else {}
        if provider == "rpcs3" and boot_probe is not None:
          media["ps3BootProbe"] = boot_probe
        _log("info", "Optical disc probe result",
             appId=app_id if re.fullmatch(r"[0-9]{1,10}", app_id) else None,
             provider=provider, outcome=result.get("status"), reason=result.get("reason"), **media)
      elif verify_launch:
        _log("info", "PS2 launch disc result", appId=app_id if re.fullmatch(r"[0-9]{1,10}", app_id) else None,
             outcome=result.get("status"), reason=result.get("reason"))
      return result

    viewer = _coerce_string(payload.get("steamId64"))
    if ("steamId64" in payload or verify_launch) and (viewer is None or not re.fullmatch(r"[1-9][0-9]{16}", viewer)):
      return report({"status": "unavailable", "reason": "steam-account-unavailable"})

    def load_for_current_user() -> dict[str, Any]:
      nonlocal provider
      # The live Steam client can identify its viewer when loginusers.vdf has
      # ambiguous or stale MostRecent flags. The account's own shortcut must
      # still exist and match before issuing or accepting a save proof.
      steam_id = viewer or _get_current_steam_id64(home)
      if steam_id is None:
        return {"status": "unavailable", "reason": "steam-account-unavailable"}
      shortcut = get_disc_shortcut(app_id, steam_id, home=home)
      if shortcut is None:
        return {"status": "unavailable", "reason": "shortcut-unrecognized"}
      provider = shortcut.provider
      if viewer is None and _get_current_steam_id64(home) != steam_id:
        return {"status": "unavailable", "reason": "steam-account-unavailable"}
      if operation == "clear":
        _disc_matches.clear(shortcut)
        return {"status": "cleared"}
      if operation == "save":
        proof = _coerce_string(payload.get("proof"))
        return {"status": "saved" if proof is not None and _disc_matches.save(shortcut, proof) else "unavailable"}
      saved = _disc_matches.read(shortcut)
      if verify_launch and (provider != "retroachievements" or saved is None):
        return {"status": "unavailable", "reason": "needs-disc-match"}
      probe = probe_disc(shortcut, home=home)
      if viewer is None and _get_current_steam_id64(home) != steam_id:
        return {"status": "unavailable", "reason": "steam-account-unavailable"}
      if get_disc_shortcut(app_id, steam_id, home=home) != shortcut:
        return {"status": "unavailable", "reason": "shortcut-changed"}
      identity = probe.get("identity")
      if verify_launch:
        if identity is None:
          return {"status": "unavailable", "reason": probe.get("reason")}
        if identity != saved or _disc_matches.read(shortcut) != saved:
          return {"status": "unavailable", "reason": "running-disc-unverified"}
        return {"status": "verified", "romHash": identity["romHash"]}
      if identity is None:
        failure = {"status": "unavailable", "reason": probe.get("reason"), "saved": saved}
        if provider == "rpcs3" and "ps3BootProbe" in probe:
          failure["ps3BootProbe"] = probe["ps3BootProbe"]
        return failure
      if "expectedIdentity" in payload and identity != payload["expectedIdentity"]:
        return {"status": "unavailable", "reason": "drive-changed"}
      return {"status": "verified", "identity": identity, "proof": _disc_matches.offer(shortcut, identity), "saved": saved}

    try:
      result = await asyncio.to_thread(load_for_current_user)
    except (OSError, ValueError, RuntimeError):
      result = {"status": "unavailable", "reason": "optical-probe-failed"} if operation == "probe" else {"status": "unavailable"}
    return report(result)

  async def get_steam_shortcut_metadata(self, payload: dict[str, Any]) -> dict[str, Any] | None:
    raw_app_id = payload.get("appId")
    app_id = _coerce_string(raw_app_id)
    if app_id is None and isinstance(raw_app_id, (int, float)) and not isinstance(raw_app_id, bool):
      app_id = str(int(raw_app_id))

    if app_id is None:
      return None

    metadata = await asyncio.to_thread(_load_steam_shortcut_metadata, app_id)
    if metadata is None:
      return None

    result = dict(metadata)
    if parse_pcsx2_optical_target(result) is not None:
      home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())

      viewer = _coerce_string(payload.get("steamId64"))
      if "steamId64" in payload and (viewer is None or not re.fullmatch(r"[1-9][0-9]{16}", viewer)):
        return result

      def read_disc_metadata() -> dict[str, Any] | None:
        steam_id = viewer or _get_current_steam_id64(home)
        shortcut = get_disc_shortcut(app_id, steam_id, home=home) if steam_id is not None else None
        if shortcut is None or shortcut.provider != "retroachievements":
          return None
        saved = _disc_matches.read(shortcut)
        if viewer is None and _get_current_steam_id64(home) != steam_id:
          return None
        return {
          "owner": steam_id,
          "savedHash": saved.get("romHash") if saved is not None else None,
        }

      disc_metadata = await asyncio.to_thread(read_disc_metadata)
      if disc_metadata is not None:
        result["opticalDisc"] = disc_metadata
    return result

  async def ac_emulator_updates(self, payload: dict[str, Any]) -> dict[str, Any]:
    action = payload.get("action") if isinstance(payload, dict) else None
    if action in ("check", "install", "queue", "restore", "installBatch", "cancel", "cancelBatch", "later", "skip",
                  "setInstallLocation", "forgetInstallLocation"):
      _log("info", "ac-emulator-updates request", action=action)
    return self._emulator_updates.request(payload)

  async def ac_tool_event(self, payload: dict[str, Any]) -> bool:
    if not isinstance(payload, dict):
      return False
    operation, outcome = payload.get("operation"), payload.get("outcome")
    if operation not in ("add-rom", "add-disc", "milestone", "emulator-updates"):
      return False
    if outcome not in ("failed", "duplicate", "changed", "conflict", "created", "cancelled",
                       "separate", "unconfirmed", "linked", "link-failed", "collection-failed",
                       "batch", "display-accepted", "display-unavailable", "stale", "muted",
                       "detected", "matched", "unmatched", "unavailable"):
      return False
    counts = {key: payload[key] for key in ("count", "total", "delaySeconds")
              if type(payload.get(key)) is int and 0 <= payload[key] <= 100000}
    _log("info", "ac-" + operation, outcome=outcome, **counts)
    return True

  async def ac_add_disc(self, payload: dict[str, Any]) -> dict[str, Any]:
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    try:
      result = await asyncio.to_thread(_ac_add_disc.prepare, home, payload, _disc_matches)
    except Exception:
      _log("warning", "ac-add-disc probe failed")
      raise
    _log("info", "ac-add-disc probe", outcome=result.get("status"), drives=len(result.get("drives", [])))
    return result

  async def ac_add_game_extensions(self) -> list[str]:
    return _ac_add_game.EXTENSIONS

  async def ac_add_game_start(self) -> str:
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    try:
      return await asyncio.to_thread(_ac_add_game.ac_add_game_start, home)
    except (OSError, RuntimeError):
      return str(home)

  async def ac_browse_roms(self, path: str) -> dict[str, Any] | None:
    if not isinstance(path, str) or not path or len(path) > 4096:
      return None
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    try:
      result = await asyncio.to_thread(_ac_add_game.ac_browse_roms, path, home)
      _log("info", "ac-add-rom browse", folders=len(result["folders"]), files=len(result["files"]))
      return result
    except (OSError, ValueError, RuntimeError):
      _log("warning", "ac-add-rom browse failed")
      return None

  async def ac_prepare_add_game(self, payload: dict[str, Any]) -> dict[str, Any]:
    path = payload.get("path") if isinstance(payload, dict) else None
    viewer = payload.get("viewer") if isinstance(payload, dict) else None
    if not isinstance(path, str) or not path or len(path) > 4096 or not isinstance(viewer, str):
      return {"status": "unsupported"}
    home = Path(getattr(decky, "DECKY_USER_HOME", None) or Path.home())
    result = await asyncio.to_thread(_ac_add_game.ac_prepare_add_game, path, viewer, home,
                                   include_hash=payload.get("includeHash") is True,
                                   selected=payload.get("system", ""))
    _log("info", "ac-add-rom prepare", outcome=result.get("status"), hashed=bool(result.get("hash")))
    return result

  async def get_steam_shortcut_rom_hash(self, payload: dict[str, Any]) -> dict[str, Any] | None:
    raw_app_id = payload.get("appId")
    app_id = _coerce_string(raw_app_id)
    if app_id is None and isinstance(raw_app_id, (int, float)) and not isinstance(raw_app_id, bool):
      app_id = str(int(raw_app_id))

    if app_id is None:
      return None

    raw_console_id = payload.get("consoleId")
    if isinstance(raw_console_id, bool) or not isinstance(raw_console_id, int) or not 1 <= raw_console_id <= 65535:
      return None

    result = await asyncio.to_thread(_load_steam_shortcut_rom_hash, app_id, raw_console_id)
    if raw_console_id == 21 and re.fullmatch(r"[0-9]{1,10}", app_id):
      ps2_result = result or {}
      _log("info", "PCSX2 ROM hash result", appId=app_id,
           outcome=ps2_result.get("romHashStatus", "shortcut-unavailable"),
           romPathDetected=ps2_result.get("shortcutRomPathDetected", False),
           candidateCount=ps2_result.get("candidateCount"),
           mediaExtension=ps2_result.get("candidateExtension"),
           reason=ps2_result.get("hashResolverSkippedReason"))
    if result is None:
      return None

    return dict(result)
