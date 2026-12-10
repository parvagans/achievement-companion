import type { RecentUnlock, RecentlyPlayedGame } from "@core/domain";
import { getLocalActivityCalendarDayTimestamp } from "./decky-activity-calendar-model";
import { formatQamDuration, nativeSteamText, type NativeSteamLocale } from "./native-localization";

export function formatCompactActivityDate(day: number, locale?: NativeSteamLocale): string {
  return new Date(day).toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatCompactActivityRange(weeks: number, localized: boolean): string {
  return localized ? nativeSteamText("qamStatsLastPeriod", { period: formatQamDuration(weeks, "week") }) : `Last ${weeks} weeks`;
}

export function formatCompactActivityWeekdays(locale?: NativeSteamLocale): readonly string[] {
  if (locale === undefined) return ["M", "T", "W", "T", "F", "S", "S"];
  const weekdays = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  return Array.from({ length: 7 }, (_, index) => weekdays.format(Date.UTC(2024, 0, index + 1)));
}

export function filterCompactActivityEntriesForDay(
  entries: readonly RecentUnlock[],
  day: number,
): readonly RecentUnlock[] {
  return entries.filter((entry) => {
    const timestamp = entry.unlockedAt ?? entry.achievement.unlockedAt;
    return timestamp !== undefined && Number.isFinite(timestamp)
      && getLocalActivityCalendarDayTimestamp(timestamp) === day;
  });
}

export interface CompactActivityGame {
  readonly game: RecentlyPlayedGame;
  readonly unlockCount: number;
}

/** Groups the selected day's real unlocks into the game rows shown beside activity details. */
export function buildCompactActivityGamesForDay(
  entries: readonly RecentUnlock[],
  knownGames: readonly RecentlyPlayedGame[],
): readonly CompactActivityGame[] {
  const knownById = new Map(knownGames.map((game) => [game.gameId, game]));
  const games = new Map<string, CompactActivityGame>();
  for (const entry of entries) {
    const existing = games.get(entry.game.gameId);
    if (existing !== undefined) {
      games.set(entry.game.gameId, { ...existing, unlockCount: existing.unlockCount + 1 });
      continue;
    }
    const known = knownById.get(entry.game.gameId);
    games.set(entry.game.gameId, {
      unlockCount: 1,
      game: known ?? {
        providerId: entry.game.providerId,
        gameId: entry.game.gameId,
        title: entry.game.title,
        ...(entry.game.coverImageUrl !== undefined ? { coverImageUrl: entry.game.coverImageUrl } : {}),
        ...(entry.game.platformLabel !== undefined ? { platformLabel: entry.game.platformLabel } : {}),
        summary: { unlockedCount: 1 },
      },
    });
  }
  return [...games.values()];
}
