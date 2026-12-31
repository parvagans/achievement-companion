import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561190000000001";
const command = { action: "read", scope: "community", offset: 0 };
const start = Date.UTC(2026, 11, 21);
const first = { id: "AC-00000000000000AB1234", name: "AC-AB1234", weeklyXp: 270, points: 0, rank: 1, level: 2, self: false };
const self = { id: "AC-00000000000000AB1235", name: "d_", weeklyXp: 270, points: 2, rank: 1, level: 3, self: true };
const third = { id: "AC-00000000000000AB1236", name: "OtherPlayer", weeklyXp: 150, points: 2, rank: 3, level: 4, self: false };
const board = { now: start + 1, start, total: 3, rank: 1, position: 2, points: 2, level: 3, xp: 512,
  weeklyXp: 270, unlocks: 12, milestones: 2, providers: 3, entries: [first, self, third] };

function bridge(reply: () => unknown) {
  const calls: unknown[][] = [];
  let activeViewer = viewer;
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-leaderboard.ts", {
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => activeViewer },
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (...args: unknown[]) => {
        calls.push(args);
        return reply();
      },
    },
  });
  return { requestLeaderboard: exports.requestLeaderboard, calls, switchViewer: () => { activeViewer = "76561190000000002"; } };
}

test("leaderboard requests AC scoring and accepts XP ties across different challenge totals", async () => {
  const client = bridge(() => ({ ok: true, ...board }));
  for (const scope of ["community", "following", "friends"]) {
    const request = { ...command, scope };
    assert.deepEqual(await client.requestLeaderboard(viewer, request), board);
    assert.deepEqual(client.calls.at(-1), [
      "ac_cloud_request", "leaderboard", viewer, { ...request, includeIds: true, verified: true, scoring: "ac" },
    ]);
  }
});

test("all-time ranks validate lifetime XP instead of the current-week order", async () => {
  const lifetime = { ...board, rank: 2, position: 2, entries: [
    { ...third, xp: 777, rank: 1 },
    { ...self, xp: 512, rank: 2 },
    { ...first, xp: 411, rank: 3 },
  ] };
  const request = { ...command, period: "lifetime" };
  const client = bridge(() => ({ ok: true, ...lifetime }));
  assert.deepEqual(await client.requestLeaderboard(viewer, request), lifetime);
  assert.deepEqual(client.calls.at(-1), [
    "ac_cloud_request", "leaderboard", viewer, { ...request, includeIds: true, verified: true, scoring: "ac" },
  ]);
  const corrupt = { ...lifetime, entries: [lifetime.entries[0], { ...lifetime.entries[1], xp: 511 }, lifetime.entries[2]] };
  await assert.rejects(bridge(() => ({ ok: true, ...corrupt })).requestLeaderboard(viewer, request),
    { message: "Invalid AC leaderboard response" });
});

test("leaderboard accepts a partial page starting within a tie and an offset beyond the current population", async () => {
  const later = { ...board, total: 11, rank: 3, position: 11, entries: [{ ...self, rank: 3 }] };
  const client = bridge(() => ({ ok: true, ...later }));
  assert.deepEqual(await client.requestLeaderboard(viewer, { ...command, offset: 10 }), later);

  const pastEnd = { ...later, entries: [] };
  const pastEndClient = bridge(() => ({ ok: true, ...pastEnd }));
  assert.deepEqual(await pastEndClient.requestLeaderboard(viewer, { ...command, offset: 1_000_000 }), pastEnd);
});

test("leaderboard accepts an unranked player and an empty leaderboard", async () => {
  const unranked = { ...board, total: 2, rank: 0, position: 0, entries: [first, { ...third, rank: 2 }] };
  const empty = { ...unranked, total: 0, level: 1, xp: 0, points: 0, weeklyXp: 0, unlocks: 0, milestones: 0, providers: 0, entries: [] };
  for (const result of [unranked, empty]) {
    assert.deepEqual(await bridge(() => ({ ok: true, ...result })).requestLeaderboard(viewer, command), result);
  }
});

test("leaderboard accepts all milestone bonuses and eight active providers at the correct lifetime level", async () => {
  const result = { ...board, total: 1, position: 1, points: 3, unlocks: 100, milestones: 5, providers: 8,
    weeklyXp: 1325, xp: 1500, level: 7, entries: [{ ...self, points: 3, weeklyXp: 1325, level: 7 }] };
  assert.deepEqual(await bridge(() => ({ ok: true, ...result })).requestLeaderboard(viewer, command), result);
});

