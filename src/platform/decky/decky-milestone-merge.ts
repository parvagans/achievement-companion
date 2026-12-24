import { emptyMilestones, milestoneKinds, type MilestoneState } from "./decky-milestones";
import { steamMilestoneArt } from "./decky-steam-game-milestones";

type Entry = MilestoneState["recent"][number];
const integer = (n: unknown, limit = 10_000_000): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= limit;
const ids = (v: unknown, limit: number): v is string[] => Array.isArray(v) && v.length <= limit &&
  v.every(id => typeof id === "string" && id.length > 0 && id.length <= 512);

function validEntry(row: Entry) {
  return row && milestoneKinds.includes(row.kind) && integer(row.count) && integer(row.at, 8640000000000000)
    && [row.game, row.title, row.provider].every(text => typeof text === "string" && text.length <= 160)
    && (row.completed === undefined || typeof row.completed === "boolean")
    && (row.rate === undefined || (Number.isFinite(row.rate) && row.rate >= 0 && row.rate <= 100));
}

function validate(state: MilestoneState) {
  if (!state || !integer(state.tracked) || !integer(state.week, 100000) || !integer(state.run, state.week)
    || !integer(state.record, 100000) || state.record < state.run || !ids(state.seen, 16000)
    || !ids(state.finished, 16000) || state.tracked < state.seen.length
    || !Array.isArray(state.recent) || state.recent.length > 20 || !state.recent.every(validEntry)
    || (state.weekly !== undefined && (!state.weekly || !integer(state.weekly.week, 100000) || !integer(state.weekly.unlocks, state.tracked)))
    || (state.goals !== undefined && (!Array.isArray(state.goals) || state.goals.length > 10000
      || !state.goals.every(w => integer(w, 100000))))
    || (state.buckets !== undefined && (!Array.isArray(state.buckets) || state.buckets.length > 52
      || !state.buckets.every(b => b && integer(b.week, 100000) && ids(b.keys, 5))))) throw Error("Invalid milestone history");
}

// Union is independent of the order files arrive in. Never sum two snapshots:
// both devices may already contain the same imported unlocks.
export function mergeMilestones(states: MilestoneState[]): MilestoneState {
  const result = emptyMilestones();
  const keys = new Set<string>(), games = new Set<string>(), weeks = new Set<number>();
  const buckets = new Map<number, Set<string>>();
  const recent = new Map<string, Entry>();
  let legacy = 0, latest = 0, latestCount = 0;
  for (const state of states) {
    validate(state);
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
    for (const { kind, at, title, provider, game, rate, count, completed, art } of state.recent) {
      const key = JSON.stringify([at, provider, game, title, kind, completed]);
      const prev = recent.get(key);
      if (!prev || count > prev.count || (count === prev.count && !prev.art && art))
        recent.set(key, { kind, at, title, provider, game, count, ...(completed ? { completed } : {}), rate, art: steamMilestoneArt(art) });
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
  result.goals = [...weeks].sort((a, b) => a - b);
  for (const week of result.goals) {
    result.run = result.week === week - 1 ? result.run + 1 : 1;
    result.week = week;
    result.record = Math.max(result.record, result.run);
  }
  result.recent = [...recent].sort(([a,x],[b,y]) => y.at - x.at || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0,20).map(([,row]) => row);
  validate(result);
  return result;
}
