"""Expand the bundled catalog using CC0 platform statements."""
import json
from pathlib import Path
import sys
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen


SYSTEMS = json.loads(Path(__file__).with_name("game_info_platforms.json").read_text(encoding="utf8"))


def fetch(folder, key, query):
    file = folder / (key + ".json")
    if file.exists():
        return json.loads(file.read_text(encoding="utf8"))
    time.sleep(1)
    url = "https://query.wikidata.org/sparql?" + urlencode(dict(query=query, format="json"))
    request = Request(url, headers={"User-Agent": "AchievementCompanionGameInfo/1.0 (https://github.com/parvagans/achievement-companion)"})
    with urlopen(request, timeout=65) as response:
        rows = json.load(response)["results"]["bindings"]
    result = [{k: v["value"] for k, v in row.items()} for row in rows]
    file.write_text(json.dumps(result, ensure_ascii=False), encoding="utf8")
    return result


def query(folder, system):
    return fetch(folder, system, f"""
    SELECT ?game ?title (MIN(?date) AS ?year) (MIN(?dev) AS ?developer)
      (MIN(?pub) AS ?publisher) (MIN(?genre) AS ?category) (MIN(?article) AS ?page)
    WHERE {{
      ?game wdt:P400 wd:{system}; rdfs:label ?title . FILTER(LANG(?title)="en")
      OPTIONAL {{ ?game p:P577 ?release . ?release ps:P577 ?date ; pq:P400 wd:{system} . }}
      OPTIONAL {{ ?game wdt:P178/rdfs:label ?dev . FILTER(LANG(?dev)="en") }}
      OPTIONAL {{ ?game wdt:P123/rdfs:label ?pub . FILTER(LANG(?pub)="en") }}
      OPTIONAL {{ ?game wdt:P136/rdfs:label ?genre . FILTER(LANG(?genre)="en") }}
      OPTIONAL {{ ?article schema:about ?game ; schema:isPartOf <https://en.wikipedia.org/> . }}
    }} GROUP BY ?game ?title
    """)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    folder.mkdir(parents=True, exist_ok=True)
    for name, systems in SYSTEMS.items():
        for system in systems:
            rows = query(folder, system)
            print(name, len(rows), flush=True)
