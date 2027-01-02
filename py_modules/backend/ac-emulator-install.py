"""Install one reviewed build at a time. Never execute a downloaded binary."""
from __future__ import annotations

import hashlib
import json
import os
import platform
import re
import shutil
import uuid
import stat
import tempfile
import zipfile
from datetime import date
from importlib import import_module
from pathlib import Path

inv = import_module(".ac-emulator-inventory", __package__)
feeds = import_module(".ac-emulator-releases", __package__)
Unavailable = feeds.Unavailable


def atomic(path, data):
  mode = stat.S_IMODE(path.stat().st_mode) & 0o777 if path.is_file() else 0o600
  with tempfile.NamedTemporaryFile(dir=path.parent, prefix="ac-stage-", delete=False) as out:
    temp = Path(out.name)
    try:
      out.write(data)
      out.flush()
      os.fsync(out.fileno())
      out.close()
      temp.chmod(mode)
      os.replace(temp, path)
    finally:
      out.close()
      temp.unlink(missing_ok=True)


def running(item):
  if item.kind == "flatpak":
    app = item.ref.split("/")[1]
    return app in inv.flat("ps", "--columns=application").splitlines()
  if not Path("/proc/self").exists():
    raise Unavailable("unsupported")
  for proc in Path("/proc").iterdir():
    if not proc.name.isdecimal():
      continue
    try:
      if proc.stat().st_uid != os.getuid():
        continue
      with (proc / "cmdline").open("rb") as stream:
        args = stream.read(8192).lower()
      if item.name.lower().encode() in args or str(item.path).lower().encode() in args:
        return True
    except (FileNotFoundError, ProcessLookupError, PermissionError):
      continue
  return False


def writable_host():
  return (platform.system() == "Linux" and platform.machine() == "x86_64" and os.geteuid() != 0)


