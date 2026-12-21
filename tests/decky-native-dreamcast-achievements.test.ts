import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("the Dreamcast theme verifies platform identity and preserves counts, mode, points and its own preference", () => {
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
  const { exports: controls } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-controls.ts");
  const dates = { NativeAchievementUnlockTime: () => createElement("time", null, "Regional timestamp") };
  const setProgressHero = loadLocalComponent("src/platform/decky/decky-native-ra-set-progress-hero.tsx", {
    "./decky-native-achievement-dates": dates,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  const dreamcast = loadLocalComponent("src/platform/decky/decky-native-dreamcast-achievements.tsx", {
    "./assets/achievement-badge/dreamcast.svg": "dreamcast.svg",
    "./assets/achievement-badge/dreamcast-controller.svg": "dreamcast-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": dates,
    "./decky-native-achievement-mastery-foil": {
      NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS: "",
      NativeAchievementMasteryFoil: () => createElement("aside", { "data-fixture-mastery": "" }),
    },
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
    "./decky-native-ra-set-progress-hero": setProgressHero,
  }).exports;
  const matches = dreamcast.isNativeDreamcastAchievementPlatform;
  for (const platformLabel of ["Sega Dreamcast", "Dreamcast", "Sega - Dreamcast", "DC"]) {
    assert.equal(matches({ platformLabel }), true);
    assert.equal(matches({ platformLabel, platformId: "1" }), false);
  }
  assert.equal(matches({ platformId: "40" }), true);
  for (const platformLabel of ["Sega CD", "Sega Saturn", "Mega Drive", "Sega Naomi"]) {
    assert.equal(matches({ platformLabel }), false);
  }
  assert.equal(matches({ title: "Dreamcast" }), false);
  const projection = { title: "Sonic Adventure", mode: "hardcore", boxArtImageUrl: "cover.png",
    achievements: [{ points: 15, isUnlocked: true }, { points: 10, isUnlocked: false }] };
  const model = { nAchieved: 1, nTotal: 2, vecHighlight: [], vecUnachieved: [], vecAchievedHidden: [] };
  const render = (surface = "library") => renderToStaticMarkup(createElement(dreamcast.NativeDreamcastAchievementSummary, { projection, model, surface }));
  assert.match(render(), /data-ac-native-achievement-hero-anchor="dreamcast"/u);
  assert.match(render("overlay"), /data-ac-native-achievement-hero-anchor="dreamcast"/u);
  const content = (achievements: readonly { points?: number; isUnlocked: boolean }[] = projection.achievements) => renderToStaticMarkup(createElement(dreamcast.NativeDreamcastHeroContent, {
    projection: { ...projection, achievements }, model, layout: "compact", host: { title: "Shortcut", portrait: false, pane: {} },
  }));
  assert.match(content(), /data-ac-native-achievement-hero="dreamcast"/u);
  assert.match(content(), /src="dreamcast\.svg" alt="Dreamcast"/u);
  assert.match(content(), /src="cover\.png"/u);
  assert.match(content(), /value="1" max="2"/u);
  assert.match(content(), /RetroAchievements · Hardcore/u);
  assert.match(content(), /Points · 15 \/ 25/u);
  assert.doesNotMatch(content([{ isUnlocked: true }]), /ac-dreamcast-hero-points/u);
  const subset = { id: 32, name: "Bonus Challenges", projection: { ...projection, achievements: [{ points: 2, isUnlocked: true }] },
    model: { ...model, nTotal: 1, vecHighlight: [{ strName: "Latest bonus", bAchieved: true, rtUnlocked: 150 }] } };
  const withSet = (selectedId?: number, setsPending = false, base = model, layout = "compact") => renderToStaticMarkup(createElement(controls.nativeRaAchievementSetFilter.Provider,
    { value: { selectedId, select: () => {} } }, createElement(dreamcast.NativeDreamcastHeroContent, {
      projection, model: base, subsets: [subset], layout, host: { title: "Shortcut", portrait: false, pane: {} }, setsPending,
    })));
  const expanded = withSet(32, false, model, "expanded");
  assert.match(expanded, /data-layout="expanded"/u);
  assert.match(expanded, /value="1" max="1"/u);
  assert.match(expanded, /Bonus Challenges.*Points · 2 \/ 2.*Latest bonus/u);
  assert.match(withSet(), /value="2" max="3"/u);
  assert.match(withSet(0), /value="1" max="2"/u);
  assert.doesNotMatch(withSet(0), /Latest bonus/u);
  assert.match(withSet(32), /value="1" max="1"/u);
  assert.match(withSet(32), /Bonus Challenges.*Points · 2 \/ 2.*Latest bonus/u);
  assert.doesNotMatch(withSet(32), /data-fixture-mastery/u);
  assert.match(withSet(9999), /value="2" max="3"/u);
  assert.match(withSet(32, false, { ...model, nAchieved: 2 }), /data-fixture-mastery/u);
  assert.doesNotMatch(withSet(32, true, { ...model, nAchieved: 2 }), /data-fixture-mastery/u);
  let setEnabled: ((enabled: boolean) => void) | undefined;
  const toggle = renderToStaticMarkup(dreamcast.renderDreamcastStyleToggle((label: string, enabled: boolean, update: typeof setEnabled) => {
    setEnabled = update;
    return createElement("button", { "aria-pressed": enabled }, label);
  }));
  assert.match(toggle, /aria-pressed="true"[^>]*>Dreamcast style/u);
  setEnabled?.(false);
  assert.equal(render(), "");
  assert.equal(render("overlay"), "");
  assert.equal(saved.get("ac-dreamcast-native-achievement-style"), "steam");
  assert.equal(saved.get("ac-ps2-native-achievement-style"), "ps2");
});
