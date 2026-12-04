import type { ToastNotification } from "@decky/api";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { deckyDiagnosticLogger } from "../../decky-diagnostic-logger";
import { formatNativeSteamNumber, nativeSteamText as t } from "../../native-localization";

const pollMs = 1_250;
const unavailablePollMs = 3_000;
const recentMs = 15_000;
const durationMs = 4_200;
const betweenToastsMs = 200;
let sequence = 0;

interface XeniaUnlock {
  readonly id: number;
  readonly title: string;
  readonly gamerscore: number;
  readonly unlocked: boolean;
  readonly unlockedAt?: number;
}

interface XeniaUnlockSnapshot {
  readonly source: string;
  readonly achievements: readonly XeniaUnlock[];
}

function isUInt32(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
}

function isUnlock(row: unknown): row is XeniaUnlock {
  if (typeof row !== "object" || row === null) return false;
  const value = row as Partial<XeniaUnlock>;
  return isUInt32(value.id) && isUInt32(value.gamerscore) && typeof value.unlocked === "boolean"
    && typeof value.title === "string" && value.title.length <= 512
    && (value.unlockedAt === undefined || isUInt32(value.unlockedAt));
}

function readSnapshot(result: unknown): XeniaUnlockSnapshot | undefined {
  if (typeof result !== "object" || result === null) return undefined;
  const { source, achievements } = result as Partial<XeniaUnlockSnapshot>;
  if (typeof source !== "string" || !/^[0-9a-f]{64}$/u.test(source) || !Array.isArray(achievements)
    || !achievements.every(isUnlock) || new Set(achievements.map(row => row.id)).size !== achievements.length) return undefined;
  return { source, achievements };
}

