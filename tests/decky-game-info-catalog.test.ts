import { localizedGameCopy } from "../src/platform/decky/decky-game-info-copy";
import assert from "node:assert/strict";
import test from "node:test";
import { loadCatalogGameInfo, readBundledGameInfo } from "../src/platform/decky/decky-game-info-catalog";

test("game notes distinguish the PS3 remaster and the Xbox 360 sequel", () => {
  const godOfWar = readBundledGameInfo("PlayStation 3", "God of War® HD");
  assert.match(godOfWar?.story ?? "", /Pandora/);
  assert.match(godOfWar?.edition ?? "", /720p/);
  assert.equal(readBundledGameInfo("PlayStation 2", "God of War HD"), undefined);
  const geometryWars = readBundledGameInfo("Xbox 360", "Geometry Wars Evolved²");
  assert.match(geometryWars?.gameplay ?? "", /Pacifism/);
  assert.equal(readBundledGameInfo("Xbox 360", "Geometry Wars: Retro Evolved"), undefined);
  const modern = readBundledGameInfo(["PC", "Xbox One", "Xbox Series X|S"], "Call of Duty®: Modern Warfare® II");
  assert.match(modern?.story ?? "", /Las Almas/);
  assert.equal(readBundledGameInfo("Xbox 360", "Call of Duty: Modern Warfare II"), undefined);
  assert.match(readBundledGameInfo("Xbox 360", "Modern Warfare® 2")?.story ?? "", /Makarov/);
});

test("exact provider identifiers can resolve the reference independent of a shortcut name", async () => {
  const ra = await loadCatalogGameInfo([], ["Renamed shortcut"], { provider: "ra", id: "754" });
  assert.match(ra?.englishArticle ?? "", /Buu/);
  const steam = await loadCatalogGameInfo(["PC"], ["Renamed shortcut"], { provider: "steam", id: "220" });
  assert.equal(decodeURIComponent(steam?.englishArticle ?? ""), "Half-Life_2");
  assert.equal(await loadCatalogGameInfo(["Xbox 360"], ["Buu's Fury"]), undefined);
});

test("IGDB links use the edition identity and terms follow the selected language", async () => {
  const portal = await loadCatalogGameInfo(["PC"], ["Renamed"], { provider: "steam", id: "620" });
  assert.equal(portal?.igdbUrl, "https://www.igdb.com/games/portal-2");
  const names = ["Dragon Ball Z: Buu's Fury"];
  const en = await loadCatalogGameInfo(["GBA"], names);
  assert.equal(en?.igdbUrl, "https://www.igdb.com/games/dragon-ball-z-buus-fury");
  for (const locale of ["de", "es", "pl", "ru"] as const) {
    const localized = await loadCatalogGameInfo(["GBA"], names, undefined, locale);
    assert.equal(localized?.igdbUrl, en?.igdbUrl);
    assert.ok(localizedGameCopy(localized?.wikidataId, locale)?.story);
    const game = await loadCatalogGameInfo(["Xbox 360"], ["Geometry Wars: Retro Evolved 2"], undefined, locale);
    assert.ok(game?.modes && game.modes !== "single-player video game");
  }
  assert.equal((await loadCatalogGameInfo(["PlayStation 5"], names))?.igdbUrl, undefined);
});
