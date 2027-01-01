import { getDeckyRetroAchievementsProfileResourceRevision, getDeckyRetroAchievementsRecentGamesRequest } from "./providers/retroachievements/backend-transport";
import { publishDeckyGameDetail } from "./decky-game-detail-publication";
import { syncComparison } from "./ac-comparison-sync";
import { comparisonSet, retroComparisonSet } from "./ac-comparison-set";
import { projectNativeRetroAchievementsDetail } from "./decky-native-retroachievements-projection";
import { readDeckySettings } from "./decky-settings";
import { cloudGameDetailCatalog, contributeCloudCatalog } from "./ac-cloud-catalog-sets";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { redactFrontendLogText } from "@core/redaction";
import { createDeckyDashboardRefreshCoordinator } from "./decky-dashboard-refresh-coordinator";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { classifyDeckyRetroAchievementsFailure } from "./decky-retroachievements-resource-error";
import { deckyRaPresence } from "./decky-retroachievements-presence";
import { projectRaPresence, type PresenceTrigger } from "./retroachievements-presence-coordinator";
import { createDeckyProviderSessionCoordinator } from "./decky-provider-session-coordinator";
import { getDeckyAccountRevision, subscribeDeckyAccountRevision, createDeckyAccountChangedState } from "./decky-account-revision";
import type { ResourceState } from "@core/cache";
import type { DashboardRefreshProgressEvent } from "@core/services";
import type {
  AchievementHistorySnapshot,
  CompletionProgressSnapshot,
  DashboardSnapshot,
  GameDetailSnapshot,
  NormalizedGame,
  NormalizedProfile,
  ProviderId,
  RecentlyPlayedGame,
  RecentUnlock,
  RelatedGameSummary,
} from "@core/domain";
import type {
  AuthenticatedProviderTransportFactory,
  NavigationPort,
  PlatformCapabilities,
  PlatformServices,
} from "@core/platform";
import { createAppRuntime } from "@core/app-runtime";
import { createProviderRegistry } from "@core/provider-registry";
import {
  createRetroAchievementsProvider,
  type RetroAchievementsSubsetCatalogueState,
  type RetroAchievementsSubsetRelationshipIndexState,
  type RetroAchievementsSubsetRelationshipIndexStore,
} from "../../providers/retroachievements";
import {
  clearSteamRecentGameSnapshotLoadCache,
  createSteamProvider,
} from "../../providers/steam";
import {
  composeSteamGameDetailWithSteamHunters,
  createSteamHuntersClient,
  createSteamHuntersService,
  type SteamHuntersProfile,
} from "../../providers/steamhunters";
import { createDeckySteamHuntersTransport } from "./providers/steamhunters/backend-transport";
import { createMemoryCacheStore } from "./memory-cache";
import { readLegacyDeckyRetroAchievementsHistory } from "./decky-retroachievements-history-cache";
import {
  invalidateDeckyCompactRetroAchievementsGameState,
  loadDeckyCompactRecommendationGameState,
  readDeckyCompactGameLastKnownGoodState,
  readDeckyCompactGameState,
} from "./decky-compact-session-resources";
import { getRetroAchievementsActiveGameId } from "./decky-retroachievements-current-game";
import { RA_FOREGROUND_WAIT_MS } from "./retroachievements-data-coordinator";
import { normalizeRetroAchievementsRecentUnlocks } from "../../providers/retroachievements/mappers/normalize";
import type { RawRetroAchievementsRecentUnlockResponse } from "../../providers/retroachievements/raw-types";
import { createDeckySettingsStore, isDeckySteamHuntersPersonalDataEnabled } from "./decky-settings";
import { loadDeckyRuntimeMode, type DeckyRuntimeMode } from "./runtime-mode";
import { readDeckyStorageText, removeDeckyStorageText, writeDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";
import {
  readDeckyDashboardSnapshotState,
  deckyDashboardSnapshotStore,
  writeDeckyDashboardSnapshot,
} from "./decky-dashboard-snapshot-cache";
import {
  invalidateDeckyRetroAchievementsMasteredGameDetail,
  readDeckyRetroAchievementsMasteredGameDetail,
} from "./decky-retroachievements-mastered-detail-cache";
import { updateDeckyRetroAchievementsRankTrends } from "./decky-retroachievements-rank-trend";
import {
  preserveCachedSteamHuntersEnrichment,
  readDeckySteamGameDetailCacheEntry,
  readDeckySteamGameDetailState,
  writeDeckySteamGameDetail,
} from "./decky-steam-game-detail-cache";
import {
  createDeckySmokeTestDashboardCacheEntries,
  type DeckySmokeTestCacheMode,
} from "./smoke-test-cache";
import { loadDeckyProviderConfig } from "./providers";
import { RETROACHIEVEMENTS_PROVIDER_ID, type RetroAchievementsProviderConfig } from "../../providers/retroachievements";
import { STEAM_PROVIDER_ID, type SteamProviderConfig } from "../../providers/steam";
import { createDeckyRetroAchievementsTransport, getDeckyRetroAchievementsDataCoordinator, getDeckyRetroAchievementsGameResourceRevision, invalidateDeckyRetroAchievementsGameResource, resetDeckyRetroAchievementsTransportForTests, ensureDeckyRetroAchievementsHistoryResource, isDeckyRetroAchievementsResourceFresh, isDeckyRetroAchievementsGameResourceFresh } from "./providers/retroachievements/backend-transport";
import {
  markRetroAchievementsAuthenticatedSuccess,
  markRetroAchievementsCachedDashboardRestored,
  markRetroAchievementsRefreshFailure,
} from "./providers/retroachievements/connection";
import { createDeckySteamTransport } from "./providers/steam/backend-transport";
import {
  markSteamAuthenticatedSuccess,
  markSteamCachedDashboardRestored,
  markSteamRefreshFailure,
} from "./providers/steam/connection";
import { deckyProviderConfigStore, readDeckyProviderConfigs } from "./providers/provider-config-store";
import {
  buildDeckySteamAchievementHistorySnapshotFromSummary,
  buildDeckySteamCompletionProgressSnapshotFromSummary,
  refreshAndCacheDeckySteamLibraryAchievementProgress,
  runAndCacheDeckySteamLibraryAchievementScan,
} from "./providers/steam/library-scan";
import { reconcileSteamLibraryAchievementSummaryWithRecentGames } from "../../providers/steam/library-scan";
import { normalizeSteamCompletionProgressGames } from "../../providers/steam/mappers/normalize";
import { deckyDiagnosticLogger, logDeckyResourceRefresh } from "./decky-diagnostic-logger";
import {
  getDeckySteamLibraryAchievementScanRevision,
  deckySteamLibraryScanStore,
  readDeckySteamLibraryAchievementScanSummary,
  type SteamLibraryAchievementScanSummary,
  writeDeckySteamLibraryAchievementScanSummaryIfRevisionMatches,
} from "./providers/steam/config";
import {
  applySteamLibraryScanGameDetailMetadata,
  findSteamLibraryScanGameSummaryByAppId,
} from "./providers/steam/game-detail";
import {
  createDeckyRecentAchievementCandidate,
  createDeckyRecentAchievementCompletionProgressGameCandidate,
  createDeckyRecentAchievementRecentlyPlayedGameCandidate,
  DECKY_RECENT_ACHIEVEMENTS_LIMIT,
  finalizeDeckyRecentAchievementCandidates,
  getDeckyRecentAchievementProfileMemberSinceAt,
  getNormalizedRecentUnlockTimestamp,
  getRecentUnlockIdentity,
  maxDefinedNumber,
  rankDeckyRecentAchievements,
  selectDeckyRecentAchievementCandidates,
  selectDeckyRecentAchievementGameCandidates,
  toRecentUnlock,
  type DeckyRecentAchievementBackfillProvider,
  type DeckyRecentAchievementCandidate,
  type DeckyRecentAchievementGameCandidate,
  type DeckyRecentAchievementGameSource,
  type DeckyRecentAchievementSource,
} from "./decky-recent-achievement-history-selection";

const deckyPlatformInfo = {
  platformId: "decky",
  appName: "Achievement Companion",
} as const;
const DECKY_RECENT_ACHIEVEMENTS_STORAGE_KEY_PREFIX =
  "achievement-companion:decky:recent-achievements";
const DECKY_RECENT_ACHIEVEMENTS_BACKFILL_RECENTLY_PLAYED_LIMIT = 50;

// This service instance is shared with the Steam provider. A page can await an
// already-started optional lookup without repeating any Steam account requests.
const deckySteamHuntersService = createSteamHuntersService({
  client: createSteamHuntersClient({ transport: createDeckySteamHuntersTransport() }),
});

interface DeckyRecentAchievementDebugGameCandidate {
  readonly id: string;
  readonly title: string;
  readonly source: DeckyRecentAchievementGameSource;
  readonly unlockedCount: number;
  readonly sortEpoch?: number;
}

export const deckyPlatformCapabilities: PlatformCapabilities = {
  supportsCompactNavigation: true,
  supportsPersistentSettings: true,
  supportsSecretStorage: true,
  supportsAuthenticatedProviderTransport: true,
  supportsDiagnosticLogging: true,
  supportsSteamLibraryScan: true,
};

function createDeckyAuthenticatedProviderTransport(
  providerId: typeof RETROACHIEVEMENTS_PROVIDER_ID,
): ReturnType<typeof createDeckyRetroAchievementsTransport>;
function createDeckyAuthenticatedProviderTransport(
  providerId: typeof STEAM_PROVIDER_ID,
): ReturnType<typeof createDeckySteamTransport>;
function createDeckyAuthenticatedProviderTransport(providerId: ProviderId) {
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    return createDeckyRetroAchievementsTransport();
  }

  if (providerId === STEAM_PROVIDER_ID) {
    return createDeckySteamTransport();
  }

  throw new Error(`Unsupported provider for Decky transport factory: ${providerId}`);
}

export const deckyAuthenticatedProviderTransportFactory: AuthenticatedProviderTransportFactory<
  ReturnType<typeof createDeckyRetroAchievementsTransport> | ReturnType<typeof createDeckySteamTransport>
> = {
  create: createDeckyAuthenticatedProviderTransport,
};

const DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY =
  "achievement-companion:decky:retroachievements:subset-relationship-index:v1";

interface StoredRetroAchievementsSubsetRelationshipIndex {
  readonly version: 1;
  readonly consoles: Readonly<Record<string, RetroAchievementsSubsetRelationshipIndexState>>;
  readonly catalogues: Readonly<Record<string, RetroAchievementsSubsetCatalogueState>>;
}

const deckyRetroAchievementsSubsetRelationshipIndexStore: RetroAchievementsSubsetRelationshipIndexStore = {
  async read(consoleId) {
    const raw = readDeckyStorageText(DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY);
    if (raw === undefined) return undefined;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredRetroAchievementsSubsetRelationshipIndex>;
      if (parsed.version !== 1 || parsed.consoles === null || typeof parsed.consoles !== "object") return undefined;
      return parsed.consoles[consoleId];
    } catch {
      return undefined;
    }
  },
  async readCatalogue(consoleId) {
    const raw = readDeckyStorageText(DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY);
    if (raw === undefined) return undefined;
    try {
      const parsed = JSON.parse(raw) as Partial<StoredRetroAchievementsSubsetRelationshipIndex>;
      if (parsed.version !== 1 || parsed.catalogues === null || typeof parsed.catalogues !== "object") return undefined;
      return parsed.catalogues[consoleId];
    } catch {
      return undefined;
    }
  },
  async write(state) {
    let stored: StoredRetroAchievementsSubsetRelationshipIndex = { version: 1, consoles: {}, catalogues: {} };
    const raw = readDeckyStorageText(DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY);
    if (raw !== undefined) {
      try {
        const parsed = JSON.parse(raw) as Partial<StoredRetroAchievementsSubsetRelationshipIndex>;
        if (parsed.version === 1 && parsed.consoles !== null && typeof parsed.consoles === "object") {
          stored = {
            version: 1,
            consoles: parsed.consoles,
            catalogues: parsed.catalogues !== null && typeof parsed.catalogues === "object" ? parsed.catalogues : {},
          };
        }
      } catch {
        // Replace corrupt relationship-index storage with the next good write.
      }
    }
    const saved = writeDeckyStorageTextPreservingExisting(
      DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        consoles: { ...stored.consoles, [state.consoleId]: state },
        catalogues: stored.catalogues,
      }),
    );
    if (!saved) throw new Error("Subset checkpoint could not be saved.");
  },
  async writeCatalogue(state) {
    let stored: StoredRetroAchievementsSubsetRelationshipIndex = { version: 1, consoles: {}, catalogues: {} };
    const raw = readDeckyStorageText(DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY);
    if (raw !== undefined) {
      try {
        const parsed = JSON.parse(raw) as Partial<StoredRetroAchievementsSubsetRelationshipIndex>;
        if (parsed.version === 1 && parsed.consoles !== null && typeof parsed.consoles === "object") {
          stored = {
            version: 1,
            consoles: parsed.consoles,
            catalogues: parsed.catalogues !== null && typeof parsed.catalogues === "object" ? parsed.catalogues : {},
          };
        }
      } catch {
        // Replace corrupt relationship-index storage with the next good write.
      }
    }
    writeDeckyStorageTextPreservingExisting(
      DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        consoles: stored.consoles,
        catalogues: { ...stored.catalogues, [state.consoleId]: state },
      }),
    );
  },
  async clear() {
    removeDeckyStorageText(DECKY_RETROACHIEVEMENTS_SUBSET_RELATIONSHIP_INDEX_STORAGE_KEY);
  },
};

const retroAchievementsProvider = createRetroAchievementsProvider({
  transport: deckyAuthenticatedProviderTransportFactory.create(RETROACHIEVEMENTS_PROVIDER_ID),
  subsetRelationshipIndexStore: deckyRetroAchievementsSubsetRelationshipIndexStore,
  isResourceFresh: isDeckyRetroAchievementsResourceFresh,
  resourceFreshUntil: (path, query) => getDeckyRetroAchievementsDataCoordinator().getResource({ path, query })?.freshUntil,
  subsetDiagnostic(event, fields) {
    if (event === "subset_candidate" && readDeckyStorageText("achievement-companion:ra-subset-diagnostics") !== "true") return;
    void callDeckyBackendMethod("record_diagnostic_event", { event, providerId: RETROACHIEVEMENTS_PROVIDER_ID, ...fields }).catch(() => undefined);
  },
});
const providerRegistry = createProviderRegistry([
  retroAchievementsProvider,
  createSteamProvider({
    transport: deckyAuthenticatedProviderTransportFactory.create(STEAM_PROVIDER_ID),
    steamHuntersService: deckySteamHuntersService,
  }),
]);
export function createDeckyAppRuntime(runtimeMode: DeckySmokeTestCacheMode | "live") {
  const cacheStore =
    runtimeMode === "live"
      ? createMemoryCacheStore()
      : createMemoryCacheStore(createDeckySmokeTestDashboardCacheEntries(runtimeMode));

  return createAppRuntime({
    providerRegistry,
    platform: createDeckyPlatform(),
    cacheStore,
    loadProviderConfig: loadDeckyProviderConfig,
    ...(runtimeMode === "live" ? { getProviderAccountRevision: getDeckyAccountRevision } : {}),
    adapters: {
      diagnosticLogger: deckyDiagnosticLogger,
      providerConfigStore: deckyProviderConfigStore,
      authenticatedProviderTransportFactory: deckyAuthenticatedProviderTransportFactory,
      dashboardSnapshotStore: deckyDashboardSnapshotStore,
      steamLibraryScanStore: deckySteamLibraryScanStore,
      platformCapabilities: deckyPlatformCapabilities,
    },
  });
}

