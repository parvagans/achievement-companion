import { validAcPlayerId } from "./ac-cloud-players";
import { validAcName } from "./ac-cloud-profile";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

const weekMs = 7 * 24 * 60 * 60 * 1000;
const weekEpoch = Date.UTC(1970, 0, 5);
const pageSize = 10;
const maxOffset = 1_000_000;
const invalidResponse = "Invalid AC leaderboard response";
const xpPerLevel = 250;
const xpPerGoal = 25;
const maxLevel = 1 + Math.floor(Number.MAX_SAFE_INTEGER / xpPerLevel);
const maxProviders = 8;
const unlockMilestones = [5, 10, 25, 50, 100];

export type LeaderboardCommand = { action: "read"; scope: "community" | "following" | "friends"; offset: number; period?: "lifetime" };
export type LeaderboardEntry = {
  id: string; name: string; weeklyXp: number; xp?: number; points: number; rank: number; level: number; self: boolean;
};
export type Leaderboard = {
  now: number;
  start: number;
  total: number;
  rank: number;
  position: number;
  points: number;
  level: number;
  xp: number;
  weeklyXp: number;
  unlocks: number;
  milestones: number;
  providers: number;
  entries: LeaderboardEntry[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasKeys(value: object, keys: string[]) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every(key => actual.includes(key));
}

function integerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function normalizeCommand(command: LeaderboardCommand): LeaderboardCommand {
  if (isRecord(command) && hasKeys(command, command.period === "lifetime" ? ["action", "scope", "offset", "period"] : ["action", "scope", "offset"])) {
    const { action, scope, offset, period } = command;
    if (action === "read" && (scope === "community" || scope === "following" || scope === "friends")
      && integerBetween(offset, 0, maxOffset) && offset % pageSize === 0) return { action, scope, offset, ...(period && { period }) };
  }
  throw new Error("Invalid AC leaderboard request");
}

function parseEntry(value: unknown, total: number, lifetime: boolean): LeaderboardEntry {
  const keys = ["id", "name", "weeklyXp", "points", "rank", "level", "self"];
  if (lifetime) keys.push("xp");
  if (!isRecord(value) || !hasKeys(value, keys)) {
    throw new Error(invalidResponse);
  }
  const { id, name, weeklyXp, xp, points, rank, level, self } = value;
  if (!validAcPlayerId(id) || typeof name !== "string" || !(validAcName(name) || (name.length === 9 && /^AC-[A-F0-9]{6}$/.test(name)))
    || !integerBetween(points, 0, 3) || !integerBetween(rank, 1, total)
    || !integerBetween(weeklyXp, xpPerGoal * points, Number.MAX_SAFE_INTEGER)
    || !integerBetween(level, 1 + Math.floor(weeklyXp / xpPerLevel), maxLevel)
    || typeof self !== "boolean") {
    throw new Error(invalidResponse);
  }
  if (lifetime) {
    if (!integerBetween(xp, Math.max(1, weeklyXp), Number.MAX_SAFE_INTEGER)
      || level !== 1 + Math.floor(xp / xpPerLevel)) throw new Error(invalidResponse);
    return { id, name, weeklyXp, xp, points, rank, level, self };
  }
  return { id, name, weeklyXp, points, rank, level, self };
}

export async function requestLeaderboard(viewer: string, command: LeaderboardCommand): Promise<Leaderboard> {
  const assertViewer = () => {
    if (!viewer || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  };
  assertViewer();
  const request = normalizeCommand(command);
  const response = await callDeckyBackendMethod<unknown>("ac_cloud_request", "leaderboard", viewer, {
    ...request, includeIds: true, verified: true, scoring: "ac",
  });
  assertViewer();
  if (!isRecord(response) || response["ok"] !== true) throw new Error("AC leaderboard unavailable");
  if (!hasKeys(response, [
    "ok", "now", "start", "total", "rank", "position", "points", "level", "xp", "weeklyXp",
    "unlocks", "milestones", "providers", "entries",
  ])) {
    throw new Error(invalidResponse);
  }
  const { now, start, total, rank, position, points, level, xp, weeklyXp, unlocks, milestones, providers, entries } = response;
  if (!integerBetween(now, weekEpoch, 8.64e15) || start !== now - (now - weekEpoch) % weekMs
    || !integerBetween(total, 0, Number.MAX_SAFE_INTEGER) || !integerBetween(position, 0, total)
    || !integerBetween(rank, position === 0 ? 0 : 1, position) || !integerBetween(points, 0, 3)
    || !integerBetween(xp, 0, Number.MAX_SAFE_INTEGER) || level !== 1 + Math.floor(xp / xpPerLevel)
    || !integerBetween(weeklyXp, 0, xp) || !integerBetween(unlocks, 0, Number.MAX_SAFE_INTEGER)
    || milestones !== unlockMilestones.filter(target => unlocks >= target).length
    || !integerBetween(providers, 0, Math.min(maxProviders, unlocks))
    || weeklyXp !== 10 * unlocks + xpPerGoal * points + 50 * milestones
    || !Array.isArray(entries) || entries.length !== Math.min(pageSize, Math.max(0, total - request.offset))) {
    throw new Error(invalidResponse);
  }
  const page = Array.from(entries, value => parseEntry(value, total, request.period === "lifetime"));
  const validEntries = page.every((entry, index) => {
    const previous = page[index - 1];
    const rowPosition = request.offset + index + 1;
    if (entry.self !== (rowPosition === position)
      || (entry.self && (entry.rank !== rank || entry.weeklyXp !== weeklyXp || entry.points !== points || entry.level !== level
        || (request.period === "lifetime" && entry.xp !== xp)))) return false;
    if (!previous) return entry.rank <= rowPosition;
    const score = entry.xp ?? entry.weeklyXp;
    const previousScore = previous.xp ?? previous.weeklyXp;
    if (score === previousScore) return entry.rank === previous.rank;
    return score < previousScore && entry.rank === rowPosition;
  });
  if (!validEntries || new Set(page.map(entry => entry.id)).size !== page.length) throw new Error(invalidResponse);
  return { now, start, total, rank, position, points, level, xp, weeklyXp, unlocks, milestones, providers, entries: page };
}
