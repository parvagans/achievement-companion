import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as nativeLocalization from "../src/platform/decky/native-localization";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { normalizeRetroAchievementsGameCommunityStats } from "../src/providers/retroachievements/community-stats";
import type { NormalizedAchievement } from "../src/core/domain";
import {
  buildNativeRetroAchievementsCommunityModel,
  buildNativeRetroAchievementsCommunityModels,
  getRetroAchievementsAvailabilityDate,
} from "../src/platform/decky/decky-native-retroachievements-community-model";

test("hardcore native Community stats use the Hardcore progression counts and skip the all-player mastery rate", () => {
  assert.deepEqual(buildNativeRetroAchievementsCommunityModel({
    mode: "hardcore",
    achievementsAvailableSince: "2021-11-01",
    stats: {
      totalPlayers: 3_000,
      hardcorePlayers: 2_224,
      beatenHardcoreSamples: 933,
      medianBeatSeconds: 13_800,
      masteredPlayers: 588,
      masteryPercent: 26.4388,
      masteredSamples: 500,
      medianMasterySeconds: 24_360,
    },
  }), {
    modeLabel: "Hardcore",
    achievementsAvailableSince: "2021-11-01",
    rows: [
      { id: "unlocked", label: "Unlocked an achievement", playerCount: 2_224 },
      { id: "beaten", label: "Beat the game", playerCount: 933, playerPercent: (933 / 2_224) * 100, medianSeconds: 13_800 },
      { id: "mastered", label: "Mastered", playerCount: 500, playerPercent: (500 / 2_224) * 100, medianSeconds: 24_360 },
    ],
  });
});

test("softcore native Community stats use the casual completion fields", () => {
  const model = buildNativeRetroAchievementsCommunityModel({
    mode: "softcore",
    stats: {
      totalPlayers: 700,
      hardcorePlayers: 200,
      beatenSamples: 200,
      medianBeatSoftcoreSeconds: 3_600,
      completedSamples: 75,
      medianCompletionSeconds: 7_200,
    },
  });
  assert.equal(model?.modeLabel, "Casual");
  assert.deepEqual(model?.rows.map((row) => row.id), ["unlocked", "beaten", "completed"]);
  assert.equal(model?.rows[1]?.playerPercent, 40);
  assert.equal(model?.rows[2]?.playerPercent, 15);
});

test("native Community exposes Casual and Hardcore together without a saved-mode input", () => {
  const models = buildNativeRetroAchievementsCommunityModels({
    achievementsAvailableSince: "2021-11-01",
    stats: {
      totalPlayers: 1_000,
      hardcorePlayers: 500,
      beatenSamples: 400,
      medianBeatSoftcoreSeconds: 3_600,
      completedSamples: 250,
      medianCompletionSeconds: 7_200,
      beatenHardcoreSamples: 300,
      medianBeatSeconds: 5_400,
      masteredPlayers: 100,
      masteryPercent: 10,
      medianMasterySeconds: 10_800,
    },
  });
  assert.equal(models?.casual?.modeLabel, "Casual");
  assert.deepEqual(models?.casual?.rows.map((row) => row.id), ["unlocked", "beaten", "completed"]);
  assert.equal(models?.hardcore?.modeLabel, "Hardcore");
  assert.deepEqual(models?.hardcore?.rows.map((row) => row.id), ["unlocked", "beaten", "mastered"]);
  assert.deepEqual(models?.latestMasters, []);
  assert.equal(models?.casual?.achievementsAvailableSince, "2021-11-01");
  assert.equal(models?.hardcore?.achievementsAvailableSince, "2021-11-01");
});

