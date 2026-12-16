import { trophyGrades, type TrophyCounts } from "@core/trophy";
import type { NetworkProfileTitle } from "../network-profile";

const npwrPattern = /^NPWR\d{5,8}_\d{2}$/u;
const imageHosts = new Set(["image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com"]);

const profileTitleKeyPattern = /^(?:trophy|trophy2):NPWR\d{5,8}_\d{2}$/u;

export function isPsnTitleId(value: unknown): value is string {
  return typeof value === "string" && npwrPattern.test(value);
}

export function isPsnTitleKey(value: unknown): value is string {
  return typeof value === "string" && profileTitleKeyPattern.test(value);
}

export interface PsnAccount {
  readonly id: string;
  readonly onlineId: string;
}

export interface PsnTitle {
  readonly npwr: string;
  readonly service: "trophy" | "trophy2";
  readonly title: string;
  readonly platforms: readonly string[];
  readonly selectedPlatform?: string;
}

const legacyPlatformChoices = ["PS3", "PS4"] as const;

export function getPsnTitleLinkPlatforms({ platforms, service }: Pick<PsnTitle, "platforms" | "service">): readonly string[] {
  return platforms.length === 0 && service === "trophy" ? legacyPlatformChoices : [...new Set(platforms)];
}

export type PsnTrophyStyle = "ps3" | "ps4" | "ps5";

export function readPsnTrophyStyle(title: PsnTitle | undefined): PsnTrophyStyle | undefined {
  if (title === undefined) return undefined;
  const first = title.platforms[0];
  const platform = title.selectedPlatform ?? (title.platforms.every(candidate => candidate === first) ? first : undefined);
  if (platform === "PS3") return "ps3";
  if (platform === "PS4") return "ps4";
  if (platform === "PS5" && title.service === "trophy2") return "ps5";
  return undefined;
}

export interface PsnProfileTitle extends PsnTitle, NetworkProfileTitle {
  readonly earnedTrophies?: TrophyCounts;
  readonly definedTrophies?: TrophyCounts;
}

export function psnTitleKey(title: PsnTitle): string {
  return `${title.service}:${title.npwr}`;
}

export function readPsnRecord(input: unknown): Record<string, unknown> | undefined {
  return typeof input === "object" && input !== null && !Array.isArray(input) ? input as Record<string, unknown> : undefined;
}

export function isPsnAccount(account: unknown): account is PsnAccount {
  const value = readPsnRecord(account);
  return typeof value?.["id"] === "string" && /^\d{1,20}$/u.test(value["id"])
    && typeof value["onlineId"] === "string" && /^[A-Za-z0-9_-]{1,32}$/u.test(value["onlineId"]);
}

export function isPsnTitle(input: unknown): input is PsnTitle {
  const title = readPsnRecord(input);
  if (title === undefined || !isPsnTitleId(title["npwr"])
    || (title["service"] !== "trophy" && title["service"] !== "trophy2")
    || typeof title["title"] !== "string" || title["title"].trim() === ""
    || !Array.isArray(title["platforms"]) || !title["platforms"].every(platform => typeof platform === "string")) return false;
  const selected = title["selectedPlatform"];
  return selected === undefined || (typeof selected === "string" && getPsnTitleLinkPlatforms({
    platforms: title["platforms"], service: title["service"],
  }).includes(selected));
}

export function readPsnArtworkUrl(input: unknown): string {
  if (typeof input === "string" && input.length <= 2048) {
    try {
      const url = new URL(input);
      if (url.protocol === "https:" && imageHosts.has(url.hostname) && !url.username && !url.password && !url.port) return url.href;
    } catch { /* Missing artwork is allowed. */ }
  }
  return "";
}

export function isPsnTrophyId(id: unknown): id is number {
  return typeof id === "number" && Number.isSafeInteger(id) && id >= 0;
}

