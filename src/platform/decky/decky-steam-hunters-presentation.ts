import type { SteamHuntersApp } from "../../providers/steamhunters";
import { buildCommunitySummary } from "./decky-steam-hunters-view-model";
import { formatNativeSteamNumber, nativeSteamText, readNativeSteamLocale, type NativeSteamLocale } from "./native-localization";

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

export function steamHuntersRows(app: SteamHuntersApp | undefined, includePlayers: boolean, locale = readNativeSteamLocale()) {
  const rows: [string, string][] = [];
  if (!app || app.achievementCount === 0) return rows;
  const stats = buildCommunitySummary(app);
  if (!stats) return rows;
  for (const [label, minutes] of [["shMedian100", stats.medianCompletionMinutes], ["shFastest100", stats.fastestCompletionMinutes]] as const) {
    if (minutes !== undefined && Number.isFinite(minutes) && minutes > 0) {
      rows.push([nativeSteamText(label, undefined, locale), formatSteamHuntersCompletionDuration(minutes, locale)]);
    }
  }
  if (includePlayers) {
    for (const [label, count] of [["gameInfoPlayers", stats.totalPlayers], ["shPlayersPerfected", stats.perfectedPlayers]] as const) {
      if (count !== undefined && Number.isSafeInteger(count) && count >= 0) {
        rows.push([nativeSteamText(label, undefined, locale), formatNativeSteamNumber(count, locale)]);
      }
    }
  }
  return rows;
}
