import { readSourceProvenance } from "./source-provenance";
import { createAccountScopedServices } from "./account-scoped-services";
﻿import type { CacheEntry, CacheStore, ResourceState } from "./cache";
import type {
  AchievementHistorySnapshot,
  CompletionProgressSnapshot,
  CompletionProgressSummary,
  DashboardSnapshot,
  GameDetailSnapshot,
  NormalizedGame,
  NormalizedMetric,
  NormalizedProfile,
  ProviderId,
  RecentlyPlayedGame,
  RecentUnlock,
  RelatedGameSummary,
} from "./domain";
import type { DashboardRefreshProgressEvent } from "./services";
import type { AppError } from "./errors";
import {
  CACHE_VERSION,
  createProviderActivityCalendarCacheKey,
  createProviderAchievementHistoryCacheKey,
  createProviderCompletionProgressCacheKey,
  createProviderDashboardCacheKey,
  createProviderGameDetailCacheKey,
  createProviderRelatedGamesCacheKey,
  createProviderRelatedGamesCachePrefix,
} from "./cache-keys";
import type { AchievementProvider, ProviderRegistry } from "./ports";
import type { PlatformServices } from "./platform";
import type { AppServices } from "./services";
import { redactFrontendLogText } from "./redaction";
import { DASHBOARD_RECENTLY_PLAYED_LIMIT } from "./provider-dashboard-preferences";

type ResourceCapability = "profileSummary" | "completionProgress" | "gameProgress" | "achievementHistory";
type ResourceLabel = "dashboard" | "activity calendar" | "achievement history" | "completion progress" | "game detail" | "related games";

export interface AppServiceBootstrapOptions {
  readonly providerRegistry: ProviderRegistry;
  readonly platform: PlatformServices;
  readonly cacheStore: CacheStore;
  readonly getProviderAccountRevision?: (providerId: ProviderId) => number;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
}

// Assumption: the compact dashboard only needs enough entries to cover the user-configurable maximum.
const DASHBOARD_RECENT_ACHIEVEMENT_LIMIT = 10;
// Covers eight complete Monday-aligned weeks, including the partial current week.
const DASHBOARD_ACTIVITY_CALENDAR_LOOKBACK_MS = 64 * 24 * 60 * 60 * 1000;
// Assumption: normalized dashboard snapshots stay fresh for 15 minutes in cache.
const DASHBOARD_CACHE_TTL_MS = 15 * 60 * 1000;
// Assumption: completion progress can use the same short-lived TTL as the dashboard snapshot.
const COMPLETION_PROGRESS_CACHE_TTL_MS = 15 * 60 * 1000;
// Assumption: game detail snapshots can use the same short-lived TTL.
const GAME_DETAIL_CACHE_TTL_MS = 15 * 60 * 1000;
// Related-game relationships are catalogue metadata and change far less often
// than account progress. Keep the discovered index long-lived; the provider
// refreshes progress independently whenever the page is opened.
const RELATED_GAMES_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Include a short overlap when extending RetroAchievements history. It covers
// awards posted near the previous request boundary without replaying all years.
const RETROACHIEVEMENTS_HISTORY_REFRESH_OVERLAP_SECONDS = 5 * 60;
const RETROACHIEVEMENTS_HISTORY_FULL_RECONCILIATION_MS = 7 * 24 * 60 * 60 * 1000;
const refreshQueuesByCache = new WeakMap<CacheStore, Map<ProviderId, Promise<void>>>();

function createErrorState<T>(error: AppError): ResourceState<T> {
  return {
    status: "error",
    error,
    isStale: false,
    isRefreshing: false,
  };
}

function createSuccessState<T>(data: T, lastUpdatedAt: number): ResourceState<T> {
  return {
    status: "success",
    data,
    lastUpdatedAt,
    isStale: false,
    isRefreshing: false,
  };
}

function createStateFromCache<T>(entry: CacheEntry<T>): ResourceState<T> {
  const isStale = entry.expiresAt <= Date.now();

  return {
    status: isStale ? "stale" : "success",
    data: entry.value,
    lastUpdatedAt: entry.storedAt,
    isStale,
    isRefreshing: false,
  };
}

function createCachedStateWithError<T>(
  state: ResourceState<T>,
  error: AppError,
): ResourceState<T> {
  return {
    ...state,
    error,
  };
}

async function runProviderRefreshExclusive<T>(
  providerId: ProviderId,
  task: () => Promise<T>,
  cacheStore: CacheStore,
): Promise<T> {
  let providerRefreshQueues = refreshQueuesByCache.get(cacheStore);
  if (providerRefreshQueues === undefined) {
    providerRefreshQueues = new Map();
    refreshQueuesByCache.set(cacheStore, providerRefreshQueues);
  }
  const previousQueue = providerRefreshQueues.get(providerId) ?? Promise.resolve();
  let releaseCurrentQueue: (() => void) | undefined;
  const currentQueue = new Promise<void>((resolve) => {
    releaseCurrentQueue = resolve;
  });

  providerRefreshQueues.set(providerId, previousQueue.then(() => currentQueue));

  await previousQueue;
  try {
    return await task();
  } finally {
    releaseCurrentQueue?.();
  }
}

