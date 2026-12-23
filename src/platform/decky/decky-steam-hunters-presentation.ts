import type { SteamHuntersApp, SteamHuntersGameData } from "../../providers/steamhunters";
import { buildCommunitySummary } from "./decky-steam-hunters-view-model";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText, readNativeSteamLocale, type NativeSteamLocale } from "./native-localization";

/** Keeps SteamHunters rates compact and distinct from Steam global percentages. */
export function formatSteamHuntersPercentage(value: number): string {
  return `${Number(value.toFixed(1))}%`;
}

/** The public achievement feed exposes a rate, while the app feed exposes the player base. */
export function formatSteamHuntersPlayersUnlocked(localPercentage: number | undefined, playersPlayed: number | undefined): string {
  if (localPercentage === undefined || playersPlayed === undefined || playersPlayed <= 0) return "—";
  const estimatedUnlocked = Math.round(playersPlayed * localPercentage / 100);
  return `${estimatedUnlocked.toLocaleString()} / ${playersPlayed.toLocaleString()}`;
}

/** SteamHunters app completion-time fields are expressed in whole minutes. */
export function formatSteamHuntersCompletionDuration(minutes: number, locale: NativeSteamLocale = "en"): string {
  const totalMinutes = Math.max(0, Math.trunc(minutes));
  const hours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;
  const mins = nativeSteamText("durationMinutes", { count: remainingMinutes }, locale);
  return hours > 0 ? nativeSteamText("durationHours", { count: hours }, locale) + " " + mins : mins;
}

/** Use one median-length completion as a baseline, then add the player's
 * observed minutes and fraction completed. This tempers early unlocks and
 * still produces a positive estimate after a player passes the median. */
export function estimateSteamMinutesLeft(app: SteamHuntersApp | undefined, played: number | undefined,
  unlocked: number | undefined, total: number | undefined): number | undefined {
  const median = app?.medianCompletionTime;
  if (!app || !median || !Number.isSafeInteger(median) || median <= 0
    || (app.unobtainableAchievementCount ?? 0) > 0 || app.playersPerfectedCount === 0
    || !played || !Number.isSafeInteger(played) || played < 0
    || !total || !Number.isSafeInteger(total) || total !== app.achievementCount
    || !unlocked || !Number.isSafeInteger(unlocked) || unlocked < 0 || unlocked >= total) return undefined;
  const fraction = unlocked / total;
  const remaining = (median + played) * (1 - fraction) / (1 + fraction);
  // Avoid implying minute-level precision for long games.
  const step = remaining >= 600 ? 60 : remaining >= 60 ? 15 : remaining >= 10 ? 5 : 1;
  return Math.max(1, Math.round(remaining / step) * step);
}

export function steamHuntersRows(app: SteamHuntersApp | undefined, includePlayers: boolean,
  locale = readNativeSteamLocale(), remainingMinutes?: number) {
  const rows: [string, string][] = [];
  if (!app || app.achievementCount === 0) return rows;
  const stats = buildCommunitySummary(app);
  if (!stats) return rows;
  for (const [label, minutes] of [["shMedian100", stats.medianCompletionMinutes], ["shFastest100", stats.fastestCompletionMinutes]] as const) {
    if (minutes !== undefined && Number.isFinite(minutes) && minutes > 0) {
      rows.push([nativeSteamText(label, undefined, locale), formatSteamHuntersCompletionDuration(minutes, locale)]);
    }
  }
  if (remainingMinutes !== undefined) {
    const duration = remainingMinutes % 60 === 0
      ? nativeSteamText("durationHours", { count: remainingMinutes / 60 }, locale)
      : formatSteamHuntersCompletionDuration(remainingMinutes, locale);
    rows.push([nativeSteamText("shTimeLeft", undefined, locale), "≈ " + duration]);
  }
  if (includePlayers) {
    const { totalPlayers, perfectedPlayers } = stats;
    if (remainingMinutes !== undefined && totalPlayers && perfectedPlayers
      && Number.isSafeInteger(totalPlayers) && Number.isSafeInteger(perfectedPlayers)
      && perfectedPlayers > 0 && perfectedPlayers <= totalPlayers) {
      rows.push([nativeSteamText("shPlayersPerfected", undefined, locale),
        formatNativeSteamNumber(perfectedPlayers, locale) + " / " + formatNativeSteamNumber(totalPlayers, locale)]);
      return rows;
    }
    for (const [label, count] of [["gameInfoPlayers", stats.totalPlayers], ["shPlayersPerfected", stats.perfectedPlayers]] as const) {
      if (count !== undefined && Number.isSafeInteger(count) && count >= 0) {
        rows.push([nativeSteamText(label, undefined, locale), formatNativeSteamNumber(count, locale)]);
      }
    }
  }
  return rows;
}

/** Estimate this game's points from the viewer's unlocks and current SH values.
 * Never match by translated names or mix partial sets with complete totals. */
export function steamHuntersPersonalRows(game: SteamHuntersGameData, response: unknown, locale = readNativeSteamLocale()) {
  const rows: [string, string][] = [];
  const own = response as { result?: number; data?: { rgAchievements?: { strID: string; bAchieved: boolean }[] } } | undefined;
  const list = own?.data?.rgAchievements;
  if (own?.result !== 1 || !Array.isArray(list) || !list.length || game.achievementsAvailable === false
    || game.achievements.length !== list.length
    || (game.app.achievementCount !== undefined && game.app.achievementCount !== list.length)) return rows;

  const values = new Map(game.achievements.map(a => [a.apiName, a]));
  let earned = 0, total = 0, rare = 0, rarest = 100;
  let pointsKnown = true, ratesKnown = true, hasUnlocks = false;
  for (const row of list) {
    const match = values.get(row?.strID);
    if (!match || !row.strID || typeof row.bAchieved !== "boolean") return [];
    values.delete(row.strID);
    const { points, localPercentage } = match;
    if (points === undefined || !Number.isFinite(points) || points < 0) pointsKnown = false;
    else {
      total += points;
      if (row.bAchieved) earned += points;
    }
    if (!row.bAchieved) continue;
    hasUnlocks = true;
    if (localPercentage === undefined || !Number.isFinite(localPercentage) || localPercentage < 0 || localPercentage > 100) {
      ratesKnown = false;
    } else {
      rarest = Math.min(rarest, localPercentage);
      if (localPercentage < 10) rare++;
    }
  }
  const label = (key: "points" | "shRareEarned" | "shRarestEarned") => nativeSteamText(key, undefined, locale);
  if (pointsKnown && total > 0) {
    rows.push([label("points"), formatNativeSteamNumber(earned, locale) + " / " + formatNativeSteamNumber(total, locale)]);
  }
  if (ratesKnown && hasUnlocks) {
    rows.push([label("shRareEarned"), formatNativeSteamNumber(rare, locale)]);
    rows.push([label("shRarestEarned"), formatNativeSteamPercent(rarest / 100, locale)]);
  }
  return rows;
}
