"""Read local emulator evidence. Never invoke a shortcut or its launcher."""
from __future__ import annotations

import hashlib
import json
import os
import re
import shlex
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

from .steam_shortcuts import iter_steam_account_shortcut_rows, iter_steam_shortcuts_files


# Display name, launcher basenames, known package IDs, native file basenames/prefixes.
CATALOG = (
  ("RetroArch", "retroarch", "org.libretro.RetroArch", "retroarch"),
  ("Dolphin", "dolphin-emu dolphin", "org.DolphinEmu.dolphin-emu", "dolphin"),
  ("PrimeHack", "primehack", "io.github.shiiion.primehack", "primehack"),
  ("PCSX2", "pcsx2-qt pcsx2", "net.pcsx2.PCSX2", "pcsx2"),
  ("RPCS3", "rpcs3", "net.rpcs3.RPCS3", "rpcs3"),
  ("shadPS4", "shadps4", "net.shadps4.shadPS4", "shadps4-qt"),
  ("Xenia", "xenia xenia-canary xenia_canary", "", "xenia"),
  ("Xemu", "xemu xemu-emu", "app.xemu.xemu", "xemu"),
  ("PPSSPP", "ppsspp", "org.ppsspp.PPSSPP", "ppsspp"),
  ("DuckStation", "duckstation", "org.duckstation.DuckStation", "duckstation"),
  ("Cemu", "cemu cemu-native cemu-proton", "info.cemu.Cemu", "cemu"),
  ("Azahar", "azahar", "org.azahar_emu.Azahar", "azahar"),
  ("Citra", "citra citra-qt", "org.citra_emu.citra", "citra"),
  ("melonDS", "melonds", "net.kuribo64.melonDS", "melonds"),
  ("mGBA", "mgba", "io.mgba.mGBA", "mgba"),
  ("ScummVM", "scummvm", "org.scummvm.ScummVM", "scummvm"),
  ("Vita3K", "vita3k", "org.vita3k.Vita3K", "vita3k"),
  ("MAME", "mame", "org.mamedev.MAME", "mame"),
  ("Ryujinx", "ryujinx", "org.ryujinx.Ryujinx", "ryujinx"),
  ("Yuzu", "yuzu", "org.yuzu_emu.yuzu", "yuzu"),
  ("BigPEmu", "bigpemu", "", "bigpemu"),
  ("Flycast", "flycast", "org.flycast.Flycast", "flycast"),
  ("RMG", "rmg mupen64plus", "com.github.Rosalie241.RMG", "rmg"),
  ("Model 2", "model2 model-2-emulator m2emulator", "", "emulator_multicpu emulator"),
  ("Supermodel", "supermodel", "", "supermodel"),
)
FLATPAK = Path("/usr/bin/flatpak")
SDL = "Shadps4-sdl.AppImage"
APPIMAGES = {
  "PCSX2": ("PCSX2/pcsx2", r"pcsx2-v[\d.]+-linux-appimage-x64-Qt\.AppImage"),
  "DuckStation": ("stenzek/duckstation", r"DuckStation-x64\.AppImage"),
  "Azahar": ("azahar-emu/azahar", r"azahar\.AppImage"),
  "Cemu": ("cemu-project/Cemu", r"Cemu-[\d.]+-x86_64\.AppImage"),
}
COMMIT = re.compile(r"[a-f0-9]{64}")


def token(*parts):
  return hashlib.sha256(json.dumps(parts, sort_keys=True, default=str).encode()).hexdigest()[:32]


def small(path, limit=1024 * 1024):
  if not path.is_file() or path.is_symlink() or path.stat().st_size > limit:
    raise ValueError("metadata")
  with path.open("rb") as stream:
    data = stream.read(limit + 1)
  if len(data) > limit:
    raise ValueError("metadata")
  return data.decode("utf-8")


def stamp(path):
  info = path.stat()
  return token(path, info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns, info.st_ctime_ns)


