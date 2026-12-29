import { emptyMilestones, updateStreak, validateMilestones, type MilestoneState } from "@core/ac-milestone-model";
import { steamMilestoneArt } from "./decky-steam-game-milestones";

type Entry = MilestoneState["recent"][number];

// Union is independent of the order files arrive in. Never sum two snapshots:
// both devices may already contain the same imported unlocks.
export function mergeMilestones(states: MilestoneState[]): MilestoneState {
  const result = emptyMilestones();
  const keys = new Set<string>(), games = new Set<string>(), weeks = new Set<number>();
  const buckets = new Map<number, Set<string>>();
  const recent = new Map<string, Entry>();
  let legacy = 0, latest = 0, latestCount = 0;
  for (const state of states) {
    validateMilestones(state);
    for (const key of state.seen) keys.add(key);
    for (const game of state.finished) games.add(game);
    legacy = Math.max(legacy, state.tracked - state.seen.length);
    result.record = Math.max(state.record, result.record);
    for (let i = 0; i < state.run; i++) weeks.add(state.week - i);
    for (const week of state.goals ?? []) weeks.add(week);
    if (state.weekly && state.weekly.week >= latest) {
      latestCount = Math.max(latest === state.weekly.week ? latestCount : 0, state.weekly.unlocks);
      latest = state.weekly.week;
    }
    for (const bucket of state.buckets ?? []) {
      const unique = buckets.get(bucket.week) ?? new Set<string>();
      for (const id of bucket.keys) unique.add(id);
      buckets.set(bucket.week, unique);
      if (unique.size >= 5) weeks.add(bucket.week);
    }
    for (const { kind, at, title, provider, game, rate, count, completed, art, appId, targetId, ordinal } of state.recent) {
      const key = JSON.stringify([at, provider, game, title, kind, completed]);
      const prev = recent.get(key);
      if (!prev || count > prev.count || (count === prev.count && ((!prev.art && art) || (!prev.targetId && targetId))))
        recent.set(key, { ...(appId && targetId ? { appId, targetId } : {}), ...(ordinal ? { ordinal } : {}), kind, at, title, provider, game, count, ...(completed ? { completed } : {}), rate, art: steamMilestoneArt(art) });
    }
  }
  result.tracked = keys.size + legacy;
  // Never drop a peer's keys to make a merge fit: that would count them
  // again on the next import. Reject oversized merges before changing local data.
  result.seen = [...keys].sort();
  result.finished = [...games].sort();
  result.buckets = [...buckets].sort(([a],[b]) => b - a).slice(0, 52)
    .map(([week, ids]) => ({ week, keys: [...ids].sort().slice(0, 5) }));
  if (latest) result.weekly = { week: latest, unlocks: Math.max(latestCount, result.buckets[0]?.week === latest ? result.buckets[0].keys.length : 0) };
  updateStreak(result, weeks);
  result.recent = [...recent].sort(([a,x],[b,y]) => y.at - x.at || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0,20).map(([,row]) => row);
  validateMilestones(result);
  return result;
}
