const uint32Max = 0xFFFF_FFFF;
const uint64Max = (1n << 64n) - 1n;
const maxAchievements = 4_096;
const artworkDomains = ["xboxlive.com", "xbox.com", "xboxservices.com", "microsoft.com", "s-microsoft.com", "live.com", "msgamestudios.com"];
const microsoftArtworkHost = "img-prod-cms-rt-microsoft-com.akamaized.net";

export interface XboxNetworkAccount {
  readonly id: string;
  readonly gamertag: string;
  readonly gamerscore?: number;
  readonly avatarUrl?: string;
}

export interface XboxNetworkTitle {
  readonly id: string;
  readonly title: string;
  readonly platforms: readonly string[];
  readonly legacy: boolean;
  readonly lastPlayedAt?: number;
  readonly artworkUrl?: string;
  readonly earnedGamerscore?: number;
  readonly totalGamerscore?: number;
  readonly earnedAchievements?: number;
  readonly totalAchievements?: number;
}

export function readXboxNetworkRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function wholeNumber(value: unknown, max = Number.MAX_SAFE_INTEGER): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= max ? value : undefined;
}

function progressNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function boundedText(value: unknown, max: number): string | undefined {
  return typeof value === "string" && value.length <= max ? value : undefined;
}

export function isXboxNetworkTitleId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,9}$/u.test(value) && Number(value) <= uint32Max;
}

export function isXboxNetworkAchievementId(value: unknown): value is string {
  return value === "0" || isXboxNetworkTitleId(value);
}

function isXboxNetworkAccountId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,19}$/u.test(value) && BigInt(value) <= uint64Max;
}

function artworkUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2_048) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.hash) return undefined;
    const host = url.hostname;
    if (host === microsoftArtworkHost || artworkDomains.some(domain => host === domain || host.endsWith(`.${domain}`))) return url.href;
  } catch { /* Missing artwork does not change progress. */ }
  return undefined;
}

export function parseXboxNetworkAccount(input: unknown): XboxNetworkAccount | undefined {
  const record = readXboxNetworkRecord(input);
  const id = record?.["id"];
  const gamertag = boundedText(record?.["gamertag"], 64)?.trim();
  if (!isXboxNetworkAccountId(id) || !gamertag) return undefined;
  const gamerscore = wholeNumber(record?.["gamerscore"]);
  const avatarUrl = artworkUrl(record?.["avatarUrl"]);
  return { id, gamertag, ...(gamerscore === undefined ? {} : { gamerscore }), ...(avatarUrl ? { avatarUrl } : {}) };
}

export function parseXboxNetworkTitle(input: unknown): XboxNetworkTitle | undefined {
  const record = readXboxNetworkRecord(input);
  const id = record?.["id"];
  const title = boundedText(record?.["title"], 512)?.trim();
  const platforms = record?.["platforms"];
  const legacy = record?.["legacy"];
  if (!isXboxNetworkTitleId(id) || !title || typeof legacy !== "boolean"
    || !Array.isArray(platforms) || platforms.length > 32
    || !platforms.every((platform): platform is string => typeof platform === "string" && platform.length <= 64)) return undefined;
  const image = artworkUrl(record?.["artworkUrl"]);
  const lastPlayedAt = record?.["lastPlayedAt"];
  const earnedGamerscore = wholeNumber(record?.["earnedGamerscore"]);
  const totalGamerscore = wholeNumber(record?.["totalGamerscore"]);
  const earnedAchievements = wholeNumber(record?.["earnedAchievements"]);
  const reportedTotal = wholeNumber(record?.["totalAchievements"]);
  const totalAchievements = reportedTotal !== undefined && reportedTotal >= (earnedAchievements ?? 0)
    && (reportedTotal !== 0 || (totalGamerscore ?? 0) === 0) ? reportedTotal : undefined;
  return {
    id, title, platforms, legacy,
    ...(typeof lastPlayedAt === "number" && Number.isSafeInteger(lastPlayedAt) && lastPlayedAt > 0 ? { lastPlayedAt } : {}),
    ...(image ? { artworkUrl: image } : {}),
    ...(earnedGamerscore === undefined ? {} : { earnedGamerscore }),
    ...(totalGamerscore === undefined ? {} : { totalGamerscore }),
    ...(earnedAchievements === undefined ? {} : { earnedAchievements }),
    ...(totalAchievements === undefined ? {} : { totalAchievements }),
  };
}

