export type ProviderId = string;
export type ProviderAccountId = string;
export type UnixEpochMs = number;
export type AchievementUnlockMode = "hardcore" | "softcore";
export type AchievementClassification = "missable" | "progression" | "win-condition";
export type ReleaseDateGranularity = "day" | "month" | "year";

export function isAchievementClassification(value: unknown): value is AchievementClassification {
  return value === "missable" || value === "progression" || value === "win-condition";
}

export type GameProgressStatus = "locked" | "in_progress" | "completed" | "beaten" | "mastered";

export interface ProviderIdentity {
  readonly providerId: ProviderId;
  readonly accountId: ProviderAccountId;
  readonly displayName: string;
  readonly avatarUrl?: string;
  readonly profileUrl?: string;
}

export interface ProviderCapabilities {
  readonly requiresCredentials: boolean;
  readonly profileSummary: boolean;
  readonly completionProgress: boolean;
  readonly recentUnlocks: boolean;
  readonly gameProgress: boolean;
  readonly rarityStats: boolean;
  readonly search: boolean;
}

export interface NormalizedMetric {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly detail?: string;
}

export interface ProgressSummary {
  readonly unlockedCount: number;
  readonly totalCount?: number;
  readonly completionPercent?: number;
}

/** Provider-normalized, optional community enrichment for an individual game. */
export interface GameCommunityMaster {
  readonly rank?: number;
  readonly username: string;
  readonly userUlid?: string;
  readonly avatarUrl?: string;
  readonly masteredAt: string;
}

export interface GameCommunityStats {
  readonly totalPlayers?: number;
  /** Players with at least one Hardcore unlock. Casual is the remainder. */
  readonly hardcorePlayers?: number;
  readonly masteredPlayers?: number;
  readonly masteryPercent?: number;
  readonly medianBeatSeconds?: number;
  readonly medianBeatSoftcoreSeconds?: number;
  readonly beatenSamples?: number;
  readonly beatenHardcoreSamples?: number;
  readonly completedSamples?: number;
  readonly masteredSamples?: number;
  readonly medianCompletionSeconds?: number;
  readonly medianMasterySeconds?: number;
  readonly latestMasters?: readonly GameCommunityMaster[];
}

export interface NormalizedProfile {
  readonly providerId: ProviderId;
  readonly identity: ProviderIdentity;
  readonly summary: ProgressSummary;
  readonly metrics: readonly NormalizedMetric[];
  readonly hardcoreUnlockedCount?: number;
  readonly softcoreUnlockedCount?: number;
  readonly masteredCount?: number;
  readonly beatenHardcoreCount?: number;
  readonly beatenSoftcoreCount?: number;
  readonly masteredHardcoreCount?: number;
  readonly completedSoftcoreCount?: number;
  readonly steamLevel?: number;
  readonly ownedGameCount?: number;
  readonly badgeCount?: number;
  readonly playerXp?: number;
  readonly steamBadges?: readonly SteamBadgeSummary[];
  readonly motto?: string;
  readonly featuredGames?: readonly NormalizedGame[];
  readonly refreshedAt?: UnixEpochMs;
  /** Game identity associated with the provider's latest Rich Presence update. */
  readonly richPresenceGameId?: string;
  readonly richPresenceMsgDate?: UnixEpochMs;
}

export interface SteamBadgeSummary {
  readonly badgeId: string;
  readonly appId?: number;
  readonly level?: number;
  readonly xp?: number;
  readonly scarcity?: number;
  readonly completedAt?: string;
}

export interface NormalizedGame {
  readonly providerId: ProviderId;
  readonly appid?: number;
  readonly gameId: string;
  readonly title: string;
  /** Provider-local platform/system identifier when the source exposes one. */
  readonly platformId?: string;
  readonly platformLabel?: string;
  readonly releaseDateGranularity?: ReleaseDateGranularity;
  readonly systemIconUrl?: string;
  readonly coverImageUrl?: string;
  readonly boxArtImageUrl?: string;
  readonly parentGameId?: string;
  readonly status: GameProgressStatus;
  readonly summary: ProgressSummary;
  readonly metrics: readonly NormalizedMetric[];
  readonly communityStats?: GameCommunityStats;
  readonly playtimeForeverMinutes?: number;
  readonly playtimeTwoWeeksMinutes?: number;
  readonly playtimeDeckForeverMinutes?: number;
  readonly lastPlayedAt?: UnixEpochMs;
  readonly lastUnlockAt?: UnixEpochMs;
  readonly hardcoreSummary?: ProgressSummary;
  readonly softcoreSummary?: ProgressSummary;
  readonly scanStatus?: "scanned" | "no-achievements" | "failed";
  readonly hasAchievements?: boolean;
  /** Steam-only membership state for cached collection entries. */
  readonly ownershipStatus?: "owned" | "inactive";
  /** True only when the provider has verified a complete player achievement state. */
  readonly achievementStateIsComplete?: boolean;
}

