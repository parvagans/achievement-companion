import { loadLocalComponent } from "./helpers/render-decky-component";
import test from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY as settingsKey } from "../src/core/settings";
import { loadDeckySettings } from "../src/platform/decky/decky-settings";
import { subscribeNativeGlobalStatsPreference } from "../src/platform/decky/decky-native-achievement-global-stats";
import { APP_VERSION } from "../src/generated/version";
import { applyPreset, deferPresetPrompt, presetChanges, presetPromptDue, presetState,
  presetValues, isDefaultPresetSetup, readPresetSnapshot, readPresetValues } from "../src/platform/decky/ac-settings-presets";
import { readLibraryOption, readNativeGlobalStatsPreference, writeLibraryOption, writeNativeGlobalStatsPreference } from "../src/platform/decky/decky-native-achievement-global-stats";

const viewer = "76561198000000001";
const other = "76561198000000002";
const values = new Map<string, string>();
let denied = "";
let canList = true;
let signedIn = viewer;
const exceptions = { theme: "ac-steam-decky", nativeSteamLanguage: "de", steamAchievementToastsEnabled: true,
  steamHuntersPersonalDataEnabled: false, restoreSteamToast: true,
  steamAchievementToast: { sound: "custom", size: "large" }, future: { option: "unchanged" } };
const initial = { ...exceptions, showGamePageAchievementBadge: false, steamToastBackdrop: true };
const saved = new Map(["localStorage", "friendStore"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
test.before(() => {
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    get length() { if (!canList) throw Error("Storage revoked"); return values.size; }, key: (i: number) => Array.from(values.keys())[i] ?? null,
    removeItem: (key: string) => values.delete(key),
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => {
      if (key === denied) throw Error("No space");
      values.set(key, value);
    },
  } });
  Object.defineProperty(globalThis, "friendStore", { configurable: true, value: {
    currentUserSteamID: { ConvertTo64BitString: () => signedIn },
  } });
});
test.after(() => {
  for (const [k,v] of saved) {
    if (v) Object.defineProperty(globalThis,k,v);
    else Reflect.deleteProperty(globalThis,k);
  }
});

test("preview and defer never write defaults on install or update", () => {
  assert.equal(presetPromptDue(viewer), true);
  assert.equal(presetState(viewer, readPresetValues(viewer)).selected, "custom");
  assert.equal(isDefaultPresetSetup(readPresetValues(viewer)), true);
  assert.equal(values.size, 0);
  values.set(settingsKey, JSON.stringify(initial));
  assert.equal(presetPromptDue(viewer), false, "upgrading an existing configuration skips onboarding");
  values.delete(settingsKey);
  values.set("ac-presets:v1:" + viewer + ":prompt", "0.52.0");
  assert.equal(presetPromptDue(viewer), false, "even an older prompt marker counts");
  values.set(settingsKey, JSON.stringify(initial));
  const old = readPresetValues(viewer);
  assert.equal(old.badge, false);
  assert.equal(isDefaultPresetSetup(old), false);
  assert.ok(presetChanges(old, presetValues("standard")).includes("badge"));
  assert.equal(deferPresetPrompt(viewer), true);
  assert.equal(presetPromptDue(viewer), false);
  assert.equal(presetPromptDue(other), false);
  assert.equal(values.get("ac-presets:v1:" + viewer + ":prompt"), APP_VERSION);
  assert.equal(values.get(settingsKey), JSON.stringify(initial));
});

test("preset differences cover all controlled switches, without opting in to personal lookups", () => {
  assert.deepEqual(presetChanges(presetValues("standard"), presetValues("enthusiast")), ["steamHuntersProfile", "backdrop"]);
  assert.deepEqual(presetChanges(presetValues("minimal"), presetValues("standard")).sort(),
    ["comparisons","metadata","milestones","pages","raGameStats","rates","steamHunters","styles","summaries"]);
  assert.equal(presetValues("minimal").badge, true);
});

