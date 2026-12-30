import type { HistoryKind } from "@core/ac-history-model";

export function openLedger(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ac-unlock-ledger", 3);
    request.onupgradeneeded = ({ oldVersion }) => {
      const db = request.result;
      if (oldVersion < 1) {
        const store = db.createObjectStore("unlocks", { keyPath: ["viewer", "provider", "appId", "id"] });
        store.createIndex("sessionDate", ["viewer", "at"]);
      }
      if (oldVersion < 3) db.createObjectStore("ac_restore", { keyPath: ["viewer", "page"] });
      if (oldVersion < 2) {
        const history = db.createObjectStore("ac_history", { keyPath: ["viewer", "kind", "key"] });
        history.createIndex("observed", ["viewer", "kind", "observed"]);
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

export const viewerRange = (viewer: string) => IDBKeyRange.bound([viewer], [viewer, []], true, true);
export async function writeHistory(viewer: string, run: (tx: IDBTransaction,
  put: (kind: HistoryKind, key: string, data: object) => void) => void) {
  const db = await openLedger();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["ac_history", "unlocks"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("History transaction aborted"));
      const observed = Date.now();
      try {
        run(tx, (kind, key, data) => tx.objectStore("ac_history").put({ viewer, kind, key, observed, schema: 1, data }));
      } catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}
