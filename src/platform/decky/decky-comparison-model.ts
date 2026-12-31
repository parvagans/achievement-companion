import type { NativeTrophyGrade } from "./decky-native-steam-achievement-types";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { normalizeRetroAchievementsGameDetail } from "../../providers/retroachievements/mappers/normalize";
import { projectRetroAchievementsAchievements } from "./decky-retroachievements-achievement-data";
import { toNativeSteamAchievement, NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "./decky-native-steam-achievement-conversion";

export interface ComparisonAchievement {
  strID: string;
  strName: string;
  strDescription: string;
  strImage: string;
  bHidden: boolean;
  bAchieved: boolean;
  rtUnlocked: number;
  flAchieved?: number | undefined;
  trophyGrade?: NativeTrophyGrade | undefined;
  points?: number | undefined;
}

export type ComparisonPlayer = { id: string; name: string };
export const filters = ["theirs", "mine", "both", "neither"] as const;
export type ComparisonFilter = typeof filters[number];
export type ComparedRow = { mine: ComparisonAchievement; friend: { earned: boolean; time: number } };

export function compareRows(own: readonly ComparisonAchievement[], other: readonly ComparisonAchievement[], reveal: boolean) {
  const friend = new Map(other.map(row => [row.strID, row]));
  if (!own.length || own.length !== other.length || friend.size !== other.length ||
      new Set(own.map(row => row.strID)).size !== own.length) throw Error("Incomplete comparison");
  const groups: Record<ComparisonFilter, ComparedRow[]> = { theirs: [], mine: [], both: [], neither: [] };
  let myPoints = 0, theirPoints = 0, possible = 0;
  for (const row of own) {
    const peer = friend.get(row.strID);
    if (!row.strID || !peer || typeof row.bAchieved !== "boolean" || typeof peer.bAchieved !== "boolean") {
      throw Error("Mismatched achievements");
    }
    const group = row.bAchieved ? peer.bAchieved ? "both" : "mine" : peer.bAchieved ? "theirs" : "neither";
    const mine = row.bHidden && !row.bAchieved && !reveal
      ? { ...row, strName: "", strDescription: "", strImage: NATIVE_HIDDEN_ACHIEVEMENT_ICON } : row;
    groups[group].push({ mine, friend: { earned: peer.bAchieved, time: peer.rtUnlocked } });
    possible += row.points ?? 0;
    if (row.bAchieved) myPoints += row.points ?? 0;
    if (peer.bAchieved) theirPoints += row.points ?? 0;
  }
  groups.theirs.sort((a, b) => b.friend.time - a.friend.time);
  groups.mine.sort((a, b) => b.mine.rtUnlocked - a.mine.rtUnlocked);
  return { groups, total: own.length, possible, myPoints, theirPoints,
    mine: groups.both.length + groups.mine.length, theirs: groups.both.length + groups.theirs.length };
}

export function comparisonSets(base: NativeRetroAchievementsProjection,
  subsets: readonly { projection: NativeRetroAchievementsProjection }[], selected?: number) {
  const all = [base, ...subsets.map(set => set.projection)];
  if (selected === undefined) return all;
  if (selected === 0) return [base];
  return all.filter(set => set.raGameId === String(selected));
}

export function raRows(projection: NativeRetroAchievementsProjection, response?: unknown) {
  const rows = response === undefined ? projection.achievements : (() => {
    const snapshot = normalizeRetroAchievementsGameDetail(response as Parameters<typeof normalizeRetroAchievementsGameDetail>[0]);
    if (snapshot.game.gameId !== projection.raGameId) throw Error("Wrong game");
    return projectRetroAchievementsAchievements(snapshot, projection.mode);
  })();
  return rows.map(row => ({ ...toNativeSteamAchievement(row, projection.mode, projection.totalPlayers), points: row.points }));
}

interface SteamResponse {
  result: number;
  data?: { rgAchievements?: ComparisonAchievement[] };
}

export function steamRows(result: SteamResponse, schema?: unknown, selected?: number) {
  const rows = result?.data?.rgAchievements;
  if (result?.result !== 1 || !Array.isArray(rows) || !rows.length) throw Error("Steam progress unavailable");
  if (selected === undefined) return rows;
  type Group = { id: number; archived?: boolean; developeronly?: boolean;
    achievements?: { api_name: string; archived?: boolean }[] };
  const groups = (schema as { groups?: Group[] } | undefined)?.groups;
  if (!groups?.length && selected === 0) return rows;
  const group = groups?.find(candidate => candidate.id === selected && !candidate.archived && !candidate.developeronly);
  const keys = new Set(group?.achievements?.filter(row => !row.archived).map(row => row.api_name));
  const filtered = rows.filter(row => keys.has(row.strID));
  if (!keys.size || filtered.length !== keys.size) throw Error("Steam set unavailable");
  return filtered;
}

export function followingPage(value: unknown) {
  const page = value as { Total: number; Results: { User: string; ULID?: string }[] };
  if (!Array.isArray(page?.Results) || !Number.isSafeInteger(page.Total) || page.Total < 0 || page.Total > 100000) throw Error("Following unavailable");
  const players = page.Results.flatMap(row => {
    if (typeof row?.User !== "string" || !row.User.trim()) return [];
    const name = row.User.trim();
    const id = typeof row.ULID === "string" && row.ULID.trim() ? row.ULID.trim() : name;
    return [{ name, id }];
  });
  return { players, count: page.Results.length, total: page.Total };
}

export async function loadFollowing(request: (offset: number) => Promise<unknown>, signal: AbortSignal) {
  const players = new Map<string, ComparisonPlayer>();
  let offset = 0;
  for (;;) {
    signal.throwIfAborted();
    const page = followingPage(await request(offset));
    const previous = players.size;
    for (const player of page.players) players.set(player.id, player);
    offset += page.count;
    // Some upstream errors repeat the same page. Don't request it indefinitely.
    if (!page.count || offset >= page.total || players.size === previous) break;
  }
  return [...players.values()];
}
