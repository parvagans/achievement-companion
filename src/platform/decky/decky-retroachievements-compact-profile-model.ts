import type {
  DashboardSnapshot,
  NormalizedMetric,
  ProgressSummary,
  RecentUnlock,
  RecentlyPlayedGame,
} from "@core/domain";
import { getRecentUnlockIdentity } from "./decky-recent-achievement-history-selection";
import type { RetroAchievementsAchievementMode } from "@core/settings";
import { getRetroAchievementsModeGameProgress } from "./decky-retroachievements-mode-progress";
import { formatNativeSteamNumber, nativeSteamText, type NativeSteamLocale } from "./native-localization";

type RetroAchievementsProfile = DashboardSnapshot["profile"];

export interface RetroAchievementsOverviewMetric {
  readonly key: "hardcore-points" | "softcore-points" | "retro-points" | "ratio";
  readonly label: string;
  readonly value: string;
  readonly detail?: string;
  readonly mode?: "hardcore" | "softcore";
}

function findMetric(metrics: readonly NormalizedMetric[], ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = metrics.find((metric) => metric.key === key || metric.label === key)?.value;
    if (value !== undefined && value.trim().length > 0) return value;
  }
  return undefined;
}

function formatNumeric(value: string | undefined, locale?: NativeSteamLocale): string | undefined {
  if (value === undefined) return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? (locale === undefined ? numeric.toLocaleString() : formatNativeSteamNumber(numeric, locale)) : value;
}

function formatCount(value: number | undefined, locale?: NativeSteamLocale): string | undefined {
  if (value === undefined || !Number.isFinite(value)) return undefined;
  const count = Math.max(0, Math.trunc(value));
  return locale === undefined ? count.toLocaleString() : formatNativeSteamNumber(count, locale);
}

// Calendar imports can lag the dashboard. Keep both award modes and prefer
// fresh metadata when the same event appears in both responses.
export function mergeRetroAchievementsActivity(
  recent: readonly RecentUnlock[],
  calendar: readonly RecentUnlock[] | undefined,
): readonly RecentUnlock[] {
  if (!calendar?.length || calendar === recent) return recent;
  if (!recent.length) return calendar;
  const live = new Set(recent.map(getRecentUnlockIdentity));
  return [...recent, ...calendar.filter(entry => !live.has(getRecentUnlockIdentity(entry)))];
}

export function sortRetroAchievementsUnlocksNewestFirst(
  entries: readonly RecentUnlock[],
): readonly RecentUnlock[] {
  return entries.slice().sort(
    (left, right) => (right.unlockedAt ?? right.achievement.unlockedAt ?? 0)
      - (left.unlockedAt ?? left.achievement.unlockedAt ?? 0),
  );
}

export function getRetroAchievementsProfileOverviewMetrics(
  profile: RetroAchievementsProfile,
  preference: RetroAchievementsAchievementMode,
  locale?: NativeSteamLocale,
): readonly RetroAchievementsOverviewMetric[] {
  const metrics: RetroAchievementsOverviewMetric[] = [];
  const modes: readonly ("hardcore" | "softcore")[] = preference === "both"
    ? ["hardcore", "softcore"]
    : [preference];

  for (const mode of modes) {
    const points = mode === "hardcore"
      ? findMetric(profile.metrics, "total-points", "Points")
      : findMetric(profile.metrics, "softcore-points", "Softcore");
    const unlockedCount = mode === "hardcore"
      ? formatCount(profile.hardcoreUnlockedCount, locale)
      : formatCount(profile.softcoreUnlockedCount, locale);
    const value = formatNumeric(points, locale);
    if (value === undefined) continue;
    metrics.push({
      key: mode === "hardcore" ? "hardcore-points" : "softcore-points",
      label: locale === undefined
        ? mode === "hardcore" ? "Hardcore Points" : "Softcore Points"
        : nativeSteamText(mode === "hardcore" ? "qamStatsHardcorePoints" : "qamStatsSoftcorePoints", undefined, locale),
      value,
      ...(unlockedCount !== undefined ? { detail: locale === undefined
        ? `${unlockedCount} unlocked`
        : nativeSteamText("qamStatsUnlockedCount", { count: unlockedCount }, locale) } : {}),
      mode,
    });
  }

  const retroPoints = formatNumeric(findMetric(profile.metrics, "true-points", "True", "RetroPoints"), locale);
  const ratio = findMetric(profile.metrics, "retro-ratio", "RetroRatio", "Ratio");
  if (retroPoints !== undefined) {
    metrics.push({ key: "retro-points", label: "RetroPoints", value: retroPoints });
  }
  if (ratio !== undefined) {
    metrics.push({ key: "ratio", label: locale === undefined ? "Ratio" : nativeSteamText("qamStatsRatio", undefined, locale),
      value: locale === undefined ? ratio : formatNumeric(ratio, locale) ?? ratio });
  }
  return metrics;
}

export function filterRetroAchievementsUnlocksByMode(
  entries: readonly RecentUnlock[],
  preference: RetroAchievementsAchievementMode,
): readonly RecentUnlock[] {
  if (preference === "both") return entries;
  return entries.filter((entry) => entry.achievement.unlockMode === preference);
}

export function getRetroAchievementsPlayedGameProgress(
  game: RecentlyPlayedGame,
  preference: RetroAchievementsAchievementMode,
): ProgressSummary | undefined {
  return getRetroAchievementsModeGameProgress(game, preference);
}
