import test from "node:test";
import assert from "node:assert/strict";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { components } from "./helpers/decky-component-declarations";
import * as comparison from "../src/platform/decky/decky-comparison-model";
import type { networkComparison } from "../src/platform/decky/ac-network-comparison";

const peer = { id: "200", name: "Rival" };
const controller = new AbortController();
const valid = () => true;
const earned = { id: "0", earned: true, time: 1735689600 };

function fixture(provider: string, ids: string[], responses: unknown[], legacy = false) {
  const calls: Record<string, unknown>[] = [];
  const titles = ["NPWR00001_00", "NPWR00002_00"].map(npwr => ({ service: "trophy", npwr, account: "100" }));
  const get = loadLocalComponent("src/platform/decky/ac-network-comparison.ts", {
    "./decky-backend-bridge": { callDeckyBackendMethod: async (method: string, fields: Record<string, unknown>) => {
      assert.equal(method, provider === "psn" ? "playstation_network" : "xbox_network");
      calls.push(fields);
      return responses.shift();
    } },
    "./native-localization": { readNativeSteamLocale: () => "en" },
    "./providers/xbox-network/projection": {
      comparisonGamerscore: (row: { strID: string }) => row.strID.endsWith(":0") ? 25 : 5,
      projectXboxNetworkAchievements: (data: { achievements: { id: string; unlocked: boolean }[] }) => ({
        model: { ...snapshot, nTotal: data.achievements.length, vecUnachieved: data.achievements.map(a => ({
          ...snapshot.vecUnachieved[0], strID: "xbox-network:22:" + a.id, bAchieved: a.unlocked,
        })) },
      }),
    },
    "./providers/playstation/library": { readPsnBoundTitles: () => titles },
    "./providers/xbox-network/library": { readXboxNetworkBinding: () => ({ id: "22", account: "100", legacy }) },
    "./decky-comparison-model": comparison,
  }).exports.networkComparison as typeof networkComparison;
  let snapshot = {
    nTotal: ids.length, nAchieved: 0, vecHighlight: [], vecAchievedHidden: [],
    vecUnachieved: ids.map(strID => ({ strID, strName: "secret", strDescription: "secret", strImage: "art",
      bAchieved: false, bHidden: true, rtUnlocked: 0, flCurrentProgress: 0, flMinProgress: 0, flMaxProgress: 1 })),
  };
  const source = get(provider, 42, "viewer", snapshot, () => snapshot);
  return { source, calls, titles, refresh: () => {
    snapshot = { ...snapshot, vecUnachieved: snapshot.vecUnachieved.map(row => ({ ...row, bAchieved: true })) };
  } };
}

const list = { status: "ok", data: { players: [peer] } };
const data = (...progress: unknown[]) => ({ status: "ok", data: { progress } });

test("matched PSN sets keep repeated trophy IDs separate and respect the signed-in user", async () => {
  const { source, calls, titles } = fixture("psn", ["psn:0", "psn:trophy:NPWR00002_00:0"], [
    { status: "ok", data: { players: [{ id: "100", name: "Me" }], next: 1 } }, list,
    data(earned), data({ ...earned, earned: false }),
  ]);
  assert.ok(source);
  const signal = controller.signal;
  await assert.rejects(source.compare(peer, signal, valid));
  assert.deepEqual(await source.friends(signal, valid), [peer]);
  const result = await source.compare(peer, signal, valid);
  assert.deepEqual(calls.map(c => c["offset"] ?? c["npwr"]), [0, 1, "NPWR00001_00", "NPWR00002_00"]);
  assert.equal(result.groups.theirs[0]?.mine.strName, "");
  assert.equal(result.groups.theirs[0]?.friend.time, earned.time);
  assert.equal(result.groups.neither[0]?.mine.strID, "psn:trophy:NPWR00002_00:0");
  assert.ok(source.sameTitle());
  titles.pop();
  assert.ok(!source.sameTitle());
});

test("Xbox comparisons use the same title, support zero IDs and count Gamerscore", async () => {
  const { source, calls } = fixture("xbox-network", ["xbox-network:22:0", "xbox-network:22:1"], [list, data(earned, { ...earned, id: "1", earned: false })]);
  assert.ok(source);
  await source.friends(controller.signal, valid);
  const result = await source.compare(peer, controller.signal, valid);
  assert.equal(calls[1]?.["titleId"], "22");
  assert.equal(result.theirPoints, 25);
  assert.equal(result.possible, 30);
  assert.equal(result.myPoints, 0);
});

