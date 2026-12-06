import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("the N64 theme verifies platform identity and preserves counts, mode, points and its own preference", () => {
  const saved = new Map<string, string>([["ac-ps2-native-achievement-style", "ps2"]]);
  const preference = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => saved.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { saved.set(key, value); return true; },
    },
  }).exports;
  const sets = loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports;
  const hero = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-hero.tsx", {
    "./decky-native-achievement-hero-sets": sets,
  }).exports;
  const n64 = loadLocalComponent("src/platform/decky/decky-native-n64-achievements.tsx", {
    "./assets/achievement-badge/nintendo-64.svg": "nintendo-64.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  assert.equal(n64.isNativeN64AchievementPlatform({ platformId: "2" }), true);
  assert.equal(n64.isNativeN64AchievementPlatform({ platformLabel: "Nintendo 64" }), true);
  assert.equal(n64.isNativeN64AchievementPlatform({ platformId: "21", platformLabel: "Nintendo 64" }), false);
  assert.equal(n64.isNativeN64AchievementPlatform({ title: "Super Mario 64" }), false);
  const projection = { title: "Super Mario 64", mode: "hardcore", boxArtImageUrl: "cover.png",
    achievements: [{ points: 15, isUnlocked: true }, { points: 10, isUnlocked: false }] };
  const model = { nAchieved: 1, nTotal: 2, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  const render = () => renderToStaticMarkup(createElement(n64.NativeN64AchievementSummary, { projection, model }));
  assert.match(render(), /data-ac-native-achievement-hero-anchor="n64"/u);
  const content = (achievements: readonly { points?: number; isUnlocked: boolean }[] = projection.achievements) => renderToStaticMarkup(createElement(n64.NativeN64HeroContent, {
    projection: { ...projection, achievements }, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(content(), /data-ac-native-achievement-hero="n64"/u);
  assert.match(content(), /src="nintendo-64\.svg" alt="Nintendo 64"/u);
  assert.match(content(), /src="cover\.png"/u);
  assert.match(content(), /value="1" max="2"/u);
  assert.match(content(), /RetroAchievements · Hardcore/u);
  assert.match(content(), /Points · 15 \/ 25/u);
  assert.doesNotMatch(content([{ isUnlocked: true }]), /ac-n64-hero-points/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  const toggle = renderToStaticMarkup(n64.renderN64StyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  }));
  assert.match(toggle, /aria-pressed="true"[^>]*>N64 style/u);
  setEnabled?.(false);
  assert.equal(render(), "");
  assert.equal(saved.get("ac-n64-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-ps2-native-achievement-style"), "ps2");
});