let liveDeckyAppRuntime: ReturnType<typeof createDeckyAppRuntime> | undefined;
const deckyDashboardRefreshCoordinator = createDeckyDashboardRefreshCoordinator<ResourceState<DashboardSnapshot>>();
export interface DeckyProviderDataSession {
  readonly dashboard: ResourceState<DashboardSnapshot>;
  readonly completionProgress: ResourceState<CompletionProgressSnapshot>;
  readonly achievementHistory: ResourceState<AchievementHistorySnapshot>;
  readonly steamHuntersProfile: ResourceState<SteamHuntersProfile>;
}

const deckyProviderSessionCoordinator = createDeckyProviderSessionCoordinator<DeckyProviderDataSession>();
interface DeckySteamHuntersProfileLoadEntry {
  readonly steamId: string;
  readonly promise: Promise<ResourceState<SteamHuntersProfile>>;
  state?: ResourceState<SteamHuntersProfile>;
  completedWhileDisabled?: boolean;
}
const deckySteamHuntersProfileLoadsByProviderId = new Map<ProviderId, DeckySteamHuntersProfileLoadEntry>();
const deckyRetroAchievementsGamePlaytimeRequests = new Map<string, Promise<number | undefined>>();
let deckyRetroAchievementsGamePlaytimeSessionRevision = 0;

function resetDeckyRetroAchievementsGamePlaytimeSession(): void {
  deckyRetroAchievementsGamePlaytimeSessionRevision += 1;
  deckyRetroAchievementsGamePlaytimeRequests.clear();
}

/** Loads exact playtime from the same scheduled game record as the achievement page. */
export function loadDeckyRetroAchievementsGamePlaytimeSeconds(gameId: string): Promise<number | undefined> {
  if (loadDeckyRuntimeMode() === "empty") {
    return Promise.resolve(undefined);
  }

  const sessionRevision = deckyRetroAchievementsGamePlaytimeSessionRevision;

  const requestKey = `${sessionRevision}:${gameId}`;
  const existingRequest = deckyRetroAchievementsGamePlaytimeRequests.get(requestKey);
  if (existingRequest !== undefined) {
    return existingRequest;
  }

  const queuedRequest = Promise.resolve().then(async () => {
    if (sessionRevision !== deckyRetroAchievementsGamePlaytimeSessionRevision) {
      return undefined;
    }

    const provider = providerRegistry.get(RETROACHIEVEMENTS_PROVIDER_ID);
    const providerConfig = await loadDeckyProviderConfig(RETROACHIEVEMENTS_PROVIDER_ID);
    if (provider?.loadGamePlaytimeSeconds === undefined || providerConfig === undefined) {
      return undefined;
    }

    if (sessionRevision !== deckyRetroAchievementsGamePlaytimeSessionRevision) {
      return undefined;
    }

    return provider.loadGamePlaytimeSeconds(providerConfig, gameId);
  });

  let request: Promise<number | undefined>;
  request = queuedRequest
    .then((playtimeSeconds) => {
      return sessionRevision === deckyRetroAchievementsGamePlaytimeSessionRevision ? playtimeSeconds : undefined;
    })
    .catch(() => undefined)
    .finally(() => {
      if (deckyRetroAchievementsGamePlaytimeRequests.get(requestKey) === request) {
        deckyRetroAchievementsGamePlaytimeRequests.delete(requestKey);
      }
    });
  deckyRetroAchievementsGamePlaytimeRequests.set(requestKey, request);
  return request;
}

function publishDeckyDashboardProgress(providerId: ProviderId, event: DashboardRefreshProgressEvent): void {
  deckyDashboardRefreshCoordinator.publish(providerId, event);
}
export function subscribeToDeckyDashboardProgress(providerId: ProviderId, listener: (event: DashboardRefreshProgressEvent) => void): () => void {
  return deckyDashboardRefreshCoordinator.subscribe(providerId, listener);
}

function createIdleState<T>(): ResourceState<T> {
  return {
    status: "idle",
    isStale: false,
    isRefreshing: false,
  };
}

export const initialDeckyBootstrapState = createIdleState<DashboardSnapshot>();
export const initialDeckyActivityCalendarState = createIdleState<readonly RecentUnlock[]>();
export const initialDeckyAchievementHistoryState = createIdleState<AchievementHistorySnapshot>();
export const initialDeckyCompletionProgressState = createIdleState<CompletionProgressSnapshot>();
export const initialDeckyGameDetailState = createIdleState<GameDetailSnapshot>();
export const initialDeckySteamHuntersProfileState = createIdleState<SteamHuntersProfile>();
const loadingDeckySteamHuntersProfileState: ResourceState<SteamHuntersProfile> = {
  status: "loading",
  isStale: false,
  isRefreshing: false,
};
const unavailableDeckySteamHuntersProfileState: ResourceState<SteamHuntersProfile> = {
  status: "success",
  isStale: false,
  isRefreshing: false,
};

export function createDeckyPlatform(navigation?: NavigationPort): PlatformServices {
  if (navigation === undefined) {
    return {
      info: deckyPlatformInfo,
      settingsStore: createDeckySettingsStore(),
    };
  }

  return {
    info: deckyPlatformInfo,
    settingsStore: createDeckySettingsStore(),
    navigation,
  };
}

function createDeckyAppServices(runtimeMode: DeckySmokeTestCacheMode | "live") {
  if (runtimeMode === "live") {
    if (liveDeckyAppRuntime === undefined) {
      liveDeckyAppRuntime = createDeckyAppRuntime("live");
    }

    return liveDeckyAppRuntime.services;
  }

  return createDeckyAppRuntime(runtimeMode).services;
}

export function resetDeckyAppServicesForTests(): void {
  deckyRaPresence.reset();
  resetDeckyRetroAchievementsTransportForTests();
  liveDeckyAppRuntime = undefined;
  deckyDashboardRefreshCoordinator.reset();
  deckyProviderSessionCoordinator.reset();
  deckySteamHuntersProfileLoadsByProviderId.clear();
  deckySteamHuntersService.clearCache();
}

/**
 * Resolves optional SteamHunters data against an existing Steam snapshot.
 * This deliberately does not refresh Steam user/account data.
 */
export async function loadDeckySteamHuntersEnrichedGameDetail(
  snapshot: GameDetailSnapshot,
): Promise<GameDetailSnapshot> {
  const appId = snapshot.game.appid ?? Number(snapshot.game.gameId);
  if (snapshot.game.providerId !== STEAM_PROVIDER_ID || !Number.isSafeInteger(appId) || appId <= 0) {
    return snapshot;
  }

  const accountRevision = getDeckyAccountRevision(STEAM_PROVIDER_ID);
  const steamId64 = readDeckyProviderConfigs().steam?.steamId64;
  if (snapshot.steamAccountId !== undefined && snapshot.steamAccountId !== steamId64) {
    throw new Error("Steam account changed before loading achievement details.");
  }
  const enrichment = await deckySteamHuntersService.loadGameData(appId);
  if (accountRevision !== getDeckyAccountRevision(STEAM_PROVIDER_ID)
    || steamId64 !== readDeckyProviderConfigs().steam?.steamId64) {
    throw new Error("Steam account changed while loading achievement details.");
  }
  const enrichedSnapshot = composeSteamGameDetailWithSteamHunters(snapshot, enrichment);
  const preservedSnapshot = preserveCachedSteamHuntersEnrichment(
    enrichedSnapshot,
    readDeckySteamGameDetailCacheEntry(snapshot.game.gameId)?.snapshot,
  );
  if (preservedSnapshot !== snapshot) {
    writeDeckySteamGameDetail(preservedSnapshot);
  }

  return preservedSnapshot;
}

export const loadDeckySteamHuntersApp = deckySteamHuntersService.loadAppSummary;

/**
 * Resolves the existing shared SteamHunters per-game request without applying
 * the provider's general 750ms optional-enrichment budget. Compact achievement
 * destinations use this to wait for a terminal result before rendering.
 */
export function loadDeckySteamHuntersGameData(
  appId: number,
): Promise<import("../../providers/steamhunters/types").SteamHuntersGameData | undefined> {
  return deckySteamHuntersService.loadGameData(appId);
}

/** Loads optional SteamHunters profile totals without refreshing Steam account data. */
export async function loadDeckySteamHuntersProfileState(
  steamId: string,
  onProgress?: (event: Omit<DashboardRefreshProgressEvent, "stepId"> & { readonly stepId: "steam-hunters" }) => void,
): Promise<ResourceState<SteamHuntersProfile>> {
  if (!isDeckySteamHuntersPersonalDataEnabled()) {
    return unavailableDeckySteamHuntersProfileState;
  }

  const startedAt = Date.now();
  onProgress?.({ stepId: "steam-hunters", status: "in-progress" });
  try {
    const profile = await deckySteamHuntersService.loadProfile(steamId);
    onProgress?.({ stepId: "steam-hunters", status: "complete", durationMs: Date.now() - startedAt });
    if (!isDeckySteamHuntersPersonalDataEnabled()) {
      return unavailableDeckySteamHuntersProfileState;
    }
    return {
      status: "success",
      isStale: false,
      isRefreshing: false,
      ...(profile !== undefined ? { data: profile } : {}),
    };
  } catch (error) {
    onProgress?.({ stepId: "steam-hunters", status: "failed", durationMs: Date.now() - startedAt });
    if (!isDeckySteamHuntersPersonalDataEnabled()) {
      return unavailableDeckySteamHuntersProfileState;
    }
    return {
      status: "error",
      error: {
        kind: "unknown",
        userMessage: "SteamHunters profile data is currently unavailable.",
        retryable: true,
        cause: error,
      },
      isStale: false,
      isRefreshing: false,
    };
  }
}

/** Refreshes the optional SteamHunters profile separately from Steam's API data. */
export async function refreshDeckySteamHuntersProfileState(
  steamId: string,
): Promise<ResourceState<SteamHuntersProfile>> {
  if (!isDeckySteamHuntersPersonalDataEnabled()) {
    return unavailableDeckySteamHuntersProfileState;
  }
  deckySteamHuntersProfileLoadsByProviderId.delete(STEAM_PROVIDER_ID);
  deckySteamHuntersService.clearProfileCache({ includeUnavailable: true });
  return loadSharedDeckySteamHuntersProfileState(STEAM_PROVIDER_ID, steamId);
}

/** Shares the optional personal lookup across provider entry and profile refresh. */
function loadSharedDeckySteamHuntersProfileState(
  providerId: ProviderId,
  steamId: string,
): Promise<ResourceState<SteamHuntersProfile>> {
  if (!isDeckySteamHuntersPersonalDataEnabled()) {
    return Promise.resolve(unavailableDeckySteamHuntersProfileState);
  }

  const existing = deckySteamHuntersProfileLoadsByProviderId.get(providerId);
  if (existing?.steamId === steamId && existing.completedWhileDisabled !== true) {
    return existing.promise;
  }

  let entry: DeckySteamHuntersProfileLoadEntry;
  const promise = loadDeckySteamHuntersProfileState(steamId).then((state) => {
    if (deckySteamHuntersProfileLoadsByProviderId.get(providerId) === entry) {
      entry.state = state;
      entry.completedWhileDisabled = !isDeckySteamHuntersPersonalDataEnabled();
      deckyProviderSessionCoordinator.updateSnapshot(providerId, (snapshot) => ({ ...snapshot, steamHuntersProfile: state }));
    }
    return state;
  });
  entry = { steamId, promise };
  deckySteamHuntersProfileLoadsByProviderId.set(providerId, entry);
  return promise;
}

function getDeckyRecentAchievementStorageKey(providerId: ProviderId, accountId: string): string {
  return `${DECKY_RECENT_ACHIEVEMENTS_STORAGE_KEY_PREFIX}:${providerId}:${accountId}`;
}

interface DeckyRecentAchievementRunLogger {
  log(stage: string, details: Record<string, unknown>): void;
}

function createDeckyRecentAchievementRunLogger(): DeckyRecentAchievementRunLogger {
  return {
    log(_stage: string, _details: Record<string, unknown>): void {
      return;
    },
  };
}

function readDeckyRecentAchievementHistory(storageKey: string): readonly RecentUnlock[] | undefined {
  const storedValue = readDeckyStorageText(storageKey);
  if (storedValue === undefined) {
    return undefined;
  }

  try {
    const parsedValue = JSON.parse(storedValue);
    if (!Array.isArray(parsedValue)) {
      return undefined;
    }

    return parsedValue as readonly RecentUnlock[];
  } catch {
    return undefined;
  }
}

function writeDeckyRecentAchievementHistory(
  storageKey: string,
  recentAchievements: readonly RecentUnlock[],
): void {
  const didWrite = writeDeckyStorageText(storageKey, JSON.stringify(recentAchievements));
  if (!didWrite) {
    removeDeckyStorageText(storageKey);
  }
}

function withDeckyRecentAchievements(
  snapshot: DashboardSnapshot,
  recentAchievements: readonly RecentUnlock[],
): DashboardSnapshot {
  return {
    ...snapshot,
    recentAchievements,
    recentUnlocks: recentAchievements,
  };
}

function persistDeckyRecentAchievementHistoryResult(
  snapshot: DashboardSnapshot,
  storageKey: string,
  recentAchievements: readonly RecentUnlock[],
): DashboardSnapshot {
  if (recentAchievements.length === 0) {
    removeDeckyStorageText(storageKey);
  } else {
    writeDeckyRecentAchievementHistory(storageKey, recentAchievements);
  }

  return withDeckyRecentAchievements(snapshot, recentAchievements);
}

function describeDeckyRecentAchievementCandidate(
  candidate: DeckyRecentAchievementCandidate,
): {
  readonly id: string;
  readonly title: string;
  readonly gameTitle: string;
  readonly source: DeckyRecentAchievementSource;
  readonly normalizedUnlockAt?: number;
  readonly trusted: boolean;
} {
  return {
    id: getRecentUnlockIdentity(candidate.recentUnlock),
    title: candidate.recentUnlock.achievement.title,
    gameTitle: candidate.recentUnlock.game.title,
    source: candidate.source,
    trusted: candidate.normalizedUnlockAt !== undefined,
    ...(candidate.normalizedUnlockAt !== undefined
      ? { normalizedUnlockAt: candidate.normalizedUnlockAt }
      : {}),
  };
}

function describeDeckyRecentAchievementGameCandidate(
  candidate: DeckyRecentAchievementGameCandidate,
): DeckyRecentAchievementDebugGameCandidate {
  return {
    id: candidate.gameId,
    title: candidate.title,
    source: candidate.source,
    unlockedCount: candidate.unlockedCount,
    ...(candidate.sortEpoch !== undefined ? { sortEpoch: candidate.sortEpoch } : {}),
  };
}

