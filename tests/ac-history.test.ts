import { readAcCloud, setAcCloudEnabled, startAcCloudImport, syncAcCloud } from "../src/platform/decky/ac-cloud-sync";
import { reviewHistory } from "../src/platform/decky/ac-history-review";
import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { historyIdentity, rarityTier } from "../src/core/ac-history-model";
import { openLedger, viewerRange } from "../src/platform/decky/ac-history-db";
import { historySettings, storeHistorySettings } from "../src/platform/decky/ac-history-settings";
import { saveTrackedUnlock, startHistory, sessionChange, tickSessions, flushHistory } from "../src/platform/decky/ac-history";
import { readPersonalProgress } from "../src/platform/decky/ac-unlock-ledger";
import { transferHistory } from "../src/platform/decky/ac-history-transfer";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const viewer = "76561198000000000";
const storage = new Map<string,string>();
Object.defineProperties(globalThis, {
  indexedDB: { value: new IDBFactory(), configurable: true },
  IDBKeyRange: { value: IDBKeyRange, configurable: true },
  localStorage: { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } },
});
const event = { provider: "retroachievements", id: "1", appId: 123, at: Date.now(), title: "Test", game: "Game",
  history: { release: "12", mode: "hardcore", account: "player", total: 55, earned: 55 } };
async function records(owner = viewer) {
  const db = await openLedger();
  try {
    const query = db.transaction("ac_history").objectStore("ac_history").getAll(viewerRange(owner));
    return await new Promise<any[]>((resolve, reject) => {
      query.onsuccess = () => resolve(query.result);
      query.onerror = () => reject(query.error);
    });
  } finally { db.close(); }
}

test("rarity boundaries and permanent provider identities", () => {
  assert.deepEqual([0, NaN, 0.01, .1, 1, 5, 10, 25, 50, 100, 101].map(rarityTier),
    ["unknown", "unknown", "legendary", "ultra", "veryRare", "rare", "scarce", "uncommon", "common", "common", "unknown"]);
  const key = historyIdentity(event).key;
  assert.equal(historyIdentity({ ...event, appId: 222, title: "Localized" }).key, key);
  for (const change of [{ mode: "softcore" }, { account: "another" }, { release: "14" }, { set: "dlc" }])
    assert.notEqual(historyIdentity({ ...event, history: { ...event.history, ...change } }).key, key);
});

test("v1 rows survive upgrade, repeated observations enrich rarity, reset and DLC preserve old completion", async () => {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open("ac-unlock-ledger", 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore("unlocks", {keyPath: ["viewer","provider","appId","id"]});
      store.createIndex("sessionDate", ["viewer","at"]);
      store.add({ viewer, appId: 55, id: "legacy", at: 1, provider: "steam" });
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  storeHistorySettings(viewer, { ...historySettings(viewer), since: event.at - 1 });
  await startHistory(viewer);
  await Promise.all([saveTrackedUnlock(viewer, { ...event, completed: true }, [{ kind: "streak", count: 1 }]),
    saveTrackedUnlock(viewer, { ...event, appId: 222, rate: 3 }), saveTrackedUnlock(viewer, { ...event, rate: 12 })]);
  const rows: any[] = [];
  await readPersonalProgress(viewer, row => rows.push(row), () => true);
  assert.equal(rows.length, 2);
  assert.equal(rows.find(r => r.appId === 123).rate, 3);
  assert.equal(rows.find(r => r.appId === 55).id, "legacy");
  await saveTrackedUnlock(viewer, { ...event, at: event.at + 1 }, [], "reset");
  await saveTrackedUnlock(viewer, event);
  await saveTrackedUnlock(viewer, { ...event, at: event.at + 2, history: { ...event.history, total: 65 } });
  const all = await records();
  assert.equal(all.filter(r => r.kind === "rarity_history").length, 2);
  assert.equal(all.filter(r => r.kind === "unlock_events").length, 3);
  assert.equal(all.find(r => r.kind === "completions").data.total, 55);
  assert.equal(all.filter(r => r.kind === "achievement_sets").length, 2);
  assert.equal(all.find(r => r.kind === "game_progress").data.total, 65);
  assert.equal(all.find(r => r.kind === "player_challenges").data.streak, 1);
});

test("opt out is preserved and session tracking is independent and bounded", async () => {
  const owner = "76561198000000001";
  storage.set("ac-milestones:v1:all", "off");
  assert.equal(historySettings(owner).enabled, false);
  await saveTrackedUnlock(owner, event);
  assert.equal((await records(owner)).length, 0);
  storage.delete("ac-milestones:v1:all");
  assert.equal(historySettings(owner).enabled, false);
  storeHistorySettings(owner, { ...historySettings(owner), since: Date.now() + 2000, enabled: true, sessions: true });
  await saveTrackedUnlock(owner, event);
  sessionChange(owner, 5, true);
  tickSessions("pause");
  tickSessions("resume");
  sessionChange(owner, 5, false);
  await flushHistory(owner);
  const rows = await records(owner);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].data.endReason, "exit");
});

