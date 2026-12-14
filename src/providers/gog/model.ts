const productIdPattern = /^[1-9]\d{0,19}$/u;
const achievementIdPattern = /^[1-9]\d{0,31}$/u;
const maxAchievements = 4_096;

export interface GogShortcut {
  readonly appId: number;
  readonly titleId: string;
  readonly title: string;
  readonly artworkUrl?: string;
  readonly earned?: number;
  readonly total?: number;
}

export interface GogQuickAccessLibrary {
  readonly games: readonly GogShortcut[];
  readonly profile?: { readonly name: string; readonly avatarUrl?: string };
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function isGogProductId(value: unknown): value is string {
  return typeof value === "string" && productIdPattern.test(value);
}

function image(value: unknown): string {
  if (typeof value !== "string" || value.length > 2_048) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && !url.port
      && (url.hostname.endsWith(".gog.com") || url.hostname.endsWith(".gog-statics.com"))) return url.href;
  } catch { /* Missing artwork does not change progress. */ }
  return "";
}

interface GogAchievement {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly hidden: boolean;
  readonly unlockedAt: number;
  readonly artworkUrl: string;
  readonly revealArtworkUrl: string;
}

export function parseGogAchievements(value: unknown, expectedTitle?: string): {
  readonly titleId: string;
  readonly accountId: string;
  readonly cacheRevision: string;
  readonly achievements: readonly GogAchievement[];
} | undefined {
  const response = record(value);
  if (response?.["status"] !== "ok") return undefined;
  const { titleId, accountId, achievements } = response;
  if (!isGogProductId(titleId) || !isGogProductId(accountId) || (expectedTitle !== undefined && expectedTitle !== titleId)
    || !Array.isArray(achievements) || achievements.length === 0 || achievements.length > maxAchievements) return undefined;
  const rows: GogAchievement[] = [];
  for (const data of achievements) {
    const item = record(data);
    if (item === undefined) return undefined;
    const { id, title, description, hidden, unlockedAt } = item;
    if (typeof id !== "string" || !achievementIdPattern.test(id) || typeof title !== "string" || !title.trim() || title.length > 1_024
      || typeof description !== "string" || description.length > 8_192
      || typeof hidden !== "boolean" || !integer(unlockedAt, 0, 0xFFFF_FFFF)) return undefined;
    rows.push({ id, title, description, hidden, unlockedAt,
      artworkUrl: image(item["image"]), revealArtworkUrl: image(item["revealImage"]) });
  }
  return { titleId, accountId, cacheRevision: JSON.stringify([accountId, titleId, achievements]), achievements: rows };
}

export function parseGogQuickAccessLibrary(value: unknown): GogQuickAccessLibrary | undefined {
  const response = record(value);
  if (response?.["status"] === "unmatched") return { games: [] };
  if (response?.["status"] !== "ok" || !Array.isArray(response["games"])) return undefined;
  const games = response["games"].flatMap((data): GogShortcut[] => {
    const row = record(data);
    if (row === undefined) return [];
    const { appId, titleId, title, earned, total } = row;
    if (!integer(appId, 0x8000_0000, 0xFFFF_FFFF) || !isGogProductId(titleId) || typeof title !== "string" || title.length > 1_024) return [];
    const artworkUrl = image(row["artworkUrl"]);
    return [{ appId, titleId, title, ...(artworkUrl === "" ? {} : { artworkUrl }),
      ...(integer(total, 0, maxAchievements) && integer(earned, 0, total) ? { earned, total } : {}) }];
  }).sort((a, b) => a.title.localeCompare(b.title));
  const account = record(response["profile"]);
  const name = account?.["name"];
  if (typeof name !== "string" || !name.trim() || name.length > 128) return { games };
  const avatarUrl = image(account?.["avatarUrl"]);
  return { games, profile: { name: name.trim(), ...(avatarUrl ? { avatarUrl } : {}) } };
}

export function getGogTrackedProgress(games: readonly GogShortcut[]): { earned?: number; total?: number } {
  const counted = new Map<string, { earned: number; total: number }>();
  let earned = 0;
  let total = 0;
  for (const game of games) {
    if (game.earned === undefined || game.total === undefined) return {};
    const previous = counted.get(game.titleId);
    if (previous !== undefined) {
      if (previous.earned !== game.earned || previous.total !== game.total) return {};
      continue;
    }
    counted.set(game.titleId, { earned: game.earned, total: game.total });
    earned += game.earned;
    total += game.total;
  }
  return total > 0 ? { earned, total } : {};
}
