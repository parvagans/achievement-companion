import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { historyDigest, historyId } from "../src/platform/decky/ac-history-db";
import { acCloudConnection, beginAcCloudLogin, readAcCloud, setAcCloudEnabled, syncAcCloud } from "../src/platform/decky/ac-cloud-sync";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000009";
const earned = 1700000000123;
type CloudRow = { identity: string[]; earnedAt: number; sequence: number };

async function seed054() {
  const factory = new IDBFactory();
  Object.defineProperties(globalThis, {
    indexedDB: { value: factory, configurable: true },
    IDBKeyRange: { value: IDBKeyRange, configurable: true },
  });
  await new Promise<void>((resolve, reject) => {
    const req = factory.open("ac-unlock-ledger", 4);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onupgradeneeded = () => {
      const db = req.result;
      const ledger = db.createObjectStore("unlocks", {keyPath: ["viewer", "provider", "appId", "id"]});
      ledger.createIndex("sessionDate", ["viewer", "at"]);
      db.createObjectStore("ac_restore", { keyPath: ["viewer", "page"] });
      const history = db.createObjectStore("ac_history", { keyPath: ["viewer", "kind", "key"] });
      history.createIndex("observed", ["viewer", "kind", "observed"]);
      const checks = db.createObjectStore("ac_integrity", { keyPath: ["viewer", "id"] });
      function insert(kind: string, key: string, data: object, altered = false) {
        const row = { viewer, kind, key, observed: earned + 5000, schema: 1, data };
        checks.add({ viewer, id: historyId("ac_history", row), legacy: false, digest: historyDigest("ac_history", row, false) });
        history.add(altered ? { ...row, data: { ...data, modified: true } } : row);
      }
      for (let i = 0; i < 131; i++) {
        const identity = JSON.stringify(["steam", viewer, "default", "example", "base", String(i)]);
        const eventId = "event-" + i;
        const at = earned + i;
        insert("unlocks", identity, { eventId, earned: true, at });
        insert("unlock_events", eventId, { identity, eventId, at, provider: "steam", type: "earned",
          accuracy: "provider", verification: "observed", version: "0.54.0" }, i === 130);
      }
    };
  });
}

test("Sign in and sync waits for Steam, then imports 0.54 history once with its original dates", async t => {
  await seed054();
  const server = new Map<string, CloudRow>();
  let attempts = 0;
  let offline = true;
  let connected = true;
  let grants = 0;
  const previous = Object.getOwnPropertyDescriptor(globalThis, "friendStore");
  Object.defineProperty(globalThis, "friendStore", {
    configurable: true, value: { currentUserSteamID: { ConvertTo64BitString: () => viewer } },
  });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "friendStore", previous);
    else Reflect.deleteProperty(globalThis, "friendStore");
  });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  setDeckyBackendCallImplementationForTests(async <T>(_name: string, action: unknown, account: unknown, request: unknown) => {
    assert.equal(account, viewer);
    if (action === "start") {
      connected = false;
      return { ok: true, signInUrl: "https://steamcommunity.com/openid/login" } as T;
    }
    if (action === "status") return { ok: true, connected, access: grants ? "sync" : "off" } as T;
    if (action === "account") {
      if ((request as { action: string }).action === "enable") grants++;
      return { ok: true, version: 4,
        access: (request as { action: string }).action === "enable" ? "sync" : "off" } as T;
    }
    assert.equal(action, "sync");
    attempts++;
    const {cursor, unlocks} = request as {cursor: number; unlocks: CloudRow[]};
    for (const row of unlocks) {
      assert.deepEqual(Object.keys(row).sort(), ["earnedAt", "identity"]);
      const key = JSON.stringify(row.identity);
      if (!server.has(key)) server.set(key, { ...row, sequence: server.size + 1 });
    }
    if (offline) return { ok: false } as T;
    const pending = [...server.values()].filter(r => r.sequence > cursor);
    const page = pending.slice(0, 50);
    return { ok: true, unlocks: page, cursor: page.at(-1)?.sequence ?? cursor, hasMore: page.length < pending.length } as T;
  });
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  assert.equal((await readAcCloud(viewer)).enabled, false);
  assert.equal(await acCloudConnection(viewer), "connected");
  await syncAcCloud(viewer);
  assert.equal(attempts, 0);
  assert.equal(grants, 0);
  assert.equal(await beginAcCloudLogin(viewer), "https://steamcommunity.com/openid/login");
  assert.equal(await acCloudConnection(viewer), "pending");
  assert.equal(grants, 0);
  await syncAcCloud(viewer);
  assert.equal(attempts, 0);
  connected = true;
  assert.equal(await acCloudConnection(viewer), "connected");
  assert.equal(grants, 1);
  assert.equal((await readAcCloud(viewer)).enabled, true);
  assert.equal(await acCloudConnection(viewer), "connected");
  assert.equal(grants, 1);
  await assert.rejects(syncAcCloud(viewer));
  assert.equal(server.size, 32);
  assert.equal((await readAcCloud(viewer)).importing?.eligible, 0);
  offline = false;
  await syncAcCloud(viewer);
  assert.equal((await readAcCloud(viewer)).importing?.complete, false);
  await setAcCloudEnabled(viewer, false);
  const pausedAt = attempts;
  await syncAcCloud(viewer);
  assert.equal(attempts, pausedAt);
  assert.equal((await readAcCloud(viewer)).importing, undefined);
  await setAcCloudEnabled(viewer, true);
  await syncAcCloud(viewer);
  await syncAcCloud(viewer);
  const result = await readAcCloud(viewer);
  assert.equal(result.importing?.complete, true);
  assert.equal(result.importing?.eligible, 130);
  assert.equal(result.synced, 130);
  assert.equal(result.pending, 0);
  assert.equal(server.size, 130);
  assert.deepEqual([...server.values()].map(row => row.earnedAt).sort((a,b) => a-b),
    Array.from({ length: 130 }, (_, i) => earned + i));
});