test("reject private, incomplete, duplicate, malformed and stale progress", async () => {
  for (const response of [{ status: "private" }, data(), data(earned, earned), data({ id: "0" }), data({ ...earned, id: "1" })]) {
    const { source, calls } = fixture("xbox-network", ["xbox-network:22:0"], [list, response]);
    assert.ok(source);
    await source.friends(controller.signal, valid);
    await assert.rejects(source.compare(peer, controller.signal, valid));
    await assert.rejects(source.compare(peer, controller.signal, () => false));
    assert.equal(calls.length, 2);
  }
  assert.equal(fixture("xenia", ["xbox-network:22:0"], []).source, undefined);
});

test("an open picker compares refreshed progress and keeps the original title binding", async () => {
  const { source, refresh } = fixture("xbox-network", ["xbox-network:22:0"], [list, data(earned)]);
  assert.ok(source);
  await source.friends(controller.signal, valid);
  refresh();
  assert.equal((await source.compare(peer, controller.signal, valid)).groups.both.length, 1);
});

test("Xbox sync rejects stale title rows and mismatched earned totals", async () => {
  const wrong = fixture("xbox-network", ["xbox-network:23:0"], []);
  await assert.rejects(wrong.source!.completeXbox(controller.signal, valid), /Incomplete Xbox/);
  const matching = fixture("xbox-network", ["xbox-network:22:0"], []);
  assert.equal((await matching.source!.completeXbox(controller.signal, valid)).rows.length, 1);
  matching.refresh();
  await assert.rejects(matching.source!.completeXbox(controller.signal, valid), /Incomplete Xbox/);
});

test("360 title gaps require the viewer's own full list and verified progress", async () => {
  const peerList = data(earned, { ...earned, id: "1", earned: false });
  for (const [id, unlocked] of [["1", false], ["2", false], ["1", true]] as const) {
    const { source, calls } = fixture("xbox-network", ["xbox-network:22:0"], [list, peerList, {
      status: "ok", data: { achievements: [{ id: "0", unlocked }, { id, unlocked: false }] },
    }], true);
    assert.ok(source);
    await source.friends(controller.signal, valid);
    const result = source.compare(peer, controller.signal, valid);
    if (id !== "1" || unlocked) await assert.rejects(result);
    else {
      const rows = await result;
      assert.equal(rows.total, 2);
      assert.equal(rows.groups.theirs.length, 1);
      assert.equal(rows.groups.neither.length, 1);
      assert.equal(rows.groups.neither[0]?.mine.strName, "");
    }
    assert.equal(calls[2]?.["action"], "achievements");
    assert.equal(calls[2]?.["titleId"], "22");
    assert.equal(calls[2]?.["legacy"], false);
  }
});

test("an open network picker discards old results on a provider session change and detaches its observers", async () => {
  let validSession = true;
  let expired = false;
  let listener: (() => void) | undefined;
  let tick: (() => void) | undefined;
  let release: (() => void) | undefined;
  const { Compare } = await components("decky-friend-comparison.tsx", ["Compare"], {
    useState: () => [expired, (value: boolean) => { expired = value; }],
    useEffect: (run: () => () => void) => { release = run(); },
    setInterval: (fn: () => void) => { tick = fn; return 42; },
    clearInterval: (id: number) => { assert.equal(id, 42); tick = undefined; },
    window: { addEventListener() {}, removeEventListener() {} },
    createElement: (type: unknown) => type, CompareSession: "dialog", t: (key: string) => key,
  });
  const source = { valid: () => validSession, network: {}, scope: {
    subscribe: (fn: () => void) => { listener = fn; return () => { listener = undefined; }; },
  } };
  assert.equal(Compare({ source }), "dialog");
  listener?.();
  assert.equal(expired, false);
  validSession = false;
  listener?.();
  assert.equal(expired, true);
  release?.();
  assert.equal(listener, undefined);
  assert.equal(tick, undefined);
  validSession = true;
  assert.equal(Compare({ source }), "p");
});

test("relinking while a friend request is in flight discards the old account response", async () => {
  const { source, titles } = fixture("psn", ["psn:0"], [list]);
  assert.ok(source);
  const request = source.friends(controller.signal, valid);
  titles.pop();
  await assert.rejects(request);
});

test("PSN profile fallback waits for Show more and preserves verified friends", async () => {
  const { source, calls } = fixture("psn", ["psn:0"], [
    { status: "ok", data: { players: [peer], received: 7, individual: true, next: 5 } },
    { status: "ok", data: { players: [{ id: "98765", name: "Other" }], received: 2, individual: true } },
  ]);
  assert.ok(source);
  const signal = new AbortController().signal;
  assert.deepEqual(await source.friends(signal, valid), [peer]);
  assert.ok(source.hasMore());
  assert.equal((await source.friends(signal, valid, true)).length, 2);
  assert.deepEqual(calls.map(c => c["offset"]), [0, 5]);
  assert.equal(source.hasMore(), false);
});