def flat(*args, timeout=12):
  # Only fixed subcommands and validated package identifiers reach the package manager.
  return subprocess.run([str(FLATPAK), *args], check=True, timeout=timeout, stdin=subprocess.DEVNULL,
                        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, encoding="utf-8", errors="replace",
                        env={**os.environ, "LC_ALL": "C"}).stdout.strip("\n")


@dataclass
class Install:
  name: str
  path: Path
  kind: str = "local"
  version: str = ""
  channel: str = ""
  identity: str = ""
  games: set = field(default_factory=set)
  blocked: str = ""
  profile: Path | None = None
  scope: str = ""
  ref: str = ""
  cores: int = 0

  @property
  def key(self):
    return token(self.name, self.profile or self.path, self.scope, self.ref, self.kind)

  @property
  def revision(self):
    return token(self.key, self.identity, self.version, self.channel, self.blocked, sorted(self.games))


def shortcuts(home):
  rows = []
  accounts = {int(p.parents[1].name) for p in iter_steam_shortcuts_files(home=home)
              if re.fullmatch(r"[0-9]{1,10}", p.parents[1].name)}
  for account in accounts:
    for index, row in enumerate(iter_steam_account_shortcut_rows(home, account)):
      values = {k.lower(): str(v) for k, v in row.items()}
      try:
        args = shlex.split(values.get("exe", "")) + shlex.split(values.get("launchoptions", ""))
      except ValueError:
        continue
      if args and args[0] in ("/bin/bash", "/usr/bin/bash", "/bin/sh"):
        args = args[1:]
      if args:
        rows.append((token(account, values.get("appid", index)), args, Path(values.get("startdir", "").strip('"'))))
  return rows


def shad_profile(home):
  base = Path(os.environ.get("XDG_DATA_HOME") or home / ".local/share")
  return base / "shadPS4QtLauncher"


def selected(ini):
  # Replace only a single unambiguous default. Preserve all unrelated Qt formatting.
  section = re.findall(r"(?ms)^\[version_manager\]\r?\n(.*?)(?=^\[|\Z)", ini)
  matches = list(re.finditer(r"(?m)^versionSelected=([^\r\n]+)", ini))
  if len(section) != 1 or len(matches) != 1 or matches[0].group() not in section[0]:
    raise ValueError("selection")
  return matches[0]


def shad(home, launcher, links):
  root = shad_profile(home)
  ini = small(root / "qt_ui.ini")
  versions = small(root / "versions.json")
  entries = json.loads(versions)
  if not isinstance(entries, list) or not all(isinstance(e, dict) for e in entries):
    raise ValueError("versions")
  current = selected(ini).group(1)
  by_path = {}
  for e in entries:
    path = e.get("path")
    if not isinstance(path, str) or not Path(path).is_absolute():
      continue
    if path in by_path:
      raise ValueError("ambiguous")
    by_path[path] = e
  entry = by_path.get(current, {})
  path = Path(current)
  if not path.is_absolute() or not path.is_file():
    raise ValueError("target")
  channel = {0: "stable", 1: "nightly"}.get(entry.get("type"), "custom")
  version = str(entry.get("codename" if channel == "nightly" else "name", ""))[:100]
  item = Install("shadPS4", path, "shad", version, channel,
                 token(stamp(path), stamp(launcher), versions, current), profile=root)
  if (channel == "custom" or path.name != SDL or path.is_symlink() or not root.resolve().is_relative_to(home)
      or not path.resolve().is_relative_to(home) or (path.parent / "user").exists()):
    item.blocked = "custom"
  result = {current: item}
  for game, args, cwd in links:
    if cwd.is_absolute() and (cwd / "launcher").is_dir():
      item.blocked = "ambiguous"
      continue
    expanded = []
    for arg in args:
      if arg.startswith(("--emulator=", "-e=")):
        expanded.extend(arg.split("=", 1))
      elif arg.startswith("-e") and not arg.startswith("--") and len(arg) > 2:
        expanded.extend(["-e", arg[2:]])
      else:
        expanded.append(arg)
    args = expanded
    flags = [i for i, a in enumerate(args) if a in ("-e", "--emulator")]
    if not flags:
      item.games.add(game)
      continue
    if len(flags) != 1 or flags[0] + 1 == len(args):
      item.blocked = "ambiguous"
      continue
    target = args[flags[0] + 1]
    if target == "default":
      item.games.add(game)
      continue
    if not target:
      item.blocked = "ambiguous"
      continue
    named = [p for p, e in by_path.items() if e.get("name") == target]
    candidate = cwd / target
    chosen = str(candidate) if candidate.is_absolute() and candidate.is_file() else named[0] if len(named) == 1 else ""
    if not chosen or not Path(chosen).is_file():
      item.blocked = "ambiguous"
      continue
    if Path(chosen).samefile(path):
      item.blocked = "pinned"
      item.games.add(game)
    else:
      other = result.setdefault(chosen, Install("shadPS4", Path(chosen), version=target[:100], blocked="pinned"))
      other.games.add(game)
  return list(result.values())


