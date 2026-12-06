import assert from "node:assert/strict";
import test from "node:test";
import type { EmulatorToastMode } from "../src/core/settings";
import { loadLocalComponent } from "./helpers/render-decky-component";

const shortcutId = 2_500_000_000;
const gameId = ((BigInt(shortcutId) << 32n) | 0x02000000n).toString();
const viewer = "76561198000000000";
const settle = () => new Promise(resolve => setImmediate(resolve));

function setup() {
  const launched: unknown[][] = [];
  const calls: unknown[][] = [];
  let running = false;
  const settings = { emulatorToastMode: "ac" as EmulatorToastMode, allowShadPs4NotificationMute: false };
  const apps = { RunGame: (...args: unknown[]) => { launched.push(args); } };
  const original = Symbol();
  let resolvePreparation: (() => void) | undefined;
  const { installEmulatorToastLaunchConfig, readEmulatorLaunchAppId } = loadLocalComponent(
    "src/platform/decky/providers/emulator-toast-launch-config.ts", {
      "@decky/ui": {
        callOriginal: original,
        replacePatch(object: typeof apps, property: "RunGame", handler: (args: unknown[]) => unknown) {
          const previous = object[property];
          object[property] = (...args) => { if (handler(args) === original) previous(...args); };
          return { unpatch: () => { object[property] = previous; } };
        },
      },
      "../decky-backend-bridge": {
        async callDeckyBackendMethod(method: string, ...args: unknown[]) {
          calls.push([method, ...args]);
          if (method === "restore_emulator_toast_config") return true;
          await new Promise<void>(resolve => { resolvePreparation = resolve; });
        },
      },
    },
  ).exports;
  const controller = installEmulatorToastLaunchConfig(
    apps, () => settings, (id: number) => id === shortcutId ? { provider: "shadps4", viewer } : undefined,
    () => running,
  );
  return { launched, calls, apps, settings, controller, readEmulatorLaunchAppId,
    running: (value: boolean) => { running = value; }, prepared: () => resolvePreparation?.() };
}

test("AC toast prepares the verified shortcut before Steam launches it and preserves launch arguments", async () => {
  const { apps, launched, calls, prepared, readEmulatorLaunchAppId } = setup();
  assert.equal(readEmulatorLaunchAppId(gameId), shortcutId);
  assert.equal(readEmulatorLaunchAppId("620"), undefined);
  assert.equal(readEmulatorLaunchAppId("99999999999999999999"), undefined);
  apps.RunGame("620", "", 0, 100);
  apps.RunGame(gameId, "", 0, 100);
  apps.RunGame(gameId, "", 0, 100);
  await settle();
  assert.deepEqual(launched, [["620", "", 0, 100]]);
  assert.deepEqual(calls, [["prepare_emulator_toast_config", {
    appid: String(shortcutId), steamId64: viewer, provider: "shadps4", allowShadPs4Notifications: false,
  }]]);
  prepared();
  await settle();
  assert.deepEqual(launched[1], [gameId, "", 0, 100]);
});

test("leaving AC toast waits for the emulator to close, then restores saved popup settings", async () => {
  const { settings, running, controller, calls, apps, launched } = setup();
  running(true);
  settings.emulatorToastMode = "off";
  controller.settingsChanged();
  await settle();
  assert.deepEqual(calls, []);
  running(false);
  controller.gameExited();
  await settle();
  assert.deepEqual(calls, [["restore_emulator_toast_config", false]]);
  apps.RunGame(gameId, "", 0, 100);
  assert.deepEqual(launched, [[gameId, "", 0, 100]]);
});
