import assert from "node:assert/strict";
import test from "node:test";
import { panel, weeklyFixture } from "./helpers/ac-cloud-qam";

const settle = () => new Promise(resolve => setImmediate(resolve));

test("weekly challenges only open for sync users, never start a request from the menu", () => {
  for (const p of [panel("disconnected"), panel("unavailable"), panel("connected", { enabled: false })]) {
    p.render();
    assert.equal(p.button("weekly"), undefined);
    assert.deepEqual(p.calls, []);
  }
});

test("weekly progress, the three-point limit, switching weeks and returning to the same menu row", async t => {
  const p = panel("connected");
  p.render();
  assert.deepEqual(p.calls, []);
  p.openSection("weekly");
  p.render();
  t.after(() => p.back());
  await settle();
  const current = p.render();
  assert.ok(p.button("unlocks").preferredFocus);
  assert.equal(current.match(/role="progressbar"/g)?.length, 5);
  assert.match(current, /Complete any 3/);
  assert.match(current, /2 \/ 3/);
  assert.match(current, /Earn 2 in 45 minutes/);
  assert.match(current, /Last week · 5 of 5 goals/);
  p.button("switch-week").onActivate();
  const past = p.render();
  assert.match(past, /Week complete/);
  assert.match(past, /3 \/ 3/);
  assert.match(past, /This week · 2 of 5 goals/);
  assert.doesNotMatch(past, /Resets/);
  p.button("switch-week").onClick();
  assert.equal(p.render(), current);
  assert.deepEqual(p.calls, ["weekly"]);
  p.back();
  p.render();
  assert.equal(p.calls.at(-1), "back");
});

test("three goals finish the week even when all unlocks are from one provider", async t => {
  const board = weeklyFixture();
  const total = board.weeks[0].goals[0]!;
  total.progress = total.target;
  const p = panel("connected", { weekly: async () => board });
  p.render();
  p.openSection("weekly");
  p.render();
  t.after(() => p.back());
  await settle();
  const current = p.render();
  assert.match(current, /Week complete/);
  assert.match(current, /3 \/ 3/);
  assert.match(current, /Earn achievements on 2 providers/);
  assert.match(current, /1 \/ 2/);
  assert.match(current, /Resets/);
});

test("a failed weekly read can be retried and a hidden panel can reuse a recent result", async t => {
  let resolve!: (value: ReturnType<typeof weeklyFixture>) => void;
  let reads = 0;
  const p = panel("connected", { weekly: async () => {
    if (++reads === 1) throw new Error("offline");
    if (reads === 2) return new Promise(r => { resolve = r; });
    return weeklyFixture();
  } });
  p.render();
  p.openSection("weekly");
  p.render();
  t.after(() => p.back());
  await settle();
  assert.match(p.render(), /load weekly challenges/);
  p.button("retry").onActivate();
  p.render();
  await settle();
  p.setVisible(false);
  p.render();
  resolve(weeklyFixture());
  await settle();
  assert.doesNotMatch(p.render(), /Complete any 3/);
  p.setVisible(true);
  assert.doesNotMatch(p.render(), /Complete any 3/);
  await settle();
  assert.match(p.render(), /Complete any 3/);
  assert.equal(reads, 2);
});