function createUnsupportedError(
  providerId: ProviderId,
  resourceLabel: ResourceLabel,
  capability: ResourceCapability,
  platform: PlatformServices,
): AppError {
  const message =
    resourceLabel === "dashboard"
      ? "Dashboard data is not available for this provider yet."
      : resourceLabel === "activity calendar"
        ? "Activity calendar data is not available for this provider yet."
      : resourceLabel === "achievement history"
        ? "Achievement history data is not available for this provider yet."
      : resourceLabel === "completion progress"
        ? "Completion progress data is not available for this provider yet."
        : resourceLabel === "game detail"
          ? "Game detail data is not available for this provider yet."
          : "Related game data is not available for this provider yet.";

  return {
    kind: "unsupported",
    userMessage: message,
    retryable: false,
    providerId,
    capability,
    debugMessage: `${platform.info.appName} (${platform.info.platformId}) lacks ${capability} for ${providerId}`,
  };
}

function createCacheReadError(
  providerId: ProviderId,
  resourceLabel: ResourceLabel,
  platform: PlatformServices,
  cause: unknown,
): AppError {
  return {
    kind: "unknown",
    userMessage: `Unable to read cached ${resourceLabel} data right now.`,
    retryable: true,
    providerId,
    debugMessage: `${platform.info.platformId}:${providerId}:${resourceLabel} cache read failed`,
    cause,
  };
}

function logProviderRefreshFailure(
  providerId: ProviderId,
  resourceLabel: ResourceLabel,
  cause: unknown,
): void {
  const rawMessage =
    cause instanceof Error
      ? cause.message
      : typeof cause === "string"
        ? cause
        : undefined;
  const sanitizedMessage =
    rawMessage !== undefined ? redactFrontendLogText(rawMessage) : undefined;

  // Decky/CEF inspection path: keep this concise and credential-safe.
  console.warn("[Achievement Companion] provider refresh failed", {
    providerId,
    operation: resourceLabel,
    ...(sanitizedMessage !== undefined ? { message: sanitizedMessage } : {}),
  });
}

function createMissingConfigError(providerId: ProviderId): AppError {
  return {
    kind: "auth",
    userMessage: "Provider settings are missing. Set up this account to refresh dashboard data.",
    retryable: false,
    providerId,
  };
}

function createUnsupportedProviderError(
  providerId: ProviderId,
  platform: PlatformServices,
): AppError {
  return {
    kind: "unsupported",
    userMessage: "This provider is not available in the current shell.",
    retryable: false,
    providerId,
    debugMessage: `${platform.info.appName} (${platform.info.platformId}) does not have a registered provider for ${providerId}`,
  };
}

function isAppError(value: unknown): value is AppError {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    "userMessage" in value &&
    "retryable" in value
  );
}

function createRefreshError(
  resourceLabel: ResourceLabel,
  providerId: ProviderId,
  cause: unknown,
): AppError {
  logProviderRefreshFailure(providerId, resourceLabel, cause);

  if (isAppError(cause)) {
    return cause;
  }

  if (typeof cause === "object" && cause !== null && "statusCode" in cause && cause.statusCode === 429) {
    const retryAfterMs = "retryAfterMs" in cause && typeof cause.retryAfterMs === "number"
      ? cause.retryAfterMs
      : undefined;
    return {
      kind: "rate_limit",
      userMessage: "The provider is temporarily limiting requests. Please try again later.",
      retryable: true,
      providerId,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      debugMessage: "Provider returned HTTP 429.",
      cause,
    };
  }

  const resourceName =
    resourceLabel === "dashboard"
      ? "dashboard data"
      : resourceLabel === "activity calendar"
        ? "activity calendar data"
      : resourceLabel === "achievement history"
        ? "achievement history data"
      : resourceLabel === "completion progress"
        ? "completion progress data"
        : resourceLabel === "game detail"
          ? "game detail data"
          : "related game data";

  if (cause instanceof SyntaxError) {
    return {
      kind: "parse",
      userMessage: `The provider returned an unexpected response while refreshing ${resourceName}.`,
      retryable: true,
      providerId,
      source: `${resourceLabel} refresh`,
      debugMessage: cause.message,
      cause,
    };
  }

  if (cause instanceof Error) {
    const message = cause.message.toLowerCase();
    if (message.includes("fetch") || message.includes("network")) {
      return {
        kind: "network",
        userMessage: "Unable to reach the provider right now.",
        retryable: true,
        providerId,
        debugMessage: cause.message,
        cause,
      };
    }
  }

  const debugMessage = cause instanceof Error ? cause.message : undefined;

  return {
    kind: "unknown",
    userMessage: `Unable to refresh ${resourceName} right now.`,
    retryable: true,
    providerId,
    ...(debugMessage !== undefined ? { debugMessage } : {}),
    cause,
  };
}

function createCacheKey(
  providerId: ProviderId,
  resourceLabel: ResourceLabel,
  gameId?: string,
): string {
  // Assumption: these cached snapshots are shell-neutral for now, so platform identity is excluded from the key.
  if (resourceLabel === "dashboard") {
    return createProviderDashboardCacheKey(providerId);
  }

  if (resourceLabel === "activity calendar") {
    return createProviderActivityCalendarCacheKey(providerId);
  }

  if (resourceLabel === "completion progress") {
    return createProviderCompletionProgressCacheKey(providerId);
  }

  if (resourceLabel === "achievement history") {
    return createProviderAchievementHistoryCacheKey(providerId);
  }

  if (resourceLabel === "related games") {
    if (gameId === undefined) throw new Error("Related game cache keys require a gameId.");
    return createProviderRelatedGamesCacheKey(providerId, gameId);
  }

  if (gameId === undefined) {
    throw new Error("Game detail cache keys require a gameId.");
  }

  return createProviderGameDetailCacheKey(providerId, gameId);
}

