import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { nativeSteamText } from "../src/platform/decky/native-localization";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("GBA and GameCube use verified RA systems and keep independent theme toggles for both native views", () => {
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
  const nintendo = loadLocalComponent("src/platform/decky/decky-native-nintendo-achievements.tsx", {
    "./assets/achievement-badge/game-boy-advance.svg": "game-boy-advance.svg",
    "./assets/achievement-badge/nintendo-gamecube.svg": "nintendo-gamecube.svg",
    "./decky-native-console-style-preference": preferences,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  const [gba, cube] = nintendo.nativeNintendoAchievementThemes;
  for (const [theme, id, label] of [[gba, "5", "Nintendo - Game Boy Advance"], [cube, "16", "Nintendo GameCube"]] as const) {
    assert.equal(theme.matches({ platformId: id }), true);
    assert.equal(theme.matches({ platformLabel: label }), true);
    assert.equal(theme.matches({ platformId: "2", platformLabel: label }), false);
    assert.equal(theme.matches({ title: "Game Boy Advance and GameCube" }), false);
  }
  assert.equal(gba.matches({ platformLabel: "Game Boy Color" }), false);
  assert.equal(cube.matches({ platformLabel: "Wii" }), false);

  const projection = { title: "Verified RA title", mode: "hardcore", boxArtImageUrl: "cover.png" };
  const model = { nAchieved: 3, nTotal: 7, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  for (const [theme, key, wordmark, artwork] of [
    [gba, "gba", "Game Boy Advance", "game-boy-advance.svg"], [cube, "gamecube", "GameCube", "nintendo-gamecube.svg"],
  ] as const) {
    const markup = renderToStaticMarkup(createElement(nintendo.NativeNintendoHeroContent, {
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

  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(gba.render((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>GBA style/u);
  assert.ok(setEnabled);
  setEnabled(false);
  assert.equal(saved.get("ac-gba-native-achievement-style"), "steam");
  for (const surface of ["library", "overlay"]) {
    assert.equal(renderToStaticMarkup(createElement(gba.Summary, { surface, projection, model })), "");
    assert.match(renderToStaticMarkup(createElement(cube.Summary, { surface, projection, model })), /hero-anchor="gamecube"/u);
  }
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    assert.match(nativeSteamText("gbaStyle", undefined, locale), /GBA/u);
    assert.match(nativeSteamText("gameCubeStyle", undefined, locale), /GameCube/u);
  }
});
