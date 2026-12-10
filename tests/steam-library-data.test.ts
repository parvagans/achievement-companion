import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import type {
  CompletionProgressSnapshot,
  NormalizedGame,
  NormalizedProfile,
  RecentUnlock,
  RecentlyPlayedGame,
} from "../src/core/domain";
import type { SteamLibraryAchievementScanSummary } from "../src/providers/steam/library-scan";
import { getSteamHeroArtworkSources } from "../src/platform/decky/decky-steam-game-artwork";
import {
  matchesSteamGamesFilter,
  selectSteamGames,
  summarizeSteamGamesDashboard,
} from "../src/platform/decky/decky-steam-games-data";
import { buildRecentActivityTrend, buildSteamActivityStats } from "../src/platform/decky/decky-steam-activity-data";

function createUnlock(gameId: string, gameTitle: string, unlockedAt?: number): RecentUnlock {
  return {
    achievement: {
      providerId: "steam",
      achievementId: `${gameId}-${unlockedAt ?? "undated"}`,
      gameId,
      title: "Test achievement",
      isUnlocked: true,
      metrics: [],
      ...(unlockedAt !== undefined ? { unlockedAt } : {}),
    },
    game: { providerId: "steam", gameId, title: gameTitle },
    ...(unlockedAt !== undefined ? { unlockedAt } : {}),
  };
}

test("Steam hero selection preserves the original header and provides alternate art only as fallback", () => {
  const header = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/42/header.jpg";
  const libraryHero = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/42/library_hero.jpg";
  assert.deepEqual(getSteamHeroArtworkSources({ appid: 42 }), { src: header, fallbackSrc: libraryHero });
  assert.deepEqual(getSteamHeroArtworkSources({ appid: 42 }, { storeHeaderUrl: "https://example.com/hashed.jpg" }), {
    src: header,
    fallbackSrc: "https://example.com/hashed.jpg",
  });
  assert.deepEqual(getSteamHeroArtworkSources({ appid: 42 }, { steamHuntersBannerUrl: "https://example.com/hunter.jpg" }), {
    src: header,
    fallbackSrc: libraryHero,
  });
});

function createProfile(): NormalizedProfile {
  return {
    providerId: "steam",
    identity: { providerId: "steam", accountId: "123", displayName: "Steam User" },
    summary: { unlockedCount: 12, totalCount: 120, completionPercent: 10 },
    metrics: [],
    steamLevel: 29,
    badgeCount: 9,
    playerXp: 5_794,
    ownedGameCount: 6,
  };
}

function createLibraryScan(): SteamLibraryAchievementScanSummary {
  return {
    scannedAt: "2026-09-14T10:00:00Z",
    ownedGameCount: 6,
    scannedGameCount: 6,
    gamesWithAchievements: 4,
    skippedGameCount: 1,
    failedGameCount: 0,
    totalAchievements: 100,
    unlockedAchievements: 44,
    perfectGames: 1,
    completionPercent: 44,
    games: [
      {
        appid: 1,
        id: "1",
        gameId: "1",
        title: "Perfect Game",
        providerId: "steam",
        totalAchievements: 10,
        unlockedAchievements: 10,
        completionPercent: 100,
        hasAchievements: true,
        scanStatus: "scanned",
        playtimeForeverMinutes: 600,
      },
      {
        appid: 2,
        id: "2",
        gameId: "2",
        title: "Closest Game",
        providerId: "steam",
        totalAchievements: 50,
        unlockedAchievements: 47,
        completionPercent: 94,
        hasAchievements: true,
        scanStatus: "scanned",
        playtimeForeverMinutes: 90,
        playtimeDeckForeverMinutes: 30,
        playtimeTwoWeeksMinutes: 15,
      },
      {
        appid: 3,
        id: "3",
        gameId: "3",
        title: "Progress Game",
        providerId: "steam",
        totalAchievements: 40,
        unlockedAchievements: 20,
        completionPercent: 50,
        hasAchievements: true,
        scanStatus: "scanned",
        playtimeForeverMinutes: 1_200,
        playtimeDeckForeverMinutes: 120,
      },
      {
        appid: 4,
        id: "4",
        gameId: "4",
        title: "No Achievement Game",
        providerId: "steam",
        totalAchievements: 0,
        unlockedAchievements: 0,
        completionPercent: 0,
        hasAchievements: false,
        scanStatus: "no-achievements",
        playtimeForeverMinutes: 40,
      },
      {
        appid: 5,
        id: "5",
        gameId: "5",
        title: "Unplayed Game",
        providerId: "steam",
        totalAchievements: 20,
        unlockedAchievements: 0,
        completionPercent: 0,
        hasAchievements: true,
        scanStatus: "scanned",
      },
      {
        appid: 6,
        id: "6",
        gameId: "6",
        title: "Unknown Game",
        providerId: "steam",
        totalAchievements: 0,
        unlockedAchievements: 0,
        completionPercent: 0,
        hasAchievements: false,
        scanStatus: "failed",
      },
    ],
  };
}

function recentGame(gameId: string, lastPlayedAt: number): RecentlyPlayedGame {
  return {
    providerId: "steam",
    gameId,
    title: `Recent ${gameId}`,
    summary: { unlockedCount: 5, totalCount: 10, completionPercent: 50 },
    lastPlayedAt,
  };
}