export function trackXeniaUnlocks(startedAt: number, allowFirstSnapshot: boolean) {
  const seen = new Set<number>();
  const locked = new Set<number>();
  let source: string | undefined;
  let lastSample = startedAt;
  return {
    unchanged(now: number) { if (source !== undefined) lastSample = now; },
    observe(snapshot: XeniaUnlockSnapshot, now: number): readonly XeniaUnlock[] {
      const first = source === undefined;
      const changed = !first && snapshot.source !== source;
      if (changed) {
        seen.clear();
        locked.clear();
      }
      source = snapshot.source;
      const canNotify = first ? allowFirstSnapshot : !changed;
      const newUnlocks: XeniaUnlock[] = [];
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

const popup = ".DeckyGamepadUIPopupToast.ac-xenia-unlock-toast";
const toastCss = `
  ${popup} {
    pointer-events: none;
    box-sizing: border-box;
    border: 1px solid #87977a;
    border-radius: 17px;
    color: #f0f3ed;
    background:
      radial-gradient(150% 100% at 0% 0%, #58704978 0%, transparent 58%),
      linear-gradient(176deg, #a4af9d 0, #637164 1px, #343f37 20%, #212a26 70%, #17221c);
    box-shadow: inset 0 1px 0 #f1f5e475, inset 0 -2px 0 #9ab85158, 0 5px 16px #0e180d70;
    animation: ac-xenia-unlock-reveal ${durationMs}ms ease-in-out both;
  }
  ${popup} .ac-xenia-unlock-copy {
    min-width: 0;
    color: #f0f3ed;
  }
  ${popup} .ac-xenia-unlock-score { color: #cee98f; }
  ${popup} .ac-xenia-unlock-heading { color: #f0f3ed; font-weight: 650; }
  .ac-xenia-unlock-mark {
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    margin: auto;
    border: 1px solid #b9d490;
    border-radius: 50%;
    background: radial-gradient(circle at 35% 20%, #b8d38c, #536d45 45%, #273329 75%);
    color: #fbfff1;
    font-size: 11px;
    font-weight: 800;
    box-shadow: inset 0 1px 1px #e3eed597;
  }
  @keyframes ac-xenia-unlock-reveal {
    0% { opacity: 0; transform: translateY(14px); }
    9%, 91% { opacity: 1; transform: translateY(0); }
    100% { opacity: 0; transform: translateY(14px); }
  }
  @media (prefers-reduced-motion: reduce) {
    ${popup} { animation: none; }
  }
`;

async function showXeniaAchievementToast(unlock: XeniaUnlock, isCurrent: () => boolean): Promise<ToastNotification | undefined> {
  const { toaster } = await import("@decky/api");
  if (!isCurrent()) return undefined;
  return toaster.toast({
    title: <span className="ac-xenia-unlock-heading"><style>{toastCss}</style>{t("xeniaAchievementUnlocked")}</span>,
    body: <span><strong className="ac-xenia-unlock-score">{formatNativeSteamNumber(unlock.gamerscore)} G</strong> · {unlock.title}</span>,
    logo: <span className="ac-xenia-unlock-mark" aria-hidden="true">AC</span>,
    className: "ac-xenia-unlock-toast",
    contentClassName: "ac-xenia-unlock-copy",
    duration: durationMs,
    expiration: durationMs + betweenToastsMs,
    showToast: true,
    playSound: true,
    showNewIndicator: false,
  });
}

export function startXeniaAchievementToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
): () => void {
  const startedAt = Date.now();
  const launch = `${startedAt}:${++sequence}`;
  let disposed = false;
  let viewer: string | undefined;
  let tracker = trackXeniaUnlocks(startedAt, allowFirstSnapshot);
  let source: string | undefined;
  let queueRevision = 0;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let nextToast: ReturnType<typeof setTimeout> | undefined;
  let notification: ToastNotification | undefined;
  let showing = false;
  let queue: XeniaUnlock[] = [];

  function clearQueue() {
    queueRevision++;
    queue = [];
    clearTimeout(nextToast);
    notification?.dismiss();
    notification = undefined;
    showing = false;
  }

  function showNext() {
    if (disposed || showing || viewer !== currentViewer()) return;
    const unlock = queue.shift();
    if (unlock === undefined) return;
    showing = true;
    const owner = viewer;
    const revision = queueRevision;
    const isCurrent = () => !disposed && revision === queueRevision && viewer === owner && currentViewer() === owner;
    void showXeniaAchievementToast(unlock, isCurrent).then(shown => {
      if (isCurrent()) notification = shown;
      else shown?.dismiss();
    }).catch(() => undefined);
    nextToast = setTimeout(() => {
      notification = undefined;
      showing = false;
      showNext();
    }, durationMs + betweenToastsMs);
  }

  async function poll() {
    if (disposed) return;
    const owner = currentViewer();
    if (owner !== viewer) {
      if (viewer !== undefined) tracker = trackXeniaUnlocks(Date.now(), false);
      viewer = owner;
      source = undefined;
      clearQueue();
    }
    let delay = unavailablePollMs;
    if (owner !== undefined) {
      try {
        const result = await callDeckyBackendMethod<{ status?: string } | undefined>("get_xenia_achievement_toast_progress", {
          appid: String(appId), steamId64: owner, launch,
        });
        if (disposed) return;
        if (currentViewer() === owner) {
          if (result?.status === "disabled" || result?.status === "unmatched") {
            clearQueue();
            return;
          }
          if (result?.status === "unchanged") {
            tracker.unchanged(Date.now());
            delay = pollMs;
          } else if (result?.status === "ready") {
            const snapshot = readSnapshot(result);
            if (snapshot !== undefined) {
              if (source !== undefined && source !== snapshot.source) clearQueue();
              source = snapshot.source;
              const unlocks = tracker.observe(snapshot, Date.now());
              queue.push(...unlocks);
              if (unlocks.length > 0) {
                void deckyDiagnosticLogger.record({
                  event: "resource_refresh_completed", providerId: "xenia", resource: "achievement-toast",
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
