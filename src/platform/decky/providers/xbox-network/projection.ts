import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { formatNativeSteamNumber, nativeSteamText } from "../../native-localization";

const uint32Max = 0xFFFF_FFFF;
const uint64Max = (1n << 64n) - 1n;
const maxAchievements = 4_096;
const rowPattern = /^xbox-network:([1-9]\d{0,9}):(0|[1-9]\d{0,9})$/u;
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

export interface XboxNetworkProjection {
  readonly provider: "xbox-network";
  readonly titleId: string;
  readonly title: string;
  readonly artworkUrl?: string;
  readonly legacy: boolean;
  readonly model: NativeSteamAchievements;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
  readonly gamerscore?: { readonly earned: number; readonly total: number };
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

function isXboxNetworkAchievementId(value: unknown): value is string {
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

function projectAchievement(input: unknown, titleId: string) {
  const record = readXboxNetworkRecord(input);
  if (!record) return undefined;
  const { id, title, unlocked, hidden, progress } = record;
  if (!isXboxNetworkAchievementId(id) || typeof unlocked !== "boolean" || typeof hidden !== "boolean") return undefined;
  const hiddenWhileLocked = hidden && !unlocked;
  const name = boundedText(title, 512)?.trim();
  if (!name && !hidden) return undefined;
  const unlockedDescription = boundedText(record["description"], 4_096) ?? "";
  const lockedDescription = boundedText(record["lockedDescription"], 4_096) || unlockedDescription;
  const gamerscore = wholeNumber(record["gamerscore"], uint32Max);
  const image = artworkUrl(record["artworkUrl"]);
  const description = unlocked ? unlockedDescription || lockedDescription : lockedDescription;
  const score = gamerscore === undefined ? "" : `${formatNativeSteamNumber(gamerscore)} G`;
  const renderedDescription = [score, description].filter(Boolean).join(" · ");
  const progressValues = readXboxNetworkRecord(progress);
  const current = progressNumber(progressValues?.["current"]);
  const target = progressNumber(progressValues?.["target"]);
  const tracksProgress = !hiddenWhileLocked && current !== undefined && target !== undefined && target > 0;
  const maxProgress = tracksProgress ? target : 1;
  const row: NativeSteamAchievement = {
    strID: `xbox-network:${titleId}:${id}`,
    strName: hiddenWhileLocked || !name ? nativeSteamText("hiddenAchievement") : name,
    strDescription: hiddenWhileLocked ? "" : renderedDescription,
    ...(!hiddenWhileLocked && gamerscore !== undefined ? { xboxNetworkScore: { gamerscore, description } } : {}),
    strImage: hiddenWhileLocked ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : image ?? "",
    bAchieved: unlocked,
    ...(!hiddenWhileLocked && typeof record["rarityPercent"] === "number" && Number.isFinite(record["rarityPercent"])
      && record["rarityPercent"] >= 0 && record["rarityPercent"] <= 100
      ? { flAchieved: record["rarityPercent"] } : {}),
    bHidden: hidden,
    rtUnlocked: unlocked ? wholeNumber(record["unlockedAt"], uint32Max) ?? 0 : 0,
    flMinProgress: 0,
    flCurrentProgress: unlocked ? maxProgress : tracksProgress ? Math.min(current, maxProgress) : 0,
    flMaxProgress: maxProgress,
  };
  if (hiddenWhileLocked && name) {
    const revealDescription = [score, unlockedDescription || lockedDescription].filter(Boolean).join(" · ");
    withNativeHiddenAchievementDetails(row, { title: name, description: revealDescription }, image);
  }
  return { row, gamerscore };
}

export function projectXboxNetworkAchievements(input: unknown, title: XboxNetworkTitle): XboxNetworkProjection | undefined {
  const achievements = readXboxNetworkRecord(input)?.["achievements"];
  if (!isXboxNetworkTitleId(title.id) || !Array.isArray(achievements) || !achievements.length || achievements.length > maxAchievements) return undefined;
  const ids = new Set<string>();
  const earned: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  let totalGamerscore = 0;
  let earnedGamerscore = 0;
  let hasAllScores = true;
  for (const achievement of achievements) {
    const parsed = projectAchievement(achievement, title.id);
    if (parsed === undefined || ids.has(parsed.row.strID)) return undefined;
    ids.add(parsed.row.strID);
    (parsed.row.bAchieved ? earned : locked).push(parsed.row);
    if (parsed.gamerscore === undefined) {
      hasAllScores = false;
      continue;
    }
    totalGamerscore += parsed.gamerscore;
    if (parsed.row.bAchieved) earnedGamerscore += parsed.gamerscore;
  }
  earned.sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  const model: NativeSteamAchievements = {
    nAchieved: earned.length, nTotal: achievements.length, vecHighlight: earned, vecAchievedHidden: [], vecUnachieved: locked,
  };
  const image = artworkUrl(title.artworkUrl);
  return {
    provider: "xbox-network", titleId: title.id, title: title.title, legacy: title.legacy, model, queryBase: model, querySubsets: [],
    ...(image === undefined ? {} : { artworkUrl: image }),
    ...(hasAllScores ? { gamerscore: { earned: earnedGamerscore, total: totalGamerscore } } : {}),
  };
}

export const xboxNetworkQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key: row => {
    const match = rowPattern.exec(row.strID);
    return match && isXboxNetworkTitleId(match[1]) && isXboxNetworkAchievementId(match[2]) ? Number(match[2]) + 1 : undefined;
  },
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: "when-present",
};
