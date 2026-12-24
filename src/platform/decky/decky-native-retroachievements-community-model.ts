import type { GameCommunityMaster, GameCommunityStats, NormalizedAchievement } from "@core/domain";
import type { RetroAchievementsAchievementMode } from "@core/settings";

export type NativeRetroAchievementsCommunityMilestone = "unlocked" | "beaten" | "completed" | "mastered";

export interface NativeRetroAchievementsCommunityRow {
  readonly id: NativeRetroAchievementsCommunityMilestone;
  readonly label: string;
  readonly playerCount?: number;
  readonly playerPercent?: number;
  readonly medianSeconds?: number;
  readonly insufficientSamples?: boolean;
}

export interface NativeRetroAchievementsCommunityModel {
  readonly modeLabel: "Casual" | "Hardcore";
  readonly rows: readonly NativeRetroAchievementsCommunityRow[];
  readonly achievementsAvailableSince?: string;
}

export interface NativeRetroAchievementsCommunityModels {
  readonly casual?: NativeRetroAchievementsCommunityModel;
  readonly hardcore?: NativeRetroAchievementsCommunityModel;
  readonly latestMasters: readonly GameCommunityMaster[];
}

function finiteNonNegative(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function finitePositive(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;
}

function modePlayers(stats: GameCommunityStats, hardcore: boolean): number | undefined {
  const all = finiteNonNegative(stats.totalPlayers);
  const count = finiteNonNegative(stats.hardcorePlayers);
  if (count === undefined || (all !== undefined && count > all)) return undefined;
  if (hardcore) return count;
  return all === undefined ? undefined : all - count;
}

function timingRow(
  id: Exclude<NativeRetroAchievementsCommunityMilestone, "unlocked">,
  label: string,
  count: number | undefined,
  total: number | undefined,
  seconds: number | undefined,
  samples: number | undefined,
): NativeRetroAchievementsCommunityRow | undefined {
  const playerCount = finiteNonNegative(count);
  const insufficientSamples = samples !== undefined && samples < 5;
  const medianSeconds = insufficientSamples ? undefined : finitePositive(seconds);
  if (playerCount === undefined && medianSeconds === undefined) return undefined;
  return {
    id, label,
    ...(playerCount !== undefined ? { playerCount } : {}),
    ...(playerCount !== undefined && playerCount > 0 && total !== undefined && playerCount < total
      ? { playerPercent: (playerCount / total) * 100 } : {}),
    ...(insufficientSamples ? { insufficientSamples: true } : {}),
    ...(medianSeconds !== undefined ? { medianSeconds } : {}),
  };
}

/** Earliest authoritative RA achievement creation date, kept as a calendar date. */
export function getRetroAchievementsAvailabilityDate(
  achievements: readonly NormalizedAchievement[],
): string | undefined {
  const dates = achievements.flatMap((achievement) => achievement.metrics
    .filter((metric) => metric.key === "date-created")
    .map((metric) => metric.value.match(/^(\d{4}-\d{2}-\d{2})/u)?.[1])
    .filter((value): value is string => value !== undefined));
  dates.sort((left, right) => left.localeCompare(right));
  return dates[0];
}

/** Maps RA's game-progression medians and distribution into the native Community recipe. */
export function buildNativeRetroAchievementsCommunityModel(args: {
  readonly stats: GameCommunityStats | undefined;
  readonly mode: Extract<RetroAchievementsAchievementMode, "softcore" | "hardcore">;
  readonly achievementsAvailableSince?: string;
}): NativeRetroAchievementsCommunityModel | undefined {
  const stats = args.stats;
  if (stats === undefined) return undefined;

  const hardcore = args.mode !== "softcore";
  const totalPlayers = modePlayers(stats, hardcore);
  const rows: NativeRetroAchievementsCommunityRow[] = [];
  if (totalPlayers !== undefined) {
    rows.push({ id: "unlocked", label: "Unlocked an achievement", playerCount: totalPlayers });
  }

  // RA stores separate Casual-only and Hardcore playtime counts for each milestone.
  const beats = hardcore ? stats.beatenHardcoreSamples : stats.beatenSamples;
  const beaten = timingRow("beaten", "Beat the game", beats, totalPlayers,
    hardcore ? stats.medianBeatSeconds : stats.medianBeatSoftcoreSeconds, beats);
  if (beaten) rows.push(beaten);

  const final = hardcore
    ? timingRow("mastered", "Mastered", stats.masteredSamples ?? stats.masteredPlayers, totalPlayers,
      stats.medianMasterySeconds, stats.masteredSamples)
    : timingRow("completed", "Completed", stats.completedSamples, totalPlayers,
      stats.medianCompletionSeconds, stats.completedSamples);
  if (final) rows.push(final);

  if (rows.length === 0) return undefined;
  return {
    modeLabel: hardcore ? "Hardcore" : "Casual",
    rows,
    ...(args.achievementsAvailableSince !== undefined
      ? { achievementsAvailableSince: args.achievementsAvailableSince }
      : {}),
  };
}

/** Builds both independently sourced RA Community modes, regardless of the saved profile filter. */
export function buildNativeRetroAchievementsCommunityModels(args: {
  readonly stats: GameCommunityStats | undefined;
  readonly achievementsAvailableSince?: string;
}): NativeRetroAchievementsCommunityModels | undefined {
  const shared = {
    stats: args.stats,
    ...(args.achievementsAvailableSince !== undefined
      ? { achievementsAvailableSince: args.achievementsAvailableSince }
      : {}),
  };
  const casual = buildNativeRetroAchievementsCommunityModel({ ...shared, mode: "softcore" });
  const hardcore = buildNativeRetroAchievementsCommunityModel({ ...shared, mode: "hardcore" });
  const latestMasters = args.stats?.latestMasters ?? [];
  if (casual === undefined && hardcore === undefined && latestMasters.length === 0) return undefined;
  return {
    ...(casual !== undefined ? { casual } : {}),
    ...(hardcore !== undefined ? { hardcore } : {}),
    latestMasters,
  };
}
