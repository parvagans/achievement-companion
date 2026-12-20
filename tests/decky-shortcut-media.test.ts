import assert from "node:assert/strict";
import test from "node:test";
import { shortcutMediaId } from "../src/platform/decky/decky-shortcut-media-id";

const buu = 3537628265;
const capture = { nAppID: 316402793, strGameID: "1222372457" };
const index = Object.freeze({ screenshots: Object.freeze({
  first: { local: Object.freeze(capture) }, second: { local: capture },
}) });

test("Buu's Fury matches Steam's packed local capture ID without modifying the index", () => {
  assert.equal(shortcutMediaId(buu, index, () => false), "1222372457");
  assert.equal(shortcutMediaId(buu + 1, index, () => false), undefined);
  assert.equal(shortcutMediaId(620, index, () => false), undefined);
  assert.equal(shortcutMediaId(buu, undefined, () => false), undefined);
});

test("reject ambiguous shortcuts, real app collisions and mismatched local IDs", () => {
  for (const other of [316402793, 1390144617, 2463886441, 1222372457]) {
    assert.equal(shortcutMediaId(buu, index, id => id === other), undefined);
  }
  assert.equal(shortcutMediaId(buu, { screenshots: {
    ...index.screenshots, unrelated: { local: { ...capture, nAppID: 620 } },
  } }, () => false), undefined);
});

test("StarCraft 64 uses the other shortcut flag combination", () => {
  const local = { nAppID: 69557219, strGameID: "270883811" };
  const mixed = { screenshots: { ...index.screenshots, third: { local } } };
  assert.equal(shortcutMediaId(2217040867, mixed, () => false), "270883811");
  assert.equal(shortcutMediaId(buu, mixed, () => false), "1222372457");
});
