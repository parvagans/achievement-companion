import { trophyGrades, type TrophyCounts } from "@core/trophy";
import { isXeniaTitleId, maxXeniaAchievements } from "../xenia/achievements";

export type LocalEmulatorProviderKind = "xenia" | "rpcs3" | "shadps4";

export interface LocalEmulatorProviderProfile {
  readonly id: string;
  readonly name?: string;
  readonly gamesCount?: number;
}

interface LocalEmulatorGameProgress {
  readonly titleId: string;
  readonly title: string;
  readonly unlocked: number;
  readonly totalAchievements: number;
  readonly iconUrl?: string;
  readonly shortcutAppId?: string;
}

export interface XeniaProviderGame extends LocalEmulatorGameProgress {
  readonly earned: number;
  readonly total: number;
}

interface LocalEmulatorTrophyGame extends LocalEmulatorGameProgress {
  readonly trophyCounts: TrophyCounts;
}

type LocalEmulatorProviderGame = XeniaProviderGame | LocalEmulatorTrophyGame;

export type LocalEmulatorProviderResult<Game extends LocalEmulatorProviderGame = LocalEmulatorProviderGame> =
  | { readonly status: "ready"; readonly profiles: readonly LocalEmulatorProviderProfile[]; readonly profileId: string; readonly games: readonly Game[] }
  | { readonly status: "choose-profile"; readonly profiles: readonly LocalEmulatorProviderProfile[] }
  | { readonly status: "no-shortcuts" | "no-profile" | "unavailable" };

export type XeniaProviderResult = LocalEmulatorProviderResult<XeniaProviderGame>;

const profileIdPattern = /^[a-f0-9]{64}$/u;
const titleIdPatterns = {
  rpcs3: /^(?:[A-Z]{4}[0-9]{5}|NPWR[0-9]{5}_[0-9]{2})$/u,
  shadps4: /^(?:CUSA[0-9]{5}|NPWR[0-9]{5}_[0-9]{2})$/u,
} satisfies Record<Exclude<LocalEmulatorProviderKind, "xenia">, RegExp>;
export const maxLocalEmulatorGames = 1024;
const maxProfiles = 64;
const maxLocalTrophies = 1024;
const maxGamerscore = maxXeniaAchievements * 0xFFFF_FFFF;
const pngPrefixLength = "data:image/png;base64,".length;
const maxXeniaIconUrlLength = pngPrefixLength + 131_072;
const maxTrophyIconUrlLength = pngPrefixLength + 4 * Math.ceil(576 * 1024 / 3);
const pngDataUrlPattern = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/u;
export const unavailableLocalEmulatorProviderResult = { status: "unavailable" } as const;

export function readLocalEmulatorRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function isLocalEmulatorProfileId(value: unknown): value is string {
  return typeof value === "string" && profileIdPattern.test(value);
}

function validCount(value: unknown, maximum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= maximum;
}

function validShortcutAppId(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9][0-9]{9}$/u.test(value)) return false;
  const appId = Number(value);
  return appId >= 0x8000_0000 && appId <= 0xFFFF_FFFF;
}

function readProfiles(input: unknown): LocalEmulatorProviderProfile[] | undefined {
  if (!Array.isArray(input) || input.length === 0 || input.length > maxProfiles) return undefined;
  const profiles: LocalEmulatorProviderProfile[] = [];
  const ids = new Set<string>();
  for (const raw of input) {
    const row = readLocalEmulatorRecord(raw);
    if (row === undefined) return undefined;
    const { id, name, gamesCount } = row;
    if (!isLocalEmulatorProfileId(id) || ids.has(id)) return undefined;
    ids.add(id);
    profiles.push({
      id,
      ...(typeof name === "string" && name.trim() && name.length <= 96
        && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? { name: name.trim() } : {}),
      ...(validCount(gamesCount, maxLocalEmulatorGames) ? { gamesCount } : {}),
    });
  }
  return profiles;
}

function readTrophyCounts(input: unknown, unlocked: number): TrophyCounts | undefined {
  const { platinum, gold, silver, bronze } = readLocalEmulatorRecord(input) ?? {};
  if (!validCount(platinum, unlocked) || !validCount(gold, unlocked)
    || !validCount(silver, unlocked) || !validCount(bronze, unlocked)
    || platinum + gold + silver + bronze > unlocked) return undefined;
  return { platinum, gold, silver, bronze };
}

