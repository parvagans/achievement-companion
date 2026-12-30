import type { LedgerRow } from "@core/ac-personal-progress";
export { saveTrackedUnlock } from "./ac-history";
import { openLedger } from "./ac-history-db";

export function dayBounds(at: number) {
  const date = new Date(at);
  const start = date.setHours(0, 0, 0, 0);
  return [start, date.setDate(date.getDate() + 1)] as const;
}

// Only count days represented on screen. Never scan all unlocks during gameplay.
export async function readUnlockDays(viewer: string, dates: number[]) {
  const counts = new Map<number, number>();
  if (!dates.length || typeof indexedDB === "undefined") return counts;
  const db = await openLedger();
  try {
    const index = db.transaction("unlocks").objectStore("unlocks").index("sessionDate");
    await Promise.all([...new Set(dates.map(at => dayBounds(at)[0]))].map(start =>
      new Promise<void>((resolve, reject) => {
        const end = dayBounds(start)[1];
        const request = index.count(IDBKeyRange.bound([viewer, start], [viewer, end], false, true));
        request.onsuccess = () => { counts.set(start, request.result); resolve(); };
        request.onerror = () => reject(request.error);
      })));
    return counts;
  } finally { db.close(); }
}

// Read in bounded pages on demand. A long history should not hold the game
// thread in a single large getAll() or create one browser task per unlock.
export async function readPersonalProgress(viewer: string, consume: (row: LedgerRow) => void,
  active: () => boolean) {
  if (typeof indexedDB === "undefined") throw Error("Local history unavailable");
  const db = await openLedger();
  try {
    let lower: IDBValidKey = [viewer];
    while (active()) {
      const rows = await new Promise<(LedgerRow & { id: string })[]>((resolve, reject) => {
        const store = db.transaction("unlocks").objectStore("unlocks");
        const request = store.getAll(IDBKeyRange.bound(lower, [viewer, []], true, true), 256);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      if (!active()) return;
      rows.forEach(consume);
      const last = rows.at(-1);
      if (!last || rows.length < 256) return;
      lower = [viewer, last.provider, last.appId, last.id];
    }
  } finally { db.close(); }
}
