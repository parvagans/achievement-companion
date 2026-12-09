import type { NormalizedGame, RecentlyPlayedGame } from "@core/domain";
import { getSteamHuntersAchievementGroupKind, type SteamHuntersGameEnrichment } from "../../providers/steamhunters";

const STEAM_STORE_ITEM_ASSETS_BASE_URL =
  "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

export const STEAM_FULLSCREEN_GAME_ROW_ARTWORK_WIDTH = 134;
export const STEAM_FULLSCREEN_GAME_ROW_ARTWORK_HEIGHT = 58;
export const STEAM_FULLSCREEN_GAME_ROW_HEIGHT = 70;

function buildSteamStoreArtworkUrl(appId: number, fileName: string): string {
  return `${STEAM_STORE_ITEM_ASSETS_BASE_URL}/${Math.trunc(appId)}/${fileName}`;
}

export function getSteamFullscreenGameArtworkUrlByGameId(
  gameId: string,
  fallback: Pick<NormalizedGame, "coverImageUrl" | "boxArtImageUrl">,
): string | undefined {
  if (!/^\d+$/u.test(gameId)) {
    return fallback.boxArtImageUrl ?? fallback.coverImageUrl;
  }

  const appId = Number.parseInt(gameId, 10);
  return getSteamFullscreenGameArtworkUrl({
    ...fallback,
    ...(Number.isFinite(appId) && appId > 0 ? { appid: appId } : {}),
  });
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

export function getSteamFullscreenGameArtworkUrl(
  game: Pick<NormalizedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
): string | undefined {
  return (
    (game.appid !== undefined ? buildSteamStoreArtworkUrl(game.appid, "header.jpg") : undefined) ??
    game.boxArtImageUrl ??
    game.coverImageUrl
  );
}

export function getSteamHeroArtworkSources(
  game: Pick<NormalizedGame, "appid" | "coverImageUrl" | "boxArtImageUrl">,
  options: { readonly storeHeaderUrl?: string; readonly steamHuntersBannerUrl?: string } = {},
): { readonly src?: string; readonly fallbackSrc?: string } {
  const libraryHeroUrl = game.appid !== undefined && Number.isSafeInteger(game.appid) && game.appid > 0
    ? buildSteamStoreArtworkUrl(game.appid, "library_hero.jpg")
    : undefined;
  const legacyHeaderUrl = getSteamFullscreenGameArtworkUrl(game);
  const candidates = [
    legacyHeaderUrl,
    options.storeHeaderUrl,
    libraryHeroUrl,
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
