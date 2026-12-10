import assert from "node:assert/strict";
import test from "node:test";
import { getDeckyFocusStylesCss } from "../src/platform/decky/decky-focus-styles";
import { getSteamFocusStylesCss, steamRecipes, steamTheme } from "../src/platform/decky/steam-theme";
import { getCompletionBarFillStyle } from "../src/platform/decky/decky-completion-progress-bar";

test("Steam recipes share semantics with different physical density", () => {
  const compact = steamRecipes.card("compact");
  const roomy = steamRecipes.card("roomy");
  assert.equal(compact.background, roomy.background);
  assert.notEqual(compact.padding, roomy.padding);
  assert.ok(steamTheme.type.compact.body < steamTheme.type.roomy.body);
  assert.notEqual(steamTheme.color.success, steamTheme.color.rewardGold);
  assert.equal(steamRecipes.achievementState.locked.artworkFilter, "grayscale(1)");
  const detachedRow = steamRecipes.interactiveRow;
  assert.equal(detachedRow("compact").background, steamTheme.surface.contentCard);
});

test("focus and selection stay distinct and Steam overrides require an owned root", () => {
  const css = getSteamFocusStylesCss();
  assert.match(css, /\[data-ac-steam-theme\] \.achievement-companion-achievement-filter-option\.achievement-companion-achievement-filter-option--selected/u);
  assert.match(css, /\[data-ac-steam-theme\] \.achievement-companion-achievement-filter-option:is\(\.achievement-companion-achievement-filter-option--focused/u);
  assert.ok(css.includes(`background: ${steamTheme.surface.selectedContentCard}`));
  assert.ok(css.includes(`box-shadow: ${steamTheme.focus.shadow}`));
  assert.doesNotMatch(getDeckyFocusStylesCss(), /(?:^|\n)\.Panel\.Focusable\s*\{/u);
});

test("Steam completion uses the shared fill while high completion keeps its flame variant", () => {
  assert.equal(getCompletionBarFillStyle(50, "default", false, true).background, steamRecipes.progressFill.completion);
  assert.equal(getCompletionBarFillStyle(90, "default", true, true).background, getCompletionBarFillStyle(90, "default", true).background);
  assert.notEqual(getCompletionBarFillStyle(90, "default", true, true).background, steamRecipes.progressFill.completion);
});
