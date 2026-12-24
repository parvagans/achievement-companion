import test from "node:test";
import assert from "node:assert/strict";
import { compareRows, steamRows, followingPage, loadFollowing, comparisonSets, raRows } from "../src/platform/decky/decky-comparison-model";
import type { NativeRetroAchievementsProjection } from "../src/platform/decky/decky-native-retroachievements-projection";

const row = (strID: string, bAchieved: boolean, points = 10) => ({ strID, strName: strID, strImage: "spoiler", strDescription: "secret",
  bHidden: true, bAchieved, points, rtUnlocked: bAchieved ? 123 : 0 });

test("compare by ID across independently sorted lists and preserve spoiler preferences", () => {
  const mine = [row("1", false), row("2", true, 5), row("3", true), row("4", false)];
  const other = [row("3", true), row("4", false), row("2", false), row("1", true)];
  const match = compareRows(mine, other, false);
  assert.deepEqual(Object.values(match.groups).map(rows => rows.map(item => item.mine.strID)), [["1"], ["2"], ["3"], ["4"]]);
  assert.equal(match.myPoints, 15);
  assert.equal(match.theirPoints, 20);
  assert.equal(match.possible, 35);
  assert.equal(match.groups.theirs[0]?.mine.strName, "");
  assert.notEqual(match.groups.theirs[0]?.mine.strImage, "spoiler");
  assert.equal(match.groups.theirs[0]?.friend.time, 123);
  assert.equal(compareRows(mine, other, true).groups.theirs[0]?.mine.strName, "1");
});

test("incomplete, private and mismatched data cannot be interpreted as locked", () => {
  assert.throws(() => steamRows({ result: 15, data: { rgAchievements: [row("a", false)] } }));
  assert.throws(() => compareRows([row("a", true)], [], false));
  assert.throws(() => compareRows([row("a", true)], [row("b", false)], false));
  assert.throws(() => compareRows([row("a", false),row("b", false)], [row("a", false),row("a", false)], false));
  assert.equal(compareRows([row("a", true)], [row("a", false)], false).theirs, 0);
});

test("RetroAchievements resolves follows, uses the selected game set and matches the viewer's unlock mode", () => {
  assert.deepEqual(followingPage({ Results: [{User:"Alex",ULID:"uid"}], Total: 3 }), {players:[{ id:"uid", name:"Alex" }], count:1, total:3});
  const base = {raGameId:"3", mode:"hardcore"} as NativeRetroAchievementsProjection;
  const own = { ...base, totalPlayers: 100, achievements: [{
    id: "1", title: "Rare", description: "", isUnlocked: true, points: 5,
    metrics: [{ key: "hardcore-unlocked-count", value: 4 }],
  }] } as unknown as NativeRetroAchievementsProjection;
  assert.equal(raRows(own)[0]?.flAchieved, 4);
  const subset = {...base, raGameId:"8"};
  const sets = [{ projection:subset }];
  assert.deepEqual(comparisonSets(base, sets, 0), [base]);
  assert.deepEqual(comparisonSets(base, sets, 8), [subset]);
  assert.deepEqual(comparisonSets(base, sets), [base, subset]);
  assert.deepEqual(comparisonSets(base, sets, 9), []);
  const progress = {ID:3,Title:"Sample",Achievements:{1:{ID:1,Title:"First", Points:5, DateEarned:"2025-01-03 04:00:00"}}};
  assert.equal(raRows(base, progress)[0]?.bAchieved, false);
  assert.equal(raRows({...base,mode:"both"}, progress)[0]?.bAchieved, true);
  assert.throws(() => raRows(subset, progress));
});

test("Steam comparison honors the selected group without changing the All Sets list", () => {
  const data = { result: 1, data: { rgAchievements: [row("dlc", true), row("base", false)] } };
  const schema = {groups: [{id:0, achievements:[{api_name:"base"}]}, {id:2, achievements:[{api_name:"dlc"}]}]};
  assert.equal(steamRows(data, schema).length, 2);
  assert.equal(steamRows(data, schema, 0)[0]?.strID, "base");
  assert.equal(steamRows(data, schema, 2)[0]?.strID, "dlc");
  assert.throws(() => steamRows(data, schema, 4));
});

test("Both keeps independent unlock times on shared dates and different days", () => {
  const projection = {raGameId: "1469", mode: "hardcore"} as NativeRetroAchievementsProjection;
  const game = (first: string, last: string) => raRows(projection, {
    ID: 1469, Title: "Dr. Mario", Achievements: {
      8874: { ID: 8874, Title: "Virus Buster 0", Points: 5, DateEarnedHardcore: first, DateEarned: first },
      8886: { ID: 8886, Title: "Virus Buster 4", Points: 5, DateEarnedHardcore: last, DateEarned: last },
    },
  });
  const mine = game("2026-07-18 17:09:08", "2026-07-18 17:23:28");
  const friend = game("2026-07-18 17:19:57", "2026-12-21 16:48:16").reverse();
  const both = compareRows(mine, friend, false).groups.both;
  const iso = (time: number) => new Date(time * 1000).toISOString();
  assert.deepEqual(both.map(r => [iso(r.mine.rtUnlocked), iso(r.friend.time)]).sort(), [
    ["2026-07-18T17:09:08.000Z", "2026-07-18T17:19:57.000Z"],
    ["2026-07-18T17:23:28.000Z", "2026-12-21T16:48:16.000Z"],
  ]);
});

test("following requests stop on close and repeated pages do not duplicate friends", async () => {
  const page = { Results: [{ User: "Alex", ULID: "a" }, { User: null }], Total: 600 };
  const cancel = new AbortController();
  const offsets: number[] = [];
  await assert.rejects(loadFollowing(async offset => {
    offsets.push(offset);
    cancel.abort();
    return page;
  }, cancel.signal), { name: "AbortError" });
  assert.deepEqual(offsets, [0]);
  const players = await loadFollowing(async offset => {
    offsets.push(offset);
    return page;
  }, new AbortController().signal);
  assert.deepEqual(offsets, [0, 0, 2]);
  assert.deepEqual(players, [{ id: "a", name: "Alex" }]);
});