test("backup restores both stores atomically, rejects truncated data and isolates viewers", async () => {
  const lines: string[] = [];
  setDeckyBackendCallImplementationForTests(async <T>(_route: string, action: unknown, _viewer: unknown, offset: unknown, payload: unknown) => {
    if (action === "append") lines.push(String(payload));
    const i = Number(offset);
    return { ok: true, offset: i + (action === "append" || action === "read" ? 1 : 0), payload: lines[i] } as T;
  });
  const original = await records();
  await transferHistory(viewer, "export");
  const footer = lines.pop()!;
  await assert.rejects(transferHistory(viewer, "restore"));
  assert.deepEqual(JSON.parse(JSON.stringify(await records())), JSON.parse(JSON.stringify(original)));
  lines.push(footer);
  await transferHistory(viewer, "delete");
  assert.equal((await records()).length, 0);
  assert.equal((await records("76561198000000001")).length, 1);
  await transferHistory(viewer, "restore");
  const restored = await records();
  assert.deepEqual(restored.map(r => [r.kind, r.key]), original.map(r => [r.kind, r.key]));
  for (const { data } of restored.filter(r => r.kind === "unlock_events")) {
    assert.equal(data.origin, "imported");
    assert.equal(data.verification, "local");
    assert.equal(data.verifiedBy, undefined);
  }
  const review = await reviewHistory(viewer);
  assert.equal(review.flagged, 0);
  assert.equal(review.counts.imported, 2);
  assert.equal((await transferHistory(viewer, "size")).count, 3);
});

test("live evidence, later corroboration and conflicts preserve one immutable award", async () => {
  const owner = "76561198000000003";
  storeHistorySettings(owner, { ...historySettings(owner), since: 1, enabled: true });
  const live = { ...event, history: { ...event.history, origin: "live" as const, verifiedBy: "steam" } };
  await saveTrackedUnlock(owner, live);
  assert.equal((await reviewHistory(owner)).counts.observed, 1);
  const remote = { ...live, appId: 321, history: { ...live.history, verifiedBy: event.provider } };
  await Promise.all([saveTrackedUnlock(owner, remote), saveTrackedUnlock(owner, remote)]);
  assert.equal((await reviewHistory(owner)).counts.provider_verified, 1);
  await saveTrackedUnlock(owner, { ...remote, at: remote.at - 5000 });
  const rows = await records(owner);
  assert.deepEqual(rows.filter(r => r.kind === "unlock_events").map(r => r.data.verification), ["observed"]);
  assert.equal(rows.filter(r => r.kind === "verification").length, 2);
  assert.equal((await reviewHistory(owner)).counts.flagged, 1);
  await saveTrackedUnlock(owner, { ...remote, at: remote.at - 5000 }, [], "corrected");
  assert.equal((await reviewHistory(owner)).flagged, 0);
  assert.equal((await records(owner)).filter(r => r.kind === "unlock_events").length, 2);
});

