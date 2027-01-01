"""Read upstream release records. All target and download choices stay in the backend."""
from __future__ import annotations

import hashlib
from pathlib import Path
import json
import re
import urllib.request
from importlib import import_module
from urllib.error import HTTPError

from .tls import get_backend_http_ssl_context

inv = import_module(".ac-emulator-inventory", __package__)
GITHUB = "https://api.github.com/repos/"
SHAD = "shadps4-emu/shadPS4"
RPC = "RPCS3/rpcs3-binaries-linux"
RPC_FEED = "https://update.rpcs3.net/?api=v3&c=" + "0" * 40 + "&os_type=linux&os_arch=x64&os_version=6.1.0"
RPC_APPIMAGE = re.compile(r"rpcs3-v(\d+\.\d+\.\d+-\d+)-([a-f0-9]{7,40})_linux64\.AppImage", re.I)
MAX_PACKAGE = 256 * 1024 * 1024
PCSX2_TAG = r"v(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})\.(?:0|[1-9][0-9]{0,3})"
PCSX2_APPIMAGE = "pcsx2-{tag}-linux-appimage-x64-Qt.AppImage"
GITHUB_TIMESTAMP = r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z"
PCSX2_RELEASE_LIMIT = 24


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
  return dict(build=checksum, version=version, url=url, size=size, notes=readable_notes(notes), date=date[:10])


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
  candidate = package(RPC, asset, latest["version"], "", latest["datetime"])
  current = digest(item.path)
  if current == candidate["build"]:
    item.version = latest["version"]
    return None
  if previous and previous.get("identity") == current:
    item.version = previous["version"]
  else:
    tags = []
    filename = RPC_APPIMAGE.fullmatch(item.path.name)
    if filename:
      tags.append((filename[2].lower(), item.path.name))
    for log in dict.fromkeys((item.path.parent / "RPCS3.log",
                              home / ".cache/rpcs3/RPCS3.log", home / ".config/rpcs3/RPCS3.log")):
      if not log.is_file() or log.is_symlink():
        continue
      with log.open("rb") as stream:
        match = re.search(rb"RPCS3 v?(\d+\.\d+\.\d+-\d+)-([a-f0-9]{7,40})", stream.read(8192), re.I)
      if match:
        tags.append((match[2].decode().lower(), None))
    for hint, official_name in dict.fromkeys(tags):
      try:
        commit = read_json(GITHUB + "RPCS3/rpcs3/commits/" + hint)["sha"]
        if not re.fullmatch("[a-f0-9]{40}", commit) or not commit.startswith(hint):
          continue
        record = read_json(GITHUB + RPC + "/releases/tags/build-" + commit)
      except HTTPError as exc:
        if exc.code != 404:
          raise
        exc.close()
        continue
      for asset in record["assets"]:
        name = asset.get("name", "")
        build = RPC_APPIMAGE.fullmatch(name)
        if (build and commit.startswith(build[2].lower()) and asset.get("digest") == "sha256:" + current
            and (official_name is None or name == official_name)):
          item.version = build[1]
          break
      if item.version:
        break
  if not item.version:
    raise Unavailable("unverified")
  if numbers(candidate["version"]) <= numbers(item.version):
    return None
  candidate["fromDigest"] = current
  return candidate


def pcsx2_release(repo, release):
  if not isinstance(release, dict):
    return None
  tag, published = release.get("tag_name"), release.get("published_at")
  prerelease = release.get("prerelease")
  if (release.get("draft") is not False or type(prerelease) is not bool
      or not isinstance(tag, str) or not re.fullmatch(PCSX2_TAG, tag)
      or not isinstance(published, str) or not re.fullmatch(GITHUB_TIMESTAMP, published)):
    return None
  name = PCSX2_APPIMAGE.format(tag=tag)
  assets = release.get("assets")
  if not isinstance(assets, list):
    return None
  matching = [asset for asset in assets if isinstance(asset, dict) and asset.get("name") == name]
  if (len(matching) != 1
      or matching[0].get("browser_download_url") != f"https://github.com/{repo}/releases/download/{tag}/{name}"):
    return None
  notes = release.get("body")
  try:
    offer = package(repo, matching[0], tag, notes if isinstance(notes, str) else "", published)
  except (Unavailable, KeyError, TypeError, ValueError):
    return None
  return dict(offer, published=published, channel="nightly" if prerelease else "stable")


def pcsx2_tag_release(repo, url, tag):
  try:
    offer = pcsx2_release(repo, read_json(url + "/tags/" + tag))
  except HTTPError as exc:
    if exc.code != 404:
      raise
    exc.close()
    return None
  return offer if offer and offer["version"] == tag else None


