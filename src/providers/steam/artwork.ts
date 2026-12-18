const STEAM_ARTWORK_BASE_URL =
  "https://media.steampowered.com/steamcommunity/public/images/apps";

export function normalizeSteamArtworkUrl(
  imageUrl: string | undefined,
  appId?: number,
): string | undefined {
  if (imageUrl === undefined) {
    return undefined;
  }

  const trimmed = imageUrl.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (/^https?:\/\//iu.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith("//")) {
    return `https:${trimmed}`;
  }

  if (trimmed.startsWith("/")) {
    return `https://media.steampowered.com${trimmed}`;
  }

  if (appId !== undefined) {
    const fileName = /\.(?:avif|gif|jpe?g|png|webp)$/iu.test(trimmed) ? trimmed : `${trimmed}.jpg`;
    return `${STEAM_ARTWORK_BASE_URL}/${Math.trunc(appId)}/${fileName}`;
  }

  return trimmed;
}

const STEAM_CLIENT_ARTWORK_ORIGIN = "https://steamloopback.host";
const steamAchievementImageFile = /^[a-z0-9_-]+\.(?:avif|gif|jpe?g|png|webp)$/iu;

/** Steam's Gaming Mode cache and public CDN can serve the same achievement icon. */
export function getNativeSteamAchievementArtworkSources(appId: number, imageUrl: string | undefined): readonly string[] {
  const source = imageUrl?.trim();
  if (!source || !Number.isSafeInteger(appId) || appId <= 0) return [];
  const cachePath = `/clientassets/achievements/${appId}/`;
  const cdnPath = `/steamcommunity/public/images/apps/${appId}/`;
  const normalized = normalizeSteamArtworkUrl(source, appId);
  if (normalized === undefined) return [];
  let parsed: URL;
  try {
    parsed = new URL(source, STEAM_CLIENT_ARTWORK_ORIGIN);
  } catch {
    return [];
  }
  if ((parsed.protocol !== "https:" && parsed.protocol !== "http:") || parsed.username || parsed.password) return [];

  const isCache = parsed.origin === STEAM_CLIENT_ARTWORK_ORIGIN && parsed.pathname.startsWith("/clientassets/achievements/");
  if (isCache && !parsed.pathname.startsWith(cachePath)) return [];
  const isSteamCdn = /(?:^|\.)(steampowered\.com|steamstatic\.com|steamcommunity\.com)$/u.test(parsed.hostname);
  const isBareFile = steamAchievementImageFile.test(source) || /^[a-f0-9]{32,64}$/iu.test(source);
  const file = isCache ? parsed.pathname.slice(cachePath.length)
    : isSteamCdn && parsed.pathname.startsWith(cdnPath) ? parsed.pathname.slice(cdnPath.length)
    : isBareFile ? (steamAchievementImageFile.test(source) ? source : `${source}.jpg`)
    : undefined;
  if (file !== undefined && steamAchievementImageFile.test(file)) {
    return [`${STEAM_CLIENT_ARTWORK_ORIGIN}${cachePath}${file}`, isCache ? `${STEAM_ARTWORK_BASE_URL}/${appId}/${file}` : normalized];
  }
  return isCache ? [] : [normalized];
}
