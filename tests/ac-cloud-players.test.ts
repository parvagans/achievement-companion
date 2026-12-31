import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561190000000001";
const player = { id: "AC-0123456789ABCDEF1234", name: "PlayerOne", relation: "favorite", muted: false };

function bridge(reply: (...args: unknown[]) => unknown) {
  let accessChanged: (viewer: string) => void = () => {};
  let activeViewer = viewer;
  const calls: unknown[][] = [];
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-players.ts", {
    "./ac-cloud-sync": { subscribeCloudAccess: (notify: typeof accessChanged) => { accessChanged = notify; } },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => activeViewer },
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (...args: unknown[]) => {
        calls.push(args);
        return reply(...args);
      },
    },
  });
  return {
    ...exports, calls, accessChanged,
    switchViewer: () => { activeViewer = "76561190000000002"; return activeViewer; },
  };
}

test("Players coalesces repeated list reads and invalidates on relation, access and account changes", async () => {
  const client = bridge((...args) => {
    const { action } = args[3] as { action: string };
    if (action === "block") return { ok: true, updated: true };
    return { ok: true, players: [player], nextCursor: null };
  });
  const dir = (owner = viewer) => client.requestCommunityPlayers(owner, { action: "directory", cursor: null });
  const saved = () => client.requestCommunityPlayers(viewer, { action: "read" });

  await Promise.all([dir(), dir(), saved(), saved()]);
  assert.equal(client.calls.length, 2);
  assert.deepEqual(await dir(), { players: [player], nextCursor: null });
  assert.equal(client.calls.length, 2);

  const changed: string[] = [];
  client.subscribeAcPlayerRelations((owner: string) => changed.push(owner));
  assert.deepEqual(await client.requestPlayers(viewer, { action: "block", id: player.id }), { updated: true });
  assert.deepEqual(changed, [viewer]);
  await dir();
  await saved();
  assert.equal(client.calls.length, 5);

  client.accessChanged(viewer);
  await dir();
  assert.equal(client.calls.length, 6);
  const next = client.switchViewer();
  await assert.rejects(dir(), { message: "AC account changed" });
  await dir(next);
  assert.equal(client.calls.length, 7);
  assert.equal(client.calls.at(-1)?.[2], next);
});

test("player lookup sends only the trimmed exact query and exposes only public player fields", async () => {
  const client = bridge(() => ({ ok: true, player: { ...player, steamId: viewer }, token: "private-token" }));
  for (const query of ["  PlayerOne ", ` ${player.id.toLowerCase()} `]) {
    assert.deepEqual(await client.requestPlayers(viewer, { action: "find", query }), { player });
    assert.deepEqual(client.calls.at(-1), ["ac_cloud_request", "players", viewer, { action: "find", query: query.trim() }]);
  }
});

test("players can look up a two-character username or an AC ID with no username", async () => {
  for (const [name, query] of [["d_", " d_ "], [null, player.id.toLowerCase()]] as const) {
    const found = { ...player, name };
    const client = bridge(() => ({ ok: true, player: found }));
    assert.deepEqual(await client.requestPlayers(viewer, { action: "find", query }), { player: found });
    assert.deepEqual(client.calls, [["ac_cloud_request", "players", viewer, { action: "find", query: query.trim() }]]);
  }
});

test("directory pages carry the last public ID as a cursor without exposing extra fields", async () => {
  const players = Array.from({ length: 20 }, (_, index) => ({
    ...player, id: `AC-${index.toString(16).toUpperCase().padStart(20, "0")}`,
  }));
  const nextCursor = players[19].id;
  const client = bridge(() => ({
    ok: true,
    players: players.map(entry => ({ ...entry, steamId: viewer, lastSeen: 100 })),
    nextCursor,
  }));
  assert.deepEqual(await client.requestPlayers(viewer, { action: "directory", cursor: null, query: "  Play " }),
    { players, nextCursor });
  assert.deepEqual(client.calls, [["ac_cloud_request", "players", viewer, { action: "directory", cursor: null, query: "Play" }]]);
  const empty = bridge(() => ({ ok: true, players: [], nextCursor: null }));
  assert.deepEqual(await empty.requestPlayers(viewer, { action: "directory", cursor: nextCursor }),
    { players: [], nextCursor: null });
});

