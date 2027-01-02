import type { GameDetailSnapshot } from "@core/domain";
import { isTrophyGrade } from "@core/trophy";
import { isGogProductId } from "../../providers/gog/model";
import { isPsnTitleId, isPsnTrophyId, readPsnArtworkUrl } from "../../providers/playstation/model";
import { readShadPs4TrophyId } from "../../providers/shadps4/trophies";
import { isXboxNetworkAchievementId, isXboxNetworkTitleId } from "../../providers/xbox-network/model";
import { isXeniaTitleId } from "../../providers/xenia/achievements";
import { catalogDisplayIcon, rememberEarnedBadge, publishCloudCatalog, type CatalogDisplay, type CloudCatalogInput } from "./ac-cloud-catalog";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { globalPercentage } from "./decky-native-steam-achievement-conversion";
import { comparisonGamerscore } from "./providers/xbox-network/projection";
import { readXeniaGamerscore } from "./providers/xenia/native-projection";

type Row = CloudCatalogInput["rows"][number];
const raId = /^[1-9]\d{0,9}$/u;
const trophySet = /^NPWR\d{5}_\d{2}$/u;
const localTrophy = /^NPWR\d{5}_\d{2}:(0|[1-9]\d{0,2})$/u;
const psnRow = /^psn:(?:(?:trophy|trophy2):(NPWR\d{5,8}_\d{2}):)?(0|[1-9]\d*)$/u;

function steamApp(value: string) {
  return /^[1-9]\d{0,9}$/u.test(value) && Number(value) <= 0xffff_ffff;
}

function steamApiName(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() && /^[\x20-\x7e]{1,160}$/u.test(value)
    && value !== "." && value !== ".." && !/[\\/]/u.test(value) && !/^[a-z]:/iu.test(value);
}

function catalogRow(id: string, points?: number, grade?: unknown, hidden?: unknown, requirement?: number): Row {
  return { id,
    ...(typeof points === "number" && Number.isSafeInteger(points) && points >= 0 && points <= 100_000 ? { points } : {}),
    ...(isTrophyGrade(grade) ? { grade } : {}),
    ...(typeof hidden === "boolean" ? { hidden } : {}),
    ...(typeof requirement === "number" && Number.isInteger(requirement) && requirement >= 2 && requirement <= 2_147_483_647
      ? { requirement } : {}),
  };
}

function catalogSet(provider: string, game: string, rows: Row[]): CloudCatalogInput | undefined {
  if (!rows.length || rows.length > 8192 || new Set(rows.map(row => row.id)).size !== rows.length) return undefined;
  return { provider, game, group: "base", rows };
}

function completeCatalog(input: CloudCatalogInput | undefined, earned: ReadonlyMap<string, number>): CloudCatalogInput | undefined {
  if (!input || input.provider === "steam") return input;
  const platinum = ["psn","rpcs3","shadps4"].includes(input.provider)
    ? input.rows.filter(row => row.grade === "platinum") : [];
  if (platinum.length === 1) {
    const id = platinum[0]!.id;
    const at = earned.get(id);
    if (at && Number.isSafeInteger(at) && at > 0 && at <= Date.now()) {
      return {...input,completion:{id,at,platinum:true}};
    }
  }
  if (input.rows.length !== earned.size) return input;
  let final: CloudCatalogInput["completion"];
  for (const {id} of input.rows) {
    const at = earned.get(id);
    if (at === undefined || !Number.isSafeInteger(at) || at <= 0 || at > Date.now()) return input;
    if (!final || at > final.at) final = {id,at};
  }
  return { ...input, ...(final && {completion:final}) };
}

function displayMetadata(provider: string, name: string, game?: string, description?: string, artwork?: string, rate?: number): CatalogDisplay | undefined {
  if (!name.trim()) return;
  const icon = catalogDisplayIcon(provider, artwork);
  return {
    name: name.trim().slice(0, 256),
    ...(game?.trim() && { game: game.trim().slice(0, 256) }),
    ...(description?.trim() && { description: description.trim().slice(0, 800) }),
    ...(icon && { icon }),
    ...(typeof rate === "number" && rate > 0 && rate <= 100 && { rate }),
  };
}

export function cloudGameDetailCatalog(snapshot: GameDetailSnapshot): CloudCatalogInput | undefined {
  const { providerId: provider, gameId: game } = snapshot.game;
  const { achievements } = snapshot;
  if (provider === "steam") {
    if (!steamApp(game) || snapshot.achievementStateIsComplete !== true || snapshot.game.summary.totalCount !== achievements.length) return;
  } else if (provider === "retroachievements") {
    if (!raId.test(game) || snapshot.reportedAchievementCount !== achievements.length) return;
  } else return;

  const players = Number(snapshot.game.metrics.find(metric => metric.key === "total-players")?.value);
  const rows: Row[] = [];
  const earned = new Map<string, number>();
  for (const achievement of achievements) {
    const id = achievement.achievementId;
    if (achievement.providerId !== provider || achievement.gameId !== game
      || !(provider === "steam" ? steamApiName(id) : raId.test(id))) return;
    const hidden = achievement.metrics.find(metric => metric.key === "hidden")?.value;
    const row = catalogRow(id, achievement.points, undefined, hidden === "Yes" ? true : hidden === "No" ? false : undefined);
    if (provider === "retroachievements" && achievement.isUnlocked) {
      const display = displayMetadata(provider, achievement.title, snapshot.game.title, achievement.description, achievement.badgeImageUrl,
        globalPercentage(achievement, "both", players));
      if (display) {
        rememberEarnedBadge(display, achievement.badgeImageUrl);
        row.display = display;
      }
    }
    rows.push(row);
    if (achievement.isUnlocked && achievement.unlockedAt !== undefined) earned.set(id,achievement.unlockedAt);
  }
  return completeCatalog(catalogSet(provider, game, rows),earned);
}

