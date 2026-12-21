import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { nativeSteamText } from "../src/platform/decky/native-localization";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("Game Boy, PSP, DS, GBC, GBA, GameCube and Wii use verified RA systems and keep independent theme toggles for both native views", () => {
  const saved = new Map<string, string>();
  const preferences = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => saved.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { saved.set(key, value); return true; },
    },
  }).exports;
  const sets = loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports;
  const hero = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-hero.tsx", {
    "./decky-native-achievement-hero-sets": sets,
  }).exports;
  const { exports: controls } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-controls.ts");
  const dates = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  }).exports;
  const setProgressHero = loadLocalComponent("src/platform/decky/decky-native-ra-set-progress-hero.tsx", {
    "./decky-native-achievement-dates": dates,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  const bindings = {
    "./assets/achievement-badge/game-boy.svg": "game-boy.svg",
    "./assets/achievement-badge/nintendo-ds.svg": "nintendo-ds.svg",
    "./assets/achievement-badge/psp.svg": "psp.svg",
    "./assets/achievement-badge/game-boy-color.svg": "game-boy-color.svg",
    "./assets/achievement-badge/game-boy-advance.svg": "game-boy-advance.svg",
    "./assets/achievement-badge/nintendo-gamecube.svg": "nintendo-gamecube.svg",
    "./assets/achievement-badge/wii.svg": "wii.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-console-style-preference": preferences,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-achievement-mastery-foil": {
      NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS: "",
      NativeAchievementMasteryFoil: () => createElement("aside", { "data-fixture-mastery": "" }),
    },
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
    "./decky-native-ra-set-progress-hero": setProgressHero,
  };
  const nintendo = loadLocalComponent("src/platform/decky/decky-native-nintendo-achievements.tsx", bindings).exports;
  const handheld = loadLocalComponent("src/platform/decky/decky-native-handheld-achievements.tsx", bindings).exports;
  const { gbTheme: gb, ndsTheme: nds, pspTheme: psp } = handheld;
  assert.equal(nds.matches({ platformLabel: "NDS" }), true);
  assert.equal(nds.matches({ platformLabel: "Nintendo DS Lite" }), true);
  for (const [platformId, platformLabel] of [["78", "Nintendo DSi"], ["62", "Nintendo 3DS"]]) {
    assert.equal(nds.matches({ platformLabel }), false);
    assert.equal(nds.matches({ platformId, platformLabel: "Nintendo DS" }), false);
  }
  assert.equal(gb.matches({ platformId: "6", platformLabel: "Game Boy" }), false);
  assert.equal(gb.matches({ platformLabel: "Game Boy Advance" }), false);
  assert.equal(psp.matches({ platformLabel: "PS Vita" }), false);
  assert.equal(psp.matches({ platformLabel: "PSP" }), true);
  const [gba, cube, wii, gbc] = nintendo.nativeNintendoAchievementThemes;
  for (const [theme, id, label] of [[nds, "18", "Nintendo DS"], [gb, "4", "Nintendo - Game Boy"], [psp, "41", "Sony - PlayStation Portable"], [gbc, "6", "Nintendo - Game Boy Color"], [gba, "5", "Nintendo - Game Boy Advance"], [cube, "16", "Nintendo GameCube"], [wii, "19", "Nintendo Wii"]] as const) {
    assert.equal(theme.matches({ platformId: id }), true);
    assert.equal(theme.matches({ platformLabel: label }), true);
    assert.equal(theme.matches({ platformId: "2", platformLabel: label }), false);
    assert.equal(theme.matches({ title: "Game Boy Advance and GameCube" }), false);
  }
  assert.equal(gbc.matches({ platformLabel: "GBC" }), true);
  assert.equal(gbc.matches({ platformLabel: "Game Boy" }), false);
  assert.equal(gbc.matches({ platformId: "4", platformLabel: "GBC" }), false);
  assert.equal(gbc.matches({ platformId: "5", platformLabel: "GBC" }), false);
  assert.equal(gba.matches({ platformLabel: "Game Boy Color" }), false);
  assert.equal(cube.matches({ platformLabel: "Wii" }), false);
  assert.equal(wii.matches({ platformLabel: "Wii U" }), false);
  assert.equal(wii.matches({ platformId: "20", platformLabel: "Wii" }), false);
  assert.equal(nintendo.isNativeGbaAchievementPlatform({ platformId: "5" }), true);
  assert.equal(nintendo.isNativeGbaAchievementPlatform({ platformId: "16", platformLabel: "GBA" }), false);

  const projection = { title: "Verified RA title", mode: "hardcore", boxArtImageUrl: "cover.png",
    achievements: [{ points: 15, isUnlocked: true }, { points: 5, isUnlocked: false }] };
  const model = { nAchieved: 3, nTotal: 7, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  for (const [theme, key, wordmark, artwork] of [
    [nds, "nds", "Nintendo DS", "nintendo-ds.svg"],
    [gb, "gb", "Game Boy", "game-boy.svg"], [psp, "psp", "PSP", "psp.svg"],
    [gbc, "gbc", "Game Boy Color", "game-boy-color.svg"],
    [wii, "wii", "Wii", "wii.svg"], [gba, "gba", "Game Boy Advance", "game-boy-advance.svg"], [cube, "gamecube", "GameCube", "nintendo-gamecube.svg"],
  ] as const) {
    const markup = renderToStaticMarkup(createElement(["gb", "psp", "nds"].includes(key) ? handheld.NativeHandheldHeroContent : nintendo.NativeNintendoHeroContent, {
      platform: key, projection, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
    }));
    assert.match(markup, new RegExp('data-ac-native-achievement-hero="' + key + '"', "u"));
    assert.ok(markup.includes('src="' + artwork + '" alt="' + wordmark + '"'));
    assert.match(markup, /value="3" max="7"/u);
    assert.match(markup, /RetroAchievements · Hardcore/u);
    assert.match(markup, /src="cover\.png"/u);
    for (const surface of ["library", "overlay"]) {
      assert.match(renderToStaticMarkup(createElement(theme.Summary, { surface, projection, model })),
        new RegExp('data-ac-native-achievement-hero-anchor="' + key + '"', "u"));
    }
  }

  const firstUnlock = Date.parse("2026-08-30T12:06:00Z") / 1000;
  const lastUnlock = Date.parse("2026-08-31T12:06:00Z") / 1000;
  const baseModel = { ...model, nAchieved: 1, nTotal: 2,
    vecHighlight: [{ strID: "ra:501", strName: "Latest base unlock", bAchieved: true, rtUnlocked: firstUnlock }] };
  const subsets = [
    { id: 32, name: "Bonus Challenges", projection: { ...projection, achievements: [{ points: 9, isUnlocked: true }] },
      model: { ...model, nAchieved: 1, nTotal: 1,
        vecHighlight: [{ strID: "ra:502", strName: "Latest bonus unlock", bAchieved: true, rtUnlocked: lastUnlock }] } },
    { id: 33, name: "Expert Challenges", projection: { ...projection, achievements: [{ points: 6, isUnlocked: false }] },
      model: { ...model, nAchieved: 0, nTotal: 1 } },
  ];
  for (const platform of ["gamecube", "gba", "wii", "gbc", "gb", "psp", "nds"]) for (const layout of ["compact", "expanded"]) {
    const renderHero = (selectedId: number | undefined, hasSubsets = true, mastered = false, setsPending = false) => renderToStaticMarkup(
      createElement(controls.nativeRaAchievementSetFilter.Provider, { value: { selectedId, select: () => {} } },
        createElement(["gb", "psp", "nds"].includes(platform) ? handheld.NativeHandheldHeroContent : nintendo.NativeNintendoHeroContent, { platform, projection,
          model: mastered ? { ...baseModel, nAchieved: 2 } : baseModel, subsets: hasSubsets ? subsets : [],
          setsPending, layout, host: { title: "Shortcut", portrait: false, pane: {} } })));
    const baseGame = renderHero(0);
    assert.match(baseGame, /value="1" max="2"/u);
    assert.match(baseGame, /Points · 15 \/ 20/u);
    assert.match(baseGame, /Latest base unlock/u);
    assert.doesNotMatch(baseGame, /Latest bonus unlock/u);
    const bonus = renderHero(32);
    assert.match(bonus, /value="1" max="1"/u);
    assert.match(bonus, /Points · 9 \/ 9/u);
    assert.match(bonus, /Latest bonus unlock/u);
    assert.match(bonus, /<time[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
    assert.doesNotMatch(bonus, /Latest base unlock/u);
    const unearned = renderHero(33);
    assert.match(unearned, /value="0" max="1"/u);
    assert.doesNotMatch(unearned, /Latest (?:base|bonus) unlock/u);
    const all = renderHero(undefined);
    assert.match(all, /value="2" max="4"/u);
    assert.match(all, /Points · 24 \/ 35/u);
    assert.match(all, /Latest bonus unlock/u);
    assert.doesNotMatch(renderHero(undefined, false), /ac-native-hero-sets/u);
    assert.doesNotMatch(bonus, /data-fixture-mastery/u);
    assert.match(renderHero(0, false, true), /data-fixture-mastery/u);
    assert.doesNotMatch(renderHero(0, false, true, true), /data-fixture-mastery/u);
  }

  for (const [theme, key] of [[gb, "gb"], [psp, "psp"], [nds, "nds"]] as const) {
    theme.preference.set(false);
    assert.equal(saved.get("ac-" + key + "-native-achievement-style"), "steam");
    for (const surface of ["library", "overlay"]) {
      assert.equal(renderToStaticMarkup(createElement(theme.Summary, { surface, projection, model })), "");
    }
    theme.preference.set(true);
  }
  assert.equal(nintendo.gbcAchievementStylePreference.read(), true);
  nintendo.gbcAchievementStylePreference.set(false);
  assert.equal(saved.get("ac-gbc-native-achievement-style"), "steam");
  for (const surface of ["library", "overlay"]) {
    assert.equal(renderToStaticMarkup(createElement(gbc.Summary, { surface, projection, model })), "");
  }
  nintendo.gbcAchievementStylePreference.set(true);
  assert.equal(nintendo.wiiAchievementStylePreference.read(), true);
  nintendo.wiiAchievementStylePreference.set(false);
  assert.equal(saved.get("ac-wii-native-achievement-style"), "steam");
  for (const surface of ["library", "overlay"]) {
    assert.equal(renderToStaticMarkup(createElement(wii.Summary, { surface, projection, model })), "");
  }
  assert.equal(nintendo.gameCubeAchievementStylePreference.read(), true);
  nintendo.wiiAchievementStylePreference.set(true);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(gba.render((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>GBA style/u);
  assert.ok(setEnabled);
  assert.equal(nintendo.gbaAchievementStylePreference.read(), true);
  setEnabled(false);
  assert.equal(saved.get("ac-gba-native-achievement-style"), "steam");
  assert.equal(nintendo.gbaAchievementStylePreference.read(), false);
  assert.equal(nintendo.gameCubeAchievementStylePreference.read(), true);
  for (const surface of ["library", "overlay"]) {
    assert.equal(renderToStaticMarkup(createElement(gba.Summary, { surface, projection, model })), "");
    assert.match(renderToStaticMarkup(createElement(cube.Summary, { surface, projection, model })), /hero-anchor="gamecube"/u);
  }
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    assert.match(nativeSteamText("gbStyle", undefined, locale), /Game Boy/u);
    assert.match(nativeSteamText("ndsStyle", undefined, locale), /DS/u);
    assert.match(nativeSteamText("pspStyle", undefined, locale), /PSP/u);
    assert.match(nativeSteamText("gbcStyle", undefined, locale), /GBC/u);
    assert.match(nativeSteamText("gbaStyle", undefined, locale), /GBA/u);
    assert.match(nativeSteamText("wiiStyle", undefined, locale), /Wii/u);
    assert.match(nativeSteamText("gameCubeStyle", undefined, locale), /GameCube/u);
  }
});