async function loadDeckyRecentAchievementDateRangeCandidates(args: {
  readonly provider: DeckyRecentAchievementBackfillProvider;
  readonly providerConfig: unknown;
  readonly memberSinceAt: number | undefined;
  readonly storageKey: string;
  readonly debugLog: DeckyRecentAchievementRunLogger;
}): Promise<readonly DeckyRecentAchievementCandidate[]> {
  if (args.provider.loadAchievementsEarnedBetween === undefined || args.memberSinceAt === undefined) {
    args.debugLog.log("date-range-skipped", {
      storageKey: args.storageKey,
      reason:
        args.provider.loadAchievementsEarnedBetween === undefined
          ? "missing-provider-method"
          : "missing-member-since",
    });
    return [];
  }

  const nowAt = Date.now();
  const fromEpochSeconds = Math.trunc(args.memberSinceAt / 1000);
  const toEpochSeconds = Math.trunc(nowAt / 1000);

  try {
    const recentUnlocks = await args.provider.loadAchievementsEarnedBetween(
      args.providerConfig,
      {
        fromEpochSeconds,
        toEpochSeconds,
        limit: DECKY_RECENT_ACHIEVEMENTS_LIMIT,
      },
    );
    const candidates = recentUnlocks.map((recentUnlock) =>
      createDeckyRecentAchievementCandidate(recentUnlock, "date-range"),
    );
    const selection = finalizeDeckyRecentAchievementCandidates(candidates);
    args.debugLog.log("date-range", {
      storageKey: args.storageKey,
      memberSinceAt: args.memberSinceAt,
      fromEpochSeconds,
      toEpochSeconds,
      dateRangeRecentUnlockCount: recentUnlocks.length,
      trustedCandidateCount: selection.trustedCandidates.length,
      fallbackCandidateCount: selection.fallbackCandidates.length,
      dateRangeSample: candidates.slice(0, 5).map(describeDeckyRecentAchievementCandidate),
      missingTimestampSamples: candidates
        .filter((candidate) => candidate.normalizedUnlockAt === undefined)
        .slice(0, 3)
        .map(describeDeckyRecentAchievementTimestampSources),
    });

    return candidates;
  } catch (cause) {
    args.debugLog.log("date-range-failed", {
      storageKey: args.storageKey,
      memberSinceAt: args.memberSinceAt,
      cause,
    });
    return [];
  }
}

interface DeckyRecentAchievementBackfillResult {
  readonly status: "success" | "completion-progress-failed";
  readonly candidates: readonly DeckyRecentAchievementCandidate[];
  readonly perGameProgressFetchCount: number;
  readonly perGameProgressFailureCount: number;
  readonly extractedBackfillCount: number;
}

async function loadDeckyRecentAchievementBackfillCandidates(args: {
  readonly provider: DeckyRecentAchievementBackfillProvider;
  readonly providerConfig: unknown;
  readonly snapshot: DashboardSnapshot;
  readonly storageKey: string;
  readonly debugLog: DeckyRecentAchievementRunLogger;
}): Promise<DeckyRecentAchievementBackfillResult> {
  let completionProgress: readonly NormalizedGame[];
  try {
    completionProgress = await args.provider.loadCompletionProgress(args.providerConfig);
  } catch (cause) {
    args.debugLog.log("completion-progress-failed", {
      storageKey: args.storageKey,
      cause,
    });
    return {
      status: "completion-progress-failed",
      candidates: [],
      perGameProgressFetchCount: 0,
      perGameProgressFailureCount: 0,
      extractedBackfillCount: 0,
    };
  }

  let providerRecentlyPlayedGames: readonly RecentlyPlayedGame[] = [];
  if (args.provider.loadRecentlyPlayedGames !== undefined) {
    try {
      providerRecentlyPlayedGames = await args.provider.loadRecentlyPlayedGames(
        args.providerConfig,
        {
          count: DECKY_RECENT_ACHIEVEMENTS_BACKFILL_RECENTLY_PLAYED_LIMIT,
        },
      );
    } catch (cause) {
      args.debugLog.log("recently-played-failed", { storageKey: args.storageKey, cause });
    }
  }

  const completionProgressGameCandidates = completionProgress
    .map((game) => createDeckyRecentAchievementCompletionProgressGameCandidate(game))
    .filter((game): game is DeckyRecentAchievementGameCandidate => game !== undefined);
  const snapshotRecentlyPlayedGameCandidates = args.snapshot.recentlyPlayedGames
    .map((game) =>
      createDeckyRecentAchievementRecentlyPlayedGameCandidate(
        game,
        "snapshot-recently-played",
      ),
    )
    .filter((game): game is DeckyRecentAchievementGameCandidate => game !== undefined);
  const providerRecentlyPlayedGameCandidates = providerRecentlyPlayedGames
    .map((game) =>
      createDeckyRecentAchievementRecentlyPlayedGameCandidate(game, "recently-played"),
    )
    .filter((game): game is DeckyRecentAchievementGameCandidate => game !== undefined);
  args.debugLog.log("candidate-sources", {
    storageKey: args.storageKey,
    completionProgressCount: completionProgress.length,
    completionProgressSample: completionProgressGameCandidates.slice(0, 5).map(
      describeDeckyRecentAchievementGameCandidate,
    ),
    providerRecentlyPlayedCount: providerRecentlyPlayedGames.length,
    providerRecentlyPlayedSample: providerRecentlyPlayedGameCandidates.slice(0, 5).map(
      describeDeckyRecentAchievementGameCandidate,
    ),
    snapshotRecentlyPlayedCount: args.snapshot.recentlyPlayedGames.length,
    snapshotRecentlyPlayedSample: snapshotRecentlyPlayedGameCandidates.slice(0, 5).map(
      describeDeckyRecentAchievementGameCandidate,
    ),
  });
  const candidateGames = selectDeckyRecentAchievementGameCandidates([
    ...completionProgressGameCandidates,
    ...snapshotRecentlyPlayedGameCandidates,
    ...providerRecentlyPlayedGameCandidates,
  ]);

  args.debugLog.log("candidate-discovery", {
    storageKey: args.storageKey,
    completionProgressCount: completionProgress.length,
    providerRecentlyPlayedCount: providerRecentlyPlayedGames.length,
    snapshotRecentlyPlayedCount: args.snapshot.recentlyPlayedGames.length,
    candidateBackfillGameCount: candidateGames.length,
    candidateBackfillSample: candidateGames.slice(0, 5).map((game) => ({
      id: game.gameId,
      title: game.title,
      source: game.source,
      unlockedCount: game.unlockedCount,
      sortEpoch: game.sortEpoch,
    })),
    containsDonkeyKongCountry: candidateGames.some((game) =>
      game.title.toLowerCase().includes("donkey kong country"),
    ),
  });

  if (candidateGames.length === 0) {
    args.debugLog.log("no-candidates", {
      storageKey: args.storageKey,
      baselineRecentAchievementCount: args.snapshot.recentAchievements.length,
      baselineRecentAchievementSample: args.snapshot.recentAchievements
        .slice(0, 5)
        .map((recentUnlock) =>
          describeDeckyRecentAchievementCandidate(
            createDeckyRecentAchievementCandidate(recentUnlock, "live-recent"),
          ),
        ),
    });
    return {
      status: "success",
      candidates: [],
      perGameProgressFetchCount: 0,
      perGameProgressFailureCount: 0,
      extractedBackfillCount: 0,
    };
  }

  const candidates: DeckyRecentAchievementCandidate[] = [];
  let perGameProgressFailureCount = 0;
  let extractedBackfillCount = 0;

  for (const candidateGame of candidateGames) {
    try {
      const gameDetail = await args.provider.loadGameProgress(args.providerConfig, candidateGame.gameId);
      const gameBackfillCandidates = gameDetail.achievements
        .filter((achievement) => achievement.isUnlocked)
        .map((achievement) => toRecentUnlock(gameDetail.game, achievement))
        .map((recentUnlock) => createDeckyRecentAchievementCandidate(recentUnlock, "backfill"));

      extractedBackfillCount += gameBackfillCandidates.length;
      candidates.push(...gameBackfillCandidates);
      args.debugLog.log("game-progress", {
        storageKey: args.storageKey,
        candidateGame: {
          id: candidateGame.gameId,
          title: candidateGame.title,
          source: candidateGame.source,
          sortEpoch: candidateGame.sortEpoch,
        },
        extractedCount: gameBackfillCandidates.length,
        extractedSample: gameBackfillCandidates.slice(0, 2).map(
          describeDeckyRecentAchievementCandidate,
        ),
        missingTimestampSamples: gameBackfillCandidates
          .filter((candidate) => candidate.normalizedUnlockAt === undefined)
          .slice(0, 3)
          .map(describeDeckyRecentAchievementTimestampSources),
      });
    } catch (cause) {
      perGameProgressFailureCount += 1;
      args.debugLog.log("game-progress-failed", {
        storageKey: args.storageKey,
        candidateGame: {
          id: candidateGame.gameId,
          title: candidateGame.title,
          source: candidateGame.source,
          sortEpoch: candidateGame.sortEpoch,
        },
        cause,
      });
    }
  }

  return {
    status: "success",
    candidates,
    perGameProgressFetchCount: candidateGames.length,
    perGameProgressFailureCount,
    extractedBackfillCount,
  };
}

export function applyDeckyRecentAchievementHistory(
  snapshot: DashboardSnapshot,
): DashboardSnapshot {
  const storageKey = getDeckyRecentAchievementStorageKey(
    snapshot.profile.providerId,
    snapshot.profile.identity.accountId,
  );
  const cachedRecentAchievements = readDeckyRecentAchievementHistory(storageKey) ?? [];
  const mergedRecentAchievements = rankDeckyRecentAchievements([
    ...snapshot.recentAchievements.map((recentUnlock) =>
      createDeckyRecentAchievementCandidate(recentUnlock, "live-recent"),
    ),
    ...cachedRecentAchievements.map((recentUnlock) =>
      createDeckyRecentAchievementCandidate(recentUnlock, "cache"),
    ),
  ]);

  if (mergedRecentAchievements.length === 0) {
    removeDeckyStorageText(storageKey);
    return snapshot;
  }

  writeDeckyRecentAchievementHistory(storageKey, mergedRecentAchievements);

  return withDeckyRecentAchievements(snapshot, mergedRecentAchievements);
}

export function mergeDeckySteamLibraryScanRecentAchievements(
  snapshot: DashboardSnapshot,
  summary: SteamLibraryAchievementScanSummary | undefined,
): DashboardSnapshot {
  if (
    snapshot.profile.providerId !== STEAM_PROVIDER_ID ||
    summary === undefined ||
    (summary.unlockedAchievementsList?.length ?? 0) === 0
  ) {
    return snapshot;
  }

  const scanRecentAchievements = buildDeckySteamAchievementHistorySnapshotFromSummary({
    profile: snapshot.profile,
    summary,
  }).entries;
  const recentAchievements = rankDeckyRecentAchievements([
    ...snapshot.recentAchievements.map((recentUnlock) =>
      createDeckyRecentAchievementCandidate(recentUnlock, "live-recent"),
    ),
    ...scanRecentAchievements.map((recentUnlock) =>
      createDeckyRecentAchievementCandidate(recentUnlock, "live-recent"),
    ),
  ]);

  return withDeckyRecentAchievements(snapshot, recentAchievements);
}

function compareDeckyAchievementHistoryEntries(
  left: RecentUnlock,
  right: RecentUnlock,
): number {
  const leftTimestamp = getNormalizedRecentUnlockTimestamp(left);
  const rightTimestamp = getNormalizedRecentUnlockTimestamp(right);

  if (leftTimestamp !== undefined && rightTimestamp !== undefined && leftTimestamp !== rightTimestamp) {
    return rightTimestamp - leftTimestamp;
  }

  if (leftTimestamp !== undefined && rightTimestamp === undefined) {
    return -1;
  }

  if (leftTimestamp === undefined && rightTimestamp !== undefined) {
    return 1;
  }

  const gameTitleDelta = left.game.title.localeCompare(right.game.title);
  if (gameTitleDelta !== 0) {
    return gameTitleDelta;
  }

  const achievementTitleDelta = left.achievement.title.localeCompare(right.achievement.title);
  if (achievementTitleDelta !== 0) {
    return achievementTitleDelta;
  }

  return getRecentUnlockIdentity(left).localeCompare(getRecentUnlockIdentity(right));
}

function selectDeckyAchievementHistoryEntries(
  entries: readonly RecentUnlock[],
): readonly RecentUnlock[] {
  const seen = new Set<string>();
  const selectedEntries: RecentUnlock[] = [];

  for (const entry of [...entries].sort(compareDeckyAchievementHistoryEntries)) {
    const identity = getRecentUnlockIdentity(entry);
    if (seen.has(identity)) {
      continue;
    }

    seen.add(identity);
    selectedEntries.push(entry);

  }

  return selectedEntries;
}

function summarizeDeckyAchievementHistoryEntries(
  entries: readonly RecentUnlock[],
): AchievementHistorySnapshot["summary"] {
  const newestEntry = entries[0];
  const oldestEntry = entries[entries.length - 1];
  const newestUnlockedAt =
    newestEntry !== undefined ? getNormalizedRecentUnlockTimestamp(newestEntry) : undefined;
  const oldestUnlockedAt =
    oldestEntry !== undefined ? getNormalizedRecentUnlockTimestamp(oldestEntry) : undefined;

  return {
    unlockedCount: entries.length,
    ...(newestUnlockedAt !== undefined ? { newestUnlockedAt } : {}),
    ...(oldestUnlockedAt !== undefined ? { oldestUnlockedAt } : {}),
  };
}

function mergeDeckyAchievementHistoryWithDashboardRecent(
  history: AchievementHistorySnapshot,
  dashboard: DashboardSnapshot | undefined,
): AchievementHistorySnapshot {
  if (
    dashboard === undefined ||
    dashboard.profile.providerId !== history.providerId ||
    dashboard.profile.identity.accountId !== history.profile.identity.accountId
  ) {
    return history;
  }

  const entries = selectDeckyAchievementHistoryEntries([
    ...dashboard.recentAchievements,
    ...dashboard.recentUnlocks,
    ...history.entries,
  ]);

  const refreshedAt =
    maxDefinedNumber(history.refreshedAt, dashboard.refreshedAt) ??
    Date.now();

  return {
    ...history,
    entries,
    summary: {
      ...summarizeDeckyAchievementHistoryEntries(entries),
      unlockedCount: Math.max(history.summary.unlockedCount, entries.length),
    },
    refreshedAt,
  };
}