def package_list():
  if not FLATPAK.is_file():
    return []
  packages = []
  for scope in ("--user", "--system"):
    try:
      lines = flat("list", scope, "--app", "--columns=application,arch,branch,version,origin").splitlines()
    except (OSError, subprocess.SubprocessError):
      continue
    for line in lines:
      parts = line.split("\t")
      if len(parts) != 5:
        continue
      app, arch, branch, version, origin = parts
      if not any(app in ids.split() for _, _, ids, _ in CATALOG):
        continue
      if not re.fullmatch(r"[\w.-]+", arch) or not re.fullmatch(r"[\w.-]+", branch):
        continue
      packages.append((scope, app, f"app/{app}/{arch}/{branch}", version, origin))
  return packages


# Multi-step launchers select a binary dynamically. Only recognize reviewed
# variants, then verify the local search root and require exactly one result.
# A modified launcher still needs explicit review. Never source shell files.
_DYNAMIC_LAUNCHERS = {
  "PCSX2": ("pcsx2-qt", "ca09ead912f230b57e6ea7dfd61f5efcb797df1854a36086e271daf26cdb1d4f"),
  "DuckStation": ("duckstation", "30418ee109920f719fb0c17d3e4dfae6b7ba213f14f97a5aea7f72ceb7356954"),
  "Azahar": ("azahar", "951d6c1b03e33e10524715a99c4d8fec78cb25acaf6e4eba6fbb7970babb00d0"),
  "Cemu": ("cemu", "2edbf69ee8c2c8fe9cc8a5c0e4ccc6bbcdf9b9e17b8a174b57359fd4d2c011b3"),
  "shadPS4": ("shadps4-qt", "8990aadb9ba76f1904fcc236a50ab652659a344ce0456fc62660c6153d00f3fd"),
  "RPCS3": ("rpcs3", "b00589ad6f0a4adc97240c8204a9c281295e6d6be577daf28b4a804b24c534e2"),
}


def _application_index(root):
  # Match the launcher's recursive search without following links. Bound
  # work and fail closed on unreadable directories and oversized trees.
  result = []
  pending = [root]
  budget = 12000
  while pending:
    with os.scandir(pending.pop()) as directory:
      for entry in directory:
        budget -= 1
        if budget < 0:
          raise ValueError("application directory too large")
        if entry.is_dir(follow_symlinks=False):
          pending.append(entry.path)
        if entry.name.lower().endswith(".appimage"):
          result.append(Path(entry.path))
  return result


