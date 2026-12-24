import type { GameCommunityMaster, GameCommunityStats } from "@core/domain";
import type {
  RawRetroAchievementsAchievementDistributionResponse,
  RawRetroAchievementsGameRankAndScoreEntry,
  RawRetroAchievementsGameProgressionResponse,
} from "./raw-types";

function readNonNegativeInteger(value: unknown): number | undefined {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(numeric) && numeric >= 0 ? Math.trunc(numeric) : undefined;
}

function readPositiveDuration(value: unknown, sampleCount: unknown): number | undefined {
  const duration = readNonNegativeInteger(value);
  const samples = readNonNegativeInteger(sampleCount);
  return duration !== undefined && duration > 0 && samples !== undefined && samples > 0 ? duration : undefined;
}

function readText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function readUtcTimestamp(value: unknown): string | undefined {
  const text = readText(value);
  if (text === undefined) return undefined;
  const timestamp = Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(text)
    ? `${text.replace(" ", "T")}Z`
    : text);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

/** Normalizes the official newest-first latest-masters response into display-safe rows. */
export function normalizeRetroAchievementsLatestMasters(args: {
  readonly entries: readonly RawRetroAchievementsGameRankAndScoreEntry[] | undefined;
  readonly masteredPlayers: number | undefined;
  readonly avatarUrlByUserIdentifier?: ReadonlyMap<string, string>;
}): readonly GameCommunityMaster[] {
  const masteredPlayers = readNonNegativeInteger(args.masteredPlayers);
  return (args.entries ?? []).flatMap((entry, index): readonly GameCommunityMaster[] => {
    const username = readText(entry.User ?? entry.user);
    const userUlid = readText(entry.ULID ?? entry.ulid);
    const masteredAt = readUtcTimestamp(entry.LastAward ?? entry.lastAward);
    if (username === undefined || masteredAt === undefined) return [];
    const avatarUrl = (userUlid === undefined ? undefined : args.avatarUrlByUserIdentifier?.get(userUlid))
      ?? args.avatarUrlByUserIdentifier?.get(username);
    const rank = masteredPlayers !== undefined && masteredPlayers > index
      ? masteredPlayers - index
      : undefined;
    return [{
      ...(rank !== undefined ? { rank } : {}),
      username,
      ...(userUlid !== undefined ? { userUlid } : {}),
      ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      masteredAt,
    }];
  });
}

// Both callers request h=1, f=3. Each bucket is a disjoint count of players
// with exactly that many Hardcore unlocks. A missing bucket is not a zero.
function countHardcorePlayers(
  distribution: RawRetroAchievementsAchievementDistributionResponse | undefined,
  achievementCount: number | undefined,
): number | undefined {
  if (!distribution || !achievementCount || !Number.isSafeInteger(achievementCount) || achievementCount < 1
    || achievementCount > Object.keys(distribution).length) return undefined;
  let players = 0;
  for (let i = 1; i <= achievementCount; i++) {
    const value = distribution[String(i)];
    const count = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : value;
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) return undefined;
    players += count;
  }
  return Number.isSafeInteger(players) ? players : undefined;
}

