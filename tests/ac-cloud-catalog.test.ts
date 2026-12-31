import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { IDBFactory } from "fake-indexeddb";
import { publishCloudCatalog, type CloudCatalogInput } from "../src/platform/decky/ac-cloud-catalog";
import { openLedger } from "../src/platform/decky/ac-history-db";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000081";
const otherViewer = "76561198000000082";
const marker = "ac-cloud-catalog-success";
const revision = "f".repeat(64);
const catalog = { provider: "retroachievements", game: "945", group: "base", rows: [{ id: "10", points: 2 }] };

function initialize(t: TestContext, reply = (payload: CloudCatalogInput) => ({
  ok: true, revision, total: payload.rows.length, status: "provisional",
})) {
  let activeViewer = viewer;
  const storage = new Map<string, string>();
  const calls: { viewer: string; payload: CloudCatalogInput }[] = [];
  const navigator = { onLine: true };
  Object.defineProperties(globalThis, {
    indexedDB: { value: new IDBFactory(), configurable: true },
    friendStore: { value: { currentUserSteamID: { ConvertTo64BitString: () => activeViewer } }, configurable: true },
    navigator: { value: navigator, configurable: true },
    localStorage: { value: { setItem: (key: string, value: string) => storage.set(key, value) }, configurable: true },
  });
  setDeckyBackendCallImplementationForTests(async <T>(name: string, action: unknown, owner: unknown, payload: unknown) => {
    assert.equal(name, "ac_cloud_request");
    assert.equal(action, "catalog");
    calls.push({ viewer: owner as string, payload: payload as CloudCatalogInput });
    return reply(payload as CloudCatalogInput) as T;
  });
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  return { calls, storage, navigator, switchViewer: (next: string) => { activeViewer = next; } };
}

async function saveConsent(owner: string, overrides: object = {}) {
  const db = await openLedger();
  try {
    const tx = db.transaction("ac_cloud_state", "readwrite");
    const complete = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    tx.objectStore("ac_cloud_state").put({ viewer: owner, enabled: true, notice: 4, since: 1, cursor: 0, ...overrides });
    await complete;
  } finally { db.close(); }
}

test("catalog checks current opt-in and connectivity before sending", async t => {
  const { calls, navigator, switchViewer } = initialize(t);
  await publishCloudCatalog(catalog);
  for (const disabled of [{ notice: 3 }, { pendingPause: true }, { enabled: false, importing: { complete: false } }]) {
    await saveConsent(viewer, disabled);
    await publishCloudCatalog(catalog);
  }
  await saveConsent(viewer);
  navigator.onLine = false;
  await publishCloudCatalog(catalog);
  navigator.onLine = true;
  const pending = publishCloudCatalog(catalog);
  switchViewer(otherViewer);
  await pending;
  await publishCloudCatalog(catalog);
  assert.deepEqual(calls, []);
  await saveConsent(otherViewer);
  await publishCloudCatalog(catalog);
  assert.deepEqual(calls, [{ viewer: otherViewer, payload: catalog }]);
});

test("catalog submits one sorted set of public fields and deduplicates by account and content", async t => {
  const { calls, storage, switchViewer } = initialize(t);
  await saveConsent(viewer);
  const input = { provider: "steam", game: "1234", group: "base", account: viewer, rows: [
    { id: "Win a Game!", title: "First Win", points: 0, requirement: 50 },
    { id: "_VERY_HIDDEN", hidden: true, grade: "gold", unlocked: true, at: Date.now() },
    { id: "ACH\"Example", hidden: false },
  ] };
  const expected = { provider: "steam", game: "1234", group: "base", rows: [
    { id: 'ACH"Example', hidden: false }, { id: "Win a Game!", points: 0, requirement: 50 },
    { id: "_VERY_HIDDEN", grade: "gold", hidden: true },
  ] };
  await Promise.all([publishCloudCatalog(input), publishCloudCatalog({ ...input, rows: [...input.rows].reverse() })]);
  await publishCloudCatalog(input);
  assert.deepEqual(calls, [{ viewer, payload: expected }]);
  const firstMarker = storage.get(marker);
  assert.match(firstMarker ?? "", /^[a-f0-9]{64}$/u);
  assert.equal(storage.size, 1);

  switchViewer(otherViewer);
  await saveConsent(otherViewer);
  await publishCloudCatalog(input);
  assert.deepEqual(calls.at(-1), { viewer: otherViewer, payload: expected });
  assert.notEqual(storage.get(marker), firstMarker);
  await publishCloudCatalog({ ...input, rows: [{ id: "ACH\"Example", hidden: true }] });
  assert.equal(calls.length, 3);
});

test("catalog skips malformed and oversized sets before transport", async t => {
  const { calls, storage } = initialize(t);
  await saveConsent(viewer);
  for (const input of [
    { ...catalog, provider: "unknown" }, { ...catalog, game: "C:\\games" }, { ...catalog, group: "base\n" },
    { ...catalog, rows: [] }, { ...catalog, rows: [{ id: "original" }, { id: "original" }] },
    { ...catalog, rows: [{ id: "wrong", points: 100_001 }] }, { ...catalog, rows: [{ id: "wrong", points: 1.25 }] },
    { ...catalog, rows: [{ id: "wrong", requirement: 1 }] }, { ...catalog, rows: [{ id: "wrong", requirement: 2_147_483_648 }] },
    { ...catalog, rows: [{ id: "wrong", grade: "rare" }] }, { ...catalog, rows: [{ id: "path/more" }] },
    { ...catalog, rows: [{ id: "a".repeat(161) }] }, { ...catalog, rows: [{ id: "space id" }] },
    { ...catalog, provider: "steam", rows: [{ id: "leading space " }] },
    { ...catalog, provider: "steam", rows: [{ id: ".." }] },
    { ...catalog, rows: Array.from({ length: 8193 }, (_, i) => ({ id: `${i}` })) },
    { ...catalog, rows: Array.from({ length: 8192 }, (_, i) => ({ id: `${i}`.padStart(160, "0") })) },
  ]) await publishCloudCatalog(input);
  assert.deepEqual(calls, []);
  assert.equal(storage.size, 0);
});

test("catalog backs off failure and records successful acknowledgments only", async t => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  let good = false;
  const { calls, storage } = initialize(t, payload => ({
    ok: true, revision, total: good ? payload.rows.length : 0, status: "corroborated",
  }));
  const input = { ...catalog, game: "946" };
  await saveConsent(viewer);
  await publishCloudCatalog(input);
  assert.equal(storage.has(marker), false);
  now += 29_999;
  await publishCloudCatalog(input);
  assert.equal(calls.length, 1);
  now += 1;
  await publishCloudCatalog(input);
  assert.equal(calls.length, 2);
  assert.equal(storage.has(marker), false);
  now += 59_999;
  await publishCloudCatalog(input);
  assert.equal(calls.length, 2);
  now += 1;
  good = true;
  await publishCloudCatalog(input);
  assert.equal(calls.length, 3);
  assert.match(storage.get(marker) ?? "", /^[a-f0-9]{64}$/u);
});