/** Provider-owned related game metadata used by game navigation. */
export interface RelatedGameSummary {
  readonly providerId: ProviderId;
  readonly gameId: string;
  readonly title: string;
  readonly platformId?: string;
  readonly platformLabel?: string;
  readonly systemIconUrl?: string;
  readonly coverImageUrl?: string;
  readonly boxArtImageUrl?: string;
  readonly parentGameId?: string;
  readonly totalAchievementCount?: number;
  readonly progress?: ProgressSummary;
  readonly hardcoreProgress?: ProgressSummary;
}

export interface RecentlyPlayedGame {
  /** Local observation time, distinct from an authoritative provider LastPlayed. */
  readonly observedSessionAt?: UnixEpochMs;
  readonly providerId: ProviderId;
  readonly appid?: number;
  readonly gameId: string;
  readonly title: string;
  readonly platformLabel?: string;
  readonly systemIconUrl?: string;
  readonly coverImageUrl?: string;
  readonly boxArtImageUrl?: string;
  readonly summary: ProgressSummary;
  /** Optional provider-specific progress by unlock mode (currently RetroAchievements). */
  readonly hardcoreSummary?: ProgressSummary;
  readonly softcoreSummary?: ProgressSummary;
  /** True only when recent-game achievement counts came from verified complete player state. */
  readonly achievementStateIsComplete?: boolean;
  readonly metrics?: readonly NormalizedMetric[];
  readonly playtimeForeverMinutes?: number;
  readonly playtimeTwoWeeksMinutes?: number;
  readonly playtimeDeckForeverMinutes?: number;
  readonly lastPlayedAt?: UnixEpochMs;
}

export interface CompletionProgressSummary {
  readonly playedCount: number;
  readonly unfinishedCount: number;
  readonly beatenCount: number;
  readonly masteredCount: number;
}

export interface CompletionProgressSnapshot {
  readonly providerId: ProviderId;
  readonly summary: CompletionProgressSummary;
  readonly games: readonly NormalizedGame[];
  readonly refreshedAt?: UnixEpochMs;
}

export interface AchievementHistorySummary {
  readonly unlockedCount: number;
  readonly newestUnlockedAt?: UnixEpochMs;
  readonly oldestUnlockedAt?: UnixEpochMs;
}

export interface AchievementHistorySnapshot {
  readonly providerId: ProviderId;
  readonly profile: NormalizedProfile;
  readonly entries: readonly RecentUnlock[];
  readonly summary: AchievementHistorySummary;
  readonly sourceLabel: string;
  readonly refreshedAt?: UnixEpochMs;
  /** Last complete member-since reconciliation; incremental loads keep this checkpoint. */
  readonly fullHistoryFetchedAt?: UnixEpochMs;
}

export interface NormalizedAchievement {
  readonly providerId: ProviderId;
  readonly achievementId: string;
  readonly gameId: string;
  readonly title: string;
  readonly description?: string;
  readonly badgeImageUrl?: string;
  readonly fullBadgeImageUrl?: string;
  readonly isUnlocked: boolean;
  readonly unlockedAt?: UnixEpochMs;
  readonly hardcoreUnlockedAt?: UnixEpochMs;
  readonly softcoreUnlockedAt?: UnixEpochMs;
  readonly unlockMode?: AchievementUnlockMode;
  readonly classification?: AchievementClassification;
  readonly points?: number;
  readonly metrics: readonly NormalizedMetric[];
}

export interface RecentUnlock {
  readonly achievement: NormalizedAchievement;
  readonly game: Pick<NormalizedGame, "providerId" | "gameId" | "title" | "coverImageUrl" | "platformLabel">;
  readonly unlockedAt?: UnixEpochMs;
}

export interface GameDetailSnapshot {
  /** Owner of private Steam progress, set by the authenticated Decky boundary. */
  readonly steamAccountId?: string;
  readonly canonicalSourceRevision?: string;
  readonly game: NormalizedGame;
  readonly achievements: readonly NormalizedAchievement[];
  /** Provider-reported schema size, distinct from a fallback based on loaded rows. */
  readonly reportedAchievementCount?: number;
  /** True only when player achievement state is verified complete against the game schema. */
  readonly achievementStateIsComplete?: boolean;
  readonly refreshedAt?: UnixEpochMs;
}

export interface DashboardSnapshot {
  readonly canonicalSourceRevision?: string;
  /** Live presence presentation; independent of the saved recent-games collection. */
  readonly currentGame?: RecentlyPlayedGame | undefined;
  readonly profile: NormalizedProfile;
  readonly recentAchievements: readonly RecentUnlock[];
  readonly recentlyPlayedGames: readonly RecentlyPlayedGame[];
  readonly recentUnlocks: readonly RecentUnlock[];
  /** Optional unlock activity window for provider profile calendars. */
  readonly activityCalendarUnlocks?: readonly RecentUnlock[];
  readonly featuredGames: readonly NormalizedGame[];
  readonly refreshedAt?: UnixEpochMs;
}