/** Keep all-player statistics separate from the game page's mode-specific rates. */
export function normalizeRetroAchievementsGameCommunityStats(args: {
  readonly totalAchievementCount: number | undefined;
  readonly totalPlayers: number | undefined;
  readonly distribution: RawRetroAchievementsAchievementDistributionResponse | undefined;
  readonly progression: RawRetroAchievementsGameProgressionResponse | undefined;
  readonly latestMasters?: readonly GameCommunityMaster[];
  readonly previous?: GameCommunityStats;
}): GameCommunityStats | undefined {
  const achievementCount = readNonNegativeInteger(args.progression?.NumAchievements ?? args.progression?.numAchievements)
    ?? args.totalAchievementCount;
  const hardcorePlayers = countHardcorePlayers(args.distribution, achievementCount);
  const masteredPlayers =
    achievementCount !== undefined && achievementCount > 0
      ? readNonNegativeInteger(args.distribution?.[String(achievementCount)])
      : undefined;
  const progressionPlayers = readNonNegativeInteger(
    args.progression?.NumDistinctPlayers ?? args.progression?.numDistinctPlayers,
  );
  const totalPlayers = progressionPlayers ?? args.totalPlayers;
  const masteryPercent =
    totalPlayers !== undefined && totalPlayers > 0 && masteredPlayers !== undefined
      ? Math.max(0, Math.min(100, (masteredPlayers / totalPlayers) * 100))
      : undefined;
  const medianBeatSeconds = readPositiveDuration(
    args.progression?.MedianTimeToBeatHardcore ?? args.progression?.medianTimeToBeatHardcore,
    args.progression?.TimesUsedInHardcoreBeatMedian ?? args.progression?.timesUsedInHardcoreBeatMedian,
  );
  const beatenSamples = readNonNegativeInteger(
    args.progression?.TimesUsedInBeatMedian ?? args.progression?.timesUsedInBeatMedian,
  );
  const beatenHardcoreSamples = readNonNegativeInteger(
    args.progression?.TimesUsedInHardcoreBeatMedian ?? args.progression?.timesUsedInHardcoreBeatMedian,
  );
  const medianBeatSoftcoreSeconds = readPositiveDuration(
    args.progression?.MedianTimeToBeat ?? args.progression?.medianTimeToBeat,
    beatenSamples,
  );
  const completedSamples = readNonNegativeInteger(
    args.progression?.TimesUsedInCompletionMedian ?? args.progression?.timesUsedInCompletionMedian,
  );
  const masteredSamples = readNonNegativeInteger(
    args.progression?.TimesUsedInMasteryMedian ?? args.progression?.timesUsedInMasteryMedian,
  );
  const medianCompletionSeconds = readPositiveDuration(
    args.progression?.MedianTimeToComplete ?? args.progression?.medianTimeToComplete,
    completedSamples,
  );
  const medianMasterySeconds = readPositiveDuration(
    args.progression?.MedianTimeToMaster ?? args.progression?.medianTimeToMaster,
    args.progression?.TimesUsedInMasteryMedian ?? args.progression?.timesUsedInMasteryMedian,
  );

  if (
    totalPlayers === undefined && hardcorePlayers === undefined && masteredPlayers === undefined && medianBeatSeconds === undefined &&
    medianMasterySeconds === undefined && medianBeatSoftcoreSeconds === undefined &&
    medianCompletionSeconds === undefined && beatenSamples === undefined && beatenHardcoreSamples === undefined &&
    completedSamples === undefined && masteredSamples === undefined && (args.latestMasters?.length ?? 0) === 0
  ) {
    return args.previous;
  }

  const retained = { ...args.previous };
  if (args.distribution !== undefined) delete retained.hardcorePlayers;
  const progression = args.progression as Record<string, unknown> | undefined;
  for (const [field, durationKey, sampleKey] of [
    ["medianBeatSeconds", "MedianTimeToBeatHardcore", "TimesUsedInHardcoreBeatMedian"],
    ["medianBeatSoftcoreSeconds", "MedianTimeToBeat", "TimesUsedInBeatMedian"],
    ["medianCompletionSeconds", "MedianTimeToComplete", "TimesUsedInCompletionMedian"],
    ["medianMasterySeconds", "MedianTimeToMaster", "TimesUsedInMasteryMedian"],
  ] as const) {
    const lower = (key: string) => key[0]!.toLowerCase() + key.slice(1);
    const has = (key: string) => progression !== undefined && (key in progression || lower(key) in progression);
    const value = (key: string) => progression?.[key] ?? progression?.[lower(key)];
    if ((has(sampleKey) && !(Number(value(sampleKey)) > 0)) ||
        (has(durationKey) && !(Number(value(durationKey)) > 0))) delete retained[field];
  }
  if (args.latestMasters !== undefined) delete retained.latestMasters;
  return {
    ...retained,
    ...(totalPlayers !== undefined ? { totalPlayers } : {}),
    ...(hardcorePlayers !== undefined ? { hardcorePlayers } : {}),
    ...(masteredPlayers !== undefined ? { masteredPlayers } : {}),
    ...(masteryPercent !== undefined ? { masteryPercent } : {}),
    ...(medianBeatSeconds !== undefined ? { medianBeatSeconds } : {}),
    ...(medianBeatSoftcoreSeconds !== undefined ? { medianBeatSoftcoreSeconds } : {}),
    ...(beatenSamples !== undefined ? { beatenSamples } : {}),
    ...(beatenHardcoreSamples !== undefined ? { beatenHardcoreSamples } : {}),
    ...(completedSamples !== undefined ? { completedSamples } : {}),
    ...(masteredSamples !== undefined ? { masteredSamples } : {}),
    ...(medianCompletionSeconds !== undefined ? { medianCompletionSeconds } : {}),
    ...(medianMasterySeconds !== undefined ? { medianMasterySeconds } : {}),
    ...(args.latestMasters !== undefined && args.latestMasters.length > 0
      ? { latestMasters: args.latestMasters }
      : {}),
  };
}
