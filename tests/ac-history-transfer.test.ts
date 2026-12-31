import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { openLedger, viewerRange } from "../src/platform/decky/ac-history-db";
import { historySettings } from "../src/platform/decky/ac-history-settings";
import { saveTrackedUnlock } from "../src/platform/decky/ac-history";
import { transferHistory } from "../src/platform/decky/ac-history-transfer";
import { auditHistory } from "../src/platform/decky/ac-history-integrity";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000000";
const storage = new Map<string, string>();
Object.defineProperties(globalThis, {
  indexedDB: { value: new IDBFactory(), configurable: true },
  IDBKeyRange: { value: IDBKeyRange, configurable: true },
  localStorage: { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } },
});

const lines: string[] = [];
setDeckyBackendCallImplementationForTests(async <T>(_route: string, action: unknown, owner: unknown, offset: unknown, payload: unknown) => {
  assert.equal(owner, viewer);
  if (action === "begin") lines.length = 0;
  if (action === "append") lines.push(String(payload));
  const i = Number(offset);
  return { ok: true, offset: i + (action === "append" || action === "read" ? 1 : 0), payload: lines[i] } as T;
});

async function read(store: string) {
  const db = await openLedger();
  try {
    const query = db.transaction(store).objectStore(store).getAll(viewerRange(viewer));
    return await new Promise<any[]>((resolve, reject) => {
      query.onsuccess = () => resolve(query.result);
      query.onerror = () => reject(query.error);
    });
  } finally { db.close(); }
}

function load(rows: any[]) {
  // Put each record on a separate page to exercise cross-page validation.
  lines.length = 0;
  for (const row of rows) lines.push(JSON.stringify([row]));
  lines.push(JSON.stringify([{ viewer, format: "ac-history-v1", length: lines.length }]));
}

// Establish the recording boundary before constructing the dated unlock fixture.
historySettings(viewer);
const event = { provider: "steam", appId: 321, id: "award", title: "Test", game: "Test game", at: Date.now(),
  history: { release: "321", verifiedBy: "steam", earned: 1, total: 1, origin: "live" as const }, completed: true };

test("restore rejects invalid or replayed facts before replacing the ledger and its manifest", async () => {
  await saveTrackedUnlock(viewer, event);
  await transferHistory(viewer, "export");
  const source = lines.slice(0, -1).flatMap(line => JSON.parse(line));
  const original = await read("ac_history");
  const manifest = await read("ac_integrity");
  const eventRow = source.find(row => row.kind === "unlock_events");
  const summary = source.find(row => !row.kind);
  assert.equal(eventRow.data.verification, "provider_verified");
  const mutations = [
    (rows: any[]) => rows[0].viewer = "76561198000000001",
    (rows: any[]) => rows[0].appId = -1,
    (rows: any[]) => rows[0].completed = false,
    (rows: any[]) => rows[0].rate = 125,
    (rows: any[]) => rows.find(row => row.kind === "unlock_events").data.identity = '["another"]',
    (rows: any[]) => rows.find(row => row.kind === "unlock_events").data.position = 2,
    (rows: any[]) => rows.find(row => row.kind === "unlocks").data.eventId = "missing",
    (rows: any[]) => rows.find(row => row.kind === "game_progress").data = [],
    (rows: any[]) => rows.push({ viewer, provider: event.provider, appId: event.appId, id: event.id, at: event.at }),
    (rows: any[]) => rows.push({ ...summary, id: crypto.randomUUID() }),
    (rows: any[]) => {
      const id = crypto.randomUUID();
      rows.push({ ...summary, id }, { ...eventRow, key: id, data: { ...eventRow.data, eventId: id } });
    },
    (rows: any[]) => rows.push(rows[1]),
  ];
  for (const mutate of mutations) {
    const rows = structuredClone(source);
    mutate(rows);
    load(rows);
    await assert.rejects(transferHistory(viewer, "restore"), mutate.toString());
    assert.deepEqual(await read("ac_history"), original);
    assert.deepEqual(await read("ac_integrity"), manifest);
    assert.deepEqual(await read("ac_restore"), []);
  }
});

test("v3 facts restore with canonical identity and no imported verification, even after re-export", async () => {
  await transferHistory(viewer, "export");
  const rows = lines.slice(0, -1).flatMap(line => JSON.parse(line));
  const event = rows.find(row => row.kind === "unlock_events");
  const { identity, eventId, at, observed } = event.data;
  rows.push({ viewer, kind: "verification", key: "provider:" + eventId, schema: 1, observed,
    data: { eventId, identity, at, observed, verifiedBy: "steam", flags: [], verification: "provider_verified" } });
  for (const row of rows) {
    if (!row.kind) delete row.origin;
    if (row.kind === "unlocks") delete row.data.origin;
    if (row.kind === "unlock_events") {
      for (const key of ["identity", "origin", "verification", "flags", "verifiedBy"]) delete row.data[key];
    }
  }
  load(rows);
  for (let attempt = 0; attempt < 2; attempt++) {
    await transferHistory(viewer, "restore");
    const restored = await read("ac_history");
    const fact = restored.find(row => row.kind === "unlock_events").data;
    assert.equal(fact.identity, identity);
    assert.equal(fact.origin, "imported");
    assert.equal(fact.verification, "local");
    assert.equal(fact.verifiedBy, undefined);
    assert.equal(fact.at, at);
    assert.equal(restored.some(row => row.kind === "verification"), false);
    assert.equal((await read("unlocks"))[0].origin, "imported");
    assert.equal((await auditHistory(viewer)).flagged, 0);
    await transferHistory(viewer, "export");
  }
  await transferHistory(viewer, "delete");
  assert.deepEqual(await read("ac_integrity"), []);
});
