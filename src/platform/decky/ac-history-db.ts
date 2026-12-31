import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import type { HistoryKind } from "@core/ac-history-model";

export function openLedger(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("ac-unlock-ledger", 6);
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
      if (oldVersion < 5) {
        db.createObjectStore("ac_cloud_state", { keyPath: "viewer" });
        db.createObjectStore("ac_cloud_outbox", { keyPath: ["viewer", "key"] });
        db.createObjectStore("ac_cloud_unlocks", { keyPath: ["viewer", "sequence"] });
      }
      if (oldVersion < 4) {
        db.createObjectStore("ac_integrity", { keyPath: ["viewer", "id"] });
        if (oldVersion) {
          const tx = request.transaction!;
          for (const name of ["ac_history", "unlocks"] as const) {
            const rows = tx.objectStore(name).openCursor();
            rows.onsuccess = () => {
              if (!rows.result) return;
              recordHistoryRow(tx, name, rows.result.value, true);
              rows.result.continue();
            };
          }
        }
      }
      if (oldVersion < 6) {
        const integrity = request.transaction!.objectStore("ac_integrity");
        integrity.createIndex("cloudKey", ["viewer", "cloudKey"]);
        if (oldVersion >= 4) {
          const records = integrity.openCursor();
          records.onsuccess = () => {
            const cursor = records.result;
            if (!cursor) return;
            const cloudKey = integrityCloudKey(cursor.value.id);
            if (cloudKey) cursor.update({ ...cursor.value, cloudKey });
            cursor.continue();
          };
        }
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
      const tx = db.transaction(["ac_history", "unlocks", "ac_integrity", "ac_cloud_state", "ac_cloud_outbox"], "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? Error("History transaction aborted"));
      const observed = Date.now();
      try {
        run(tx, (kind, key, data) => {
          const row = { viewer, kind, key, observed, schema: 1, data };
          tx.objectStore("ac_history").put(row);
          recordHistoryRow(tx, "ac_history", row);
        });
      } catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}

type Store = "ac_history" | "unlocks";
type Row = { viewer: string; kind?: string; key?: string; provider?: string; appId?: number; id?: string };

export function historyKey(name: Store, row: Row) {
  return name === "ac_history" ? [row.viewer, row.kind!, row.key!] : [row.viewer, row.provider!, row.appId!, row.id!];
}

export function historyId(name: Store, row: Row) {
  return JSON.stringify([name, ...historyKey(name, row).slice(1)]);
}

// Sort nested fields and distinguish optional fields from nulls and absent keys.
// Tag containers so that ordinary user data cannot collide with the undefined marker.
function canonical(value: unknown): unknown {
  if (value === undefined) return ["undefined"];
  if (typeof value === "bigint") return ["bigint", String(value)];
  if (typeof value === "number" && !Number.isFinite(value)) return ["number", String(value)];
  if (Array.isArray(value)) return ["array", value.map(canonical)];
  if (value && typeof value === "object") {
    const fields = value as Record<string, unknown>;
    return ["object", Object.keys(fields).sort().map(key => [key, canonical(fields[key])])];
  }
  return value;
}

const encoder = new TextEncoder();
export const cloudHistoryHash = (value: string) => bytesToHex(sha256(encoder.encode(value)));

export function cloudOwnerKey(id: string) {
  if (typeof id !== "string" || !id.startsWith('["ac_history","unlocks",')) return;
  try {
    const [, , key] = JSON.parse(id) as unknown[];
    return typeof key === "string" ? key : undefined;
  } catch { return; }
}

function integrityCloudKey(id: string) {
  const key = cloudOwnerKey(id);
  return key === undefined ? undefined : cloudHistoryHash(key);
}

export function historyDigest(name: Store, row: Row, legacy: boolean) {
  const payload = JSON.stringify([1, name, legacy, canonical(row)]);
  return cloudHistoryHash(payload);
}

// A synchronous digest lets both writes share a transaction, including inside cursor callbacks.
export function recordHistoryRow(tx: IDBTransaction, name: Store, row: Row, legacy = false) {
  const id = historyId(name, row);
  const cloudKey = name === "ac_history" && row.kind === "unlocks" ? cloudHistoryHash(row.key!) : undefined;
  tx.objectStore("ac_integrity").put({ viewer: row.viewer, id, legacy, cloudKey, digest: historyDigest(name, row, legacy) });
}

export function forgetHistoryRow(tx: IDBTransaction, name: Store, [viewer, ...parts]: IDBValidKey[]) {
  tx.objectStore("ac_integrity").delete([viewer!, JSON.stringify([name, ...parts])]);
}
