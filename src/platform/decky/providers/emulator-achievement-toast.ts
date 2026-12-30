import { milestoneEnabled, recordMilestone, type Milestone } from "../decky-milestones";
import { warmToastRates, toastRate } from "./emulator-rarity";
import type { ToastNotification } from "@decky/api";
import type { EmulatorToastConsole } from "@core/settings";
import { providerRequestOutcome, recordSupportDiagnostic } from "../decky-support-diagnostics";
import { deckyDiagnosticLogger } from "../decky-diagnostic-logger";
import type { NativeTrophyGrade } from "../decky-native-steam-achievement-types";

const pollMs = 1_250;
const unavailablePollMs = 3_000;
const recentMs = 15_000;
export const emulatorToastDurationMs = 4_200;
export const emulatorToastGapMs = 200;
// Steam looks up the native sound by notification type when rendering the popup.
export const silentSteamToastType = 14; // Screenshot
let sequence = 0;
let placementSequence = 0;

export interface EmulatorUnlock {
  readonly milestone?: Milestone | undefined;
  readonly globalRate?: number | undefined;
  readonly id: number | string;
  readonly title: string;
  readonly unlocked: boolean;
  readonly unlockedAt?: number;
}

export interface EmulatorTrophyUnlock extends EmulatorUnlock {
  readonly id: string;
  readonly grade: NativeTrophyGrade | "unknown";
  readonly iconUrl?: string;
}

export function isEmulatorTrophyUnlock(row: EmulatorUnlock): row is EmulatorTrophyUnlock {
  const { grade, iconUrl } = row as Partial<EmulatorTrophyUnlock>;
  return typeof row.id === "string" && /^NPWR[0-9]{5}_[0-9]{2}:[0-9]{1,3}$/u.test(row.id)
    && (grade === "bronze" || grade === "silver" || grade === "gold" || grade === "platinum" || grade === "unknown")
    && (iconUrl === undefined || (typeof iconUrl === "string" && iconUrl.length <= 132_000
      && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/u.test(iconUrl)));
}

interface EmulatorUnlockSnapshot<T> {
  readonly source: string;
  readonly achievements: readonly T[];
  readonly revision?: string;
}

export function selectFullSetUnlock<T extends EmulatorUnlock>(
  snapshot: EmulatorUnlockSnapshot<T>, fresh: readonly T[],
): T | undefined {
  return snapshot.achievements.every(row => row.unlocked) ? fresh.at(-1) : undefined;
}

export function selectTrophyCollectionCompletion<T extends EmulatorTrophyUnlock>(
  snapshot: EmulatorUnlockSnapshot<T>, fresh: readonly T[],
): T | undefined {
  return fresh.some(row => row.grade === "platinum") ? undefined : selectFullSetUnlock(snapshot, fresh);
}

