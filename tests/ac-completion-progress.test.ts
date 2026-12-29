import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { almostLeft, nextMilestone } from "../src/platform/decky/ac-completion-progress";
import { almostBadge, resolveDeckyGamePageAchievementBadgePresentation as badge } from "../src/platform/decky/decky-game-page-achievement-badge-presentation";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("remaining count needs both 80% earned and one to five left", () => {
  for (const [earned, total, expected] of [
    [35, 38, 3], [32, 38, 0], [3, 5, 0], [4, 5, 1], [38, 38, 0], [20, 25, 5],
    [395, 400, 5], [394, 400, 0], [0, 0, 0], [12, 10, 0], [1, undefined, 0],
  ] as const) assert.equal(almostLeft(earned, total), expected);
});

test("remaining count is localized, accessible and subordinate to earned awards", () => {
  const summary = { status: "ready", source: "cache", appId: "7", provider: "steam", earned: 35, total: 38 } as const;
  assert.equal(badge(summary)?.almost, true);
  assert.match(badge(summary)!.ariaLabel, /3 left/);
  assert.equal(badge({ ...summary, earned: 38 })?.variant, "perfected");
  const ra = { ...summary, provider: "retroachievements" } as const;
  assert.equal(badge(ra)?.variant, "loading");
  assert.equal(badge({ ...ra, completionStatus: "in-progress" })?.statusLabel, "3 LEFT");
  for (const completionStatus of ["beaten", "mastered"] as const) {
    const result = badge({ ...ra, completionStatus });
    assert.equal(result?.variant, completionStatus);
    assert.ok(!result?.almost);
  }
  for (const [locale, text] of [
    ["en", "3 left"], ["de", "Noch 3"], ["es", "Restantes: 3"], ["pl", "Jeszcze 3"], ["ru", "Осталось: 3"],
  ] as const) assert.deepEqual(almostBadge(35, 38, locale), { text, label: text.toLocaleUpperCase(locale) });
});

test("milestone progress starts at the preceding award, including every thousand", () => {
  for (const [tracked, goal, share] of [
    [0, 100, 0], [99, 100, .99], [100, 500, 0], [499, 500, 399 / 400],
    [500, 1000, 0], [999, 1000, .998], [1000, 2000, 0], [1999, 2000, .999],
    [2700, 3000, .7],
  ] as const) assert.deepEqual(nextMilestone(tracked), { goal, remaining: goal - tracked, share });
});

test("Stats game rows describe the count once, omit unknown totals and show gold on completion", () => {
  const { exports } = loadLocalComponent("src/platform/decky/decky-qam-home.tsx", {
    "./decky-steam-navigation-sound": {}, "./decky-steam-gamepad-focus": {},
  });
  const render = (totalCount?: number) => renderToStaticMarkup(createElement(exports.DeckyQamStatsGameRow, {
    title: "Test", summary: "Unlocked", targetProps: {}, progress: { unlockedCount: 63, totalCount },
  }));
  for (const total of [undefined, 0]) {
    const html = render(total);
    assert.match(html, /aria-label="Test, Unlocked"/);
    assert.doesNotMatch(html, /data-ac-stats-progress|63 \//);
  }
  assert.match(render(70), /aria-label="Test, Unlocked · 63 \/ 70"/);
  assert.match(render(70), /aria-hidden="true" data-ac-stats-progress=""[^>]*><span style="width:90%;background:var\(--ac-provider-success\)/);
  assert.match(render(63), /width:100%;background:#edbd65/);
});
