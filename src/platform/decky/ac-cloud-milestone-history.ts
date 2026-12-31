import { validateMilestones, type MilestoneState } from "@core/ac-milestone-model";
import { cloudHistoryHash } from "./ac-history-db";
import { readDeckyStorageText } from "./storage";

export type MilestoneCursor = { head: string; through: number };

// Older milestone saves know which unlocks were seen even when no dated ledger
// event exists. Keep these private fingerprints out of the dated scoring history.
export function readCloudMilestones(viewer: string): MilestoneState | undefined {
  try {
    const raw = readDeckyStorageText("ac-milestones:v1:" + viewer)
      ?? readDeckyStorageText("achievement-companion:milestones:v1:" + viewer);
    if (!raw) return;
    const state: MilestoneState = JSON.parse(raw);
    validateMilestones(state);
    return state;
  } catch { return; }
}

export function milestonePage(viewer: string, snapshot?: MilestoneState, cursor?: MilestoneCursor) {
  if (!snapshot?.seen.length) return;
  const { seen, tracked } = snapshot;
  let end = seen.length;
  if (cursor) {
    const index = seen.indexOf(cursor.head);
    // Merged or restored saves can reorder keys. Replaying a page is idempotent.
    if (index >= 0 && tracked - index === cursor.through) end = index;
  }
  if (!end) return;
  const start = Math.max(0, end - 128);
  const keys = seen.slice(start, end).map(key => cloudHistoryHash(JSON.stringify(["milestone", viewer, key])));
  // A bounded legacy save can retain its original total after retiring old IDs.
  const floor = !start && tracked > seen.length ? tracked : 0;
  return { payload: { keys, floor }, next: { head: seen[start]!, through: tracked - start }, more: start > 0 };
}
