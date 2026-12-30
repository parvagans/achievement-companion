import { milestoneWindow } from "./ac-milestone-window";
import { milestoneEnabled, recordMilestone } from "./decky-milestones";
import { createSteamAchievementToastListener, readSteamAchievementToastStats, type SteamAchievementUnlock,
  type SteamToastAchievement } from "./decky-steam-achievement-toast-events";
import { readDeckySettings, saveDeckySettings, subscribeDeckySettings } from "./decky-settings";

type SteamToggleState = "enabled" | "disabled" | "unknown";
type SteamSettingsSource = "achievement_notification_toast" | "achievement_notification_sound";
interface SteamToastClient {
  readonly settingsStore?: {
    readonly clientSettings?: Partial<Record<SteamSettingsSource, boolean>>;
    GetClientSetting?(key: SteamSettingsSource): readonly [boolean, (value: boolean) => void] | undefined;
  };
  readonly appStore?: {
    GetAppOverviewByAppID?(appId: number): { appid?: number; display_name?: string; library_capsule_filename?: string } | null;
  };
  readonly SteamClient?: {
    readonly Settings?: { RegisterForSettingsArrayChanges?(change: () => void): { unregister?(): void } | undefined };
    readonly GameSessions?: { RegisterForAchievementNotification?(receive: (event: unknown) => void): { unregister?(): void } | undefined };
    readonly Apps?: { GetMyAchievementsForApp?(appId: string): Promise<unknown> };
  };
}

function readSteamToggle(key: SteamSettingsSource, runtime: SteamToastClient): SteamToggleState {
  const value = runtime.settingsStore?.clientSettings?.[key];
  return value === false ? "disabled" : value === true ? "enabled" : "unknown";
}

export function readSteamAchievementToastSetting(runtime: SteamToastClient = globalThis as SteamToastClient): SteamToggleState {
  return readSteamToggle("achievement_notification_toast", runtime);
}

export function readSteamAchievementSoundSetting(runtime: SteamToastClient = globalThis as SteamToastClient): SteamToggleState {
  return readSteamToggle("achievement_notification_sound", runtime);
}

let changingSteamToasts = false;

// Persist ownership before muting and only release it after Steam confirms restoration.
export async function changeSteamToasts(enabled: boolean, runtime: SteamToastClient = globalThis as SteamToastClient): Promise<boolean> {
  if (changingSteamToasts) return false;
  changingSteamToasts = true;
  try {
    const current = readDeckySettings();
    if (enabled === current.steamAchievementToastsEnabled) return true;
    const store = runtime.settingsStore;
    const keys = [
      ["achievement_notification_toast", "restoreSteamToast"],
      ["achievement_notification_sound", "restoreSteamSound"],
    ] as const;
    const next = { ...current, steamAchievementToastsEnabled: enabled };
    const changes: Array<() => Promise<boolean>> = [];
    for (const [key, flag] of keys) {
      const state = readSteamToggle(key, runtime);
      if (!enabled && !current[flag]) continue;
      if (enabled && state === "disabled" || !enabled && state === "enabled") {
        next[flag] = false;
        continue;
      }
      const setting = store?.GetClientSetting?.(key);
      if (state === "unknown" || !setting || setting[0] !== enabled || typeof setting[1] !== "function") {
        // Older clients still support manual setup via the native settings panel.
        if (enabled) continue;
        return false;
      }
      next[flag] = enabled;
      changes.push(async () => {
        await setting[1](!enabled);
        for (let attempt = 0; attempt < 12; attempt++) {
          if (store?.clientSettings?.[key] === !enabled) return true;
          await new Promise(resolve => setTimeout(resolve, 75));
        }
        return store?.clientSettings?.[key] === !enabled;
      });
    }
    if (enabled && !await saveDeckySettings(next)) return false;
    let confirmed = true;
    for (const change of changes) {
      try { if (!await change()) confirmed = false; }
      catch { confirmed = false; }
    }
    if (enabled) return confirmed;
    if (!confirmed) return false;
    return await saveDeckySettings({ ...readDeckySettings(), steamAchievementToastsEnabled: false,
      restoreSteamToast: false, restoreSteamSound: false });
  } catch {
    return false;
  } finally {
    changingSteamToasts = false;
  }
}

export function subscribeSteamAchievementToastSetting(
  onChange: () => void, runtime: SteamToastClient = globalThis as SteamToastClient,
): () => void {
  let subscription: { unregister?(): void } | undefined;
  let active = true;
  try {
    subscription = runtime.SteamClient?.Settings?.RegisterForSettingsArrayChanges?.(() => {
      queueMicrotask(() => { if (active) onChange(); });
    });
  } catch {
    // Older clients may have neither the callback nor the setting.
  }
  return () => { active = false; subscription?.unregister?.(); };
}

