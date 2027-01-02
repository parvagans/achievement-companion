export const milestoneKinds = ["first", "rare", "ultra", "streak", "personal"] as const;
export type MilestoneKind = typeof milestoneKinds[number];
export type Milestone = { kind: MilestoneKind; count: number; completed?: boolean };
export interface MilestoneUnlock {
  history?: {
    origin?: "live" | "refresh" | undefined;
    verifiedBy?: string | undefined;
    release?: string | undefined;
    account?: string | undefined;
    mode?: string | undefined;
    set?: string | undefined;
    platform?: string | undefined;
    developer?: string | undefined;
    genre?: string | undefined;
    publisher?: string | undefined;
    revision?: string | undefined;
    rateMode?: string | undefined;
    source?: string | undefined;
    rateSource?: string | undefined;
    estimated?: boolean | undefined;
    earned?: number | undefined;
    total?: number | undefined;
    hidden?: boolean | undefined;
    grade?: string | undefined;
    score?: number | undefined;
    points?: number | undefined;
    description?: string | undefined;
    requirement?: number | undefined;
  } | undefined;
  provider: string;
  appId: number;
  id: string;
  targetId?: string | undefined;
  game: string;
  art?: string | undefined;
  title: string;
  at: number;
  rate?: number | undefined;
  first?: boolean | undefined;
  completed?: boolean | undefined;
  completionOnly?: true;
}
interface Entry extends Milestone {
  appId?: number;
  targetId?: string;
  ordinal?: number;
  art?: string | undefined;
  game: string;
  title: string;
  at: number;
  provider: string;
  rate?: number | undefined;
}
export interface MilestoneState {
  tracked: number;
  week: number;
  run: number;
  weekly?: { week: number; unlocks: number };
  goals?: number[];
  buckets?: { week: number; keys: string[] }[];
  record: number;
  recent: Entry[];
  seen: string[];
  finished: string[];
}

export function lifetimeMilestoneStats(state: MilestoneState) {
  return { unlocks: state.tracked, completions: state.finished.length, streak: state.record };
}

export function emptyMilestones(): MilestoneState {
  return { tracked: 0, week: 0, run: 0, record: 0, recent: [], seen: [], finished: [] };
}

// Use the local civil date so the Monday boundary survives DST and New Year.
export function milestoneWeek(at: number) {
  const d = new Date(at);
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000 + 3) / 7);
}

export function currentStreak(state: MilestoneState, now: number) {
  return milestoneWeek(now) - state.week > 1 ? 0 : state.run;
}

// Rebuild from distinct weeks for both late local unlocks and folder merges.
// Existing records can predate the retained weekly history.
export function updateStreak(state: MilestoneState, weeks: Iterable<number>) {
  state.goals = [...new Set(weeks)].sort((a, b) => a - b);
  state.week = 0;
  state.run = 0;
  for (const week of state.goals) {
    state.run = state.week === week - 1 ? state.run + 1 : 1;
    state.week = week;
    state.record = Math.max(state.record, state.run);
  }
}