export async function buildDeckyRecentAchievementHistory(args: {
  readonly provider: DeckyRecentAchievementBackfillProvider | undefined;
  readonly providerConfig: unknown | undefined;
  readonly snapshot: DashboardSnapshot;
}): Promise<DashboardSnapshot> {
  const accountRevision = getDeckyAccountRevision(args.snapshot.profile.providerId);
  const persist = (snapshot: DashboardSnapshot, storageKey: string, recentAchievements: readonly RecentUnlock[]) =>
    accountRevision === getDeckyAccountRevision(snapshot.profile.providerId)
      ? persistDeckyRecentAchievementHistoryResult(snapshot, storageKey, recentAchievements)
      : snapshot;
  const debugLog = createDeckyRecentAchievementRunLogger();
  const storageKey = getDeckyRecentAchievementStorageKey(
    args.snapshot.profile.providerId,
    args.snapshot.profile.identity.accountId,
  );
  const cachedRecentAchievements = readDeckyRecentAchievementHistory(storageKey) ?? [];
  const liveRecentAchievementCandidates = args.snapshot.recentAchievements.map((recentUnlock) =>
    createDeckyRecentAchievementCandidate(recentUnlock, "live-recent"),
  );
  const cachedRecentAchievementCandidates = cachedRecentAchievements.map((recentUnlock) =>
    createDeckyRecentAchievementCandidate(recentUnlock, "cache"),
  );
  const baselineRecentAchievementCandidates = selectDeckyRecentAchievementCandidates([
    ...liveRecentAchievementCandidates,
    ...cachedRecentAchievementCandidates,
  ]);
  const baselineSelection = finalizeDeckyRecentAchievementCandidates(baselineRecentAchievementCandidates);
  const baselineRecentAchievements = baselineSelection.selectedCandidates.map(
    (candidate) => candidate.recentUnlock,
  );
  debugLog.log("start", {
    storageKey,
    liveRecentCount: args.snapshot.recentAchievements.length,
    cachedHistoryCount: cachedRecentAchievements.length,
    liveRecentSample: liveRecentAchievementCandidates.slice(0, 5).map(
      describeDeckyRecentAchievementCandidate,
    ),
  });
  debugLog.log("after-cache-merge", {
    storageKey,
    cachedHistoryCount: cachedRecentAchievements.length,
    trustedCandidateCount: baselineSelection.trustedCandidates.length,
    fallbackCandidateCount: baselineSelection.fallbackCandidates.length,
    cachedHistorySample: baselineRecentAchievementCandidates.slice(0, 3).map(
      describeDeckyRecentAchievementCandidate,
    ),
    missingTimestampSamples: baselineRecentAchievementCandidates
      .filter((candidate) => candidate.normalizedUnlockAt === undefined)
      .slice(0, 3)
      .map(describeDeckyRecentAchievementTimestampSources),
  });

  if (args.provider === undefined || args.providerConfig === undefined) {
    debugLog.log("skip-backfill", {
      storageKey,
      reason: args.provider === undefined ? "missing-provider" : "missing-config",
      baselineRecentAchievementCount: baselineRecentAchievements.length,
      baselineRecentAchievementSample: baselineRecentAchievementCandidates
        .slice(0, 5)
        .map(describeDeckyRecentAchievementCandidate),
    });
    return persist(
      args.snapshot,
      storageKey,
      baselineRecentAchievements,
    );
  }

  const memberSinceAt = getDeckyRecentAchievementProfileMemberSinceAt(args.snapshot);
  debugLog.log("profile-history-bound", {
    storageKey,
    canLoadDateRange: args.provider.loadAchievementsEarnedBetween !== undefined,
    memberSinceAt,
    memberSinceRaw: args.snapshot.profile.metrics.find((metric) =>
      metric.key === "member-since" || metric.label.toLowerCase() === "member since",
    )?.value,
  });

  let candidateSelection = baselineSelection;
  let candidateRecentAchievementCandidates = baselineRecentAchievementCandidates;
  const dateRangeRecentAchievementCandidates = await loadDeckyRecentAchievementDateRangeCandidates({
    provider: args.provider,
    providerConfig: args.providerConfig,
    memberSinceAt,
    storageKey,
    debugLog,
  });
  candidateRecentAchievementCandidates = [
    ...candidateRecentAchievementCandidates,
    ...dateRangeRecentAchievementCandidates,
  ];
  candidateSelection = finalizeDeckyRecentAchievementCandidates(candidateRecentAchievementCandidates);

  if (candidateSelection.trustedCandidates.length >= DECKY_RECENT_ACHIEVEMENTS_LIMIT) {
    const finalRecentAchievementCandidates = candidateSelection.selectedCandidates;
    const finalRecentAchievements = finalRecentAchievementCandidates.map(
      (candidate) => candidate.recentUnlock,
    );
    debugLog.log("candidate-discovery-skipped", {
      storageKey,
      reason: "date-range-satisfied",
      dateRangeTrustedCount: candidateSelection.trustedCandidates.length,
      dateRangeFallbackCount: candidateSelection.fallbackCandidates.length,
    });
    debugLog.log("final", {
      storageKey,
      mode: "date-range",
      finalRecentAchievementCount: finalRecentAchievements.length,
      trustedCandidateCount: candidateSelection.trustedCandidates.length,
      fallbackCandidateCount: candidateSelection.fallbackCandidates.length,
    });

    return persist(
      args.snapshot,
      storageKey,
      finalRecentAchievements,
    );
  }

  const backfill = await loadDeckyRecentAchievementBackfillCandidates({
    provider: args.provider,
    providerConfig: args.providerConfig,
    snapshot: args.snapshot,
    storageKey,
    debugLog,
  });
  if (backfill.status === "completion-progress-failed") {
    const finalRecentAchievements = candidateSelection.selectedCandidates.map(
      (candidate) => candidate.recentUnlock,
    );
    return persist(
      args.snapshot,
      storageKey,
      finalRecentAchievements,
    );
  }

  const finalSelection = finalizeDeckyRecentAchievementCandidates([
    ...candidateSelection.selectedCandidates,
    ...backfill.candidates,
  ]);
  const finalRecentAchievementCandidates = finalSelection.selectedCandidates;
  const finalRecentAchievements = finalRecentAchievementCandidates.map(
    (candidate) => candidate.recentUnlock,
  );
  debugLog.log("merge-before-limit", {
    storageKey,
    dateRangeTrustedCount: candidateSelection.trustedCandidates.length,
    dateRangeFallbackCount: candidateSelection.fallbackCandidates.length,
    perGameProgressFetchCount: backfill.perGameProgressFetchCount,
    perGameProgressFailureCount: backfill.perGameProgressFailureCount,
    extractedBackfillCount: backfill.extractedBackfillCount,
    mergedHistoryCountBeforeLimit:
      candidateSelection.selectedCandidates.length + backfill.candidates.length,
    trustedCandidateCount: finalSelection.trustedCandidates.length,
    fallbackCandidateCount: finalSelection.fallbackCandidates.length,
    topTrustedCandidateSample: finalSelection.trustedCandidates.slice(0, 10).map(
      describeDeckyRecentAchievementCandidate,
    ),
    mergedHistorySample: finalRecentAchievementCandidates.map(
      describeDeckyRecentAchievementCandidate,
    ),
    missingTimestampSamples: [
      ...candidateSelection.selectedCandidates,
      ...backfill.candidates,
    ]
      .filter((candidate) => candidate.normalizedUnlockAt === undefined)
      .slice(0, 5)
      .map(describeDeckyRecentAchievementTimestampSources),
  });

  if (finalRecentAchievements.length === 0) {
    removeDeckyStorageText(storageKey);
    debugLog.log("empty-after-backfill", { storageKey });
    return withDeckyRecentAchievements(
      args.snapshot,
      candidateSelection.selectedCandidates.map((candidate) => candidate.recentUnlock),
    );
  }

  debugLog.log("final", {
    storageKey,
    finalRecentAchievementCount: finalRecentAchievements.length,
  });

  return persist(
    args.snapshot,
    storageKey,
    finalRecentAchievements,
  );
}

export async function loadDeckyDashboardState(
  providerId: ProviderId,
  options?: {
    readonly forceRefresh?: boolean;
    /** Provider entry renders recent data first. History backfill is non-critical. */
    readonly skipRecentAchievementHistoryBackfill?: boolean;
    readonly onProgress?: (event: DashboardRefreshProgressEvent) => void;
  },
): Promise<ResourceState<DashboardSnapshot>> {
  const accountRevision = getDeckyAccountRevision(providerId);
  const isCurrentAccount = () => accountRevision === getDeckyAccountRevision(providerId);
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();

  if (runtimeMode === "empty") {
    return initialDeckyBootstrapState;
  }

  if (providerId === STEAM_PROVIDER_ID && options?.forceRefresh) {
    clearSteamRecentGameSnapshotLoadCache();
  }

  if (runtimeMode === "live" && providerId !== RETROACHIEVEMENTS_PROVIDER_ID && !options?.forceRefresh) {
    const cachedDashboardState = readDeckyDashboardSnapshotState(providerId);
    const config = providerId === STEAM_PROVIDER_ID && cachedDashboardState !== undefined
      ? await loadDeckyProviderConfig(providerId).catch(() => undefined) : undefined;
    if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    const ownsSavedSteamDashboard = config !== undefined && "steamId64" in config &&
      cachedDashboardState?.data?.profile.identity.accountId === config.steamId64;
    if (cachedDashboardState !== undefined && (providerId !== STEAM_PROVIDER_ID || ownsSavedSteamDashboard)) {
      if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
        markRetroAchievementsCachedDashboardRestored(cachedDashboardState.lastUpdatedAt);
      }
      if (providerId === STEAM_PROVIDER_ID) {
        markSteamCachedDashboardRestored(cachedDashboardState.lastUpdatedAt);
      }
      return cachedDashboardState;
    }
  }

  const activeRefresh = deckyDashboardRefreshCoordinator.get(providerId);
  if (activeRefresh !== undefined) {
    if (options?.onProgress === undefined) {
      return activeRefresh;
    }

    // Refreshes are coalesced by provider. Subscribe to the existing operation
    // so a screen joining it receives both its current phase and future events.
    const unsubscribe = subscribeToDeckyDashboardProgress(providerId, options.onProgress);
    try {
      return await activeRefresh;
    } finally {
      unsubscribe();
    }
  }

  const unsubscribeProgress = options?.onProgress === undefined
    ? undefined
    : subscribeToDeckyDashboardProgress(providerId, options.onProgress);

  const dashboardRefreshStartedAt = Date.now();
  console.info("[Achievement Companion][Decky] Dashboard refresh started", {
    providerId,
    mode: options?.forceRefresh ? "manual" : "initial",
  });
  void deckyDiagnosticLogger.record({
    event: "dashboard_refresh_started",
    providerId,
    mode: options?.forceRefresh ? "manual" : "initial",
  });
  const refreshPromise = (async () => {
    if (providerId === RETROACHIEVEMENTS_PROVIDER_ID && runtimeMode === "live" && options?.forceRefresh) {
      const config = await loadDeckyProviderConfig(providerId);
      if (config !== undefined && "username" in config) {
        const u = config.username;
        const coordinator = getDeckyRetroAchievementsDataCoordinator();
        await Promise.allSettled([
          { path: "API_GetUserProfile.php", query: { u } },
          { path: "API_GetUserSummary.php", query: { u, a: 0, g: 0 } },
          { path: "API_GetUserRecentAchievements.php", query: { u, m: 1440 } },
          getDeckyRetroAchievementsRecentGamesRequest(u),
          { path: "API_GetUserCompletionProgress.php", query: { u, c: 500, o: 0 } },
        ].map((request) => coordinator.refreshResource(request, { revision: accountRevision, entryPoint: "profile-manual-refresh" })));
      }
      if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    }
    const dashboardRefreshPromise = createDeckyAppServices(runtimeMode).dashboard.loadDashboard(providerId, {
      ...options,
      ...(providerId === RETROACHIEVEMENTS_PROVIDER_ID ? { forceRefresh: true } : {}),
      onProgress: (event) => { if (isCurrentAccount()) publishDeckyDashboardProgress(providerId, event); },
    });
    let state = await dashboardRefreshPromise;
    if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    if (runtimeMode === "live" && providerId === STEAM_PROVIDER_ID && state.data === undefined) {
      const saved = readDeckyDashboardSnapshotState(providerId);
      const owner = readDeckyProviderConfigs().steam?.steamId64;
      if (owner !== undefined && saved?.data?.profile.identity.accountId === owner) {
        state = { ...saved, ...(state.error !== undefined ? { error: state.error } : {}) };
      }
    }
    if (state.data === undefined) {
      publishDeckyDashboardProgress(providerId, { stepId: "finalize", status: "failed" });
      if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
        markRetroAchievementsRefreshFailure(state.error, { isShowingCachedData: false });
      }
      if (providerId === STEAM_PROVIDER_ID) {
        markSteamRefreshFailure(state.error, { isShowingCachedData: false });
      }
      console.warn("[Achievement Companion][Decky] Dashboard refresh failed", {
        providerId,
        mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        errorKind: state.error?.kind ?? "unknown",
      });
      void deckyDiagnosticLogger.record({
        event: "dashboard_refresh_failed",
        providerId,
        mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        errorKind: state.error?.kind ?? "unknown",
      });
      if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
        const saved = readDeckyDashboardSnapshotState(providerId);
        const config = await loadDeckyProviderConfig(providerId);
        if (isCurrentAccount() && saved?.data !== undefined && config !== undefined && "username" in config &&
            saved.data.profile.identity.displayName.toLocaleLowerCase() === config.username.toLocaleLowerCase()) {
          return { ...saved, ...(state.error !== undefined ? { error: state.error } : {}) };
        }
      }
      return state;
    }

    if (state.error !== undefined) {
      publishDeckyDashboardProgress(providerId, { stepId: "finalize", status: "failed" });
      if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
        markRetroAchievementsRefreshFailure(state.error, { isShowingCachedData: true });
      }
      if (providerId === STEAM_PROVIDER_ID) {
        markSteamRefreshFailure(state.error, { isShowingCachedData: true });
      }
      console.warn("[Achievement Companion][Decky] Dashboard refresh failed", {
        providerId, mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        errorKind: state.error.kind, source: "cache",
      });
      void deckyDiagnosticLogger.record({
        event: "dashboard_refresh_failed", providerId,
        mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        errorKind: state.error.kind, source: "cache",
      });
      return state;
    }

    const provider = runtimeMode === "live"
      ? (providerRegistry.get(providerId) as DeckyRecentAchievementBackfillProvider | undefined)
      : undefined;
    const providerConfig = runtimeMode === "live" ? await loadDeckyProviderConfig(providerId) : undefined;
    if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    const raUsername = providerId === RETROACHIEVEMENTS_PROVIDER_ID && providerConfig !== undefined && "username" in providerConfig
      ? providerConfig.username : undefined;
    const raResources = raUsername === undefined ? [] : [
      { path: "API_GetUserProfile.php", query: { u: raUsername } },
      { path: "API_GetUserSummary.php", query: { u: raUsername, a: 0, g: 0 } },
      { path: "API_GetUserRecentAchievements.php", query: { u: raUsername, m: 1440 } },
      getDeckyRetroAchievementsRecentGamesRequest(raUsername),
      { path: "API_GetUserCompletionProgress.php", query: { u: raUsername, c: 500, o: 0 } },
    ].map((request) => getDeckyRetroAchievementsDataCoordinator().getResource(request));
    const raDegraded = raResources.some((resource) => resource?.cacheState === "stale");
    const raFailure = raDegraded ? classifyDeckyRetroAchievementsFailure(raResources.find((resource) => resource?.error !== undefined)?.error, true) : undefined;
    if (raFailure !== undefined) markRetroAchievementsRefreshFailure(raFailure, { isShowingCachedData: true });
    const raRefreshedAt = raResources[0]?.fetchedAt;
    const refreshSource = providerId === RETROACHIEVEMENTS_PROVIDER_ID &&
      !raResources.some((resource) => resource?.cacheState === "live" && resource.fetchedAt >= dashboardRefreshStartedAt) ? "cache" : "live";
    // The dashboard/profile path deliberately uses the last-known-good library
    // summary. Refreshing every owned game's player state belongs to explicit
    // refresh, so failed or incomplete recent-game data cannot lower totals.
    const steamLibraryScanSummary = providerId === STEAM_PROVIDER_ID
      ? readDeckySteamLibraryAchievementScanSummary(providerId)
      : undefined;
    const reconciledSteamLibraryScanSummary = steamLibraryScanSummary === undefined
      ? undefined
      : reconcileSteamLibraryAchievementSummaryWithRecentGames(
          steamLibraryScanSummary,
          state.data.recentlyPlayedGames,
          new Date(state.lastUpdatedAt ?? Date.now()).toISOString(),
        );
    if (reconciledSteamLibraryScanSummary !== undefined && reconciledSteamLibraryScanSummary !== steamLibraryScanSummary) {
      const expectedRevision = getDeckySteamLibraryAchievementScanRevision();
      writeDeckySteamLibraryAchievementScanSummaryIfRevisionMatches(
        expectedRevision,
        reconciledSteamLibraryScanSummary,
      );
    }
    const snapshotWithSteamScanAchievements = mergeDeckySteamLibraryScanRecentAchievements(
      state.data,
      reconciledSteamLibraryScanSummary,
    );
    let dashboardSnapshot = providerId === RETROACHIEVEMENTS_PROVIDER_ID || options?.skipRecentAchievementHistoryBackfill === true
      ? snapshotWithSteamScanAchievements
      : await buildDeckyRecentAchievementHistory({
          provider,
          providerConfig,
          snapshot: snapshotWithSteamScanAchievements,
        });
    if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    if (raRefreshedAt !== undefined) dashboardSnapshot = { ...dashboardSnapshot, refreshedAt: raRefreshedAt,
      profile: { ...dashboardSnapshot.profile, refreshedAt: raRefreshedAt } };
    if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
      updateDeckyRetroAchievementsRankTrends(
        dashboardSnapshot.profile,
        readDeckyDashboardSnapshotState(providerId)?.data?.profile,
      );
    }
    stampDashboardSources(dashboardSnapshot);
    if (!raDegraded) writeDeckyDashboardSnapshot(dashboardSnapshot);
    publishDeckyDashboardProgress(providerId, { stepId: "finalize", status: "complete" });

    if (providerId === RETROACHIEVEMENTS_PROVIDER_ID && !raDegraded) {
      markRetroAchievementsAuthenticatedSuccess(state.lastUpdatedAt ?? Date.now());
    }
    if (providerId === STEAM_PROVIDER_ID) {
      markSteamAuthenticatedSuccess(state.lastUpdatedAt ?? Date.now());
    }

    {
      console.info("[Achievement Companion][Decky] Dashboard refresh completed", {
        providerId,
        mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        source: refreshSource,
      });
      void deckyDiagnosticLogger.record({
        event: "dashboard_refresh_completed",
        providerId,
        mode: options?.forceRefresh ? "manual" : "initial",
        durationMs: Date.now() - dashboardRefreshStartedAt,
        source: refreshSource,
      });
    }

    return {
      ...state,
      data: dashboardSnapshot,
      ...(raRefreshedAt !== undefined ? { lastUpdatedAt: raRefreshedAt } : {}),
      ...(raDegraded ? { status: "stale" as const, isStale: true,
        ...(raFailure !== undefined ? { error: raFailure } : {}) } : {}),
    };
  })();

  deckyDashboardRefreshCoordinator.start(providerId, refreshPromise);
  try {
    return await refreshPromise;
  } catch (cause) {
    if (!isCurrentAccount()) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    const errorKind = "unknown";
    const message = cause instanceof Error ? redactFrontendLogText(cause.message) : undefined;
    console.warn("[Achievement Companion][Decky] Dashboard refresh failed", {
      providerId, mode: options?.forceRefresh ? "manual" : "initial",
      durationMs: Date.now() - dashboardRefreshStartedAt, errorKind,
      ...(message !== undefined ? { message } : {}),
    });
    void deckyDiagnosticLogger.record({
      event: "dashboard_refresh_failed", providerId,
      mode: options?.forceRefresh ? "manual" : "initial",
      durationMs: Date.now() - dashboardRefreshStartedAt, errorKind,
    });
    publishDeckyDashboardProgress(providerId, { stepId: "finalize", status: "failed" });
    return {
      status: "error", isStale: false, isRefreshing: false,
      error: { kind: "unknown", providerId, retryable: true,
        userMessage: "Unable to refresh dashboard data right now.", cause },
    };
  } finally {
    deckyDashboardRefreshCoordinator.finish(providerId, refreshPromise);
    unsubscribeProgress?.();
  }
}

