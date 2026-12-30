import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { openLedger, writeHistory, historyDigest } from "../src/platform/decky/ac-history-db";
import { auditHistory } from "../src/platform/decky/ac-history-integrity";
import { saveTrackedUnlock } from "../src/platform/decky/ac-history";
import { historySettings, storeHistorySettings } from "../src/platform/decky/ac-history-settings";

const storage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} });

async function change(name: string, edit: (store: IDBObjectStore) => void) {
  const db = await openLedger();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(name, "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      edit(tx.objectStore(name));
    });
  } finally { db.close(); }
}

test("upgrading v3 baselines existing records as unverified, then detects changes", async () => {
  const viewer = "older";
  const row = { viewer, provider: "steam", appId: 1, id: "first", at: 1 };
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("ac-unlock-ledger", 3);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("ac_restore", { keyPath: ["viewer", "page"] });
      db.createObjectStore("unlocks", { keyPath: ["viewer", "provider", "appId", "id"] }).add(row);
      db.createObjectStore("ac_history", { keyPath: ["viewer", "kind", "key"] })
        .add({ viewer, kind: "games", key: "1", data: { title: "Test" } });
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  const seen: boolean[] = [];
  assert.deepEqual(await auditHistory(viewer, (_, legacy) => seen.push(legacy)), { checked: 2, flagged: 0, legacy: 2 });
  assert.deepEqual(seen, [true]);
  await change("unlocks", store => store.put({ ...row, at: 2 }));
  assert.deepEqual(await auditHistory(viewer), { checked: 2, flagged: 1, legacy: 1 });
});

test("sorted nested fields are deterministic and optional values remain distinct", () => {
  const viewer = "canonical";
  const digest = (data: object) => historyDigest("ac_history", { viewer, data }, false);
  assert.equal(digest({ b: 1, a: [{ z: "雪", x: undefined }] }), digest({ a: [{ x: undefined, z: "雪" }], b: 1 }));
  assert.notEqual(digest({ x: undefined }), digest({}));
  assert.notEqual(digest([undefined]), digest([null]));
  assert.notEqual(digest([undefined]), digest([["undefined"]]));
});

test("paged checks isolate viewers and flag deletions, edits and unexpected additions", async () => {
  const viewer = "paged";
  await writeHistory(viewer, (_, put) => {
    for (let i = 0; i < 256; i++) put("games", String(i), { title: String(i) });
  });
  await writeHistory("other", (_, put) => put("games", "0", {}));
  await change("ac_history", store => {
    store.delete([viewer, "games", "0"]);
    store.put({ viewer, kind: "games", key: "1", data: { title: "edited" } });
    store.add({ viewer, kind: "games", key: "extra", data: {} });
  });
  const seen: string[] = [];
  assert.deepEqual(await auditHistory(viewer, row => seen.push(row.key)), { checked: 257, flagged: 3, legacy: 0 });
  assert.equal(new Set(seen).size, 254);
  assert.deepEqual(await auditHistory("other"), { checked: 1, flagged: 0, legacy: 0 });
});

test("a missing manifest is flagged on every check", async () => {
  await writeHistory("missing", (_, put) => put("games", "1", {}));
  await change("ac_integrity", store => store.delete(IDBKeyRange.bound(["missing"], ["missing", []])));
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await auditHistory("missing"), { checked: 1, flagged: 1, legacy: 0 });
  }
});

test("aborting a write rolls back both records and digests", async () => {
  await assert.rejects(writeHistory("aborted", (_, put) => {
    put("games", "1", {});
    throw Error("rollback");
  }), /rollback/);
  assert.deepEqual(await auditHistory("aborted"), { checked: 0, flagged: 0, legacy: 0 });
});

test("regular unlock writes, rarity changes and corrections keep the manifest in sync", async () => {
  const viewer = "76561198000000012";
  storeHistorySettings(viewer, { ...historySettings(viewer), since: 0, enabled: true });
  const event = { provider: "steam", appId: 123, at: Date.now() - 500, id: "first" };
  await saveTrackedUnlock(viewer, event);
  await saveTrackedUnlock(viewer, { ...event, rate: 3 });
  await saveTrackedUnlock(viewer, { ...event, at: event.at + 1 }, [], "corrected");
  const clean = await auditHistory(viewer);
  assert.ok(clean.checked > 1);
  assert.equal(clean.flagged, 0);
  await change("unlocks", store => store.clear());
  assert.deepEqual(await auditHistory(viewer), { ...clean, flagged: 1 });
});