export function parseLocalEmulatorProviderResult(kind: "xenia", input: unknown): XeniaProviderResult;
export function parseLocalEmulatorProviderResult(kind: LocalEmulatorProviderKind, input: unknown): LocalEmulatorProviderResult;
export function parseLocalEmulatorProviderResult(kind: LocalEmulatorProviderKind, input: unknown): LocalEmulatorProviderResult {
  const response = readLocalEmulatorRecord(input);
  if (response === undefined) return unavailableLocalEmulatorProviderResult;
  const { status, profileId, games } = response;
  if (status === "no-shortcuts" || status === "no-profile") return { status };
  if (status !== "ready" && status !== "choose-profile") return unavailableLocalEmulatorProviderResult;
  const profiles = readProfiles(response["profiles"]);
  if (profiles === undefined) return unavailableLocalEmulatorProviderResult;
  if (status === "choose-profile") return { status, profiles };
  if (!isLocalEmulatorProfileId(profileId) || !profiles.some(profile => profile.id === profileId)
    || !Array.isArray(games) || games.length > maxLocalEmulatorGames) return unavailableLocalEmulatorProviderResult;

  const verifiedGames: LocalEmulatorProviderGame[] = [];
  const titleIds = new Set<string>();
  const achievementLimit = kind === "xenia" ? maxXeniaAchievements : maxLocalTrophies;
  const maxIconUrlLength = kind === "xenia" ? maxXeniaIconUrlLength : maxTrophyIconUrlLength;
  for (const raw of games) {
    const row = readLocalEmulatorRecord(raw);
    if (row === undefined) return unavailableLocalEmulatorProviderResult;
    const { titleId, title, unlocked, totalAchievements, iconUrl, shortcutAppId } = row;
    if (!isLocalEmulatorTitleId(kind, titleId) || titleIds.has(titleId)
      || typeof title !== "string" || !title.trim() || title.length > 256
      || !validCount(totalAchievements, achievementLimit) || totalAchievements === 0
      || !validCount(unlocked, totalAchievements)) return unavailableLocalEmulatorProviderResult;
    titleIds.add(titleId);
    const progress = {
      titleId, title: title.trim(), unlocked, totalAchievements,
      ...(typeof iconUrl === "string" && iconUrl.length <= maxIconUrlLength && pngDataUrlPattern.test(iconUrl) ? { iconUrl } : {}),
      ...(validShortcutAppId(shortcutAppId) ? { shortcutAppId } : {}),
    };
    if (kind === "xenia") {
      const { earned, total } = row;
      if (!validCount(total, maxGamerscore) || !validCount(earned, total)) return unavailableLocalEmulatorProviderResult;
      verifiedGames.push({ ...progress, earned, total });
    } else {
      const trophyCounts = readTrophyCounts(row["trophyCounts"], unlocked);
      if (trophyCounts === undefined) return unavailableLocalEmulatorProviderResult;
      verifiedGames.push({ ...progress, trophyCounts });
    }
  }
  return { status, profiles, profileId, games: verifiedGames };
}

export function getXeniaProviderGamerscore(games: readonly XeniaProviderGame[]): { earned: number; total: number } {
  let earned = 0;
  let total = 0;
  for (const game of games) {
    earned += game.earned;
    total += game.total;
  }
  return { earned, total };
}

export function isLocalEmulatorTitleId(kind: LocalEmulatorProviderKind, value: unknown): value is string {
  return kind === "xenia" ? isXeniaTitleId(value) : typeof value === "string" && titleIdPatterns[kind].test(value);
}

export function getLocalEmulatorTrophyTotals(games: readonly LocalEmulatorProviderGame[]): {
  earned: number; total: number; trophyCounts: TrophyCounts;
} {
  const trophyCounts = { platinum: 0, gold: 0, silver: 0, bronze: 0 };
  let earned = 0;
  let total = 0;
  for (const game of games) {
    if ("trophyCounts" in game) {
      earned += game.unlocked;
      total += game.totalAchievements;
      for (const grade of trophyGrades) trophyCounts[grade] += game.trophyCounts[grade];
    }
  }
  return { earned, total, trophyCounts };
}
