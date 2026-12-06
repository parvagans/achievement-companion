import type { AchievementCompanionSettings, EmulatorToastConsole } from "@core/settings";
import { callOriginal, replacePatch } from "@decky/ui";
import { callDeckyBackendMethod } from "../decky-backend-bridge";

type Settings = Pick<AchievementCompanionSettings, "emulatorToastMode" | "allowShadPs4NotificationMute">;
type RunGame = (appId: string, launchOptions: string, flags: number, launchSource: number) => void;

/** Steam accepts both the shortcut app ID and the 64-bit shortcut game ID. */
export function readEmulatorLaunchAppId(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{1,20}$/u.test(value)) return undefined;
  const id = BigInt(value);
  if (id >= 0x80000000n && id <= 0xffffffffn) return Number(id);
  const shortcutId = id >> 32n;
  return (id & 0xffffffffn) === 0x02000000n && shortcutId >= 0x80000000n && shortcutId <= 0xffffffffn
    ? Number(shortcutId) : undefined;
}

export function installEmulatorToastLaunchConfig(
  apps: { RunGame?: RunGame } | undefined,
  readSettings: () => Settings,
  identify: (appId: number) => { provider: EmulatorToastConsole; viewer: string } | undefined,
  hasRunningEmulator: () => boolean,
) {
  let queue = Promise.resolve();
  let restorePending = false;
  let previous: Settings | undefined;
  let disposed = false;
  let patch: { unpatch(): void } | undefined;

  function enqueue(job: () => Promise<void>): Promise<void> {
    queue = queue.then(job).catch(() => undefined);
    return queue;
  }

  async function restore(): Promise<void> {
    if (disposed || !restorePending || hasRunningEmulator()) return;
    const settings = readSettings();
    if (settings.emulatorToastMode === "ac" && settings.allowShadPs4NotificationMute) {
      restorePending = false;
      return;
    }
    const restored = await callDeckyBackendMethod<boolean>("restore_emulator_toast_config", settings.emulatorToastMode === "ac");
    if (restored) restorePending = false;
  }

  function settingsChanged(): void {
    const settings = readSettings();
    if (previous?.emulatorToastMode === settings.emulatorToastMode
      && previous.allowShadPs4NotificationMute === settings.allowShadPs4NotificationMute) return;
    previous = settings;
    restorePending = settings.emulatorToastMode !== "ac" || !settings.allowShadPs4NotificationMute;
    if (restorePending) void enqueue(restore);
  }

  if (apps !== undefined && typeof apps.RunGame === "function") {
    const runGame = apps.RunGame.bind(apps);
    const launching = new Set<number>();
    try {
      patch = replacePatch(apps, "RunGame", (args) => {
        const [gameId, options, flags, source] = args;
        if (args.length !== 4 || typeof gameId !== "string" || options !== ""
          || typeof flags !== "number" || typeof source !== "number") return callOriginal;
        const appId = readEmulatorLaunchAppId(gameId);
        const target = appId === undefined ? undefined : identify(appId);
        const settings = readSettings();
        if (appId === undefined || target === undefined
          || (settings.emulatorToastMode !== "ac" && !restorePending)) return callOriginal;
        if (launching.has(appId)) return undefined;
        launching.add(appId);
        void enqueue(async () => {
          await restore();
          const current = disposed ? undefined : identify(appId);
          const preferences = readSettings();
          if (current?.provider !== target.provider || current.viewer !== target.viewer
            || preferences.emulatorToastMode !== "ac" || hasRunningEmulator()) return;
          await callDeckyBackendMethod("prepare_emulator_toast_config", {
            appid: String(appId), steamId64: current.viewer, provider: current.provider,
            allowShadPs4Notifications: preferences.allowShadPs4NotificationMute,
          });
        }).then(() => {
          launching.delete(appId);
          runGame(gameId, options, flags, source);
        }).catch(() => undefined);
        return undefined;
      });
    } catch {
      // Unsupported Steam clients keep their original launch and manual popup configuration.
    }
  }
  return {
    settingsChanged,
    gameExited: () => { if (restorePending) void enqueue(restore); },
    dispose: () => {
      disposed = true;
      patch?.unpatch();
    },
  };
}
