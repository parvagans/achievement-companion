import test from "node:test";
import assert from "node:assert/strict";
import { monthStart, parseGoals, personalProgress, type LedgerRow } from "../src/core/ac-personal-progress";

const at = (month: number, day: number) => +new Date(2026, month - 1, day, 12);
const base: LedgerRow = { provider: "steam", appId: 620, at: at(1, 1) };

test("monthly recap uses local calendar boundaries, explicit completions and distinct games", () => {
  const view = personalProgress(at(1, 25));
  view.add({ ...base, at: monthStart(base.at) - 1, rate: .1, completed: true });
  view.add({ ...base, at: monthStart(base.at), rate: 10 });
  view.add({ ...base, rate: 0 });
  view.add({ ...base, rate: 1, at: at(1, 10) });
  view.add({ ...base, appId: 621, at: at(1, 10), rate: 9.9 });
  view.add({ ...base, appId: 621, at: at(1, 10), rate: 101 });
  view.add({ ...base, at: at(2, 1) });
  const result = view.finish();
  assert.equal(result.history.length, 2);
  for (const group of result.collections) assert.equal(group.entries.length, group.value);
  assert.deepEqual(result.collections[1].entries.map(row => row.rate), [1, 9.9, .1]);
  assert.equal(result.collections[4].entries[0]?.completed, true);
  assert.equal(result.current.unlocks, 5);
  assert.equal(result.current.games, 2);
  assert.equal(result.current.days, 2);
  assert.equal(result.current.rare, 2);
  assert.equal(result.current.rarest?.rate, 1);
  assert.equal(result.rarest?.rate, .1);
  assert.equal(result.day.count, 3);
  assert.equal(result.best?.at, monthStart(base.at));
  assert.deepEqual(result.collections.map(item => item.value), [2, 3, 1, 1, 1]);
});

test("records survive a month with no unlocks and missing rates never earn rare tiers", () => {
  const view = personalProgress(at(2, 12));
  assert.equal(view.finish().best, undefined);
  view.add(base);
  view.add({ ...base, provider: "gog" });
  const result = view.finish();
  assert.equal(result.current.unlocks, 0);
  assert.equal(result.best?.unlocks, 2);
  assert.equal(result.rarest, undefined);
  assert.deepEqual(result.collections.map(item => item.value), [2, 0, 0, 2, 0]);
});

test("personal goals default to off and reject unsupported or malformed settings", () => {
  assert.deepEqual(parseGoals(), { unlocks: 0, rare: 0, games: 0 });
  assert.deepEqual(parseGoals("broken"), parseGoals());
  assert.deepEqual(parseGoals('{"unlocks":20,"rare":2,"games":5}'), { unlocks: 20, rare: 2, games: 5 });
  assert.deepEqual(parseGoals('{"unlocks":"5","rare":-1,"games":999}'), parseGoals());
});

test("replayed unlocks count once per provider, game and achievement", () => {
  const view = personalProgress(at(1, 25));
  const row = { ...base, id: "A", completed: true, rate: 0.9 };
  view.add(row);
  view.add({ ...row, at: at(1, 2) });
  view.add({ ...row, appId: 0 });
  view.add({ ...row, provider: "gog", rate: 0, completed: false });
  view.add({ ...row, appId: 621, rate: 10, completed: false });
  const result = view.finish();
  assert.equal(result.current.unlocks, 3);
  assert.equal(result.current.days, 1);
  assert.deepEqual(result.collections.map(item => item.value), [3, 1, 1, 2, 1]);
});