async function readCachedState<T>(
  cacheStore: CacheStore,
  cacheKey: string,
): Promise<ResourceState<T> | undefined> {
  const entry = await cacheStore.read<T>(cacheKey);

  if (entry === undefined || entry.version !== CACHE_VERSION) {
    return undefined;
  }

  return createStateFromCache(entry);
}

async function readCachedStateSafely<T>(args: {
  readonly cacheStore: CacheStore;
  readonly cacheKey: string;
  readonly providerId: ProviderId;
  readonly resourceLabel: ResourceLabel;
  readonly platform: PlatformServices;
}): Promise<{ readonly cachedState?: ResourceState<T>; readonly error?: AppError }> {
  try {
    const cachedState = await readCachedState<T>(args.cacheStore, args.cacheKey);
    if (cachedState === undefined) {
      return {};
    }

    return { cachedState };
  } catch (cause) {
    return {
      error: createCacheReadError(args.providerId, args.resourceLabel, args.platform, cause),
    };
  }
}

async function loadDashboardSnapshot(
  provider: AchievementProvider,
  providerConfig: unknown,
  onProgress?: (event: DashboardRefreshProgressEvent) => void,
): Promise<DashboardSnapshot> {
  // Retain enough data for every supported compact display count. The view owns
  // the selected slice, so changing a count never requires a provider reload.
  // Steam shares its recent-game load when these two request limits match.
  const recentAchievementLimit = provider.id === "steam" ? DASHBOARD_RECENTLY_PLAYED_LIMIT : DASHBOARD_RECENT_ACHIEVEMENT_LIMIT;
  const recentlyPlayedLimit = DASHBOARD_RECENTLY_PLAYED_LIMIT;

  const loadStep = async <Value,>(
    stepId: DashboardRefreshProgressEvent["stepId"],
    load: () => Promise<Value>,
  ): Promise<Value> => {
    const startedAt = Date.now();
    onProgress?.({ stepId, status: "in-progress" });
    try {
      const value = await load();
      onProgress?.({ stepId, status: "complete", durationMs: Date.now() - startedAt });
      return value;
    } catch (error) {
      onProgress?.({ stepId, status: "failed", durationMs: Date.now() - startedAt });
      throw error;
    }
  };

  const recentAchievementsPromise: Promise<readonly RecentUnlock[]> = provider.capabilities.recentUnlocks
    ? loadStep("recent-achievements", () => provider.loadRecentUnlocks(providerConfig, { limit: recentAchievementLimit }))
    : Promise.resolve<readonly RecentUnlock[]>([]);
  const recentlyPlayedGamesPromise: Promise<readonly RecentlyPlayedGame[]> =
    loadStep("recent-games", () => provider.loadRecentlyPlayedGames(providerConfig, { count: recentlyPlayedLimit }));
  const [profile, recentAchievements, recentlyPlayedGames] = await Promise.all([
    loadStep("profile", () => provider.loadProfile(providerConfig)),
    recentAchievementsPromise,
    recentlyPlayedGamesPromise,
  ]);

  const normalizedRecentlyPlayedGames =
    recentlyPlayedGames.length > 0
      ? recentlyPlayedGames
      : deriveRecentlyPlayedGamesFromRecentUnlocks(recentAchievements);

  return {
    ...(profile.providerId === "retroachievements" ? { canonicalSourceRevision: JSON.stringify([...new Set([
      ...readSourceProvenance(profile), ...readSourceProvenance(recentAchievements),
      ...readSourceProvenance(recentlyPlayedGames),
    ])].sort()) } : {}),
    profile,
    recentAchievements,
    recentUnlocks: recentAchievements,
    recentlyPlayedGames: normalizedRecentlyPlayedGames,
    featuredGames: profile.featuredGames ?? [],
    refreshedAt: Date.now(),
  };
}

async function refreshActivityCalendarUnlocks(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly cachedState?: ResourceState<readonly RecentUnlock[]>;
}): Promise<ResourceState<readonly RecentUnlock[]>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }
  if (provider.loadAchievementsEarnedBetween === undefined) {
    const error: AppError = {
      kind: "unsupported",
      userMessage: "Activity calendar data is not available for this provider yet.",
      retryable: false,
      providerId: args.providerId,
      capability: "achievementHistory",
      debugMessage: `${args.platform.info.platformId}:${args.providerId} lacks date-range unlock history`,
    };
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("activity calendar", args.providerId, cause);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }
  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }

  return runProviderRefreshExclusive(args.providerId, async () => {
    try {
      const now = Date.now();
      const entries = await provider.loadAchievementsEarnedBetween!(providerConfig, {
        fromEpochSeconds: Math.trunc((now - DASHBOARD_ACTIVITY_CALENDAR_LOOKBACK_MS) / 1000),
        toEpochSeconds: Math.trunc(now / 1000),
      });
      await args.cacheStore.write<readonly RecentUnlock[]>({
        key: args.cacheKey,
        value: entries,
        storedAt: now,
        expiresAt: now + DASHBOARD_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });
      return createSuccessState(entries, now);
    } catch (cause) {
      const error = createRefreshError("activity calendar", args.providerId, cause);
      return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
    }
  }, args.cacheStore);
}