test("directory replies reject unordered, hidden, and malformed players or a cursor beyond the page", async () => {
  const other = { ...player, id: "AC-0123456789ABCDEF1235" };
  for (const response of [
    { players: [other, player], nextCursor: null },
    { players: [player] },
    { players: [player], nextCursor: other.id },
    { players: [], nextCursor: player.id },
    { players: [{ ...other, muted: true }], nextCursor: null },
    { players: [{ ...other, relation: "blocked" }], nextCursor: null },
  ]) {
    const client = bridge(() => ({ ok: true, ...response }));
    await assert.rejects(client.requestPlayers(viewer, { action: "directory", cursor: player.id }),
      { message: "Invalid AC player response" });
  }
});

test("adding or removing a favorite uses only an AC ID", async () => {
  const client = bridge(() => ({ ok: true, updated: true }));
  const commands = [
    { action: "favorite", id: player.id },
    { action: "remove", id: player.id },
  ];
  for (const command of commands) {
    assert.deepEqual(await client.requestPlayers(viewer, command), { updated: true });
  }
  assert.deepEqual(client.calls, commands.map(command => ["ac_cloud_request", "players", viewer, command]));
});

test("invalid player requests stay local", async () => {
  const client = bridge(() => ({ ok: true, updated: true }));
  for (const command of [
    { action: "read", steamId: viewer },
    { action: "directory" },
    { action: "directory", cursor: viewer },
    { action: "directory", cursor: null, query: viewer },
    { action: "directory", cursor: null, query: "%" },
    { action: "directory", cursor: null, query: 123 },
    { action: "directory", cursor: null, steamId: viewer },
    { action: "discover", enabled: true, version: 1 },
    ...["request", "accept", "decline", "cancel"].map(action => ({ action, id: player.id })),
    { action: "find", query: "Player*" },
    { action: "find", query: "d" },
    { action: "find", query: "__" },
    { action: "find", query: viewer },
    { action: "find", query: 123 },
    { action: "block", id: player.id.toLowerCase() },
    { action: "favorite", id: `${player.id}\n` },
    { action: "favorite", id: player.id, name: player.name },
    { action: "mute", id: player.id, owner: viewer },
    { action: "report", id: player.id, name: "Invalid Name", reason: "abuse" },
    { action: "report", id: player.id, name: player.name, reason: "free text" },
    { action: "report", id: player.id, name: player.name, reason: "abuse", note: "free text" },
    { action: "delete", id: player.id },
  ]) {
    await assert.rejects(client.requestPlayers(viewer, command), { message: "Invalid AC player request" });
  }
  assert.deepEqual(client.calls, []);
});

test("player bridge rejects requests and late responses after the Steam viewer changes", async () => {
  const client = bridge(() => {
    client.switchViewer();
    return { ok: true, players: [] };
  });
  await assert.rejects(client.requestPlayers(viewer, { action: "read" }), { message: "AC account changed" });
  await assert.rejects(client.requestPlayers(viewer, { action: "read" }), { message: "AC account changed" });
  assert.equal(client.calls.length, 1);
});

test("player read and mutation responses only expose the relevant result", async () => {
  const friend = { id: "AC-0123456789ABCDEF5678", name: null, relation: "friend", muted: true };
  const read = bridge(() => ({ ok: true, players: [{ ...player, steamId: viewer }, friend], privateData: true }));
  const updated = bridge(() => ({ ok: true, updated: true, player, steamId: viewer }));
  const limited = bridge(() => ({ ok: true, reason: "limited", updated: true, player }));
  assert.deepEqual(await read.requestPlayers(viewer, { action: "read" }), { players: [player, friend] });
  assert.deepEqual(await updated.requestPlayers(viewer, { action: "block", id: player.id }), { updated: true });
  assert.deepEqual(await limited.requestPlayers(viewer, { action: "report", id: player.id, name: player.name, reason: "abuse" }),
    { reason: "limited" });
});

test("player bridge rejects malformed or oversized responses", async () => {
  for (const value of [
    { ok: "true", players: [] },
    { ok: true, players: null },
    { ok: true, players: [player, player] },
    { ok: true, players: Array(129).fill(player) },
    { ok: true, players: [{ ...player, relation: "connected" }] },
    { ok: true, players: [{ ...player, name: "123" }] },
    { ok: true, players: [{ ...player, id: viewer }] },
    { ok: true, players: [{ ...player, muted: 0 }] },
    { ok: true, reason: "Unknown response containing private data" },
  ]) {
    const client = bridge(() => value);
    await assert.rejects(client.requestPlayers(viewer, { action: "read" }), /^Error: (Invalid AC player response|AC players unavailable)$/);
  }
  const client = bridge(() => ({ ok: true, updated: 1 }));
  await assert.rejects(client.requestPlayers(viewer, { action: "block", id: player.id }), { message: "Invalid AC player response" });
});
