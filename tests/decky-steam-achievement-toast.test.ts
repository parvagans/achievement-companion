import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAchievementCompanionSettings, parseAchievementCompanionSettings, serializeAchievementCompanionSettings } from "../src/core/settings";
import {
  createSteamAchievementToastListener, readSteamAchievementToastStats, readSteamAchievementUnlock,
} from "../src/platform/decky/decky-steam-achievement-toast-events";
import { components } from "./helpers/decky-component-declarations";

const time = 1797177600000;
const achievement = (strID: string, rtUnlocked = time / 1000) => ({
  strID, strName: strID, bAchieved: true, rtUnlocked, strImage: "https://cdn.cloudflare.steamstatic.com/icon.jpg",
});
const event = (id: string, seconds?: number) => ({ unAppID: 2218750, achievement: achievement(id, seconds) });

test("Steam preference readers distinguish disabled, enabled and unknown", async () => {
  const { readSteamAchievementToastSetting, readSteamAchievementSoundSetting } = await components(
    "decky-steam-achievement-toast-runtime.ts", ["readSteamToggle", "readSteamAchievementToastSetting", "readSteamAchievementSoundSetting"], {},
  );
  for (const [value, expected] of [[false, "disabled"], [true, "enabled"], [undefined, "unknown"], ["false", "unknown"]]) {
    const runtime = { settingsStore: { clientSettings: { achievement_notification_toast: value, achievement_notification_sound: value } } };
    assert.equal(readSteamAchievementToastSetting(runtime), expected);
    assert.equal(readSteamAchievementSoundSetting(runtime), expected);
  }
  const split = { settingsStore: { clientSettings: { achievement_notification_toast: false, achievement_notification_sound: true } } };
  assert.equal(readSteamAchievementToastSetting(split), "disabled");
  assert.equal(readSteamAchievementSoundSetting(split), "enabled");
});

test("only fresh native Steam unlocks qualify and completion uses the full owned list", () => {
  const unlock = readSteamAchievementUnlock(event("New"), time, time - 1000);
  assert.ok(unlock);
  assert.equal(readSteamAchievementUnlock({ ...event("Shortcut"), unAppID: 3308793556 }, time, time - 1000), undefined);
  assert.equal(readSteamAchievementUnlock({ ...event("Progress"), achievement: { ...achievement("Progress"), bAchieved: false } }, time, time - 1000), undefined);
  assert.equal(readSteamAchievementUnlock(event("Old", time / 1000 - 20), time, time - 21_000), undefined);
  assert.equal(readSteamAchievementUnlock(event("Before startup", time / 1000 - 1), time, time), undefined);
  assert.equal(readSteamAchievementUnlock(event("Future", time / 1000 + 2), time, time), undefined);

  const full = { result: 1, data: { rgAchievements: [achievement("Older", time / 1000 - 1), { ...achievement("New"), flAchieved: 7.5 }] } };
  assert.deepEqual(readSteamAchievementToastStats(full, unlock), { total: 2, globalRate: 7.5 });
  const future = { result: 1, data: { rgAchievements: [achievement("New"), achievement("Later", time / 1000 + 1)] } };
  assert.equal(readSteamAchievementToastStats(future, unlock).total, undefined);
  const partial = { result: 1, data: { rgAchievements: [achievement("New"), { ...achievement("Locked"), bAchieved: false }] } };
  assert.equal(readSteamAchievementToastStats(partial, unlock).total, undefined);
  assert.equal(readSteamAchievementToastStats({ result: 1, data: { rgAchievements: [achievement("Other")] } }, unlock).total, undefined);
});

test("a native popup setting change cancels pending AC notifications and never replays them", async context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let allowed = false;
  let readCount = 0;
  let release: (() => void) | undefined;
  const shown: [string, number | undefined][] = [];
  let dismissed = false;
  const listener = createSteamAchievementToastListener({
    currentViewer: () => "steam-account", canShow: () => allowed, now: () => time,
    getDetails: async unlock => {
      readCount++;
      if (unlock.id === "Pending") await new Promise<void>(resolve => { release = resolve; });
      return { ...unlock, game: "Test", total: 10 };
    },
    show: async unlock => { shown.push([unlock.id, unlock.total]); return { dismiss: () => { dismissed = true; }, id: "" } as never; },
  });
  const tick = async (ms: number) => { context.mock.timers.tick(ms); for (let i=0; i<6; i++) await Promise.resolve(); };
  listener.onUnlock(event("Steam on"));
  await tick(200);
  assert.equal(readCount, 0);
  allowed = true;
  listener.settingsChanged();
  listener.onUnlock(event("Pending"));
  await tick(200);
  assert.equal(readCount, 1);
  allowed = false;
  listener.settingsChanged();
  release?.();
  await tick(5000);
  assert.deepEqual(shown, []);
  allowed = true;
  listener.settingsChanged();
  listener.onUnlock(event("Pending"));
  listener.onUnlock(event("First"));
  listener.onUnlock(event("First"));
  listener.onUnlock(event("Last"));
  await tick(200);
  assert.deepEqual(shown, [["First", undefined]]);
  await tick(4600);
  assert.deepEqual(shown, [["First", undefined], ["Last", 10]]);
  listener.dispose();
  assert.equal(dismissed, true);
});

test("Steam unlock audio and completion audio persist independently of emulator settings", () => {
  const defaults = normalizeAchievementCompanionSettings({});
  assert.equal(defaults.steamAchievementToastsEnabled, false);
  const changed = normalizeAchievementCompanionSettings({
    steamAchievementToastsEnabled: true,
    steamAchievementToast: { sound: "custom", customSoundName: "unlock.wav", completionSound: "custom", completionSoundName: "complete.ogg",
      size: "large", position: "top-right", style: "rpcs3" },
  });
  assert.equal(changed.steamAchievementToastsEnabled, true);
  assert.deepEqual(parseAchievementCompanionSettings(serializeAchievementCompanionSettings(changed)).steamAchievementToast, changed.steamAchievementToast);
  assert.equal(changed.steamAchievementToast.customSoundName, "unlock.wav");
  assert.equal(changed.steamAchievementToast.completionSoundName, "complete.ogg");
  assert.deepEqual(changed.emulatorToastByConsole, defaults.emulatorToastByConsole);
});
