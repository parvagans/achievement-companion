import { useEffect, useState } from "react";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

interface Counts {
  readonly earned: number;
  readonly total: number;
}

interface NativeSubscription {
  unregister(): void;
}

interface SteamBadgeRuntime {
  appStore?: { GetAppOverviewByAppID?(appId: number): { appid?: number; app_type?: number } | null };
  appDetailsStore?: {
    GetAchievements?(appId: number): { nAchieved?: number; nTotal?: number } | undefined;
    RegisterForAppData?(appId: number, listener: () => void): NativeSubscription | undefined;
  };
  SteamClient?: {
    Apps?: { GetMyAchievementsForApp?(appId: string): Promise<unknown> };
    GameSessions?: {
      RegisterForAchievementNotification?(listener: (event: { unAppID?: number; achievement?: { bAchieved?: boolean } } | undefined) => void): NativeSubscription | undefined;
      RegisterForAppLifetimeNotifications?(listener: (event: { unAppID?: number; bRunning?: boolean }) => void): NativeSubscription | undefined;
    };
  };
}

function readFullProgress(response: unknown): Counts | undefined {
  const snapshot = response as { result?: number; data?: { rgAchievements?: { bAchieved?: boolean }[] } } | undefined;
  const rows = snapshot?.data?.rgAchievements;
  if (snapshot?.result !== 1 || !Array.isArray(rows) || rows.length < 1 || rows.length > 100_000) return undefined;
  let earned = 0;
  for (const row of rows) {
    if (typeof row?.bAchieved !== "boolean") return undefined;
    if (row.bAchieved) earned++;
  }
  return { earned, total: rows.length };
}

function nativeSteamApp(runtime: SteamBadgeRuntime, appId: number): boolean {
  if (!Number.isSafeInteger(appId) || appId <= 0 || appId >= 0x80000000) return false;
  try {
    const overview = runtime.appStore?.GetAppOverviewByAppID?.(appId);
    return overview?.appid === appId && overview.app_type === 1;
  } catch {
    return false;
  }
}

export function observeSteamBadgeProgress(
  runtime: SteamBadgeRuntime,
  appId: number,
  current: () => boolean,
  publish: (counts: Counts) => void,
): () => void {
  if (!nativeSteamApp(runtime, appId) || !current()) return () => undefined;
  let stopped = false;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout>;
  let lastOverview: Counts | undefined;
  let visible: Counts | undefined;
  const active = () => !stopped && current();
  const update = (counts: Counts) => {
    if (!active() || (visible?.earned === counts.earned && visible.total === counts.total)) return;
    visible = counts;
    publish(counts);
  };
  const readOverview = () => {
    try {
      const row = runtime.appDetailsStore?.GetAchievements?.(appId);
      const earned = row?.nAchieved, total = row?.nTotal;
      if (typeof earned !== "number" || typeof total !== "number" || !Number.isSafeInteger(earned)
        || !Number.isSafeInteger(total) || total <= 0 || earned < 0 || earned > total) return;
      if (lastOverview?.earned === earned && lastOverview.total === total) return;
      lastOverview = { earned, total };
      if (visible?.total === total && earned < visible.earned) {
        // App details can catch up one unlock at a time. Confirm a lower count
        // through Steam's current game snapshot before replacing newer progress.
        schedule();
        return;
      }
      revision++;
      update(lastOverview);
    } catch { /* Older Steam clients may only support the per-game read. */ }
  };
  const refresh = async () => {
    if (!active()) return;
    const generation = ++revision;
    try {
      const result = await runtime.SteamClient?.Apps?.GetMyAchievementsForApp?.(String(appId));
      if (!active() || generation !== revision) return;
      const progress = readFullProgress(result);
      if (progress) update(progress);
    } catch { /* Retain the last accepted snapshot. */ }
  };
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => { void refresh(); }, 180);
  }
  const sessions = runtime.SteamClient?.GameSessions;
  const subscriptions: NativeSubscription[] = [];
  const subscribe = (start: () => NativeSubscription | undefined) => {
    try {
      const sub = start();
      if (sub) subscriptions.push(sub);
    } catch { /* Steam can expose only a subset of its subscriptions. */ }
  };
  readOverview();
  subscribe(() => runtime.appDetailsStore?.RegisterForAppData?.(appId, readOverview));
  subscribe(() => sessions?.RegisterForAchievementNotification?.(event => {
    if (event?.unAppID === appId && event.achievement?.bAchieved === true) schedule();
  }));
  subscribe(() => sessions?.RegisterForAppLifetimeNotifications?.(event => {
    if (event?.unAppID === appId && event.bRunning === false) schedule();
  }));
  void refresh();
  return () => {
    stopped = true;
    clearTimeout(timer);
    subscriptions.forEach(sub => sub.unregister());
  };
}

export function useSteamBadgeProgress(appId: string | undefined, configuredViewer: string | undefined) {
  const viewer = readDeckySteamShortcutViewer();
  const [snapshot, setSnapshot] = useState<{ appId: string; viewer: string; counts: Counts }>();
  const ownAccount = viewer !== undefined && (configuredViewer === undefined || configuredViewer === viewer);
  useEffect(() => {
    if (appId === undefined || !ownAccount) return;
    return observeSteamBadgeProgress(globalThis as SteamBadgeRuntime, Number(appId),
      () => readDeckySteamShortcutViewer() === viewer, counts => setSnapshot({ appId, viewer, counts }));
  }, [appId, viewer, ownAccount]);
  return ownAccount && snapshot?.appId === appId && snapshot?.viewer === viewer ? snapshot?.counts : undefined;
}