test("apply handles system exceptions, custom edits and one-step restore without touching private choices", async () => {
  values.set(settingsKey, JSON.stringify(initial));
  values.set("achievement-companion:milestones:v1:rare", "off");
  writeLibraryOption(viewer, "hidden:steam", true);
  writeNativeGlobalStatsPreference(viewer, "retroachievements:77", false);
  values.set("ac-native-achievement-global-stats:" + viewer + ":steam", "on");
  await loadDeckySettings();
  const original = readPresetValues(viewer);
  const notifications: string[] = [];
  const stop = subscribeNativeGlobalStatsPreference(() => {
    notifications.push(presetState(viewer, readPresetValues(viewer)).selected);
  });
  assert.equal(await applyPreset(viewer, "minimal", original), true);
  stop();
  assert.deepEqual(notifications, ["minimal"], "one refresh after all preferences and the preset agree");
  assert.equal(presetState(viewer, readPresetValues(viewer)).selected, "minimal");
  assert.equal(readNativeGlobalStatsPreference(viewer, "steam"), false);
  assert.equal(readNativeGlobalStatsPreference(viewer, "new-system"), false);
  assert.equal(readNativeGlobalStatsPreference(other, "steam"), true);
  assert.equal(readLibraryOption(viewer, "hidden:steam"), true);
  assert.equal(readLibraryOption(viewer, "summaries"), false);
  assert.equal(readLibraryOption(viewer, "raGameStats"), false);
  assert.equal(readLibraryOption(other, "raGameStats"), true);
  assert.equal(values.get("achievement-companion:milestones:v1:rare"), "off");
  assert.deepEqual(JSON.parse(values.get(settingsKey)!), { ...exceptions, showGamePageAchievementBadge: true, steamToastBackdrop: false });
  writeLibraryOption(viewer, "comparisons", true);
  assert.equal(presetState(viewer, readPresetValues(viewer)).selected, "custom");
  assert.equal(await applyPreset(viewer, "restore", readPresetValues(viewer)), true);
  assert.deepEqual(readPresetValues(viewer), original);
  assert.deepEqual(JSON.parse(values.get(settingsKey)!), initial);
  assert.equal(presetState(viewer, readPresetValues(viewer)).previous, undefined);
  assert.equal(await applyPreset(viewer, "enthusiast", original), true);
  assert.equal(readNativeGlobalStatsPreference(viewer, "retroachievements:77"), true);
  assert.equal(JSON.parse(values.get(settingsKey)!).steamHuntersPersonalDataEnabled, false);
  assert.equal(await applyPreset(viewer, "standard", readPresetValues(viewer)), true);
  assert.equal(await applyPreset(viewer, "restore", readPresetValues(viewer)), true);
  assert.equal(presetState(viewer, readPresetValues(viewer)).selected, "enthusiast");
});

test("account changes, stale previews and failed saves cannot silently replace a setup", async () => {
  const snapshot = readPresetValues(viewer);
  signedIn = other;
  assert.equal(await applyPreset(viewer, "standard", snapshot), false);
  signedIn = viewer;
  writeLibraryOption(viewer, "metadata", !snapshot.metadata);
  assert.equal(await applyPreset(viewer, "minimal", snapshot), false);
  const before = readPresetValues(viewer);
  const state = presetState(viewer, before);
  const rawBefore = new Map(values);
  let notifications = 0;
  const stop = subscribeNativeGlobalStatsPreference(() => { notifications++; });
  denied = "ac-presets:v1:" + viewer;
  assert.equal(await applyPreset(viewer, "minimal", before), false);
  stop();
  denied = "";
  assert.equal(notifications, 0);
  assert.deepEqual(values, rawBefore, "rollback preserves unknown keys and absence as well as effective values");
  assert.deepEqual(readPresetValues(viewer), before);
  assert.deepEqual(presetState(viewer, before), state);
});

test("unreadable system overrides block both preview and apply until storage recovers", () => {
  const snapshot = readPresetSnapshot(viewer)!;
  const before = new Map(values);
  try {
    canList = false;
    assert.equal(readPresetSnapshot(viewer), undefined);
    assert.equal(applyPreset(viewer, "minimal", snapshot.values), false);
    assert.deepEqual(values, before);
  } finally {
    canList = true;
  }
  assert.deepEqual(readPresetSnapshot(viewer), snapshot);
});

test("welcome waits for a stable account and presents one dismissible prompt on a fresh install", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const doc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const original = new Map(values);
  const dialogs: { onClose(): void }[] = [];
  let busy = false;
  let active = viewer;
  let unmount: (() => void) | undefined;
  const { usePresetWelcome } = loadLocalComponent("src/platform/decky/ac-preset-panel.tsx", {
    react: { useEffect: (run: () => typeof unmount) => { unmount = run(); } },
    "./decky-compact-popup-state": { hasActiveDeckyCompactPopup: () => busy },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => active },
    "./decky-standard-modal": { openDeckyStandardModal: (dialog: typeof dialogs[number]) => dialogs.push(dialog) },
    "./decky-modal-scroll": {}, "./decky-steam-gamepad-focus": {},
    "./native-localization": { nativeSteamText: (key: string) => key },
  }).exports;
  const tick = () => context.mock.timers.tick(351);
  try {
    Object.defineProperty(globalThis, "document", { configurable: true, value: { querySelector: () => null } });
    values.clear();
    usePresetWelcome(viewer);
    unmount?.();
    tick();
    usePresetWelcome(viewer);
    active = other;
    tick();
    active = viewer;
    busy = true;
    usePresetWelcome(viewer);
    tick();
    busy = false;
    assert.equal(dialogs.length, 0);
    assert.equal(values.size, 0);
    usePresetWelcome(viewer);
    usePresetWelcome(viewer);
    tick();
    assert.equal(dialogs.length, 1);
    dialogs[0].onClose();
    usePresetWelcome(viewer);
    tick();
    assert.equal(dialogs.length, 1);
    assert.equal(presetPromptDue(other), false);
    values.set(settingsKey, JSON.stringify(initial));
    values.set("ac-presets:v1:" + viewer + ":prompt", "0.52.0");
    usePresetWelcome(viewer);
    tick();
    assert.equal(dialogs.length, 1);
    assert.equal(values.get(settingsKey), JSON.stringify(initial));
    assert.equal(presetPromptDue(viewer), false);
  } finally {
    if (doc) Object.defineProperty(globalThis, "document", doc);
    else Reflect.deleteProperty(globalThis, "document");
    values.clear();
    for (const [k, v] of original) values.set(k, v);
  }
});