function deriveRecentlyPlayedGamesFromRecentUnlocks(
  recentUnlocks: readonly RecentUnlock[],
): readonly RecentlyPlayedGame[] {
  const gamesById = new Map<
    string,
    {
      readonly game: RecentlyPlayedGame;
      unlockedCount: number;
    }
  >();

  for (const recentUnlock of recentUnlocks) {
    const gameKey = `${recentUnlock.game.providerId}:${recentUnlock.game.gameId}`;
    const existing = gamesById.get(gameKey);

    if (existing !== undefined) {
      existing.unlockedCount += 1;
      continue;
    }

    gamesById.set(gameKey, {
      unlockedCount: 1,
      game: {
        providerId: recentUnlock.game.providerId,
        gameId: recentUnlock.game.gameId,
        title: recentUnlock.game.title,
        summary: {
          unlockedCount: 1,
        },
        ...(recentUnlock.game.platformLabel !== undefined
          ? { platformLabel: recentUnlock.game.platformLabel }
          : {}),
        ...(recentUnlock.game.coverImageUrl !== undefined
          ? { coverImageUrl: recentUnlock.game.coverImageUrl }
          : {}),
      },
    });
  }

  return Array.from(gamesById.values(), ({ game, unlockedCount }) => ({
    ...game,
    summary: {
      ...game.summary,
      unlockedCount,
    },
  }));
}

function summarizeCompletionProgressGames(
  games: readonly NormalizedGame[],
): CompletionProgressSummary {
  let playedCount = 0;
  let unfinishedCount = 0;
  let beatenCount = 0;
  let masteredCount = 0;

  for (const game of games) {
    playedCount += 1;

    if (game.status === "in_progress") {
      unfinishedCount += 1;
      continue;
    }

    if (game.status === "mastered") {
      masteredCount += 1;
      continue;
    }

    if (game.status === "beaten") {
      beatenCount += 1;
    }
  }

  return {
    playedCount,
    unfinishedCount,
    beatenCount,
    masteredCount,
  };
}

async function loadCompletionProgressSnapshot(
  provider: AchievementProvider,
  providerConfig: unknown,
  providerId: ProviderId,
): Promise<CompletionProgressSnapshot> {
  const games = provider.loadCompletionProgress !== undefined
    ? await provider.loadCompletionProgress(providerConfig)
    : [];

  return {
    providerId,
    games,
    summary: summarizeCompletionProgressGames(games),
    refreshedAt: Date.now(),
  };
}

function getMetricValue(metrics: readonly NormalizedMetric[], ...keys: string[]): string | undefined {
  for (const key of keys) {
    const match = metrics.find((metric) => metric.key === key || metric.label === key);
    if (match !== undefined) {
      return match.value;
    }
  }

  return undefined;
}

function getProfileMemberSinceAt(profile: NormalizedProfile): number | undefined {
  const rawValue = getMetricValue(profile.metrics, "member-since", "Member Since");
  if (rawValue === undefined) {
    return undefined;
  }

  const parsedAt = Date.parse(rawValue);
  if (!Number.isFinite(parsedAt)) {
    return undefined;
  }

  return Math.trunc(parsedAt);
}

function getRecentUnlockTimestamp(recentUnlock: RecentUnlock): number | undefined {
  const normalizedTimestamp = recentUnlock.unlockedAt ?? recentUnlock.achievement.unlockedAt;
  if (typeof normalizedTimestamp !== "number" || !Number.isFinite(normalizedTimestamp)) {
    return undefined;
  }

  return Math.trunc(normalizedTimestamp);
}

function compareRecentUnlocksDescending(left: RecentUnlock, right: RecentUnlock): number {
  const leftTimestamp = getRecentUnlockTimestamp(left) ?? Number.NEGATIVE_INFINITY;
  const rightTimestamp = getRecentUnlockTimestamp(right) ?? Number.NEGATIVE_INFINITY;
  if (leftTimestamp !== rightTimestamp) {
    return rightTimestamp - leftTimestamp;
  }

  const gameTitleDelta = left.game.title.localeCompare(right.game.title);
  if (gameTitleDelta !== 0) {
    return gameTitleDelta;
  }

  const achievementTitleDelta = left.achievement.title.localeCompare(right.achievement.title);
  if (achievementTitleDelta !== 0) {
    return achievementTitleDelta;
  }

  const achievementIdDelta = left.achievement.achievementId.localeCompare(right.achievement.achievementId);
  if (achievementIdDelta !== 0) {
    return achievementIdDelta;
  }

  return `${left.achievement.providerId}:${left.game.gameId}`.localeCompare(
    `${right.achievement.providerId}:${right.game.gameId}`,
  );
}

function sortRecentUnlocks(entries: readonly RecentUnlock[]): readonly RecentUnlock[] {
  return [...entries].sort(compareRecentUnlocksDescending);
}