export async function loadDeckyCompletionProgressState(
  providerId: ProviderId,
): Promise<ResourceState<CompletionProgressSnapshot>> {
  return logDeckyResourceRefresh({ providerId, resource: "completion-progress", entryPoint: "profile", forceRefresh: false },
    () => loadDeckyCompletionProgressStateImpl(providerId));
}

async function loadDeckyCompletionProgressStateImpl(
  providerId: ProviderId,
): Promise<ResourceState<CompletionProgressSnapshot>> {
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();

  if (runtimeMode === "empty") {
    return initialDeckyCompletionProgressState;
  }

  if (providerId === STEAM_PROVIDER_ID) {
    const cachedSteamLibraryScanSummary = readDeckySteamLibraryAchievementScanSummary(providerId);
    if (cachedSteamLibraryScanSummary !== undefined && cachedSteamLibraryScanSummary.games.length > 0) {
      const parsedLastUpdatedAt = Date.parse(cachedSteamLibraryScanSummary.scannedAt);
      return {
        status: "success",
        data: mergeDeckySteamCompletionProgressWithDashboard(
          buildDeckySteamCompletionProgressSnapshotFromSummary(cachedSteamLibraryScanSummary),
          readDeckyDashboardSnapshotState(providerId)?.data,
        ),
        lastUpdatedAt: Number.isFinite(parsedLastUpdatedAt) ? parsedLastUpdatedAt : Date.now(),
        isStale: false,
        isRefreshing: false,
      };
    }
  }

  return createDeckyAppServices(runtimeMode).completionProgress.loadCompletionProgress(providerId);
}

export async function loadDeckyActivityCalendarState(
  providerId: ProviderId,
  options?: { readonly forceRefresh?: boolean },
): Promise<ResourceState<readonly RecentUnlock[]>> {
  const runtimeMode = loadDeckyRuntimeMode();
  if (runtimeMode === "empty") return initialDeckyActivityCalendarState;
  if (runtimeMode === "live" && providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const revision = getDeckyAccountRevision(providerId);
    try {
      const saved = await Promise.race([
        callDeckyBackendMethod<{ entries: readonly RawRetroAchievementsRecentUnlockResponse[]; lastSuccessAt?: number } | null>("read_retroachievements_calendar", {}),
        new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), 500); }),
      ]);
      if (revision !== getDeckyAccountRevision(providerId) || saved === null) return initialDeckyActivityCalendarState;
      return { status: "stale", data: normalizeRetroAchievementsRecentUnlocks(saved.entries), isStale: true, isRefreshing: false,
        ...(saved.lastSuccessAt !== undefined ? { lastUpdatedAt: saved.lastSuccessAt * 1000 } : {}) };
    } catch { return initialDeckyActivityCalendarState; }
    finally { if (timer !== undefined) clearTimeout(timer); }
  }
  return logDeckyResourceRefresh({ providerId, resource: "activity-calendar", entryPoint: "profile", forceRefresh: options?.forceRefresh === true },
    () => createDeckyAppServices(runtimeMode).activityCalendar.loadActivityCalendarUnlocks(providerId, options));
}

export function getDeckyCompletionProgressStateForProviderEntryInitial(
  providerId: ProviderId | undefined,
): ResourceState<CompletionProgressSnapshot> {
  return getDeckyProviderDataSessionSnapshot(providerId)?.completionProgress ??
    initialDeckyCompletionProgressState;
}

/**
 * Refresh the complete owned Steam library only for an explicit user action.
 * The underlying coordinator retains account/revision and stale-write guards.
 */
export async function refreshDeckySteamLibraryForExplicitRefresh(): Promise<
  SteamLibraryAchievementScanSummary | undefined
> {
  const config = await loadDeckyProviderConfig(STEAM_PROVIDER_ID);
  if (config === undefined || !("steamId64" in config)) {
    return readDeckySteamLibraryAchievementScanSummary(STEAM_PROVIDER_ID);
  }

  try {
    return await refreshAndCacheDeckySteamLibraryAchievementProgress(config as SteamProviderConfig);
  } catch (cause) {
    console.warn("[Achievement Companion][Steam] Explicit library refresh failed; cached library was retained", {
      error: cause instanceof Error ? cause.message : String(cause),
    });
    return readDeckySteamLibraryAchievementScanSummary(STEAM_PROVIDER_ID);
  }
}

/**
 * Runs the explicit full-library scan used for initial population and recovery.
 * This is intentionally separate from the bounded Steam dashboard refresh.
 */
export interface DeckySteamFullLibraryScanOutcome {
  readonly status: "completed" | "partial" | "error";
  readonly summary?: SteamLibraryAchievementScanSummary;
}

export async function runDeckySteamFullLibraryScan(): Promise<DeckySteamFullLibraryScanOutcome> {
  try {
    const config = await loadDeckyProviderConfig(STEAM_PROVIDER_ID);
    if (config === undefined || !("steamId64" in config)) throw new Error("Steam account is not configured.");
    const summary = await runAndCacheDeckySteamLibraryAchievementScan(config as SteamProviderConfig);
    return { status: summary.failedGameCount > 0 ? "partial" : "completed", summary };
  } catch (cause) {
    console.warn("[Achievement Companion][Steam] Full library scan failed; cached library was retained", {
      error: cause instanceof Error ? cause.message : String(cause),
    });
    const summary = readDeckySteamLibraryAchievementScanSummary(STEAM_PROVIDER_ID);
    return { status: "error", ...(summary === undefined ? {} : { summary }) };
  }
}

function summarizeProviderCompletionProgress(
  games: readonly NormalizedGame[],
): CompletionProgressSnapshot["summary"] {
  return {
    playedCount: games.length,
    unfinishedCount: games.filter((game) => game.status === "in_progress").length,
    beatenCount: games.filter((game) => game.status === "beaten").length,
    masteredCount: games.filter((game) => game.status === "mastered").length,
  };
}

function buildRetroAchievementsCompletionProgressFromDashboard(
  dashboard: ResourceState<DashboardSnapshot>,
): ResourceState<CompletionProgressSnapshot> | undefined {
  if (dashboard.data?.profile.providerId !== RETROACHIEVEMENTS_PROVIDER_ID) {
    return undefined;
  }

  const games = dashboard.data.profile.featuredGames ?? [];
  return {
    status: dashboard.status === "stale" ? "stale" : "success",
    data: {
      providerId: RETROACHIEVEMENTS_PROVIDER_ID,
      games,
      summary: summarizeProviderCompletionProgress(games),
      ...(dashboard.data.refreshedAt !== undefined ? { refreshedAt: dashboard.data.refreshedAt } : {}),
    },
    ...(dashboard.error !== undefined ? { error: dashboard.error } : {}),
    ...(dashboard.lastUpdatedAt !== undefined ? { lastUpdatedAt: dashboard.lastUpdatedAt } : {}),
    isStale: dashboard.isStale,
    isRefreshing: false,
  };
}

async function createDeckyProviderDataSession(
  providerId: ProviderId,
  refreshOnEntry = false,
): Promise<DeckyProviderDataSession> {
  const accountRevision = getDeckyAccountRevision(providerId);
  const assertCurrentAccount = () => {
    if (accountRevision !== getDeckyAccountRevision(providerId)) throw new Error("Account settings changed during loading.");
  };
  // One QAM profile visit prepares the dashboard, Games, Activity, and optional
  // SteamHunters profile data. The full library scan remains its own operation.
  const calendarPromise = providerId === RETROACHIEVEMENTS_PROVIDER_ID
    ? loadDeckyActivityCalendarState(providerId).then(saved =>
        refreshOnEntry ? refreshRaEntryActivity(accountRevision, saved) : saved)
    : Promise.resolve(initialDeckyActivityCalendarState);
  let dashboard: ResourceState<DashboardSnapshot> = await loadDeckyDashboardState(providerId, {
    forceRefresh: refreshOnEntry || providerId !== RETROACHIEVEMENTS_PROVIDER_ID,
    skipRecentAchievementHistoryBackfill: true,
  });

  assertCurrentAccount();
  // Start the compact suggestion alongside the remaining profile work. It needs
  // one game's achievement schema, which the account profile does not contain.
  const recommendationGameId = providerId === RETROACHIEVEMENTS_PROVIDER_ID && dashboard.data !== undefined
    ? getRetroAchievementsActiveGameId(dashboard.data.profile)
      ?? dashboard.data.recentlyPlayedGames[0]?.gameId
    : undefined;
  const recommendationPromise = recommendationGameId !== undefined &&
    readDeckyCompactGameState(providerId, recommendationGameId) === undefined
    ? loadDeckyCompactRecommendationGameState(
        recommendationGameId,
        () => loadDeckyGameDetailState(providerId, recommendationGameId, {
          forceRefresh: false,
          recommendationOnly: true,
          entryPoint: "profile-up-next-prefetch",
        }),
      ).catch(() => undefined)
    : Promise.resolve(undefined);
  const completionProgressPromise = Promise.resolve(
    buildRetroAchievementsCompletionProgressFromDashboard(dashboard),
  ).then((derivedState) => derivedState ?? loadDeckyCompletionProgressState(providerId));
  // Profile entry has recent activity, not a complete lifetime-history claim.
  // Historical import belongs to the explicit Activity/history entry.
  const profileData = dashboard.data;
  const achievementHistoryPromise: Promise<ResourceState<AchievementHistorySnapshot>> =
    providerId === RETROACHIEVEMENTS_PROVIDER_ID && profileData !== undefined
      ? calendarPromise.then((calendar): ResourceState<AchievementHistorySnapshot> => {
          const entries = selectDeckyAchievementHistoryEntries([
            ...profileData.recentUnlocks, ...(calendar.data ?? []),
          ]);
          return {
            status: dashboard.status === "stale" ? "stale" : "success",
            data: { providerId, profile: profileData.profile, entries,
              summary: summarizeDeckyAchievementHistoryEntries(entries), sourceLabel: "Recent achievement preview",
              ...(profileData.refreshedAt !== undefined ? { refreshedAt: profileData.refreshedAt } : {}),
            }, isStale: dashboard.isStale, isRefreshing: false,
            ...(dashboard.lastUpdatedAt !== undefined ? { lastUpdatedAt: dashboard.lastUpdatedAt } : {}),
          };
        })
      : loadDeckyAchievementHistoryState(providerId, {
          ...(profileData !== undefined ? { profile: profileData.profile, dashboard } : {}),
          ...(providerId === STEAM_PROVIDER_ID && profileData !== undefined
            ? { previewOnMiss: profileData.recentUnlocks } : {}),
        });
  const steamHuntersProfilePromise = providerId === STEAM_PROVIDER_ID && dashboard.data !== undefined && isDeckySteamHuntersPersonalDataEnabled()
    ? loadSharedDeckySteamHuntersProfileState(providerId, dashboard.data.profile.identity.accountId)
    : Promise.resolve(unavailableDeckySteamHuntersProfileState);
  const [completionProgress, achievementHistory, steamHuntersProfile, calendar] = await Promise.all([
    completionProgressPromise,
    achievementHistoryPromise,
    steamHuntersProfilePromise,
    calendarPromise,
    recommendationPromise,
  ]);

  assertCurrentAccount();
  if (dashboard.data !== undefined && calendar.data !== undefined) {
    dashboard = { ...dashboard, data: { ...dashboard.data, activityCalendarUnlocks: calendar.data } };
  }
  const dashboardWithRecentHistory =
    dashboard.data !== undefined &&
    achievementHistory.data !== undefined &&
    achievementHistory.data.entries.length > 0
      ? {
          ...dashboard,
          data: withDeckyRecentAchievements(
            dashboard.data,
            providerId === RETROACHIEVEMENTS_PROVIDER_ID
              ? raDashboardPreview(achievementHistory.data.entries)
              : achievementHistory.data.entries.slice(0, DECKY_RECENT_ACHIEVEMENTS_LIMIT),
          ),
        }
      : dashboard;

  if (dashboardWithRecentHistory.status === "success" && dashboardWithRecentHistory.error === undefined) {
    stampDashboardSources(dashboardWithRecentHistory.data!);
    writeDeckyDashboardSnapshot(dashboardWithRecentHistory.data!);
  }

  return {
    dashboard: dashboardWithRecentHistory,
    completionProgress,
    achievementHistory,
    steamHuntersProfile: isDeckySteamHuntersPersonalDataEnabled()
      ? steamHuntersProfile
      : unavailableDeckySteamHuntersProfileState,
  };
}

