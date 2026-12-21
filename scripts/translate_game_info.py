"""Build offline Game Info packs. Run from the checkout, never on a player's device."""
import argparse
from game_info_quality import refine_copy
import gzip
import os
from concurrent.futures import ThreadPoolExecutor
import hashlib
import sys
import json
from pathlib import Path
import re
import shutil
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, unquote
from urllib.request import Request, urlopen
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src/platform/decky/game-info-packs"
MODELS = {
    "de": ("1_3", "6cd847f0c06c9c66013e6b0932e07fd54a6d90894659c02bf6c5247b72fb25b1"),
    "es": ("1_0", "d698d0ef87ad70d5d184b7fa6965905bf4368f09a2bb9ffb165a79bac96af0c4"),
    "pl": ("1_9", "85d865369326b6d8220876fbd7bc552fa5ec8b99e81161fab4a26f78187cedbc"),
    "ru": ("1_9", "591d743ae103752b88ffc38785c50421320f4eff93c8967e0d3d2e14d4e27811"),
}
FIELDS = ("description", "story", "gameplay", "edition", "genre")
AGENT = "AchievementCompanion/1.0 (https://github.com/parvagans/achievement-companion)"
CACHE = Path.home() / ".cache/achievement-companion/translation"
HEADINGS = {
    "setting": ("setting", "premise", "background", "scenario", "story and setting"),
    "story": ("plot", "story", "synopsis"),
    "gameplay": ("gameplay", "game mechanics", "game modes"),
}


def model_path(lang):
    version, expected = MODELS[lang]
    path = CACHE / f"{lang}-{version}"
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists():
        url = f"https://argos-net.com/v1/translate-en_{lang}-{version}.argosmodel"
        with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=120) as response:
            with path.with_suffix(".tmp").open("wb") as file:
                shutil.copyfileobj(response, file)
        path.with_suffix(".tmp").replace(path)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError(f"Unexpected model checksum for {path}")
    with ZipFile(path) as archive:
        root = next(n.split("/")[0] for n in archive.namelist() if n.endswith("/metadata.json"))
        for name in archive.namelist():
            if re.fullmatch(r"[\w-]+/(model/[\w.-]+|sentencepiece.model|bpe.model)", name):
                archive.extract(name, CACHE)
    return CACHE / root


def translator(lang, device="cpu"):
    if device == "cuda" and os.name == "nt":
        # CUDA's dynamic loader needs the pip-installed cuBLAS DLLs on PATH.
        directory = str(Path(sys.prefix) / "Lib/site-packages/nvidia/cublas/bin")
        if directory not in os.environ["PATH"].split(os.pathsep):
            os.environ["PATH"] = directory + os.pathsep + os.environ["PATH"]
    import ctranslate2
    path = model_path(lang)
    engine = ctranslate2.Translator(str(path / "model"), device=device, intra_threads=4,
                                     compute_type="float16" if device == "cuda" else "default")
    if (path / "bpe.model").exists():
        from sacremoses import MosesTokenizer, MosesDetokenizer, MosesPunctNormalizer
        from subword_nmt.apply_bpe import BPE
        with (path / "bpe.model").open(encoding="utf8") as file:
            bpe = BPE(file)
        normalizer = MosesPunctNormalizer("en")
        tokenizer = MosesTokenizer("en")
        detokenizer = MosesDetokenizer(lang)

        def encode(s):
            return bpe.segment_tokens(tokenizer.tokenize(normalizer.normalize(s)))

        def decode(tokens):
            return detokenizer.detokenize(" ".join(tokens).replace("@@ ", "").split())
    else:
        import sentencepiece
        processor = sentencepiece.SentencePieceProcessor(model_file=str(path / "sentencepiece.model"))

        def encode(s):
            return processor.encode(s, out_type=str)

        decode = processor.decode

    def translate(lines, *, retry=False):
        results = engine.translate_batch([encode(line) for line in lines], beam_size=3, no_repeat_ngram_size=4 if retry else 0,
                                         max_batch_size=48 if device == "cuda" else 16, max_decoding_length=300)
        return [decode(r.hypotheses[0]).strip() for r in results]
    return translate


