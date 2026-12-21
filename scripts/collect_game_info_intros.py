"""Stage additional offline Wikipedia introductions with strict entity checks."""
import json
import re
import sys
from pathlib import Path
from urllib.parse import unquote
import translate_game_info as base

def candidate_titles(folder):
    titles = {}
    for file in sorted(folder.glob("*.json")):
        if not re.fullmatch(r"Q\d+|titles-Q\d+(?:-category)?", file.stem):
            continue
        for r in json.loads(file.read_text(encoding="utf8")):
            key = r["game"].split("/")[-1]
            page = r.get("page") or r.get("article")
            if page:
                titles[key] = unquote(page.split("/wiki/")[-1]).replace("_", " ")
            elif r.get("title"):
                titles.setdefault(key, r["title"])
    return titles


def collect(folder):
    baseline = base.load("en")
    checked = set()
    while True:
        titles = candidate_titles(folder)
        pending = [q for q in titles if q not in baseline and q not in checked and q != "Q854487"]
        pending.sort(key=lambda q: not re.search(r"Mario|Zelda|Pok.mon|Kirby|Metroid|Sonic|Galaxy|Wii Sports|Donkey Kong", titles[q]))
        if not pending:
            break
        for start in range(0, len(pending), 20):
            group = pending[start:start+20]
            checked.update(group)
            names = [titles[q] for q in group if "|" not in titles[q]]
            if not names:
                continue
            response = base.wiki("en.wikipedia.org", action="query", prop="extracts|pageprops|info",
                                 titles="|".join(names), exintro=1, explaintext=1, exlimit=20,
                                 ppprop="wikibase_item|disambiguation", redirects=1)
            for page in response.get("query", {}).get("pages", []):
                props = page.get("pageprops", {})
                key = props.get("wikibase_item")
                if key not in group or "disambiguation" in props or not page.get("lastrevid"):
                    continue
                paragraph = page.get("extract", "").strip().split("\n")[0]
                paragraph = re.sub(r"\s+", " ", paragraph)
                sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", paragraph)
                text = ""
                for sentence in sentences[:3]:
                    if len(text) + len(sentence) > 445:
                        break
                    text = (text + " " + sentence).strip()
                if len(text) < 48 or not re.search(r"\b(?:game|games|shooter|platformer|arcade|simulator|puzzle|RPG)\b", text, re.I):
                    continue
                entry = {"revision":page["lastrevid"], "description":text}
                if not base.is_series(entry):
                    baseline[key] = entry
            if start % 200 == 0 or start + 20 >= len(pending):
                base.save("en", baseline)
                print(len(checked), "checked,", len(baseline), "source rows", flush=True)


if __name__ == "__main__":
    base.OUT = Path(sys.argv[1])
    collect(Path(sys.argv[2]))
