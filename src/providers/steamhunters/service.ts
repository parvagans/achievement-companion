import { createSteamHuntersClient, SteamHuntersRequestError, type SteamHuntersClient } from "./client";
import {
  normalizeSteamHuntersAchievementGroups,
  normalizeSteamHuntersAchievements,
  normalizeSteamHuntersApp,
  normalizeSteamHuntersProfile,
} from "./normalize";
import type { SteamHuntersGameData, SteamHuntersProfile } from "./types";
import { hasMeaningfulSteamHuntersProfile } from "./profile-availability";
import { readBoundedCache, writeBoundedCache } from "../../core/bounded-cache";

interface CacheEntry<T> {
  readonly value: T;
  readonly expiresAt: number;
}

export interface SteamHuntersService {
  loadAppSummary(appId: number): Promise<SteamHuntersGameData["app"] | undefined>;
  loadGameData(appId: number): Promise<SteamHuntersGameData | undefined>;
  loadProfile(steamId: string): Promise<SteamHuntersProfile | undefined>;
  clearProfileCache(options?: { readonly includeUnavailable?: boolean }): void;
  clearCache(): void;
}

export interface CreateSteamHuntersServiceOptions {
  readonly client?: SteamHuntersClient;
  readonly cacheTtlMs?: number;
  readonly now?: () => number;
}

const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1_000;
const MAX_UNAVAILABLE_PROFILE_CACHE_TTL_MS = 2 * 60 * 1_000;
const MAX_GAME_CACHE_ENTRIES = 200;

function validAppId(appId: number): boolean {
  return Number.isSafeInteger(appId) && appId > 0;
}

function validSteamId(steamId: string): boolean {
  return /^\d{15,20}$/.test(steamId);
}

function readFresh<TKey, TValue>(
  cache: ReadonlyMap<TKey, CacheEntry<TValue>>,
  key: TKey,
  now: number,
): TValue | undefined {
  const entry = cache.get(key);
  return entry !== undefined && entry.expiresAt > now ? entry.value : undefined;
}

