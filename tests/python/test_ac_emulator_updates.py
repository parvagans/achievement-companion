from __future__ import annotations

import hashlib
import io
import json
import os
import tempfile
import unittest
import zipfile
from importlib import import_module
from pathlib import Path
from unittest.mock import patch

import _test_support  # noqa: F401

service = import_module("backend.ac-emulator-updates")
inv = service.inv
feeds = service.feeds
installer = service.installer
IMAGE = b"\x7fELF\x02\x01\0\0AI\x02" + bytes(7) + b"\x3e\0new"
OLD = IMAGE + b"old"
REF = "app/org.DolphinEmu.dolphin-emu/x86_64/stable"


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

  async def test_flatpak_commit_and_rollback(self):
    self.wrapper.unlink()
    (self.wrappers / "dolphin-emu.sh").write_text('exec flatpak run org.DolphinEmu.dolphin-emu "$@"')
    current = ["a" * 64]
    def flat(command, *args, **kwargs):
      if command == "remote-ls":
        return "" if current[0].startswith("b") else "org.DolphinEmu.dolphin-emu\tx86_64\tstable\t2"
      if command == "info":
        return "flathub" if "--show-origin" in args else current[0]
      if command == "remote-info":
        return "b" * 64 if "--show-commit" in args else "Subject: Test"
      self.assertEqual(command, "update")
      self.assertEqual(args[-1], REF)
      self.assertIn("--no-deps", args)
      current[0] = args[-2].split("=")[1]
    with patch.object(inv, "flat", side_effect=flat), patch.object(inv, "package_list", return_value=[
        ("--user", REF.split("/")[1], REF, "1", "flathub")]):
      row = await self.check()
      result = await self.act("install", row)
      self.assertEqual(current, ["b" * 64])
      self.assertTrue(result["rows"][0]["restore"])
      result = await self.act("restore", result["rows"][0])
      self.assertFalse(result["error"])
      self.assertEqual(current, ["a" * 64])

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
    log.write_text("RPCS3 v0.0.44-20000-abcdef123")
    self.zip = IMAGE
    def response(url):
      if url == feeds.RPC_FEED:
        return dict(latest_build=dict(version="0.0.44-20100", pr=33, datetime="2026-01-01",
          linux=dict(download="https://github.com/" + feeds.RPC + "/releases/download/build-a/example.AppImage",
                     checksum=sha(IMAGE), size=len(IMAGE))))
      if "/commits/" in url:
        return {"sha": "a" * 40}
      return {"assets": [{"digest": "sha256:" + sha(OLD)}]}
    self.feed.side_effect = response
    row = await self.check()
    result = await self.act("install", row)
    self.assertFalse(result["error"])
    self.assertEqual(exe.read_bytes(), IMAGE)
    result = await self.act("restore", result["rows"][0])
    self.assertFalse(result["error"])
    self.assertEqual(exe.read_bytes(), OLD)
    self.assertEqual(result["history"][0]["version"], "0.0.44-20000")