test("steam games dashboard preserves scan semantics across summary, filters, search, and sorting", () => {
  const games = [
    {
      providerId: "steam",
      gameId: "perfect",
      title: "Perfect Game",
      status: "mastered",
      summary: { unlockedCount: 10, totalCount: 10, completionPercent: 100 },
      metrics: [],
      hasAchievements: true,
      scanStatus: "scanned",
      playtimeForeverMinutes: 600,
      lastPlayedAt: 100,
    },
    {
      providerId: "steam",
      gameId: "unfinished-played",
      title: "Alpha Adventure",
      status: "in_progress",
      summary: { unlockedCount: 30, totalCount: 50, completionPercent: 60 },
      metrics: [],
      hasAchievements: true,
      scanStatus: "scanned",
      playtimeForeverMinutes: 120,
      lastPlayedAt: 300,
    },
    {
      providerId: "steam",
      gameId: "unfinished-unplayed",
      title: "Zero Hour",
      status: "locked",
      summary: { unlockedCount: 0, totalCount: 20, completionPercent: 0 },
      metrics: [],
      hasAchievements: true,
      scanStatus: "scanned",
    },
    {
      providerId: "steam",
      gameId: "skipped",
      title: "Skipped Game",
      status: "locked",
      summary: { unlockedCount: 0 },
      metrics: [],
      hasAchievements: false,
      scanStatus: "no-achievements",
      playtimeForeverMinutes: 40,
      lastPlayedAt: 200,
    },
    {
      providerId: "steam",
      gameId: "failed",
      title: "Failed Scan",
      status: "locked",
      summary: { unlockedCount: 0, totalCount: 7 },
      metrics: [],
      hasAchievements: false,
      scanStatus: "failed",
    },
  ] satisfies readonly NormalizedGame[];
  const snapshot = {
    providerId: "steam",
    games,
    summary: {
      playedCount: 3,
      unfinishedCount: 2,
      beatenCount: 2,
      masteredCount: 1,
    },
  } satisfies CompletionProgressSnapshot;

  assert.deepEqual(summarizeSteamGamesDashboard(snapshot), {
    trackedCount: 5,
    playedCount: 3,
    unfinishedCount: 2,
    skippedCount: 1,
    perfectedCount: 1,
    unlockedAchievements: 40,
    totalAchievements: 80,
    completionPercent: 50,
  });
  assert.deepEqual(games.filter((game) => matchesSteamGamesFilter(game, "played")).map((game) => game.gameId), [
    "perfect",
    "unfinished-played",
    "skipped",
  ]);
  assert.deepEqual(games.filter((game) => matchesSteamGamesFilter(game, "unfinished")).map((game) => game.gameId), [
    "unfinished-played",
    "unfinished-unplayed",
  ]);
  assert.deepEqual(games.filter((game) => matchesSteamGamesFilter(game, "beaten")).map((game) => game.gameId), [
    "skipped",
  ]);
  assert.deepEqual(games.filter((game) => matchesSteamGamesFilter(game, "mastered")).map((game) => game.gameId), [
    "perfect",
  ]);
  assert.deepEqual(
    selectSteamGames({ games, filter: "all", query: "game", sort: "completion" }).map((game) => game.gameId),
    ["perfect", "skipped"],
  );
  assert.deepEqual(
    selectSteamGames({ games, filter: "all", query: "", sort: "recent" }).map((game) => game.gameId),
    ["unfinished-played", "skipped", "perfect", "failed", "unfinished-unplayed"],
  );
});

test("Steam activity insights rank timestamped unlock history and compare real 30-day windows", () => {
  const now = new Date(2026, 8, 25, 12).getTime();
  const entries = [
    createUnlock("1", "Halls of Torment", new Date(2026, 8, 22, 10).getTime()),
    createUnlock("1", "Halls of Torment", new Date(2026, 8, 23, 10).getTime()),
    createUnlock("1", "Halls of Torment", new Date(2026, 8, 24, 10).getTime()),
    createUnlock("1", "Halls of Torment", new Date(2026, 8, 25, 10).getTime()),
    createUnlock("2", "Balatro", new Date(2026, 8, 24, 11).getTime()),
    createUnlock("2", "Balatro", new Date(2026, 7, 20, 11).getTime()),
    createUnlock("3", "Undated history", undefined),
  ];

  const stats = buildSteamActivityStats(entries, now);
  const busiestLocalDay = new Date(2026, 8, 24, 12);
  const busiestDayKey = Date.UTC(busiestLocalDay.getFullYear(), busiestLocalDay.getMonth(), busiestLocalDay.getDate());

  assert.equal(stats.gameCount, 3);
  assert.equal(stats.thisMonthCount, 5);
  assert.equal(stats.currentStreak, 4);
  assert.equal(stats.longestStreak, 4);
  assert.equal(buildRecentActivityTrend(stats.dayCounts, "30d", now).total, 5);
  assert.match(stats.bestMonth.value, /2026/u);
  assert.equal(stats.bestMonth.detail, "5 unlocks");
  assert.equal(stats.mostActiveDay.detail, "2 unlocks");
  assert.equal(stats.dayCounts.get(busiestDayKey), 2);
});

test("shared loading mark keeps the provider icon while busy", async () => {
  const source = await readFile(new URL("../src/platform/decky/decky-loading-brand.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /import infoIconUrl from "\.\/assets\/info\.svg"/u);
  assert.match(source, /const providerIconUrl = knownProvider === "steam"\s*\? steamIconUrl/u);
  assert.match(source, /knownProvider === "retroachievements"\s*\? retroAchievementsIconUrl/u);
});

test("update notifications open Plugin Settings directly on Updates", async () => {
  const [indexSource, navigationSource] = await Promise.all([
    readFile(new URL("../src/index.tsx", import.meta.url), "utf8"),
    readFile(new URL("../src/platform/decky/decky-navigation.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(indexSource, /initializeDeckyUpdateSystem\(openDeckyUpdatesFromNotification\)/u);
  assert.match(
    navigationSource,
    /export function openDeckyUpdatesFromNotification\(\): void \{\s*openDeckyPluginSettingsModal\(\{ initialSection: "updates" \}\);/u,
  );
});
