import type { NormalizedAchievement } from "@core/domain";
import type { RetroAchievementsAchievementMode } from "@core/settings";

import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
export type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";

// Steam renders this in the same image slot as an earned trophy. Keep it local
// so hidden rows can use it in both the library and the in-game Steam menu.
const hiddenAchievementSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="64" height="64">'
  + '<defs><pattern id="s" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="#fff" fill-opacity=".1"/></pattern></defs>'
  + '<rect width="40" height="40" rx="3" fill="#1b2430"/><rect width="40" height="40" rx="3" fill="url(#s)"/>'
  + '<g transform="translate(8 8)" fill="none" stroke="#e6ecf5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/>'
  + '<path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/>'
  + '<path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/>'
  + '<path d="m2 2 20 20"/></g></svg>';
export const NATIVE_HIDDEN_ACHIEVEMENT_ICON = `data:image/svg+xml,${encodeURIComponent(hiddenAchievementSvg)}`;

/** Use RA's own locked artwork only for canonical badge URLs. */
export function nativeRetroAchievementsBadgeImage(url: string, unlocked: boolean): string {
  return url.replace(/^(https:\/\/(?:i|media)\.retroachievements\.org\/Badge\/\d+)(?:_lock)?\.png$/iu,
    (_match, badge: string) => `${badge}${unlocked ? "" : "_lock"}.png`);
}

function metricNumber(achievement: NormalizedAchievement, key: string): number | undefined {
  const raw = achievement.metrics.find(metric => metric.key === key)?.value;
  if (raw === undefined || String(raw).trim() === "") return undefined;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function globalPercentage(
  achievement: NormalizedAchievement,
  mode: RetroAchievementsAchievementMode,
  totalPlayers: number | undefined,
): number | undefined {
  if (totalPlayers === undefined || !Number.isFinite(totalPlayers) || totalPlayers <= 0) {
    return undefined;
  }

  const key = mode === "hardcore"
    ? "hardcore-unlocked-count"
    : mode === "softcore"
      ? "softcore-unlocked-count"
      : "unlocked-count";
  const unlocks = metricNumber(achievement, key);
  return unlocks === undefined ? undefined : Math.min(100, Math.max(0, (unlocks / totalPlayers) * 100));
}

export function toNativeSteamAchievement(
  achievement: NormalizedAchievement,
  mode: RetroAchievementsAchievementMode,
  totalPlayers?: number,
): NativeSteamAchievement {
  const rate = globalPercentage(achievement, mode, totalPlayers);
  return {
    strID: `ra:${achievement.achievementId}`,
    strName: achievement.title,
    strDescription: achievement.description ?? "",
    strImage: nativeRetroAchievementsBadgeImage(achievement.badgeImageUrl ?? "", achievement.isUnlocked),
    bAchieved: achievement.isUnlocked,
    // The RA game-progress response does not supply a per-achievement hidden flag.
    bHidden: false,
    rtUnlocked: achievement.isUnlocked && achievement.unlockedAt !== undefined
      ? Math.floor(achievement.unlockedAt / 1000)
      : 0,
    flMinProgress: 0,
    flCurrentProgress: achievement.isUnlocked ? 1 : 0,
    flMaxProgress: 1,
    ...(rate === undefined ? {} : { flAchieved: rate }),
  };
}

export function toNativeSteamAchievements(
  achievements: readonly NormalizedAchievement[],
  mode: RetroAchievementsAchievementMode,
  totalPlayers?: number,
): NativeSteamAchievements {
  const rows = achievements.map((achievement) =>
    toNativeSteamAchievement(achievement, mode, totalPlayers));
  const unlocked = rows.filter((achievement) => achievement.bAchieved);
  return {
    nAchieved: unlocked.length,
    nTotal: rows.length,
    vecHighlight: unlocked,
    vecAchievedHidden: [],
    vecUnachieved: rows.filter((achievement) => !achievement.bAchieved),
  };
}