def _dynamic_match(text, home, item, launcher, indexes):
  spec = _DYNAMIC_LAUNCHERS.get(item.name)
  if not spec or hashlib.sha256(text.encode()).hexdigest() != spec[1]:
    return False
  root = home / "Applications"
  if root.is_symlink() or launcher.parent != root or launcher.is_symlink():
    return False
  backend = home / ".config/EmuDeck/backend"
  variables = small(backend / "vars.sh")
  if re.findall(r"(?m)^(?:appFolder|emusFolder)=.*$", variables) != [
      'appFolder="$HOME/Applications"', 'emusFolder="$appFolder"']:
    return False
  if item.name == "shadPS4":
    config = small(backend / "functions/EmuScripts/emuDeckShadPS4.sh")
    if re.findall(r"(?m)^ShadPS4_emu(?:FileName|Path)=.*$", config) != [
        'ShadPS4_emuFileName="Shadps4-qt"', 'ShadPS4_emuPath="$emusFolder"']:
      return False
  if root not in indexes:
    indexes[root] = _application_index(root)
  return [p for p in indexes[root] if p.name.lower().startswith(spec[0])] == [launcher]


def _flatpak_wrapper(lines, item):
  if len(lines) not in (3, 4, 5) or lines[0] != '. "$HOME/.config/EmuDeck/backend/functions/all.sh"':
    return False
  if not re.fullmatch(r'emulatorInit "[a-zA-Z0-9_-]+"', lines[1]):
    return False
  if lines[3:] not in ([], ["cloud_sync_uploadForced"],
                       ["cloud_sync_uploadForced", 'rm -rf "$savesPath/.gaming";']):
    return False
  app = item.ref.split("/")[1]
  command = "/usr/bin/flatpak run " + app
  return lines[2] == command + ' "${@}"' or (
    app == "org.libretro.RetroArch" and lines[2] == command + ' $netplayCMD "${@}"')


def launcher_matches(text, home, item, launcher, indexes=None):
  """Recognize a single literal launch command without evaluating shell code."""
  lines = [line.strip() for line in text.splitlines() if line.strip() and not line.lstrip().startswith("#")]
  if item.kind == "flatpak" and _flatpak_wrapper(lines, item):
    return True
  if item.kind in ("appimage", "shad", "rpcs3") and _dynamic_match(
      text, home, item, launcher, {} if indexes is None else indexes):
    return True
  variables = {"HOME": str(home)}
  for line in lines[:-1]:
    assignment = re.fullmatch(r'([A-Za-z_]\w*)=(.*)', line)
    if not assignment or assignment[1] in variables:
      return False
    value = shlex.split(assignment[2])
    if len(value) != 1 or any(c in assignment[2] for c in ("'", "\\", chr(96), "$(")):
      return False
    variables[assignment[1]] = value[0]
  if not lines or any(c in lines[-1] for c in (";", "|", "&", "<", ">", chr(96), "'", "\\", "$(")):
    return False
  args = shlex.split(lines[-1])
  if args[:1] == ["exec"]:
    args = args[1:]
  if not args:
    return False
  exe = args.pop(0)
  for key, value in reversed(list(variables.items())):
    for prefix in ("$" + key, "$" + "{" + key + "}"):
      if exe == prefix or exe.startswith(prefix + "/"):
        exe = value + exe[len(prefix):]
        break
  if item.kind == "flatpak":
    return (exe in ("flatpak", "/usr/bin/flatpak") and args[:1] == ["run"] and
            args[1:] in ([item.ref.split("/")[1]], [item.ref.split("/")[1], "$@"]))
  if not Path(exe).is_absolute() or Path(exe) != launcher or Path(exe).is_symlink():
    return False
  return args in ([], ["$@"])


