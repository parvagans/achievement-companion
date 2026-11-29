"""Per-shortcut optical identities. Progress remains owned by its provider."""
from __future__ import annotations

import hashlib
import json
import re
import secrets
import threading
import time
from collections import OrderedDict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Mapping

from . import ra_hash, rpcs3_trophies
from .steam_shortcuts import load_steam_account_shortcut
from .storage import read_json_file, write_json_file

_MAX_PENDING = 32
_PENDING_SECONDS = 300
_MAX_ACCOUNT_MATCHES = 1024


@dataclass(frozen=True)
class DiscShortcut:
  steam_id: str
  app_id: str
  provider: str
  fingerprint: str


def get_disc_shortcut(app_id: str, steam_id: str, *, home: Path) -> DiscShortcut | None:
  if not re.fullmatch(r"[1-9][0-9]{0,9}", app_id) or not re.fullmatch(r"[1-9][0-9]{16}", steam_id):
    return None
  row = load_steam_account_shortcut(app_id, steam_id, home=home)
  if row is None:
    return None
  target = ra_hash.get_pcsx2_optical_shortcut_target(app_id, steam_id, home=home)
  provider = "retroachievements"
  if target is None:
    target = rpcs3_trophies.get_rpcs3_optical_shortcut_target(app_id, steam_id, home=home)
    provider = "rpcs3"
  if target is None:
    return None
  command = [str(value) for key, value in sorted(row.items()) if key.lower() in ("exe", "startdir", "launchoptions")]
  fingerprint = hashlib.sha256(json.dumps([provider, target, command]).encode()).hexdigest()
  return DiscShortcut(steam_id, app_id, provider, fingerprint)


def match_identity(provider: str, value: Any) -> dict[str, Any] | None:
  if not isinstance(value, dict):
    return None
  if provider == "retroachievements":
    rom_hash = value.get("romHash")
    if isinstance(rom_hash, str) and re.fullmatch(r"[a-f0-9]{32}", rom_hash):
      return {"romHash": rom_hash}
  if provider == "rpcs3":
    return rpcs3_trophies.normalize_disc_identity(value)
  return None


def probe_disc(shortcut: DiscShortcut, *, home: Path) -> dict[str, Any]:
  if shortcut.provider == "retroachievements":
    value = ra_hash.load_pcsx2_shortcut_disc_hash(shortcut.app_id, shortcut.steam_id, home=home) or {}
    if value.get("status") == "resolved":
      identity = match_identity(shortcut.provider, value)
      return {"identity": identity} if identity is not None else {"reason": "disc-hash-unavailable"}
    return {"reason": value.get("reason") or "disc-hash-unavailable"}

  value = rpcs3_trophies.load_rpcs3_optical_shortcut_identity(shortcut.app_id, shortcut.steam_id, home=home)
  if value.get("status") == "matched":
    identity = match_identity(shortcut.provider, value.get("identity"))
    if identity is not None:
      return {"identity": identity}
  failure = {"reason": value.get("reason") or "ps3-trophy-set-unavailable"}
  if "ps3BootProbe" in value:
    failure["ps3BootProbe"] = value["ps3BootProbe"]
  return failure


class DiscMatchStore:
  def __init__(self, path: Path):
    self._path = path
    self._lock = threading.Lock()
    self._pending: OrderedDict[DiscShortcut, tuple[str, float, dict[str, Any]]] = OrderedDict()

  def _read_accounts(self) -> dict[str, Any]:
    state = read_json_file(self._path)
    accounts = state.get("accounts", {})
    return accounts if isinstance(accounts, dict) else {}

  @staticmethod
  def _read_rows(accounts: Mapping[str, Any], shortcut: DiscShortcut) -> dict[str, Any]:
    rows = accounts.get(shortcut.steam_id)
    return rows if isinstance(rows, dict) else {}

  def read(self, shortcut: DiscShortcut) -> dict[str, Any] | None:
    with self._lock:
      value = self._read_rows(self._read_accounts(), shortcut).get(shortcut.app_id)
    if (not isinstance(value, dict) or value.get("provider") != shortcut.provider
        or value.get("fingerprint") != shortcut.fingerprint):
      return None
    return match_identity(shortcut.provider, value.get("identity"))

  def offer(self, shortcut: DiscShortcut, identity: dict[str, Any]) -> str:
    proof = secrets.token_urlsafe(24)
    with self._lock:
      self._pending.pop(shortcut, None)
      self._pending[shortcut] = (proof, time.monotonic() + _PENDING_SECONDS, identity)
      if len(self._pending) > _MAX_PENDING:
        self._pending.popitem(last=False)
    return proof

  def save(self, shortcut: DiscShortcut, proof: str) -> bool:
    if not re.fullmatch(r"[A-Za-z0-9_-]{32}", proof):
      return False
    with self._lock:
      offer = self._pending.get(shortcut)
      if offer is None or time.monotonic() >= offer[1] or not secrets.compare_digest(proof, offer[0]):
        return False
      accounts = self._read_accounts()
      rows = self._read_rows(accounts, shortcut)
      if shortcut.app_id not in rows and len(rows) >= _MAX_ACCOUNT_MATCHES:
        return False
      rows[shortcut.app_id] = {
        "provider": shortcut.provider,
        "fingerprint": shortcut.fingerprint,
        "identity": offer[2],
      }
      accounts[shortcut.steam_id] = rows
      write_json_file(self._path, {"accounts": accounts})
      self._pending.pop(shortcut, None)
      return True

  def clear(self, shortcut: DiscShortcut) -> None:
    with self._lock:
      self._pending.pop(shortcut, None)
      accounts = self._read_accounts()
      rows = self._read_rows(accounts, shortcut)
      if shortcut.app_id in rows:
        del rows[shortcut.app_id]
        if not rows:
          del accounts[shortcut.steam_id]
        write_json_file(self._path, {"accounts": accounts})
