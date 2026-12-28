import type { NormalizedGame, RecentlyPlayedGame } from "@core/domain";
import { getSteamHuntersAchievementGroupKind, type SteamHuntersGameEnrichment } from "../../providers/steamhunters";

const STEAM_STORE_ITEM_ASSETS_BASE_URL =
  "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

function buildSteamStoreArtworkUrl(appId: number, fileName: string): string {
  return `${STEAM_STORE_ITEM_ASSETS_BASE_URL}/${Math.trunc(appId)}/${fileName}`;
}

export function getSteamCompactGameArtworkUrl(
  game: Pick<RecentlyPlayedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
): string | undefined {
  return (
    game.boxArtImageUrl ??
    game.coverImageUrl ??
    (game.appid !== undefined ? buildSteamStoreArtworkUrl(game.appid, "header.jpg") : undefined)
  );
}

export function getSteamQamCoverArtworkSources(
  game: Pick<RecentlyPlayedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
): { readonly src?: string; readonly fallbackSrc?: string } {
  const fallbackSrc = getSteamCompactGameArtworkUrl(game);
  const src = game.appid !== undefined ? buildSteamStoreArtworkUrl(game.appid, "library_600x900.jpg") : fallbackSrc;
  return {
    ...(src === undefined ? {} : { src }),
    ...(fallbackSrc === undefined || fallbackSrc === src ? {} : { fallbackSrc }),
  };
}

export function getSteamHeaderArtworkUrl(
  game: Pick<NormalizedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
): string | undefined {
  return (
    (game.appid !== undefined ? buildSteamStoreArtworkUrl(game.appid, "header.jpg") : undefined) ??
    game.boxArtImageUrl ??
    game.coverImageUrl
  );
}

export function getSteamLibraryHeroArtworkUrl(appId: number | undefined): string | undefined {
  return appId !== undefined && Number.isSafeInteger(appId) && appId > 0
    ? buildSteamStoreArtworkUrl(appId, "library_hero.jpg")
    : undefined;
}

export interface SteamAchievementHeroArtworkSource {
  readonly url: string;
  readonly custom: boolean;
}

export function getSteamAchievementHeroBackdropSources(
  appId: number, custom: readonly string[] = [], library: readonly (string | undefined)[] = [],
): readonly SteamAchievementHeroArtworkSource[] {
  const sources = new Map<string, SteamAchievementHeroArtworkSource>();
  for (const [urls, isCustom] of [[custom, true], [[...library, getSteamLibraryHeroArtworkUrl(appId)], false]] as const) {
    for (const url of urls) {
      if (typeof url === "string" && url.trim() && !sources.has(url)) sources.set(url, { url, custom: isCustom });
    }
  }
  return [...sources.values()];
}

interface SteamHeroOverview { readonly appid?: number; readonly app_type?: number }

export interface SteamHeroStores<T extends SteamHeroOverview = SteamHeroOverview> {
  appStore?: {
    GetAppOverviewByAppID?(appId: number): T | null | undefined;
    GetCustomHeroImageURLs?(overview: T): readonly string[];
  };
  appDetailsStore?: {
    GetHeroImage?(overview: T): { readonly strHeroURL?: string };
    GetAppDetails?(appId: number): unknown;
    GetHeroImages?(overview: T): { readonly rgHeroImages?: readonly string[] };
    RegisterForAppData?(appId: number, listener: () => void): { unregister(): void };
  };
}

function optionalArtwork<T>(read: () => T): T | undefined {
  try { return read(); } catch { return undefined; }
}

// SteamGridDB sets a local Steam hero. Read Steam's own URLs to respect the
// current user, custom file extension and cache version, including offline.
export function watchSteamHero<T extends SteamHeroOverview>(stores: SteamHeroStores<T>, appId: number,
  changed: (sources: readonly SteamAchievementHeroArtworkSource[]) => void, surface: "toast" | "page" = "page"): () => void {
  const toast = surface === "toast";
  if (!Number.isSafeInteger(appId) || appId <= 0) return () => undefined;
  let active = true;
  let last: readonly SteamAchievementHeroArtworkSource[] = [];
  const update = () => {
    if (!active) return;
    const overview = optionalArtwork(() => stores.appStore?.GetAppOverviewByAppID?.(appId));
    const game = overview?.appid === appId && (overview.app_type === 1 || toast && overview.app_type === undefined)
      ? overview : undefined;
    const custom = game && optionalArtwork(() => stores.appStore?.GetCustomHeroImageURLs?.(game));
    const details = stores.appDetailsStore;
    const current = game && optionalArtwork(() => details?.GetHeroImage?.(game)?.strHeroURL);
    const assets = toast || !current || custom?.length ? optionalArtwork(() => {
      const data = details?.GetAppDetails?.(appId) as { libraryAssets?: { strHeroURL?: string } } | undefined;
      return data?.libraryAssets?.strHeroURL;
    }) : undefined;
    const legacy = game && (toast || !current) && optionalArtwork(() => details?.GetHeroImages?.(game)?.rgHeroImages);
    const sources = getSteamAchievementHeroBackdropSources(appId, Array.isArray(custom) ? custom : [],
      [current, assets, ...(Array.isArray(legacy) ? legacy : [])]);
    // Small header images are usable at notification size, but not across a full achievement page.
    const header = toast && getSteamHeaderArtworkUrl({ appid: appId });
    const next = header && !sources.some(source => source.url === header) ? [...sources, { url: header, custom: false }] : sources;
    if (last.length === next.length && last.every((source, i) =>
      source.url === next[i]?.url && source.custom === next[i]?.custom)) return;
    last = next;
    changed(next);
  };
  update();
  const subscription = optionalArtwork(() => stores.appDetailsStore?.RegisterForAppData?.(appId, update));
  return () => {
    active = false;
    subscription?.unregister();
  };
}

export function getSteamHeroArtworkSources(
  game: Pick<NormalizedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
  options: { readonly storeHeaderUrl?: string; readonly steamHuntersBannerUrl?: string } = {},
): { readonly src?: string; readonly fallbackSrc?: string } {
  const legacyHeaderUrl = getSteamHeaderArtworkUrl(game);
  const candidates = [
    legacyHeaderUrl,
    options.storeHeaderUrl,
    getSteamLibraryHeroArtworkUrl(game.appid),
    options.steamHuntersBannerUrl,
    game.boxArtImageUrl,
    game.coverImageUrl,
  ].filter((url): url is string => typeof url === "string" && url.length > 0);
  const unique = [...new Set(candidates)];
  return {
    ...(unique[0] !== undefined ? { src: unique[0] } : {}),
    ...(unique[1] !== undefined ? { fallbackSrc: unique[1] } : {}),
  };
}

export function getSteamProfileGameIconUrl(
  game: Pick<RecentlyPlayedGame, "coverImageUrl" | "boxArtImageUrl">,
): string | undefined {
  return game.coverImageUrl ?? game.boxArtImageUrl;
}

export function getSteamHuntersBaseGameBannerUrl(enrichment: SteamHuntersGameEnrichment | undefined): string | undefined {
  return enrichment?.achievementGroups.find((group) => getSteamHuntersAchievementGroupKind(group) === "base-game")?.bannerUrl;
}
