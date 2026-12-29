import type { MilestoneUnlock } from "@core/ac-milestone-model";

// Separate from the bounded, portable feed. Keep identifiers on this device
// and never persist artwork URLs, paths or account credentials in the ledger.
function openLedger(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ac-unlock-ledger", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("unlocks", { keyPath: ["viewer", "provider", "appId", "id"] });
      store.createIndex("sessionDate", ["viewer", "at"]);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveTrackedUnlock(viewer: string, event: MilestoneUnlock) {
  if (typeof indexedDB === "undefined") return;
  const db = await openLedger();
  try {
    const { provider, appId, id, at, rate } = event;
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("unlocks", "readwrite");
      const store = tx.objectStore("unlocks");
      const existing = store.getKey([viewer, provider, appId, id]);
      existing.onsuccess = () => {
        if (existing.result === undefined) store.add({ viewer, provider, appId, id, at, rate });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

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
