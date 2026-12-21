"""Conservative, source-backed edits for the offline Game Info generator."""
import re

# Genre labels are also used as nouns in the translated introductory sentences.
GENRES = {
    "action-adventure": ("Action-Adventure", "juego de acción y aventura", "przygodowa gra akcji", "приключенческий экшен"),
    "platform": ("Jump ’n’ Run", "juego de plataformas", "gra platformowa", "платформер"),
    "role-playing": ("Rollenspiel", "juego de rol", "gra fabularna", "ролевая игра"),
    "action role-playing": ("Action-Rollenspiel", "juego de rol y acción", "gra RPG akcji", "ролевой экшен"),
    "racing": ("Rennspiel", "juego de carreras", "gra wyścigowa", "гоночная игра"),
    "fighting": ("Kampfspiel", "juego de lucha", "bijatyka", "файтинг"),
    "puzzle": ("Puzzlespiel", "juego de puzles", "gra logiczna", "головоломка"),
    "first-person shooter": ("Ego-Shooter", "juego de disparos en primera persona", "strzelanka pierwszoosobowa", "шутер от первого лица"),
    "third-person shooter": ("Third-Person-Shooter", "juego de disparos en tercera persona", "strzelanka trzecioosobowa", "шутер от третьего лица"),
    "twin-stick shooter": ("Twin-Stick-Shooter", "juego de disparos con dos palancas", "strzelanka na dwie gałki", "шутер с управлением двумя стиками"),
    "action platformer": ("Action-Plattformer", "juego de plataformas y acción", "platformowa gra akcji", "экшен-платформер"),
    "adventure": ("Adventure", "juego de aventuras", "gra przygodowa", "приключенческая игра"),
    "sports": ("Sportspiel", "juego de deportes", "gra sportowa", "спортивная игра"),
    "action": ("Actionspiel", "juego de acción", "gra akcji", "экшен"),
    "strategy": ("Strategiespiel", "juego de estrategia", "gra strategiczna", "стратегическая игра"),
    "real-time strategy": ("Echtzeit-Strategiespiel", "juego de estrategia en tiempo real", "strategia czasu rzeczywistego", "стратегия в реальном времени"),
    "video": ("Videospiel", "videojuego", "gra wideo", "видеоигра"),
}
GENRES["action rpg"] = GENRES["action role-playing"]
LANGS = ("de", "es", "pl", "ru")
# Restrict synthesis to complete, simple credit sentences. Keep complex release histories intact.
LEAD = re.compile(
    r"(?P<title>[^.,;()\n]{1,85}) is an? (?P<year>(?:19|20)\d\d) "
    r"(?P<genre>[a-z -]{1,36}?) (?:video )?game developed (?P<both>and published )?by "
    r"(?P<studio>[^.,;()\n]{1,55}?)(?: and published by (?P<publisher>[^.,;()\n]{1,55}?))?"
    r"(?: for (?:the )?(?P<platform>[^.,;()\n]{1,50}))?\.(?= |$)"
)
PLATFORMS = {
    "Super Nintendo Entertainment System": "SNES", "Nintendo Entertainment System": "NES",
    "Microsoft Windows": "Windows", "Nintendo GameCube": "GameCube",
}
SYSTEM = re.compile(r"(?:SNES|NES|Nintendo (?:64|Switch|3DS|DS)|Game Boy(?: Advance| Color)?|"
                    r"GameCube|Wii(?: U)?|PlayStation(?: [2345]| Portable| Vita)?|Xbox(?: 360| One)?|"
                    r"Windows|Sega Genesis|Mega Drive|Dreamcast|Sega Saturn|Atari 2600)")
END = re.compile(r"(?<=[.!?]) (?=[A-ZÀ-ÞА-ЯЁ0-9])")


def introduction(en, text, lang):
    m = LEAD.match(en)
    if not m or m["genre"] not in GENRES:
        return text
    title, year, studio = m["title"], m["year"], m["studio"]
    publisher = m["publisher"]
    platform = PLATFORMS.get(m["platform"], m["platform"])
    if platform and not SYSTEM.fullmatch(platform):
        return text
    for name in (studio, publisher):
        if name and (not name[0].isupper() or re.search(r"\b(?:and|for|by|in|published|with|as|under|released|on|that|from|which|through|originally|based|using|exclusively|directed|to|at)\b", name)):
            return text
    if publisher and m["both"]:
        return text
    # The translated lead must have a matching boundary and release year.
    original = END.split(en)
    parts = END.split(text)
    if (len(parts) != len(original) or original[0] != m[0] or year not in parts[0]
            or not parts[0].endswith(".") or title.endswith(("!", "?"))):
        return text
    genre = GENRES[m["genre"]][LANGS.index(lang)]
    if lang == "de":
        lead = f"{title} ist ein {genre} aus dem Jahr {year}"
        if platform:
            lead += f" für {platform}"
        if m["both"]:
            lead += f". {studio} entwickelte und veröffentlichte das Spiel"
        else:
            lead += f". Die Entwicklung übernahm {studio}"
            if publisher:
                lead += f", die Veröffentlichung {publisher}"
    elif lang == "es":
        lead = f"{title} es un {genre} de {year} desarrollado"
        lead += " y publicado" if m["both"] else ""
        lead += f" por {studio}"
        if publisher:
            lead += f" y publicado por {publisher}"
        if platform:
            lead += f" para {platform}"
    elif lang == "pl":
        lead = f"{title} to {genre} z {year} roku"
        if platform:
            lead += f" na platformę {platform}"
        lead += f". Za produkcję odpowiada studio {studio}"
        if publisher:
            lead += f", a za wydanie firma {publisher}"
        elif m["both"]:
            lead = lead.replace("Za produkcję", "Za produkcję i wydanie")
    else:
        lead = f"{title} — {genre} {year} года"
        if platform:
            lead += f" для {platform}"
        lead += f". Разработчик{' и издатель' if m['both'] else ''} — {studio}"
        if publisher:
            lead += f", издатель — {publisher}"
    return " ".join([lead + ".", *parts[1:]])


def refine_copy(lang, field, source, text):
    if field == "genre" and source.lower() in GENRES:
        label = GENRES[source.lower()][LANGS.index(lang)]
        return label[0].upper() + label[1:]
    if field == "description":
        text = introduction(source, text, lang)
    if lang == "ru" and "game" in source and not re.search(r"film|movie|cinema", source, re.I):
        text = text.replace("Фильм основан на ", "Игра основана на ").replace("Фильм рассказывает ", "Игра рассказывает ")
    if lang == "pl":
        # Rejoin only spellings present in the original, never arbitrary dashes.
        for token in re.findall(r"\b\w+(?:-\w+)+\b", source):
            if "- " in text:
                text = re.sub(r"\b" + token.replace("-", "- ?") + r"\b", token, text)
        for token in re.findall(r"\b\w+['’]s\b", source):
            text = re.sub(r"\b" + token[:-2] + r" +['’] *s\b", token, text)
    return text
