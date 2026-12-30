import type { NormalizedAchievement } from "@core/domain";
import { historySettings } from "./ac-history-settings";
import { saveTrackedUnlock } from "./ac-history";
import { toolEvent } from "./ac-tool-diagnostics";
import { steamMilestoneArt } from "./decky-steam-game-milestones";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { recordMilestone, type MilestoneUnlock, type Milestone } from "./decky-milestones";

type Session = { viewer: string; start: number; end?: number; seen: Set<string> };
type Notice = MilestoneUnlock & { milestone: Milestone; total: number; art: string };

// Only count dated unlocks from a launch observed by this plugin instance.
// Provider caches can reach Steam after the game exits, or before the overlay opens.
export function shortcutMilestones(viewer: () => string | undefined, game: (id: number) => string,
  present: (notice: Notice, current: () => boolean) => void, now = Date.now, record = recordMilestone,
  onUnlock?: () => void) {
  const sessions = new Map<number, Session>();
  const observations = new Map<string, number | undefined>();
  const grace = 10 * 60_000;
  return {
    running(appId: number, running: boolean) {
      const owner = viewer();
      const session = sessions.get(appId);
      const time = now();
      for (const [id, value] of sessions) if (value.end && time - value.end > grace) sessions.delete(id);
      if (running && owner && (!session || session.end || session.viewer !== owner)) {
        sessions.set(appId, { viewer: owner, start: Math.floor(time / 1000) * 1000, seen: new Set() });
      } else if (!running && session && !session.end) session.end = time;
    },
    observe(appId: number, provider: string, model: NativeSteamAchievements, allowToast: boolean, context?: MilestoneUnlock["history"] & { achievements?: readonly NormalizedAchievement[] }) {
      const session = sessions.get(appId);
      const time = now();
      const owner = viewer();
      if (!owner || !model.nAchieved) return;
      const prefs = historySettings(owner);
      const live = session && session.viewer === owner && (!session.end || time - session.end <= grace);
      if (!live && !prefs.enabled) return;
      const { achievements, ...history } = context ?? {};
      const earned = [...model.vecHighlight, ...model.vecAchievedHidden].filter(row => row.bAchieved);
      const dated = earned.filter(row => (live && row.rtUnlocked * 1000 >= session.start
        && row.rtUnlocked * 1000 <= (session.end ?? time) + 1000) ||
        (prefs.enabled && row.rtUnlocked * 1000 >= Math.floor(prefs.since / 1000) * 1000)).sort((a, b) => a.rtUnlocked - b.rtUnlocked);
      const details = dated.length > 8 && achievements ? new Map(achievements.map(a => [a.achievementId, a])) : undefined;
      let notice: Notice | undefined;
      for (const [index, row] of dated.entries()) {
        const id = row.strID.replace(/^ra:|^xenia:[^:]+:|^(?:rpcs3|shadps4):/u, "");
        const key = provider + ":" + id;
        const stamp = row.rtUnlocked * 1000;
        const fresh = live && stamp >= session.start && stamp <= (session.end ?? time) + 1000 && !session.seen.has(key);
        const identity = JSON.stringify([owner, provider, history.account, history.release, history.mode, appId, id, stamp]);
        if (!fresh && (!prefs.enabled || (observations.has(identity) && observations.get(identity) === row.flAchieved))) continue;
        const secondary = provider === "psn" ? /^psn:[^:]+:([^:]+):/u.exec(row.strID)?.[1] : undefined;
        const match = details ? details.get(id) : achievements?.find(candidate => candidate.achievementId === id);
        const mode = history.mode === "both" ? match?.unlockMode ?? "unknown" : history.mode;
        const event = {
          history: { ...history, mode, rateMode: history.mode, points: match?.points, release: secondary ?? history?.release, hidden: row.bHidden,
            rateSource: provider === "xenia" ? "xbox-network" : provider === "rpcs3" || provider === "shadps4" ? "psn" : provider,
            grade: row.trophyGrade, score: row.xeniaScore?.gamerscore ?? row.xboxNetworkScore?.gamerscore,
            description: row.strDescription, requirement: row.flMaxProgress > 1 ? row.flMaxProgress : undefined,
            total: model.nTotal, earned: model.nAchieved - dated.length + index + 1 },
          provider, appId, id, targetId: row.strID, title: row.strName, art: steamMilestoneArt(row.strImage), game: game(appId), at: row.rtUnlocked * 1000, rate: row.flAchieved,
          first: model.nAchieved === 1 || (row === dated[0] && dated.length === model.nAchieved),
          completed: model.nTotal === model.nAchieved && earned.length === model.nTotal && row === dated.at(-1),
        };
        if (observations.size >= 4096) observations.clear();
        observations.set(identity, row.flAchieved);
        if (!fresh || !session) {
          void saveTrackedUnlock(owner, event).catch(() => observations.delete(identity));
          continue;
        }
        session.seen.add(key);
        if (allowToast) onUnlock?.();
        const milestone = record(session.viewer, event);
        if (!milestone) continue;
        const age = time - event.at;
        const stale = age > (milestone.kind === "streak" ? grace : 90_000);
        toolEvent("milestone", !allowToast ? "muted" : stale ? "stale" : "detected",
          { delaySeconds: Math.max(0, Math.floor(age / 1000)) });
        if (allowToast && !stale && (notice?.milestone.kind !== "streak" || milestone.completed)) {
          notice = { ...event, milestone, total: model.nTotal, art: row.strImage };
        }
      }
      if (notice && session) present(notice, () => sessions.get(appId) === session && session.viewer === viewer());
    },
    dispose() { sessions.clear(); },
  };
}
