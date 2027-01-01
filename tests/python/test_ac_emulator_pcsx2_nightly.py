import hashlib
import unittest
from importlib import import_module
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import HTTPError

import _test_support  # noqa: F401


feeds = import_module("backend.ac-emulator-releases")
repo = "PCSX2/pcsx2"
releases = feeds.GITHUB + repo + "/releases"
latest_url = releases + "/latest"
recent_url = releases + "?per_page=24"


def release(tag, data, day, *, prerelease=False):
  name = f"pcsx2-{tag}-linux-appimage-x64-Qt.AppImage"
  return {
    "tag_name": tag,
    "draft": False,
    "prerelease": prerelease,
    "published_at": f"2026-09-{day:02d}T12:00:00Z",
    "assets": [{
      "name": name,
      "digest": "sha256:" + hashlib.sha256(data).hexdigest(),
      "size": len(data),
      "browser_download_url": f"https://github.com/{repo}/releases/download/{tag}/{name}",
    }],
  }


class PCSX2NightlyTests(unittest.TestCase):
  def setUp(self):
    self.folder = Path(self.enterContext(TemporaryDirectory()))
    self.stable = release("v2.8.2", b"stable-new", 4)
    self.older_nightly = release("v2.9.200", b"nightly-old", 5, prerelease=True)
    self.nightly = release("v2.9.282", b"nightly-new", 6, prerelease=True)
    self.lookups = {
      latest_url: self.stable,
      recent_url: [self.nightly],
      releases + "/tags/v2.9.200": self.older_nightly,
    }

    def read(url):
      if url not in self.lookups:
        raise HTTPError(url, 404, "fixture", None, None)
      return self.lookups[url]

    self.read = self.enterContext(patch.object(feeds, "read_json", side_effect=read))

  def check(self, data, *, filename="pcsx2-Qt.AppImage", previous=None, nightly=False):
    path = self.folder / filename
    path.write_bytes(data)
    item = feeds.inv.Install("PCSX2", path, "appimage")
    self.item = item
    return feeds.check(item, self.folder, previous, {}, nightly=nightly)

  def test_exact_filename_recovers_a_verified_old_nightly_and_requires_opt_in(self):
    filename = self.older_nightly["assets"][0]["name"]
    with self.assertRaisesRegex(feeds.Unavailable, "^disabled$"):
      self.check(b"nightly-old", filename=filename)
    self.assertEqual((self.item.channel, self.item.version), ("nightly", "v2.9.200"))
    self.assertNotIn(recent_url, [call.args[0] for call in self.read.call_args_list])

    offer = self.check(b"nightly-old", filename=filename, nightly=True)
    self.assertEqual((offer["channel"], offer["version"]), ("nightly", "v2.9.282"))
    self.assertEqual(offer["fromDigest"], hashlib.sha256(b"nightly-old").hexdigest())
    self.assertEqual(offer["build"], hashlib.sha256(b"nightly-new").hexdigest())

  def test_a_current_stable_copy_needs_only_the_stable_feed_even_with_nightlies_enabled(self):
    self.assertIsNone(self.check(b"stable-new", nightly=True))
    self.read.assert_called_once_with(latest_url)
    self.assertEqual((self.item.channel, self.item.version), ("stable", "v2.8.2"))

  def test_renamed_older_stable_uses_previous_stable_tag_when_feed_has_only_nightlies(self):
    self.lookups[releases + "/tags/v2.8.1"] = release("v2.8.1", b"stable-old", 3)
    offer = self.check(b"stable-old", nightly=True)
    self.assertEqual((self.item.channel, self.item.version), ("stable", "v2.8.1"))
    self.assertEqual((offer["channel"], offer["version"]), ("stable", "v2.8.2"))

  def test_filename_hint_never_verifies_different_bytes(self):
    filename = self.older_nightly["assets"][0]["name"]
    with self.assertRaisesRegex(feeds.Unavailable, "^unverified$"):
      self.check(b"unknown", filename=filename, nightly=True)
    self.assertEqual((self.item.channel, self.item.version), ("", ""))
    self.assertIn(releases + "/tags/v2.9.200", [call.args[0] for call in self.read.call_args_list])

  def test_trusted_backup_retains_nightly_channel_for_generic_executable_name(self):
    old_digest = hashlib.sha256(b"nightly-old").hexdigest()
    previous = {"identity": old_digest, "version": "v2.9.200", "channel": "nightly",
                "published": self.older_nightly["published_at"]}
    offer = self.check(b"nightly-old", previous=previous, nightly=True)
    self.assertEqual((offer["channel"], offer["version"]), ("nightly", "v2.9.282"))
    self.assertEqual([call.args[0] for call in self.read.call_args_list], [latest_url, recent_url])

    self.read.reset_mock()
    del previous["channel"]
    offer = self.check(b"nightly-old", previous=previous, nightly=True)
    self.assertEqual((offer["channel"], offer["version"]), ("nightly", "v2.9.282"))
    self.assertIn(releases + "/tags/v2.9.200", [call.args[0] for call in self.read.call_args_list])

  def test_recent_nightly_can_verify_renamed_appimage_without_matching_stable_feed(self):
    self.lookups[recent_url] = [self.stable, self.nightly, self.older_nightly]
    offer = self.check(b"nightly-old", nightly=True)
    self.assertEqual((offer["channel"], offer["version"]), ("nightly", "v2.9.282"))

  def test_unverified_nightly_assets_are_never_offered(self):
    filename = self.older_nightly["assets"][0]["name"]
    self.nightly["assets"][0].pop("digest")
    with self.assertRaisesRegex(feeds.Unavailable, "^unverified$"):
      self.check(b"nightly-old", filename=filename, nightly=True)

  def test_official_nightly_must_be_newer_even_if_published_later(self):
    self.lookups[recent_url] = [release("v2.9.199", b"nightly-older", 6, prerelease=True)]
    filename = self.older_nightly["assets"][0]["name"]
    self.assertIsNone(self.check(b"nightly-old", filename=filename, nightly=True))
