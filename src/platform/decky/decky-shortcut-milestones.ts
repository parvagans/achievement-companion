import type { NormalizedAchievement } from "@core/domain";
import { historySettings } from "./ac-history-settings";
import { saveTrackedUnlock } from "./ac-history";
import { toolEvent } from "./ac-tool-diagnostics";
import { steamMilestoneArt } from "./decky-steam-game-milestones";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { recordMilestone, type MilestoneUnlock, type Milestone } from "./decky-milestones";

type Session = { viewer: string; start: number; end?: number; seen: Set<string> };
type Notice = MilestoneUnlock & { milestone: Milestone; total: number; art: string };

const psnSet = (id: string) => /^psn:[^:]+:([^:]+):/u.exec(id)?.[1];

function psnCompletions(model: NativeSteamAchievements) {
  const rows = [...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved];
  const complete = new Map<NativeSteamAchievement, number>();
  if (rows.length !== model.nTotal || new Set(rows.map(row => row.strID)).size !== rows.length) return complete;
  const sets = new Map<string | undefined, NativeSteamAchievement[]>();
  for (const row of rows) {
    const key = psnSet(row.strID);
    const set = sets.get(key) ?? [];
    set.push(row);
    sets.set(key, set);
  }
  for (const set of sets.values()) {
    if (!set.every(row => row.bAchieved && row.rtUnlocked > 0)) continue;
    set.sort((a,b) => b.rtUnlocked - a.rtUnlocked
      || Number(b.trophyGrade === "platinum") - Number(a.trophyGrade === "platinum")
      || a.strID.localeCompare(b.strID));
    complete.set(set[0]!, set.length);
  }
  return complete;
}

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
      const { achievements, verifiedBy, origin, ...history } = context ?? {};
      const earned = [...model.vecHighlight, ...model.vecAchievedHidden].filter(row => row.bAchieved);
      const allDated = earned.length === model.nAchieved && earned.every(candidate => candidate.rtUnlocked > 0);
      const collection = provider === "psn" && [...earned, ...model.vecUnachieved].some(row => /^psn:[^:]+:[^:]+:/u.test(row.strID));
      const completions = provider === "psn" ? psnCompletions(model) : undefined;
      const since = Math.floor(prefs.since / 1000) * 1000;
      const dated = earned.filter(row => {
        const stamp = row.rtUnlocked * 1000;
        return stamp > 0 && stamp <= time + 1000 && ((live && stamp >= session.start && stamp <= (session.end ?? time) + 1000)
          || (prefs.enabled && stamp >= since));
      }).sort((a, b) => a.rtUnlocked - b.rtUnlocked);
      const details = dated.length > 8 && achievements ? new Map(achievements.map(a => [a.achievementId, a])) : undefined;
      let notice: Notice | undefined;
      for (const [index, row] of dated.entries()) {
        // Steam prefixes additional PSN sets for navigation. Use the same ID when a set becomes primary.
        const id = row.strID.replace(/^psn:[^:]+:[^:]+:/u, "psn:").replace(/^ra:|^xenia:[^:]+:|^(?:rpcs3|shadps4):/u, "");
        const secondary = provider === "psn" ? psnSet(row.strID) : undefined;
        const release = secondary ?? history.release;
        const match = details ? details.get(id) : achievements?.find(candidate => candidate.achievementId === id);
        const mode = history.mode === "both" ? match?.unlockMode ?? "unknown" : history.mode;
        const key = JSON.stringify([provider, history.account, release, mode, id]);
        const stamp = row.rtUnlocked * 1000;
        const fresh = live && stamp >= session.start && stamp <= (session.end ?? time) + 1000 && !session.seen.has(key);
        const verified = verifiedBy === provider && history.account && release
          && (provider !== "retroachievements" || (match?.isUnlocked && match.gameId === release && match.providerId === provider
            && match.unlockMode === mode && match.unlockedAt !== undefined && Math.floor(match.unlockedAt / 1000) === row.rtUnlocked))
          && (provider !== "xbox-network" || id.startsWith("xbox-network:" + release + ":"));
        const completionTotal = completions?.get(row);
        const repair = !!completionTotal && !fresh && !!verified && prefs.enabled && stamp >= since;
        const identity = JSON.stringify([owner, key, appId, stamp, !!verified, completionTotal]);
        if (!fresh && (!prefs.enabled || (observations.has(identity) && observations.get(identity) === row.flAchieved))) continue;
        // Tied timestamps and undated unlocks cannot establish a position in the set.
        const ordered = !collection && allDated
          && dated[index - 1]?.rtUnlocked !== row.rtUnlocked && dated[index + 1]?.rtUnlocked !== row.rtUnlocked;
        const event: MilestoneUnlock = {
          history: { ...history, mode, release, rateMode: history.mode, points: match?.points, hidden: row.bHidden,
            origin: origin === "live" && fresh && !session.end && time - stamp <= 90_000 ? "live" : "refresh",
            verifiedBy: verified ? provider : undefined,
            rateSource: provider === "xenia" ? "xbox-network" : provider === "rpcs3" || provider === "shadps4" ? "psn" : provider,
            grade: row.trophyGrade, score: row.xeniaScore?.gamerscore ?? row.xboxNetworkScore?.gamerscore,
            description: row.strDescription, requirement: row.flMaxProgress > 1 ? row.flMaxProgress : undefined,
            total: completionTotal ?? (collection ? undefined : model.nTotal),
            earned: ordered ? model.nAchieved - dated.length + index + 1 : undefined },
          provider, appId, id, targetId: row.strID, title: row.strName, art: steamMilestoneArt(row.strImage), game: game(appId), at: row.rtUnlocked * 1000, rate: row.flAchieved,
          first: (!collection && model.nAchieved === 1) || (ordered && row === dated[0] && dated.length === model.nAchieved),
          completed: provider === "psn" ? completionTotal !== undefined : ordered && model.nTotal === model.nAchieved && row === dated.at(-1),
          ...(repair && {completionOnly:true}),
        };
        if (observations.size >= 4096) observations.clear();
        observations.set(identity, row.flAchieved);
        if (!fresh || !session) {
          if (repair) {
            record(owner, event);
            continue;
          }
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
        if (allowToast && !stale && (!notice?.milestone.completed && (notice?.milestone.kind !== "streak" || milestone.completed))) {
          notice = { ...event, milestone, total: completionTotal ?? model.nTotal, art: row.strImage };
        }
      }
      if (notice && session) present(notice, () => sessions.get(appId) === session && session.viewer === viewer());
    },
    dispose() { sessions.clear(); },
  };
}
