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
