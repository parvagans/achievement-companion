import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { historyIdentity } from "../src/core/ac-history-model";
import type { MilestoneUnlock } from "../src/core/ac-milestone-model";
import type { CloudEvidence } from "../src/platform/decky/ac-cloud-evidence";
import { cloudHistoryHash, historyDigest, historyId, openLedger } from "../src/platform/decky/ac-history-db";
import { readAcCloud, setAcCloudEnabled, syncAcCloud } from "../src/platform/decky/ac-cloud-sync";
import { historySettings, storeHistorySettings } from "../src/platform/decky/ac-history-settings";
import { saveTrackedUnlock } from "../src/platform/decky/ac-history";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000060";
const appId = 0x8123_abcd;
const profile = "a".repeat(64);
const earlier = Date.now() - 86_400_000;
type Upload = { identity: string[]; earnedAt: number; evidence?: CloudEvidence };

function initialize() {
  const storage = new Map<string, string>();
  const factory = new IDBFactory();
  Object.defineProperties(globalThis, {
    indexedDB: { value: factory, configurable: true },
    IDBKeyRange: { value: IDBKeyRange, configurable: true },
    localStorage: { configurable: true, value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    } },
  });
  storeHistorySettings(viewer, { ...historySettings(viewer), since: 1, enabled: true });
  return factory;
}

function event(provider: string, id: string, history: MilestoneUnlock["history"], at = earlier): MilestoneUnlock {
  return { provider, id, appId, at, game: "Game", title: "Award", history };
}

function privateKey(award: MilestoneUnlock) {
  return cloudHistoryHash(historyIdentity(award).key);
}

test("import and the live queue attach provider evidence while preserving private row hashes", async t => {
  initialize();
  const ra = { release: "432", account: "player", mode: "hardcore", total: 15, earned: 7 };
  const fixtures = [
    [event("retroachievements", "101", { ...ra, origin: "live", verifiedBy: "retroachievements" }), "account"],
    [event("retroachievements", "101", { ...ra, origin: "live", mode: "softcore", account: "another" }), "observed"],
    [event("retroachievements", "102", { ...ra, origin: "live", source: "pcsx2" }), "local"],
    [event("psn", "psn:2", { release: "NPWR00872_00", account: "123456", verifiedBy: "psn" }), "account"],
    [event("xbox-network", "xbox-network:1024:8", { release: "1024", account: "34762", verifiedBy: "xbox-network" }), "account"],
    [event("gog", "gog:46503:3", { release: "46503", account: "354787" }), "local"],
    [event("xenia", "26", { release: "1AB123DF", source: "xenia" }), "local"],
    [event("rpcs3", "NPWR00005_00:4", { release: "NPWR00005_00", account: profile }), "local"],
    [event("shadps4", "NPWR00077_00:13", { release: "CUSA00037", account: profile }), "local"],
    [event("gog", "gog:46503:3", { release: "9999", account: "354787" }), undefined],
    [event("psn", "psn:2", { release: "NPWR00872_00", account: "local" }), undefined],
    [event("steam", "ACH_1", { release: String(appId), verifiedBy: "steam" }), undefined],
    [event("future-provider", "1", { release: "1", account: "1", origin: "live" }), undefined],
  ] as const;
  for (const [award] of fixtures) await saveTrackedUnlock(viewer, award);

  const submitted: Upload[] = [];
  setDeckyBackendCallImplementationForTests(async <T>(_name: string, action: unknown, owner: unknown, data: unknown) => {
    assert.equal(owner, viewer);
    if (action === "account") return { ok: true, access: "sync", version: 4 } as T;
    const request = data as { cursor: number; unlocks: Upload[] };
    submitted.push(...request.unlocks);
    return { ok: true, cursor: request.cursor, unlocks: [] } as T;
  });
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  await setAcCloudEnabled(viewer, true);
  const live = event("retroachievements", "103", { ...ra, origin: "live", earned: 8 }, Date.now());
  const conflict = event("retroachievements", "104", { ...ra, origin: "live", earned: 9 }, Date.now());
  await saveTrackedUnlock(viewer, live);
  await saveTrackedUnlock(viewer, { ...live, history: { ...live.history, verifiedBy: "retroachievements" } });
  await saveTrackedUnlock(viewer, conflict);
  await saveTrackedUnlock(viewer, { ...conflict, at: conflict.at - 5000,
    history: { ...conflict.history, verifiedBy: "retroachievements" } });
  await syncAcCloud(viewer);

  const byKey = new Map(submitted.map(row => [row.identity[1], row]));
  for (const [award, source] of [...fixtures, [live, "account"], [conflict, undefined]] as const) {
    const row = byKey.get(privateKey(award));
    assert.deepEqual(row?.identity, [award.provider, privateKey(award), "base", "default", "unlock"]);
    assert.equal(row?.earnedAt, award.at);
    assert.equal(row?.evidence?.source, source, `${award.provider} ${award.id}`);
    assert.deepEqual(Object.keys(row!).sort(), source ? ["earnedAt", "evidence", "identity"] : ["earnedAt", "identity"]);
    if (source) {
      const { reference, objective, game } = row!.evidence!;
      assert.deepEqual(reference, { game: award.history!.release, group: "base", id: award.id });
      assert.equal(game, cloudHistoryHash(JSON.stringify([viewer, award.provider, reference!.game, reference!.group])));
      assert.equal(objective, cloudHistoryHash(JSON.stringify([viewer, award.provider, reference!.game, reference!.group, reference!.id])));
    }
  }
  const strong = byKey.get(privateKey(fixtures[0][0]))!.evidence!;
  const soft = byKey.get(privateKey(fixtures[1][0]))!.evidence!;
  assert.equal(soft.objective, strong.objective);
  assert.equal(soft.game, strong.game);
  assert.equal(strong.total, 15);
  assert.equal(strong.position, 7);
  assert.equal(byKey.get(privateKey(fixtures[2][0]))!.evidence!.game, strong.game);
  assert.notEqual(byKey.get(privateKey(fixtures[2][0]))!.evidence!.objective, strong.objective);
  assert.equal(byKey.get(privateKey(fixtures[3][0]))!.evidence!.total, 0);
  assert.equal((await readAcCloud(viewer)).pending, 0);
});

