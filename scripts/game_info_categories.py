"""Collect verified game identities from platform-specific English Wikipedia categories."""
from pathlib import Path
import json
import re
import sys
from urllib.parse import quote
from translate_game_info import wiki

CATEGORIES = {
    'Q918232':'VIC-20','Q100047':'Amiga','Q627302':'Atari ST','Q478829':'Amstrad CPC',
    'Q201652':'Apple II','Q200912':'Sega Saturn','Q184198':'Dreamcast','Q170325':'PlayStation Portable',
    'Q1023103':'CD-i','Q229429':'3DO','Q1046862':'ColecoVision','Q1061441':'Intellivision',
    'Q767631':'Vectrex','Q1338888':'NEC PC-8801','Q183505':'NEC PC-9801','Q1136902':'PC-FX',
    'Q743222':'Atari 5200','Q753600':'Atari 7800','Q1758277':'X68000','Q1065792':'WonderSwan',
    'Q1048035':'WonderSwan Color','Q1140676':'Cassette Vision','Q8018077':'Super Cassette Vision',
    'Q25389541':'Arduboy','Q302411':'Interton VC 4000','Q5358739':'Elektor TV Games Computer',
    'Q579739':'Uzebox','Q1646829':'TI-83','Q209868':'Master System','Q132020':'Xbox',
    'Q192851':'Arcade video','Q47604':'DOS','Q8079':'Wii','Q186437':'Game Boy','Q203992':'Game Boy Color',
    'Q170323':'Nintendo DS','Q10676':'Sega Genesis','Q10854461':'TurboGrafx-CD',
}


def collect(system, name, folder):
    folder.mkdir(parents=True, exist_ok=True)
    cache = folder / f"titles-{system}-category.json"
    if cache.exists():
        return
    pages = []
    more = {}
    while True:
        response = wiki('en.wikipedia.org', action='query', generator='categorymembers',
                        gcmtitle=f'Category:{name} games', gcmnamespace=0, gcmlimit=500,
                        prop='pageprops', ppprop='wikibase_item|disambiguation', **more)
        for page in response.get('query', {}).get('pages', []):
            props = page.get('pageprops', {})
            q = props.get('wikibase_item')
            title = page['title']
            if not q or 'disambiguation' in props or title.startswith(('List of ', 'Lists of ')):
                continue
            label = re.sub(r" \((?:\d{4} )?(?:video game|arcade game|computer game|game)\)$", "", title)
            pages.append(dict(game="http://www.wikidata.org/entity/"+q, title=label,
                              system="http://www.wikidata.org/entity/"+system,
                              article="https://en.wikipedia.org/wiki/"+quote(title)))
        more = response.get("continue")
        if not more:
            break
    print(name,len(pages),flush=True)
    if pages:
        cache.with_suffix(".tmp").write_text(json.dumps(pages,ensure_ascii=False),encoding="utf8")
        cache.with_suffix(".tmp").replace(cache)


if __name__ == "__main__":
    for key, name in CATEGORIES.items():
        collect(key, name, Path(sys.argv[1]))