def discover(home):
  roots = [home / "Emulation", *Path("/run/media").glob("*/*/Emulation"), *Path("/run/media").glob("*/Emulation")]
  rows = shortcuts(home)
  for _, args, _ in rows:
    exe = Path(args[0])
    if exe.is_absolute() and exe.parent.parts[-2:] == ("tools", "launchers"):
      roots.append(exe.parents[2])
  folders = {r.resolve() / "tools/launchers" for r in roots if (r / "tools/launchers").is_dir()}
  apps = home / "Applications"
  files = [p for p in apps.iterdir() if p.is_file()] if apps.is_dir() else []
  for sub in ("xenia", "Xenia", "Vita3K", "Ryujinx", "publish", "cemu", "model2", "supermodel", "BigPEmu"):
    if (apps / sub).is_dir():
      files.extend(p for p in (apps / sub).iterdir() if p.is_file())
  packages = package_list() if folders else []
  result = {}
  indexes = {}
  for name, aliases, ids, prefixes in CATALOG:
    wrappers = {f / (alias + ".sh") for f in folders for alias in aliases.split() if (f / (alias + ".sh")).is_file()}
    if not wrappers:
      continue
    links = [(g, a, d) for g, a, d in rows if Path(a[0]) in wrappers]
    if name == "Cemu":
      links = [(g, a, d) for g, a, d in links if a[1:2] != ["-w"]]
    if name == "RPCS3":
      links = [(g, a, d) for g, a, d in links if not any(arg.endswith(".desktop") for arg in a)]
    entries = []
    launchers = {}
    for scope, app, ref, version, origin in packages:
      if app not in ids.split():
        continue
      base = home / ".local/share/flatpak" if scope == "--user" else Path("/var/lib/flatpak")
      entry = Install(name, base / ref, "flatpak", version, branch_name(ref), scope=scope, ref=ref)
      if origin != "flathub" or entry.channel != "stable":
        entry.blocked = "custom"
      entries.append(entry)
    for file in files:
      if not any(re.fullmatch(re.escape(prefix) + r"(?:[-_.].*)?\.(?:appimage|exe)|" + re.escape(prefix),
                              file.name, re.I) for prefix in prefixes.split()):
        continue
      if name == "shadPS4":
        try:
          targets = shad(home, file, links + [(g, a, d) for g, a, d in rows if a[0] == str(file)])
          launchers[targets[0].key] = file
          entries.extend(targets)
          continue
        except (ValueError, OSError, TypeError):
          pass
      entry = Install(name, file, identity=stamp(file), blocked="unsupported")
      if not file.is_symlink() and file.parent.resolve() == home / "Applications":
        if name == "RPCS3" and file.name.lower() == "rpcs3.appimage":
          entry.kind, entry.blocked = "rpcs3", ""
        if name in APPIMAGES and file.suffix.lower() == ".appimage":
          entry.kind, entry.blocked = "appimage", ""
        if entry.kind in ("rpcs3", "appimage") and any(Path(a[0]) == file for _, a, _ in rows):
          entry.blocked = "pinned"
      entries.append(entry)
    if not entries:
      entries.append(Install(name, min(wrappers), blocked="missing"))
    primary = [e for e in entries if e.blocked != "pinned" or e.kind != "local"]
    for entry in entries:
      if len(primary) > 1 and entry in primary:
        entry.blocked = "ambiguous"
      elif entry.kind != "shad" and entry in primary:
        entry.games.update(g for g, _, _ in links)
      if entry.kind == "shad" and any(Path(a[0]) == entry.path for _, a, _ in rows):
        entry.blocked = "pinned"
      entry.games.update(g for g, a, _ in rows if Path(a[0]) == entry.path)
      if entry in primary and entry.kind != "local":
        try:
          launcher = launchers.get(entry.key, entry.path)
          evidence = []
          for wrapper in sorted(wrappers):
            resolved = wrapper.resolve(strict=True)
            text = small(resolved)
            if not launcher_matches(text, home, entry, launcher, indexes):
              raise ValueError("unresolved launcher")
            evidence.append((str(wrapper), stamp(resolved), resolved, text))
          entry.identity = token(entry.identity, evidence, sorted(links))
        except (ValueError, OSError, RuntimeError):
          entry.blocked = entry.blocked or "ambiguous"
          entry.games.clear()
        if entry.blocked == "ambiguous":
          entry.games.clear()
      if name == "RetroArch":
        entry.cores = len(list((home / ".var/app/org.libretro.RetroArch/config/retroarch/cores").glob("*_libretro.so")))
      result[entry.key] = entry
  return result


def branch_name(ref):
  return ref.rsplit("/", 1)[-1]
