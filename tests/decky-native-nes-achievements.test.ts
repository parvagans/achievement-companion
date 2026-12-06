import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("NES style verifies platform metadata and keeps its preference separate from SNES", () => {
  const saved = new Map<string, string>([["ac-snes-native-achievement-style", "snes"]]);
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
  const { exports: nes } = loadLocalComponent("src/platform/decky/decky-native-nes-achievements.tsx", {
    "./assets/achievement-badge/nintendo-entertainment-system.svg": "nintendo-entertainment-system.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  });
  assert.equal(nes.isNativeNesAchievementPlatform({ platformId: "7" }), true);
  assert.equal(nes.isNativeNesAchievementPlatform({ platformLabel: "Nintendo Entertainment System" }), true);
  assert.equal(nes.isNativeNesAchievementPlatform({ platformLabel: " NES / Famicom " }), true);
  assert.equal(nes.isNativeNesAchievementPlatform({ platformId: "3", platformLabel: "Nintendo Entertainment System" }), false);
  assert.equal(nes.isNativeNesAchievementPlatform({ platformLabel: "Super Nintendo Entertainment System" }), false);
  assert.equal(nes.isNativeNesAchievementPlatform({ title: "Super Mario Bros." }), false);
  const projection = { title: "Super Mario Bros.", mode: "hardcore", boxArtImageUrl: "cover.png" };
  const model = { nAchieved: 1, nTotal: 2, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  const content = renderToStaticMarkup(createElement(nes.NativeNesHeroContent, {
    projection, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(content, /src="nintendo-entertainment-system\.svg" alt="Nintendo Entertainment System"/u);
  assert.match(content, /value="1" max="2"/u);
  assert.match(content, /RetroAchievements · Hardcore/u);
  const render = () => renderToStaticMarkup(createElement(nes.NativeNesAchievementSummary, { projection, model, surface: "overlay" }));
  assert.match(render(), /data-ac-native-achievement-hero-anchor="nes"/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(nes.renderNesStyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>NES style/u);
  setEnabled?.(false);
  assert.equal(render(), "");
  assert.equal(saved.get("ac-nes-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-snes-native-achievement-style"), "snes");
});