def sources():
    # Use the same keys as the production matcher. Never join on an ambiguous name.
    js = """
    const {catalog} = require('./src/platform/decky/decky-game-info-catalog.ts');
    const {localizedGameCopy} = require('./src/platform/decky/decky-game-info-copy.ts');
    const {GAME_INFO_CATALOG} = require('./src/platform/decky/decky-game-info-catalog-data.ts');
    const {ids, platforms} = JSON.parse(require('node:zlib').gunzipSync(Buffer.from(GAME_INFO_CATALOG,'base64')));
    const names = new Map(Object.values(platforms).flat().map(([_,id])=>[id,null]));
    for (const [id,title] of Object.values(ids).flatMap(Object.values)) names.set(id, title || names.get(id));
    const articles = Object.fromEntries([...names].filter(([id])=>!localizedGameCopy(id,'en')));
    process.stdout.write(JSON.stringify({articles,catalog:catalog.filter(e=>!localizedGameCopy(e.wikidataId,'en'))}));
    """
    return json.loads(subprocess.check_output(["node", "--import", "tsx", "-e", js], cwd=ROOT))


# One serial reader. Count response time toward the interval between requests.
_next_request = 0.0


def wiki(host, **params):
    global _next_request
    for delay in (0, 5, 30, 90):
        time.sleep(max(delay, _next_request - time.monotonic()))
        _next_request = time.monotonic() + 1
        try:
            return request_wiki(host, **params)
        except HTTPError as exc:
            if exc.code not in (429, 500, 502, 503, 504) or delay == 90:
                raise
            if exc.headers.get("Retry-After", "").isdigit():
                time.sleep(int(exc.headers["Retry-After"]))
        except (URLError, TimeoutError, ConnectionError):
            if delay == 90:
                raise


def request_wiki(host, **params):
    query = urlencode(dict(params, format="json", formatversion=2))
    url = f"https://{host}/w/api.php?{query}"
    with urlopen(Request(url, headers={"User-Agent": AGENT}), timeout=20) as response:
        result = json.load(response)
    if result.get("error", {}).get("code") in ("ratelimited", "maxlag"):
        raise URLError("Wikimedia rate limit")
    if "error" in result:
        if result["error"]["code"] == "missingtitle":
            return {}
        raise ValueError(result["error"]["code"])
    return result


def is_series(row):
    return re.search(r"\bis (?:an? )?(?:[\w-]+ ){0,4}(series|franchise)\b", row.get("description", "").split(".")[0], re.I)


def excerpt(html):
    from bs4 import BeautifulSoup
    root = BeautifulSoup(html, "html.parser").select_one(".mw-parser-output")
    if not root or root.select_one("#disambigbox, .disambig"):
        return {}
    for node in root.select("sup,style,script,.mw-editsection,.noprint,.IPA,.reference"):
        node.decompose()
    kind = "description"
    fields = {}
    for el in root.find_all(recursive=False):
        heading = el if el.name in ("h2", "h3", "h4") else el.find(["h2", "h3", "h4"], recursive=False)
        if heading:
            label = heading.get_text(strip=True).lower()
            kind = next((k for k, labels in HEADINGS.items() if label in labels), None)
        elif el.name == "p" and kind and kind not in fields:
            value = " ".join(el.get_text().split())
            if len(value) < 45:
                continue
            sentences = re.split(r"(?<=[.!?])\s+(?=[A-Z])", value)
            limit = 305 if kind == "story" else 520
            text = ""
            for sentence in sentences[:2 if kind == "story" else 4]:
                if len(text) + len(sentence) > limit:
                    break
                text = (text + " " + sentence).strip()
            if text:
                fields[kind] = text
    if "setting" in fields:
        fields["story"] = fields.pop("setting")
    if is_series(fields):
        return {}
    return fields


