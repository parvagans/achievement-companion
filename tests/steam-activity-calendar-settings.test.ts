import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS,
  parseAchievementCompanionSettings,
} from "../src/core/settings";

test("QAM calendars preserve provider preferences while dropping retired settings", () => {
  const settings = parseAchievementCompanionSettings(JSON.stringify({
    steamCompactActivityCalendarWeeks: 10,
    retroAchievementsCompactActivityCalendarWeeks: 6,
    steamFullscreenActivityCalendarWeeks: 6,
    retroAchievementsFullscreenRecentActivityInterval: "12w",
  }));

  assert.equal(settings.steamCompactActivityCalendarWeeks, 10);
  assert.equal(settings.retroAchievementsCompactActivityCalendarWeeks, 6);
  assert.equal("steamFullscreenActivityCalendarWeeks" in settings, false);
  assert.equal("retroAchievementsFullscreenRecentActivityInterval" in settings, false);
});

test("Steam calendar settings reject unsupported week totals", () => {
  const settings = parseAchievementCompanionSettings(JSON.stringify({
    steamCompactActivityCalendarWeeks: 5,
    retroAchievementsCompactActivityCalendarWeeks: 52,
  }));

  assert.equal(
    settings.steamCompactActivityCalendarWeeks,
    DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.steamCompactActivityCalendarWeeks,
  );
  assert.equal(
    settings.retroAchievementsCompactActivityCalendarWeeks,
    DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.retroAchievementsCompactActivityCalendarWeeks,
  );
});
