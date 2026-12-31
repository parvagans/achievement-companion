import assert from "node:assert/strict";
import test from "node:test";
import { boardFixture, panel } from "./helpers/ac-cloud-qam";
import { cloudScoreChanged } from "../src/platform/decky/ac-cloud-score-refresh";
import type { Leaderboard } from "../src/platform/decky/ac-cloud-leaderboard";

const settle = () => new Promise(resolve => setImmediate(resolve));
async function open(p: ReturnType<typeof panel>, action: string) {
  if (action === "weekly" || action === "leaderboard") p.openSection(action);
  else if (action === "left" || action === "right") p.scopeTrigger(action);
  else p.button(action === "weekly-period" ? "weekly" : action).onActivate();
  p.render();
  await settle();
  return p.render();
}

test("Community and Friends use the single sync grant and never request an extra opt-in", async t => {
  const p = panel("connected");
  p.render();
  assert.deepEqual(p.calls, []);
  const community = await open(p, "leaderboard");
  t.after(() => p.back());
  assert.ok(p.button("lifetime").preferredFocus);
  assert.match(community, /Rankings/);
  assert.equal(p.button("lifetime")["aria-selected"], true);
  assert.equal(p.button("weekly")["aria-selected"], false);
  assert.match(community, /#3 of 24/);
  assert.match(community, /512 lifetime XP/);
  assert.match(community, /Level 3.*Next level · 12\/250 XP/);
  assert.match(community, /role="progressbar" aria-valuenow="12" aria-valuemax="250"/);
  assert.match(community, /Runner1.*Level 3.*705 XP/);
  assert.match(community, /How XP works.*Weekly Challenges/);
  assert.match(community, /Global.*Following.*Friends/);
  assert.doesNotMatch(community, /per eligible unlock|Active providers this week/);
  assert.equal(p.button("scoring")["aria-expanded"], false);
  const scoring = await open(p, "scoring");
  assert.equal(p.button("scoring")["aria-expanded"], true);
  assert.match(scoring, /Unlocks \(5 × 10\) \+ challenges \(2 × 25\) \+ milestones \(1 × 50\) = 150 XP/);
  assert.match(scoring, /Active providers this week · 1/);
  assert.match(scoring, /10 XP per eligible unlock, 25 XP for each of the first 3 challenges and 50 XP at 5, 10, 25, 50 and 100 weekly unlocks/);
  assert.match(scoring, /Outside Steam, unlocks count once they sync and match the game’s achievement list/);
  assert.doesNotMatch(await open(p, "scoring"), /per eligible unlock/);
  assert.equal(community.match(/data-rank="1"/g)?.length, 2);
  assert.doesNotMatch(community, /role="switch"|Join leaderboard|Leave leaderboard/);
  assert.equal(p.button("place-1").role, "button");
  p.button("place-1").onActivate();
  assert.match(p.calls.pop()!, /^profile-AC-[0-9A-F]{20}$/);
  const friends = await open(p, "left");
  assert.match(friends, /Friends follow each other in AC Players/);
  assert.match(friends, /#1 of 1/);
  assert.doesNotMatch(friends, /Runner1/);
  assert.match(friends, /aria-pressed="true"[^>]*>Friends/);
  assert.deepEqual(p.calls, ["read-community-0", "read-friends-0"]);
  p.back();
  p.render();
  assert.equal(p.calls.at(-1), "back");
});

test("unranked players keep their lifetime level even after scores reset", async t => {
  for (const empty of [true, false]) {
    await t.test(empty ? "empty field" : "other ranked players", async t => {
      const p = panel("connected", { leaderboard: async command => {
        const board = boardFixture(command);
        return { ...board, rank: 0, position: 0, points: 0, weeklyXp: 0, unlocks: 0, milestones: 0, providers: 0,
          total: empty ? 0 : board.total, entries: empty ? [] : board.entries };
      } });
      p.render();
      t.after(() => p.back());
      await open(p, "leaderboard");
      const html = await open(p, "weekly-period");
      assert.match(html, /Unranked/);
      assert.match(html, /0 XP this week/);
      assert.match(html, /Level 3.*Next level · 12\/250 XP/);
      assert.doesNotMatch(html, /#0 of|data-self="true"|Steam verification/);
      assert.equal(p.button("near"), undefined);
      if (empty) {
        assert.match(html, /No scores yet this week/);
        assert.equal(p.button("place-1"), undefined);
      } else {
        assert.match(html, /Runner1/);
        assert.doesNotMatch(html, /No scores yet this week/);
      }
    });
  }
});

test("visible rankings and challenges coalesce score changes for their own viewer", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const action of ["leaderboard", "weekly"]) {
    const p = panel("connected");
    p.render();
    await open(p, action);
    cloudScoreChanged("other");
    t.mock.timers.tick(500);
    await settle();
    assert.equal(p.calls.length, 1);
    cloudScoreChanged("viewer");
    cloudScoreChanged("viewer");
    t.mock.timers.tick(250);
    await settle();
    assert.equal(p.calls.length, 2);
    p.back();
    p.render();
    cloudScoreChanged("viewer");
    t.mock.timers.tick(60_000);
    await settle();
    assert.deepEqual(p.calls.slice(2), ["back"]);
  }
});

test("weekly rankings refresh after a minute or immediately after the weekly reset", async t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let nearReset = false;
  const p = panel("connected", { leaderboard: async command => {
    const board = boardFixture(command);
    return nearReset ? { ...board, now: board.start + 7 * 86400000 - 2_000 } : board;
  } });
  p.render();
  t.after(() => p.back());
  await open(p, "leaderboard");
  assert.equal(p.calls.length, 1);
  t.mock.timers.tick(59_999);
  await settle();
  assert.equal(p.calls.length, 1);
  nearReset = true;
  t.mock.timers.tick(1);
  await settle();
  assert.equal(p.calls.length, 2);
  const html = await open(p, "weekly-period");
  assert.equal(p.button("weekly")["aria-selected"], true);
  assert.equal(p.button("lifetime")["aria-selected"], false);
  assert.match(html, /150 XP this week/);
  assert.match(html, /Unlocks 5 · Challenges 2\/3/);
  assert.match(html, /Runner1.*Level 2.*205 XP/);
  assert.equal(p.calls.length, 3);
  t.mock.timers.tick(2_250);
  await settle();
  assert.equal(p.calls.length, 4);
});

