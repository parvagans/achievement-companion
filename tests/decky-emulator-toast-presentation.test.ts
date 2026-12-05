import assert from "node:assert/strict";
import test from "node:test";
import {
  EMULATOR_TOAST_POSITIONS,
  normalizeAchievementCompanionSettings,
  serializeAchievementCompanionSettings,
} from "../src/core/settings";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import {
  emulatorToastSoundOptions,
  getEmulatorToastLayout,
  resolveEmulatorToastSound,
} from "../src/platform/decky/providers/emulator-toast-presentation";

test("toast settings retain defaults for older installs and round-trip custom values", () => {
  const defaults = normalizeAchievementCompanionSettings({});
  assert.equal(defaults.emulatorToastMode, "off");
  const defaultToast = { sound: "default", position: "default", size: "medium" };
  assert.deepEqual(defaults.emulatorToastByConsole, { xenia: defaultToast, rpcs3: defaultToast });
  const legacy = normalizeAchievementCompanionSettings({
    emulatorToastMode: "ac", emulatorToastSound: "custom", emulatorToastCustomSoundName: "clip.wav",
    emulatorToastPosition: "top-center", emulatorToastSize: "large",
  });
  const migrated = { sound: "custom", customSoundName: "clip.wav", position: "top-center", size: "large" };
  assert.deepEqual(legacy.emulatorToastByConsole, { xenia: migrated, rpcs3: migrated });
  const preferences = normalizeAchievementCompanionSettings({ ...legacy, emulatorToastByConsole: {
    xenia: { sound: "silent", position: "bottom-center", size: "small" }, rpcs3: migrated,
  } });
  assert.notDeepEqual(preferences.emulatorToastByConsole.xenia, preferences.emulatorToastByConsole.rpcs3);
  assert.deepEqual(normalizeAchievementCompanionSettings(JSON.parse(serializeAchievementCompanionSettings(preferences))), preferences);
  assert.deepEqual(normalizeAchievementCompanionSettings({
    emulatorToastMode: "other", emulatorToastSound: "other", emulatorToastPosition: "other", emulatorToastSize: "other",
  }), defaults);
});

test("console default placement is preserved and all six placements support each size", () => {
  const defaults = normalizeAchievementCompanionSettings({}).emulatorToastByConsole;
  assert.match(getEmulatorToastLayout("xenia", defaults.xenia).rules, /left: 50%[\s\S]*bottom: 28px[\s\S]*width: min\(420px/);
  assert.match(getEmulatorToastLayout("rpcs3", defaults.rpcs3).rules, /right: 16px[\s\S]*top: 16px[\s\S]*width: min\(328px/);
  for (const platform of ["xenia", "rpcs3"] as const) {
    for (const position of EMULATOR_TOAST_POSITIONS) {
      if (position === "default") continue;
      const [edge, horizontal] = position.split("-");
      const positions = { left: "left: 16px", center: "left: 50%", right: "right: 16px" };
      for (const size of ["small", "medium", "large"] as const) {
        const layout = getEmulatorToastLayout(platform, { position, size });
        assert.ok(layout.rules.includes(edge === "top" ? "top: 16px" : "bottom: 28px"));
        assert.ok(layout.rules.includes(positions[horizontal as keyof typeof positions]));
        assert.equal(layout.scale, { small: .82, medium: 1, large: 1.18 }[size]);
      }
    }
  }
});

test("custom audio plays alone and missing clips follow each console fallback", async () => {
  const clip = "data:audio/wav;base64,UklGRg==";
  const xenia = "data:audio/mpeg;base64,SUQz";
  const requests: unknown[][] = [];
  let custom: string | undefined = clip;
  let legacy: string | undefined = xenia;
  let ps3Default: string | undefined;
  setDeckyBackendCallImplementationForTests(async (route, ...args) => {
    requests.push([route, ...args]);
    if (route === "get_emulator_toast_sound") return custom;
    return route === "get_rpcs3_unlock_chime" ? ps3Default : legacy;
  });
  try {
    assert.equal(await resolveEmulatorToastSound("rpcs3", "chime"), "chime");
    const silent = await resolveEmulatorToastSound("xenia", "silent");
    assert.equal(silent, "silent");
    assert.deepEqual(emulatorToastSoundOptions(silent), { playSound: false, sound: 0, eType: 14 });
    assert.deepEqual(requests, []);
    assert.deepEqual(await resolveEmulatorToastSound("rpcs3", "custom"), { audio: clip });
    assert.deepEqual(await resolveEmulatorToastSound("xenia", "custom"), { audio: clip });
    assert.deepEqual(requests, [["get_emulator_toast_sound", "rpcs3"], ["get_emulator_toast_sound", "xenia"]]);
    assert.deepEqual(emulatorToastSoundOptions({ audio: clip }), { playSound: false, sound: 0, eType: 14 });
    custom = "data:text/html;base64,AA==";
    assert.equal(await resolveEmulatorToastSound("rpcs3", "custom"), "chime");
    ps3Default = "data:audio/mpeg;base64,SUQzBA==";
    assert.deepEqual(await resolveEmulatorToastSound("rpcs3", "default"), { audio: ps3Default });
    assert.deepEqual(await resolveEmulatorToastSound("xenia", "custom"), { audio: xenia });
    legacy = undefined;
    assert.deepEqual(emulatorToastSoundOptions(await resolveEmulatorToastSound("xenia", "default")), { playSound: true });
  } finally {
    setDeckyBackendCallImplementationForTests(undefined);
  }
});