test("Ghost Recon 2 splits 53 players into 35 Hardcore and 18 Casual across all Community rows", () => {
  const distribution = Object.fromEntries(Array.from({ length: 56 }, (_, i) => [i + 1, 0]));
  const stats = normalizeRetroAchievementsGameCommunityStats({
    totalAchievementCount: 56, totalPlayers: 52,
    distribution: { ...distribution, "0": 100, "1": "21", "7": 10, "56": 4 },
    progression: {
      NumDistinctPlayers: 53, NumAchievements: 56,
      TimesUsedInBeatMedian: 4, TimesUsedInHardcoreBeatMedian: 4,
      TimesUsedInCompletionMedian: 1, TimesUsedInMasteryMedian: 4,
      MedianTimeToBeat: 17880, MedianTimeToBeatHardcore: 18300,
      MedianTimeToComplete: 38700, MedianTimeToMaster: 39000,
    },
  });
  const models = buildNativeRetroAchievementsCommunityModels({ stats });
  for (const [mode, total, last] of [["hardcore", 35, 4], ["casual", 18, 1]] as const) {
    const rows = models?.[mode]?.rows;
    assert.deepEqual(rows?.map((row) => row.playerCount), [total, 4, last]);
    assert.deepEqual(rows?.map((row) => row.playerPercent), [undefined, 4 / total * 100, last / total * 100]);
    assert.ok(rows?.slice(1).every((row) => row.insufficientSamples && row.medianSeconds === undefined));
  }
});

test("incomplete or conflicting counts never show the all-mode total or an invented rate", () => {
  for (const distribution of [undefined, { "2": 1 }, { "1": "bad", "2": 1 }, { "1": 10, "2": 1 }]) {
    const stats = normalizeRetroAchievementsGameCommunityStats({
      totalPlayers: 10, totalAchievementCount: 2, distribution,
      progression: { timesUsedInBeatMedian: 5, medianTimeToBeat: 600, timesUsedInMasteryMedian: 1 },
    });
    const models = buildNativeRetroAchievementsCommunityModels({ stats });
    assert.deepEqual(models?.casual?.rows, [{ id: "beaten", label: "Beat the game", playerCount: 5, medianSeconds: 600 }]);
    assert.deepEqual(models?.hardcore?.rows, [{ id: "mastered", label: "Mastered", playerCount: 1, insufficientSamples: true }]);
  }
});

test("a real zero Hardcore population is not missing, and all players are Casual", () => {
  const stats = normalizeRetroAchievementsGameCommunityStats({
    totalPlayers: 20, totalAchievementCount: 1, distribution: { "1": 0 }, progression: undefined,
  });
  const models = buildNativeRetroAchievementsCommunityModels({ stats });
  assert.equal(models?.casual?.rows[0]?.playerCount, 20);
  assert.equal(models?.hardcore?.rows[0]?.playerCount, 0);
});

test("missing community values stay absent instead of becoming false zeroes", () => {
  assert.equal(buildNativeRetroAchievementsCommunityModel({ mode: "hardcore", stats: undefined }), undefined);
  assert.equal(buildNativeRetroAchievementsCommunityModel({ mode: "hardcore", stats: {} }), undefined);
  assert.equal(buildNativeRetroAchievementsCommunityModels({ stats: undefined }), undefined);
  const latestOnly = buildNativeRetroAchievementsCommunityModels({
    stats: {
      latestMasters: [{ username: "TempoBlues", rank: 689, masteredAt: "2026-10-14T12:00:00.000Z" }],
    },
  });
  assert.equal(latestOnly?.casual, undefined);
  assert.equal(latestOnly?.hardcore, undefined);
  assert.equal(latestOnly?.latestMasters[0]?.rank, 689);
  const model = buildNativeRetroAchievementsCommunityModel({
    mode: "hardcore",
    stats: { medianBeatSeconds: 100 },
  });
  assert.deepEqual(model?.rows, [{ id: "beaten", label: "Beat the game", medianSeconds: 100 }]);
});

test("achievement availability uses the earliest valid RA creation date", () => {
  const rows = [
    { achievementId: "1", metrics: [{ key: "date-created", label: "Created", value: "2022-03-04 00:00:00" }] },
    { achievementId: "2", metrics: [{ key: "date-created", label: "Created", value: "2020-01-02 12:00:00" }] },
    { achievementId: "3", metrics: [{ key: "date-created", label: "Created", value: "unknown" }] },
  ].map((row): NormalizedAchievement => ({
    providerId: "retroachievements",
    gameId: "123",
    title: row.achievementId,
    description: "",
    badgeImageUrl: "",
    isUnlocked: false,
    ...row,
  }));
  assert.equal(getRetroAchievementsAvailabilityDate(rows), "2020-01-02");
});

