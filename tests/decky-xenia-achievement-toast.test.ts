import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { trackXeniaUnlocks } from "../src/platform/decky/providers/xenia/achievement-toast";

const start = 1_780_000_000_000;
const source = "a".repeat(64);
const locked = { id: 1, title: "Complete Act 1", gamerscore: 10, unlocked: false };
const earned = { ...locked, unlocked: true, unlockedAt: start / 1000 + 1 };

test("Xenia notices a fresh locked-to-unlocked transition once per running session", () => {
  const tracker = trackXeniaUnlocks(start, true);
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start), []);
  tracker.unchanged(start + 1_000);
  assert.deepEqual(tracker.observe({ source, achievements: [earned] }, start + 1_200), [earned]);
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start + 2_500), []);
  assert.deepEqual(tracker.observe({ source, achievements: [earned] }, start + 3_500), []);
});

test("Xenia never replays launch history, reload history, or another profile's unlocks", () => {
  const historical = { ...earned, unlockedAt: start / 1000 - 20 };
  const first = trackXeniaUnlocks(start, true);
  assert.deepEqual(first.observe({ source, achievements: [historical] }, start + 1_000), []);
  const reloaded = trackXeniaUnlocks(start, false);
  assert.deepEqual(reloaded.observe({ source, achievements: [earned] }, start + 2_000), []);
  assert.deepEqual(reloaded.observe({ source: "b".repeat(64), achievements: [{ ...earned, id: 3 }] }, start + 2_500), []);
});

test("Xenia reports an early unlock on a real launch and orders simultaneous notifications", () => {
  const tracker = trackXeniaUnlocks(start, true);
  const later = { ...earned, id: 2, gamerscore: 25, unlockedAt: start / 1000 + 2 };
  assert.deepEqual(tracker.observe({ source, achievements: [later, earned] }, start + 2_800), [earned, later]);
});

test("An undated unlock needs a recent locked baseline and stale unlocks are ignored after sleep", () => {
  const tracker = trackXeniaUnlocks(start, true);
  const undated = { ...locked, unlocked: true };
  const unseen = { ...undated, id: 3 };
  assert.deepEqual(tracker.observe({ source, achievements: [locked] }, start + 1_000), []);
  assert.deepEqual(tracker.observe({ source, achievements: [undated, unseen] }, start + 2_000), [undated]);
  assert.deepEqual(tracker.observe({ source, achievements: [{ ...earned, id: 4 }] }, start + 120_000), []);
});

test("the Decky notifier queues fresh unlocks and dismisses its active toast on exit", () => {
  const script = `
    import assert from "node:assert/strict";
    import { mock } from "node:test";
    import { renderToStaticMarkup } from "react-dom/server";
    import { setDeckyBackendCallImplementationForTests } from "./src/platform/decky/decky-backend-bridge.ts";

    const calls = [];
    let dismissed = 0;
    mock.module("@decky/api", { exports: { toaster: { toast(data) {
      calls.push(data);
      return { data, dismiss() { dismissed++; } };
    } } } });
    const { startXeniaAchievementToasts } = await import("./src/platform/decky/providers/xenia/achievement-toast.tsx");
    const now = 1780000000000;
    mock.timers.enable({ apis: ["setTimeout", "Date"], now });
    const one = { id: 1, title: "Complete Act 1", gamerscore: 10, unlocked: false };
    const two = { id: 2, title: "Second achievement", gamerscore: 25, unlocked: false };
    let rows = [one, two];
    setDeckyBackendCallImplementationForTests(async route => route === "get_xenia_achievement_toast_progress"
      ? { status: "ready", source: "a".repeat(64), achievements: rows } : true);
    const nextTask = () => new Promise(resolve => setImmediate(resolve));
    const stop = startXeniaAchievementToasts(2580000000, () => "76561198000000000", true);
    try {
      await nextTask();
      assert.equal(calls.length, 0);
      rows = rows.map(row => ({ ...row, unlocked: true, unlockedAt: now / 1000 + 1 }));
      mock.timers.tick(1250);
      await nextTask();
      await nextTask();
      assert.equal(calls.length, 1);
      const markup = renderToStaticMarkup(calls[0].title);
      assert.match(markup, /Achievement unlocked/);
      assert.match(markup, /@keyframes ac-xenia-unlock-capsule/);
      assert.match(markup, /@keyframes ac-xenia-unlock-orb/);
      assert.match(markup, /prefers-reduced-motion: reduce/);
      assert.match(renderToStaticMarkup(calls[0].body), /10 G.*Complete Act 1/);
      assert.equal(calls[0].onClick, undefined);
      assert.equal(calls[0].className, "ac-xenia-unlock-toast");
      mock.timers.tick(4400);
      await nextTask();
      assert.equal(calls.length, 2);
      assert.match(renderToStaticMarkup(calls[1].body), /25 G.*Second achievement/);
      stop();
      assert.equal(dismissed, 1);
      mock.timers.tick(20000);
      await nextTask();
      assert.equal(calls.length, 2);
    } finally { stop(); mock.timers.reset(); }
  `;
  const result = spawnSync(process.execPath, ["--experimental-test-module-mocks", "--import", "tsx", "--input-type=module"], {
    cwd: process.cwd(), input: script, encoding: "utf8", timeout: 15_000,
  });
  assert.equal(result.status, 0, [result.stdout, result.stderr].filter(Boolean).join("\n"));
});