test("v5 upgrade rechecks already-synced historical rows, preserves the cursor and resumes without replacing integrity digests", async t => {
  const factory = initialize();
  const rowCount = 36;
  const legacyAwards = [
    event("psn", "psn:2", { release: "NPWR00872_00", account: "123456" }),
    event("xbox-network", "xbox-network:1024:8", { release: "1024", account: "34762" }),
    event("gog", "gog:46503:3", { release: "46503", account: "354787" }),
    event("xenia", "26", { release: "1AB123DF" }),
    event("rpcs3", "NPWR00005_00:4", { release: "NPWR00005_00", account: profile }),
    event("shadps4", "NPWR00077_00:13", { release: "CUSA00037", account: profile }),
  ];
  const originals = new Map<string, string>();
  await new Promise<void>((resolve, reject) => {
    const request = factory.open("ac-unlock-ledger", 5);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("unlocks", { keyPath: ["viewer", "provider", "appId", "id"] }).createIndex("sessionDate", ["viewer", "at"]);
      db.createObjectStore("ac_restore", { keyPath: ["viewer", "page"] });
      const history = db.createObjectStore("ac_history", { keyPath: ["viewer", "kind", "key"] });
      history.createIndex("observed", ["viewer", "kind", "observed"]);
      const integrity = db.createObjectStore("ac_integrity", { keyPath: ["viewer", "id"] });
      const cloudState = db.createObjectStore("ac_cloud_state", { keyPath: "viewer" });
      db.createObjectStore("ac_cloud_outbox", { keyPath: ["viewer", "key"] });
      const mirrored = db.createObjectStore("ac_cloud_unlocks", { keyPath: ["viewer", "sequence"] });
      cloudState.add({ viewer, enabled: true, notice: 4, since: earlier + 100, cursor: rowCount,
        importing: { startedAt: earlier + 100, after: "existing", eligible: rowCount, complete: true } });
      const store = (kind: string, key: string, data: object, legacy = false, corrupt = false) => {
        const row = { viewer, kind, key, observed: earlier + 40, schema: 1, data };
        const id = historyId("ac_history", row);
        const digest = historyDigest("ac_history", row, legacy);
        originals.set(id, digest);
        integrity.add({ viewer, id, digest, legacy });
        history.add(corrupt ? { ...row, data: { ...data, position: 99 } } : row);
      };
      for (let sequence = 1; sequence <= rowCount; sequence++) {
        const history = { release: "55", account: "player", mode: "hardcore" };
        const fixture = legacyAwards[sequence - (rowCount - legacyAwards.length + 1)];
        const award = fixture ? { ...fixture, at: earlier + sequence } : event("retroachievements", String(sequence), history, earlier + sequence);
        const identity = historyIdentity(award);
        const eventId = "event-" + sequence;
        const origin = sequence === 1 ? "imported" : undefined;
        store("unlocks", identity.key, { eventId, appId, origin, earned: true, at: award.at }, sequence !== 2);
        store("unlock_events", eventId, { eventId, appId, origin, type: "earned", source: award.provider, accuracy: "provider",
          provider: award.provider, account: identity.account, release: identity.release, set: identity.set,
          revision: JSON.stringify([identity.set, rowCount, null]), achievement: identity.achievement, mode: identity.mode,
          at: award.at, total: rowCount, position: sequence, version: "0.54.0" }, true, sequence === 3);
        mirrored.add({ viewer, identity: [award.provider, privateKey(award), "base", "default", "unlock"], earnedAt: award.at, sequence });
      }
    };
  });

  const pages: Upload[][] = [];
  let failing = true;
  setDeckyBackendCallImplementationForTests(async <T>(_route: string, action: unknown, owner: unknown, data: unknown) => {
    assert.equal(action, "sync");
    assert.equal(owner, viewer);
    const request = data as { cursor: number; unlocks: Upload[] };
    assert.equal(request.cursor, rowCount);
    if (request.unlocks.length) pages.push(request.unlocks);
    if (failing) return { ok: false } as T;
    return { ok: true, cursor: request.cursor, unlocks: [] } as T;
  });
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  await assert.rejects(syncAcCloud(viewer));
  assert.equal((await readAcCloud(viewer)).evidenceReview, undefined);
  failing = false;
  await syncAcCloud(viewer);
  assert.deepEqual(pages.map(page => page.length), [29, 29, 4]);
  assert.deepEqual(pages[0], pages[1]);
  assert.ok(pages.flat().every(row => row.earnedAt >= earlier + 4 && row.evidence?.source === "local"));
  for (const award of legacyAwards) assert.ok(pages.flat().some(row => row.identity[1] === privateKey(award)));
  const state = await readAcCloud(viewer);
  assert.equal(state.cursor, rowCount);
  assert.equal(state.importing?.eligible, rowCount);
  assert.equal(state.synced, rowCount);
  assert.equal(state.evidenceReview?.complete, true);
  assert.equal(state.evidenceReview?.catalog, 2);
  await syncAcCloud(viewer);
  assert.equal(pages.length, 3);
  const db = await openLedger();
  try {
    // An earlier pilot discarded game references outside the scoring window.
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("ac_cloud_state", "readwrite");
      const records = tx.objectStore("ac_cloud_state");
      const old = records.get(viewer);
      old.onsuccess = () => records.put({ ...old.result, evidenceReview: { after: rowCount, through: rowCount, complete: true, catalog: 1 } });
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
    await syncAcCloud(viewer);
    await syncAcCloud(viewer);
    assert.deepEqual(pages.slice(3), pages.slice(1, 3));
    assert.equal((await readAcCloud(viewer)).cursor, rowCount);
    const records = await new Promise<{ id: string; digest: string }[]>((resolve, reject) => {
      const request = db.transaction("ac_integrity").objectStore("ac_integrity").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    assert.equal(records.length, originals.size);
    for (const row of records) assert.equal(row.digest, originals.get(row.id));
  } finally { db.close(); }
});
