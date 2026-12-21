"""Merge CC0 platform matches and a consistent five-language snapshot into the working tree."""
import argparse
import base64
import gzip
import json
from pathlib import Path
import re
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]
DECKY = ROOT / "src/platform/decky"
TARGET = DECKY / "decky-game-info-catalog-data.ts"
SYSTEMS = json.loads(Path(__file__).with_name("game_info_platforms.json").read_text(encoding="utf8"))


def load_pack(folder, lang):
    return json.loads(gzip.decompress((folder / f"{lang}.gz").read_bytes()))


def merge(cache, stage):
    source = TARGET.read_text(encoding="utf8")
    encoded = source.split('"')[1]
    data = json.loads(gzip.decompress(base64.b64decode(encoded)))
    by_system = defaultdict(dict)
    categorized = defaultdict(set)
    # P400 also covers software and hardware. Exclude verified non-game records.
    excluded = set("Q1046812 Q1196211 Q1314490 Q1323830 Q15628543 Q1683365 Q1936867 Q306572 Q56473777 Q5831849 Q7928001 Q8040725".split())
    for file in sorted(cache.glob("titles-Q*.json")):
        for record in json.loads(file.read_text(encoding="utf8")):
            key = record["system"].split("/")[-1]
            q = record["game"].split("/")[-1]
            if file.stem.endswith("-category"):
                categorized[key].add(q)
            by_system[key][q] = [record["title"], q]
    for key in [s for values in SYSTEMS.values() for s in values]:
        file = cache / (key + ".json")
        if not file.exists():
            continue
        for r in json.loads(file.read_text(encoding="utf8")):
            q = r["game"].split("/")[-1]
            if r.get("page", "").endswith(("_(series)", "_(video_game_series)", "_(franchise)")):
                excluded.add(q)
            row = [r["title"], q, r.get("year", "")[:4], r.get("developer", ""), r.get("publisher", ""), r.get("category", "")]
            while not row[-1]:
                row.pop()
            by_system[key][q] = row
    for name, keys in SYSTEMS.items():
        rows = {r[1]: r for r in data["platforms"].get(name, [])}
        for key in keys:
            for q,row in by_system[key].items():
                if re.fullmatch("Q[1-9][0-9]*", q) and (q not in rows or len(row) > len(rows[q])):
                    rows[q] = row
        # A series and a game often share a name. Keep the specific release only
        # when the console category uniquely confirms it. Never guess between ports.
        category = set().union(*(categorized[key] for key in keys))
        confirmed = defaultdict(set)
        for q in category & rows.keys():
            confirmed[rows[q][0].casefold()].add(q)
        for q, record in list(rows.items()):
            verified = confirmed[record[0].casefold()]
            if len(verified) == 1 and q not in verified and len(record) == 2:
                del rows[q]
        # The series record is not a game. Cross-platform credits on the 1991
        # release include unrelated ports, so leave those to the provider.
        for q in excluded:
            rows.pop(q, None)
        if "Q37123" in rows:
            rows["Q37123"] = rows["Q37123"][:3]
        if rows:
            data["platforms"][name] = sorted(rows.values())
        else:
            print("No platform records:",name)
    # Verified base set at https://retroachievements.org/game/190
    data["ids"]["ra"]["190"] = ["Q854487", "Super_Mario_Galaxy_2"]
    data["ids"]["ra"]["28275"] = ["Q678394", "Final_Fantasy_XI"]
    data["platforms"]["Standalone"] = [["Final Fantasy XI","Q678394"]]
    target = DECKY / "game-info-packs"
    keys = {r[1] for rows in data["platforms"].values() for r in rows}
    keys.update(r[0] for ids in data["ids"].values() for r in ids.values())
    locales = ("en", "de", "es", "pl", "ru")
    staged = {lang:load_pack(stage, lang) for lang in locales}
    eligible = set.intersection(keys, *map(set, staged.values()))
    fields = ("description", "story", "gameplay", "edition", "genre")
    complete = {q for q in eligible if staged["en"][q].get("revision") and
                all(staged[l][q].get("revision") == staged["en"][q]["revision"] and
                    all(staged[l][q].get(f,"").strip() for f in fields if staged["en"][q].get(f))
                    for l in locales)}
    print("New translated IDs:", len(complete - load_pack(target,"en").keys()))
    for lang in locales:
        pack = load_pack(target,lang)
        for q in excluded - keys:
            pack.pop(q, None)
        for q in complete:
            if not pack.get(q) or set(staged[lang][q]) > set(pack[q]):
                pack[q] = staged[lang][q]
        raw = json.dumps(pack,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()
        (target / f"{lang}.gz").write_bytes(gzip.compress(raw,compresslevel=5,mtime=0))
    raw = json.dumps(data, ensure_ascii=False, separators=(",", ":"), sort_keys=True).encode()
    TARGET.write_text(source.replace(encoded, base64.b64encode(gzip.compress(raw, mtime=0)).decode()), encoding="utf8")
    print("Platforms:",len(data["platforms"]),"identities:",len(keys),"verified packs:",len(complete))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path)
    parser.add_argument("stage", type=Path)
    args = parser.parse_args()
    merge(args.cache, args.stage)