export function createSteamHuntersService(
  options: CreateSteamHuntersServiceOptions = {},
): SteamHuntersService {
  const client = options.client ?? createSteamHuntersClient();
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const now = options.now ?? Date.now;
  const appCache = new Map<number, CacheEntry<SteamHuntersGameData["app"]>>();
  const achievementCache = new Map<number, CacheEntry<SteamHuntersGameData["achievements"]>>();
  const groupCache = new Map<number, CacheEntry<SteamHuntersGameData["groups"]>>();
  const pendingLoads = new Map<number, Promise<SteamHuntersGameData | undefined>>();
  const profileCache = new Map<string, CacheEntry<SteamHuntersProfile>>();
  const unavailableProfileCache = new Map<string, number>();
  const pendingProfileLoads = new Map<string, Promise<SteamHuntersProfile | undefined>>();

  // Native panels only need the public app record. Share it with the QAM
  // detail request without fetching the achievement list or groups twice.
  const pendingApps = new Map<number, Promise<SteamHuntersGameData["app"] | undefined>>();

  function loadApp(appId: number): Promise<SteamHuntersGameData["app"] | undefined> {
    if (!validAppId(appId)) return Promise.resolve(undefined);
    const pending = pendingApps.get(appId);
    if (pending) return pending;
    const request = fetchApp(appId).catch(() => undefined).finally(() => {
      if (pendingApps.get(appId) === request) pendingApps.delete(appId);
    });
    pendingApps.set(appId, request);
    return request;
  }

  async function fetchApp(appId: number): Promise<SteamHuntersGameData["app"] | undefined> {
    const cached = readBoundedCache(appCache, appId, now(), MAX_GAME_CACHE_ENTRIES)?.value;
    if (cached !== undefined) {
      return cached;
    }

    const normalized = normalizeSteamHuntersApp(await client.loadApp(appId));
    if (normalized === undefined || normalized.appId !== appId) {
      return undefined;
    }

    writeBoundedCache(appCache, appId, { value: normalized, expiresAt: now() + cacheTtlMs }, now(), MAX_GAME_CACHE_ENTRIES);
    return normalized;
  }

  async function loadAchievements(appId: number): Promise<SteamHuntersGameData["achievements"]> {
    const cached = readBoundedCache(achievementCache, appId, now(), MAX_GAME_CACHE_ENTRIES)?.value;
    if (cached !== undefined) {
      return cached;
    }

    const normalized = normalizeSteamHuntersAchievements(await client.loadAchievements(appId));
    writeBoundedCache(achievementCache, appId, { value: normalized, expiresAt: now() + cacheTtlMs }, now(), MAX_GAME_CACHE_ENTRIES);
    return normalized;
  }

  async function loadGroups(appId: number): Promise<SteamHuntersGameData["groups"]> {
    const cached = readBoundedCache(groupCache, appId, now(), MAX_GAME_CACHE_ENTRIES)?.value;
    if (cached !== undefined) {
      return cached;
    }

    const normalized = normalizeSteamHuntersAchievementGroups(await client.loadGroups(appId));
    writeBoundedCache(groupCache, appId, { value: normalized, expiresAt: now() + cacheTtlMs }, now(), MAX_GAME_CACHE_ENTRIES);
    return normalized;
  }

  return {
    loadAppSummary: loadApp,
    loadGameData(appId) {
      if (!validAppId(appId)) {
        return Promise.resolve(undefined);
      }

      const pending = pendingLoads.get(appId);
      if (pending !== undefined) {
        return pending;
      }

      const load = (async () => {
        try {
          const app = await loadApp(appId);
          if (app === undefined) {
            return undefined;
          }

          const [achievementResult, groupResult] = await Promise.allSettled([
            loadAchievements(appId),
            // Group metadata is optional; Steam achievements remain usable if this endpoint is unavailable.
            loadGroups(appId),
          ]);
          return {
            app,
            achievements: achievementResult.status === "fulfilled" ? achievementResult.value : [],
            groups: groupResult.status === "fulfilled" ? groupResult.value : [],
            achievementsAvailable: achievementResult.status === "fulfilled",
            groupsAvailable: groupResult.status === "fulfilled",
          };
        } catch {
          // Missing games and transient network failures are normal optional-enrichment outcomes.
          return undefined;
        } finally {
          pendingLoads.delete(appId);
        }
      })();

      pendingLoads.set(appId, load);
      return load;
    },
    loadProfile(steamId) {
      if (!validSteamId(steamId)) {
        return Promise.resolve(undefined);
      }

      const unavailableUntil = unavailableProfileCache.get(steamId);
      if (unavailableUntil !== undefined && unavailableUntil > now()) {
        return Promise.resolve(undefined);
      }

      const cached = readFresh(profileCache, steamId, now());
      if (cached !== undefined) {
        return Promise.resolve(cached);
      }

      const pending = pendingProfileLoads.get(steamId);
      if (pending !== undefined) {
        return pending;
      }

      const load = (async () => {
        try {
          const normalized = normalizeSteamHuntersProfile(await client.loadProfile(steamId));
          const profile = normalized === undefined ? undefined : { steamId, ...normalized };
          if (hasMeaningfulSteamHuntersProfile(profile)) {
            profileCache.set(steamId, { value: profile, expiresAt: now() + cacheTtlMs });
            return profile;
          }

          unavailableProfileCache.set(steamId, now() + Math.min(cacheTtlMs, MAX_UNAVAILABLE_PROFILE_CACHE_TTL_MS));
          return undefined;
        } catch (error) {
          if (error instanceof SteamHuntersRequestError && error.category === "http" && error.statusCode === 404) {
            unavailableProfileCache.set(steamId, now() + Math.min(cacheTtlMs, MAX_UNAVAILABLE_PROFILE_CACHE_TTL_MS));
            return undefined;
          }
          throw error;
        } finally {
          pendingProfileLoads.delete(steamId);
        }
      })();

      pendingProfileLoads.set(steamId, load);
      return load;
    },
    clearProfileCache(options) {
      profileCache.clear();
      if (options?.includeUnavailable === true) {
        unavailableProfileCache.clear();
      }
    },
    clearCache() {
      appCache.clear();
      achievementCache.clear();
      groupCache.clear();
      pendingApps.clear();
      pendingLoads.clear();
      profileCache.clear();
      unavailableProfileCache.clear();
      pendingProfileLoads.clear();
    },
  };
}