export function parsePsnPlayHistory(input: unknown): Map<string, number> {
  const dates = readPsnRecord(input);
  const entries = dates === undefined ? [] : Object.entries(dates);
  return new Map(entries.filter((entry): entry is [string, number] => {
    const [title, date] = entry;
    return isPsnTitleKey(title) && typeof date === "number" && Number.isSafeInteger(date) && date > 0;
  }));
}

function trophyCounts(input: unknown): PsnProfileTitle["trophyCounts"] {
  const counts = readPsnRecord(input);
  if (counts === undefined || !trophyGrades.every(grade => isPsnTrophyId(counts[grade]) && counts[grade] <= 10_000)) return undefined;
  return { bronze: counts["bronze"] as number, silver: counts["silver"] as number, gold: counts["gold"] as number, platinum: counts["platinum"] as number };
}

export function parsePsnProfileTitles(input: unknown): readonly PsnProfileTitle[] | undefined {
  if (!Array.isArray(input) || input.length > 10_000) return undefined;
  const titles = new Map<string, PsnProfileTitle>();
  for (const raw of input) {
    if (!isPsnTitle(raw)) continue;
    const data = readPsnRecord(raw)!;
    const id = psnTitleKey(raw);
    if (titles.has(id)) continue;
    const artwork = readPsnArtworkUrl(data["artworkUrl"]);
    const earnedTrophies = trophyCounts(data["earnedTrophies"]);
    const definedTrophies = trophyCounts(data["definedTrophies"]);
    const earned = earnedTrophies === undefined ? undefined : trophyGrades.reduce((sum, grade) => sum + earnedTrophies[grade], 0);
    const total = definedTrophies === undefined ? undefined : trophyGrades.reduce((sum, grade) => sum + definedTrophies[grade], 0);
    titles.set(id, { id, npwr: raw.npwr, service: raw.service, title: raw.title, platforms: raw.platforms,
      ...(artwork ? { artworkUrl: artwork } : {}),
      ...(earnedTrophies === undefined || earned === undefined ? {} : { earnedTrophies, trophyCounts: earnedTrophies, earnedAchievements: earned }),
      ...(definedTrophies === undefined || total === undefined || (earned ?? 0) > total
        || (earnedTrophies !== undefined && trophyGrades.some(grade => earnedTrophies[grade] > definedTrophies[grade]))
        ? {} : { definedTrophies, totalAchievements: total }),
    });
  }
  return Array.from(titles.values());
}

export const psnSystems = ["PS3", "PS4", "PS5", "PSVITA", "PSPC", "other"] as const;
export type PsnSystem = typeof psnSystems[number];

export function getPsnTitleSystems(title: PsnTitle): readonly PsnSystem[] {
  const tags = title.platforms.map(platform => platform.toUpperCase().replace(/[^A-Z0-9]/gu, ""));
  const supported = psnSystems.filter(system => tags.includes(system) || (system === "PSPC" && tags.includes("PC")));
  return supported.length > 0 ? supported : ["other"];
}

export function getPsnProfileTotals(titles: readonly PsnProfileTitle[]): {
  readonly earned?: number | undefined;
  readonly total?: number | undefined;
  readonly trophyCounts?: TrophyCounts | undefined;
} {
  if (titles.length === 0) return {};
  let earned = 0;
  let total = 0;
  let earnedKnown = true;
  let totalKnown = true;
  const trophyCounts = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
  for (const title of titles) {
    if (title.earnedTrophies === undefined || title.earnedAchievements === undefined) earnedKnown = false;
    else {
      earned += title.earnedAchievements;
      for (const grade of trophyGrades) trophyCounts[grade] += title.earnedTrophies[grade];
    }
    if (title.totalAchievements === undefined) totalKnown = false;
    else total += title.totalAchievements;
  }
  return { earned: earnedKnown ? earned : undefined, total: totalKnown ? total : undefined, trophyCounts: earnedKnown ? trophyCounts : undefined };
}