test("leaderboard rejects invalid requests locally", async () => {
  const client = bridge(() => ({ ok: true, ...board }));
  for (const request of [
    null,
    { ...command, action: "join" },
    { ...command, action: "leave" },
    { ...command, scope: "all" },
    { ...command, offset: -10 },
    { ...command, offset: 1_000_010 },
    { ...command, offset: 11 },
    { ...command, offset: "10" },
    { ...command, steamId: viewer },
    { ...command, includeIds: true },
    { ...command, verified: true },
    { ...command, scoring: "ac" },
  ]) {
    await assert.rejects(client.requestLeaderboard(viewer, request), { message: "Invalid AC leaderboard request" });
  }
  assert.deepEqual(client.calls, []);
});

test("leaderboard rejects malformed or legacy replies and preserves the unavailable error", async () => {
  await assert.rejects(bridge(() => ({ ok: false })).requestLeaderboard(viewer, command), { message: "AC leaderboard unavailable" });
  for (const response of [
    { ok: true, reason: "disabled" },
    { ok: true, now: board.now, start, total: 3, rank: 1, position: 2, points: 3,
      entries: board.entries.map(({ id, name, points, rank, self }) => ({ id, name, points, rank, self })) },
    { ok: true, ...board, joined: true },
    { ok: true, ...board, now: start - 1 },
    { ok: true, ...board, now: 8.64e15 + 1 },
    { ok: true, ...board, start: start + 1 },
    { ok: true, ...board, total: Number.MAX_SAFE_INTEGER + 1 },
    { ok: true, ...board, rank: null },
    { ok: true, ...board, rank: 3 },
    { ok: true, ...board, rank: 0 },
    { ok: true, ...board, rank: 0, position: 0 },
    { ok: true, ...board, rank: 0, position: 0 },
    { ok: true, ...board, position: 4 },
    { ok: true, ...board, points: 4 },
    { ok: true, ...board, verification: "verified" },
    { ok: true, ...board, level: 2 },
    { ok: true, ...board, xp: -1 },
    { ok: true, ...board, xp: 10.1 },
    { ok: true, ...board, xp: Number.MAX_SAFE_INTEGER + 1 },
    { ok: true, ...board, xp: 250, level: 2 },
    { ok: true, ...board, weeklyXp: 269 },
    { ok: true, ...board, weeklyXp: 269.5 },
    { ok: true, ...board, unlocks: -1 },
    { ok: true, ...board, unlocks: 13 },
    { ok: true, ...board, milestones: 1, weeklyXp: 220 },
    { ok: true, ...board, providers: 9 },
    { ok: true, ...board, providers: 1.5 },
    { ok: true, ...board, entries: [first, self] },
    { ok: true, ...board, entries: [{ ...first, name: "AC-ab1234" }, self, third] },
    { ok: true, ...board, entries: [{ ...first, name: "AC-0123456789ABCDEF1234" }, self, third] },
    { ok: true, ...board, entries: [{ ...first, name: "AC-AB1234\n" }, self, third] },
    { ok: true, ...board, entries: [{ ...first, steamId: viewer }, self, third] },
    { ok: true, ...board, entries: [{ ...first, id: viewer }, self, third] },
    { ok: true, ...board, entries: [{ ...first, id: undefined }, self, third] },
    { ok: true, ...board, entries: [{ ...first, weeklyXp: undefined }, self, third] },
    { ok: true, ...board, entries: [{ ...first, weeklyXp: 269 }, self, third] },
    { ok: true, ...board, entries: [{ ...first, weeklyXp: 150, points: 1 }, self, third] },
    { ok: true, ...board, entries: [{ ...first, level: 1 }, self, third] },
    { ok: true, ...board, entries: [{ ...first, level: 0 }, self, third] },
    { ok: true, ...board, entries: [{ ...first, level: undefined }, self, third] },
    { ok: true, ...board, entries: [first, { ...self, level: 4 }, third] },
    { ok: true, ...board, entries: [first, { ...self, id: first.id }, third] },
    { ok: true, ...board, entries: [first, { ...self, self: false }, third] },
    { ok: true, ...board, entries: [self, first, third] },
    { ok: true, ...board, entries: [first, { ...self, points: 1 }, third] },
    { ok: true, ...board, entries: [{ ...first, weeklyXp: 275 }, { ...self, weeklyXp: 275, rank: 1 }, third] },
    { ok: true, ...board, entries: [first, self, { ...third, rank: 2 }] },
  ]) {
    await assert.rejects(bridge(() => response).requestLeaderboard(viewer, command), { message: "Invalid AC leaderboard response" });
  }
});

test("leaderboard drops an in-flight reply after the Steam account changes", async () => {
  const client = bridge(() => {
    client.switchViewer();
    return { ok: true, ...board };
  });
  await assert.rejects(client.requestLeaderboard(viewer, command), { message: "AC account changed" });
  await assert.rejects(client.requestLeaderboard(viewer, command), { message: "AC account changed" });
  assert.equal(client.calls.length, 1);
});
