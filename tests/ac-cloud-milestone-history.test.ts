import assert from "node:assert/strict";
import test from "node:test";
import { emptyMilestones } from "../src/core/ac-milestone-model";
import { milestonePage } from "../src/platform/decky/ac-cloud-milestone-history";

test("undated milestones resume in bounded pages and replay safely after merging saves", () => {
  const snapshot = { ...emptyMilestones(), tracked: 130, seen: Array.from({ length: 130 }, (_, i) => "example:" + i) };
  const page = milestonePage("player", snapshot)!;
  assert.equal(page.payload.keys.length, 128);
  assert.equal(new Set(page.payload.keys).size, 128);
  assert.ok(page.payload.keys.every(id => /^[0-9a-f]{64}$/.test(id)));
  const last = milestonePage("player", snapshot, page.next)!;
  assert.equal(last.payload.keys.length, 2);
  assert.equal(milestonePage("player", snapshot, last.next), undefined);
  const added = { ...snapshot, seen: ["example:new", ...snapshot.seen], tracked: 131 };
  assert.equal(milestonePage("player", added, last.next)!.payload.keys.length, 1);
  const merged = { ...snapshot, seen: [...snapshot.seen].reverse() };
  assert.deepEqual(milestonePage("player", merged, last.next), milestonePage("player", merged));
  assert.notEqual(milestonePage("another-player", snapshot)!.payload.keys[0], page.payload.keys[0]);
});