test("impossible events are isolated and a position regression cannot earn a provider label", async () => {
  const owner = "76561198000000004";
  storeHistorySettings(owner, { ...historySettings(owner), since: 1, enabled: true });
  await saveTrackedUnlock(owner, { ...event, at: Date.now() + 60000 });
  await saveTrackedUnlock(owner, { ...event, history: { ...event.history, earned: 56 } });
  assert.equal((await records(owner)).filter(r => r.kind === "unlocks").length, 0);
  await saveTrackedUnlock(owner, { ...event, at: event.at - 1000 });
  await saveTrackedUnlock(owner, { ...event, id: "2", history: { ...event.history, earned: 3, verifiedBy: event.provider } });
  const result = await reviewHistory(owner);
  assert.equal(result.flagged, 0);
  assert.equal(result.counts.flagged, 3);
  assert.equal(result.counts.local, 1);
  assert.equal(result.counts.provider_verified, 0);
});

test("pilot sync requires consent, retries queued unlocks and keeps cloud data out of the local milestone ledger", async () => {
  const owner = "76561198000000006";
  storeHistorySettings(owner, { ...historySettings(owner), since: 1, enabled: true });
  const original = Date.now() - 86_400_000;
  await saveTrackedUnlock(owner, { ...event, id: "before-consent", at: original });
  await syncAcCloud(owner);
  assert.equal((await readAcCloud(owner)).pending, 0);
  assert.equal((await readAcCloud(owner)).importing, undefined);
  setDeckyBackendCallImplementationForTests(async <T>(_route: string, ...args: unknown[]) => {
    assert.deepEqual(args, ["account", owner, { action: "enable", version: 4 }]);
    return { ok: true, version: 4, access: "sync" } as T;
  });
  await setAcCloudEnabled(owner, true);
  const consent = await readAcCloud(owner);
  assert.equal(consent.importing?.startedAt, consent.since);
  assert.equal(consent.importing?.complete, false);
  const next = consent.since + 1;
  await saveTrackedUnlock(owner, { ...event, id: "after-consent", at: next });
  assert.equal((await readAcCloud(owner)).pending, 1);
  let attempts = 0;
  setDeckyBackendCallImplementationForTests(async <T>(route: string, ...args: unknown[]) => {
    assert.equal(route, "ac_cloud_request");
    if (args[0] === "account") {
      assert.deepEqual(args[2], { action: "pause" });
      return { ok: true, access: "off" } as T;
    }
    assert.equal(args[0], "sync");
    assert.equal(args[1], owner);
    const payload = args[2] as { cursor: number; unlocks: { identity: string[]; earnedAt: number }[] };
    assert.equal(payload.cursor, attempts < 2 ? 0 : 91);
    assert.equal(payload.unlocks.length, 1);
    const row = payload.unlocks[0]!;
    assert.match(row.identity[1]!, /^[a-f0-9]{64}$/);
    assert.deepEqual(Object.keys(row).sort(), ["earnedAt", "identity"]);
    assert.equal(row.earnedAt, attempts < 2 ? original : next);
    if (++attempts === 1) return { ok: false } as T;
    const sequence = attempts === 2 ? 91 : 92;
    return { ok: true, unlocks: [{ ...row, sequence }], cursor: sequence, hasMore: false } as T;
  });
  try {
    await assert.rejects(syncAcCloud(owner));
    assert.equal((await readAcCloud(owner)).pending, 1);
    await syncAcCloud(owner);
    const state = await readAcCloud(owner);
    assert.equal(state.pending, 0);
    assert.equal(state.synced, 2);
    assert.equal(state.importing?.complete, true);
    assert.equal(state.importing?.eligible, 1);
    assert.equal(state.cursor, 92);
    assert.equal((await records(owner)).filter(row => row.kind === "unlock_events").length, 2);
    await saveTrackedUnlock(owner, { ...event, id: "discard-when-pausing", at: Date.now() });
    assert.equal((await readAcCloud(owner)).pending, 1);
    await setAcCloudEnabled(owner, false);
    await syncAcCloud(owner);
    assert.equal((await readAcCloud(owner)).pending, 0);
    assert.equal(attempts, 3);
  } finally { setDeckyBackendCallImplementationForTests(undefined); }
});