function mergeRetroAchievementsHistoryEntries(
  recentEntries: readonly RecentUnlock[],
  previousEntries: readonly RecentUnlock[],
): readonly RecentUnlock[] {
  const seen = new Set<string>();
  const merged: RecentUnlock[] = [];
  // Prefer current metadata for events returned again in the overlap. The same
  // achievement can have separate softcore and hardcore awards, and repeated
  // source events with different timestamps must remain distinct.
  for (const entry of [...recentEntries, ...previousEntries]) {
    const key = JSON.stringify([
      entry.achievement.providerId,
      entry.achievement.gameId,
      entry.achievement.achievementId,
      entry.achievement.unlockMode ?? "unknown",
      getRecentUnlockTimestamp(entry) ?? "unknown",
    ]);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(entry);
  }
  return sortRecentUnlocks(merged);
}

function summarizeAchievementHistoryEntries(entries: readonly RecentUnlock[]): {
  readonly unlockedCount: number;
  readonly newestUnlockedAt?: number;
  readonly oldestUnlockedAt?: number;
} {
  const sortedEntries = sortRecentUnlocks(entries);
  const unlockedCount = sortedEntries.length;
  const newestUnlockedEntry = sortedEntries[0];
  const oldestUnlockedEntry = sortedEntries[sortedEntries.length - 1];
  const newestUnlockedAt = newestUnlockedEntry !== undefined
    ? getRecentUnlockTimestamp(newestUnlockedEntry)
    : undefined;
  const oldestUnlockedAt = oldestUnlockedEntry !== undefined
    ? getRecentUnlockTimestamp(oldestUnlockedEntry)
    : undefined;

  return {
    unlockedCount,
    ...(newestUnlockedAt !== undefined ? { newestUnlockedAt } : {}),
    ...(oldestUnlockedAt !== undefined ? { oldestUnlockedAt } : {}),
  };
}

function buildAchievementHistorySourceLabel(args: {
  readonly memberSinceAt?: number;
  readonly usedDateRange: boolean;
}): string {
  if (args.usedDateRange && args.memberSinceAt !== undefined) {
    return `Member since ${new Date(args.memberSinceAt).toLocaleDateString()} -> now`;
  }

  return "Recent unlock preview";
}

async function loadAchievementHistorySnapshot(
  provider: AchievementProvider,
  providerConfig: unknown,
  providerId: ProviderId,
  existingProfile?: NormalizedProfile,
  previousSnapshot?: AchievementHistorySnapshot,
): Promise<AchievementHistorySnapshot> {
  const profile = existingProfile ?? await provider.loadProfile(providerConfig);
  const memberSinceAt = getProfileMemberSinceAt(profile);
  const usedDateRange =
    provider.loadAchievementsEarnedBetween !== undefined && memberSinceAt !== undefined;

  let entries: readonly RecentUnlock[];
  let historyFetchedThroughAt: number | undefined;
  let fullHistoryFetchedAt: number | undefined;
  if (usedDateRange) {
    const memberSinceEpochSeconds = Math.trunc(memberSinceAt / 1000);
    const toEpochSeconds = Math.trunc(Date.now() / 1000);
    const previousHistoryIsComplete = providerId === "retroachievements"
      && previousSnapshot?.providerId === providerId
      && previousSnapshot.profile.identity.accountId === profile.identity.accountId
      && getProfileMemberSinceAt(previousSnapshot.profile) === memberSinceAt
      && previousSnapshot.sourceLabel.startsWith("Member since ")
      && typeof previousSnapshot.refreshedAt === "number"
      && Number.isFinite(previousSnapshot.refreshedAt)
      && previousSnapshot.refreshedAt >= memberSinceAt
      && previousSnapshot.refreshedAt <= Date.now();
    const shouldReconcileAll = providerId === "retroachievements" && (
      !previousHistoryIsComplete
      || previousSnapshot.fullHistoryFetchedAt === undefined
      || !Number.isFinite(previousSnapshot.fullHistoryFetchedAt)
      || previousSnapshot.fullHistoryFetchedAt > Date.now()
      || Date.now() - previousSnapshot.fullHistoryFetchedAt >= RETROACHIEVEMENTS_HISTORY_FULL_RECONCILIATION_MS
    );
    const fromEpochSeconds = previousHistoryIsComplete && !shouldReconcileAll
      ? Math.max(
          memberSinceEpochSeconds,
          Math.trunc(previousSnapshot.refreshedAt! / 1000) - RETROACHIEVEMENTS_HISTORY_REFRESH_OVERLAP_SECONDS,
        )
      : memberSinceEpochSeconds;
    const fetchedEntries = await provider.loadAchievementsEarnedBetween!(providerConfig, {
      fromEpochSeconds,
      toEpochSeconds,
    });
    entries = previousHistoryIsComplete && !shouldReconcileAll
      ? mergeRetroAchievementsHistoryEntries(fetchedEntries, previousSnapshot.entries)
      : fetchedEntries;
    // This is the last second included by the API request, not the time the
    // response finished. A later refresh must cover anything awarded meanwhile.
    if (providerId === "retroachievements") {
      historyFetchedThroughAt = toEpochSeconds * 1000;
      fullHistoryFetchedAt = shouldReconcileAll
        ? historyFetchedThroughAt
        : previousSnapshot?.fullHistoryFetchedAt;
    }
  } else {
    entries = provider.loadRecentUnlocks !== undefined
      ? await provider.loadRecentUnlocks(providerConfig, { limit: 100 })
      : [];
  }

  const normalizedEntries = sortRecentUnlocks(entries);

  return {
    providerId,
    profile,
    entries: normalizedEntries,
    summary: summarizeAchievementHistoryEntries(normalizedEntries),
    sourceLabel: buildAchievementHistorySourceLabel({
      usedDateRange,
      ...(memberSinceAt !== undefined ? { memberSinceAt } : {}),
    }),
    refreshedAt: historyFetchedThroughAt ?? Date.now(),
    ...(fullHistoryFetchedAt !== undefined ? { fullHistoryFetchedAt } : {}),
  };
}

