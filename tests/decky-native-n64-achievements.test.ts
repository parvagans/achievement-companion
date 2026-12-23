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
  const { exports: controls } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-controls.ts");
  const dates = { NativeAchievementUnlockTime: () => createElement("time", null, "Regional timestamp") };
  const setProgressHero = loadLocalComponent("src/platform/decky/decky-native-ra-set-progress-hero.tsx", {
    "./decky-native-achievement-dates": dates,
    "./decky-native-ra-achievement-controls": controls,
    "./decky-native-ra-achievement-hero": hero,
  }).exports;
  let nativeFilter: { id: string; groupid?: number | undefined } = { id: "locked" };
  const nativeProps = () => ({ typeFilter: nativeFilter, setTypeFilter: (update: (previous: typeof nativeFilter) => typeof nativeFilter) => {
    nativeFilter = update(nativeFilter);
  } });
  assert.equal(controls.readNativeRaAchievementSetFilter(nativeProps(), false).initializeBase, undefined);
  const initialFilter = controls.readNativeRaAchievementSetFilter(nativeProps(), true);
  initialFilter.initializeBase();
  assert.deepEqual(nativeFilter, { id: "locked", groupid: 0 });
  nativeFilter = { id: "locked", groupid: undefined };
  initialFilter.initializeBase();
  assert.deepEqual(nativeFilter, { id: "locked", groupid: undefined });
  assert.equal(controls.readNativeRaAchievementSetFilter(nativeProps(), true).initializeBase, undefined);
  const n64 = loadLocalComponent("src/platform/decky/decky-native-n64-achievements.tsx", {
    "./assets/achievement-badge/nintendo-64.svg": "nintendo-64.svg",
    "./assets/achievement-badge/n64-controller.svg": "n64-controller.svg",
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
  const subset = { id: 32, name: "Bonus Challenges", projection: { ...projection, achievements: [{ points: 2, isUnlocked: true }] },
    model: { ...model, nTotal: 1, vecHighlight: [{ strID: "bonus", flAchieved: 7, strName: "Latest bonus", bAchieved: true, rtUnlocked: 150 }] } };
  const withSet = (selectedId?: number, setsPending = false, base = model, layout = "compact") => renderToStaticMarkup(createElement(controls.nativeRaAchievementSetFilter.Provider,
    { value: { selectedId, select: () => {} } }, createElement(n64.NativeN64HeroContent, {
      projection, model: base, subsets: [subset], layout, host: { title: "Shortcut", portrait: false, pane: {} }, setsPending,
    })));
  const expanded = withSet(32, false, model, "expanded");
  assert.match(expanded, /data-layout="expanded"/u);
  assert.match(expanded, /ac-native-hero-rare.*1 rare/u);
  assert.doesNotMatch(withSet(0), /ac-native-hero-rare/u);
  assert.match(withSet(32), /ac-native-hero-rare.*1 rare/u);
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