export function applyMilestone(state: MilestoneState, event: MilestoneUnlock): Milestone[] {
  const gameKey = event.provider + ":" + event.appId;
  const key = gameKey + ":" + event.id;
  const secondary = event.provider === "psn" && /^psn:[^:]+:([^:]+):/u.exec(event.targetId ?? "")?.[1];
  const completionKey = secondary ? gameKey + ":" + secondary : gameKey;
  const completed = !!event.completed && !state.finished.includes(completionKey);
  const alreadySeen = state.seen.includes(key);
  if (!event.id || key.length > 512 || !Number.isSafeInteger(event.at) || event.at <= 0 ||
      event.provider.length > 160 || (alreadySeen || event.completionOnly) && !(event.provider === "psn" && completed)) return [];
  const week = milestoneWeek(event.at);
  if (!Number.isSafeInteger(week) || week > 100000) return [];
  if (alreadySeen || event.completionOnly) {
    state.finished.push(completionKey);
    updateStreak(state, [...state.goals ?? Array.from({length:state.run},(_,i)=>state.week-i), week]);
    const award:Milestone = {kind:"streak",count:state.run,completed:true};
    state.recent = [{...award,appId:event.appId,targetId:event.targetId??event.id,at:event.at,
      provider:event.provider,game:event.game.slice(0,160),title:event.title.slice(0,160),art:event.art,rate:event.rate},
      ...state.recent].sort((a,b)=>b.at-a.at).slice(0,20);
    return [award];
  }
  // Keep enough IDs to reconcile devices that have played offline.
  state.seen.unshift(key);
  if (state.seen.length > 16000) state.seen.pop();
  state.tracked++;
  const awards: Milestone[] = [];
  state.buckets ??= [];
  let bucket = state.buckets.find(entry => entry.week === week);
  if (!bucket) {
    bucket = { week, keys: [] };
    state.buckets.push(bucket);
    state.buckets.sort((a, b) => b.week - a.week);
    state.buckets.splice(52);
  }
  if (bucket.keys.length < 5) bucket.keys.push(key);
  if (!state.weekly || week > state.weekly.week) state.weekly = { week, unlocks: 0 };
  if (week === state.weekly.week) state.weekly.unlocks++;
  const rate = event.rate !== undefined && event.rate > 0 && event.rate <= 100 ? event.rate : undefined;
  const rare = rate !== undefined && rate < 10;
  const reachedGoal = completed || rare || bucket.keys.length >= 5 ||
    (state.weekly.week === week && state.weekly.unlocks >= 5);
  const qualifies = reachedGoal && week > state.week;
  if (reachedGoal) {
    const goals = state.goals ?? Array.from({ length: state.run }, (_, index) => state.week - index);
    if (!goals.includes(week)) updateStreak(state, [...goals, week]);
  }
  if (completed) {
    state.finished.push(completionKey);
    awards.push({ kind: "streak", count: state.run, completed: true });
  }
  if ([100, 500].includes(state.tracked) || state.tracked % 1000 === 0) {
    awards.push({ kind: "personal", count: state.tracked });
  }
  if (rare) awards.push({ kind: rate < 1 ? "ultra" : "rare", count: 1 });
  if (event.first) awards.push({ kind: "first", count: 1 });
  // Keep the rare or personal heading on a qualifying unlock. The weekly
  // result is still recorded, without playing a second notification.
  if (qualifies && !completed) awards.push({ kind: "streak", count: state.run });
  if (awards.length) {
    const { at, provider, game, title } = event;
    const targetId = event.targetId ?? event.id;
    const link = integer(event.appId, 0xffffffff) && event.appId && targetId && targetId.length <= 512
      ? { appId: event.appId, targetId } : {};
    state.recent = [...awards.map(award => ({ ...award, ...link, ordinal: state.tracked, at, provider, art: event.art, game: game.slice(0, 160), title: title.slice(0, 160), rate })),
      ...state.recent].sort((a, b) => b.at - a.at).slice(0, 20);
  }
  return awards;
}

const integer = (n: unknown, limit = 10_000_000): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= limit;
const ids = (v: unknown, limit: number): v is string[] => Array.isArray(v) && v.length <= limit &&
  v.every(id => typeof id === "string" && id.length > 0 && id.length <= 512);

function validEntry(row: Entry) {
  return row && milestoneKinds.includes(row.kind) && integer(row.count) && integer(row.at, 8640000000000000)
    && [row.game, row.title, row.provider].every(text => typeof text === "string" && text.length <= 160)
    && (row.appId === undefined || (integer(row.appId, 0xffffffff) && row.appId > 0))
    && (row.targetId === undefined || ids([row.targetId], 1))
    && (row.ordinal === undefined || integer(row.ordinal))
    && (row.completed === undefined || typeof row.completed === "boolean")
    && (row.rate === undefined || (Number.isFinite(row.rate) && row.rate >= 0 && row.rate <= 100));
}

export function validateMilestones(state: MilestoneState) {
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
