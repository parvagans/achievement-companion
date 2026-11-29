from __future__ import annotations

import json
import os
import stat
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import _test_support  # noqa: F401
from backend import optical_device, ra_hash


VALID_HASH = "0123456789abcdef0123456789abcdef"


class RetroAchievementsHashTests(unittest.TestCase):
  def setUp(self) -> None:
    ra_hash._HASH_CACHE.clear()

  def test_native_result_is_validated(self) -> None:
    with patch.object(ra_hash.subprocess, "run", return_value=subprocess.CompletedProcess(
      args=[], returncode=0, stdout=json.dumps({"status": "resolved", "hash": VALID_HASH, "consoleId": 18, "method": "rcheevos"}), stderr="",
    )) as run:
      self.assertEqual(ra_hash._native_hash(Path("game.nds"), 18), ("resolved", VALID_HASH))
      self.assertEqual(run.call_args.args[0][1:], ["18", "game.nds"])
      self.assertFalse(run.call_args.kwargs["shell"] if "shell" in run.call_args.kwargs else False)

  def test_native_media_reader_diagnostics_are_path_redacted(self) -> None:
    response = {"status": "unavailable", "reason": "container-reader-invalid", "mediaReader": "nintendo-disc", "mediaReaderStatus": "invalid"}
    reader_info: dict[str, str] = {}
    with patch.object(ra_hash.subprocess, "run", return_value=subprocess.CompletedProcess([], 0, json.dumps(response), "/private/game.rvz")):
      self.assertEqual(ra_hash._native_hash(Path("game.rvz"), 16, reader_info=reader_info), ("skipped", "container-reader-invalid"))
    self.assertEqual(reader_info, {"mediaReader": "nintendo-disc", "mediaReaderStatus": "invalid"})


  def test_native_errors_are_distinct(self) -> None:
    examples = [
      (FileNotFoundError(), "native-helper-missing"),
      (PermissionError(), "native-helper-not-executable"),
      (subprocess.TimeoutExpired("helper", 120), "native-helper-timeout"),
    ]
    for exception, reason in examples:
      with self.subTest(reason=reason), patch.object(ra_hash.subprocess, "run", side_effect=exception):
        self.assertEqual(ra_hash._native_hash(Path("game.nds"), 18), ("error", reason))

  def test_malformed_and_nonzero_helper_results(self) -> None:
    for stdout, code, expected in [
      ("invalid", 0, "native-helper-malformed-response"),
      (json.dumps({"status": "resolved", "hash": VALID_HASH, "consoleId": 21, "method": "rcheevos"}), 0, "native-helper-malformed-response"),
      ("", 1, "native-helper-exited"),
      (json.dumps({"status": "error", "reason": "rom-unreadable"}), 1, "rom-unreadable"),
    ]:
      with self.subTest(stdout=stdout), patch.object(ra_hash.subprocess, "run", return_value=subprocess.CompletedProcess([], code, stdout, "")):
        self.assertEqual(ra_hash._native_hash(Path("game.nds"), 18), ("error", expected))

  def test_cache_uses_file_identity_and_console_not_title(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      rom_path = Path(temp_dir) / "game.nds"
      rom_path.write_bytes(b"first")
      discovery = {"appId": "123", "romPath": rom_path, "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", return_value=("resolved", VALID_HASH),
      ) as native:
        first = ra_hash.load_steam_shortcut_rom_hash("123", 18)
        second = ra_hash.load_steam_shortcut_rom_hash("456", 18)
        self.assertEqual(first["romHash"], second["romHash"])
        self.assertEqual(native.call_count, 1)
        rom_path.write_bytes(b"changed size")
        ra_hash.load_steam_shortcut_rom_hash("123", 18)
        current = rom_path.stat()
        os.utime(rom_path, ns=(current.st_atime_ns, current.st_mtime_ns + 1_000_000_000))
        ra_hash.load_steam_shortcut_rom_hash("123", 18)
        ra_hash.load_steam_shortcut_rom_hash("123", 21)
        self.assertEqual(native.call_count, 4)

  def test_large_disc_has_no_size_limit(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      rom_path = Path(temp_dir) / "game.iso"
      with rom_path.open("wb") as file:
        file.truncate(513 * 1024 * 1024)
      discovery = {"appId": "123", "romPath": rom_path, "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", return_value=("resolved", VALID_HASH),
      ) as native:
        result = ra_hash.load_steam_shortcut_rom_hash("123", 21)
      self.assertEqual(result["romHashStatus"], "resolved")
      native.assert_called_once()

  def test_unavailable_path_and_failed_hash_are_not_cached(self) -> None:
    discovery = {"appId": "123", "romPath": None, "shortcutRomPathDetected": False, "reason": "rom-path-unavailable"}
    with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery):
      result = ra_hash.load_steam_shortcut_rom_hash("123", 18)
      self.assertEqual(result["romHashStatus"], "skipped")
    with tempfile.TemporaryDirectory() as temp_dir:
      rom_path = Path(temp_dir) / "game.nds"
      rom_path.write_bytes(b"fixture")
      discovery = {"appId": "123", "romPath": rom_path, "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", return_value=("skipped", "unsupported-format"),
      ) as native:
        ra_hash.load_steam_shortcut_rom_hash("123", 18)
        ra_hash.load_steam_shortcut_rom_hash("123", 18)
        self.assertEqual(native.call_count, 2)

  def test_single_member_nes_zip_reaches_rcheevos_with_member_suffix(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      archive_path = Path(temp_dir) / "Tetris.zip"
      with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr("README.txt", "notes")
        archive.writestr("Tetris.nes", b"NES\x1a" + bytes(32))
      discovery = {"appId": "123", "romCandidates": [{"path": archive_path, "source": "exe"}], "shortcutRomPathDetected": True}
      def inspect(path: Path, _console_id: int, **_kwargs: object) -> tuple[str, str]:
        self.assertEqual(path.suffix, ".nes")
        self.assertEqual(path.read_bytes()[:4], b"NES\x1a")
        return "resolved", VALID_HASH
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", side_effect=inspect,
      ) as native:
        result = ra_hash.load_steam_shortcut_rom_hash("123", 7)
      self.assertEqual(result["romHash"], VALID_HASH)
      self.assertEqual(result["archiveMemberExtension"], ".nes")
      self.assertEqual(result["candidateResults"][0]["mediaReader"], "zip-member")
      self.assertEqual(result["candidateResults"][0]["mediaReaderStatus"], "ready")
      native.assert_called_once()

  def test_multiple_candidates_choose_one_valid_hash_and_fail_closed_on_distinct_hashes(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      first = Path(temp_dir) / "notes.hex"
      second = Path(temp_dir) / "game.nes"
      first.write_bytes(b"notes")
      second.write_bytes(b"game")
      discovery = {"appId": "123", "romCandidates": [
        {"path": first, "source": "launchoptions"}, {"path": second, "source": "launchoptions"},
      ], "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", side_effect=[("skipped", "invalid-file"), ("resolved", VALID_HASH)],
      ):
        result = ra_hash.load_steam_shortcut_rom_hash("123", 7)
      self.assertEqual(result["romHash"], VALID_HASH)
      self.assertEqual(result["candidateExtension"], ".nes")
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", side_effect=[("resolved", VALID_HASH), ("resolved", "abcdef0123456789abcdef0123456789")],
      ):
        result = ra_hash.load_steam_shortcut_rom_hash("123", 8)
      self.assertEqual(result["romHashStatus"], "ambiguous")
      self.assertNotIn("romHash", result)

  def test_ambiguous_archive_is_not_hashed(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      archive_path = Path(temp_dir) / "games.zip"
      with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr("one.nes", b"one")
        archive.writestr("two.nes", b"two")
      discovery = {"appId": "123", "romCandidates": [{"path": archive_path, "source": "exe"}], "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash",
      ) as native:
        result = ra_hash.load_steam_shortcut_rom_hash("123", 7)
      self.assertEqual(result["hashResolverSkippedReason"], "archive-ambiguous")
      native.assert_not_called()

  def test_oversize_archive_member_is_rejected_before_extraction(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      archive_path = Path(temp_dir) / "oversize.zip"
      with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr("game.nes", b"fixture")
      with patch.object(ra_hash, "_MAX_ARCHIVE_MEMBER_BYTES", 4), patch.object(ra_hash, "_native_hash") as native:
        result = ra_hash._hash_candidate(archive_path, 7, helper_path=Path("helper"), deadline=ra_hash.time.monotonic() + 10)
      self.assertEqual(result[:2], ("skipped", "archive-member-too-large"))
      native.assert_not_called()

  def test_gdi_descriptor_hash_is_not_cached_when_tracks_can_change(self) -> None:
    with tempfile.TemporaryDirectory() as temp_dir:
      descriptor = Path(temp_dir) / "disc.gdi"
      descriptor.write_text("track metadata", encoding="utf-8")
      discovery = {"appId": "123", "romPath": descriptor, "shortcutRomPathDetected": True}
      with patch.object(ra_hash, "load_steam_shortcut_rom_path", return_value=discovery), patch.object(
        ra_hash, "_native_hash", return_value=("resolved", VALID_HASH),
      ) as native:
        ra_hash.load_steam_shortcut_rom_hash("123", 40)
        ra_hash.load_steam_shortcut_rom_hash("123", 40)
      self.assertEqual(native.call_count, 2)


class Pcsx2OpticalHashTests(unittest.TestCase):
  def test_explicit_pcsx2_optical_targets_only(self) -> None:
    examples = (
      ('"/usr/bin/pcsx2"', "/dev/sr0", "/dev/sr0"),
      ('"/home/deck/Applications/PCSX2-Qt.AppImage"', '-nogui -disc "/dev/sr12"', "/dev/sr12"),
      ('/usr/bin/flatpak', "run net.pcsx2.PCSX2 -batch -- /dev/sr0", "/dev/sr0"),
      ('/usr/bin/pcsx2-qt', "-disc /dev/sr0 -fullscreen", "/dev/sr0"),
      ('/usr/bin/pcsx2-qt', "-disc /dev/cdrom -fullscreen", "/dev/cdrom"),
      ('/usr/bin/pcsx2', "/dev/dvd", "/dev/dvd"),
      ('/usr/bin/flatpak', "run net.pcsx2.PCSX2 -disc /dev/disk/by-id/usb-Optical_123", "/dev/disk/by-id/usb-Optical_123"),
      ('/usr/bin/pcsx2', "/dev/disk/by-path/..", None),
      ('/usr/bin/pcsx2', "/dev/disk/by-id/a/../../sda", None),
      ('/usr/bin/pcsx2-qt', "-- -disc /dev/sr0", None),
      ('/usr/bin/pcsx2', "-disc -batch /dev/sr0", None),
      ('/usr/bin/rpcs3', "/dev/sr0", None),
      ('/usr/bin/pcsx2', "/dev/sda", None),
      ('/usr/bin/pcsx2', "/home/deck/game.iso", None),
      ('/usr/bin/pcsx2', "/dev/sr0 /dev/sr1", None),
      ('/usr/bin/pcsx2', "-elf /home/deck/game.elf /dev/sr0", None),
    )
    for exe, options, expected in examples:
      with self.subTest(exe=exe, options=options), patch.object(
        ra_hash, "load_steam_account_shortcut", return_value={"exe": exe, "LaunchOptions": options},
      ), patch.object(ra_hash, "open_optical_device") as open_device:
        self.assertEqual(ra_hash.get_pcsx2_optical_shortcut_target("2493414760", "76561197960265729"), expected)
        if expected is None:
          self.assertIsNone(ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729"))
        open_device.assert_not_called()

  def test_each_probe_hashes_the_current_descriptor_and_closes_it(self) -> None:
    shortcut = {"exe": "/usr/bin/pcsx2", "LaunchOptions": "/dev/sr0"}
    digest_other = VALID_HASH[::-1]
    with tempfile.TemporaryDirectory() as directory:
      media = Path(directory) / "disc"
      media.write_bytes(b"synthetic data")
      descriptors = []
      def open_disc(_target: Path) -> int:
        descriptor = os.open(media, os.O_RDONLY)
        descriptors.append(descriptor)
        return descriptor
      with patch.object(ra_hash, "load_steam_account_shortcut", return_value=shortcut), patch.object(
        ra_hash, "open_optical_device", side_effect=open_disc,
      ), patch.object(ra_hash, "_native_hash", side_effect=[("resolved", VALID_HASH), ("resolved", digest_other)]) as native:
        first = ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729")
        second = ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729")
      self.assertEqual(first, {"status": "resolved", "romHash": VALID_HASH, "consoleId": 21})
      self.assertEqual(second, {"status": "resolved", "romHash": digest_other, "consoleId": 21})
      self.assertEqual(native.call_count, 2)
      for call, descriptor in zip(native.call_args_list, descriptors):
        self.assertEqual(call.args[0].as_posix(), f"/proc/self/fd/{descriptor}")
        self.assertEqual(call.kwargs["optical_fd"], descriptor)
        with self.assertRaises(OSError):
          os.fstat(descriptor)

  def test_alias_must_resolve_to_a_canonical_linux_optical_node(self) -> None:
    alias = Path("/dev/cdrom")
    symlink = SimpleNamespace(st_mode=stat.S_IFLNK)
    with (patch.object(optical_device.sys, "platform", "linux"),
          patch.object(Path, "lstat", return_value=symlink),
          patch.object(Path, "resolve", return_value=Path("/dev/sr2")) as resolve):
      self.assertEqual(optical_device.resolve_optical_device_target(alias), Path("/dev/sr2"))
      resolve.assert_called_once_with(strict=True)
      for unsafe in (Path("/dev/sda"), Path("/home/deck/file.iso")):
        resolve.return_value = unsafe
        with self.assertRaises(ValueError):
          optical_device.resolve_optical_device_target(alias)
    with (patch.object(optical_device.sys, "platform", "linux"),
          patch.object(Path, "lstat", return_value=SimpleNamespace(st_mode=stat.S_IFREG)),
          patch.object(Path, "resolve") as resolve,
          self.assertRaises(ValueError)):
      optical_device.resolve_optical_device_target(alias)
      resolve.assert_not_called()

  def test_open_uses_canonical_device_and_discards_a_redirected_alias(self) -> None:
    shortcut = {"exe": "/usr/bin/pcsx2", "LaunchOptions": "/dev/disk/by-path/usb-dvd"}
    for second in (Path("/dev/sr2"), Path("/dev/sr3")):
      with self.subTest(second=second), tempfile.TemporaryDirectory() as directory:
        media = Path(directory) / "disc"
        media.touch()
        descriptor = os.open(media, os.O_RDONLY)
        with (patch.object(ra_hash, "load_steam_account_shortcut", return_value=shortcut),
              patch.object(ra_hash, "resolve_optical_device_target", side_effect=(Path("/dev/sr2"), second)),
              patch.object(ra_hash, "open_optical_device", return_value=descriptor) as opened,
              patch.object(ra_hash, "_native_hash", return_value=("resolved", VALID_HASH))):
          result = ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729")
          opened.assert_called_once_with(Path("/dev/sr2"))
        with self.assertRaises(OSError):
          os.fstat(descriptor)
        self.assertEqual(result, {"status": "resolved", "romHash": VALID_HASH, "consoleId": 21}
                         if second == Path("/dev/sr2") else {"status": "unavailable", "reason": "drive-changed"})

  def test_shortcut_edit_during_hash_rejects_the_result(self) -> None:
    shortcut = {"exe": "/usr/bin/pcsx2", "LaunchOptions": "/dev/sr0"}
    with tempfile.TemporaryDirectory() as directory:
      media = Path(directory) / "disc"
      media.write_bytes(b"synthetic data")
      descriptor = os.open(media, os.O_RDONLY)
      with patch.object(ra_hash, "load_steam_account_shortcut", side_effect=[shortcut, None]), patch.object(
        ra_hash, "open_optical_device", return_value=descriptor,
      ), patch.object(ra_hash, "_native_hash", return_value=("resolved", VALID_HASH)):
        result = ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729")
    self.assertEqual(result, {"status": "unavailable", "reason": "shortcut-changed"})

  def test_invalid_device_cannot_reach_native_helper(self) -> None:
    shortcut = {"exe": "/usr/bin/pcsx2", "LaunchOptions": "/dev/sr0"}
    with patch.object(ra_hash, "load_steam_account_shortcut", return_value=shortcut), patch.object(
      ra_hash, "open_optical_device", side_effect=ValueError("Not an optical device"),
    ), patch.object(ra_hash, "_native_hash") as native:
      result = ra_hash.load_pcsx2_shortcut_disc_hash("2493414760", "76561197960265729")
    self.assertEqual(result, {"status": "unavailable", "reason": "invalid-optical-device"})
    native.assert_not_called()


if __name__ == "__main__":
  unittest.main()