/** Starts a fresh provider-profile load for each QAM provider entry. */
export function startDeckyProviderProfileDataSession(providerId: ProviderId): void {
  deckyProviderSessionCoordinator.invalidate(providerId);
  deckySteamHuntersProfileLoadsByProviderId.delete(providerId);
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    resetDeckyRetroAchievementsGamePlaytimeSession();
  }
  if (providerId === STEAM_PROVIDER_ID) {
    deckySteamHuntersService.clearProfileCache();
  }
}

const dashboardSourceRevisions = new WeakMap<DashboardSnapshot, string | undefined>();
function stampDashboardSources(snapshot: DashboardSnapshot): void {
  const config = readDeckyProviderConfigs().retroAchievements;
  if (snapshot.profile.providerId === RETROACHIEVEMENTS_PROVIDER_ID && config !== undefined)
    dashboardSourceRevisions.set(snapshot, snapshot.canonicalSourceRevision);
}
/** A retained presentation is reusable only while all required canonical records are fresh. */
function isDeckyRetroAchievementsDashboardFresh(): boolean {
  const session = getDeckyProviderDataSessionSnapshot(RETROACHIEVEMENTS_PROVIDER_ID);
  const config = readDeckyProviderConfigs().retroAchievements;
  if (session?.dashboard.data === undefined || config === undefined) return false;
  const u = config.username;
  if (dashboardSourceRevisions.get(session.dashboard.data) !== getDeckyRetroAchievementsProfileResourceRevision(u)) return false;
  const requests = [
    { path: "API_GetUserProfile.php", query: { u } },
    { path: "API_GetUserRecentAchievements.php", query: { u, m: 1440 } },
    getDeckyRetroAchievementsRecentGamesRequest(u),
    { path: "API_GetUserCompletionProgress.php", query: { u, c: 500, o: 0 } },
  ];
  const coordinator = getDeckyRetroAchievementsDataCoordinator();
  return requests.every((request) => {
    const resource = coordinator.getResource(request);
    return resource !== undefined && resource.cacheState !== "stale" &&
      resource.fetchedAt <= Date.now() && Date.now() < resource.freshUntil;
  });
}

export function isDeckyRetroAchievementsProfileFresh(): boolean {
  if (!isDeckyRetroAchievementsDashboardFresh() || !deckyRaPresence.fresh()) return false;
  const snapshot = getDeckyProviderDataSessionSnapshot(RETROACHIEVEMENTS_PROVIDER_ID)?.dashboard.data;
  if (snapshot === undefined) return false;
  const presented = deckyRaPresence.project(snapshot);
  const gameId = getRetroAchievementsActiveGameId(presented.profile) ?? deckyRaPresence.preferredGameId(presented);
  return gameId === undefined || isDeckyRetroAchievementsGameResourceFresh(gameId);
}

export function loadDeckyProviderDataSession(providerId: ProviderId, refreshOnEntry = false): Promise<DeckyProviderDataSession> {
  return deckyProviderSessionCoordinator.load(providerId, id => createDeckyProviderDataSession(id, refreshOnEntry));
}

function getDeckyProviderDataSessionSnapshot(providerId: ProviderId | undefined): DeckyProviderDataSession | undefined {
  return deckyProviderSessionCoordinator.getSnapshot(providerId);
}

// Keep the full set in the calendar and a bounded preview in the dashboard cache.
// Retain enough rows for either award mode even if the other dominates the feed.
function raDashboardPreview(entries: readonly RecentUnlock[]): readonly RecentUnlock[] {
  const counts = new Map<string | undefined, number>();
  return entries.filter(entry => {
    const mode = entry.achievement.unlockMode;
    const count = counts.get(mode) ?? 0;
    if (count >= DECKY_RECENT_ACHIEVEMENTS_LIMIT) return false;
    counts.set(mode, count + 1);
    return true;
  });
}

// A game-progress request can invalidate the history coordinator while the profile
// is loading. Keep this entry's result scoped to its session and account revision.
async function refreshRaEntryActivity(revision: number, saved: ResourceState<readonly RecentUnlock[]>) {
  const providerId = RETROACHIEVEMENTS_PROVIDER_ID;
  if (loadDeckyRuntimeMode() !== "live" || revision !== getDeckyAccountRevision(providerId)) return saved;
  try {
    if (saved.data !== undefined) {
      const result = await callDeckyBackendMethod<DeckyRaHistoryResponse>("synchronize_retroachievements_history",
        { refreshIntent: "explicit", entryPoint: "qam-entry" });
      if (revision !== getDeckyAccountRevision(providerId)) return saved;
      if (result?.history?.complete && !result.partial && !result.error && Array.isArray(result.history.entries)) {
        const coordinator = getDeckyRetroAchievementsDataCoordinator();
        const checkpoint = { path: "history-checkpoint" };
        if (!coordinator.isResourcePending(checkpoint)) coordinator.invalidateResource(checkpoint);
        return { status: "success" as const, data: normalizeRetroAchievementsRecentUnlocks(result.history.entries),
          lastUpdatedAt: result.history.lastSuccessAt * 1000, isStale: false, isRefreshing: false };
      }
    }
    // A new account has no verified calendar. Ask for the latest awards by
    // count so the first visit doesn't start a lifetime import.
    const resource = await getDeckyRetroAchievementsDataCoordinator().refreshResource<{
      RecentAchievements?: Record<string, Record<string, RawRetroAchievementsRecentUnlockResponse & {
        ID?: number; DateAwarded?: string; HardcoreAchieved?: number;
      }>>;
    }>({ path: "API_GetUserSummary.php", query: { a: 50, g: 10 } }, { revision, entryPoint: "qam-entry" });
    if (revision !== getDeckyAccountRevision(providerId)) return saved;
    const awards = Object.values(resource.payload.RecentAchievements ?? {}).flatMap(game => Object.values(game))
      .flatMap(row => row.ID && row.GameID && row.DateAwarded
        ? [{ ...row, AchievementID: row.ID, Date: row.DateAwarded, HardcoreMode: row.HardcoreAchieved ?? 0 }]
        : []);
    // A summary can add recent awards but cannot disprove older unlocks.
    const recent = normalizeRetroAchievementsRecentUnlocks(awards);
    return { ...saved, data: selectDeckyAchievementHistoryEntries([...recent, ...(saved.data ?? [])]) };
  } catch {
    return saved;
  }
}

export function loadDeckyDashboardStateForProviderEntry(
  providerId: ProviderId,
  presenceTrigger: PresenceTrigger = "qam-entry",
  refreshOnEntry = false,
): Promise<ResourceState<DashboardSnapshot>> {
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID && getDeckyProviderDataSessionSnapshot(providerId) !== undefined &&
      !isDeckyRetroAchievementsDashboardFresh()) deckyProviderSessionCoordinator.invalidate(providerId);
  const entry = loadDeckyProviderDataSession(providerId, refreshOnEntry).then(async (session) => {
    if (providerId !== RETROACHIEVEMENTS_PROVIDER_ID || session.dashboard.data === undefined) return session.dashboard;
    const revision = getDeckyAccountRevision(providerId);
    await deckyRaPresence.ensure(presenceTrigger);
    if (revision !== getDeckyAccountRevision(providerId)) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
    let data = deckyRaPresence.project(session.dashboard.data);
    const activeGameId = getRetroAchievementsActiveGameId(data.profile);
    const gameId = activeGameId ?? deckyRaPresence.preferredGameId(data);
    if (gameId !== undefined) {
      const gameState = await loadDeckyCompactRecommendationGameState(gameId,
        () => loadDeckyGameDetailState(providerId, gameId, { forceRefresh: false, recommendationOnly: true, entryPoint: "presence-entry-current-game" }));
      if (revision !== getDeckyAccountRevision(providerId)) return createDeckyAccountChangedState<DashboardSnapshot>(providerId);
      if (gameState.data !== undefined && gameState.data.game.gameId === gameId) {
        deckyRaPresence.rememberGame(gameState.data.game);
        data = deckyRaPresence.project(session.dashboard.data);
        if (activeGameId !== undefined && activeGameId === gameId) data = { ...data, currentGame: gameState.data.game };
      }
    }
    return { ...session.dashboard, data };
  });
  if (providerId !== RETROACHIEVEMENTS_PROVIDER_ID) return entry;
  const revision = getDeckyAccountRevision(providerId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<ResourceState<DashboardSnapshot>>((resolve) => {
    timer = setTimeout(() => {
      if (revision !== getDeckyAccountRevision(providerId)) {
        resolve(createDeckyAccountChangedState(providerId));
        return;
      }
      const config = readDeckyProviderConfigs().retroAchievements;
      const saved = readDeckyDashboardSnapshotState(providerId);
      if (config !== undefined && "username" in config && saved?.data !== undefined &&
          saved.data.profile.identity.displayName.toLocaleLowerCase() === config.username.toLocaleLowerCase()) {
        resolve({ ...saved, error: { kind: "network", providerId, retryable: true,
          userMessage: "Showing saved RetroAchievements data. Live loading did not finish in time." } });
      } else {
        resolve({ status: "error", isStale: false, isRefreshing: false,
          error: { kind: "network", providerId, retryable: true,
            userMessage: "RetroAchievements is temporarily unavailable. Try again later." } });
      }
    }, RA_FOREGROUND_WAIT_MS);
  });
  return Promise.race([entry, deadline]).finally(() => { if (timer !== undefined) clearTimeout(timer); });
}

export function getDeckyDashboardStateForProviderEntryInitial(
  providerId: ProviderId | undefined,
): ResourceState<DashboardSnapshot> {
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID && !isDeckyRetroAchievementsProfileFresh()) return initialDeckyBootstrapState;
  const state = getDeckyProviderDataSessionSnapshot(providerId)?.dashboard ?? initialDeckyBootstrapState;
  return providerId === RETROACHIEVEMENTS_PROVIDER_ID && state.data !== undefined
    ? { ...state, data: deckyRaPresence.project(state.data) } : state;
}

export function loadDeckyAchievementHistoryStateForProviderEntry(
  providerId: ProviderId,
): Promise<ResourceState<AchievementHistorySnapshot>> {
  return loadDeckyProviderDataSession(providerId).then((session) =>
    providerId === RETROACHIEVEMENTS_PROVIDER_ID
      ? loadDeckyAchievementHistoryState(providerId, {
          ...(session.dashboard.data !== undefined ? { profile: session.dashboard.data.profile, dashboard: session.dashboard } : {}),
        })
      : session.achievementHistory);
}

export function getDeckySteamHuntersProfileStateForProviderEntryInitial(
  providerId: ProviderId | undefined,
): ResourceState<SteamHuntersProfile> {
  if (!isDeckySteamHuntersPersonalDataEnabled()) {
    return unavailableDeckySteamHuntersProfileState;
  }
  if (providerId !== undefined) {
    const profileLoad = deckySteamHuntersProfileLoadsByProviderId.get(providerId);
    const session = getDeckyProviderDataSessionSnapshot(providerId);
    if (profileLoad !== undefined &&
        (session?.dashboard.data === undefined || session.dashboard.data.profile.identity.accountId === profileLoad.steamId)) {
      return profileLoad.completedWhileDisabled === true
        ? loadingDeckySteamHuntersProfileState
        : profileLoad.state ?? loadingDeckySteamHuntersProfileState;
    }
    if (session?.steamHuntersProfile === unavailableDeckySteamHuntersProfileState &&
        session.dashboard.data !== undefined && providerId === STEAM_PROVIDER_ID) {
      return loadingDeckySteamHuntersProfileState;
    }
  }
  return getDeckyProviderDataSessionSnapshot(providerId)?.steamHuntersProfile ?? initialDeckySteamHuntersProfileState;
}

export function loadDeckySteamHuntersProfileStateForProviderEntry(
  providerId: ProviderId,
): Promise<ResourceState<SteamHuntersProfile>> {
  if (!isDeckySteamHuntersPersonalDataEnabled()) {
    return Promise.resolve(unavailableDeckySteamHuntersProfileState);
  }
  return loadDeckyProviderDataSession(providerId).then((session) => {
    if (!isDeckySteamHuntersPersonalDataEnabled()) {
      return unavailableDeckySteamHuntersProfileState;
    }
    if (session.dashboard.data !== undefined && providerId === STEAM_PROVIDER_ID) {
      return loadSharedDeckySteamHuntersProfileState(providerId, session.dashboard.data.profile.identity.accountId);
    }
    return unavailableDeckySteamHuntersProfileState;
  });
}

/**
 * A library scan owns the complete collection and its classifications. The live
 * dashboard owns the exact recently-played set returned by the same bounded
 * refresh used by QAM. Overlay its current fields and project any newly observed
 * recent game into Quick Access All Games without mutating the saved scan.
 */
