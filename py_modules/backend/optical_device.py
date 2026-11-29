from __future__ import annotations

import errno
import os
import re
import stat
import sys
from pathlib import Path


_OPTICAL_DEVICE_PATH = re.compile(r"/dev/sr[0-9]{1,4}\Z")
_OPTICAL_DEVICE_ALIAS = re.compile(
  r"/dev/(?:(?:cdrom|cdrw|dvd|dvdrw)[0-9]{0,4}|disk/by-(?:id|path)/[a-zA-Z0-9._:+-]{1,255})\Z",
)
_LINUX_SCSI_CDROM_MAJOR = 11


def optical_device_path(target: str) -> Path | None:
  """Recognize only the canonical Linux SCSI optical drive shortcut target."""
  return Path(target) if _OPTICAL_DEVICE_PATH.fullmatch(target) else None


def optical_device_target(target: str) -> Path | None:
  """Recognize canonical optical targets and common Linux device aliases."""
  direct = optical_device_path(target)
  if direct is not None:
    return direct
  if _OPTICAL_DEVICE_ALIAS.fullmatch(target) and target.rsplit("/", 1)[-1] not in (".", ".."):
    return Path(target)
  return None


def resolve_optical_device_target(path: Path) -> Path:
  """Resolve a device alias before the canonical device's no-follow open."""
  if optical_device_path(path.as_posix()) == path:
    return path
  if sys.platform != "linux" or optical_device_target(path.as_posix()) != path:
    raise ValueError("Expected a Linux optical drive target.")
  try:
    if not stat.S_ISLNK(path.lstat().st_mode):
      raise ValueError("Expected an optical drive symlink.")
    canonical = path.resolve(strict=True)
  except RuntimeError as error:
    raise ValueError("Invalid optical drive symlink.") from error
  if optical_device_path(canonical.as_posix()) != canonical:
    raise ValueError("Optical alias does not lead to a Linux optical drive.")
  return canonical


def optical_open_failure(error: OSError) -> str:
  return {
    getattr(errno, "ENOMEDIUM", -1): "disc-empty",
    errno.ENOENT: "drive-not-found",
    errno.EACCES: "drive-access-denied",
    errno.EPERM: "drive-access-denied",
    errno.EBUSY: "drive-busy",
  }.get(error.errno, "drive-unreadable")


def open_optical_device(path: Path) -> int:
  """Open a verified Linux optical drive read-only, without following aliases."""
  if sys.platform != "linux" or optical_device_path(path.as_posix()) != path:
    raise ValueError("Expected a Linux optical drive.")
  # Check before and after opening. The no-follow and nonblocking flags
  # guard against redirection and FIFOs if the node changes.
  before = path.stat(follow_symlinks=False)
  if not stat.S_ISBLK(before.st_mode) or os.major(before.st_rdev) != _LINUX_SCSI_CDROM_MAJOR:
    raise ValueError("Expected an optical block device.")
  descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
  try:
    after = os.fstat(descriptor)
    if (not stat.S_ISBLK(after.st_mode)
        or (after.st_dev, after.st_ino, after.st_rdev) != (before.st_dev, before.st_ino, before.st_rdev)):
      raise ValueError("Optical device changed before reading.")
    return descriptor
  except BaseException:
    os.close(descriptor)
    raise
