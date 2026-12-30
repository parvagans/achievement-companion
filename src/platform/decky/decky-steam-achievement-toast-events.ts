import { historySettings } from "./ac-history-settings";
import { milestoneEnabled } from "./decky-milestones";
import { recordSupportDiagnostic } from "./decky-support-diagnostics";
import type { ToastNotification } from "@decky/api";
import { emulatorToastDurationMs, emulatorToastGapMs, isUInt32 } from "./providers/emulator-achievement-toast";

export interface SteamAchievementUnlock {
  readonly appId: number;
  readonly id: string;
  readonly title: string;
  readonly unlockedAt: number;
  readonly art?: string | undefined;
  readonly globalRate?: number | undefined;
}

export interface SteamToastAchievement extends SteamAchievementUnlock {
  readonly game: string;
  readonly milestone?: import("./decky-milestones").Milestone | undefined;
  readonly historyVerified?: boolean;
  readonly historyTotal?: number | undefined;
  readonly historyEarned?: number | undefined;
  readonly firstTotal?: number | undefined;
  readonly gameArt?: string | undefined;
  readonly total?: number | undefined;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : undefined;
}

function artwork(value: unknown): string | undefined {
  return typeof value === "string" && value.length < 2048 && /^https:\/\/[a-z0-9.-]+\//iu.test(value) ? value : undefined;
}

function globalRate(value: unknown): number | undefined {
  return typeof value === "number" && value > 0 && value <= 100 ? value : undefined;
}

export function readSteamAchievementUnlock(value: unknown, now: number, startedAt: number): SteamAchievementUnlock | undefined {
  const event = record(value);
  const appId = event?.["unAppID"];
  const achievement = record(event?.["achievement"]);
  if (!isUInt32(appId) || appId === 0 || appId >= 0x80000000 || achievement?.["bAchieved"] !== true) return undefined;
  const { strID: id, strName: title, rtUnlocked: seconds, strImage, flAchieved } = achievement;
  if (typeof id !== "string" || !id || id.length > 256 || typeof title !== "string" || !title.trim() || title.length > 512
    || !isUInt32(seconds) || seconds === 0) return undefined;
  const unlockedAt = seconds * 1000;
  if (unlockedAt < Math.floor(startedAt / 1000) * 1000 || now - unlockedAt > 15_000 || unlockedAt > now + 1500) return undefined;
  return { appId, id, title, unlockedAt, art: artwork(strImage), globalRate: globalRate(flAchieved) };
}

/** Steam returns the full personal achievement list. Confirm the triggering row before celebrating completion. */
export function readSteamAchievementToastStats(response: unknown, unlock: SteamAchievementUnlock): Pick<SteamToastAchievement, "total" | "globalRate" | "firstTotal" | "historyTotal" | "historyEarned" | "historyVerified"> {
  const envelope = record(response);
  const rows = envelope?.["result"] === 1 ? record(envelope["data"])?.["rgAchievements"] : undefined;
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 100_000) return {};
  const matches = rows.filter(row => record(row)?.["strID"] === unlock.id);
  if (matches.length !== 1) return {};
  const matching = matches[0];
  if (record(matching)?.["bAchieved"] !== true) return {};
  const rate = globalRate(record(matching)?.["flAchieved"]);
  const confirmed = record(matching)?.["rtUnlocked"] === unlock.unlockedAt / 1000;
  const complete = confirmed
    && rows.every(row => {
      const current = record(row);
      return current?.["bAchieved"] === true && isUInt32(current["rtUnlocked"])
        && current["rtUnlocked"] > 0 && (row === matching || current["rtUnlocked"] < unlock.unlockedAt / 1000);
    });
  const first = confirmed && rows.every(row => row === matching || record(row)?.["bAchieved"] === false);
  const historyEarned = rows.filter(row => record(row)?.["bAchieved"] === true).length;
  return { globalRate: rate, ...(confirmed ? { historyVerified: true } : {}), historyTotal: rows.length, historyEarned, ...(first ? { firstTotal: rows.length } : {}), ...(complete ? { total: rows.length } : {}) };
}