export function mergeDeckySteamCompletionProgressWithDashboard(
  completionProgress: CompletionProgressSnapshot,
  dashboard: DashboardSnapshot | undefined,
): CompletionProgressSnapshot {
  if (
    completionProgress.providerId !== STEAM_PROVIDER_ID ||
    dashboard?.profile.providerId !== STEAM_PROVIDER_ID
  ) {
    return completionProgress;
  }

  const recentlyPlayedByGameId = new Map(
    dashboard.recentlyPlayedGames.map((game) => [game.gameId, game]),
  );
  const recentlyPlayedByAppId = new Map(
    dashboard.recentlyPlayedGames
      .filter((game) => game.appid !== undefined)
      .map((game) => [game.appid!, game]),
  );
  const games = completionProgress.games.map((game) => {
    const recentlyPlayed =
      (game.appid !== undefined ? recentlyPlayedByAppId.get(game.appid) : undefined) ??
      recentlyPlayedByGameId.get(game.gameId);
    if (recentlyPlayed === undefined) {
      return game;
    }

    return {
      ...game,
      gameId: recentlyPlayed.gameId,
      title: recentlyPlayed.title,
      ...(recentlyPlayed.achievementStateIsComplete === true
        ? { summary: recentlyPlayed.summary }
        : {}),
      ...(recentlyPlayed.appid !== undefined ? { appid: recentlyPlayed.appid } : {}),
      ...(recentlyPlayed.platformLabel !== undefined
        ? { platformLabel: recentlyPlayed.platformLabel }
        : {}),
      ...(recentlyPlayed.systemIconUrl !== undefined
        ? { systemIconUrl: recentlyPlayed.systemIconUrl }
        : {}),
      ...(recentlyPlayed.coverImageUrl !== undefined
        ? { coverImageUrl: recentlyPlayed.coverImageUrl }
        : {}),
      ...(recentlyPlayed.boxArtImageUrl !== undefined
        ? { boxArtImageUrl: recentlyPlayed.boxArtImageUrl }
        : {}),
      ...(recentlyPlayed.metrics !== undefined ? { metrics: recentlyPlayed.metrics } : {}),
      ...(recentlyPlayed.playtimeForeverMinutes !== undefined
        ? { playtimeForeverMinutes: recentlyPlayed.playtimeForeverMinutes }
        : {}),
      ...(recentlyPlayed.playtimeTwoWeeksMinutes !== undefined
        ? { playtimeTwoWeeksMinutes: recentlyPlayed.playtimeTwoWeeksMinutes }
        : {}),
      ...(recentlyPlayed.playtimeDeckForeverMinutes !== undefined
        ? { playtimeDeckForeverMinutes: recentlyPlayed.playtimeDeckForeverMinutes }
        : {}),
      ...(recentlyPlayed.lastPlayedAt !== undefined
        ? { lastPlayedAt: recentlyPlayed.lastPlayedAt }
        : {}),
    } satisfies NormalizedGame;
  });
  const knownGameIds = new Set(games.flatMap((game) => [
    game.gameId,
    ...(game.appid !== undefined ? [String(game.appid)] : []),
  ]));
  const appendedGames: NormalizedGame[] = [];
  for (const recentlyPlayed of dashboard.recentlyPlayedGames) {
    const identities = [
      recentlyPlayed.gameId,
      ...(recentlyPlayed.appid !== undefined ? [String(recentlyPlayed.appid)] : []),
    ];
    if (identities.some((identity) => knownGameIds.has(identity))) {
      continue;
    }

    const normalized = normalizeSteamCompletionProgressGames([recentlyPlayed])[0];
    if (normalized === undefined) {
      continue;
    }
    const totalCount = recentlyPlayed.summary.totalCount;
    appendedGames.push({
      ...normalized,
      ...(recentlyPlayed.systemIconUrl !== undefined ? { systemIconUrl: recentlyPlayed.systemIconUrl } : {}),
      ...(recentlyPlayed.boxArtImageUrl !== undefined ? { boxArtImageUrl: recentlyPlayed.boxArtImageUrl } : {}),
      ...(recentlyPlayed.metrics !== undefined ? { metrics: recentlyPlayed.metrics } : {}),
      ...(recentlyPlayed.achievementStateIsComplete !== undefined
        ? { achievementStateIsComplete: recentlyPlayed.achievementStateIsComplete }
        : {}),
      ...(recentlyPlayed.achievementStateIsComplete === true && totalCount !== undefined
        ? {
            status: totalCount > 0 ? normalized.status : "locked",
            hasAchievements: totalCount > 0,
            scanStatus: totalCount > 0 ? "scanned" : "no-achievements",
          }
        : {}),
    });
    for (const identity of identities) knownGameIds.add(identity);
  }
  const projectedGames = [...games, ...appendedGames];
  const projectedSummary = appendedGames.length === 0
    ? completionProgress.summary
    : {
        playedCount: projectedGames.filter((game) =>
          (game.playtimeForeverMinutes ?? 0) > 0 ||
          (game.playtimeTwoWeeksMinutes ?? 0) > 0 ||
          (game.playtimeDeckForeverMinutes ?? 0) > 0 ||
          game.hasAchievements === true
        ).length,
        unfinishedCount: projectedGames.filter((game) =>
          game.scanStatus === "scanned" &&
          (game.summary.totalCount ?? 0) > 0 &&
          game.summary.unlockedCount < (game.summary.totalCount ?? 0)
        ).length,
        beatenCount: projectedGames.filter((game) =>
          game.scanStatus !== undefined && game.scanStatus !== "scanned"
        ).length,
        masteredCount: projectedGames.filter((game) =>
          game.scanStatus === "scanned" &&
          (game.summary.totalCount ?? 0) > 0 &&
          game.summary.unlockedCount >= (game.summary.totalCount ?? 0)
        ).length,
      };

  return {
    ...completionProgress,
    games: projectedGames,
    summary: projectedSummary,
    ...(dashboard.refreshedAt !== undefined ? { refreshedAt: dashboard.refreshedAt } : {}),
  };
}

interface DeckyHistoryOptions {
  readonly forceRefresh?: boolean;
  readonly profile?: NormalizedProfile;
  readonly dashboard?: ResourceState<DashboardSnapshot>;
  readonly previewOnMiss?: readonly RecentUnlock[];
}

export async function loadDeckyAchievementHistoryState(
  providerId: ProviderId,
  options?: DeckyHistoryOptions,
): Promise<ResourceState<AchievementHistorySnapshot>> {
  return logDeckyResourceRefresh({ providerId, resource: "achievement-history", entryPoint: "profile", forceRefresh: options?.forceRefresh === true },
    () => loadDeckyAchievementHistoryStateImpl(providerId, options));
}

async function loadDeckyAchievementHistoryStateImpl(
  providerId: ProviderId,
  options?: DeckyHistoryOptions,
): Promise<ResourceState<AchievementHistorySnapshot>> {
  const accountRevision = getDeckyAccountRevision(providerId);
  const isCurrentAccount = () => accountRevision === getDeckyAccountRevision(providerId);
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();

  if (runtimeMode === "empty") {
    return initialDeckyAchievementHistoryState;
  }

  if (runtimeMode === "live" && providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const savedConfig = readDeckyProviderConfigs().retroAchievements;
    const savedProfile = options?.profile ?? options?.dashboard?.data?.profile ?? readDeckyDashboardSnapshotState(providerId)?.data?.profile;
    const legacy = savedConfig === undefined ? undefined : readLegacyDeckyRetroAchievementsHistory(savedConfig.username);
    const legacyFallback: ResourceState<AchievementHistorySnapshot> | undefined = legacy !== undefined && savedProfile !== undefined &&
      savedProfile.identity.accountId === legacy.profile.identity.accountId ? {
        status: "stale", data: { ...legacy,
          sourceLabel: legacy.refreshedAt === undefined ? "Saved history import" :
            `${legacy.sourceLabel.split("->")[0]!.trim()} -> ${new Date(legacy.refreshedAt).toLocaleDateString()}` },
        ...(legacy.refreshedAt !== undefined ? { lastUpdatedAt: legacy.refreshedAt } : {}), isStale: true, isRefreshing: false,
        error: { kind: "network", providerId, retryable: true, userMessage: "Showing saved history while the canonical import is unavailable." },
      } : undefined;
    try {
      const dashboard = options?.dashboard ?? await loadDeckyDashboardStateForProviderEntry(providerId);
      const profile = options?.profile ?? dashboard.data?.profile;
      if (profile === undefined) return { status: "error", isStale: false, isRefreshing: false,
        error: { kind: "auth", providerId, retryable: false, userMessage: "Open your RetroAchievements profile before importing history." } };
      const response = await Promise.race([
        ensureDeckyRetroAchievementsHistoryResource<{
          history?: { entries: readonly RawRetroAchievementsRecentUnlockResponse[]; memberSince: number; through: number; lastSuccessAt: number; complete: boolean };
          partial?: boolean; error?: { status?: number; category?: string }; status?: number;
        }>().then((resource) => ({ ...resource.payload,
          ...(resource.cacheState === "stale" && resource.payload.error === undefined
            ? { error: { category: "saved_fallback" } } : {}),
        })),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("History entry deadline")), RA_FOREGROUND_WAIT_MS); }),
      ]);
      if (!isCurrentAccount()) return createDeckyAccountChangedState(providerId);
      const checkpoint = response.history;
      if (checkpoint === undefined || !Array.isArray(checkpoint.entries)) return legacyFallback !== undefined
        ? { ...legacyFallback, error: classifyDeckyRetroAchievementsFailure(response, true) }
        : { status: "error", isStale: false, isRefreshing: false, error: classifyDeckyRetroAchievementsFailure(response) };
      return presentDeckyRaHistory({ ...response, history: checkpoint }, profile, dashboard.data);
    } catch (cause) {
      return legacyFallback !== undefined ? { ...legacyFallback, error: classifyDeckyRetroAchievementsFailure(cause, true) }
        : { status: "error", isStale: false, isRefreshing: false, error: classifyDeckyRetroAchievementsFailure(cause) };
    } finally { if (timer !== undefined) clearTimeout(timer); }
  }

  if (providerId === STEAM_PROVIDER_ID) {
    const cachedSteamLibraryScanSummary = readDeckySteamLibraryAchievementScanSummary(providerId);
    if (
      cachedSteamLibraryScanSummary !== undefined &&
      (cachedSteamLibraryScanSummary.unlockedAchievementsList?.length ?? 0) > 0
    ) {
      const dashboardState = options?.dashboard ?? await loadDeckyDashboardState(providerId);
      if (!isCurrentAccount()) return createDeckyAccountChangedState<AchievementHistorySnapshot>(providerId);
      if (dashboardState.data !== undefined) {
        const parsedLastUpdatedAt = Date.parse(cachedSteamLibraryScanSummary.scannedAt);
        const history = mergeDeckyAchievementHistoryWithDashboardRecent(
          buildDeckySteamAchievementHistorySnapshotFromSummary({
            profile: dashboardState.data.profile,
            summary: cachedSteamLibraryScanSummary,
          }),
          dashboardState.data,
        );
        return {
          status: "success",
          data: history,
          lastUpdatedAt: Number.isFinite(parsedLastUpdatedAt) ? parsedLastUpdatedAt : Date.now(),
          isStale: false,
          isRefreshing: false,
        };
      }
    }
  }

  let historyState = await createDeckyAppServices(runtimeMode).achievementHistory.loadAchievementHistory(
    providerId,
    {
      ...(options?.forceRefresh === true ? { forceRefresh: true } : {}),
      ...(options?.profile !== undefined ? { profile: options.profile } : {}),
      ...(options?.previewOnMiss !== undefined ? { previewOnMiss: options.previewOnMiss } : {}),
    },
  );
  if (!isCurrentAccount()) return createDeckyAccountChangedState<AchievementHistorySnapshot>(providerId);
  if (historyState.isStale && options?.previewOnMiss === undefined) {
    historyState = await createDeckyAppServices(runtimeMode).achievementHistory.loadAchievementHistory(
      providerId,
      {
        forceRefresh: true,
        ...(options?.profile !== undefined ? { profile: options.profile } : {}),
      },
    );
  }

  if (historyState.data === undefined) {
    return historyState;
  }

  const dashboardState = options?.dashboard ?? await loadDeckyDashboardState(providerId);
  if (!isCurrentAccount()) return createDeckyAccountChangedState<AchievementHistorySnapshot>(providerId);
  const mergedHistory = mergeDeckyAchievementHistoryWithDashboardRecent(
    historyState.data,
    dashboardState.data,
  );
  const lastUpdatedAt =
    maxDefinedNumber(
      historyState.lastUpdatedAt,
      historyState.data.refreshedAt,
      dashboardState.lastUpdatedAt,
      dashboardState.data?.refreshedAt,
      mergedHistory.refreshedAt,
    ) ?? Date.now();

  return {
    ...historyState,
    data: mergedHistory,
    lastUpdatedAt,
  };
}

type DeckyRaHistoryResponse = { history: { entries: readonly RawRetroAchievementsRecentUnlockResponse[]; memberSince: number; through: number; lastSuccessAt: number; complete: boolean }; partial?: boolean; error?: unknown };
function presentDeckyRaHistory(response: DeckyRaHistoryResponse, profile: NormalizedProfile, dashboard?: DashboardSnapshot): ResourceState<AchievementHistorySnapshot> {
  const providerId = RETROACHIEVEMENTS_PROVIDER_ID;
  const checkpoint = response.history;
  const entries = [...normalizeRetroAchievementsRecentUnlocks(checkpoint.entries)].sort((a, b) =>
        (getNormalizedRecentUnlockTimestamp(b) ?? 0) - (getNormalizedRecentUnlockTimestamp(a) ?? 0));
      const partial = response.partial === true || !checkpoint.complete;
      const history: AchievementHistorySnapshot = { providerId, profile, entries,
        summary: { unlockedCount: entries.length }, refreshedAt: checkpoint.lastSuccessAt * 1000,
        sourceLabel: partial
          ? `Partial history import — verified through ${new Date(checkpoint.through * 1000).toLocaleDateString()}`
          : `Member since ${new Date(checkpoint.memberSince * 1000).toLocaleDateString()} -> ${new Date(checkpoint.through * 1000).toLocaleDateString()}`,
      };
      const data = mergeDeckyAchievementHistoryWithDashboardRecent(history, dashboard);
      return { status: response.error === undefined ? "success" : "stale", data,
        lastUpdatedAt: checkpoint.lastSuccessAt * 1000, isStale: response.error !== undefined, isRefreshing: false,
        ...(response.error !== undefined ? { error: classifyDeckyRetroAchievementsFailure(response.error, true) } : {}),
      };
}

export function getDeckyAchievementHistoryStateForProviderEntryInitial(
  providerId: ProviderId | undefined,
): ResourceState<AchievementHistorySnapshot> {
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    const resource = getDeckyRetroAchievementsDataCoordinator().getResource<DeckyRaHistoryResponse>({ path: "history-checkpoint" });
    const dashboard = readDeckyDashboardSnapshotState(providerId)?.data;
    if (resource?.payload.history !== undefined && dashboard !== undefined && resource.cacheState !== "stale" &&
        resource.freshUntil > Date.now() && resource.fetchedAt <= Date.now()) {
      return presentDeckyRaHistory(resource.payload, dashboard.profile, dashboard);
    }
    return initialDeckyAchievementHistoryState;
  }
  return getDeckyProviderDataSessionSnapshot(providerId)?.achievementHistory ??
    initialDeckyAchievementHistoryState;
}

function describeDeckyRecentAchievementTimestampSources(
  candidate: DeckyRecentAchievementCandidate,
): Record<string, unknown> {
  return {
    id: getRecentUnlockIdentity(candidate.recentUnlock),
    achievementUnlockedAt: candidate.recentUnlock.achievement.unlockedAt,
    recentUnlockUnlockedAt: candidate.recentUnlock.unlockedAt,
    normalizedUnlockAt: candidate.normalizedUnlockAt,
    source: candidate.source,
  };
}

/** Optional Community work starts only when its section is entered. Core rows remain frozen. */
export async function loadDeckyRaGameTimings(gameId: string) {
  const revision = getDeckyAccountRevision("retroachievements");
  const config = await loadDeckyProviderConfig("retroachievements");
  if (!config || !("username" in config) || revision !== getDeckyAccountRevision("retroachievements")) return;
  const stats = await retroAchievementsProvider.loadGameTimings(config, gameId);
  if (revision === getDeckyAccountRevision("retroachievements")) return stats;
}

