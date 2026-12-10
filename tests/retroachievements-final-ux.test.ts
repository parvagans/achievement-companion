import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { getRetroAchievementsFirstSubsetTarget } from "../src/platform/decky/decky-retroachievements-subset-navigation";
import { buildSubsetDiscoveryPanel } from "../src/platform/decky/decky-retroachievements-subset-discovery-model";

const partial = { verified: 99, total: 101, remaining: 2, unsupported: 0, running: false, complete: false, checkpointSaved: true };
test("discovery presentation distinguishes console progress, running, deferred, failures and completion", () => {
  const model = buildSubsetDiscoveryPanel(partial, 100);
  assert.equal(model?.progress, "99 / 101 verified");
  assert.equal(model?.disabled, false);
  assert.equal(buildSubsetDiscoveryPanel({ ...partial, running: true }, 100)?.disabled, true);
  assert.match(buildSubsetDiscoveryPanel({ ...partial, retryAt: 200, failureCategory: "rate_limit" }, 100)!.label, /cooldown/);
  assert.equal(buildSubsetDiscoveryPanel({ ...partial, retryAt: 200 }, 100)?.disabled, true);
  assert.equal(buildSubsetDiscoveryPanel({ ...partial, retryAt: 200 }, 201)?.disabled, false);
  assert.match(buildSubsetDiscoveryPanel({ ...partial, checkpointSaved: false }, 100)!.label, /could not be saved/);
  assert.equal(buildSubsetDiscoveryPanel({ ...partial, complete: true, remaining: 0, verified: 101 }), undefined);
});
test("first subset Up reaches the enabled discovery action; Down preserves expanded and next-card navigation", () => {
  const action = {} as HTMLElement, achievement = {} as HTMLElement, next = {} as HTMLElement;
  let enabled = true, expanded = false;
  const root = { querySelector: () => enabled ? action : null, querySelectorAll: () => [source, next] };
  const container = { querySelector: () => expanded ? achievement : null };
  const source = { closest: (selector: string) => selector.includes("-container") ? container : root } as unknown as HTMLElement;
  assert.equal(getRetroAchievementsFirstSubsetTarget(source, "up"), action);
  assert.equal(getRetroAchievementsFirstSubsetTarget(source, "down"), next);
  expanded = true;
  assert.equal(getRetroAchievementsFirstSubsetTarget(source, "down"), achievement);
  enabled = false;
  assert.equal(getRetroAchievementsFirstSubsetTarget(source, "up"), source, "completed/disabled action cannot take focus");
});
