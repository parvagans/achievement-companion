from __future__ import annotations

import hashlib
import io
import json
import os
import struct
import tempfile
import unittest
import zipfile
from importlib import import_module
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import _test_support  # noqa: F401

service = import_module("backend.ac-emulator-updates")
inv = service.inv
feeds = service.feeds
installer = service.installer
IMAGE = b"\x7fELF\x02\x01\0\0AI\x02" + bytes(7) + b"\x3e\0new"
OLD = IMAGE + b"old"
REF = "app/org.DolphinEmu.dolphin-emu/x86_64/stable"


def image_with_metadata(desktops=(), update="", *, compressed=True):
  """Small ELF64 runtime with a SquashFS root listing, no executable code."""
  import zlib

  def block(data):
    payload = zlib.compress(data) if compressed else data
    return struct.pack("<H", len(payload) | (0 if compressed else 0x8000)) + payload

  runtime = bytearray(512)
  runtime[:20] = IMAGE[:20]
  struct.pack_into("<Q10xHHH", runtime, 40, 320, 64, 3, 1)
  names = b"\0.shstrtab\0.upd_info\0"
  runtime[64:64 + len(names)] = names
  raw = update.encode("ascii") + b"\0"
  runtime[96:96 + len(raw)] = raw
  struct.pack_into("<I20xQQ", runtime, 384, 1, 64, len(names))
  struct.pack_into("<I20xQQ", runtime, 448, names.index(b".upd_info"), 96, len(raw))
  filesystem = bytearray(96)
  filesystem[:4] = b"hsqs"
  struct.pack_into("<H", filesystem, 20, 1)
  struct.pack_into("<HH", filesystem, 28, 4, 0)
  listing = bytearray()
  for index, name in enumerate(["AppRun", *[n + ".desktop" for n in desktops]]):
    entry = name.encode("utf-8")
    listing.extend(struct.pack("<I8x6xH", 0, len(entry) - 1) + entry)
  directory = block(listing)
  inode = block(struct.pack("<H14xI4xHH4x", 1, 0, len(listing) + 3, 0))
  struct.pack_into("<QQ", filesystem, 64, 96, 96 + len(inode))
  return bytes(runtime + filesystem + inode + directory)


def sha(data):
  return hashlib.sha256(data).hexdigest()


def archive(payload=IMAGE, filename=inv.SDL):
  buffer = io.BytesIO()
  with zipfile.ZipFile(buffer, "w") as out:
    out.writestr(filename, payload)
  return buffer.getvalue()


def release(nightly=False):
  filename = "shadps4-linux-sdl-0.22.0.zip"
  return {"prerelease": nightly, "draft": False, "name": "shadps4 v0.22.0",
          "tag_name": "Pre-release-shadPS4-2026-01-03-" + "a" * 40 if nightly else "v.0.22.0",
          "published_at": "2026-01-03", "body": "Example changelog",
          "assets": [{"name": "shadps4-ubuntu64-0.22.0.zip"},
                     {"name": filename, "digest": "sha256:" + sha(archive()), "size": len(archive()),
                      "browser_download_url": "https://github.com/" + feeds.SHAD + "/releases/download/v.0.22.0/" + filename}]}


