import assert from "node:assert/strict";
import test from "node:test";
import { createCloudProgressCache } from "../src/platform/decky/ac-cloud-progress-cache";
import { cloudScoreChanged } from "../src/platform/decky/ac-cloud-score-refresh";

test("recent progress reuses one request across screens and expires at the reset", async t => {
  let now = 100;
  t.mock.method(Date, "now", () => now);
  const cache = createCloudProgressCache<{ xp: number }>(() => 1000);
  let requests = 0;
  const fetch = async () => ({ xp: ++requests });
  const a = cache.read("owner", fetch);
  const b = cache.read("owner", fetch);
  assert.equal(a, b);
  assert.deepEqual(await a, { xp: 1 });
  now = 1099;
  assert.deepEqual(await cache.read("owner", fetch), { xp: 1 });
  assert.equal(cache.timeLeft("owner"), 1);
  assert.equal(cache.peek("another-owner"), undefined);
  now = 1100;
  assert.deepEqual(await cache.read("owner", fetch), { xp: 2 });
  cloudScoreChanged("another-owner");
  assert.deepEqual(cache.peek("owner"), { xp: 2 });
  cloudScoreChanged("owner");
  assert.equal(cache.peek("owner"), undefined);
});

test("invalidation prevents an in-flight response from repopulating a fresh cache", async () => {
  const cache = createCloudProgressCache<number>(() => 30_000);
  const pending = Promise.withResolvers<number>();
  const first = cache.read("owner", () => pending.promise);
  cache.invalidate("owner");
  assert.equal(await cache.read("owner", async () => 10), 10);
  pending.resolve(5);
  assert.equal(await first, 5);
  assert.equal(cache.peek("owner"), 10);
});
