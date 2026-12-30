import { historyDigest, historyId, historyKey, openLedger } from "./ac-history-db";


type Visit = (row: { kind: string; key: string; data: any }, legacy: boolean) => void;
type Entry = { id: string; legacy: boolean; digest: string };

function matches(name: "ac_history" | "unlocks", row: Parameters<typeof historyDigest>[1], entry: Entry) {
  try {
    return typeof entry.legacy === "boolean" && entry.digest === historyDigest(name, row, entry.legacy);
  } catch {
    // Invalid structured clones such as cyclic records should fail only their own check.
    return false;
  }
}

// The local manifest detects discrepancies while it survives. Both stores are writable
// by the device owner, so matching rows provide no proof of origin.
export async function auditHistory(viewer: string, visit?: Visit) {
  const db = await openLedger();
  try {
    return await new Promise<{ checked: number; flagged: number; legacy: number }>((resolve, reject) => {
      const tx = db.transaction(["ac_integrity", "ac_history", "unlocks"]);
      const expected = new Map<string, Entry>();
      const result = { checked: 0, flagged: 0, legacy: 0 };
      tx.onabort = () => reject(tx.error ?? Error("History check aborted"));
      tx.oncomplete = () => {
        // Unmatched entries are deleted records.
        result.checked += expected.size;
        result.flagged += expected.size;
        resolve(result);
      };

      // One read snapshot, retaining only the manifest and a bounded page of records.
      function read(name: "ac_integrity" | "ac_history" | "unlocks", lower: IDBValidKey = [viewer]) {
        const range = IDBKeyRange.bound(lower, [viewer, []], true, true);
        const page = tx.objectStore(name).getAll(range, 128);
        page.onsuccess = () => {
          const rows = page.result;
          for (const row of rows) {
            if (name === "ac_integrity") {
              expected.set(row.id, row);
              continue;
            }
            const id = historyId(name, row);
            const entry = expected.get(id);
            result.checked++;
            if (!entry || !matches(name, row, entry)) result.flagged++;
            else {
              if (entry.legacy) result.legacy++;
              if (name === "ac_history") visit?.(row, entry.legacy);
            }
            expected.delete(id);
          }
          if (rows.length === 128) {
            const last = rows.at(-1);
            read(name, name === "ac_integrity" ? [viewer, last.id] : historyKey(name, last));
          } else if (name === "ac_integrity") read("ac_history");
          else if (name === "ac_history") read("unlocks");
        };
      }
      read("ac_integrity");
    });
  } finally { db.close(); }
}
