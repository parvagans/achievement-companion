import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("PS1 style verifies the original PlayStation and keeps its preference separate from PS2", () => {
  const saved = new Map<string, string>([["ac-ps2-native-achievement-style", "ps2"]]);
  const { exports: preference } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => saved.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { saved.set(key, value); return true; },
    },
  });
  const { exports: sets } = loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx");
  const { exports: hero } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-hero.tsx", {
    "./decky-native-achievement-hero-sets": sets,
  });
  const { exports: ps1 } = loadLocalComponent("src/platform/decky/decky-native-ps1-achievements.tsx", {
    "./assets/achievement-badge/playstation.svg": "playstation.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  });
  assert.equal(ps1.isNativePs1AchievementPlatform({ platformId: "12" }), true);
  assert.equal(ps1.isNativePs1AchievementPlatform({ platformLabel: "PlayStation" }), true);
  assert.equal(ps1.isNativePs1AchievementPlatform({ platformLabel: "PSX" }), true);
  assert.equal(ps1.isNativePs1AchievementPlatform({ platformId: "21", platformLabel: "PlayStation" }), false);
  assert.equal(ps1.isNativePs1AchievementPlatform({ platformLabel: "PlayStation Portable" }), false);
  assert.equal(ps1.isNativePs1AchievementPlatform({ title: "Spyro the Dragon" }), false);
  const projection = { title: "Spyro the Dragon", mode: "hardcore", boxArtImageUrl: "cover.png" };
  const model = { nAchieved: 1, nTotal: 2, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  const content = renderToStaticMarkup(createElement(ps1.NativePs1HeroContent, {
    projection, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(content, /src="playstation\.svg" alt="PlayStation"/u);
  assert.match(content, /value="1" max="2"/u);
  assert.match(content, /RetroAchievements · Hardcore/u);
  const render = () => renderToStaticMarkup(createElement(ps1.NativePs1AchievementSummary, { projection, model, surface: "overlay" }));
  assert.match(render(), /data-ac-native-achievement-hero-anchor="ps1"/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(ps1.renderPs1StyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>PS1 style/u);
  setEnabled?.(false);
  assert.equal(render(), "");
  assert.equal(saved.get("ac-ps1-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-ps2-native-achievement-style"), "ps2");
});
