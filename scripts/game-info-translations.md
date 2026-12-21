# Generating Game Info translations

The generation job runs on a maintainer machine. A normal plugin build uses the checked-in gzip packs and never fetches translation models. The runtime has no translation credentials or model dependencies.

Install the repository's Node dependencies first. Use an isolated Python environment.

```sh
python -m pip install -r scripts/game-info-requirements.txt
python scripts/translate_game_info.py --limit 0
python scripts/translate_game_info.py --limit 40
python scripts/translate_game_info.py
```

The first command after installation updates original summaries and cached articles only. The next processes up to 40 previously unseen identities. The unrestricted command processes the remaining catalog. The first translation downloads four checksum-verified Argos models. Use `--models PATH` to change the cache location.

- The source list comes from every platform row and the exact Steam and RetroAchievements mappings. Provider shortcuts reuse those same platform and edition matches. New catalog identities enter the queue automatically. No account data, personal shortcuts or play history are sent to a translator.
- Use `--output PATH` to stage a long run separately. Seed it with a copy of the five existing packs to retain progress. Checkpoints run every 40 identities. Place an empty file named `pause` in the output directory to stop after the current batch. Remove it and rerun with the same output directory to resume.
- Use `--refresh` to revisit existing articles. For example, `--refresh --first Q193581 --limit 1` refreshes Half-Life 2. Games without a usable article are recorded as empty objects in the English index and can be revisited with refresh.
- The generator preserves article revision IDs for attribution. It skips ambiguous articles and series summaries. The pipeline does not redistribute store or IGDB descriptions. New text from those sources is available only through the existing runtime integrations.
- Reviewed pilot copy takes priority. For other games, add reviewed field replacements by language and game ID or edition key in `scripts/game_info_corrections.json`. Review generator warnings for rejected fields. Rerun with `--limit 0` to apply corrections.
- Check staged packs before replacing the five files in `src/platform/decky/game-info-packs`. Run `node --import tsx --test tests/decky-game-info*.test.ts` and `npm run build` after updating them. The generator does not publish, commit, push or deploy.

### Optional NVIDIA acceleration

In the isolated Windows environment, install `nvidia-cublas-cu12` alongside the translation requirements, with a compatible NVIDIA driver. Add `--device cuda` to the same generation command. The reader fetches one batch ahead, with one Wikimedia request in flight and at least one second between request starts. CUDA uses float16 inference and batches of up to 48 sentences. The default CPU path remains available. Both use a beam size of three. Existing checkpoints carry over when switching devices. Wait for the previous worker to stop before starting another job against the same directory.

### Expanding console coverage

Use a separate cache folder and copy the five current source packs into a staging folder before starting. Never point the staging job at the shipped packs. The commands below use placeholder directory names. Replace models with the path to your existing local model cache. The staging translator defaults to CPU and accepts cuda as its third argument.

    python scripts/game_info_categories.py cache
    python scripts/expand_game_info.py cache
    python scripts/collect_game_info_intros.py stage cache
    python scripts/stage_game_info_translations.py stage models
    python scripts/merge_game_info.py cache stage
    python scripts/translate_game_info.py --models models --limit 0

The first two collectors are independent. If the Wikidata service requests a cooldown, stop querying and use completed files. Each platform has a separate cache. Wikipedia introductions must match the game entity and include a revision. The merge only imports entries that cover every source field in all five languages. The final generator pass applies reviewed editions. Use a targeted refresh for games that also need offline story or gameplay sections. Game Info can load those sections from the linked article when online.

Use original copy for homebrew games without a verified article. Restrict it to the correct platform in the catalog. Do not infer a match from the title alone across systems. Test a renamed shortcut, a same-name series, and a mismatched console before shipping.