def pcsx2(item, previous, nightly):
  repo, _ = inv.APPIMAGES["PCSX2"]
  url = GITHUB + repo + "/releases"
  current = digest(item.path)
  stable = pcsx2_release(repo, read_json(url + "/latest"))
  if stable and stable["channel"] != "stable":
    stable = None
  installed = stable if stable and stable["build"] == current else None
  hints = []
  if previous and previous.get("identity") == current:
    tag = previous.get("version")
    channel, published = previous.get("channel"), previous.get("published")
    if isinstance(tag, str) and re.fullmatch(PCSX2_TAG, tag):
      if not installed and channel in ("stable", "nightly") and isinstance(published, str) and re.fullmatch(GITHUB_TIMESTAMP, published):
        installed = previous
      hints.append(tag)
  basename = re.fullmatch(r"pcsx2-(" + PCSX2_TAG + r")-linux-appimage-x64-Qt\.AppImage", item.path.name, re.I)
  if basename:
    hints.append(basename[1].lower())
  for tag in dict.fromkeys(hints):
    if installed:
      break
    offer = pcsx2_tag_release(repo, url, tag)
    if offer and offer["build"] == current:
      installed = offer

  recent = []
  if not installed or (installed["channel"] == "nightly" and nightly):
    releases = read_json(url + f"?per_page={PCSX2_RELEASE_LIMIT}")
    if not isinstance(releases, list):
      raise Unavailable("unverified")
    recent = [offer for release in releases[:PCSX2_RELEASE_LIMIT] if (offer := pcsx2_release(repo, release))]
    if not installed:
      matches = [offer for offer in recent if offer["build"] == current]
      if len({offer["channel"] for offer in matches}) > 1:
        raise Unavailable("unverified")
      installed = matches[0] if matches else None

  if not installed and stable:
    # Recent releases often contain only nightlies. Check the preceding stable patch tags
    # for renamed AppImages, and reuse any exact-tag lookups already attempted.
    major, minor, fix = numbers(stable["version"])
    for patch in range(fix - 1, max(-1, fix - 4), -1):
      tag = f"v{major}.{minor}.{patch}"
      if tag in hints:
        continue
      offer = pcsx2_tag_release(repo, url, tag)
      if offer and offer["channel"] == "stable" and offer["build"] == current:
        installed = offer
        break
  if not installed:
    raise Unavailable("unverified")
  item.version, item.channel = installed["version"], installed["channel"]
  if item.channel == "nightly" and not nightly:
    raise Unavailable("disabled")
  if item.channel == "stable":
    offer = stable
  else:
    offer = max((candidate for candidate in recent if candidate["channel"] == "nightly"),
                key=lambda candidate: numbers(candidate["version"]), default=None)
  if not offer:
    raise Unavailable("unverified")
  if (offer["build"] == current or offer["published"] <= installed["published"]
      or numbers(offer["version"]) <= numbers(item.version)):
    return None
  return dict(offer, fromDigest=current)


LICHII_TAG = r"(?:build-\d+|nightly(?:-\d{4}-\d{2}-\d{2})?)"


def lichii_releases(repo, pattern, release):
  if not isinstance(release, dict):
    return []
  tag, published = release.get("tag_name"), release.get("published_at")
  if (release.get("draft") is not False or not isinstance(tag, str) or not re.fullmatch(LICHII_TAG, tag)
      or not isinstance(published, str) or not re.fullmatch(GITHUB_TIMESTAMP, published)):
    return []
  nightly = tag.startswith("nightly")
  assets = release.get("assets")
  if release.get("prerelease") is not nightly or not isinstance(assets, list):
    return []
  offers = []
  for asset in assets:
    name = asset.get("name") if isinstance(asset, dict) else None
    if not isinstance(name, str) or not re.fullmatch(pattern, name):
      continue
    if asset.get("browser_download_url") != f"https://github.com/{repo}/releases/download/{tag}/{name}":
      continue
    if sum(isinstance(other, dict) and other.get("name") == name for other in assets) != 1:
      continue
    try:
      notes = release.get("body")
      offer = package(repo, asset, tag, notes if isinstance(notes, str) else "", published)
    except (Unavailable, KeyError, TypeError, ValueError):
      continue
    offers.append(dict(offer, published=published, channel="nightly" if nightly else "stable",
                       variant="pgo" if name.endswith("-pgo.AppImage") else "standard"))
  return offers


def lichii(item, previous, nightly):
  repo, pattern = inv.APPIMAGES[item.name]
  url = GITHUB + repo + "/releases"
  current = digest(item.path)
  recent = read_json(url + "?per_page=24")
  if not isinstance(recent, list):
    raise Unavailable("unverified")
  releases = [read_json(url + "/latest"), *recent[:24]]
  offers = [offer for release in releases for offer in lichii_releases(repo, pattern, release)]
  matches = [offer for offer in offers if offer["build"] == current]
  if len({(offer["channel"], offer["variant"]) for offer in matches}) > 1:
    raise Unavailable("unverified")
  installed = max(matches, key=lambda offer: offer["published"], default=None)
  if (installed is None and previous and previous.get("identity") == current
      and previous.get("channel") in ("stable", "nightly")
      and previous.get("variant") in ("standard", "pgo")
      and re.fullmatch(LICHII_TAG, previous.get("version") or "")
      and re.fullmatch(GITHUB_TIMESTAMP, previous.get("published") or "")):
    installed = previous
  if installed is None:
    raise Unavailable("unverified")
  item.version, item.channel = installed["version"], installed["channel"]
  if item.channel == "nightly" and not nightly:
    raise Unavailable("disabled")
  offer = max((candidate for candidate in offers if candidate["channel"] == item.channel
               and candidate["variant"] == installed["variant"]),
              key=lambda candidate: candidate["published"], default=None)
  if not offer:
    raise Unavailable("unverified")
  if offer["build"] == current or offer["published"] <= installed["published"]:
    return None
  return dict(offer, fromDigest=current)