def collect(articles, english, limit, refresh):
    pending = [q for q in articles if q not in english]
    if refresh:
        pending = list(articles)
    if limit is not None:
        pending = pending[:limit]
    for start in range(0, len(pending), 40):
        if (OUT / "pause").exists():
            print("Paused at checkpoint. Remove the pause file and rerun to resume.", flush=True)
            return
        ids = pending[start:start + 40]
        unknown = [q for q in ids if not articles[q]]
        entities = {}
        if unknown:
            entities = wiki("www.wikidata.org", action="wbgetentities", ids="|".join(unknown),
                            props="sitelinks", sitefilter="enwiki").get("entities", {})
        for q in ids:
            title = unquote(articles[q] or "") or entities.get(q, {}).get("sitelinks", {}).get("enwiki", {}).get("title")
            if not title:
                english.setdefault(q, {})
                continue
            try:
                page = wiki("en.wikipedia.org", action="parse", page=title, prop="text|revid|properties",
                            redirects=1, disableeditsection=1).get("parse")
            except (ValueError, HTTPError) as exc:
                if isinstance(exc, HTTPError) and exc.code != 404:
                    raise
                print(f"Skipping {q}: {exc}", file=sys.stderr, flush=True)
                continue
            if not page:
                english.setdefault(q, {})
                continue
            properties = page.get("properties", {})
            if isinstance(properties, dict) and properties.get("wikibase_item", q) != q:
                english[q] = {}
                continue
            fields = excerpt(page["text"])
            english[q] = dict(fields, revision=int(page["revid"])) if fields else {}
        yield ids


def load(lang):
    path = OUT / f"{lang}.gz"
    return json.loads(gzip.decompress(path.read_bytes())) if path.exists() else {}


def save(lang, data):
    OUT.mkdir(exist_ok=True, parents=True)
    path = OUT / f"{lang}.gz"
    raw = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    encoded = gzip.compress(raw, compresslevel=5, mtime=0)
    if path.exists() and path.read_bytes() == encoded:
        return
    path.with_suffix(".tmp").write_bytes(encoded)
    path.with_suffix(".tmp").replace(path)


def valid_translation(original, line):
    return bool(line.strip()) and len(line) <= 4 * len(original) + 60 and not re.search(r"(.{5,})\1{4}", line)


