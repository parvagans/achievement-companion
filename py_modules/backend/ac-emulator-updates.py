"""Single-writer emulator jobs, independent of the plugin's own updater."""
from __future__ import annotations

import asyncio
import json
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from importlib import import_module

inv = import_module(".ac-emulator-inventory", __package__)
feeds = import_module(".ac-emulator-releases", __package__)
installer = import_module(".ac-emulator-install", __package__)
CHECK_INTERVAL = 6 * 3600


class EmulatorUpdates:
  def __init__(self, home, settings):
    self.home = home.resolve()
    self.log = lambda *args, **kwargs: None
    self.path = settings / "ac-emulator-updates.json"
    self.state = {"background": False, "nightly": False, "skip": {}, "later": {}, "backup": {}, "history": [],
                  "installLocation": ""}
    try:
      stored = json.loads(inv.small(self.path))
      if isinstance(stored, dict):
        for key, default in self.state.items():
          if type(stored.get(key)) is type(default):
            self.state[key] = stored[key]
    except (OSError, ValueError):
      pass
    self.manual_count = 0
    self.manual_error = ""
    self.rows = []
    self.offers = {}
    self.restores = {}
    self.busy = ""
    self.queued = None
    self.batch = []
    self.deferred = {}
    self.error = ""
    self.progress = 0
    self.phase = ""
    self.active_name = ""
    self.checked = 0
    self.closed = False
    self.job = None
    self.timer = None

  def start(self):
    self.timer = asyncio.create_task(self._tick())

  async def close(self):
    self.closed = True
    if self.timer:
      self.timer.cancel()
      await asyncio.gather(self.timer, return_exceptions=True)
    if self.job:
      await asyncio.gather(self.job, return_exceptions=True)

  async def _tick(self):
    while True:
      await asyncio.sleep(5 if self.queued or self.deferred else 15)
      if self.busy or self.closed:
        continue
      if self.queued:
        self._start("waiting", self._resume)
      elif self.deferred:
        self._start("waiting", self._resume_batch)
      elif self.state["background"] and time.time() - self.checked >= CHECK_INTERVAL:
        self._start("checking", self._check)

  def _save(self):
    installer.atomic(self.path, json.dumps(self.state, ensure_ascii=False).encode())

  def _snapshot(self):
    now = time.time()
    queued = self.queued
    rows = []
    for row in self.rows:
      key = row["id"]
      build = row.get("build")
      skipped = bool(build and self.state["skip"].get(key) == build)
      later = self.state["later"].get(key, {})
      muted = skipped or (later.get("build") == build and later.get("until", 0) > now)
      rows.append(dict(row, hiddenUntil=later.get("until", 0) if muted and not skipped else 0, skipped=skipped, notify=bool(build and not muted)))
    return dict(rows=rows, batch=[dict(entry) for entry in self.batch], background=self.state["background"], nightly=self.state["nightly"],
                history=self.state["history"], checked=self.checked, busy=self.busy,
                queued=queued[0] if queued else "", progress=self.progress, phase=self.phase, activeName=self.active_name,
                error=self.error, installLocation=self.state["installLocation"], manualCount=self.manual_count,
                manualError=self.manual_error)

  def _start(self, label, work):
    self.error = ""
    self.busy = label
    self.progress = 0
    self.phase = ""
    self.active_name = ""
    self.job = asyncio.create_task(self._run(work))

  async def _run(self, work):
    try:
      await asyncio.to_thread(work)
    except feeds.Unavailable as exc:
      self.error = str(exc)
    except Exception:
      self.error = "failed"
    finally:
      self.log("info", "ac-emulator-updates job", operation=self.busy,
               outcome="failed" if self.error or self.manual_error else "finished", count=len(self.rows))
      self.busy = ""

  def _inspect(self, item, listing):
    key = item.key
    status = item.blocked or ("disabled" if item.channel == "nightly" and not self.state["nightly"] else "")
    backup = self.state["backup"].get(key)
    details = {}
    can_restore = False
    revision = item.revision
    approval = None
    try:
      can_restore = bool(backup and not item.blocked and installer.active(item, backup))
      if not status:
        offer = feeds.check(item, self.home, backup, listing, nightly=self.state["nightly"])
        if offer:
          status = "available"
          offer["installedVersion"] = item.version
          review = inv.token(revision, offer)
          details = dict(build=offer["build"], latest=offer["version"], notes=offer["notes"],
                         running=installer.running(item), date=offer["date"], size=offer["size"], review=review)
          approval = (review, revision, offer)
        else:
          status = "current"
    except feeds.Unavailable as exc:
      status = str(exc)
    except Exception:
      status = "offline"
    # Keep a verified local version visible even if the release service is offline.
    # This never turns a failed check into an approval.
    if can_restore and item.kind in ("appimage", "rpcs3") and not item.version:
      item.version = backup.get("version", "")
      item.channel = backup.get("channel", "")
    row = dict(id=key, name=item.name, path=str(item.path), kind=item.kind, channel=item.channel,
               version=item.version, games=len(item.games), cores=item.cores, manual=item.manual, status=status,
               restore=backup["build"] if can_restore else "", **details)
    return row, approval, revision

  def _scan(self, location):
    items = inv.discover(self.home)
    if not location:
      return items, "", 0, ""
    try:
      folder, extra, count = inv.manual_appimages(self.home, location, items, backups=self.state["backup"])
    except inv.ManualFolderError as exc:
      return items, location, 0, str(exc)
    names = {item.name for item in extra}
    manual_targets = {item.path for item in extra if item.kind in ("rpcs3", "appimage")}
    items = {key: item for key, item in items.items()
             if not (item.blocked == "missing" and item.name in names)
             and not (item.kind == "local" and item.blocked == "unsupported" and item.path in manual_targets)}
    items.update((item.key, item) for item in extra)
    return items, str(folder), count, ""

  def _discover(self):
    return self._scan(self.state["installLocation"])[0]

  def _set_install_location(self, path):
    self.manual_error = ""
    if not isinstance(path, str) or not path:
      self.manual_error = "manualUnavailable"
      return
    self._save_install_location(path)

  def _save_install_location(self, location):
    scanned = self._scan(location)
    _, canonical, _, error = scanned
    if error:
      self.manual_error = error
      return
    previous = self.state["installLocation"]
    self.state["installLocation"] = canonical
    try:
      self._save()
    except OSError:
      self.state["installLocation"] = previous
      self.manual_error = "failed"
      return
    self._check(scanned)

  def _check(self, scanned=None):
    self.checked = int(time.time())
    self.offers = {}
    self.restores = {}
    self.rows = []
    items, _, self.manual_count, self.manual_error = scanned or self._scan(self.state["installLocation"])
    # Share a single remote listing per Flatpak scope. Limit concurrent disk reads and requests.
    groups = {}
    for item in items.values():
      source = item.scope or item.key
      groups.setdefault(source, []).append(item)

    def inspect_group(group):
      listing = {}
      results = []
      for item in group:
        if self.closed:
          break
        results.append(self._inspect(item, listing))
      return results

    results = {}
    with ThreadPoolExecutor(max_workers=3, thread_name_prefix="ac-emu-check") as pool:
      pending = [pool.submit(inspect_group, group) for group in groups.values()]
      for task in as_completed(pending):
        for row, approval, revision in task.result():
          key = row["id"]
          results[key] = row
          if row["restore"]:
            self.restores[key] = revision
          if approval:
            self.offers[key] = approval
        self.rows = [results[k] for k in items if k in results]
    self.checked = int(time.time())

  def _perform(self, key, revision, offer=None, restore=None, refresh=True):
    def validate():
      if self.closed:
        raise feeds.Unavailable("changed")
      current = self._discover().get(key)
      if not current or current.blocked or current.revision != revision:
        raise feeds.Unavailable("changed")
      return current

    def guard():
      if installer.running(validate()):
        raise feeds.Unavailable("running")

    def progress(amount):
      if isinstance(amount, str):
        self.phase = amount
      else:
        self.progress = amount
        self.phase = "downloading"

    def remember(record):
      if item.kind in ("appimage", "rpcs3"):
        record.update(emulator=item.name, bytes=offer["size"])
      self.state["backup"][key] = record
      self._save()

    item = validate()
    self.active_name = item.name
    context = dict(emulator=item.name, package=item.kind, operation="restore" if restore else "install")
    self.log("info", "ac-emulator-updates started", **context)
    old = self.state["backup"].get(key)
    try:
      if restore:
        installer.restore(item, restore, guard)
        self.state["backup"].pop(key, None)
        self.state["skip"][key] = restore["build"]
      else:
        installer.install(item, offer, guard, progress, remember)
      event = dict(name=item.name, when=int(time.time()), action="restored" if restore else "installed",
                   version=(restore.get("previous", restore["version"]) if restore else offer["version"]))
      self.state["history"] = [event, *self.state["history"][:29]]
      self._save()
      self.log("info", "ac-emulator-updates verified", **context, version=event["version"])
      if not restore:
        installer.retire_backup(item, old, self.state["backup"])
    except Exception as exc:
      self.log("warning", "ac-emulator-updates failed", **context, phase=self.phase, reason=type(exc).__name__)
      # Preserve the last working rollback if the attempted switch never became active.
      current = self.state["backup"].get(key)
      changed = self._discover().get(key) if current != old and current else None
      if current != old and current and (not changed or not installer.active(changed, current)):
        if old:
          self.state["backup"][key] = old
        else:
          self.state["backup"].pop(key, None)
        self._save()
      raise
    finally:
      if refresh and not self.closed:
        self.phase = ""
        self.busy = "checking"
        self._check()

  def _batch_start(self, choices):
    # Freeze the reviewed builds. Never expand a batch from a new scan or client paths.
    available = {r["id"]: r for r in self._snapshot()["rows"] if r["notify"]}
    if not isinstance(choices, list) or not 0 < len(choices) <= len(available):
      self.error = "changed"
      return
    jobs = {}
    for choice in choices:
      key = choice.get("id") if isinstance(choice, dict) else None
      if (not isinstance(key, str) or key in jobs or key not in available or key not in self.offers
          or self.offers[key][0] != choice.get("review")):
        self.error = "changed"
        return
      _, revision, offer = self.offers[key]
      jobs[key] = (revision, offer)
    self.batch = [dict(id=k, name=available[k]["name"], version=available[k]["latest"], status="pending") for k in jobs]
    self._start("installing", lambda: self._batch_run(jobs))

  def _resume_batch(self):
    self._batch_run(dict(self.deferred))

  def _batch_run(self, jobs):
    changed = False
    for entry in self.batch:
      key = entry["id"]
      if self.closed or key not in jobs:
        continue
      revision, offer = jobs[key]
      self.progress = 0
      self.phase = ""
      self.active_name = entry["name"]
      try:
        item = self._discover().get(key)
        if not item or item.blocked or item.revision != revision:
          raise feeds.Unavailable("changed")
        if installer.running(item):
          raise feeds.Unavailable("running")
        self.busy = entry["status"] = "installing"
        changed = True
        self._perform(key, revision, offer, refresh=False)
        entry["status"] = "installed"
      except feeds.Unavailable as exc:
        if str(exc) == "running":
          self.deferred[key] = jobs[key]
          entry["status"] = "waiting"
          continue
        entry["status"] = "failed"
        entry["reason"] = str(exc)
      except Exception:
        entry["status"] = "failed"
      self.deferred.pop(key, None)
    self.active_name = self.phase = ""
    if not self.closed and (changed or not self.deferred):
      self.busy = "checking"
      self._check()

  def _resume(self):
    key, revision, offer = self.queued
    try:
      item = self._discover().get(key)
      if not item or item.revision != revision:
        raise feeds.Unavailable("changed")
      if installer.running(item):
        return
    except Exception:
      self.queued = None
      raise
    self.queued = None
    self.busy = "installing"
    self._perform(key, revision, offer)

  def _review(self, key, action):
    _, revision, offer = self.offers[key]
    if action in ("skip", "undoSkip", "later"):
      if action == "later":
        self.state["later"][key] = dict(build=offer["build"], until=int(time.time()) + 86400)
      elif action == "skip":
        self.state["skip"][key] = offer["build"]
      else:
        self.state["skip"].pop(key, None)
        self.state["later"].pop(key, None)
      self._save()
      return
    if action == "queue":
      item = self._discover().get(key)
      if not item or item.revision != revision or not installer.running(item):
        raise feeds.Unavailable("changed")
      self.queued = (key, revision, offer)
      return
    self._perform(key, revision, offer)

  def request(self, payload):
    if not isinstance(payload, dict) or self.closed:
      raise ValueError("invalid request")
    action = payload.get("action", "status")
    key = payload.get("id")
    review = payload.get("review")
    if self.busy or action == "status":
      return self._snapshot()
    if self.deferred:
      if action == "cancelBatch":
        for entry in self.batch:
          if entry["id"] in self.deferred:
            entry["status"] = "cancelled"
        self.deferred.clear()
      return self._snapshot()
    if action == "cancel" and self.queued and self.queued[0] == key:
      self.queued = None
    elif self.queued:
      return self._snapshot()
    elif action == "installBatch":
      self._batch_start(payload.get("choices"))
    elif action == "dismissBatch":
      self.batch = []
    elif action == "check":
      self._start("checking", self._check)
    elif action == "setInstallLocation":
      self._start("checking", lambda: self._set_install_location(payload.get("path")))
    elif action == "forgetInstallLocation":
      self._start("checking", lambda: self._save_install_location(""))
    elif action in ("background", "nightly") and type(payload.get("value")) is bool:
      def update_setting():
        self.state[action] = payload["value"]
        self._save()
        if action == "nightly":
          self._check()
      self._start("saving", update_setting)
    elif isinstance(key, str) and isinstance(review, str):
      if action == "restore":
        record = self.state["backup"].get(key)
        if record and record["build"] == review and any(r["id"] == key and r["restore"] == review for r in self.rows):
          def revert():
            self._perform(key, self.restores.get(key), restore=record)
          self._start("restoring", revert)
        else:
          self.error = "changed"
      elif action in ("install", "skip", "undoSkip", "later", "queue"):
        if key not in self.offers or self.offers[key][0] != review:
          self.error = "changed"
        else:
          self._start("installing" if action == "install" else "saving", lambda: self._review(key, action))
    return self._snapshot()