async function loadGameDetailSnapshot(
  provider: AchievementProvider,
  providerConfig: unknown,
  gameId: string,
  forceRefresh = false,
  recommendationOnly = false,
): Promise<GameDetailSnapshot> {
  return provider.loadGameProgress(providerConfig, gameId, { forceRefresh, ...(recommendationOnly ? { recommendationOnly } : {}) });
}

async function refreshDashboard(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly cachedState?: ResourceState<DashboardSnapshot>;
  readonly onProgress?: (event: DashboardRefreshProgressEvent) => void;
}): Promise<ResourceState<DashboardSnapshot>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (provider.capabilities.profileSummary === false) {
    const error = createUnsupportedError(
      args.providerId,
      "dashboard",
      "profileSummary",
      args.platform,
    );
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("dashboard", args.providerId, cause);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  return runProviderRefreshExclusive(args.providerId, async () => {
    let finalizeStartedAt: number | undefined;
    try {
      const snapshot = await loadDashboardSnapshot(
        provider,
        providerConfig,
        args.onProgress,
      );
      const now = Date.now();

      finalizeStartedAt = Date.now();
      args.onProgress?.({ stepId: "finalize", status: "in-progress" });
      await args.cacheStore.write<DashboardSnapshot>({
        key: args.cacheKey,
        value: snapshot,
        storedAt: now,
        expiresAt: now + DASHBOARD_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });
      args.onProgress?.({
        stepId: "finalize",
        status: "complete",
        durationMs: Date.now() - finalizeStartedAt,
      });

      return createSuccessState(snapshot, now);
    } catch (cause) {
      if (finalizeStartedAt !== undefined) {
        args.onProgress?.({
          stepId: "finalize",
          status: "failed",
          durationMs: Date.now() - finalizeStartedAt,
        });
      }
      const error = createRefreshError("dashboard", args.providerId, cause);
      return args.cachedState !== undefined
        ? createCachedStateWithError(args.cachedState, error)
        : createErrorState(error);
    }
  }, args.cacheStore);
}

async function refreshAchievementHistory(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly cachedState?: ResourceState<AchievementHistorySnapshot>;
  readonly profile?: NormalizedProfile;
}): Promise<ResourceState<AchievementHistorySnapshot>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("achievement history", args.providerId, cause);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  return runProviderRefreshExclusive(args.providerId, async () => {
    try {
      const snapshot = await loadAchievementHistorySnapshot(
        provider,
        providerConfig,
        args.providerId,
        args.profile,
        args.cachedState?.data,
      );
      const now = Date.now();

      await args.cacheStore.write<AchievementHistorySnapshot>({
        key: args.cacheKey,
        value: snapshot,
        storedAt: now,
        expiresAt: now + COMPLETION_PROGRESS_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });

      return createSuccessState(snapshot, now);
    } catch (cause) {
      const error = createRefreshError("achievement history", args.providerId, cause);
      return args.cachedState !== undefined
        ? createCachedStateWithError(args.cachedState, error)
        : createErrorState(error);
    }
  }, args.cacheStore);
}

async function refreshCompletionProgress(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly cachedState?: ResourceState<CompletionProgressSnapshot>;
}): Promise<ResourceState<CompletionProgressSnapshot>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (provider.capabilities.completionProgress === false || provider.loadCompletionProgress === undefined) {
    const error = createUnsupportedError(
      args.providerId,
      "completion progress",
      "completionProgress",
      args.platform,
    );
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("completion progress", args.providerId, cause);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  return runProviderRefreshExclusive(args.providerId, async () => {
    try {
      const snapshot = await loadCompletionProgressSnapshot(provider, providerConfig, args.providerId);
      const now = Date.now();

      await args.cacheStore.write<CompletionProgressSnapshot>({
        key: args.cacheKey,
        value: snapshot,
        storedAt: now,
        expiresAt: now + COMPLETION_PROGRESS_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });

      return createSuccessState(snapshot, now);
    } catch (cause) {
      const error = createRefreshError("completion progress", args.providerId, cause);
      return args.cachedState !== undefined
        ? createCachedStateWithError(args.cachedState, error)
        : createErrorState(error);
    }
  }, args.cacheStore);
}

async function refreshGameDetail(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly gameId: string;
  readonly forceRefresh?: boolean;
  readonly recommendationOnly?: boolean;
  readonly cachedState?: ResourceState<GameDetailSnapshot>;
}): Promise<ResourceState<GameDetailSnapshot>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (provider.capabilities.gameProgress === false) {
    const error = createUnsupportedError(
      args.providerId,
      "game detail",
      "gameProgress",
      args.platform,
    );
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("game detail", args.providerId, cause);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined
      ? createCachedStateWithError(args.cachedState, error)
      : createErrorState(error);
  }

  return runProviderRefreshExclusive(args.providerId, async () => {
    try {
      const snapshot = await loadGameDetailSnapshot(provider, providerConfig, args.gameId, args.forceRefresh, args.recommendationOnly);
      const now = Date.now();

      await args.cacheStore.write<GameDetailSnapshot>({
        key: args.cacheKey,
        value: snapshot,
        storedAt: now,
        expiresAt: now + GAME_DETAIL_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });

      return createSuccessState(snapshot, now);
    } catch (cause) {
      const error = createRefreshError("game detail", args.providerId, cause);
      return args.cachedState !== undefined
        ? createCachedStateWithError(args.cachedState, error)
        : createErrorState(error);
    }
  }, args.cacheStore);
}

