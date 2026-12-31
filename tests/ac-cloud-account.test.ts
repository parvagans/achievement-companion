import assert from "node:assert/strict";
import test from "node:test";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { openLedger } from "../src/platform/decky/ac-history-db";
import { acCloudConnection, comparisonSyncEnabled, endAcCloudSessions, readAcCloud, setAcCloudEnabled, syncAcCloud }
  from "../src/platform/decky/ac-cloud-sync";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561198000000003";
const other = "76561198000000004";

async function seed(notice = 4) {
  Object.defineProperties(globalThis, {
    indexedDB: { value: new IDBFactory(), configurable: true },
    IDBKeyRange: { value: IDBKeyRange, configurable: true },
  });
  const db = await openLedger();
  try {
    const tx = db.transaction(["ac_history", "ac_cloud_state", "ac_cloud_outbox", "ac_cloud_unlocks"], "readwrite");
    for (const id of [viewer, other]) {
      tx.objectStore("ac_history").put({ viewer: id, kind: "unlocks", key: "original" });
      tx.objectStore("ac_cloud_state").put({ viewer: id, enabled: true, since: 1, cursor: 1,
        notice });
      tx.objectStore("ac_cloud_outbox").put({ viewer: id, key: "queued", earnedAt: 1, identity: ["sample"] });
      tx.objectStore("ac_cloud_unlocks").put({ viewer: id, sequence: 1 });
    }
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

for (const notice of [1, 2, 3]) test("notice " + notice + " cannot publish standings and offline pause retries only the withdrawal", async t => {
  await seed(notice);
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  const actions: string[] = [];
  let offline = false;
  setDeckyBackendCallImplementationForTests(async <T>(_name: string, method: unknown, id: unknown, args: unknown) => {
    assert.equal(id, viewer);
    const {action} = args as {action: string};
    actions.push(String(method) + ":" + action);
    if (offline) throw new Error("offline");
    return { ok: true, version: 4, access: action === "enable" ? "sync" : "off" } as T;
  });
  assert.equal(await comparisonSyncEnabled(viewer), false);
  await syncAcCloud(viewer);
  assert.deepEqual(actions, ["account:pause"]);
  assert.equal((await readAcCloud(viewer)).enabled, false);
  assert.equal((await readAcCloud(viewer)).reviewConsent, true);
  await setAcCloudEnabled(viewer, true);
  assert.equal(await comparisonSyncEnabled(viewer), true);
  offline = true;
  await setAcCloudEnabled(viewer, false);
  assert.equal(await comparisonSyncEnabled(viewer), false);
  assert.equal((await readAcCloud(viewer)).pendingPause, true);
  assert.equal((await readAcCloud(viewer)).enabled, false);
  offline = false;
  await syncAcCloud(viewer);
  await syncAcCloud(viewer);
  assert.equal((await readAcCloud(viewer)).pendingPause, false);
  assert.deepEqual(actions, ["account:pause", "account:enable", "account:pause", "account:pause"]);
});

test("remote sign-out, stop-all and erasure clear only the current cloud mirror and queue", async t => {
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  for (const mode of ["delete", "stopAll", "status", "sync"] as const) {
    await seed();
    let revoked = false;
    setDeckyBackendCallImplementationForTests(async <T>(_name: string, method: unknown, id: unknown, payload: unknown) => {
      assert.equal(id, viewer);
      if (mode === "status" || mode === "sync") {
        assert.equal(method, mode);
        return {ok:false,disconnected:true} as T;
      }
      assert.equal(method, "account");
      assert.deepEqual(payload, {action:mode});
      return {ok:revoked,revoked} as T;
    });
    if (mode === "status") assert.equal(await acCloudConnection(viewer), "disconnected");
    else if (mode === "sync") await syncAcCloud(viewer);
    else {
      await assert.rejects(endAcCloudSessions(viewer, mode, () => {}));
      assert.equal((await readAcCloud(viewer)).enabled, true);
      revoked = true;
      await endAcCloudSessions(viewer, mode, () => {});
    }
    assert.deepEqual(await readAcCloud(viewer), {viewer, enabled:false, since:0, cursor:0, pending:0, synced:0});
    assert.equal((await readAcCloud(other)).synced, 1);
    assert.equal((await readAcCloud(other)).pending, 1);
    const db = await openLedger();
    const count = db.transaction("ac_history").objectStore("ac_history").count();
    await new Promise<void>((resolve, reject) => {
      count.onsuccess = () => { try { assert.equal(count.result, 2); resolve(); } catch (e) { reject(e); } };
    });
    db.close();
  }
});

test("account controls reject stale viewers, foreign sign-in links and invalid session lists", async () => {
  let active = viewer;
  let reply: object = {ok:true, signInUrl:"https://example.test/openid/login"};
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-account.ts", {
    "./decky-steam-shortcut-metadata": {readDeckySteamShortcutViewer: () => active},
    "./decky-backend-bridge": {callDeckyBackendMethod: async () => reply},
    "./ac-cloud-sync": {endAcCloudSessions: () => assert.fail("stale action")},
  });
  await assert.rejects(exports.accountRequest(viewer, {action:"beginDelete"}));
  reply = {ok:true, devices:[], deletion:"none", moreDevices:false};
  await assert.rejects(exports.accountRequest(viewer, {action:"read"}));
  active = other;
  await assert.rejects(exports.accountRequest(viewer, {action:"delete"}));
});
