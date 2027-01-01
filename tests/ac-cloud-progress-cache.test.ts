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

test("Sprint reads share in-flight work only for the same viewer and scope", async t => {
  let now = 100;
  t.mock.method(Date, "now", () => now);
  const cache = createCloudProgressCache<number>(() => 1000, 12);
  const firstPage = "detail/peer-a/0";
  const nextPage = "detail/peer-a/10";
  const otherPeer = "detail/peer-b/0";
  const pending = Promise.withResolvers<number>();

  const request = cache.read("owner", () => pending.promise, firstPage);
  const duplicate = cache.read("owner", () => assert.fail("duplicate fetch"), firstPage);
  assert.equal(duplicate, request);
  assert.equal(cache.peek("owner", firstPage), undefined);

  assert.equal(await cache.read("owner", async () => 10, nextPage), 10);
  assert.equal(await cache.read("owner", async () => 20, otherPeer), 20);
  assert.equal(await cache.read("owner", async () => 30), 30);
  assert.equal(await cache.read("another-owner", async () => 40, firstPage), 40);
  pending.resolve(5);
  assert.equal(await request, 5);
  now = 1099;
  assert.equal(cache.timeLeft("owner", firstPage), 1);

  cloudScoreChanged("owner");
  for (const scope of ["", firstPage, nextPage, otherPeer]) {
    assert.equal(cache.peek("owner", scope), undefined);
    assert.equal(cache.timeLeft("owner", scope), 0);
  }
  assert.equal(cache.peek("another-owner", firstPage), 40);
  cache.invalidate("another-owner");
  assert.equal(cache.peek("another-owner", firstPage), undefined);
});

test("participant details can keep an unchanged page and retain expired rows for a delta", async t => {
  let now = 100;
  t.mock.method(Date, "now", () => now);
  const cache = createCloudProgressCache<number>(() => 1000, 4, { invalidateOnScore: false });
  const scope = "participant";
  assert.equal(await cache.read("owner", async () => 3, scope), 3);
  cloudScoreChanged("owner");
  assert.equal(await cache.read("owner", () => assert.fail("fetched unchanged rows"), scope), 3);
  assert.equal(await cache.read("owner", async () => 4, scope, true), 4);
  now = 1101;
  assert.equal(cache.peek("owner", scope), undefined);
  assert.equal(cache.retained("owner", scope), 4);
  cache.invalidate("owner");
  assert.equal(cache.retained("owner", scope), undefined);
});

test("a rejected Sprint cache request can retry without dropping successful pages", async () => {
  const cache = createCloudProgressCache<number>(() => 30_000);
  const firstPage = "detail/peer-a/0";
  const nextPage = "detail/peer-a/10";
  const error = new Error("offline");
  assert.equal(await cache.read("owner", async () => 10, nextPage), 10);

  const failed = cache.read("owner", async () => { throw error; }, firstPage);
  assert.equal(cache.read("owner", () => assert.fail("duplicate fetch"), firstPage), failed);
  await assert.rejects(failed, error);
  assert.equal(cache.peek("owner", firstPage), undefined);
  assert.equal(cache.timeLeft("owner", firstPage), 0);
  assert.equal(await cache.read("owner", async () => 5, firstPage), 5);
  assert.equal(cache.peek("owner", nextPage), 10);
});
