"""Read upstream release records. All target and download choices stay in the backend."""
from __future__ import annotations

import hashlib
import json
import re
import urllib.request
from importlib import import_module

from .tls import get_backend_http_ssl_context

inv = import_module(".ac-emulator-inventory", __package__)
GITHUB = "https://api.github.com/repos/"
SHAD = "shadps4-emu/shadPS4"
RPC = "RPCS3/rpcs3-binaries-linux"
RPC_FEED = "https://update.rpcs3.net/?api=v3&c=" + "0" * 40 + "&os_type=linux&os_arch=x64&os_version=6.1.0"
MAX_PACKAGE = 256 * 1024 * 1024


class Unavailable(Exception):
  pass


def fetch(url, timeout=12):
  request = urllib.request.Request(url, headers={"User-Agent": "Achievement-Companion"})
  response = urllib.request.urlopen(request, timeout=timeout, context=get_backend_http_ssl_context())
  if not response.url.startswith("https://"):
    response.close()
    raise ValueError("redirect")
  return response


def read_json(url):
  with fetch(url) as response:
    raw = response.read(4_000_001)
  if len(raw) > 4_000_000:
    raise ValueError("response")
  return json.loads(raw)


def digest(file):
  result = hashlib.sha256()
  with file.open("rb") as stream:
    for block in iter(lambda: stream.read(1024 * 1024), b""):
      result.update(block)
  return result.hexdigest()


def package(repo, asset, version, notes, date):
  url = asset["browser_download_url"]
  checksum = str(asset.get("digest") or "").removeprefix("sha256:").lower()
  size = int(asset["size"])
  if (not inv.COMMIT.fullmatch(checksum) or not 0 < size <= MAX_PACKAGE or
      not re.fullmatch(r"https://github\.com/" + re.escape(repo) + r"/releases/download/[\w.-]+/[\w.-]+", url)):
    raise Unavailable("unverified")
  return dict(build=checksum, version=version, url=url, size=size, notes=str(notes or "")[:3200], date=date[:10])


def numbers(value):
  found = re.search(r"(?<!\d)(\d+\.\d+\.\d+(?:-\d+)?)", value)
  if not found:
    raise Unavailable("unverified")
  return tuple(int(part) for part in re.split("[.-]", found[1]))


def shad(item):
  nightly = item.channel == "nightly"
  releases = read_json(GITHUB + SHAD + "/releases?per_page=15")
  release = next((r for r in releases if not r["draft"] and r["prerelease"] is nightly and
                  (not nightly or r["tag_name"].startswith("Pre-release-shadPS4-"))), None)
  if not release:
    raise Unavailable("unverified")
  tag = release["tag_name"]
  if nightly:
    previous = item.version.lower()
    commit = tag.split("-")[-1].lower()
    if not re.fullmatch("[a-f0-9]{7,40}", previous) or not re.fullmatch("[a-f0-9]{40}", commit):
      raise Unavailable("unverified")
    if commit.startswith(previous):
      return None
    diff = read_json(GITHUB + SHAD + f"/compare/{previous}...{commit}?per_page=10")
    if diff.get("status") != "ahead":
      raise Unavailable("unverified")
    version = commit[:10]
    notes = "\n".join(c["commit"]["message"].splitlines()[0] for c in diff["commits"])
  else:
    if numbers(tag) <= numbers(item.version):
      return None
    version = ".".join(map(str, numbers(tag)))
    notes = release.get("body")
  assets = [a for a in release["assets"] if re.fullmatch(r"shadps4-linux-sdl-[\w.-]+\.zip", a["name"])]
  if len(assets) != 1:
    raise Unavailable("unverified")
  return package(SHAD, assets[0], version, notes, release["published_at"])


