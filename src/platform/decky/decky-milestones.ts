import { historySettings } from "./ac-history-settings";
import { scheduleAcMilestoneSync } from "./ac-cloud-sync";
import { historyFlags } from "@core/ac-history-verification";
import { saveTrackedUnlock } from "./ac-unlock-ledger";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

import {
  applyMilestone, emptyMilestones, validateMilestones,
  type Milestone, type MilestoneKind, type MilestoneState, type MilestoneUnlock,
} from "@core/ac-milestone-model";
export * from "@core/ac-milestone-model";

const prefix = "ac-milestones:v1:";
function readMilestoneText(id: string) {
  return readDeckyStorageText(prefix + id) ?? readDeckyStorageText("achievement-companion:milestones:v1:" + id);
}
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
  return readMilestoneText(kind) !== "off";
}
export function prepareMilestonePreference(kind: MilestoneKind | "all", enabled: boolean) {
  return { key: prefix + kind, value: enabled ? "on" : "off", notify };
}

export function setMilestoneEnabled(kind: MilestoneKind | "all", enabled: boolean) {
  const change = prepareMilestonePreference(kind, enabled);
  const saved = writeDeckyStorageTextPreservingExisting(change.key, change.value);
  if (saved) notify();
  return saved;
}
// An unreadable history is different from a new player. Background tracking
// and sync must not publish a blank replacement for a damaged local save.
export function loadMilestoneHistory(viewer: string): MilestoneState {
  const raw = readMilestoneText(viewer);
  if (raw === undefined) return emptyMilestones();
  const state: MilestoneState = JSON.parse(raw);
  validateMilestones(state);
  return state;
}

export function readMilestones(viewer: string | undefined): MilestoneState {
  try { if (viewer) return loadMilestoneHistory(viewer); }
  catch { /* Keep the display usable without changing the saved data. */ }
  return emptyMilestones();
}

export function saveMilestoneHistory(viewer: string, state: MilestoneState, announce = true) {
  const text = JSON.stringify(state);
  if (text === readDeckyStorageText(prefix + viewer)) return true;
  if (!writeDeckyStorageTextPreservingExisting(prefix + viewer, text)) return false;
  if (announce) notify();
  return true;
}

// Read state stays on this device. Restoring a backup is not a new unlock.
function unreadKeys(viewer: string): string[] {
  try {
    const keys: unknown = JSON.parse(readDeckyStorageText(prefix + "unread:" + viewer) ?? "[]");
    if (Array.isArray(keys)) return keys.filter(key => typeof key === "string").slice(0, 20);
  } catch { /* Invalid read markers must never affect earned progress. */ }
  return [];
}

export function milestoneKey(row: MilestoneState["recent"][number]) {
  return JSON.stringify([row.at, row.provider, row.game, row.title, row.kind, !!row.completed]);
}

export function unreadMilestones(viewer: string | undefined, state?: MilestoneState) {
  if (!viewer) return [];
  const keys = new Set(unreadKeys(viewer));
  if (!keys.size) return [];
  return (state ?? readMilestones(viewer)).recent.map(milestoneKey).filter(key => keys.has(key));
}

export function markMilestonesRead(viewer: string, rows: MilestoneState["recent"]) {
  const keys = unreadKeys(viewer);
  const opened = new Set(rows.map(milestoneKey));
  const remaining = keys.filter(key => !opened.has(key));
  if (remaining.length !== keys.length && writeDeckyStorageTextPreservingExisting(
    prefix + "unread:" + viewer, JSON.stringify(remaining))) notify();
}

export function recordMilestone(viewer: string | undefined, event: MilestoneUnlock): Milestone | undefined {
  if (!viewer) return;
  const persist = (awards: Milestone[] = []) => { void saveTrackedUnlock(viewer, event, awards).catch(() => undefined); };
  const show = milestoneEnabled();
  if ((!show && !historySettings(viewer).enabled) || historyFlags(event, Date.now()).length) { persist(); return; }
  let state: MilestoneState;
  try { state = loadMilestoneHistory(viewer); }
  catch { persist(); return; }
  const previous = state.tracked;
  const awards = applyMilestone(state, event);
  persist(awards);
  if ((state.tracked === previous && !awards.some(award => award.completed)) || !saveMilestoneHistory(viewer, state, false)) return;
  if (event.provider === "psn" && awards.some(award => award.completed)) scheduleAcMilestoneSync(viewer);

  if (!show) { notify(); return; }
  if (awards.length) {
    const pending = new Set(unreadKeys(viewer));
    for (const row of state.recent) if (row.ordinal === state.tracked && row.at === event.at) pending.add(milestoneKey(row));
    const keys = state.recent.map(milestoneKey).filter(key => pending.has(key));
    writeDeckyStorageTextPreservingExisting(prefix + "unread:" + viewer, JSON.stringify(keys));
  }
  notify();
  const selected = awards.find(award => milestoneEnabled(award.kind));
  if (selected?.kind === "first" && milestoneEnabled("streak")) {
    return awards.find(award => award.kind === "streak") ?? selected;
  }
  return selected;
}
