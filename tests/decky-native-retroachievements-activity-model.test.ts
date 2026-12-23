import assert from "node:assert/strict";
import test from "node:test";
import type { NormalizedAchievement } from "../src/core/domain";
import {
  getNativeLocalActivityItems,
  hasNativeLocalActivityItems,
  getNativeRetroAchievementsActivityItems,
  groupNativeRetroAchievementsActivityItems, shortcutSessionSummary, steamActivityActor,
} from "../src/platform/decky/decky-native-retroachievements-activity-model";

function achievement(achievementId: string, unlockedAt: number | undefined, isUnlocked = true): NormalizedAchievement {
  return {
    achievementId,
    providerId: "retroachievements",
    gameId: "456",
    title: achievementId,
    isUnlocked,
    unlockedAt,
    metrics: [],
  };
}

test("RA activity keeps every dated unlock, newest first, without changing the projection", () => {
  const achievements = [
    achievement("old", 1_000),
    achievement("locked", 9_000, false),
    achievement("undated", undefined),
    achievement("new", 3_000),
    achievement("bad", Number.NaN),
    achievement("new", 2_000),
    achievement("middle", 2_500),
    ...Array.from({ length: 10 }, (_, index) => achievement(`extra-${index}`, 10_000 + index)),
  ];
  const items = getNativeRetroAchievementsActivityItems(achievements);
  assert.equal(items.length, 13);
  assert.deepEqual(items.slice(0, 2).map((item) => item.achievement.achievementId), ["extra-9", "extra-8"]);
  assert.deepEqual(items.slice(-3).map((item) => item.achievement.achievementId), ["new", "middle", "old"]);
  assert.deepEqual(items.slice(-3).map((item) => item.unlockedAt), [3_000, 2_500, 1_000]);
  assert.equal(achievements[0]?.achievementId, "old");
  assert.deepEqual(getNativeRetroAchievementsActivityItems([]), []);
});

test("RA activity groups by local calendar day across midnight, newest day first", () => {
  const achievements = [
    achievement("previous-late", new Date(2026, 9, 14, 23, 59, 59).getTime()),
    achievement("today-early", new Date(2026, 9, 15, 0, 0, 0).getTime()),
    achievement("next-early", new Date(2026, 9, 16, 0, 0, 0).getTime()),
    achievement("today-late", new Date(2026, 9, 15, 23, 59, 59).getTime()),
  ];
  const items = getNativeRetroAchievementsActivityItems(achievements);
  const days = groupNativeRetroAchievementsActivityItems([...items].reverse());

  assert.deepEqual(days.map((day) => day.dayKey), ["2026-10-16", "2026-10-15", "2026-10-14"]);
  assert.deepEqual(days.map((day) => day.items.map((item) => item.achievement.achievementId)), [
    ["next-early"],
    ["today-late", "today-early"],
    ["previous-late"],
  ]);
  assert.deepEqual(items.map((item) => item.achievement.achievementId), [
    "next-early", "today-late", "today-early", "previous-late",
  ]);
});

test("local activity keeps recorded group keys and ignores locked, undated and unknown records", () => {
  const row = (strID: string, rtUnlocked: number, bAchieved = true) => ({
    strID, strName: strID, strDescription: "Description", strImage: "", rtUnlocked, bAchieved, bHidden: false,
    flMinProgress: 0, flCurrentProgress: 0, flMaxProgress: 0,
  });
  const model = (vecHighlight: ReturnType<typeof row>[]) => ({
    vecHighlight, vecAchievedHidden: [], vecUnachieved: [], nAchieved: vecHighlight.length, nTotal: vecHighlight.length,
  });
  const base = model([
    row("rpcs3:NPWR00001_00:0", 100),
    row("rpcs3:NPWR00001_00:1", 0),
    row("rpcs3:NPWR00001_00:2", NaN),
    row("rpcs3:NPWR00001_00:3", 300, false),
  ]);
  const other = model([row("rpcs3:NPWR00002_00:0", 200)]);
  assert.equal(hasNativeLocalActivityItems(undefined), false);
  assert.equal(hasNativeLocalActivityItems(model(base.vecHighlight.slice(1))), false);
  assert.equal(hasNativeLocalActivityItems(base), true);
  const items = getNativeLocalActivityItems(base, [{ id: 2, name: "Second set", model: other }], {
    key: (_row, groupId = 0) => groupId * 1_000 + 1,
    achievedIcon: (row) => row.strImage,
    unachievedIcon: (row) => row.strImage,
    includeGlobalPercentages: false,
  });
  assert.deepEqual(items.map(({ nativeId, unlockedAt, virtualKey }) => [nativeId, unlockedAt, virtualKey]), [
    ["rpcs3:NPWR00002_00:0", 200_000, 2_001],
    ["rpcs3:NPWR00001_00:0", 100_000, 1],
  ]);
});

test("a recap counts only dated unlocks during active intervals and omits partial scores or rarity", () => {
  const items = getNativeRetroAchievementsActivityItems([1000, 11000, 20000, 31000, 33000].map(time =>
    ({ ...achievement(String(time), time), points: 5 })));
  const intervals = [[10000, 15000], [30000, 32000]] as const;
  const model = { nTotal: 7, nAchieved: 5, vecHighlight: [], vecAchievedHidden: [], vecUnachieved: [] };
  const earned = items.map(item => ({ ...item, gamerscore: 10, rate: item.unlockedAt === 11000 ? 2 : 88 }));
  const summary = shortcutSessionSummary(earned, intervals, model);
  assert.deepEqual(summary?.earned.map(row => row.unlockedAt), [31000, 11000]);
  assert.equal(summary?.duration, 7000);
  assert.equal(summary?.score, 20);
  assert.equal(summary?.rarest, 2);
  assert.equal(shortcutSessionSummary(items, intervals, model, true)?.score, 10);
  assert.equal(shortcutSessionSummary(items, [], model), undefined);
  const partial = shortcutSessionSummary([items[1]!, ...earned.slice(2)], intervals, model);
  assert.equal(partial?.score, undefined);
  assert.equal(partial?.rarest, undefined);
  assert.deepEqual(shortcutSessionSummary([], intervals, model)?.earned, []);
});

test("shortcut activity uses only the signed-in Steam persona and tolerates an unavailable store", () => {
  const viewer = "76561198000000000";
  const self = { steamid64: viewer, display_name: "Player", persona: { avatar_url_medium: "https://steamloopback.host/a.jpg" } };
  const store = { currentUserSteamID: { ConvertTo64BitString: () => viewer }, GetFriendState: () => self };
  assert.deepEqual(steamActivityActor(store, viewer), { actorName: "Player", actorAvatarUrl: self.persona.avatar_url_medium });
  assert.deepEqual(steamActivityActor(store, "another"), {});
  self.steamid64 = "stale";
  assert.deepEqual(steamActivityActor(store, viewer), {});
  assert.deepEqual(steamActivityActor(undefined, viewer), {});
});
