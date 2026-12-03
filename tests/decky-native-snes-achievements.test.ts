import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("SNES style uses verified Nintendo platform identity, shared RetroAchievements progress, and a separate switch", () => {
  const saved = new Map<string, string>([["ac-n64-native-achievement-style", "n64"]]);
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
  const { exports: snes } = loadLocalComponent("src/platform/decky/decky-native-snes-achievements.tsx", {
    "./assets/achievement-badge/super-nintendo.svg": "super-nintendo.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  });
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformId: "3" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "SNES/Super Famicom" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "Super Famicom" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformId: "5", platformLabel: "SNES" }), false);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "NES/Famicom" }), false);
  assert.equal(snes.isNativeSnesAchievementPlatform({ title: "Super Mario World" }), false);

  const projection = { title: "Super Mario World", mode: "softcore", boxArtImageUrl: "cover.png" };
  const model = { nAchieved: 1, nTotal: 2, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  const rendered = renderToStaticMarkup(createElement(snes.NativeSnesHeroContent, {
    projection, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(rendered, /src="super-nintendo\.svg" alt="Super Nintendo Entertainment System"/u);
  assert.match(rendered, /value="1" max="2"/u);
  assert.match(rendered, /RetroAchievements · Softcore/u);
  const summary = () => renderToStaticMarkup(createElement(snes.NativeSnesAchievementSummary, { projection, model }));
  assert.match(summary(), /data-ac-native-achievement-hero-anchor="snes"/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(snes.renderSnesStyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>SNES style/u);
  setEnabled?.(false);
  assert.equal(summary(), "");
  assert.equal(saved.get("ac-snes-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-n64-native-achievement-style"), "n64");
});