test("My place uses exact position in a tie and top, next and previous pages stay bounded", async t => {
  const p = panel("connected");
  p.render();
  await open(p, "leaderboard");
  t.after(() => p.back());
  const own = await open(p, "near");
  assert.match(own, /data-self="true"/);
  assert.ok(p.button("place-21"));
  assert.equal(p.button("more"), undefined);
  assert.equal(p.button("near"), undefined);
  await open(p, "previous");
  assert.ok(p.button("place-11"));
  await open(p, "more");
  await open(p, "top");
  assert.ok(p.button("place-1"));
  assert.equal(p.button("previous"), undefined);
  assert.deepEqual(p.calls, [0,20,10].map(offset => "read-community-" + offset));
});

test("a late response does not cross scopes or survive a hidden panel", async t => {
  let resolve!: (board: Leaderboard) => void;
  const p = panel("connected", { leaderboard: async command => {
    if (command.scope === "community") return new Promise(r => { resolve = r; });
    return boardFixture(command);
  } });
  p.render();
  await open(p, "leaderboard");
  t.after(() => p.back());
  const friends = await open(p, "left");
  resolve(boardFixture({ action: "read", scope: "community", offset: 0 }));
  await settle();
  assert.equal(p.render(), friends);
  p.setVisible(false);
  assert.doesNotMatch(p.render(), /data-self="true"/);
  p.setVisible(true);
  p.render();
  await settle();
  assert.equal(p.render(), friends);
  assert.deepEqual(p.calls, ["read-community-0", "read-friends-0"]);
});

test("period and scope switches display cached pages and a relationship change invalidates them", async t => {
  const p = panel("connected");
  p.render();
  await open(p, "leaderboard");
  t.after(() => p.back());
  await open(p, "weekly-period");
  await open(p, "left");

  p.scopeTrigger("right");
  assert.match(p.render(), /150 XP this week/);
  assert.equal(p.calls.length, 3);

  p.button("lifetime").onActivate();
  assert.match(p.render(), /512 lifetime XP/);
  assert.equal(p.calls.length, 3);

  p.changeRelations();
  assert.doesNotMatch(p.render(), /512 lifetime XP/);
  await settle();
  assert.match(p.render(), /512 lifetime XP/);
  assert.equal(p.calls.length, 4);
});

test("reopening rankings reuses the pending page request", async t => {
  let finish!: (board: Leaderboard) => void;
  const p = panel("connected", { leaderboard: () => new Promise(resolve => { finish = resolve; }) });
  await open(p, "leaderboard");
  t.after(() => p.back());

  p.back();
  await open(p, "leaderboard");
  assert.deepEqual(p.calls, ["read-community-0", "back"]);

  finish(boardFixture({ action: "read", scope: "community", offset: 0, period: "lifetime" }));
  await settle();
  assert.match(p.render(), /512 lifetime XP/);
  assert.deepEqual(p.calls, ["read-community-0", "back"]);
});

test("leaderboard retries in place and resets a vanished page without showing stale entries", async t => {
  let reads = 0;
  const p = panel("connected", { leaderboard: async command => {
    if (++reads === 1) throw new Error("offline");
    const board = boardFixture(command);
    if (command.offset) return { ...board, total: 1, position: 1, rank: 1, entries: [] };
    return board;
  } });
  p.render();
  assert.match(await open(p, "leaderboard"), /load the rankings/);
  t.after(() => p.back());
  assert.match(await open(p, "retry"), /Runner1/);
  p.button("more").onActivate();
  assert.doesNotMatch(p.render(), /Runner1/);
  await settle();
  assert.match(p.render(), /Runner1/);
  assert.deepEqual(p.calls, [0,0,10].map(offset => "read-community-" + offset));
});
