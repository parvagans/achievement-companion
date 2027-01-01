import base64
import io
import unittest
from unittest.mock import patch

import _test_support  # noqa: F401

from backend import ac_award_artwork as artwork


class AwardArtworkTests(unittest.TestCase):
  def test_provider_sources_are_scoped_to_public_images(self):
    badge = "https://i.retroachievements.org/Badge/00123.png"
    self.assertEqual(artwork._source("retroachievements", badge), badge)
    self.assertEqual(artwork._source("retroachievements", badge.replace(".png", "_lock.png")), badge)
    for url in (badge + "?token=1", badge.replace(".org", ".org.example"), "http://127.0.0.1/a",
                "https://i.retroachievements.org/%2f..%2fpasswd", "file:///tmp/badge.png"):
      self.assertIsNone(artwork._source("retroachievements", url))
    self.assertIsNone(artwork._source("psn", badge))

  def test_raster_is_encoded_once_and_cache_reused(self):
    image = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2cAAAAASUVORK5CYII=")
    url = "https://image.playstation.com/example.png"

    class Response(io.BytesIO):
      status = 200

      def geturl(self):
        return url

    with (patch.object(artwork, "_cache", {}),
          patch.object(artwork, "build_opener") as opener):
      opener.return_value.open.return_value = Response(image)
      first = artwork.award_artwork("psn", url)
      self.assertEqual(first, "data:image/png;base64," + base64.b64encode(image).decode())
      self.assertEqual(artwork.award_artwork("psn", url), first)
      opener.return_value.open.assert_called_once()

  def test_rejects_non_raster_body(self):
    url = "https://images.gog-statics.com/example.png"

    class Response(io.BytesIO):
      status = 200

      def geturl(self):
        return url

    with patch.object(artwork, "build_opener") as opener:
      opener.return_value.open.return_value = Response(b"<svg xmlns='http://www.w3.org/2000/svg'/>")
      self.assertIsNone(artwork._download(url))
