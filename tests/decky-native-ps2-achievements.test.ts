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
  const { exports: controls } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-controls.ts");
  const { exports: dates } = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  });
  const { exports: setProgressHero } = loadLocalComponent("src/platform/decky/decky-native-ra-set-progress-hero.tsx", {
    "./decky-native-achievement-dates": dates,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
  });
  const load = () => loadLocalComponent("src/platform/decky/decky-native-ps2-achievements.tsx", {
    "./assets/achievement-badge/ps2.svg": "ps2.svg",
    "./assets/achievement-badge/ps2-controller.svg": "ps2-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-set-progress-hero": setProgressHero,
    "./decky-native-achievement-mastery-foil": {
      NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS: "",
      NativeAchievementMasteryFoil: () => createElement("aside", { "data-fixture-mastery": "" }),
    },
  }).exports;
  const theme = load();
  assert.equal(theme.isNativePs2AchievementPlatform({ platformId: "21", platformLabel: "Unknown" }), true);
  assert.equal(theme.isNativePs2AchievementPlatform({ platformLabel: "PlayStation 2" }), true);
  assert.equal(theme.isNativePs2AchievementPlatform({ platformId: "12", platformLabel: "PlayStation 2" }), false);
  assert.equal(theme.isNativePs2AchievementPlatform({ title: "God of War II" }), false);
  const achievementRows = (earned: number, total: number) => Array.from({ length: total }, (_, index) =>
    ({ points: 5, isUnlocked: index < earned }));
  const projection = Object.freeze({ earned: 3, total: 56, mode: "hardcore", boxArtImageUrl: "cover.png",
    achievements: achievementRows(3, 56) });
  const originalProjection = JSON.stringify(projection);
  const baseDate = Date.parse("2026-08-30T12:06:00Z") / 1000;
  const subsetDate = Date.parse("2026-08-31T12:06:00Z") / 1000;
  const model = { nAchieved: 3, nTotal: 56, vecAchievedHidden: [], vecUnachieved: [],
    vecHighlight: [{ strID: "ra:501", strName: "Latest base unlock", bAchieved: true, rtUnlocked: baseDate }] };
  const subsets = [
    { id: 5115, name: "Challenge set", projection: { ...projection, achievements: achievementRows(1, 10) },
      model: { ...model, nAchieved: 1, nTotal: 10,
        vecHighlight: [{ strID: "ra:502", strName: "Latest challenge unlock", bAchieved: true, rtUnlocked: subsetDate }] } },
    { id: 5116, name: "Expert set", projection: { ...projection, achievements: achievementRows(0, 3) },
      model: { ...model, nAchieved: 0, nTotal: 3, vecHighlight: [] } },
  ];
  const render = (component: typeof theme, surface: string) => renderToStaticMarkup(
    createElement(component.NativePs2AchievementSummary, { projection, model, surface }));
  for (const surface of ["library", "overlay"]) assert.match(render(theme, surface), /data-ac-native-achievement-hero-anchor="ps2"/u);
  const content = (props = {}) => renderToStaticMarkup(createElement(theme.NativePs2HeroContent, {
    projection, model, layout: "compact", host: { title: "Native PS2 title", portrait: false, pane: {} }, ...props,
  }));
  assert.match(content(), /src="ps2\.svg" alt="PlayStation 2"/u);
  assert.match(content(), /src="cover\.png"/u);
  assert.match(content(), /<progress[^>]*value="3" max="56"/u);
  assert.match(content(), /RetroAchievements · Hardcore/u);
  assert.match(content(), /data-ac-native-achievement-hero="ps2"/u);
  assert.doesNotMatch(content(), /Trophy|ac-native-hero-sets/u);
  const aggregate = content({ subsets: subsets.slice(0, 1) });
  assert.match(aggregate, /<progress[^>]*value="4" max="66"/u);
  assert.match(aggregate, /Achievement sets/u);
  assert.match(aggregate, /aria-expanded="false"/u);
  assert.equal((aggregate.match(/<progress/gu) ?? []).length, 1);
  for (const layout of ["compact", "expanded"]) {
    const renderScoped = (selectedId: number | undefined, options = {}) => renderToStaticMarkup(
      createElement(controls.nativeRaAchievementSetFilter.Provider, { value: { selectedId, select: () => {} } },
        createElement(theme.NativePs2HeroContent, { projection, model, subsets, layout,
          host: { title: "Native PS2 title", portrait: false, pane: {} }, ...options })));
    const baseGame = renderScoped(0);
    assert.match(baseGame, /value="3" max="56"/u);
    assert.match(baseGame, /Points · 15 \/ 280/u);
    assert.match(baseGame, /Latest base unlock/u);
    assert.doesNotMatch(baseGame, /Latest challenge unlock/u);
    const challenge = renderScoped(5115);
    assert.match(challenge, /value="1" max="10"/u);
    assert.match(challenge, /Points · 5 \/ 50/u);
    assert.match(challenge, /Latest challenge unlock/u);
    assert.match(challenge, /<time[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
    assert.doesNotMatch(challenge, /Latest base unlock|data-fixture-mastery/u);
    const expert = renderScoped(5116);
    assert.match(expert, /value="0" max="3"/u);
    assert.doesNotMatch(expert, /Latest (?:base|challenge) unlock/u);
    const allSets = renderScoped(undefined);
    assert.match(allSets, /value="4" max="69"/u);
    assert.match(allSets, /Points · 20 \/ 345/u);
    assert.match(allSets, /Latest challenge unlock/u);
    const mastered = { model: { ...model, nAchieved: 56 }, subsets: [] };
    assert.match(renderScoped(0, mastered), /data-fixture-mastery/u);
    assert.doesNotMatch(renderScoped(0, { ...mastered, setsPending: true }), /data-fixture-mastery/u);
    assert.doesNotMatch(renderScoped(0, { ...mastered, projection: { ...projection, mode: "softcore" } }), /data-fixture-mastery/u);
  }
  let change: ((enabled: boolean) => void) | undefined;
  const toggle = renderToStaticMarkup(theme.renderPs2StyleToggle((label: string, enabled: boolean, update: typeof change) => {
    change = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  }));
  assert.match(toggle, /aria-pressed="true"[^>]*>PS2 style/u);
  assert.ok(change);
  assert.equal(theme.ps2AchievementStylePreference.read(), true);
  change(false);
  assert.equal(theme.ps2AchievementStylePreference.read(), false);
  for (const surface of ["library", "overlay"]) {
    assert.equal(render(theme, surface), "");
    assert.equal(render(load(), surface), "");
  }
  assert.equal(saved.get("ac-rpcs3-native-achievement-style"), "ps3");
  assert.equal(JSON.stringify(projection), originalProjection);
});