export async function loadDeckyRetroAchievementsCommunityDetail(
  snapshot: GameDetailSnapshot,
): Promise<ResourceState<GameDetailSnapshot>> {
  const providerId = RETROACHIEVEMENTS_PROVIDER_ID;
  const revision = getDeckyAccountRevision(providerId);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const config = await loadDeckyProviderConfig(providerId);
    if (config === undefined || !("username" in config)) throw new Error("Missing RetroAchievements account.");
    const stats = await Promise.race([
      retroAchievementsProvider.loadCommunityStats(config, snapshot),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Community deadline")), RA_FOREGROUND_WAIT_MS); }),
    ]);
    if (revision !== getDeckyAccountRevision(providerId)) return createDeckyAccountChangedState(providerId);
    return { status: "success", data: { ...snapshot, game: { ...snapshot.game,
      ...(stats !== undefined ? { communityStats: stats } : {}),
    } }, isStale: false, isRefreshing: false };
  } catch {
    return { status: "error", error: { kind: "network", providerId, retryable: true,
      userMessage: "Community data is temporarily unavailable. Try again later." }, isStale: false, isRefreshing: false };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function loadDeckyGameDetailState(
  providerId: ProviderId,
  gameId: string,
  options?: {
    readonly forceRefresh?: boolean;
    readonly entryPoint?: string;
    readonly recommendationOnly?: boolean;
    readonly publishCloud?: boolean;
  },
): Promise<ResourceState<GameDetailSnapshot>> {
  return logDeckyResourceRefresh({ providerId, resource: "game-detail", entryPoint: options?.entryPoint ?? "game-page", gameId, forceRefresh: options?.forceRefresh ?? providerId !== RETROACHIEVEMENTS_PROVIDER_ID },
    async () => {
      if (providerId !== RETROACHIEVEMENTS_PROVIDER_ID) return loadDeckyGameDetailStateImpl(providerId, gameId, options);
      const revision = getDeckyAccountRevision(providerId);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try { return await Promise.race([loadDeckyGameDetailStateImpl(providerId, gameId, options),
        new Promise<ResourceState<GameDetailSnapshot>>((resolve) => {
          timer = setTimeout(() => {
            if (revision !== getDeckyAccountRevision(providerId)) { resolve(createDeckyAccountChangedState(providerId)); return; }
            const saved = readDeckyCompactGameLastKnownGoodState(providerId, gameId);
            const error = { kind: "network" as const, providerId, retryable: true,
              userMessage: "RetroAchievements loading did not finish in time. Try again later." };
            resolve(saved?.data !== undefined ? { ...saved, status: "stale", isStale: true, isRefreshing: false, error }
              : { status: "error", isStale: false, isRefreshing: false, error });
          }, RA_FOREGROUND_WAIT_MS);
        }),
      ]); } finally { if (timer !== undefined) clearTimeout(timer); }
    });
}

async function loadDeckyGameDetailStateImpl(
  providerId: ProviderId,
  gameId: string,
  options?: { readonly forceRefresh?: boolean; readonly recommendationOnly?: boolean; readonly publishCloud?: boolean },
): Promise<ResourceState<GameDetailSnapshot>> {
  const revision = getDeckyAccountRevision(providerId);
  const catalogViewer = options?.publishCloud !== false && loadDeckyRuntimeMode() === "live" ? readDeckySteamShortcutViewer() : undefined;
  const state = await loadDeckyGameDetailStateRaw(providerId, gameId, options);
  if (revision === getDeckyAccountRevision(providerId) && state.status === "success" && state.data !== undefined
    && (providerId !== RETROACHIEVEMENTS_PROVIDER_ID || state.data.canonicalSourceRevision === getDeckyRetroAchievementsGameResourceRevision(gameId))) {
    publishDeckyGameDetail(state.data);
    if (catalogViewer !== undefined && catalogViewer === readDeckySteamShortcutViewer() && loadDeckyRuntimeMode() === "live"
      && state.data.game.providerId === providerId && state.data.game.gameId === gameId) {
      const detail = state.data;
      const catalog = cloudGameDetailCatalog(detail);
      contributeCloudCatalog(catalog);
      if (catalog && !state.isStale) {
        const mode = readDeckySettings().retroAchievementsAchievementMode;
        syncComparison(catalogViewer, detail.game.title, () => catalogViewer === readDeckySteamShortcutViewer()
          && revision === getDeckyAccountRevision(providerId) && loadDeckyRuntimeMode() === "live"
          && (providerId !== RETROACHIEVEMENTS_PROVIDER_ID || (mode === readDeckySettings().retroAchievementsAchievementMode
            && detail.canonicalSourceRevision === getDeckyRetroAchievementsGameResourceRevision(gameId))), () => {
          if (providerId === "steam") return comparisonSet("steam", gameId, "standard", detail.achievements.map(a => ({
            strID: a.achievementId, bAchieved: a.isUnlocked, strName: a.title, strDescription: "", strImage: "", bHidden: false, rtUnlocked: 0,
          })));
          const projection = projectNativeRetroAchievementsDetail(gameId, gameId, mode, detail);
          if (projection.status !== "ready") throw Error("Incomplete RA progress");
          return retroComparisonSet([projection], mode);
        });
      }
    }
  }
  return state;
}

async function loadDeckyGameDetailStateRaw(
  providerId: ProviderId,
  gameId: string,
  options?: { readonly forceRefresh?: boolean; readonly recommendationOnly?: boolean },
): Promise<ResourceState<GameDetailSnapshot>> {
  const accountRevision = getDeckyAccountRevision(providerId);
  const isCurrentAccount = () => accountRevision === getDeckyAccountRevision(providerId);
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();

  if (runtimeMode === "empty") {
    return initialDeckyGameDetailState;
  }

  const retroAchievementsConfig = runtimeMode === "live" && providerId === RETROACHIEVEMENTS_PROVIDER_ID
    ? await loadDeckyProviderConfig(providerId)
    : undefined;
  if (!isCurrentAccount()) return createDeckyAccountChangedState<GameDetailSnapshot>(providerId);
  const retroAchievementsUsername = retroAchievementsConfig !== undefined && "username" in retroAchievementsConfig
    ? retroAchievementsConfig.username
    : undefined;
  if (runtimeMode === "live" && providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    if (retroAchievementsConfig === undefined) {
      return { status: "error", error: { kind: "auth", userMessage: "RetroAchievements credentials are required.", retryable: false, providerId }, isStale: false, isRefreshing: false };
    }
    try {
      const snapshot = await retroAchievementsProvider.loadGameProgressForRecommendations(
        retroAchievementsConfig as RetroAchievementsProviderConfig,
        gameId,
        { forceRefresh: options?.forceRefresh === true,
          activeViewing: (() => {
            const saved = readDeckyDashboardSnapshotState(providerId)?.data;
            return saved !== undefined && getRetroAchievementsActiveGameId(projectRaPresence(saved, deckyRaPresence.read()).profile) === gameId;
          })(),
        },
      );
      if (!isCurrentAccount()) return createDeckyAccountChangedState<GameDetailSnapshot>(providerId);
      if (snapshot.game.status !== "mastered") invalidateDeckyRetroAchievementsMasteredGameDetail(gameId);
      const resource = getDeckyRetroAchievementsDataCoordinator().getResource({
        path: "API_GetGameInfoAndUserProgress.php", query: { g: gameId, a: 1 },
      });
      const refreshedAt = resource?.fetchedAt ?? snapshot.refreshedAt ?? Date.now();
      const stale = resource?.cacheState === "stale";
      return { status: stale ? "stale" : "success", data: { ...snapshot, refreshedAt }, lastUpdatedAt: refreshedAt,
        isStale: stale, isRefreshing: false,
        ...(stale ? { error: classifyDeckyRetroAchievementsFailure(resource?.error, true) } : {}),
      };
    } catch (cause) {
      if (!isCurrentAccount()) return createDeckyAccountChangedState<GameDetailSnapshot>(providerId);
      const statusCode = typeof cause === "object" && cause !== null && "statusCode" in cause
        ? cause.statusCode
        : undefined;
      const legacy = retroAchievementsUsername === undefined ? undefined
        : readDeckyRetroAchievementsMasteredGameDetail(retroAchievementsUsername, gameId);
      if (legacy?.data !== undefined) return { ...legacy, status: "stale", isStale: true,
        error: classifyDeckyRetroAchievementsFailure(cause, true) };
      if (statusCode === 429) {
        const retryAfterMs = "retryAfterMs" in (cause as object) && typeof (cause as { retryAfterMs?: unknown }).retryAfterMs === "number"
          ? (cause as { retryAfterMs: number }).retryAfterMs
          : undefined;
        return { status: "error", error: { kind: "rate_limit", userMessage: "RetroAchievements is temporarily rate limited. Try again later.", retryable: true, providerId, ...(retryAfterMs !== undefined ? { retryAfterMs } : {}) }, isStale: false, isRefreshing: false };
      }
      if (statusCode === 401 || statusCode === 403) return { status: "error", error: {
        kind: "auth", userMessage: "Check your RetroAchievements credentials in Account settings.", retryable: false, providerId,
      }, isStale: false, isRefreshing: false };
      return { status: "error", error: { kind: "unknown", userMessage: "RetroAchievements game data is temporarily unavailable.", retryable: true, providerId, cause }, isStale: false, isRefreshing: false };
    }
  }

  const state = await createDeckyAppServices(runtimeMode).gameDetail.loadGameDetail(
    providerId,
    gameId,
    {
      forceRefresh: options?.forceRefresh ?? true,
      ...(options?.recommendationOnly === true ? { recommendationOnly: true } : {}),
    },
  );

  if (!isCurrentAccount()) return createDeckyAccountChangedState<GameDetailSnapshot>(providerId);
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    return state;
  }
  if (providerId !== STEAM_PROVIDER_ID) {
    return state;
  }

  // Core loading hydrates saved provider settings. Only then can the durable
  // snapshot's owner be checked, including the first offline load after restart.
  const cachedSteamGameDetailState = runtimeMode === "live"
    ? readDeckySteamGameDetailState(gameId)
    : undefined;

  if (state.data === undefined) {
    return cachedSteamGameDetailState === undefined
      ? state
      : {
        ...cachedSteamGameDetailState,
        ...(state.error !== undefined ? { error: state.error } : {}),
      };
  }

  const cachedSteamLibraryScanSummary = readDeckySteamLibraryAchievementScanSummary(providerId);
  const patchedGameDetail = cachedSteamLibraryScanSummary === undefined
    ? state.data
    : applySteamLibraryScanGameDetailMetadata(state.data, cachedSteamLibraryScanSummary);

  if (cachedSteamLibraryScanSummary !== undefined && patchedGameDetail !== state.data) {
    const cachedGameSummary = findSteamLibraryScanGameSummaryByAppId(
      cachedSteamLibraryScanSummary,
      state.data.game.appid ?? Number.parseInt(state.data.game.gameId, 10),
    );
    console.debug("[Achievement Companion][Steam]", {
      operation: "loadGameDetail",
      appid: patchedGameDetail.game.appid,
      cachedTitle: cachedGameSummary?.title,
      originalTitle: state.data.game.title,
      resolvedTitle: patchedGameDetail.game.title,
      hasCachedIcon: cachedGameSummary?.iconUrl !== undefined,
      hasResolvedIcon:
        patchedGameDetail.game.coverImageUrl !== undefined || patchedGameDetail.game.boxArtImageUrl !== undefined,
    });
  }

  // Persist only successful live data; a failed refresh must not replace a
  // last-known-good offline snapshot with partial or stale provider data.
  const preservedGameDetail = preserveCachedSteamHuntersEnrichment(
    { ...patchedGameDetail, ...(readDeckyProviderConfigs().steam?.steamId64 ? { steamAccountId: readDeckyProviderConfigs().steam!.steamId64 } : {}) },
    cachedSteamGameDetailState?.data,
  );
  if (state.status === "success" && state.error === undefined) {
    writeDeckySteamGameDetail(preservedGameDetail);
  }

  return {
    ...state,
    data: preservedGameDetail,
  };
}

/** Loads optional RA parent-linked child games without changing the normal game-detail snapshot. */
export const readDeckyRetroAchievementsVerifiedSubsets = (game: NormalizedGame) => retroAchievementsProvider.readVerifiedRelatedGames(game);
export const subscribeDeckyRetroAchievementsSubsetRelationships = (listener: () => void) => retroAchievementsProvider.subscribeSubsetRelationships(listener);
export const readDeckyRetroAchievementsSubsetDiscoveryStatus = (consoleId: string) => retroAchievementsProvider.getSubsetDiscoveryStatus(consoleId);

export async function loadDeckyRetroAchievementsRelatedGames(
  game: NormalizedGame,
  options?: { readonly forceRefresh?: boolean; readonly continueDiscovery?: boolean },
): Promise<ResourceState<readonly RelatedGameSummary[]>> {
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();
  if (runtimeMode === "empty" || game.providerId !== RETROACHIEVEMENTS_PROVIDER_ID) {
    return createIdleState<readonly RelatedGameSummary[]>();
  }

  return logDeckyResourceRefresh({ providerId: RETROACHIEVEMENTS_PROVIDER_ID, resource: "related-games", entryPoint: "qam-game", gameId: game.gameId, forceRefresh: options?.forceRefresh === true },
    async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const operation = options?.continueDiscovery === true ? (async () => {
          const config = await loadDeckyProviderConfig(RETROACHIEVEMENTS_PROVIDER_ID);
          if (config === undefined || !("username" in config) || game.platformId === undefined) throw new Error("Missing subset identity.");
          await retroAchievementsProvider.resumeSubsetDiscovery(config, game.platformId);
          const children = await retroAchievementsProvider.readVerifiedRelatedGames(game);
          const data = await retroAchievementsProvider.loadRelatedGameProgress(config, game, children);
          return { status: "success" as const, data, isStale: false, isRefreshing: false };
        })() : createDeckyAppServices(runtimeMode).relatedGames.loadRelatedGames(
      RETROACHIEVEMENTS_PROVIDER_ID,
      game,
      { forceRefresh: runtimeMode === "live" || options?.forceRefresh === true },
      );
        const state = await Promise.race([operation, new Promise<ResourceState<readonly RelatedGameSummary[]>>((resolve) => {
        timer = setTimeout(() => resolve({ status: "error", isStale: false, isRefreshing: false,
          error: { kind: "network", providerId: RETROACHIEVEMENTS_PROVIDER_ID, retryable: true,
            userMessage: "Subset discovery has not finished. Retry to resume its saved checkpoint." } }), RA_FOREGROUND_WAIT_MS);
      })]);
        const discovery = game.platformId === undefined ? undefined : retroAchievementsProvider.getSubsetDiscoveryStatus(game.platformId);
        if (state.data !== undefined && discovery?.complete === false) return { ...state, status: "stale" as const, isStale: true,
          error: { kind: "network" as const, providerId: RETROACHIEVEMENTS_PROVIDER_ID, retryable: true,
            userMessage: `Console catalogue: ${discovery.verified}/${discovery.total} verified.` } };
        return state;
      } finally { if (timer !== undefined) clearTimeout(timer); }
    });
}

/** Clears the cached RA relationship index; the next parent-game visit rebuilds it. */
export async function clearDeckyRetroAchievementsRelatedGameIndex(): Promise<void> {
  const runtimeMode: DeckyRuntimeMode = loadDeckyRuntimeMode();
  if (runtimeMode === "empty") return;
  await createDeckyAppServices(runtimeMode).relatedGames.clearRelatedGameIndex(
    RETROACHIEVEMENTS_PROVIDER_ID,
  );
}

/** Recheck a played game before showing another locked recommendation. */
export function invalidateDeckyRetroAchievementsGameProgress(gameId: string): void {
  invalidateDeckyRetroAchievementsGameResource(gameId);
  retroAchievementsProvider.invalidateGameProgressCache(gameId);
  invalidateDeckyCompactRetroAchievementsGameState(gameId);
}

subscribeDeckyAccountRevision((providerId) => {
  deckyDashboardRefreshCoordinator.invalidate(providerId);
  startDeckyProviderProfileDataSession(providerId);
  if (providerId === STEAM_PROVIDER_ID) clearSteamRecentGameSnapshotLoadCache();
  if (providerId === RETROACHIEVEMENTS_PROVIDER_ID) retroAchievementsProvider.invalidateGameProgressCache();
});
