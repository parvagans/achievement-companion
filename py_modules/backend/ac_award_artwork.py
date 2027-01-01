"""Small on-demand image fallback for public achievement art in the Deck UI."""
import base64
import re
from concurrent.futures import Future
from threading import BoundedSemaphore, Lock
from time import monotonic
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, HTTPSHandler, Request, build_opener

from .tls import get_backend_http_ssl_context

# Only public CDN origins. No credentials, account lookup, URL parameters or redirects.
_STEAM = ("media.steampowered.com", "cdn.akamai.steamstatic.com", "cdn.fastly.steamstatic.com",
          "community.fastly.steamstatic.com", "community.akamai.steamstatic.com", "cdn.cloudflare.steamstatic.com",
          "steamcdn-a.akamaihd.net", "steamcommunity-a.akamaihd.net")
_PSN = ("image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com")
_XBOX = ("images-eds-ssl.xboxlive.com", "images-eds.xboxlive.com", "images.xboxlive.com",
         "image-ssl.xboxlive.com", "image.xboxlive.com", "xboximages-eds-ssl.xboxlive.com",
         "store-images.s-microsoft.com", "assets.xboxservices.com")
_RA = ("i.retroachievements.org", "media.retroachievements.org")
_GOG = ("images.gog-statics.com", "images.gog.com")
_HOSTS = {"steam": _STEAM, "retroachievements": _RA, "ra": _RA, "gog": _GOG,
          "psn": _PSN, "rpcs3": _PSN, "shadps4": _PSN, "xenia": _XBOX, "xbox-network": _XBOX}
_LIMIT = 128 * 1024
_lock = Lock()
_capacity = BoundedSemaphore(4)
_cache: dict[str, tuple[float, str | None]] = {}
_pending: dict[str, Future] = {}


class _NoRedirect(HTTPRedirectHandler):
  def redirect_request(self, req, fp, code, msg, headers, newurl):
    return None


def _source(provider: str, url: str) -> str | None:
  if (not isinstance(url, str) or not isinstance(provider, str) or len(url) > 2048
      or not re.fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9._~%/!()+,@=-]+", url)):
    return None
  parsed = urlsplit(url)
  if parsed.hostname not in _HOSTS.get(provider, ()) or ".." in parsed.path:
    return None
  if provider == "steam":
    match = re.fullmatch(r"/(?:steamcommunity/public/images|images)/apps/([1-9]\d{0,9})/([a-zA-Z0-9_-]{1,160}\.(?:png|jpe?g|webp))", parsed.path)
    if not match:
      return None
    return "https://media.steampowered.com/steamcommunity/public/images/apps/" + "/".join(match.groups())
  if provider in ("retroachievements", "ra"):
    match = re.fullmatch(r"/Badge/([0-9]{1,12})(?:_lock)?\.png", parsed.path)
    return "https://i.retroachievements.org/Badge/" + match[1] + ".png" if match else None
  return url


def _download(url: str) -> str | None:
  opener = build_opener(_NoRedirect(), HTTPSHandler(context=get_backend_http_ssl_context()))
  request = Request(url, headers={"Accept": "image/png,image/jpeg,image/webp", "User-Agent": "AchievementCompanionDecky"})
  with opener.open(request, timeout=4) as response:
    if response.status != 200 or response.geturl() != url:
      return None
    data = response.read(_LIMIT + 1)
  if not 24 <= len(data) <= _LIMIT:
    return None
  if data.startswith(b"\x89PNG\r\n\x1a\n") and data[12:16] == b"IHDR":
    if not all(0 < int.from_bytes(data[i:i+4], "big") <= 1024 for i in (16,20)):
      return None
    kind = "png"
  elif data.startswith(b"\xff\xd8\xff") and data.endswith(b"\xff\xd9"):
    kind = "jpeg"
  elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
    kind = "webp"
  else:
    return None
  return "data:image/" + kind + ";base64," + base64.b64encode(data).decode("ascii")


def award_artwork(provider: str, url: str) -> str | None:
  source = _source(provider, url)
  if not source:
    return None
  with _lock:
    hit = _cache.get(source)
    if hit and hit[0] > monotonic():
      return hit[1]
    work = _pending.get(source)
    leader = work is None
    if leader:
      work = _pending[source] = Future()
  if not leader:
    try:
      return work.result(timeout=12)
    except TimeoutError:
      return None
  result = None
  try:
    if _capacity.acquire(timeout=4):
      try:
        result = _download(source)
      finally:
        _capacity.release()
  except (OSError, ValueError, TimeoutError):
    pass
  finally:
    with _lock:
      if len(_cache) >= 96:
        _cache.pop(next(iter(_cache)))
      _cache[source] = (monotonic() + (3600 if result else 90), result)
      _pending.pop(source, None)
    work.set_result(result)
  return result
