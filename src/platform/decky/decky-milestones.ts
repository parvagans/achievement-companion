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

export function saveMilestoneHistory(viewer: string, state: MilestoneState) {
  const text = JSON.stringify(state);
  if (text === readDeckyStorageText(prefix + viewer)) return true;
  if (!writeDeckyStorageTextPreservingExisting(prefix + viewer, text)) return false;
  notify();
  return true;
}

export function recordMilestone(viewer: string | undefined, event: MilestoneUnlock): Milestone | undefined {
  if (!viewer || !milestoneEnabled()) return;
  let state: MilestoneState;
  try { state = loadMilestoneHistory(viewer); }
  catch { return; }
  const previous = state.tracked;
  const awards = applyMilestone(state, event);
  if (state.tracked !== previous && !saveMilestoneHistory(viewer, state)) return;
  const selected = awards.find(award => milestoneEnabled(award.kind));
  if (selected?.kind === "first" && milestoneEnabled("streak")) {
    return awards.find(award => award.kind === "streak") ?? selected;
  }
  return selected;
}
