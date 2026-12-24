import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export const milestoneKinds = ["first", "rare", "ultra", "streak", "personal"] as const;
export type MilestoneKind = typeof milestoneKinds[number];
export type Milestone = { kind: MilestoneKind; count: number; completed?: boolean };
export interface MilestoneUnlock {
  provider: string;
  appId: number;
  id: string;
  game: string;
  art?: string | undefined;
  title: string;
  at: number;
  rate?: number | undefined;
  first?: boolean | undefined;
  completed?: boolean | undefined;
}
interface Entry extends Milestone {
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

export function applyMilestone(state: MilestoneState, event: MilestoneUnlock): Milestone[] {
  const gameKey = event.provider + ":" + event.appId;
  const key = gameKey + ":" + event.id;
  if (!event.id || !Number.isFinite(event.at) || event.at <= 0 || state.seen.includes(key)) return [];
  // Keep enough IDs to reconcile devices that have played offline.
  state.seen.unshift(key);
  if (state.seen.length > 16000) state.seen.pop();
  state.tracked++;
  const awards: Milestone[] = [];
  const week = milestoneWeek(event.at);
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
  const rare = event.rate !== undefined && event.rate > 0 && event.rate < 10;
  const completed = event.completed && !state.finished.includes(gameKey);
  const qualifies = week > state.week && (completed || rare || (week === state.weekly.week && state.weekly.unlocks >= 5));
  if (qualifies) {
    state.goals ??= Array.from({ length: state.run }, (_, index) => state.week - index);
    state.goals.push(week);
    state.run = week === state.week + 1 ? state.run + 1 : 1;
    state.week = week;
    state.record = Math.max(state.record, state.run);
  }
  if (completed) {
    state.finished.push(gameKey);
    awards.push({ kind: "streak", count: state.run, completed: true });
  }
  if ([100, 500].includes(state.tracked) || state.tracked % 1000 === 0) {
    awards.push({ kind: "personal", count: state.tracked });
  }
  const rate = event.rate;
  if (rare && rate !== undefined) awards.push({ kind: rate < 1 ? "ultra" : "rare", count: 1 });
  if (event.first) awards.push({ kind: "first", count: 1 });
  // Keep the rare or personal heading on a qualifying unlock. The weekly
  // result is still recorded, without playing a second notification.
  if (qualifies && !completed) awards.push({ kind: "streak", count: state.run });
  if (awards.length) {
    const { at, provider, game, title } = event;
    state.recent = [...awards.map(award => ({ ...award, at, provider, art: event.art, game: game.slice(0, 160), title: title.slice(0, 160), rate })),
      ...state.recent].sort((a, b) => b.at - a.at).slice(0, 20);
  }
  return awards;
}

const prefix = "achievement-companion:milestones:v1:";
const listeners = new Set<() => void>();
let revision = 0;
export const milestoneRevision = () => revision;
export function subscribeMilestones(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify() {
  revision++;
  for (const listener of listeners) listener();
}

export function milestoneEnabled(kind: MilestoneKind | "all" = "all") {
  if (kind !== "all" && !milestoneEnabled()) return false;
  return readDeckyStorageText(prefix + kind) !== "off";
}
export function setMilestoneEnabled(kind: MilestoneKind | "all", enabled: boolean) {
  const saved = writeDeckyStorageTextPreservingExisting(prefix + kind, enabled ? "on" : "off");
  if (saved) notify();
  return saved;
}
export function readMilestones(viewer: string | undefined): MilestoneState {
  if (viewer) {
    try {
      const state = JSON.parse(readDeckyStorageText(prefix + viewer) ?? "null") as MilestoneState | null;
      if (state && [state.tracked, state.week, state.run, state.record].every(Number.isSafeInteger)
        && Array.isArray(state.seen) && Array.isArray(state.finished) && Array.isArray(state.recent)
        && state.recent.every(row => row && milestoneKinds.includes(row.kind) && typeof row.title === "string"
          && typeof row.game === "string" && Number.isFinite(row.at))) return state;
    } catch { /* An incomplete local save must never block the original notification. */ }
  }
  return emptyMilestones();
}

export function saveMilestoneHistory(viewer: string, state: MilestoneState) {
  const text = JSON.stringify(state);
  if (text === readDeckyStorageText(prefix + viewer)) return true;
  if (!writeDeckyStorageTextPreservingExisting(prefix + viewer, text)) return false;
  notify();
  return true;
}

export function recordMilestone(viewer: string | undefined, event: MilestoneUnlock): Milestone | undefined {
  if (!viewer || !milestoneEnabled()) return;
  const state = readMilestones(viewer);
  const previous = state.tracked;
  const awards = applyMilestone(state, event);
  if (state.tracked !== previous) saveMilestoneHistory(viewer, state);
  return awards.find(award => milestoneEnabled(award.kind));
}
