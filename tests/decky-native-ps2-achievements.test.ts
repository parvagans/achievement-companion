import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("PS2 style uses a verified platform and persists independently of achievement data", () => {
  const saved = new Map<string, string>([["ac-rpcs3-native-achievement-style", "ps3"]]);
  const { exports: preference } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => saved.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { saved.set(key, value); return true; },
    },
  });
  const sets = loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports;
  const hero = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-hero.tsx", {
    "./decky-native-achievement-hero-sets": sets,
  }).exports;
  const load = () => loadLocalComponent("src/platform/decky/decky-native-ps2-achievements.tsx", {
    "./assets/achievement-badge/ps2.svg": "ps2.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  const theme = load();
  assert.equal(theme.isNativePs2AchievementPlatform({ platformId: "21", platformLabel: "Unknown" }), true);
  assert.equal(theme.isNativePs2AchievementPlatform({ platformLabel: "PlayStation 2" }), true);
  assert.equal(theme.isNativePs2AchievementPlatform({ platformId: "12", platformLabel: "PlayStation 2" }), false);
  assert.equal(theme.isNativePs2AchievementPlatform({ title: "God of War II" }), false);
  const projection = Object.freeze({ earned: 3, total: 56, mode: "hardcore" });
  const model = { nAchieved: 3, nTotal: 56, vecHighlight: [], vecAchievedHidden: [], vecUnachieved: [] };
  const render = (component: typeof theme) => renderToStaticMarkup(createElement(component.NativePs2AchievementSummary, { projection, model }));
  assert.match(render(theme), /data-ac-native-achievement-hero-anchor="ps2"/u);
  const content = (subsets?: readonly unknown[]) => renderToStaticMarkup(createElement(theme.NativePs2HeroContent, {
    projection, model, subsets, layout: "compact", host: { title: "Native PS2 title", portrait: false, pane: {} },
  }));
  assert.match(content(), /<progress[^>]*value="3" max="56"/u);
  assert.match(content(), /RetroAchievements · Hardcore/u);
  assert.match(content(), /data-ac-native-achievement-hero="ps2"/u);
  assert.doesNotMatch(content(), /Trophy/u);
  const aggregate = content([{ id: 5115, name: "Challenge set", model: { ...model, nAchieved: 1, nTotal: 10 } }]);
  assert.match(aggregate, /<progress[^>]*value="4" max="66"/u);
  assert.match(aggregate, /Achievement sets/u);
  assert.match(aggregate, /aria-expanded="false"/u);
  assert.equal((aggregate.match(/<progress/gu) ?? []).length, 1);
  let change: ((enabled: boolean) => void) | undefined;
  const toggle = renderToStaticMarkup(theme.renderPs2StyleToggle((label: string, enabled: boolean, update: typeof change) => {
    change = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  }));
  assert.match(toggle, /aria-pressed="true"[^>]*>PS2 style/u);
  change?.(false);
  assert.equal(render(theme), "");
  assert.equal(render(load()), "");
  assert.equal(saved.get("ac-rpcs3-native-achievement-style"), "ps3");
  assert.deepEqual(projection, { earned: 3, total: 56, mode: "hardcore" });
});
