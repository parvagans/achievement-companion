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
  const { exports: snes } = loadLocalComponent("src/platform/decky/decky-native-snes-achievements.tsx", {
    "./assets/achievement-badge/super-nintendo.svg": "super-nintendo.svg",
    "./assets/achievement-badge/snes-controller.svg": "snes-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-set-progress-hero": setProgressHero,
    "./decky-native-achievement-mastery-foil": {
      NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS: "",
      NativeAchievementMasteryFoil: () => createElement("aside", { "data-fixture-mastery": "" }),
    },
  });
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformId: "3" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "SNES/Super Famicom" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "Super Famicom" }), true);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformId: "5", platformLabel: "SNES" }), false);
  assert.equal(snes.isNativeSnesAchievementPlatform({ platformLabel: "NES/Famicom" }), false);
  assert.equal(snes.isNativeSnesAchievementPlatform({ title: "Super Mario World" }), false);

  const projection = { title: "Super Mario World", mode: "softcore", boxArtImageUrl: "cover.png",
    achievements: [{ points: 15, isUnlocked: true }, { points: 5, isUnlocked: false }] };
  const baseDate = Date.parse("2026-08-30T12:06:00Z") / 1000;
  const bonusDate = Date.parse("2026-08-31T12:06:00Z") / 1000;
  const model = { nAchieved: 1, nTotal: 2, vecUnachieved: [], vecAchievedHidden: [],
    vecHighlight: [{ strID: "ra:501", strName: "Latest base unlock", bAchieved: true, rtUnlocked: baseDate }] };
  const subsets = [
    { id: 32, name: "Bonus Challenges", projection: { ...projection, mode: "hardcore", achievements: [{ points: 9, isUnlocked: true }] },
      model: { ...model, nAchieved: 1, nTotal: 1,
        vecHighlight: [{ strID: "ra:502", strName: "Latest bonus unlock", bAchieved: true, rtUnlocked: bonusDate }] } },
    { id: 33, name: "Expert Challenges", projection: { ...projection, achievements: [{ points: 6, isUnlocked: false }] },
      model: { ...model, nAchieved: 0, nTotal: 1, vecHighlight: [] } },
  ];
  const rendered = renderToStaticMarkup(createElement(snes.NativeSnesHeroContent, {
    projection, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(rendered, /src="super-nintendo\.svg" alt="Super Nintendo Entertainment System"/u);
  assert.match(rendered, /src="cover\.png"/u);
  assert.match(rendered, /value="1" max="2"/u);
  assert.match(rendered, /RetroAchievements · Softcore/u);
  assert.doesNotMatch(rendered, /ac-native-hero-sets/u);
  for (const layout of ["compact", "expanded"]) {
    const renderScoped = (selectedId: number | undefined, options = {}) => renderToStaticMarkup(
      createElement(controls.nativeRaAchievementSetFilter.Provider, { value: { selectedId, select: () => {} } },
        createElement(snes.NativeSnesHeroContent, { projection, model, subsets, layout,
          host: { title: "Shortcut", portrait: false, pane: {} }, ...options })));
    const baseGame = renderScoped(0);
    assert.match(baseGame, /value="1" max="2"/u);
    assert.match(baseGame, /Points · 15 \/ 20/u);
    assert.match(baseGame, /Latest base unlock/u);
    assert.doesNotMatch(baseGame, /Latest bonus unlock/u);
    const bonus = renderScoped(32);
    assert.match(bonus, /value="1" max="1"/u);
    assert.match(bonus, /Points · 9 \/ 9/u);
    assert.match(bonus, /Latest bonus unlock/u);
    assert.match(bonus, /<time[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
    assert.doesNotMatch(bonus, /Latest base unlock|data-fixture-mastery/u);
    const unearned = renderScoped(33);
    assert.match(unearned, /value="0" max="1"/u);
    assert.doesNotMatch(unearned, /Latest (?:base|bonus) unlock/u);
    const allSets = renderScoped(undefined);
    assert.match(allSets, /value="2" max="4"/u);
    assert.match(allSets, /Points · 24 \/ 35/u);
    assert.match(allSets, /Latest bonus unlock/u);
    const complete = { model: { ...model, nAchieved: 2 }, subsets: [subsets[0]] };
    const mastered = { ...complete, projection: { ...projection, mode: "hardcore" } };
    assert.doesNotMatch(renderScoped(0, complete), /data-fixture-mastery/u);
    assert.match(renderScoped(0, mastered), /data-fixture-mastery/u);
    assert.doesNotMatch(renderScoped(0, { ...mastered, setsPending: true }), /data-fixture-mastery/u);
  }
  const summary = (surface: string) => renderToStaticMarkup(createElement(snes.NativeSnesAchievementSummary, { projection, model, surface }));
  for (const surface of ["library", "overlay"]) assert.match(summary(surface), /data-ac-native-achievement-hero-anchor="snes"/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  assert.match(renderToStaticMarkup(snes.renderSnesStyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  })), /aria-pressed="true"[^>]*>SNES style/u);
  assert.ok(setEnabled);
  assert.equal(snes.snesAchievementStylePreference.read(), true);
  setEnabled(false);
  assert.equal(snes.snesAchievementStylePreference.read(), false);
  for (const surface of ["library", "overlay"]) assert.equal(summary(surface), "");
  assert.equal(saved.get("ac-snes-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-n64-native-achievement-style"), "n64");
});