test("Latest Masters paints one clipped highlight from native GamepadUI focus", () => {
  const source = readFileSync(
    "src/platform/decky/decky-native-retroachievements-community.tsx",
    "utf8",
  );
  assert.match(source, /\.Panel\.Focusable\.gpfocus/u);
  assert.match(source, /box-shadow: inset 0 0 0 2px/u);
  assert.match(source, /transform: none !important/u);
  const latestMasterRowSource = source.slice(
    source.indexOf("function LatestMasterRow"),
    source.indexOf("function CommunityModeButton"),
  );
  assert.doesNotMatch(latestMasterRowSource, /setFocused/u);
  assert.match(latestMasterRowSource, /onActivate=\{\(\) => \{\}\}/u);
  assert.doesNotMatch(latestMasterRowSource, /onClick|NavigateToExternalWeb|role="link"/u);
  assert.match(source, /const visibleLatestMasters = models\.latestMasters/u);
  assert.doesNotMatch(source, /Show all 10|Show 10 more|Show all latest masters/u);
  assert.match(source, /className=\{COMMUNITY_MODE_BUTTON_CLASS\}/u);
  assert.doesNotMatch(source.slice(source.indexOf("function CommunityModeButton"), source.indexOf("function playerCaption")), /setFocused/u);
  assert.match(source, /event\.detail\.button === GamepadButton\.DIR_RIGHT/u);
  assert.match(source, /event\.detail\.button === GamepadButton\.DIR_LEFT/u);
  assert.match(source, /event\.detail\.button === GamepadButton\.DIR_UP/u);
  assert.match(source, /event\.detail\.button === GamepadButton\.DIR_DOWN/u);
  assert.match(source, /handleCasualDirection/u);
  assert.match(source, /handleHardcoreDirection/u);
  assert.match(source, /handleLatestMasterDirection/u);
  assert.match(source, /focusLatestMaster\(event, index - 1\)/u);
  assert.match(source, /focusLatestMaster\(event, index \+ 1\)/u);
  assert.match(source, /takeDeckySteamGamepadFocus/u);
  assert.doesNotMatch(source, /<Section\s+label="Playtime Stats"/u);
  let locale: nativeLocalization.NativeSteamLocale = "en";
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-retroachievements-community.tsx", {
    "./decky-game-status-icon": { DeckyGameStatusIcon: () => null },
    "./decky-steam-gamepad-focus": { takeDeckySteamGamepadFocus: () => false },
    "./decky-steam-navigation-sound": { playDeckySteamNavigationSound: () => {} },
    "./native-localization": { ...nativeLocalization, nativeSteamText: (key: Parameters<typeof nativeLocalization.nativeSteamText>[0], values: Parameters<typeof nativeLocalization.nativeSteamText>[1]) => nativeLocalization.nativeSteamText(key, values, locale) },
  });
  const Section = ({ children }: { children: ReactNode }) => createElement("section", null, children);
  const Body = ({ children }: { children: ReactNode }) => createElement("div", null, children);
  const models = buildNativeRetroAchievementsCommunityModels({ stats: { totalPlayers: 10, hardcorePlayers: 7 } });
  const html = renderToStaticMarkup(createElement(exports.DeckyNativeRetroAchievementsCommunity, { models, primitives: { Section, Body } }));
  assert.match(html, /<div[^>]*white-space:nowrap[^>]*>Playtime Stats<\/div>/u);
  locale = "pl";
  const localized = renderToStaticMarkup(createElement(exports.DeckyNativeRetroAchievementsCommunity, { models, primitives: { Section, Body } }));
  assert.match(localized, /Statystyki czasu gry.*Odblokowali osiągnięcie/u);
  assert.match(source, /paddingTop: 12/u);
});