function steamGameDetails(runtime: SteamToastClient, unlock: SteamAchievementUnlock): Pick<SteamToastAchievement, "game" | "gameArt"> {
  const overview = runtime.appStore?.GetAppOverviewByAppID?.(unlock.appId);
  const game = overview?.appid === unlock.appId && overview.display_name ? overview.display_name : "";
  const capsule = overview?.library_capsule_filename;
  const gameArt = typeof capsule === "string" && /^https:\/\/[a-z0-9.-]+\//iu.test(capsule) ? capsule : undefined;
  return { game, gameArt };
}

async function readDetails(runtime: SteamToastClient, unlock: SteamAchievementUnlock): Promise<SteamToastAchievement> {
  const details = { ...unlock, ...steamGameDetails(runtime, unlock) };
  const apps = runtime.SteamClient?.Apps;
  if (!apps?.GetMyAchievementsForApp) return details;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const ownAchievements = await Promise.race([
      apps.GetMyAchievementsForApp(String(unlock.appId)),
      new Promise<undefined>(resolve => { timeout = setTimeout(resolve, 850); }),
    ]);
    const stats = readSteamAchievementToastStats(ownAchievements, unlock);
    return { ...details, ...stats, globalRate: stats.globalRate ?? unlock.globalRate };
  } catch {
    return details;
  } finally { clearTimeout(timeout); }
}

export function startDeckySteamAchievementToasts(currentViewer: () => string | undefined,
  witnessed: (unlock: SteamAchievementUnlock) => boolean = () => false): () => void {
  const runtime = globalThis as SteamToastClient;
  const sessions = runtime.SteamClient?.GameSessions;
  if (!sessions?.RegisterForAchievementNotification) return () => undefined;
  const canShow = () => readDeckySettings().steamAchievementToastsEnabled && readSteamAchievementToastSetting(runtime) === "disabled";
  const track = (unlock: SteamToastAchievement, viewer: string | undefined) => recordMilestone(viewer, {
    provider: "steam", appId: unlock.appId, id: unlock.id, at: unlock.unlockedAt, title: unlock.title,
    history: { release: String(unlock.appId), source: "steam", origin: witnessed(unlock) ? "live" : "refresh",
      verifiedBy: unlock.historyVerified ? "steam" : undefined, total: unlock.historyTotal ?? unlock.total ?? unlock.firstTotal,
      earned: unlock.historyEarned ?? unlock.total ?? (unlock.firstTotal ? 1 : undefined) },
    game: unlock.game, art: unlock.art, rate: unlock.globalRate, first: !!unlock.firstTotal, completed: !!unlock.total,
  });
  const celebrations = milestoneWindow(() => listener.isBusy());
  function observe(unlock: SteamToastAchievement, current: () => boolean) {
    const milestone = track(unlock, currentViewer());
    if (!milestone) return celebrations.unlock();
    const valid = () => current() && milestoneEnabled(milestone.kind);
    celebrations.unlock(() => {
      if (!valid()) return;
      void import("./decky-steam-achievement-toast").then(({ showSteamAchievement }) =>
        showSteamAchievement({ ...unlock, milestone }, valid)).catch(() => undefined);
    });
  }
  let stopped = false;
  const listener = createSteamAchievementToastListener({
    onSilent: (unlock, owner) => observe(unlock, () => !stopped && currentViewer() === owner
      && readSteamAchievementToastSetting(runtime) === "enabled"),
    currentViewer, canShow, getDetails: unlock => readDetails(runtime, unlock),
    show: async (unlock, isCurrent) => {
      if (!isCurrent()) return undefined;
      observe(unlock, isCurrent);
      const { showSteamAchievement } = await import("./decky-steam-achievement-toast");
      return showSteamAchievement(unlock, isCurrent);
    },
  });
  let handle: { unregister?(): void } | undefined;
  try { handle = sessions.RegisterForAchievementNotification(listener.onUnlock); }
  catch {
    listener.dispose();
    return () => undefined;
  }
  const stopSteam = subscribeSteamAchievementToastSetting(listener.settingsChanged, runtime);
  const stopPlugin = subscribeDeckySettings(listener.settingsChanged);
  return () => {
    stopped = true;
    celebrations.dispose();
    stopPlugin();
    stopSteam();
    listener.dispose();
    handle?.unregister?.();
  };
}
