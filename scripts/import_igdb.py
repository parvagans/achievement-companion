"""Optional maintainer import. Players never connect to Twitch or receive credentials."""
import base64
import gzip
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

CATALOG = Path(__file__).resolve().parents[1] / "src/platform/decky/decky-game-info-catalog-data.ts"


def post(url, body, headers):
    with urlopen(Request(url, data=body.encode(), headers=headers), timeout=45) as response:
        return json.load(response)


def import_games(catalog, client, token):
    headers = {"Client-ID": client, "Authorization": "Bearer " + token, "Content-Type": "text/plain"}
    slugs = sorted(set(catalog["igdb"].values()))
    texts = {}
    for start in range(0, len(slugs), 100):
        batch = slugs[start:start + 100]
        if not all(re.fullmatch("[a-z0-9][a-z0-9-]{0,179}", slug) for slug in batch):
            raise ValueError("Invalid game slug")
        body = "fields slug,summary,storyline; where slug = (" + ",".join(map(json.dumps, batch)) + "); limit 100;"
        for row in post("https://api.igdb.com/v4/games", body, headers):
            slug = row["slug"]
            if slug in batch and (row.get("summary") or row.get("storyline")):
                texts[slug] = [row.get(k, "").strip() for k in ("summary", "storyline")]
        time.sleep(0.3)
    if not texts:
        raise ValueError("No matching descriptions returned")
    catalog["descriptions"] = texts


if __name__ == "__main__":
    client = os.environ["IGDB_CLIENT_ID"]
    secret = os.environ["IGDB_CLIENT_SECRET"]
    auth = post("https://id.twitch.tv/oauth2/token", urlencode(dict(
        client_id=client, client_secret=secret, grant_type="client_credentials")), {})
    prefix, data, suffix = CATALOG.read_text(encoding="utf-8").split('"')
    catalog = json.loads(gzip.decompress(base64.b64decode(data)))
    import_games(catalog, client, auth["access_token"])
    raw = json.dumps(catalog, separators=(",", ":"), ensure_ascii=False).encode()
    payload = base64.b64encode(gzip.compress(raw, mtime=0)).decode()
    staged = CATALOG.with_suffix(".tmp")
    staged.write_text(prefix + '"' + payload + '"' + suffix, encoding="utf-8")
    staged.replace(CATALOG)
    print("Imported", len(catalog["descriptions"]), "IGDB descriptions")
