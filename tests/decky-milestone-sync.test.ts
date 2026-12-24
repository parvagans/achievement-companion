import test from "node:test";
import assert from "node:assert/strict";
import { applyMilestone, emptyMilestones, readMilestones, recordMilestone, setMilestoneEnabled } from "../src/platform/decky/decky-milestones";
import { mergeMilestones } from "../src/platform/decky/decky-milestone-merge";
import { configureSync, transferMilestones, transferStatus, startMilestoneSync } from "../src/platform/decky/decky-milestone-sync";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";

const event = { at: +new Date(2026, 11, 28, 12), provider: "steam", appId: 620, game: "Portal 2", title: "Test", id: "1" };
function played(...ids: string[]) {
  const state = emptyMilestones();
  for (const id of ids) applyMilestone(state, { ...event, id, first: id === "1" });
  return state;
}
test("two devices share one weekly goal, including offline unlocks and repeat imports", () => {
  const a = played("1","2","3"), b = played("1","4","5");
  const merged = mergeMilestones([a,b]);
  assert.equal(merged.tracked, 5);
  assert.equal(merged.weekly?.unlocks, 5);
  assert.equal(merged.run, 1);
  assert.equal(merged.recent.length, 1);
  assert.deepEqual(mergeMilestones([b,a,merged]), merged);
  applyMilestone(b, { ...event, id: "next", at: event.at + 604800000, rate: 1 });
  const next = mergeMilestones([a,b]);
  assert.equal(next.run, 2);
  assert.equal(next.record, 2);
  assert.equal(next.weekly?.unlocks, 1);
  assert.deepEqual(mergeMilestones([next,b,a]), next);
  assert.throws(() => mergeMilestones([a, { ...b, run: -1 }]));
  assert.throws(() => mergeMilestones([a, { ...b, recent: [{} as never] }]));
});
test("manual restore merges while automatic sync is off, failures preserve local history, and disabled sync performs no calls", async () => {
  const viewer = "76561198000000000";
  const values = new Map<string,string>();
  const original = ["localStorage","friendStore"].map(k => Object.getOwnPropertyDescriptor(globalThis,k));
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key:string) => values.get(key) ?? null, setItem: (key:string,value:string) => values.set(key,value),
  } });
  Object.defineProperty(globalThis, "friendStore", { configurable: true, value: {
    currentUserSteamID: { ConvertTo64BitString: () => viewer },
  } });
  const calls: unknown[] = [];
  setDeckyBackendCallImplementationForTests(async <T>(_:string, op:unknown, account:unknown, path:unknown) => {
    calls.push(op);
    assert.equal(account,viewer);
    return { ok: true, states: [path === "/invalid" ? {} : played("1","2")], published: false } as T;
  });
  const stop = startMilestoneSync();
  try {
    const old = "achievement-companion:milestones:v1:" + viewer;
    values.set(old, JSON.stringify({ ...played("legacy"), buckets: {} }));
    const damaged = new Map(values);
    assert.equal(recordMilestone(viewer, event), undefined);
    await transferMilestones(viewer, "backup", "/home");
    assert.equal(transferStatus(viewer)?.message, "mileFailed");
    assert.deepEqual(values, damaged);
    assert.deepEqual(calls, []);
    values.set(old, JSON.stringify(played("3")));
    assert.equal(readMilestones(viewer).tracked, 1);
    recordMilestone(viewer,{ ...event, id: "3" });
    await transferMilestones(viewer, "sync", "/home");
    assert.deepEqual(calls, []);
    await transferMilestones(viewer, "restore", "/backup");
    assert.equal(readMilestones(viewer).tracked,3);
    assert.ok(values.has("ac-milestones:v1:" + viewer));
    await transferMilestones(viewer, "restore", "/invalid");
    assert.equal(transferStatus(viewer)?.message, "mileFailed");
    assert.equal(readMilestones(viewer).tracked,3);
    configureSync(viewer, "/home", true);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, ["restore","restore","sync","publish"]);
    assert.equal(readMilestones(viewer).tracked,3);
    setMilestoneEnabled("all", false);
    await transferMilestones(viewer,"sync","/home");
    assert.equal(calls.length,4);
  } finally {
    stop();
    setDeckyBackendCallImplementationForTests(undefined);
    ["localStorage","friendStore"].forEach((key,i) => {
      if (original[i]) Object.defineProperty(globalThis,key,original[i]!);
      else Reflect.deleteProperty(globalThis,key);
    });
  }
});