async function refreshRelatedGames(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly game: NormalizedGame;
  readonly cachedState?: ResourceState<readonly RelatedGameSummary[]>;
}): Promise<ResourceState<readonly RelatedGameSummary[]>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined) {
    const error = createUnsupportedProviderError(args.providerId, args.platform);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }
  if (provider.loadRelatedGames === undefined) {
    const error = createUnsupportedError(args.providerId, "related games", "gameProgress", args.platform);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("related games", args.providerId, cause);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }
  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
  }

  return (async () => {
    try {
      const relatedGames = await provider.loadRelatedGames!(providerConfig, args.game);
      const now = Date.now();
      await args.cacheStore.write<readonly RelatedGameSummary[]>({
        key: args.cacheKey,
        value: relatedGames,
        storedAt: now,
        expiresAt: now + RELATED_GAMES_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });
      return createSuccessState(relatedGames, now);
    } catch (cause) {
      const error = createRefreshError("related games", args.providerId, cause);
      return args.cachedState !== undefined ? createCachedStateWithError(args.cachedState, error) : createErrorState(error);
    }
  })();
}

async function refreshRelatedGameProgress(args: {
  readonly providerId: ProviderId;
  readonly providerRegistry: ProviderRegistry;
  readonly cacheStore: CacheStore;
  readonly platform: PlatformServices;
  readonly loadProviderConfig: (providerId: ProviderId) => Promise<unknown | undefined>;
  readonly cacheKey: string;
  readonly game: NormalizedGame;
  readonly cachedState: ResourceState<readonly RelatedGameSummary[]>;
}): Promise<ResourceState<readonly RelatedGameSummary[]>> {
  const provider = args.providerRegistry.get(args.providerId);
  if (provider === undefined || provider.loadRelatedGameProgress === undefined || args.cachedState.data === undefined) {
    return args.cachedState;
  }

  let providerConfig: unknown | undefined;
  try {
    providerConfig = await args.loadProviderConfig(args.providerId);
  } catch (cause) {
    const error = createRefreshError("related games", args.providerId, cause);
    return createCachedStateWithError(args.cachedState, error);
  }
  if (providerConfig === undefined) {
    const error = createMissingConfigError(args.providerId);
    return createCachedStateWithError(args.cachedState, error);
  }

  return (async () => {
    try {
      const relatedGames = await provider.loadRelatedGameProgress!(
        providerConfig,
        args.game,
        args.cachedState.data ?? [],
      );
      const now = Date.now();
      await args.cacheStore.write<readonly RelatedGameSummary[]>({
        key: args.cacheKey,
        value: relatedGames,
        storedAt: now,
        expiresAt: now + RELATED_GAMES_CACHE_TTL_MS,
        version: CACHE_VERSION,
      });
      return createSuccessState(relatedGames, now);
    } catch (cause) {
      const error = createRefreshError("related games", args.providerId, cause);
      return createCachedStateWithError(args.cachedState, error);
    }
  })();
}

export function createAppServices(options: AppServiceBootstrapOptions): AppServices {
  return options.getProviderAccountRevision === undefined
    ? createUnscopedAppServices(options)
    : createAccountScopedServices(options, createUnscopedAppServices);
}