export function createSteamAchievementToastListener({
  currentViewer, canShow, getDetails, show, onSilent, now = Date.now,
}: {
  readonly currentViewer: () => string | undefined;
  readonly onSilent?: (unlock: SteamToastAchievement, viewer: string) => void;
  readonly canShow: () => boolean;
  readonly getDetails: (unlock: SteamAchievementUnlock) => Promise<SteamToastAchievement>;
  readonly show: (unlock: SteamToastAchievement, isCurrent: () => boolean) => Promise<ToastNotification | undefined>;
  readonly now?: () => number;
}) {
  const debounceMs = 180;
  const seen = new Map<string, number>();
  const completed = new Set<string>();
  const queue: SteamAchievementUnlock[] = [];
  let startedAt = now();
  let enabled = canShow();
  let viewer = currentViewer();
  let revision = 0;
  let disposed = false;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let activeToast: ToastNotification | undefined;

  function clear(): void {
    revision++;
    queue.length = 0;
    clearTimeout(timer);
    timer = undefined;
    busy = false;
    activeToast?.dismiss();
    activeToast = undefined;
    startedAt = now();
  }

  function accountChanged(): void {
    const next = currentViewer();
    if (viewer === next) return;
    clear();
    seen.clear();
    completed.clear();
    viewer = next;
  }

  async function showNext(): Promise<void> {
    timer = undefined;
    accountChanged();
    if (disposed || viewer === undefined || !canShow() || busy) return;
    const unlock = queue.shift();
    if (!unlock) return;
    busy = true;
    const owner = viewer;
    const captured = revision;
    const isCurrent = () => !disposed && captured === revision && currentViewer() === owner && canShow();
    try {
      const details = await getDetails(unlock);
      if (!isCurrent()) return;
      const completionKey = details.total === undefined ? undefined : String(unlock.appId) + ":" + String(details.total);
      const completion = completionKey !== undefined && !completed.has(completionKey)
        && !queue.some(pending => pending.appId === unlock.appId);
      const displayed = await show(completion ? details : { ...details, total: undefined }, isCurrent);
      if (!isCurrent()) {
        displayed?.dismiss();
        return;
      }
      activeToast = displayed;
      recordSupportDiagnostic({ provider: "steam", operation: "toast", surface: "steam-overlay",
        outcome: displayed ? "succeeded" : "not-observed", detail: displayed ? "display-accepted" : "display-unavailable" });
      if (displayed && completion && completionKey !== undefined) completed.add(completionKey);
    } catch {
      if (isCurrent()) recordSupportDiagnostic({ provider: "steam", operation: "toast", surface: "steam-overlay",
        outcome: "failed", detail: "rejected" });
    } finally {
      if (!disposed && captured === revision) {
        timer = setTimeout(() => {
          activeToast = undefined;
          busy = false;
          void showNext();
        }, activeToast ? emulatorToastDurationMs + emulatorToastGapMs : debounceMs);
      }
    }
  }

  return {
    isBusy: () => busy || queue.length > 0,
    onUnlock(value: unknown) {
      accountChanged();
      if (disposed || viewer === undefined || (!canShow() && (!onSilent || (!milestoneEnabled() && !historySettings(viewer).enabled)))) return;
      const timestamp = now();
      const unlock = readSteamAchievementUnlock(value, timestamp, startedAt);
      if (!unlock) return;
      for (const [key, time] of seen) if (timestamp - time > 20_000) seen.delete(key);
      const key = String(unlock.appId) + ":" + unlock.id;
      if (seen.has(key) || queue.length >= 12) return;
      seen.set(key, timestamp);
      if (!canShow()) {
        const owner = viewer;
        const captured = revision;
        void getDetails(unlock).then(details => {
          if (!disposed && currentViewer() === owner && captured === revision) onSilent?.(details, owner);
        }).catch(() => undefined);
        return;
      }
      queue.push(unlock);
      recordSupportDiagnostic({ provider: "steam", operation: "unlock", surface: "steam-overlay",
        outcome: "succeeded", detail: "detected" });
      if (timer === undefined && !busy) timer = setTimeout(() => { void showNext(); }, debounceMs);
    },
    settingsChanged() {
      accountChanged();
      const allowed = canShow();
      if (allowed !== enabled) clear();
      enabled = allowed;
    },
    dispose() {
      disposed = true;
      clear();
    },
  };
}
