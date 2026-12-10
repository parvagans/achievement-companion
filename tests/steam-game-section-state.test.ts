import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import type { GameDetailSnapshot } from "../src/core/domain";
import { composeSteamGameDetailWithSteamHunters } from "../src/providers/steamhunters";
import { isSteamHuntersSetFullyObtainable } from "../src/platform/decky/decky-steam-hunters-set-status";

test("SteamHunters uses the fully obtainable state only when every restriction is explicitly clear", () => {
  assert.equal(isSteamHuntersSetFullyObtainable({
    hasPaidDlc: false,
    unobtainableCount: 0,
    conditionalCount: 0,
    brokenButObtainableCount: 0,
  }), true);
  assert.equal(isSteamHuntersSetFullyObtainable({
    hasPaidDlc: true,
    unobtainableCount: 0,
    conditionalCount: 0,
    brokenButObtainableCount: 0,
  }), false);
  assert.equal(isSteamHuntersSetFullyObtainable({
    hasPaidDlc: false,
    unobtainableCount: 1,
    conditionalCount: 0,
    brokenButObtainableCount: 0,
  }), false);
  assert.equal(isSteamHuntersSetFullyObtainable({}), false);
});

test("achievement modal reuses the loaded game snapshot", async () => {
  const source = await readFile(
    new URL("../src/platform/decky/decky-achievement-detail-modal.tsx", import.meta.url),
    "utf8",
  );

  assert.match(source, /loadDeckyGameDetailState\(providerId, gameId, \{ forceRefresh: false \}\)/u);
});