def rpc(item, home, previous):
  # A log only suggests a build. Match its official binary digest before offering replacement.
  latest = read_json(RPC_FEED)["latest_build"]
  binary = latest["linux"]
  asset = dict(browser_download_url=binary["download"], digest=binary["checksum"], size=binary["size"])
  candidate = package(RPC, asset, latest["version"], "RPCS3 • PR #" + str(int(latest["pr"])), latest["datetime"])
  current = digest(item.path)
  if current == candidate["build"]:
    item.version = latest["version"]
    return None
  if previous and previous.get("identity") == current:
    item.version = previous["version"]
  else:
    for log in (home / ".cache/rpcs3/RPCS3.log", home / ".config/rpcs3/RPCS3.log"):
      if not log.is_file() or log.is_symlink():
        continue
      with log.open("rb") as stream:
        match = re.search(rb"RPCS3 v?(\d+\.\d+\.\d+-\d+)-([a-f0-9]{7,40})", stream.read(8192), re.I)
      if not match:
        continue
      commit = read_json(GITHUB + "RPCS3/rpcs3/commits/" + match[2].decode())["sha"]
      if not re.fullmatch("[a-f0-9]{40}", commit):
        break
      record = read_json(GITHUB + RPC + "/releases/tags/build-" + commit)
      if any(a.get("digest") == "sha256:" + current for a in record["assets"]):
        item.version = match[1].decode()
        break
  if not item.version:
    raise Unavailable("unverified")
  if numbers(candidate["version"]) <= numbers(item.version):
    return None
  candidate["fromDigest"] = current
  return candidate


def appimage(item, previous):
  # Never infer the installed channel from an AppImage's filename or mtime.
  repo, pattern = inv.APPIMAGES[item.name]
  current = digest(item.path)
  latest = read_json(GITHUB + repo + "/releases/latest")
  assets = [a for a in latest["assets"] if re.fullmatch(pattern, a["name"])]
  if latest["draft"] or latest["prerelease"] or len(assets) != 1:
    raise Unavailable("unverified")
  version = latest["tag_name"] if latest["tag_name"] != "latest" else latest["published_at"][:10]
  offer = package(repo, assets[0], version, latest.get("body"), latest["published_at"])
  if current == offer["build"]:
    item.version = version
    item.channel = "stable"
    return None
  if previous and previous.get("identity") == current and previous.get("published", "") < latest["published_at"]:
    item.version = previous["version"]
  else:
    releases = read_json(GITHUB + repo + "/releases?per_page=12")
    if item.name == "PCSX2":
      # Its regular feed often consists entirely of nightly builds.
      major, minor, fix = numbers(version)
      for patch in range(fix - 1, max(-1, fix - 4), -1):
        releases.append(read_json(GITHUB + repo + f"/releases/tags/v{major}.{minor}.{patch}"))
    for r in releases:
      if r["draft"] or r["prerelease"] or r["published_at"] >= latest["published_at"]:
        continue
      if any(re.fullmatch(pattern, a["name"]) and a.get("digest") == "sha256:" + current for a in r["assets"]):
        item.version = r["tag_name"]
        break
  if not item.version:
    raise Unavailable("unverified")
  item.channel = "stable"
  offer.update(fromDigest=current, published=latest["published_at"])
  return offer


def flat_commit(item):
  commit = inv.flat("info", item.scope, "--show-commit", item.ref).strip()
  if not inv.COMMIT.fullmatch(commit):
    raise Unavailable("unverified")
  return commit


def flatpak(item, listing):
  if item.scope not in listing:
    listing[item.scope] = None
    listing[item.scope] = inv.flat("remote-ls", item.scope, "--updates", "--app",
                                  "--columns=application,arch,branch,version", "flathub", timeout=30)
  if listing[item.scope] is None:
    raise Unavailable("offline")
  target = next((line.split("\t") for line in listing[item.scope].splitlines()
                 if line.split("\t")[:3] == item.ref.split("/")[1:]), None)
  if not target:
    return None
  current = flat_commit(item)
  commit = inv.flat("remote-info", item.scope, "--show-commit", "flathub", item.ref).strip()
  if not inv.COMMIT.fullmatch(commit):
    raise Unavailable("unverified")
  if current == commit:
    return None
  info = inv.flat("remote-info", item.scope, "--commit=" + commit, "flathub", item.ref)
  subject = re.search(r"(?m)^\s*Subject:\s*(.+)", info)
  date = re.search(r"(?m)^\s*Date:\s*(\d{4}-\d\d-\d\d)", info)
  return dict(build=commit, old=current, version=(target[3] if len(target) > 3 else "") or commit[:10],
              notes=subject[1][:500] if subject else "", date=date[1] if date else "", size=0)


def check(item, home, previous, listing):
  if item.kind == "shad":
    return shad(item)
  if item.kind == "rpcs3":
    return rpc(item, home, previous)
  if item.kind == "appimage":
    return appimage(item, previous)
  if item.kind == "flatpak":
    return flatpak(item, listing)
  raise Unavailable("unsupported")