test("history import requires sync, keeps recorded dates, skips revoked or estimated data and resumes", async () => {
  const owner = "76561198000000007";
  storeHistorySettings(owner, { ...historySettings(owner), since: 1, enabled: true });
  const old = Date.now() - 3 * 86400_000;
  // Include more than one upload page and a row from another Steam account.
  for (let index = 0; index < 34; index++) {
    await saveTrackedUnlock(owner, { ...event, id: "archive-" + index, at: old + index });
  }
  await saveTrackedUnlock(owner, { ...event, id: "revoked", at: old + 50 });
  await saveTrackedUnlock(owner, { ...event, id: "revoked", at: old + 60 }, [], "revoked");
  await saveTrackedUnlock(owner, { ...event, id: "estimated", at: old + 90,
    history: { ...event.history, estimated: true } });
  await saveTrackedUnlock("76561198000000008", { ...event, id: "different-viewer", at: old + 100 });

  type CloudRow = { identity: string[]; earnedAt: number; sequence: number };
  const server = new Map<string, CloudRow>();
  let failure = true;
  setDeckyBackendCallImplementationForTests(async <T>(route: string, ...args: unknown[]) => {
    assert.equal(route, "ac_cloud_request");
    assert.equal(args[1], owner);
    if (args[0] === "status") return { ok: true, connected: true } as T;
    if (args[0] === "account") return { ok: true, version: 4,
      access: (args[2] as { action: string }).action === "enable" ? "sync" : "off" } as T;
    assert.equal(args[0], "sync");
    const payload = args[2] as { cursor: number; unlocks: Omit<CloudRow, "sequence">[] };
    assert.ok(payload.unlocks.length <= 32);
    for (const row of payload.unlocks) {
      const key = JSON.stringify(row.identity);
      if (!server.has(key)) server.set(key, { ...row, sequence: server.size + 1 });
    }
    // Simulate the server saving the page just before the connection drops.
    if (failure) { failure = false; return { ok: false } as T; }
    const unlocks = [...server.values()].filter(row => row.sequence > payload.cursor).slice(0, 50);
    return { ok: true, unlocks, cursor: unlocks.at(-1)?.sequence ?? payload.cursor, hasMore: false } as T;
  });
  try {
    await syncAcCloud(owner);
    assert.equal(server.size, 0);
    await startAcCloudImport(owner);
    await syncAcCloud(owner);
    assert.equal((await readAcCloud(owner)).importing, undefined);
    assert.equal(server.size, 0);
    await setAcCloudEnabled(owner, true);
    await assert.rejects(syncAcCloud(owner));
    assert.equal((await readAcCloud(owner)).importing?.eligible, 0);
    await syncAcCloud(owner);
    let status = await readAcCloud(owner);
    assert.equal(status.enabled, true);
    assert.equal(status.importing?.complete, true);
    assert.equal(status.importing?.eligible, 34);
    assert.equal(status.synced, 34);
    assert.deepEqual([...server.values()].map(row => row.earnedAt).sort((a,b) => a-b),
      Array.from({ length: 34 }, (_, index) => old + index));

    await startAcCloudImport(owner);
    await syncAcCloud(owner);
    status = await readAcCloud(owner);
    assert.equal(status.importing?.eligible, 34);
    assert.equal(server.size, 34);
    assert.equal(status.synced, 34);
    await setAcCloudEnabled(owner, false);
    await saveTrackedUnlock(owner, { ...event, id: "after-import", at: Date.now() });
    assert.equal((await readAcCloud(owner)).pending, 0);
  } finally { setDeckyBackendCallImplementationForTests(undefined); }
});
