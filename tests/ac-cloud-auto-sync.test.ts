import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import test, { type TestContext } from "node:test";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { cloudHistoryHash, writeHistory } from "../src/platform/decky/ac-history-db";
import { queueAcCloudUnlock, readAcCloud, setAcCloudEnabled, startAcCloudAutoSync, syncAcCloud } from "../src/platform/decky/ac-cloud-sync";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000060";
const other = "76561198000000061";
type Upload = { cursor: number; unlocks: { identity: string[] }[]; liveSteam?: boolean };
type LiveSteamRequest = { appId: number; key: string; earnedAt: number };

async function setup(t: TestContext, receive: (ids: string[], upload: Upload) => Promise<void> | void,
  live?: (request: LiveSteamRequest) => void) {
  const events = new EventTarget();
  const navigator = { onLine: true };
  const globals = {
    indexedDB: new IDBFactory(), IDBKeyRange, navigator,
    friendStore: { currentUserSteamID: { ConvertTo64BitString: () => viewer } },
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
  };
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  setDeckyBackendCallImplementationForTests(async <T>(_name: string, method: unknown, owner: unknown, args: unknown) => {
    assert.equal(owner, viewer);
    if (method === "account") return { ok: true, access: "sync", version: 4 } as T;
    if (method === "steamUnlock" && live) {
      live(args as LiveSteamRequest);
      return { ok: true, confirmed: true, updated: true, retry: false } as T;
    }
    assert.equal(method, "sync");
    const request = args as Upload;
    const { cursor, unlocks } = request;
    await receive(unlocks.map(row => row.identity[1]!), request);
    return { ok: true, cursor, unlocks: [] } as T;
  });
  t.after(() => setDeckyBackendCallImplementationForTests(undefined));
  await setAcCloudEnabled(viewer, true);
  return { navigator, reconnect: () => events.dispatchEvent(new Event("online")) };
}

test("idle sync backs off without delaying a queued unlock, manual sync, or the next device check", async t => {
  const calls: string[][] = [];
  await setup(t, ids => { calls.push(ids); });
  const tick = () => syncAcCloud(viewer, undefined, true);
  await tick();
  const baseline = calls.length;
  assert.ok(baseline > 0);
  await tick();
  assert.equal(calls.length, baseline);
  await enqueue("offline");
  await tick();
  assert.deepEqual(calls.at(-1), [cloudHistoryHash("offline")]);
  await syncAcCloud(viewer);
  assert.equal(calls.length, baseline + 2);
  const last = (await readAcCloud(viewer)).lastSync!;
  t.mock.method(Date, "now", () => last + 600_000);
  await tick();
  assert.equal(calls.length, baseline + 3);
});

function enqueue(id: string) {
  return writeHistory(viewer, tx => queueAcCloudUnlock(tx, viewer, id, "retroachievements", Date.now()));
}

test("live uploads coalesce committed unlocks and follow up on unlocks saved during the request", { timeout: 5000 }, async t => {
  const first = Promise.withResolvers<string[]>();
  const second = Promise.withResolvers<string[]>();
  const finishFirst = Promise.withResolvers<void>();
  let requests = 0;
  await setup(t, async ids => {
    if (++requests === 1) {
      first.resolve(ids);
      await finishFirst.promise;
    } else second.resolve(ids);
  });
  t.after(startAcCloudAutoSync(() => viewer));
  t.after(() => finishFirst.resolve());

  await Promise.all([enqueue("one"), enqueue("two")]);
  await assert.rejects(writeHistory(viewer, tx => {
    queueAcCloudUnlock(tx, viewer, "aborted", "retroachievements", Date.now());
    tx.objectStore("ac_cloud_state").get(viewer).onsuccess = () => {
      tx.objectStore("ac_cloud_outbox").count().onsuccess = () => tx.abort();
    };
  }));
  assert.deepEqual((await first.promise).sort(), [cloudHistoryHash("one"), cloudHistoryHash("two")].sort());

  await Promise.all([enqueue("three"), enqueue("four")]);
  finishFirst.resolve();
  assert.deepEqual((await second.promise).sort(), [cloudHistoryHash("three"), cloudHistoryHash("four")].sort());
  assert.equal((await readAcCloud(viewer)).importing?.complete, false);
});

test("a live Steam unlock checks its own game as soon as its receipt is synced", { timeout: 5000 }, async t => {
  const hints = Promise.withResolvers<LiveSteamRequest>();
  let uploaded = false;
  await setup(t, (ids, request) => {
    assert.deepEqual(ids, [cloudHistoryHash("cuphead-test")]);
    assert.equal(request.liveSteam, true);
    uploaded = true;
  }, hint => {
    assert.equal(uploaded, true);
    hints.resolve(hint);
  });
  t.after(startAcCloudAutoSync(() => viewer));
  const earnedAt = Date.now();
  await writeHistory(viewer, tx => queueAcCloudUnlock(tx, viewer, "cuphead-test", "steam", earnedAt, 268910));
  assert.deepEqual(await hints.promise, { appId: 268910, key: cloudHistoryHash("cuphead-test"), earnedAt });
});

test("offline, account changes and disposal leave queued unlocks for the active account to retry", { timeout: 5000 }, async t => {
  const uploaded = Promise.withResolvers<string[]>();
  let requests = 0;
  let activeViewer = viewer;
  const { navigator, reconnect } = await setup(t, ids => {
    requests++;
    uploaded.resolve(ids);
  });
  const start = () => startAcCloudAutoSync(() => activeViewer);
  const stop = start();
  t.after(stop);

  await enqueue("waiting");
  navigator.onLine = false;
  await delay(300);
  assert.equal(requests, 0);
  assert.equal((await readAcCloud(viewer)).pending, 1);

  navigator.onLine = true;
  reconnect();
  activeViewer = other;
  await delay(300);
  assert.equal(requests, 0);

  activeViewer = viewer;
  reconnect();
  stop();
  await delay(300);
  assert.equal(requests, 0);
  assert.equal((await readAcCloud(viewer)).pending, 1);

  t.after(start());
  reconnect();
  assert.deepEqual(await uploaded.promise, [cloudHistoryHash("waiting")]);
});
