import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { decodeGameInfoPack, readPackCopy } from "../src/platform/decky/decky-game-info-pack";
import { loadCatalogGameInfo, readBundledGameInfo } from "../src/platform/decky/decky-game-info-catalog";

async function openPack(lang: string) {
  const bytes = await readFile("src/platform/decky/game-info-packs/" + lang + ".gz");
  return decodeGameInfoPack(new Response(new Uint8Array(bytes)));
}

test("all provider paths resolve translated copy with original source revisions", async () => {
  const names = [
    ["Nintendo 64", "Super Mario 64"], ["PlayStation 3", "inFamous 2"],
    ["PlayStation 4", "Batman: Arkham Knight"], ["PlayStation 5", "Astro's Playroom"],
    ["Xbox 360", "Halo 3"], ["Xbox One", "Forza Horizon 5"],
    ["Xbox Series X|S", "Halls of Torment"], ["PC", "Cyberpunk 2077"],
  ];
  const ids = await Promise.all(names.map(([platform, title]) => loadCatalogGameInfo([platform!], [title!])));
  ids.push(await loadCatalogGameInfo([], ["Renamed"], { provider: "steam", id: "220" }));
  const original = await openPack("en");
  for (const locale of ["de", "es", "pl", "ru"]) {
    const pack = await openPack(locale);
    const halfLife = pack["Q193581"]!;
    assert.match(halfLife.description!, /Half-Life 2/);
    assert.match(halfLife.description!, /2004/);
    assert.match(halfLife.description!, /Valve/);
    if (locale === "pl") {
      assert.match(halfLife.description!, /strzelanka pierwszoosobowa/);
      assert.match(pack["edition:Call of Duty: Modern Warfare II"]!.description!, /Soap/);
      assert.equal(pack["edition:DOOM (2016)"]!.genre, "Strzelanka pierwszoosobowa");
    }
    for (const game of ids) {
      const id = game?.wikidataId;
      assert.ok(id);
      const { wiki, url } = readPackCopy(pack, id);
      assert.ok(wiki?.description, id + locale);
      assert.notEqual(wiki.description, original[id]?.description);
      assert.equal(url, "https://en.wikipedia.org/w/index.php?oldid=" + original[id]?.revision);
    }
    const key = readBundledGameInfo("PlayStation 3", "God of War HD")?.editionKey;
    const { local } = readPackCopy(pack, undefined, key);
    assert.ok(local?.edition && local.edition !== original[key!]?.edition);
    assert.equal(readPackCopy(pack, "Q0").url, undefined);
    for (const [id, entry] of Object.entries(original)) {
      assert.equal(pack[id]?.revision, entry.revision, locale + " " + id);
      for (const field of ["description", "story", "gameplay", "edition", "genre"] as const) {
        if (entry[field]) assert.ok(pack[id]?.[field]?.trim(), [locale, id, field].join(" "));
      }
    }
  }
});

test("broken or missing packs fail cleanly and leave existing source text available", async () => {
  await assert.rejects(decodeGameInfoPack(new Response(null, { status: 404 })));
  await assert.rejects(decodeGameInfoPack(new Response("corrupt")));
  assert.equal(readPackCopy(undefined, "Q193581").wiki, undefined);
});

test("expanded packs include gameplay on Wii and original homebrew notes on small platforms", async () => {
  for (const locale of ["en", "de", "es", "pl", "ru"]) {
    const pack = await openPack(locale);
    for (const id of ["Q838707", "Q71936", "Q843131", "Q1135241"]) {
      assert.ok(pack[id]?.description && pack[id]?.gameplay && pack[id]?.revision, id + locale);
    }
    for (const title of ["2048", "Blackjack", "The Brick Wall", "Attack from Space", "Pokémon Pinball mini", "Crystball"]) {
      const row = pack["edition:" + title];
      assert.ok(row?.description && row?.gameplay && row?.genre, title + locale);
    }
  }
});
