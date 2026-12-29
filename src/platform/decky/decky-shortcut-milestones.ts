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
    observe(appId: number, provider: string, model: NativeSteamAchievements, allowToast: boolean) {
      const session = sessions.get(appId);
      const time = now();
      if (!session || !model.nAchieved || session.viewer !== viewer() || (session.end && time - session.end > grace)) return;
      const earned = [...model.vecHighlight, ...model.vecAchievedHidden].filter(row => row.bAchieved);
      const dated = earned.filter(row => row.rtUnlocked * 1000 >= session.start
        && row.rtUnlocked * 1000 <= (session.end ?? time) + 1000).sort((a, b) => a.rtUnlocked - b.rtUnlocked);
      let notice: Notice | undefined;
      for (const row of dated) {
        const id = row.strID.replace(/^ra:|^xenia:[^:]+:|^(?:rpcs3|shadps4):/u, "");
        const key = provider + ":" + id;
        if (session.seen.has(key)) continue;
        session.seen.add(key);
        if (allowToast) onUnlock?.();
        const event = {
          provider, appId, id, targetId: row.strID, title: row.strName, art: steamMilestoneArt(row.strImage), game: game(appId), at: row.rtUnlocked * 1000, rate: row.flAchieved,
          first: model.nAchieved === 1 || (row === dated[0] && dated.length === model.nAchieved),
          completed: model.nTotal === model.nAchieved && earned.length === model.nTotal && row === dated.at(-1),
        };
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
      if (notice) present(notice, () => sessions.get(appId) === session && session.viewer === viewer());
    },
    dispose() { sessions.clear(); },
  };
}