class UpdateTests(unittest.IsolatedAsyncioTestCase):
  def setUp(self):
    temp = tempfile.TemporaryDirectory()
    self.addCleanup(temp.cleanup)
    self.home = Path(temp.name).resolve()
    self.wrappers = self.home / "Emulation/tools/launchers"
    self.apps = self.home / "Applications"
    self.settings = self.home / "settings"
    self.profile = self.home / ".local/share/shadPS4QtLauncher"
    self.old = self.profile / "Old Build" / inv.SDL
    for folder in (self.wrappers, self.apps, self.settings, self.old.parent):
      folder.mkdir(parents=True)
    self.old.write_bytes(OLD)
    self.wrapper = self.wrappers / "shadps4.sh"
    self.wrapper.write_text('exec "$HOME/Applications/Shadps4-qt.AppImage" "$@"')
    (self.apps / "Shadps4-qt.AppImage").touch()
    self.registry = self.profile / "versions.json"
    self.ini = self.profile / "qt_ui.ini"
    self.entry = dict(name="v.0.21.0", type=0, path=str(self.old))
    self.registry.write_text(json.dumps([self.entry]), encoding="utf-8")
    self.original = ("[other]\r\nsize=88\r\n[version_manager]\r\nversionSelected=" + str(self.old) +
                     "\r\nlanguage=es\r\n").encode()
    self.ini.write_bytes(self.original)
    self.zip = archive()
    self.release = release()
    self.release["assets"][1]["digest"] = "sha256:" + sha(self.zip)
    self.service = service.EmulatorUpdates(self.home, self.settings)
    self.enterContext(patch.dict(os.environ, XDG_DATA_HOME=str(self.home / ".local/share")))
    # The host may have its own launcher wrappers on a mounted SD card.
    self.enterContext(patch.object(inv, "MANUAL_MEDIA", self.home / "removable"))
    self.enterContext(patch.object(inv, "package_list", return_value=[]))
    self.enterContext(patch.object(installer, "writable_host", return_value=True))
    self.running = self.enterContext(patch.object(installer, "running", return_value=False))
    self.feed = self.enterContext(patch.object(feeds, "read_json", return_value=[self.release]))
    self.fetch = self.enterContext(patch.object(feeds, "fetch", side_effect=lambda *a, **k: io.BytesIO(self.zip)))

  async def act(self, action, row=None, **extra):
    if row:
      extra.update(id=row["id"], review=row["restore"] if action == "restore" else row["review"])
    self.service.request(dict(action=action, **extra))
    if self.service.job:
      await self.service.job
    return self.service.request({})

  async def check(self):
    response = await self.act("check")
    self.assertFalse(response["error"])
    return response["rows"][0]

  def test_custom_appimage_names_use_embedded_desktop_identity_without_execution(self):
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    for filename, desktop, expected in (
        ("xbox.AppImage", "Xenia-Canary", "Xenia"),
        ("Other console.AppImage", "app.xemu.xemu", "Xemu"),
        ("Totally custom.AppImage", "org.pcsx2.PCSX2", "PCSX2"),
        ("a", "net.rpcs3.RPCS3", "RPCS3"),
        ("some name.AppImage", "Lichii", "Lichii")):
      path = folder / filename
      path.write_bytes(image_with_metadata([desktop]))
      path.chmod(0o700)
      with self.subTest(filename=filename), patch.object(inv.subprocess, "run") as run:
        _, matches, _ = inv.manual_appimages(self.home, str(folder), {})
        self.assertEqual(next(row.name for row in matches if row.path == path), expected)
        run.assert_not_called()
    self.assertEqual(inv.appimage_emulator("NS2-nightly.AppImage"), "Lichii")
    self.assertEqual(inv.appimage_emulator("ns200.AppImage"), "")

  def test_update_hint_uses_only_the_official_project_and_does_not_supply_a_version(self):
    repo = inv.APPIMAGES["PCSX2"][0]
    path = self.apps / "console.AppImage"
    for hint, expected in (
        ("gh-releases-zsync|" + repo.replace("/", "|") + "|latest|*.zsync", "PCSX2"),
        ("zsync|https://github.com/" + repo + "/releases/download/latest/latest.zsync", "PCSX2"),
        ("zsync|https://example.com/" + repo + "/releases/download/latest/latest.zsync", ""),
        ("gh-releases-zsync|other|pcsx2|latest|*.zsync", "")):
      with self.subTest(hint=hint):
        path.write_bytes(image_with_metadata(update=hint, compressed=False))
        self.assertEqual(inv._appimage_header(path)[2], expected)
    self.feed.assert_not_called()

  def test_renamed_shad_qt_uses_managed_profile_and_respects_portable_folder(self):
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    launcher = folder / "ps4.AppImage"
    launcher.write_bytes(image_with_metadata(["net.shadps4.shadPS4QtLauncher"]))
    with patch.object(inv, "_private_appimage", return_value=True):
      _, entries, _ = inv.manual_appimages(self.home, str(folder), {})
      row, = entries
      self.assertEqual((row.name, row.kind, row.version, row.path), ("shadPS4", "shad", self.entry["name"], self.old))
      launcher = launcher.rename(folder / "shadPS4QtLauncher-qt.AppImage")
      launcher.write_bytes(image_with_metadata(["net.shadps4.shadPS4"]))
      _, rescanned, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual((rescanned[0].kind, rescanned[0].version), ("shad", self.entry["name"]))
      (folder / "launcher").mkdir()
      _, portable, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual(portable[0].blocked, "unsupported")
    self.assertEqual(self.ini.read_bytes(), self.original)

  def test_unknown_or_conflicting_appimage_metadata_never_approves_a_target(self):
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    path = folder / "Mystery.AppImage"
    for data in (IMAGE, image_with_metadata(["PCSX2", "RPCS3"]), image_with_metadata(["PCSX2"])[:-2],
                 image_with_metadata(["Unknown"]) + b"RPCS3.desktop"):
      path.write_bytes(data)
      _, entries, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual((entries[0].name, entries[0].blocked), ("Mystery", "unsupported"))
    self.feed.assert_not_called()
    path.unlink()
    misleading = folder / "PCSX2.AppImage"
    misleading.write_bytes(image_with_metadata(["PCSX2", "RPCS3"]))
    with patch.object(inv, "_private_appimage", return_value=True):
      _, entries, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual((entries[0].kind, entries[0].blocked), ("local", "unsupported"))

  def test_direct_steam_shortcut_can_identify_a_custom_name_without_embedded_hints(self):
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    path = folder / "xbox.AppImage"
    path.write_bytes(IMAGE)
    shortcuts = self.home / "Steam/userdata/42/config/shortcuts.vdf"
    links = [{"exe": f'"{path}"', "appname": "Xenia Canary", "appid": "1"}]
    with patch.object(inv, "iter_steam_shortcuts_files", return_value=[shortcuts]), \
         patch.object(inv, "iter_steam_account_shortcut_rows", return_value=links):
      _, rows, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual((rows[0].name, rows[0].blocked, len(rows[0].games)), ("Xenia", "unsupported", 1))
      links.append({"exe": f'"{path}"', "appname": "Xemu", "appid": "2"})
      _, rows, _ = inv.manual_appimages(self.home, str(folder), {})
      self.assertEqual((rows[0].name, rows[0].blocked), ("xbox", "unsupported"))

  async def test_manual_location_detects_appimages_persists_and_can_be_forgotten(self):
    self.wrapper.unlink()
    folder = self.home / "Portable emulators"
    nested = folder / "collection" / "portable"
    nested.mkdir(parents=True)
    (nested / "Dolphin-emu.AppImage").write_bytes(IMAGE)
    (folder / "Unknown.AppImage").write_bytes(IMAGE)
    (folder / "not-an-image.AppImage").write_bytes(b"#! /bin/sh")
    deeper = nested / "ignored"
    deeper.mkdir()
    (deeper / "hidden.AppImage").write_bytes(IMAGE)

    selected = await self.act("setInstallLocation", path=str(folder))
    self.assertEqual(selected["installLocation"], str(folder))
    self.assertEqual(selected["manualCount"], 2)
    self.assertEqual({row["name"] for row in selected["rows"]}, {"Dolphin", "Unknown"})
    self.assertTrue(all(row["status"] == "unsupported" and not row.get("build") for row in selected["rows"]))
    self.assertEqual(service.EmulatorUpdates(self.home, self.settings).state["installLocation"], str(folder))

    rejected = await self.act("setInstallLocation", path=str(folder / "missing"))
    self.assertEqual(rejected["manualError"], "manualUnavailable")
    self.assertEqual(rejected["installLocation"], str(folder))
    self.assertEqual(rejected["rows"], selected["rows"])

    forgotten = await self.act("forgetInstallLocation")
    self.assertEqual(forgotten["installLocation"], "")
    self.assertEqual(forgotten["manualCount"], 0)
    self.assertEqual(forgotten["rows"], [])
    self.assertEqual(service.EmulatorUpdates(self.home, self.settings).state["installLocation"], "")
    self.feed.assert_not_called()

  async def test_manual_location_deduplicates_automatic_inventory_and_limits_scan(self):
    folder = self.home / "Portable"
    folder.mkdir()
    detected = folder / "Dolphin.AppImage"
    detected.write_bytes(IMAGE)
    automatic = inv.Install("Dolphin", detected, blocked="unsupported")
    with patch.object(inv, "discover", return_value={automatic.key: automatic}):
      selected = await self.act("setInstallLocation", path=str(folder))
      self.assertEqual(selected["manualCount"], 1)
      self.assertEqual([row["id"] for row in selected["rows"]], [automatic.key])

      crowded = self.home / "Crowded"
      crowded.mkdir()
      (crowded / "A").touch()
      (crowded / "B").touch()
      with patch.object(inv, "MANUAL_SCAN_LIMIT", 1):
        refused = await self.act("setInstallLocation", path=str(crowded))
      self.assertEqual(refused["manualError"], "manualTooLarge")
      self.assertEqual(refused["installLocation"], str(folder))
      self.assertEqual([row["id"] for row in refused["rows"]], [automatic.key])

  async def test_manual_location_on_local_media_remains_saved_when_disconnected(self):
    self.wrapper.unlink()
    with tempfile.TemporaryDirectory() as external:
      media = Path(external).resolve()
      drive = media / "USB"
      drive.mkdir()
      (drive / "Citra.AppImage").write_bytes(IMAGE)
      rejected = await self.act("setInstallLocation", path=str(drive))
      self.assertEqual(rejected["manualError"], "manualUnavailable")
      with patch.object(inv, "MANUAL_MEDIA", media):
        selected = await self.act("setInstallLocation", path=str(drive))
        self.assertEqual(selected["manualError"], "")
        self.assertEqual(selected["rows"][0]["name"], "Citra")
        drive.rename(media / "Removed")
        missing = await self.act("check")
        self.assertEqual(missing["manualError"], "manualUnavailable")
        self.assertEqual(missing["installLocation"], str(drive))
        self.assertEqual(missing["rows"], [])

  async def test_manual_appimage_requires_official_digest_and_preserves_backup_and_restore(self):
    self.wrapper.unlink()
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    app = folder / "azahar.AppImage"
    app.write_bytes(IMAGE + b"custom")
    self.enterContext(patch.object(inv, "shortcuts", return_value=[
      ("direct", [str(app), "--fullscreen"], folder),
    ]))
    self.zip = IMAGE
    latest = dict(tag_name="2", draft=False, prerelease=False, published_at="2026-02-01",
                  assets=[dict(name="azahar.AppImage", digest="sha256:" + sha(IMAGE), size=len(IMAGE),
                               browser_download_url="https://github.com/azahar-emu/azahar/releases/download/2/azahar.AppImage")])
    old = dict(tag_name="1", draft=False, prerelease=False, published_at="2025-01-01",
               assets=[dict(name="azahar.AppImage", digest="sha256:" + sha(OLD))])
    self.feed.side_effect = lambda url: latest if url.endswith("/latest") else [latest, old]
    mode = 0o700
    if os.name != "posix":
      # Keep the actual file bytes and install/restore calls. Model the Unix
      # permission bits that won't round-trip on the Windows test host.
      inspect = inv._manual_image

      def linux_metadata(path, image, owner, parent, games):
        info, header, emulator = image
        image_info = SimpleNamespace(st_uid=owner, st_nlink=info.st_nlink, st_size=info.st_size, st_mode=mode)
        folder_info = SimpleNamespace(st_uid=owner, st_dev=parent.st_dev, st_ino=parent.st_ino, st_mode=0o700)
        return inspect(path, (image_info, header, emulator), owner, folder_info, games)

      self.enterContext(patch.object(inv, "_manual_image", side_effect=linux_metadata))

    selected = await self.act("setInstallLocation", path=str(folder))
    self.assertFalse(selected["manualError"])
    self.assertEqual(selected["rows"][0]["status"], "unverified")
    self.fetch.assert_not_called()
    app.write_bytes(OLD)
    row = await self.check()
    self.assertEqual((row["status"], row["version"]), ("available", "1"))
    self.assertEqual((row["games"], row["manual"]), (1, True))

    mode = 0o666
    app.chmod(mode)
    rejected = await self.act("install", row)
    self.assertEqual(rejected["error"], "changed")
    self.assertEqual(app.read_bytes(), OLD)
    self.fetch.assert_not_called()

    mode = 0o700
    app.chmod(mode)
    fresh = await self.check()
    installed = await self.act("install", fresh)
    self.assertFalse(installed["error"])
    self.assertEqual(app.read_bytes(), IMAGE)
    self.feed.side_effect = OSError("offline")
    offline = await self.check()
    self.assertEqual((offline["name"], offline["version"], offline["status"]), ("Azahar", "2", "offline"))
    self.assertNotIn("review", offline)
    renamed = folder / "A name I chose.AppImage"
    app.rename(renamed)
    identified = await self.check()
    self.assertEqual((identified["name"], identified["status"], identified["restore"]), ("Azahar", "offline", ""))
    renamed.write_bytes(OLD[:len(IMAGE) - 1] + b"!")
    self.assertEqual((await self.check())["status"], "unsupported")
    renamed.write_bytes(IMAGE)
    renamed.rename(app)
    self.feed.side_effect = lambda url: latest if url.endswith("/latest") else [latest, old]
    installed = await self.act("check")
    restored = await self.act("restore", installed["rows"][0])
    self.assertFalse(restored["error"])
    self.assertEqual(app.read_bytes(), OLD)

  def test_manual_rpcs3_pick_keeps_automatic_launcher_evidence(self):
    self.wrapper.unlink()
    wrapper = self.wrappers / "rpcs3.sh"
    wrapper.write_text('exec "$HOME/Applications/rpcs3.AppImage" "$@"')
    app = self.apps / "rpcs3.AppImage"
    app.write_bytes(OLD)
    links = [("direct", [str(app), "--no-gui"], self.apps)]
    with patch.object(inv, "shortcuts", return_value=links):
      if os.name != "posix":
        self.enterContext(patch.object(inv, "_private_appimage", return_value=True))
      automatic = inv.discover(self.home)
      pinned, = automatic.values()
      self.assertEqual(pinned.blocked, "pinned")
      _, matches, _ = inv.manual_appimages(self.home, str(self.apps), automatic)
      selected, = matches
      self.assertEqual((selected.key, selected.blocked, selected.manual, selected.games),
                       (pinned.key, "", True, {"direct"}))
      self.assertNotEqual(selected.revision, pinned.revision)

      wrapper.write_text('exec "$HOME/Applications/another-build.AppImage" "$@"')
      ambiguous = inv.discover(self.home)
      self.assertEqual(next(iter(ambiguous.values())).blocked, "ambiguous")
      self.assertEqual(inv.manual_appimages(self.home, str(self.apps), ambiguous)[1], [])

  async def test_manual_rpcs3_matches_the_official_filename_and_digest_without_logs(self):
    self.wrapper.unlink()
    self.apps.chmod(0o700)
    app = self.apps / "rpcs3-v0.0.44-20000-abcdef12_linux64.AppImage"
    app.write_bytes(OLD)
    (self.wrappers / "rpcs3.sh").write_text(f'exec "$HOME/Applications/{app.name}" "$@"')
    links = [("direct", [str(app), "--no-gui"], self.apps)]

    def response(url):
      if url == feeds.RPC_FEED:
        return dict(latest_build=dict(version="0.0.44-20100", datetime="2026-01-01",
          linux=dict(download="https://github.com/" + feeds.RPC + "/releases/download/build-a/example.AppImage",
                     checksum=sha(IMAGE), size=len(IMAGE))))
      if url.endswith("/commits/abcdef12"):
        return {"sha": "abcdef12" + "a" * 32}
      return {"assets": [{"name": app.name, "digest": "sha256:" + sha(OLD)}]}

    self.feed.side_effect = response
    with patch.object(inv, "shortcuts", return_value=links):
      if os.name != "posix":
        self.enterContext(patch.object(inv, "_private_appimage", return_value=True))
      self.assertEqual((await self.check())["status"], "unsupported")
      result = await self.act("setInstallLocation", path=str(self.apps))
      row, = result["rows"]
      self.assertEqual((row["status"], row["version"], row["games"]), ("available", "0.0.44-20000", 1))
      app.write_bytes(OLD + b" altered")
      self.assertEqual((await self.check())["status"], "unverified")
      self.fetch.assert_not_called()

  async def test_manual_shad_qt_launcher_updates_only_the_managed_default(self):
    self.wrapper.unlink()
    folder = self.home / "Portable"
    folder.mkdir(mode=0o700)
    launcher = folder / "shadPS4QtLauncher-qt.AppImage"
    launcher.write_bytes(IMAGE)
    links = [("direct", [str(launcher), "-g", "CUSA00001"], folder)]
    with patch.object(inv, "shortcuts", return_value=links):
      if os.name != "posix":
        self.enterContext(patch.object(inv, "_private_appimage", return_value=True))
      selected = await self.act("setInstallLocation", path=str(folder))
      row, = selected["rows"]
      self.assertEqual((row["kind"], row["status"], row["manual"], row["games"]),
                       ("shad", "available", True, 1))
      self.assertEqual(Path(row["path"]), self.old)
      links[0][1].extend(["-e", str(self.old)])
      pinned = await self.check()
      self.assertEqual(pinned["status"], "pinned")
      self.assertNotIn("build", pinned)
      self.assertEqual(self.ini.read_bytes(), self.original)
      (folder / "launcher").mkdir()
      portable = await self.check()
      self.assertEqual((portable["kind"], portable["status"]), ("local", "unsupported"))

  async def test_batch_refuses_hidden_duplicate_and_changed_builds(self):
    row = await self.check()
    selection = dict(id=row["id"], review=row["review"])
    for choices in ([], [selection, selection], [dict(selection, review="old")], [None]):
      result = await self.act("installBatch", choices=choices)
      self.assertEqual(result["error"], "changed")
    await self.act("later", row)
    self.assertEqual((await self.act("installBatch", choices=[selection]))["error"], "changed")
    self.fetch.assert_not_called()

  async def test_batch_uses_original_review_when_emulator_closes(self):
    row = await self.check()
    self.running.return_value = True
    result = await self.act("installBatch", choices=[dict(id=row["id"], review=row["review"])])
    self.assertEqual(result["batch"][0]["status"], "waiting")
    self.fetch.assert_not_called()
    self.running.return_value = False
    self.service._start("waiting", self.service._resume_batch)
    await self.service.job
    result = self.service.request({})
    self.assertEqual(result["batch"][0]["status"], "installed")
    self.assertTrue(result["rows"][0]["restore"])
    self.assertEqual(self.fetch.call_count, 1)
    self.assertFalse((await self.act("dismissBatch"))["batch"])

  async def test_batch_cancel_waiting(self):
    row = await self.check()
    self.running.return_value = True
    await self.act("installBatch", choices=[dict(id=row["id"], review=row["review"])])
    result = await self.act("cancelBatch")
    self.assertEqual(result["batch"][0]["status"], "cancelled")
    self.assertFalse(self.service.deferred)
    self.fetch.assert_not_called()

  async def test_batch_continues_after_failure_and_respects_selection(self):
    from types import SimpleNamespace
    keys = ["first", "skip", "last"]
    self.service.rows = [dict(id=k, name=k, latest="2", build="build") for k in keys]
    self.service.offers = {k: ("token" + k, "rev", {}) for k in keys}
    items = {k: SimpleNamespace(blocked=False, revision="rev") for k in keys}
    choices = [dict(id=k, review="token" + k) for k in ("first", "last")]
    with patch.object(inv, "discover", return_value=items), patch.object(self.service, "_check"), patch.object(
        self.service, "_perform", side_effect=[OSError(), None]) as perform:
      result = await self.act("installBatch", choices=choices)
      self.assertEqual([call.args[0] for call in perform.call_args_list], ["first", "last"])
      self.assertEqual([e["status"] for e in result["batch"]], ["failed", "installed"])

  async def test_switch_and_restore_after_restart(self):
    row = await self.check()
    self.assertEqual(row["latest"], "0.22.0")
    self.assertNotIn("url", row)
    result = await self.act("install", row)
    self.assertFalse(result["error"])
    new = Path(inv.selected(inv.small(self.ini))[1])
    self.assertEqual(new.read_bytes(), IMAGE)
    self.assertEqual(self.old.read_bytes(), OLD)
    self.assertEqual(result["rows"][0]["status"], "current")
    self.service = service.EmulatorUpdates(self.home, self.settings)
    installed = await self.check()
    self.assertTrue(installed["restore"])
    result = await self.act("restore", installed)
    self.assertFalse(result["error"])
    self.assertEqual(self.ini.read_bytes(), self.original)
    self.assertFalse(result["rows"][0]["notify"])
    self.assertEqual([e["action"] for e in result["history"]], ["restored", "installed"])

  async def test_changed_selection_invalidates_approval(self):
    row = await self.check()
    self.registry.write_text("[]")
    result = await self.act("install", row)
    self.assertEqual(result["error"], "changed")
    self.fetch.assert_not_called()
    self.assertEqual(self.ini.read_bytes(), self.original)

  async def test_rejects_stale_review_and_arbitrary_paths(self):
    row = await self.check()
    result = await self.act("install", id=row["id"], review="forged", path=str(self.ini), url="https://invalid")
    self.assertEqual(result["error"], "changed")
    self.fetch.assert_not_called()

  async def test_notices_and_skip_are_build_specific(self):
    self.assertFalse(self.service.request({})["background"])
    row = await self.check()
    self.assertTrue(row["notify"])
    result = await self.act("later", row)
    self.assertFalse(result["rows"][0]["notify"])
    until = result["rows"][0]["hiddenUntil"]
    with patch.object(service.time, "time", return_value=until):
      self.assertTrue(self.service.request({})["rows"][0]["notify"])
    await self.act("skip", row)
    self.service = service.EmulatorUpdates(self.home, self.settings)
    self.assertFalse((await self.check())["notify"])
    self.release["assets"][1]["digest"] = "sha256:" + "f" * 64
    self.assertTrue((await self.check())["notify"])

  async def test_pins_and_shortcut_counts(self):
    links = [(str(i), [str(self.wrapper), "-d", "-g", str(i)], self.home) for i in range(2)]
    with patch.object(inv, "shortcuts", return_value=links):
      self.assertEqual((await self.check())["games"], 2)
      links.append(("3", [str(self.wrapper), "-e", "v.0.21.0"], self.home))
      self.assertEqual((await self.check())["status"], "pinned")
      links[2][1][-1] = str(self.old)
      self.assertEqual((await self.check())["status"], "pinned")
      links[2][1][-1] = "unknown"
      self.assertEqual((await self.check())["status"], "ambiguous")

  async def test_nightly_requires_opt_in_and_verified_order(self):
    self.entry.update(type=1, codename="bbbbbbb")
    self.registry.write_text(json.dumps([self.entry]))
    self.assertEqual((await self.check())["status"], "disabled")
    self.feed.assert_not_called()
    self.feed.side_effect = [[release(True)], {"status": "diverged"}]
    result = await self.act("nightly", value=True)
    self.assertEqual(result["rows"][0]["status"], "unverified")
    self.feed.side_effect = [[release(True)], {"status": "ahead", "commits": []}]
    self.assertEqual((await self.check())["status"], "available")

  async def test_broken_download_and_bad_zip_cannot_change_selection(self):
    for data, matched in [(b"wrong", False), (archive(filename="../bad"), True), (archive(b"bad"), True)]:
      self.zip = data
      if matched:
        self.release["assets"][1].update(size=len(data), digest="sha256:" + sha(data))
      row = await self.check()
      self.assertEqual((await self.act("install", row))["error"], "unverified")
      self.assertEqual(self.ini.read_bytes(), self.original)
      self.assertEqual(json.loads(inv.small(self.registry)), [self.entry])

  async def test_preserve_registry_if_activation_fails(self):
    row = await self.check()
    with patch.object(installer, "switch_default", side_effect=OSError):
      self.assertEqual((await self.act("install", row))["error"], "failed")
    self.assertEqual(self.ini.read_bytes(), self.original)
    self.assertEqual(json.loads(inv.small(self.registry)), [self.entry])

  async def test_no_download_while_running_or_without_space(self):
    row = await self.check()
    self.running.return_value = True
    self.assertEqual((await self.act("install", row))["error"], "running")
    self.running.return_value = False
    with patch.object(installer.shutil, "disk_usage") as disk:
      disk.return_value.free = 0
      self.assertEqual((await self.act("install", row))["error"], "space")
    self.fetch.assert_not_called()

  async def test_wait_for_exit_then_apply(self):
    row = await self.check()
    self.running.return_value = True
    await self.act("queue", row)
    self.service._resume()
    self.assertTrue(self.service.queued)
    self.fetch.assert_not_called()
    self.running.return_value = False
    self.service._resume()
    self.assertIsNone(self.service.queued)
    self.assertEqual(self.service.state["history"][0]["action"], "installed")

  def test_release_notes_use_version_specific_text(self):
    item = inv.Install("Dolphin", self.home, "flatpak", ref=REF, scope="--user")
    item.version = "1"
    folder = self.home / ".local/share/flatpak/appstream/flathub/x86_64/active"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "appstream.xml").write_text(
      "<component><id>" + REF.split("/")[1] + "</id><releases>"
      '<release version="2"><description><p>Better controls</p></description></release>'
      '<release version="1"><description><p>Old changes</p></description></release></releases></component>')
    self.assertEqual(feeds.flat_notes(item, "2", self.home), "Better controls")
    self.assertEqual(feeds.flat_notes(item, "1", self.home), "")
    self.assertEqual(feeds.flat_notes(item, "3", self.home), "")
    self.assertEqual(feeds.readable_notes("Merge pull request #382 from flathub/2612"), "")
    item.ref = "app/org.ppsspp.PPSSPP/x86_64/stable"
    with patch.object(feeds, "fetch", return_value=io.BytesIO(
        b"What's new in 2.0.2\n----\nFixed crashes\nOld release\n----\nOld changes")):
      self.assertEqual(feeds.flat_notes(item, "2.0.2", self.home), "Fixed crashes")

  def test_flatpak_missing_runtime_cannot_report_success(self):
    item = inv.Install("Dolphin", self.home, "flatpak", ref=REF, scope="--user")
    old, target = "a" * 64, "b" * 64
    with patch.object(installer, "running", return_value=False), \
         patch.object(feeds, "flat_commit", side_effect=[old, target]), \
         patch.object(inv, "flat", side_effect=["flathub", "", "org.kde.Platform/x86_64/6.12", ""]):
      with self.assertRaises(feeds.Unavailable):
        installer.change_flatpak(item, old, target)

  async def test_flatpak_commit_and_rollback(self):
    self.wrapper.unlink()
    (self.wrappers / "dolphin-emu.sh").write_text('exec flatpak run org.DolphinEmu.dolphin-emu "$@"')
    current = ["a" * 64]
    def flat(command, *args, **kwargs):
      if command == "remote-ls":
        return "" if current[0].startswith("b") else "org.DolphinEmu.dolphin-emu\tx86_64\tstable\t2"
      if command == "info":
        if "--show-runtime" in args:
          return "org.kde.Platform/x86_64/6.12"
        if args[-1].startswith("runtime/"):
          self.assertEqual(args[-1], "runtime/org.kde.Platform/x86_64/6.12")
          return "c" * 64
        return "flathub" if "--show-origin" in args else current[0]
      if command == "remote-info":
        return "b" * 64 if "--show-commit" in args else "Subject: Test"
      self.assertEqual(command, "update")
      if current[0].startswith("a"):
        self.assertEqual(self.service.request({})["phase"], "flatInstalling")
      self.assertEqual(args[-1], REF)
      self.assertNotIn("--no-deps", args)
      self.assertNotIn("--no-related", args)
      current[0] = args[-2].split("=")[1]
    with patch.object(inv, "flat", side_effect=flat), patch.object(inv, "package_list", return_value=[
        ("--user", REF.split("/")[1], REF, "1", "flathub")]):
      row = await self.check()
      self.assertEqual(row["notes"], "")
      result = await self.act("install", row)
      self.assertEqual(current, ["b" * 64])
      self.assertTrue(result["rows"][0]["restore"])
      result = await self.act("restore", result["rows"][0])
      self.assertFalse(result["error"])
      self.assertEqual(current, ["a" * 64])

  def test_lichii_offer_keeps_channel_and_pgo_variant(self):
    releases = import_module("backend.ac-emulator-releases")
    repo = "zortos293/Lichii"
    old = self.apps / "Litchi-renamed.AppImage"
    old.write_bytes(OLD)
    self.assertEqual(inv.appimage_emulator(old.name), "Lichii")
    self.assertEqual(inv.appimage_emulator("ns2.AppImage"), "Lichii")
    self.assertEqual(inv.appimage_emulator("eden.AppImage"), "Eden")

    def build(tag, day, standard, pgo):
      assets = []
      for suffix, payload in (("", standard), ("-pgo", pgo)):
        name = f"lichii-linux-x86_64{suffix}.AppImage"
        assets.append(dict(name=name, digest="sha256:" + sha(payload), size=len(payload),
                           browser_download_url=f"https://github.com/{repo}/releases/download/{tag}/{name}"))
      return dict(tag_name=tag, draft=False, prerelease=tag.startswith("nightly"),
                  published_at=f"2026-12-{day}T08:00:00Z", assets=assets)

    installed = build("nightly-2026-12-26", 26, OLD + b"standard", OLD)
    nightly = build("nightly", 27, IMAGE + b"standard", IMAGE)
    stable = build("build-7", 28, b"stable", b"stable-pgo")
    preview = build("lobby-test-8", 29, b"preview", b"preview-pgo")
    self.feed.side_effect = lambda url: stable if url.endswith("/latest") else [preview, nightly, installed]
    with self.assertRaises(releases.Unavailable) as disabled:
      releases.appimage(inv.Install("Lichii", old, "appimage"), None)
    self.assertEqual(str(disabled.exception), "disabled")

    item = inv.Install("Lichii", old, "appimage")
    result = releases.appimage(item, None, nightly=True)
    self.assertEqual((item.channel, item.version), ("nightly", "nightly-2026-12-26"))
    self.assertEqual((result["version"], result["variant"], result["build"]), ("nightly", "pgo", sha(IMAGE)))
    self.assertEqual(result["fromDigest"], sha(OLD))
    old.write_bytes(OLD + b"unknown")
    with self.assertRaises(releases.Unavailable) as unverified:
      releases.appimage(item, None, nightly=True)
    self.assertEqual(str(unverified.exception), "unverified")

  def test_flatpak_wrapper_requires_one_matching_application(self):
    entry = inv.Install("Dolphin", self.home, "flatpak", ref=REF)
    header = '. "$HOME/.config/EmuDeck/backend/functions/all.sh"\nemulatorInit "dolphin"\n'
    command = '/usr/bin/flatpak run ' + REF.split("/")[1] + ' "${@}"'
    for text, expected in [(header + command, True), (header + command + '\ncloud_sync_uploadForced', True),
                           (header + command.replace(REF.split("/")[1], "other.App"), False),
                           (header + command + '\nexec /other/app', False)]:
      self.assertEqual(inv.launcher_matches(text, self.home, entry, entry.path), expected)

  def test_reviewed_launcher_requires_unique_binary_and_known_root(self):
    config = self.home / ".config/EmuDeck/backend"
    config.mkdir(parents=True)
    variables = config / "vars.sh"
    variables.write_text('appFolder="$HOME/Applications"\nemusFolder="$appFolder"', newline='\n')
    target = self.apps / "pcsx2-Qt.AppImage"
    target.touch()
    entry = inv.Install("PCSX2", target, "appimage")
    body = "fixture"
    with patch.dict(inv._DYNAMIC_LAUNCHERS, {"PCSX2": ("pcsx2-qt", sha(body.encode()))}):
      self.assertTrue(inv.launcher_matches(body, self.home, entry, target))
      self.assertFalse(inv.launcher_matches(body + " changed", self.home, entry, target))
      alt = self.apps / "other/PCSX2-Qt-nightly.AppImage"
      alt.parent.mkdir()
      alt.touch()
      self.assertFalse(inv.launcher_matches(body, self.home, entry, target))
      alt.unlink()
      variables.write_text('appFolder="$HOME/Elsewhere"\nemusFolder="$appFolder"', newline='\n')
      self.assertFalse(inv.launcher_matches(body, self.home, entry, target))

  async def test_changed_wrapper_invalidates_review_and_hides_unverified_counts(self):
    with patch.object(inv, "shortcuts", return_value=[("1", [str(self.wrapper)], self.home)]):
      row = await self.check()
      self.wrapper.write_text('exec /other/launcher "$@"')
      self.assertEqual((await self.act("install", row))["error"], "changed")
      self.fetch.assert_not_called()
      blocked = await self.check()
      self.assertEqual((blocked["status"], blocked["games"]), ("ambiguous", 0))

  async def test_launcher_pins_and_variable_binding(self):
    self.wrapper.write_text('app="$HOME/Applications/Shadps4-qt.AppImage"\nexec "$app" "$@"')
    self.assertEqual((await self.check())["status"], "available")
    for option in ("--emulator=" + str(self.old), "-e=v.0.21.0", "-ev.0.21.0"):
      with patch.object(inv, "shortcuts", return_value=[("1", [str(self.wrapper), option], self.home)]):
        self.assertEqual((await self.check())["status"], "pinned")

  async def test_only_latest_owned_rollback_is_retained(self):
    self.wrapper.unlink()
    (self.wrappers / "azahar.sh").write_text('exec "$HOME/Applications/azahar.AppImage" "$@"')
    app = self.apps / "azahar.AppImage"
    app.write_bytes(OLD)
    foreign = self.apps / ("ac-previous-" + sha(OLD) + ".bak")
    foreign.write_bytes(OLD)

    def build(i, data):
      return dict(tag_name=str(i), draft=False, prerelease=False, published_at=f"2026-02-0{i}",
                  assets=[dict(name="azahar.AppImage", digest="sha256:" + sha(data), size=len(data),
                    browser_download_url=f"https://github.com/azahar-emu/azahar/releases/download/{i}/azahar.AppImage")])
    releases = [build(1, OLD)]
    self.feed.side_effect = lambda url: releases[-1] if url.endswith("/latest") else releases
    for i in [2, 3, 4]:
      self.zip = IMAGE + bytes([i])
      releases.append(build(i, self.zip))
      row = await self.check()
      if i == 3:
        with patch.object(self.service, "_save", side_effect=OSError):
          self.assertEqual((await self.act("install", row))["error"], "failed")
        self.assertEqual(app.read_bytes(), IMAGE + bytes([2]))
        self.assertTrue((await self.check())["restore"])
      result = await self.act("install", row)
      self.assertFalse(result["error"])
      self.assertEqual(app.read_bytes(), self.zip)
      self.assertEqual(len(list(self.apps.glob("ac-previous-*.bak"))), 2)
    self.service = service.EmulatorUpdates(self.home, self.settings)
    result = await self.act("restore", await self.check())
    self.assertFalse(result["error"])
    self.assertEqual(app.read_bytes(), IMAGE + bytes([3]))
    self.assertEqual(list(self.apps.glob("ac-previous-*.bak")), [foreign])

  async def test_queued_update_rechecks_wrapper_before_download(self):
    row = await self.check()
    self.running.return_value = True
    await self.act("queue", row)
    self.wrapper.write_text('exec /other/launcher "$@"')
    self.running.return_value = False
    with self.assertRaisesRegex(feeds.Unavailable, "changed"):
      self.service._resume()
    self.assertIsNone(self.service.queued)
    self.fetch.assert_not_called()

  async def test_unavailable_release_source(self):
    self.feed.side_effect = OSError
    self.assertEqual((await self.check())["status"], "offline")
    self.fetch.assert_not_called()

  async def test_catalog_discovers_standard_launchers_without_shortcuts(self):
    for _, aliases, _, _ in inv.CATALOG:
      (self.wrappers / (aliases.split()[0] + ".sh")).touch()
    items = inv.discover(self.home)
    self.assertEqual({e.name for e in items.values()}, {name for name, *_ in inv.CATALOG})
    self.assertTrue(all(not e.games for e in items.values()))
    self.assertTrue(all(e.blocked == "missing" for e in items.values() if e.name != "shadPS4"))
    self.feed.assert_not_called()

  async def test_duplicate_flatpak_and_native_are_read_only(self):
    app = "net.shadps4.shadPS4"
    with patch.object(inv, "package_list", return_value=[
        ("--system", app, "app/" + app + "/x86_64/stable", "1", "flathub")]):
      rows = (await self.act("check"))["rows"]
      self.assertEqual([r["status"] for r in rows], ["ambiguous", "ambiguous"])
      self.feed.assert_not_called()

  async def test_only_exact_official_appimage_can_be_updated(self):
    self.wrapper.unlink()
    (self.wrappers / "azahar.sh").write_text('exec "$HOME/Applications/azahar.AppImage" "$@"')
    app = self.apps / "azahar.AppImage"
    app.write_bytes(b"fork")
    self.zip = IMAGE
    latest = dict(tag_name="2", draft=False, prerelease=False, published_at="2026-02-01",
                  assets=[dict(name="azahar.AppImage", digest="sha256:" + sha(IMAGE), size=len(IMAGE),
                               browser_download_url="https://github.com/azahar-emu/azahar/releases/download/2/azahar.AppImage")])
    old = dict(tag_name="1", draft=False, prerelease=False, published_at="2025-01-01",
               assets=[dict(name="azahar.AppImage", digest="sha256:" + sha(OLD))])
    self.feed.side_effect = lambda url: latest if url.endswith("/latest") else [latest, old]
    self.assertEqual((await self.check())["status"], "unverified")
    app.write_bytes(OLD)
    row = await self.check()
    self.assertEqual(row["version"], "1")
    result = await self.act("install", row)
    self.assertEqual(app.read_bytes(), IMAGE)
    await self.act("restore", result["rows"][0])
    self.assertEqual(app.read_bytes(), OLD)

  async def test_cancel_queued_update_and_persist_preferences(self):
    self.assertTrue((await self.act("background", value=True))["background"])
    self.running.return_value = True
    row = await self.check()
    await self.act("queue", row)
    result = await self.act("cancel", id=row["id"])
    self.assertFalse(result["queued"])
    self.fetch.assert_not_called()
    self.assertTrue(service.EmulatorUpdates(self.home, self.settings).state["background"])

  async def test_queue_does_not_install_if_game_already_closed(self):
    row = await self.check()
    result = await self.act("queue", row)
    self.assertFalse(result["queued"])
    self.assertEqual(result["error"], "changed")
    self.fetch.assert_not_called()

  async def test_unknown_channel_and_missing_digest_cannot_install(self):
    self.release["assets"][1].pop("digest")
    self.assertEqual((await self.check())["status"], "unverified")
    self.entry.update(type=2)
    self.registry.write_text(json.dumps([self.entry]))
    self.assertEqual((await self.check())["status"], "custom")
    self.fetch.assert_not_called()

  async def test_externally_replaced_install_is_never_restored_over(self):
    result = await self.act("install", await self.check())
    target = Path(inv.selected(inv.small(self.ini))[1])
    target.write_bytes(b"external change")
    result = await self.act("restore", result["rows"][0])
    self.assertEqual(result["error"], "changed")
    self.assertEqual(target.read_bytes(), b"external change")
    self.assertEqual(inv.selected(inv.small(self.ini))[1], str(target))

  async def test_rpc_install_and_rollback(self):
    self.wrapper.unlink()
    (self.wrappers / "rpcs3.sh").write_text('exec "$HOME/Applications/rpcs3.AppImage" "$@"')
    exe = self.apps / "rpcs3.AppImage"
    exe.write_bytes(OLD)
    log = self.home / ".cache/rpcs3/RPCS3.log"
    log.parent.mkdir(parents=True)
    log.write_text("RPCS3 v0.0.44-10000-abcdef123")
    self.zip = IMAGE
    def response(url):
      if url == feeds.RPC_FEED:
        return dict(latest_build=dict(version="0.0.44-20100", pr=33, datetime="2026-01-01",
          linux=dict(download="https://github.com/" + feeds.RPC + "/releases/download/build-a/example.AppImage",
                     checksum=sha(IMAGE), size=len(IMAGE))))
      if "/commits/" in url:
        return {"sha": "abcdef123" + "a" * 31}
      return {"assets": [{"name": "rpcs3-v0.0.44-20000-abcdef12_linux64.AppImage",
                          "digest": "sha256:" + sha(OLD)}]}
    self.feed.side_effect = response
    row = await self.check()
    self.assertEqual(row["version"], "0.0.44-20000")
    result = await self.act("install", row)
    self.assertFalse(result["error"])
    self.assertEqual(exe.read_bytes(), IMAGE)
    result = await self.act("restore", result["rows"][0])
    self.assertFalse(result["error"])
    self.assertEqual(exe.read_bytes(), OLD)
    self.assertEqual(result["history"][0]["version"], "0.0.44-20000")
