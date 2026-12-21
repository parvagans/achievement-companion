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


test("pilot games have complete offline copy in all five languages, including renamed shortcuts", async () => {
  const games = [
    ["Nintendo 64", "StarCraft 64", "Q60029557", { provider: "ra", id: "10272" }],
    ["Game Boy Advance", "Buu’s Fury", "Q3024823", { provider: "ra", id: "754" }],
    ["PC", "Portal 2", "Q279446", { provider: "steam", id: "620" }],
    ["PlayStation 4", "Bloodborne", "Q17154554"],
    ["PlayStation 3", "The Last of Us", "Q28062624"],
    ["Xbox 360", "Modern Warfare® 2", "Q486351"],
    ["PC", "Path of Exile 2", "Q75135732", { provider: "steam", id: "2694490" }],
  ] as const;
  for (const [platform, name, id, identity] of games) {
    const facts = await loadCatalogGameInfo([platform], [identity ? "Renamed" : name], identity);
    assert.equal(facts?.wikidataId, id, name);
    const entries = (["en", "de", "es", "pl", "ru"] as const).map(locale => {
      const copy = localizedGameCopy(facts?.wikidataId, locale);
      assert.ok(copy?.genre && copy.description && copy.story && copy.gameplay, name + " " + locale);
      return copy;
    });
    for (const field of ["description", "story", "gameplay"] as const) {
      assert.equal(new Set(entries.map(entry => entry[field])).size, 5, name + " " + field);
    }
  }
  const reboot = await loadCatalogGameInfo(["PC"], ["Call of Duty: Modern Warfare II (2022)"]);
  assert.equal(reboot?.wikidataId, "Q110206584");
  assert.equal(localizedGameCopy(reboot?.wikidataId, "pl"), undefined);
});

test("Wii supports both console aliases and renamed RA shortcuts without borrowing another edition", async () => {
  for (const platform of ["Wii", "Nintendo Wii"]) {
    assert.equal((await loadCatalogGameInfo([platform], ["Super Mario Galaxy 2"]))?.wikidataId, "Q854487");
  }
  const exact = await loadCatalogGameInfo([], ["Renamed"], { provider: "ra", id: "190" });
  assert.equal(exact?.wikidataId, "Q854487");
  assert.equal(await loadCatalogGameInfo(["Game Boy"], ["Super Mario Galaxy 2"]), undefined);
  for (const lang of ["en", "de", "es", "pl", "ru"] as const) {
    const copy = localizedGameCopy(exact?.wikidataId, lang);
    assert.ok(copy?.description && copy.story && copy.gameplay && copy.genre);
  }
});

test("console matching distinguishes games from similarly named series and software", async () => {
  for (const [platform, title, q] of [
    ["Wii", "Wii Sports", "Q71936"],
    ["Game Boy", "Super Mario Land", "Q647249"],
    ["Game Boy Color", "Pokémon Crystal", "Q2351827"],
    ["Nintendo DS", "Mario Kart DS", "Q858564"],
    ["Sega Dreamcast", "Sonic Adventure", "Q1069059"],
    ["PSP", "God of War: Chains of Olympus", "Q1341921"],
    ["Sega Saturn", "Panzer Dragoon", "Q515378"],
    ["Sega Genesis", "Sonic the Hedgehog", "Q37123"],
    ["Standalone", "Final Fantasy XI", "Q678394"],
  ] as const) {
    assert.equal((await loadCatalogGameInfo([platform], [title]))?.wikidataId, q, title);
  }
  assert.equal(await loadCatalogGameInfo(["Wii"], ["Super Mario Galaxy 2 [ROM Hack]"]), undefined);
  for (const platform of ["Arduboy", "WASM-4", "Uzebox"]) {
    assert.ok(readBundledGameInfo(platform, "2048")?.gameplay);
  }
  assert.equal(readBundledGameInfo("Wii", "2048"), undefined);
});