export function isUInt32(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

function readSnapshot<T extends EmulatorUnlock>(
  result: unknown, readRow: (row: EmulatorUnlock) => row is T,
): EmulatorUnlockSnapshot<T> | undefined {
  if (typeof result !== "object" || result === null) return undefined;
  const { source, achievements, revision } = result as Partial<EmulatorUnlockSnapshot<EmulatorUnlock>>;
  if (typeof source !== "string" || !/^[0-9a-f]{64}$/u.test(source) || !Array.isArray(achievements)
    || (revision !== undefined && (typeof revision !== "string" || !/^[0-9a-f]{64}$/u.test(revision)))
    || !achievements.every(row => row !== null && typeof row === "object"
      && typeof row.unlocked === "boolean" && typeof row.title === "string" && row.title.length <= 512
      && (row.unlockedAt === undefined || isUInt32(row.unlockedAt)) && readRow(row))
    || new Set(achievements.map(row => row.id)).size !== achievements.length) return undefined;
  return { source, achievements, ...(revision !== undefined ? { revision } : {}) };
}

export function trackEmulatorUnlocks<T extends EmulatorUnlock>(startedAt: number, allowFirstSnapshot: boolean) {
  const seen = new Set<EmulatorUnlock["id"]>();
  const locked = new Set<EmulatorUnlock["id"]>();
  let source: string | undefined;
  let lastSample = startedAt;
  return {
    unchanged(now: number) { if (source !== undefined) lastSample = now; },
    observe(snapshot: EmulatorUnlockSnapshot<T>, now: number): readonly T[] {
      const first = source === undefined;
      const changed = !first && snapshot.source !== source;
      if (changed) {
        seen.clear();
        locked.clear();
      }
      source = snapshot.source;
      const canNotify = first ? allowFirstSnapshot : !changed;
      const newUnlocks: T[] = [];
      for (const row of snapshot.achievements) {
        if (!row.unlocked) {
          locked.add(row.id);
          continue;
        }
        if (seen.has(row.id)) continue;
        seen.add(row.id);
        const time = row.unlockedAt === undefined || row.unlockedAt === 0 ? undefined : row.unlockedAt * 1_000;
        const fresh = time === undefined ? locked.has(row.id) && now - lastSample <= recentMs
          : time >= Math.floor(startedAt / 1_000) * 1_000 && now - time <= recentMs && time <= now + 1_000
            && (!first || time >= startedAt);
        if (canNotify && fresh && row.title.trim() !== "") newUnlocks.push(row);
      }
      lastSample = now;
      return newUnlocks.sort((a, b) => (a.unlockedAt ?? 0) - (b.unlockedAt ?? 0));
    },
  };
}

function findBrowserViewToastAnchor(document: Document): HTMLElement | undefined {
  type ToastFiber = { readonly return?: ToastFiber; readonly type?: unknown; readonly memoizedProps?: {
    readonly browser?: { readonly SetBounds?: unknown };
  } };
  const candidates = Array.from(document.querySelectorAll<HTMLElement>('div[style*="margin:"]')).filter(element => {
    const key = Object.keys(element).find(name => name.startsWith("__reactFiber$"));
    if (key === undefined) return false;
    const view = (element as unknown as Record<string, ToastFiber | undefined>)[key]?.return;
    if (typeof view?.memoizedProps?.browser?.SetBounds !== "function" || typeof view.return?.type !== "function") return false;
    const source = String(view.return.type);
    return source.includes("notificationtoasts") && source.includes("GetBrowserView") && source.includes("GetRenderElement");
  });
  return candidates.length === 1 ? candidates[0] : undefined;
}

export function placeEmulatorToast(rules: string): (() => void) | undefined {
  const runtime = globalThis as {
    DFL?: { findModule?: (match: (value: { GamepadToastPlaceholder?: unknown } | undefined) => boolean)
      => { GamepadToastPlaceholder?: unknown } | undefined };
    SteamUIStore?: { m_WindowStore?: { GamepadUIMainWindowInstance?: { BrowserWindow?: Window } } };
  };
  const mainDocument = runtime.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow?.document;
  if (!mainDocument?.head) return undefined;
  const toastClasses = runtime.DFL?.findModule?.(value => typeof value?.GamepadToastPlaceholder === "string");
  const legacyAnchor = typeof toastClasses?.GamepadToastPlaceholder === "string"
    ? mainDocument.getElementsByClassName(toastClasses.GamepadToastPlaceholder) : undefined;
  // The newer Steam notification browser view no longer exports its placeholder class.
  const anchor = legacyAnchor?.length === 1 ? legacyAnchor[0] : findBrowserViewToastAnchor(mainDocument);
  if (anchor === undefined) return undefined;
  const owner = String(++placementSequence);
  const marker = "data-ac-emulator-toast-anchor";
  const style = mainDocument.createElement("style");
  style.textContent = `
    [${marker}="${owner}"] {
      ${rules}
    }`;
  anchor.setAttribute(marker, owner);
  mainDocument.head.append(style);
  return () => {
    if (anchor.getAttribute(marker) === owner) anchor.removeAttribute(marker);
    style.remove();
  };
}

export function startEmulatorAchievementToasts<T extends EmulatorUnlock>({
  appId, currentViewer, allowFirstSnapshot, providerId, load, readRow, selectCompletion, show, onUnlock, milestoneDetails,
}: {
  readonly appId: number;
  readonly currentViewer: () => string | undefined;
  readonly allowFirstSnapshot: boolean;
  readonly providerId: EmulatorToastConsole;
  readonly load: (viewer: string, launch: string, revision: string | undefined) => Promise<unknown>;
  readonly readRow: (row: EmulatorUnlock) => row is T;
  readonly milestoneDetails?: (unlock: T, viewer: string) => { id: string; first: boolean; rate?: number | undefined; history?: import("../decky-milestones").MilestoneUnlock["history"] } | undefined;
  readonly selectCompletion?: (snapshot: EmulatorUnlockSnapshot<T>, fresh: readonly T[], viewer: string) => T | undefined;
  readonly show?: (unlock: T, isCurrent: () => boolean, completed: boolean) => Promise<ToastNotification | undefined>;
  readonly onUnlock?: (unlock: T, viewer: string, completed: boolean, observedAt: number) => void;
}): () => void {
  const startedAt = Date.now();
  const launch = `${startedAt}:${++sequence}`;
  let disposed = false;
  let viewer: string | undefined;
  let tracker = trackEmulatorUnlocks<T>(startedAt, allowFirstSnapshot);
  let source: string | undefined;
  let titleId: unknown;
  let snapshotRevision: string | undefined;
  let queueRevision = 0;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let nextToast: ReturnType<typeof setTimeout> | undefined;
  let notification: ToastNotification | undefined;
  let showing = false;
  let queue: { unlock: T; completed: boolean }[] = [];

  const celebrations: typeof queue = [];
  function clearQueue() {
    queueRevision++;
    queue = [];
    celebrations.length = 0;
    clearTimeout(nextToast);
    notification?.dismiss();
    notification = undefined;
    showing = false;
  }

  let lastPollStatus: string | undefined;
  function showNext(): void {
    if (show === undefined || disposed || showing || viewer !== currentViewer()) return;
    const next = queue.shift() ?? celebrations.shift();
    if (next === undefined) return;
    if (next.unlock.milestone && !milestoneEnabled(next.unlock.milestone.kind)) return showNext();
    showing = true;
    const owner = viewer;
    const revision = queueRevision;
    const isCurrent = () => !disposed && revision === queueRevision && viewer === owner && currentViewer() === owner;
    const rate = owner && providerId !== "pcsx2" ? toastRate(owner, next.unlock.id, titleId) : undefined;
    void show(rate === undefined ? next.unlock : { ...next.unlock, globalRate: rate }, isCurrent, next.completed).then(shown => {
      if (isCurrent()) {
        notification = shown;
        recordSupportDiagnostic({ provider: providerId, operation: "toast", surface: "steam-overlay",
          outcome: shown === undefined ? "not-observed" : "succeeded",
          detail: shown === undefined ? "display-unavailable" : "display-accepted" });
      } else shown?.dismiss();
    }).catch(() => {
      if (isCurrent()) recordSupportDiagnostic({ provider: providerId, operation: "toast", surface: "steam-overlay",
        outcome: "failed", detail: "rejected" });
    }).finally(() => {
      if (!isCurrent()) return;
      nextToast = setTimeout(() => {
        notification = undefined;
        showing = false;
        showNext();
      }, emulatorToastDurationMs + emulatorToastGapMs);
    });
  }

  async function poll() {
    if (disposed) return;
    const owner = currentViewer();
    if (owner !== viewer) {
      if (viewer !== undefined) tracker = trackEmulatorUnlocks<T>(Date.now(), false);
      viewer = owner;
      source = undefined;
      snapshotRevision = undefined;
      lastPollStatus = undefined;
      clearQueue();
    }
    let delay = unavailablePollMs;
    if (owner !== undefined) {
      try {
        const result = await load(owner, launch, snapshotRevision) as { status?: string } | undefined;
        if (disposed) return;
        if (currentViewer() === owner) {
          const status = result?.status ?? "unavailable";
          if (status !== "unchanged" && status !== "ready" && status !== lastPollStatus) {
            recordSupportDiagnostic({ provider: providerId, operation: "profile-scan", surface: "steam-overlay",
              outcome: providerRequestOutcome(status), detail: status });
            lastPollStatus = status;
          }
          if (result?.status === "disabled" || result?.status === "unmatched") {
            clearQueue();
            return;
          }
          if (result?.status === "unchanged") {
            tracker.unchanged(Date.now());
            delay = pollMs;
          } else if (result?.status === "ready") {
            const snapshot = readSnapshot(result, readRow);
            if (snapshot !== undefined) {
              if (lastPollStatus !== "ready") {
                recordSupportDiagnostic({ provider: providerId, operation: "profile-scan", surface: "steam-overlay",
                  outcome: "succeeded", detail: "ready" });
                lastPollStatus = "ready";
              }
              if (source !== undefined && source !== snapshot.source) clearQueue();
              if (show && providerId !== "pcsx2") {
                titleId = providerId === "xenia" ? (result as { titleId?: unknown }).titleId : undefined;
                if (source !== snapshot.source) warmToastRates(owner, snapshot.achievements, titleId);
              }
              source = snapshot.source;
              snapshotRevision = snapshot.revision;
              const observedAt = Date.now();
              const unlocks = tracker.observe(snapshot, observedAt);
              if (unlocks.length > 0) {
                recordSupportDiagnostic({ provider: providerId, operation: "unlock", surface: "steam-overlay",
                  outcome: "succeeded", detail: "detected", count: unlocks.length });
                if (show === undefined) recordSupportDiagnostic({ provider: providerId, operation: "toast", surface: "steam-overlay",
                  outcome: "skipped", detail: "disabled" });
                const completed = selectCompletion?.(snapshot, unlocks, owner);
                const game = (globalThis as { appStore?: { GetAppOverviewByAppID?(id: number): { display_name?: string } } })
                  .appStore?.GetAppOverviewByAppID?.(appId)?.display_name ?? "";
                const earned = snapshot.achievements.filter(row => row.unlocked);
                for (const unlock of unlocks) {
                  const extra = milestoneDetails?.(unlock, owner);
                  const rate = providerId === "pcsx2" ? extra?.rate : toastRate(owner, unlock.id, titleId);
                  const metadata = result as { titleId?: string; setId?: string; accountId?: string };
                  const tied = unlocks.length > 1 && (!unlock.unlockedAt ||
                    earned.some(row => row !== unlock && row.unlockedAt === unlock.unlockedAt));
                  const milestone = recordMilestone(owner, {
                    history: { grade: "grade" in unlock && typeof unlock.grade === "string" ? unlock.grade : undefined,
                      score: "gamerscore" in unlock && typeof unlock.gamerscore === "number" ? unlock.gamerscore : undefined,
                      origin: "live", source: providerId, release: metadata.titleId ?? metadata.setId, account: metadata.accountId,
                      estimated: !unlock.unlockedAt, earned: unlocks.length === 1 ? earned.length : undefined, total: snapshot.achievements.length,
                      rateSource: providerId === "xenia" ? "xbox-network" : providerId === "pcsx2" ? "retroachievements" : "psn",
                      ...extra?.history },
                    provider: providerId === "pcsx2" ? "retroachievements" : providerId, appId,
                    targetId: providerId === "xenia" ? "xenia:" + String(titleId) + ":" + unlock.id
                      : providerId === "pcsx2" ? "ra:" + (extra?.id ?? unlock.id) : providerId + ":" + unlock.id,
                    id: extra?.id ?? String(unlock.id), at: unlock.unlockedAt ? unlock.unlockedAt * 1000 : observedAt,
                    game, title: unlock.title, rate, first: extra?.first ?? (earned.length === 1 && providerId !== "pcsx2"),
                    completed: !tied && (unlock === completed || (providerId !== "pcsx2" && unlock === unlocks.at(-1)
                      && earned.length === snapshot.achievements.length)),
                  });
                  if (show !== undefined) {
                    queue.push({ unlock, completed: unlock === completed });
                    if (milestone) celebrations.push({ unlock: { ...unlock, milestone }, completed: unlock === completed });
                  }
                }
                if (onUnlock !== undefined) {
                  for (const unlock of unlocks) onUnlock(unlock, owner, unlock === completed, observedAt);
                }
                void deckyDiagnosticLogger.record({
                   event: "resource_refresh_completed", providerId, resource: show === undefined ? "achievement-clip" : "achievement-toast",
                  entryPoint: "steam-overlay", appId: String(appId), source: "live",
                });
              }
              showNext();
              delay = pollMs;
            }
          }
        }
      } catch {
        // A save may still be in flight, or Decky may be reconnecting.
      }
    }
    if (!disposed) pollTimer = setTimeout(() => void poll(), delay);
  }

  void poll();
  return () => {
    disposed = true;
    clearTimeout(pollTimer);
    clearQueue();
  };
}
