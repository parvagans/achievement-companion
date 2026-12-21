"""Translate new source rows incrementally in an isolated staging directory."""
from pathlib import Path
import sys
import translate_game_info as base

def stage(folder):
    base.OUT = folder
    engines = {}
    while True:
        source = base.load('en')
        missing = set()
        for lang in base.MODELS:
            missing.update(source.keys() - base.load(lang).keys())
        keys = [k for k in sorted(missing) if source[k]]
        if not keys:
            print("No new rows waiting",flush=True)
            return
        batch = {k:source[k] for k in keys[:300]}
        print(f"{len(keys)} waiting, translating {len(batch)}",flush=True)
        for lang in base.MODELS:
            base.OUT = folder
            previous = base.load(lang)
            try:
                base.OUT = folder / 'partial'
                base.save(lang, {k:previous[k] for k in batch if k in previous})
                base.generate(batch, lang, engines, sys.argv[3] if len(sys.argv) > 3 else "cpu")
                previous.update(base.load(lang))
            finally:
                base.OUT = folder
            base.save(lang, previous)
        print("Checkpoint",len(previous),flush=True)

if __name__ == '__main__':
    base.CACHE = Path(sys.argv[2])
    stage(Path(sys.argv[1]))