def download(offer, dest, progress):
  total = 0
  digest = hashlib.sha256()
  with feeds.fetch(offer["url"], timeout=25) as response, dest.open("xb") as out:
    for block in iter(lambda: response.read(256 * 1024), b""):
      total += len(block)
      if total > offer["size"]:
        raise Unavailable("unverified")
      out.write(block)
      digest.update(block)
      progress(total * 100 // offer["size"])
    out.flush()
    os.fsync(out.fileno())
  if total != offer["size"] or digest.hexdigest() != offer["build"]:
    raise Unavailable("unverified")


def unpack(archive, target):
  with zipfile.ZipFile(archive) as source:
    files = source.infolist()
    if (len(files) != 1 or files[0].filename != inv.SDL or files[0].file_size > feeds.MAX_PACKAGE
        or stat.S_ISLNK(files[0].external_attr >> 16)):
      raise Unavailable("unverified")
    with source.open(files[0]) as reader, target.open("xb") as writer:
      shutil.copyfileobj(reader, writer)
      writer.flush()
      os.fsync(writer.fileno())


def validate_appimage(path):
  with path.open("rb") as stream:
    header = stream.read(20)
  if header[:6] != b"\x7fELF\x02\x01" or header[8:11] != b"AI\x02" or header[18:20] != b"\x3e\x00":
    raise Unavailable("unverified")
  path.chmod(0o755)


def switch_default(profile, old, new):
  ini = profile / "qt_ui.ini"
  raw = inv.small(ini)
  match = inv.selected(raw)
  if match[1] != str(old) or any(c in str(new) for c in '\n\r;"') or (os.sep == "/" and "\\" in str(new)):
    raise Unavailable("changed")
  atomic(ini, (raw[:match.start(1)] + str(new) + raw[match.end(1):]).encode())


def change_flatpak(item, current, target, progress=None):
  if (not inv.COMMIT.fullmatch(target) or feeds.flat_commit(item) != current
      or inv.flat("info", item.scope, "--show-origin", item.ref).strip() != "flathub"):
    raise Unavailable("changed")
  if running(item):
    raise Unavailable("running")
  # A new app commit may require a different runtime branch. Let Flatpak
  # install dependencies and related extensions for this exact ref.
  inv.flat("update", item.scope, "--noninteractive", "--assumeyes",
           "--commit=" + target, item.ref, timeout=600)
  if progress:
    progress("verifying")
  if feeds.flat_commit(item) != target:
    raise Unavailable("failed")
  runtime = inv.flat("info", item.scope, "--show-runtime", item.ref).strip()
  if not re.fullmatch(r"[A-Za-z0-9_.-]+/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+", runtime):
    raise Unavailable("failed")
  # A user app can also use a system-wide runtime.
  scope = () if item.scope == "--user" else (item.scope,)
  deployed = inv.flat("info", *scope, "--show-commit", "runtime/" + runtime).strip()
  if not inv.COMMIT.fullmatch(deployed):
    raise Unavailable("failed")


def backup_path(item, record):
  digest = record["old"]
  if not inv.COMMIT.fullmatch(digest):
    raise Unavailable("unverified")
  # Older records used only the digest. Never auto-prune a legacy backup.
  nonce = record.get("nonce")
  if nonce is not None and (not isinstance(nonce, str) or len(nonce) != 32 or uuid.UUID(hex=nonce).hex != nonce):
    raise Unavailable("unverified")
  prefix = item.key + "-" + nonce + "-" if nonce else ""
  return item.path.parent / ("ac-previous-" + prefix + digest + ".bak")


def retire_backup(item, record, backups):
  if item.kind not in ("rpcs3", "appimage") or not record or not record.get("owned") or not record.get("nonce"):
    return
  try:
    path = backup_path(item, record)
    if any(other.get("owned") == record["owned"] for other in backups.values()):
      return
    if (not path.is_symlink() and path.is_file() and inv.stamp(path) == record["owned"]
        and feeds.digest(path) == record["old"]):
      path.unlink()
  except (OSError, KeyError, ValueError, Unavailable):
    # A missing or altered file must not turn a successful update into a failure.
    return


def install(item, offer, guard, progress, remember):
  if not writable_host() or item.blocked:
    raise Unavailable("unsupported")
  guard()
  record = dict(version=item.version, target=offer["version"], build=offer["build"])
  if item.kind == "flatpak":
    record["old"] = offer["old"]
    remember(record)
    progress("flatInstalling")
    change_flatpak(item, offer["old"], offer["build"], progress)
    return
  if item.kind not in ("shad", "rpcs3", "appimage") or not 0 < offer["size"] <= feeds.MAX_PACKAGE:
    raise Unavailable("unsupported")
  parent = item.profile if item.kind == "shad" else item.path.parent
  needed = offer["size"] + (feeds.MAX_PACKAGE if item.kind == "shad" else item.path.stat().st_size)
  if shutil.disk_usage(parent).free < needed + 64 * 1024**2:
    raise Unavailable("space")
  # A guard rescans this folder before replacing the target. An extensionless
  # staged AppImage must never appear as a second installed emulator.
  with tempfile.TemporaryDirectory(dir=parent, prefix=".ac-download-") as work:
    package = Path(work) / "ac-package"
    progress(0)
    download(offer, package, progress)
    progress("verifying")
    if item.kind in ("rpcs3", "appimage"):
      validate_appimage(package)
      if feeds.digest(item.path) != offer["fromDigest"]:
        raise Unavailable("changed")
      record.update(old=offer["fromDigest"], nonce=uuid.uuid4().hex)
      backup = backup_path(item, record)
      if backup.is_symlink() or backup.exists():
        raise Unavailable("changed")
      temp = Path(work) / "ac-previous"
      shutil.copy2(item.path, temp)
      if feeds.digest(temp) != offer["fromDigest"]:
        raise Unavailable("unverified")
      guard()
      record["identity"] = offer["build"]
      record["published"] = offer.get("published", "")
      if offer.get("channel") in ("stable", "nightly"):
        record["channel"] = offer["channel"]
      if offer.get("variant") in ("standard", "pgo"):
        record["variant"] = offer["variant"]
      record["version"] = offer["version"]
      record["previous"] = offer["installedVersion"]
      # Each installation owns a distinct rollback, even for identical builds.
      progress("installing")
      os.replace(temp, backup)
      record["owned"] = inv.stamp(backup)
      try:
        remember(record)
        guard()
        os.replace(package, item.path)
      except Exception:
        retire_backup(item, record, {})
        raise
      if feeds.digest(item.path) != offer["build"]:
        os.replace(backup, item.path)
        raise Unavailable("failed")
      return
    # Keep the original version in place. Only the launcher's default moves.
    temp = Path(work) / inv.SDL
    unpack(package, temp)
    validate_appimage(temp)
    label = "ac-" + offer["version"]
    target = parent / (label + "-" + offer["build"][:10]) / inv.SDL
    registry = parent / "versions.json"
    original = inv.small(registry)
    versions = json.loads(original)
    if any(v.get("name") == label and v.get("path") != str(target) for v in versions):
      raise Unavailable("changed")
    guard()
    progress("installing")
    if not target.parent.exists():
      target.parent.mkdir()
      os.replace(temp, target)
    elif (target.parent.is_symlink() or target.is_symlink() or not target.is_file()
          or feeds.digest(target) != feeds.digest(temp)):
      raise Unavailable("changed")
    if not os.access(target, os.X_OK):
      raise Unavailable("unsupported")
    if not any(v.get("path") == str(target) for v in versions):
      nightly = item.channel == "nightly"
      versions.append(dict(name=label, path=str(target), type=int(nightly),
                           date=date.today().isoformat(), codename=offer["version"] if nightly else ""))
    record.update(old=str(item.path), path=str(target), oldDigest=feeds.digest(item.path), newDigest=feeds.digest(target))
    guard()
    remember(record)
    atomic(registry, json.dumps(versions, ensure_ascii=False, indent=2).encode())
    try:
      switch_default(parent, item.path, target)
    except Exception:
      atomic(registry, original.encode())
      raise


def active(item, record):
  if not record:
    return False
  if item.kind == "flatpak":
    return feeds.flat_commit(item) == record["build"]
  if item.kind in ("rpcs3", "appimage"):
    return feeds.digest(item.path) == record["build"]
  return item.kind == "shad" and str(item.path) == record["path"] and feeds.digest(item.path) == record["newDigest"]


def restore(item, record, guard):
  if not writable_host() or not active(item, record) or item.blocked:
    raise Unavailable("changed")
  guard()
  if item.kind == "flatpak":
    change_flatpak(item, record["build"], record["old"])
  elif item.kind in ("rpcs3", "appimage"):
    backup = backup_path(item, record)
    if backup.is_symlink() or feeds.digest(backup) != record["old"]:
      raise Unavailable("unverified")
    guard()
    os.replace(backup, item.path)
  else:
    old = Path(record["old"])
    if old.is_symlink() or feeds.digest(old) != record["oldDigest"]:
      raise Unavailable("unverified")
    versions = json.loads(inv.small(item.profile / "versions.json"))
    if not any(v.get("path") == str(old) for v in versions):
      raise Unavailable("changed")
    guard()
    switch_default(item.profile, item.path, old)
