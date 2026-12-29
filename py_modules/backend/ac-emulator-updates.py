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
    self.path = settings / "ac-emulator-updates.json"
    self.state = {"background": False, "nightly": False, "skip": {}, "later": {}, "backup": {}, "history": []}
    try:
      stored = json.loads(inv.small(self.path))
      if isinstance(stored, dict):
        for key, default in self.state.items():
          if type(stored.get(key)) is type(default):
            self.state[key] = stored[key]
    except (OSError, ValueError):
      pass
    self.rows = []
    self.offers = {}
    self.restores = {}
    self.busy = ""
    self.queued = None
    self.error = ""
    self.progress = 0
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
      await asyncio.sleep(5 if self.queued else 15)
      if self.busy or self.closed:
        continue
      if self.queued:
        self._start("waiting", self._resume)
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
      rows.append(dict(row, skipped=skipped, notify=bool(build and not muted)))
    return dict(rows=rows, background=self.state["background"], nightly=self.state["nightly"],
                history=self.state["history"], checked=self.checked, busy=self.busy,
                queued=queued[0] if queued else "", progress=self.progress, error=self.error)

  def _start(self, label, work):
    self.error = ""
    self.busy = label
    self.progress = 0
    self.job = asyncio.create_task(self._run(work))

  async def _run(self, work):
    try:
      await asyncio.to_thread(work)
    except feeds.Unavailable as exc:
      self.error = str(exc)
    except Exception:
      self.error = "failed"
    finally:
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
        offer = feeds.check(item, self.home, backup, listing)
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
    row = dict(id=key, name=item.name, path=str(item.path), kind=item.kind, channel=item.channel,
               version=item.version, games=len(item.games), cores=item.cores, status=status,
               restore=backup["build"] if can_restore else "", **details)
    return row, approval, revision

  def _check(self):
    self.checked = int(time.time())
    self.offers = {}
    self.restores = {}
    self.rows = []
    items = inv.discover(self.home)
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

  def _perform(self, key, revision, offer=None, restore=None):
    def validate():
      if self.closed:
        raise feeds.Unavailable("changed")
      current = inv.discover(self.home).get(key)
      if not current or current.blocked or current.revision != revision:
        raise feeds.Unavailable("changed")
      return current

    def guard():
      if installer.running(validate()):
        raise feeds.Unavailable("running")

    def progress(amount):
      self.progress = amount

    def remember(record):
      self.state["backup"][key] = record
      self._save()

    item = validate()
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
      if not restore:
        installer.retire_backup(item, old, self.state["backup"])
    except Exception:
      # Preserve the last working rollback if the attempted switch never became active.
      current = self.state["backup"].get(key)
      if current != old and current and not installer.active(inv.discover(self.home)[key], current):
        if old:
          self.state["backup"][key] = old
        else:
          self.state["backup"].pop(key, None)
        self._save()
      raise
    finally:
      if not self.closed:
        self.busy = "checking"
        self._check()

  def _resume(self):
    key, revision, offer = self.queued
    try:
      item = inv.discover(self.home).get(key)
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
      item = inv.discover(self.home).get(key)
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
    if action == "cancel" and self.queued and self.queued[0] == key:
      self.queued = None
    elif self.queued:
      return self._snapshot()
    elif action == "check":
      self._start("checking", self._check)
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