def appimage(item, previous, *, nightly=False):
  if item.name == "Lichii":
    return lichii(item, previous, nightly)
  if item.name == "PCSX2":
    return pcsx2(item, previous, nightly)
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


def readable_notes(text):
  lines = []
  for line in (text or "").splitlines():
    line = line.strip()
    if re.match(r"(?:Merge (?:pull request|branch|remote-tracking branch)|https?://|Full Changelog:)", line, re.I):
      continue
    line = re.sub(r"^#{1,6}\s+", "", line).replace("**", "")
    line = re.sub(r"\[([^\]]+)\]\(https?://[^)]+\)", r"\1", line)
    lines.append(re.sub(r"^[-*]\s+", "• ", line))
  return "\n".join(lines).strip()[:12000]


def flat_notes(item, version, home):
  # A new Flathub commit can be packaging-only. Do not replay old release notes.
  if not version or version == item.version:
    return ""
  _, app, arch, _ = item.ref.split("/")
  if app == "org.ppsspp.PPSSPP" and re.fullmatch(r"\d+(?:\.\d+){1,3}", version):
    try:
      url = f"https://raw.githubusercontent.com/hrydgard/ppsspp/v{version}/README.md"
      with fetch(url, timeout=4) as response:
        body = response.read(256 * 1024).decode("utf-8").replace("\r", "")
      found = re.search(r"(?im)^what's new in " + re.escape(version) + r"\s*\n-+\n", body)
      if found:
        text = re.split(r"(?m)^[^\n]+\n[=-]{3,}\s*$|^#{1,3} ", body[found.end():], maxsplit=1)[0]
        if notes := readable_notes(text):
          return notes
    except Exception:
      pass
  # Read only the matching component of the local Flatpak catalogue.
  root = home / ".local/share/flatpak" if item.scope == "--user" else Path("/var/lib/flatpak")
  if arch not in ("x86_64", "aarch64"):
    return ""
  try:
    with (root / "appstream/flathub" / arch / "active/appstream.xml").open("rb") as stream:
      marker = f"<id>{app}</id>".encode()
      tail = b""
      for _ in range(512):
        block = stream.read(256 * 1024)
        if not block:
          break
        chunk = tail + block
        if marker in chunk:
          component = (chunk.split(marker, 1)[1] + stream.read(512 * 1024)).split(b"</component>", 1)[0]
          releases = re.search(rb"<releases>.*?</releases>", component, re.S)
          if releases:
            # Decky's Python does not ship ElementTree. Extract plain text from
            # this bounded AppStream fragment without evaluating XML entities.
            for entry in releases[0].split(b"<release ")[1:]:
              attrs, _, body = entry.partition(b">")
              if attrs.endswith(b"/") or b'version="' + version.encode() + b'"' not in attrs.split():
                continue
              desc = body.partition(b"<description>")[2].partition(b"</description>")[0]
              parts = re.findall(r"<(?:p|li)>(.*?)</(?:p|li)>", desc.decode("utf-8", "replace"), re.S)
              text = "\n".join(" ".join(re.sub(r"<[^>]{1,256}>", "", s).split()) for s in parts)
              for entity, char in (("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&apos;", "'"), ("&amp;", "&")):
                text = text.replace(entity, char)
              return readable_notes(text)
          break
        tail = chunk[-len(marker):]
  except OSError:
    pass
  return ""


def flatpak(item, listing, home):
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
  reported = re.search(r"(?m)^[ \t]*Version:[ \t]*(\S+)", info)
  version = reported[1] if reported else (target[3] if len(target) > 3 else "")
  date = re.search(r"(?m)^\s*Date:\s*(\d{4}-\d\d-\d\d)", info)
  return dict(build=commit, old=current, version=version or commit[:10],
              notes=flat_notes(item, version, home), date=date[1] if date else "", size=0)


def check(item, home, previous, listing, *, nightly=False):
  if item.kind == "shad":
    return shad(item)
  if item.kind == "rpcs3":
    return rpc(item, home, previous)
  if item.kind == "appimage":
    return appimage(item, previous, nightly=nightly)
  if item.kind == "flatpak":
    return flatpak(item, listing, home)
  raise Unavailable("unsupported")