function createUnscopedAppServices(options: AppServiceBootstrapOptions): AppServices {
  const relatedRequests = new Map<string, Promise<ResourceState<readonly RelatedGameSummary[]>>>();
  const services: AppServices = {
    dashboard: {
      async loadDashboard(providerId, requestOptions) {
        const cacheKey = createProviderDashboardCacheKey(providerId);
        const cacheRead = await readCachedStateSafely<DashboardSnapshot>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "dashboard",
          platform: options.platform,
        });

        if (cacheRead.error !== undefined) {
          return createErrorState<DashboardSnapshot>(cacheRead.error);
        }

        if (cacheRead.cachedState !== undefined && !requestOptions?.forceRefresh) {
          return cacheRead.cachedState;
        }

        return refreshDashboard({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
          ...(requestOptions?.onProgress !== undefined ? { onProgress: requestOptions.onProgress } : {}),
        });
      },
    },
    activityCalendar: {
      async loadActivityCalendarUnlocks(providerId, requestOptions) {
        const cacheKey = createProviderActivityCalendarCacheKey(providerId);
        const cacheRead = await readCachedStateSafely<readonly RecentUnlock[]>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "activity calendar",
          platform: options.platform,
        });
        if (cacheRead.error !== undefined) return createErrorState<readonly RecentUnlock[]>(cacheRead.error);
        if (cacheRead.cachedState !== undefined && !requestOptions?.forceRefresh) return cacheRead.cachedState;
        return refreshActivityCalendarUnlocks({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
        });
      },
    },
    achievementHistory: {
      async loadAchievementHistory(providerId, requestOptions) {
        const cacheKey = createCacheKey(providerId, "achievement history");
        const cacheRead = await readCachedStateSafely<AchievementHistorySnapshot>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "achievement history",
          platform: options.platform,
        });

        if (cacheRead.error !== undefined) {
          return createErrorState<AchievementHistorySnapshot>(cacheRead.error);
        }

        if (cacheRead.cachedState !== undefined && !requestOptions?.forceRefresh) {
          return cacheRead.cachedState;
        }

        // This preview belongs to the caller. Never save it as full history.
        if (providerId === "steam" && !requestOptions?.forceRefresh &&
            requestOptions?.profile !== undefined && requestOptions.previewOnMiss !== undefined) {
          const entries = sortRecentUnlocks(requestOptions.previewOnMiss);
          return {
            status: "success",
            data: { providerId, profile: requestOptions.profile, entries,
              summary: summarizeAchievementHistoryEntries(entries), sourceLabel: "Recent achievement preview" },
            isStale: false, isRefreshing: false,
          };
        }
        return refreshAchievementHistory({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          ...(requestOptions?.profile !== undefined ? { profile: requestOptions.profile } : {}),
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
        });
      },
    },
    completionProgress: {
      async loadCompletionProgress(providerId, requestOptions) {
        const cacheKey = createCacheKey(providerId, "completion progress");
        const cacheRead = await readCachedStateSafely<CompletionProgressSnapshot>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "completion progress",
          platform: options.platform,
        });

        if (cacheRead.error !== undefined) {
          return createErrorState<CompletionProgressSnapshot>(cacheRead.error);
        }

        if (cacheRead.cachedState !== undefined && !requestOptions?.forceRefresh) {
          return cacheRead.cachedState;
        }

        return refreshCompletionProgress({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
        });
      },
    },
    gameDetail: {
      async loadGameDetail(providerId, gameId, requestOptions) {
        const cacheKey = createProviderGameDetailCacheKey(providerId, gameId);
        const cacheRead = await readCachedStateSafely<GameDetailSnapshot>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "game detail",
          platform: options.platform,
        });

        if (cacheRead.error !== undefined) {
          return createErrorState<GameDetailSnapshot>(cacheRead.error);
        }

        if (cacheRead.cachedState !== undefined && !cacheRead.cachedState.isStale && !requestOptions?.forceRefresh) {
          return cacheRead.cachedState;
        }

        return refreshGameDetail({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          gameId,
          ...(requestOptions?.forceRefresh !== undefined ? { forceRefresh: requestOptions.forceRefresh } : {}),
          ...(requestOptions?.recommendationOnly !== undefined ? { recommendationOnly: requestOptions.recommendationOnly } : {}),
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
        });
      },
    },
    relatedGames: {
      async loadRelatedGames(providerId, game, requestOptions) {
        const cacheKey = createCacheKey(providerId, "related games", game.gameId);
        const cacheRead = await readCachedStateSafely<readonly RelatedGameSummary[]>({
          cacheStore: options.cacheStore,
          cacheKey,
          providerId,
          resourceLabel: "related games",
          platform: options.platform,
        });
        if (cacheRead.error !== undefined) return createErrorState<readonly RelatedGameSummary[]>(cacheRead.error);
        const provider = options.providerRegistry.get(providerId);
        if (cacheRead.cachedState !== undefined && !requestOptions?.forceRefresh && !cacheRead.cachedState.isStale) {
          if (cacheRead.cachedState.data?.length === 0) {
            return cacheRead.cachedState;
          }
          if (provider?.loadRelatedGameProgress !== undefined) {
            return refreshRelatedGameProgress({
              providerId,
              providerRegistry: options.providerRegistry,
              cacheStore: options.cacheStore,
              platform: options.platform,
              loadProviderConfig: options.loadProviderConfig,
              cacheKey,
              game,
              cachedState: cacheRead.cachedState,
            });
          }
          if (provider?.loadRelatedGames === undefined) return cacheRead.cachedState;
        }
        return refreshRelatedGames({
          providerId,
          providerRegistry: options.providerRegistry,
          cacheStore: options.cacheStore,
          platform: options.platform,
          loadProviderConfig: options.loadProviderConfig,
          cacheKey,
          game,
          ...(cacheRead.cachedState !== undefined ? { cachedState: cacheRead.cachedState } : {}),
        });
      },
      async clearRelatedGameIndex(providerId) {
        await options.cacheStore.clear(createProviderRelatedGamesCachePrefix(providerId));
        options.providerRegistry.get(providerId)?.clearRelatedGameIndex?.();
      },
    },
  };
  const loadRelatedGames = services.relatedGames.loadRelatedGames.bind(services.relatedGames);
  return { ...services, relatedGames: { ...services.relatedGames,
    loadRelatedGames(providerId, game, requestOptions) {
      const key = JSON.stringify([providerId, game.gameId, game.title, requestOptions?.forceRefresh === true]);
      const existing = relatedRequests.get(key);
      if (existing !== undefined) return existing;
      const promise = loadRelatedGames(providerId, game, requestOptions).finally(() => {
        if (relatedRequests.get(key) === promise) relatedRequests.delete(key);
      });
      relatedRequests.set(key, promise);
      return promise;
    },
  } };
}

