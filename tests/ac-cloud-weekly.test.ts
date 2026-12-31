import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561190000000001";
const start = Date.UTC(2026, 11, 21);
const current = { start, goals: [
  { kind: "unlocks", target: 5, progress: 5 },
  { kind: "days", target: 2, progress: 1 },
  { kind: "bestDay", target: 3, progress: 3 },
  { kind: "sprint", target: 2, progress: 1, minutes: 30 },
  { kind: "providers", target: 2, progress: 0 },
] };
const previous = { start: Date.UTC(2026, 11, 14), goals: [
  { kind: "unlocks", target: 7, progress: 5 },
  { kind: "days", target: 2, progress: 2 },
  { kind: "bestDay", target: 4, progress: 3 },
  { kind: "sprint", target: 2, progress: 1, minutes: 45 },
  { kind: "providers", target: 2, progress: 1 },
] };
const board = { now: start, weeks: [current, previous] };

function bridge(reply: () => unknown) {
  const calls: unknown[][] = [];
  let activeViewer = viewer;
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-weekly.ts", {
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => activeViewer },
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (...args: unknown[]) => {
        calls.push(args);
        return reply();
      },
    },
  });
  return { requestWeekly: exports.requestWeekly, calls, switchViewer: () => { activeViewer = "76561190000000002"; } };
}

test("weekly challenge reads use only the authenticated command and request current data each time", async () => {
  let now = start;
  const client = bridge(() => ({ ok: true, ...board, now }));
  assert.deepEqual(await client.requestWeekly(viewer), board);
  now += 1;
  assert.deepEqual(await client.requestWeekly(viewer), { ...board, now });
  assert.deepEqual(client.calls, Array(2).fill(["ac_cloud_request", "weekly", viewer, { action: "read", scoring: "ac" }]));
});

test("weekly challenge reads reject another viewer before sending and after a late response", async () => {
  const client = bridge(() => {
    client.switchViewer();
    return { ok: true, ...board };
  });
  await assert.rejects(client.requestWeekly(""), { message: "AC account changed" });
  await assert.rejects(client.requestWeekly(viewer), { message: "AC account changed" });
  await assert.rejects(client.requestWeekly(viewer), { message: "AC account changed" });
  assert.equal(client.calls.length, 1);
});

test("weekly challenge reads reject disabled access and inconsistent or private board fields", async () => {
  for (const response of [
    { ok: false },
    { ok: true, reason: "disabled" },
    { ok: true, ...board, viewer },
    { ok: true, ...board, now: -1 },
    { ok: true, ...board, now: 8.64e15 + 1 },
    { ok: true, ...board, now: start - 1 },
    { ok: true, ...board, weeks: [previous, current] },
    { ok: true, ...board, weeks: [current, current] },
    { ok: true, ...board, weeks: [current] },
    { ok: true, ...board, weeks: [{ ...current, start: start + 1 }, previous] },
    { ok: true, ...board, weeks: [{ ...current, unlockDates: [start] }, previous] },
  ]) {
    await assert.rejects(bridge(() => response).requestWeekly(viewer), /AC weekly/);
  }
});

test("weekly challenge reads require the exact goals and bounded progress", async () => {
  const [unlocks, days, bestDay, sprint, providers] = current.goals;
  for (const goals of [
    [days, unlocks, bestDay, sprint, providers],
    [unlocks, days, bestDay, sprint],
    [{ ...unlocks, target: 8 }, days, bestDay, sprint, providers],
    [unlocks, { ...days, progress: 2.5 }, bestDay, sprint, providers],
    [unlocks, days, { ...bestDay, progress: -1 }, sprint, providers],
    [unlocks, days, bestDay, { ...sprint, minutes: 35 }, providers],
    [unlocks, days, bestDay, { kind: "sprint", target: 2, progress: 0 }, providers],
    [unlocks, days, bestDay, sprint, { ...providers, target: 3 }],
    [unlocks, days, bestDay, sprint, { ...providers, provider: "RA" }],
  ]) {
    const client = bridge(() => ({ ok: true, ...board, weeks: [{ ...current, goals }, previous] }));
    await assert.rejects(client.requestWeekly(viewer), { message: "Invalid AC weekly response" });
  }
});