interface XboxNetworkAchievement {
  readonly id: string;
  readonly title: string | undefined;
  readonly description: string;
  readonly revealDescription: string;
  readonly artworkUrl: string | undefined;
  readonly gamerscore: number | undefined;
  readonly unlocked: boolean;
  readonly hidden: boolean;
  readonly unlockedAt: number;
  readonly rarityPercent: number | undefined;
  readonly currentProgress: number;
  readonly targetProgress: number;
}

function parseAchievement(input: unknown): XboxNetworkAchievement | undefined {
  const record = readXboxNetworkRecord(input);
  if (!record) return undefined;
  const { id, title, unlocked, hidden, progress } = record;
  if (!isXboxNetworkAchievementId(id) || typeof unlocked !== "boolean" || typeof hidden !== "boolean") return undefined;
  const name = boundedText(title, 512)?.trim();
  if (!name && !hidden) return undefined;
  const unlockedDescription = boundedText(record["description"], 4_096) ?? "";
  const lockedDescription = boundedText(record["lockedDescription"], 4_096) || unlockedDescription;
  const progressValues = readXboxNetworkRecord(progress);
  const current = progressNumber(progressValues?.["current"]);
  const target = progressNumber(progressValues?.["target"]);
  const tracksProgress = !(hidden && !unlocked) && current !== undefined && target !== undefined && target > 0;
  const targetProgress = tracksProgress ? target : 1;
  const rarityPercent = progressNumber(record["rarityPercent"]);
  return {
    id, title: name, unlocked, hidden,
    description: unlocked ? unlockedDescription || lockedDescription : lockedDescription,
    revealDescription: unlockedDescription || lockedDescription,
    artworkUrl: artworkUrl(record["artworkUrl"]),
    gamerscore: wholeNumber(record["gamerscore"], uint32Max),
    unlockedAt: unlocked ? wholeNumber(record["unlockedAt"], uint32Max) ?? 0 : 0,
    rarityPercent: rarityPercent !== undefined && rarityPercent <= 100 ? rarityPercent : undefined,
    currentProgress: unlocked ? targetProgress : tracksProgress ? Math.min(current, targetProgress) : 0,
    targetProgress,
  };
}

export function parseXboxNetworkAchievements(input: unknown, title: XboxNetworkTitle): {
  readonly achievements: readonly XboxNetworkAchievement[];
  readonly artworkUrl: string | undefined;
  readonly gamerscore: { readonly earned: number; readonly total: number } | undefined;
} | undefined {
  const data = readXboxNetworkRecord(input)?.["achievements"];
  if (!isXboxNetworkTitleId(title.id) || !Array.isArray(data) || !data.length || data.length > maxAchievements) return undefined;
  const ids = new Set<string>();
  const achievements: XboxNetworkAchievement[] = [];
  let total = 0;
  let earned = 0;
  let hasAllScores = true;
  for (const raw of data) {
    const achievement = parseAchievement(raw);
    if (achievement === undefined || ids.has(achievement.id)) return undefined;
    ids.add(achievement.id);
    achievements.push(achievement);
    if (achievement.gamerscore === undefined) {
      hasAllScores = false;
      continue;
    }
    total += achievement.gamerscore;
    if (achievement.unlocked) earned += achievement.gamerscore;
  }
  return { achievements, artworkUrl: artworkUrl(title.artworkUrl), gamerscore: hasAllScores ? { earned, total } : undefined };
}