def generate(english, lang, engines, device):
    previous = load(lang)
    fixes = json.loads((ROOT / "scripts/game_info_corrections.json").read_text(encoding="utf8")).get(lang, {})
    output = {}
    changed = {}
    for key, row in english.items():
        if not row:
            continue
        digest = hashlib.sha256(json.dumps([row, MODELS[lang]], sort_keys=True).encode()).hexdigest()[:20]
        if key in fixes:
            digest += "-" + hashlib.sha256(json.dumps(fixes[key], sort_keys=True).encode()).hexdigest()[:10]
        old = previous.get(key, {})
        # Retry only fields rejected by earlier runs, preserving accepted translations.
        if old.get("hash") == digest:
            output[key] = old
            missing = {f: row[f] for f in FIELDS if f in row and not old.get(f)}
            if missing:
                changed[key] = missing
        else:
            pending = {f: row[f] for f in FIELDS if f in row and f not in fixes.get(key, {})}
            if pending:
                changed[key] = pending
            output[key] = {"hash": digest}
            if "revision" in row:
                output[key]["revision"] = row["revision"]
    keys = list(changed)
    if keys:
        if lang not in engines:
            try:
                engines[lang] = translator(lang, device)
            except RuntimeError as error:
                if device != "cuda":
                    raise
                print(f"{lang}: falling back to CPU: {error}", file=sys.stderr, flush=True)
                engines[lang] = translator(lang)
        translate = engines[lang]
        for start in range(0, len(keys), 32):
            tasks = [(k, f, s) for k in keys[start:start+32] for f in FIELDS
                     if f in changed[k] for s in re.split(r"(?<=[.!?])\s+(?=[A-Z])", changed[k][f])]
            sentences = [s for _, _, s in tasks]
            try:
                lines = translate(sentences)
            except RuntimeError as error:
                if device != "cuda":
                    raise
                print(f"{lang}: falling back to CPU: {error}", file=sys.stderr, flush=True)
                engines[lang] = translate = translator(lang)
                lines = translate(sentences)
            rejected = set()
            for (key, field, original), line in zip(tasks, lines, strict=True):
                if not valid_translation(original, line):
                    rejected.add((key, field))
                    continue
                output[key][field] = (output[key].get(field, "") + " " + line).strip()
            for key, field in sorted(rejected):
                output[key].pop(field, None)
                # Foreign-script aliases in parentheses can cause repeated decoder output.
                source = re.sub(r"\s*\([^()]*[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af][^()]*\)", "", changed[key][field])
                parts = re.split(r"(?<=[.!?])\s+", source)
                retry = translate(parts, retry=True)
                if all(valid_translation(a, b) for a, b in zip(parts, retry, strict=True)):
                    output[key][field] = " ".join(retry)
                else:
                    print(f"Rejected translation: {lang} {key} {field}", file=sys.stderr, flush=True)
    for key, row in output.items():
        for field in FIELDS:
            if row.get(field) and field not in fixes.get(key, {}):
                row[field] = refine_copy(lang, field, english[key][field], row[field])
    for key, fields in fixes.items():
        if key in output:
            output[key].update(fields)
    save(lang, output)
    print(f"{lang}: {len(output)} entries, {len(keys)} updated", flush=True)


def main():
    global CACHE, OUT
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    parser.add_argument("--first", nargs="*", default=[], help="Prioritize catalog Wikidata IDs")
    parser.add_argument("--output", type=Path, default=OUT, help="Optional separate staging folder for long runs")
    parser.add_argument("--models", type=Path, default=CACHE)
    parser.add_argument("--limit", type=int, help="Maximum new Wikipedia entries to process (0 for local only)")
    parser.add_argument("--refresh", action="store_true", help="Revisit previously collected articles")
    args = parser.parse_args()
    if args.limit is not None and args.limit < 0:
        parser.error("--limit cannot be negative")
    CACHE = args.models
    OUT = args.output.resolve()
    OUT.mkdir(parents=True, exist_ok=True)
    data = sources()
    articles = data["articles"]
    articles = {**{q: articles[q] for q in args.first}, **articles}
    english = {q: v for q, v in load("en").items() if q in articles}
    for q, row in english.items():
        if is_series(row):
            english[q] = {}
    for entry in data["catalog"]:
        english["edition:" + entry["titles"][0]] = {k: entry[k] for k in FIELDS if entry.get(k)}
    print(f"{len(articles)} catalog identities, {len(english)} cached or curated", flush=True)
    engines = {}

    def checkpoint():
        save("en", english)
        for lang in MODELS:
            generate(english, lang, engines, args.device)

    # Only the main thread writes checkpoints. The reader can fill one more batch
    # while the GPU translates, without exposing incomplete rows to the writer.
    fetched = english.copy()
    batches = collect(articles, fetched, args.limit, args.refresh)
    count = 0
    started = time.monotonic()
    with ThreadPoolExecutor(max_workers=1) as reader:
        pending = reader.submit(next, batches, None)
        checkpoint()
        while (ids := pending.result()) is not None:
            english.update((q, fetched[q]) for q in ids if q in fetched)
            pending = reader.submit(next, batches, None)
            translating = time.monotonic()
            checkpoint()
            count += len(ids)
            now = time.monotonic()
            print(f"Processed {count} identities this run. {len(articles.keys() - english.keys())} pending. "
                  f"{60 * count / (now - started):.1f}/min, checkpoint {now - translating:.1f}s", flush=True)


if __name__ == "__main__":
    main()