export function cloudSteamSchemaCatalog(appId: number, schema: unknown): CloudCatalogInput | undefined {
  type Group = { archived?: boolean; developeronly?: boolean; achievements?: readonly { archived?: boolean; api_name?: string; hidden?: boolean }[] };
  const game = String(appId);
  const data = schema as { appid?: number; groups?: readonly Group[] } | undefined;
  if (!steamApp(game) || !Array.isArray(data?.groups) || (data.appid !== undefined && data.appid !== appId)) return;
  const rows: Row[] = [];
  for (const group of data.groups as readonly Group[]) {
    if (group?.archived || group?.developeronly) continue;
    if (!Array.isArray(group?.achievements)) return;
    for (const row of group.achievements as NonNullable<Group["achievements"]>) {
      if (row?.archived) continue;
      if (!steamApiName(row?.api_name)) return;
      rows.push(catalogRow(row.api_name, undefined, undefined, row.hidden));
    }
  }
  return catalogSet("steam", game, rows);
}

function consoleId(provider: string, game: string, id: string): string | undefined {
  if (provider === "xbox-network" && isXboxNetworkTitleId(game)) {
    const prefix = `xbox-network:${game}:`;
    if (id.startsWith(prefix) && isXboxNetworkAchievementId(id.slice(prefix.length))) return id;
  }
  if (provider === "gog" && isGogProductId(game)) {
    const prefix = `gog:${game}:`;
    if (id.startsWith(prefix) && /^[1-9]\d{0,31}$/u.test(id.slice(prefix.length))) return id;
  }
  if (provider === "xenia" && isXeniaTitleId(game)) {
    const prefix = `xenia:${game}:`;
    const achievement = id.slice(prefix.length);
    if (id.startsWith(prefix) && isXboxNetworkAchievementId(achievement)) return achievement;
  }
  if (provider === "rpcs3" && trophySet.test(game) && id.startsWith("rpcs3:")) {
    const trophy = id.slice("rpcs3:".length);
    if (localTrophy.test(trophy)) return trophy;
  }
  if (provider === "shadps4" && /^CUSA\d{5}$/u.test(game) && id.startsWith("shadps4:")) {
    const trophy = id.slice("shadps4:".length);
    if (readShadPs4TrophyId(trophy)) return trophy;
  }
  if (provider === "steam" && steamApp(game) && steamApiName(id)) return id;
}

export function cloudNativeCatalog(provider: string, game: string, model: NativeSteamAchievements | undefined, gameTitle?: string): CloudCatalogInput[] {
  if (!Array.isArray(model?.vecHighlight) || !Array.isArray(model.vecAchievedHidden) || !Array.isArray(model.vecUnachieved)) return [];
  const rows = [...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved];
  if (!rows.length || rows.length !== model.nTotal || rows.length > 8192
    || rows.some(row => typeof row?.bAchieved !== "boolean" || typeof row.strID !== "string")
    || rows.filter(row => row.bAchieved).length !== model.nAchieved) return [];
  const sets = new Map<string, Row[]>();
  const earned = new Map<string, Map<string, number>>();
  for (const row of rows) {
    let release = game;
    let id: string | undefined;
    if (provider === "psn" && isPsnTitleId(game)) {
      const match = psnRow.exec(row.strID);
      if (match && isPsnTrophyId(Number(match[2]))) {
        release = match[1] ?? game;
        id = `psn:${match[2]}`;
      }
    } else id = consoleId(provider, game, row.strID);
    if (id === undefined) return [];
    const members = sets.get(release) ?? [];
    const points = provider === "xbox-network" ? comparisonGamerscore(row) : provider === "xenia" ? readXeniaGamerscore(row) : undefined;
    const member = catalogRow(id, points, row.trophyGrade, row.bHidden, row.flMaxProgress);
    if (provider === "psn" && (!row.bHidden || row.bAchieved) && row.strName.trim()) {
      const icon = readPsnArtworkUrl(row.strImage);
      const rate = row.flAchieved;
      member.psnDisplay = {
        name: row.strName.trim().slice(0, 256),
        ...(release === game && gameTitle?.trim() && { game: gameTitle.trim().slice(0, 256) }),
        ...(row.strDescription?.trim() && { description: row.strDescription.trim().slice(0, 800) }),
        ...(icon && !new URL(icon).search && !new URL(icon).hash && { icon }),
        ...(typeof rate === "number" && rate > 0 && rate <= 100 && { rate }),
      };
    }
    if (provider !== "steam" && provider !== "psn" && row.bAchieved) {
      const display = displayMetadata(provider, row.strName, gameTitle, row.strDescription, row.strImage, row.flAchieved);
      if (display) {
        rememberEarnedBadge(display, row.strImage);
        member.display = display;
      }
    }
    if (row.bAchieved && member.psnDisplay) rememberEarnedBadge(member.psnDisplay, row.strImage);
    members.push(member);
    sets.set(release, members);
    if (row.bAchieved) {
      const unlocked = earned.get(release) ?? new Map<string, number>();
      unlocked.set(id,row.rtUnlocked * 1000);
      earned.set(release,unlocked);
    }
  }
  if (!sets.has(game)) return [];
  const inputs = [...sets].map(([release, members]) =>
    completeCatalog(catalogSet(provider, release, members),earned.get(release) ?? new Map()));
  return inputs.every(input => input !== undefined) ? inputs : [];
}

export function contributeCloudCatalog(input: CloudCatalogInput | undefined): void {
  if (input) void publishCloudCatalog(input).catch(() => undefined);
}
