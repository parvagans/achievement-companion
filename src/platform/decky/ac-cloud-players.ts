import { subscribeCloudAccess } from "./ac-cloud-sync";
import { validAcName, validAcPlayerStats, type AcPlayerStats } from "./ac-cloud-profile";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

const reportReasons = ["abuse", "impersonation", "contact", "other"] as const;
const resultReasons = ["unavailable", "limited", "duplicate", "full", "restricted"] as const;
const relations = ["none", "favorite", "friend", "blocked"] as const;
const playerId = /^AC-[A-F0-9]{20}$/;
const playerIdQuery = /^AC-[A-F0-9]{20}$/i;
const directoryPageSize = 20;

export type PlayerCommand =
  | { action: "read" }
  | { action: "directory"; cursor: string | null; query?: string }
  | { action: "find"; query: string; stats?: true }
  | { action: "favorite" | "remove" | "block" | "unblock" | "mute" | "unmute"; id: string }
  | { action: "report"; id: string; name: string; reason: typeof reportReasons[number] };

export type CloudPlayer = {
  id: string;
  name: string | null;
  level?: number | undefined;
  sprintBadge?: true;
  stats?: AcPlayerStats;
  relation: typeof relations[number];
  muted: boolean;
};

export type PlayerResult = {
  reason?: typeof resultReasons[number];
  players?: CloudPlayer[];
  nextCursor?: string | null;
  player?: CloudPlayer;
  updated?: boolean;
};

function hasKeys(value: object, keys: string[]) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every(key => actual.includes(key));
}

export function validAcPlayerId(value: unknown): value is string {
  return typeof value === "string" && value.length === 23 && playerId.test(value);
}

function normalizeCommand(command: PlayerCommand): PlayerCommand {
  if (!command || typeof command !== "object" || Array.isArray(command)) throw new Error("Invalid AC player request");
  const { action } = command;
  switch (action) {
    case "read":
      if (hasKeys(command, ["action"])) return { action };
      break;
    case "directory": {
      const { cursor, query } = command;
      if (cursor !== null && !validAcPlayerId(cursor)) break;
      if (hasKeys(command, ["action", "cursor"])) return { action, cursor };
      if (hasKeys(command, ["action", "cursor", "query"]) && typeof query === "string") {
        const search = query.trim();
        if (!search) return { action, cursor };
        if ((search.length <= 20 && !/[^A-Za-z0-9_]/.test(search) && /[A-Za-z]/.test(search))
          || playerIdQuery.test(search)) return { action, cursor, query: search };
      }
      break;
    }
    case "find":
      const stats = command.stats === true;
      if (hasKeys(command, stats ? ["action", "query", "stats"] : ["action", "query"]) && typeof command.query === "string") {
        const query = command.query.trim();
        if (validAcName(query) || playerIdQuery.test(query)) return { action, query, ...(stats && { stats: true }) };
      }
      break;
    case "favorite":
    case "remove":
    case "block":
    case "unblock":
    case "mute":
    case "unmute":
      if (hasKeys(command, ["action", "id"]) && validAcPlayerId(command.id)) {
        return { action, id: command.id };
      }
      break;
    case "report":
      if (hasKeys(command, ["action", "id", "name", "reason"]) && validAcPlayerId(command.id)
        && typeof command.name === "string" && validAcName(command.name) && reportReasons.includes(command.reason)) {
        return { action, id: command.id, name: command.name, reason: command.reason };
      }
      break;
  }
  throw new Error("Invalid AC player request");
}

function parsePlayer(value: unknown): CloudPlayer {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const { id, name, relation, muted, level, sprintBadge, stats } = value as Record<string, unknown>;
    const validRelation = relations.find(candidate => candidate === relation);
    if (validAcPlayerId(id) && (name === null || (typeof name === "string" && validAcName(name)))
      && validRelation && typeof muted === "boolean") {
      const showLevel = validRelation !== "blocked" && typeof level === "number" && Number.isSafeInteger(level)
        && level >= 1 && level <= 1 + Math.floor(Number.MAX_SAFE_INTEGER / 250);
      return {
        id, name, relation: validRelation, muted, ...(showLevel && { level }),
        ...(validRelation !== "blocked" && sprintBadge === true && { sprintBadge }),
        ...(validRelation !== "blocked" && stats !== undefined && validAcPlayerStats(stats) && { stats }),
      };
    }
  }
  throw new Error("Invalid AC player response");
}

const relationListeners = new Set<(viewer: string) => void>();

export function subscribeAcPlayerRelations(listener: (viewer: string) => void) {
  relationListeners.add(listener);
  return () => { relationListeners.delete(listener); };
}

const listCache = new Map<string, { expiresAt: number; request: Promise<PlayerResult> }>();
const listCacheTtlMs = 30_000;
const maxCachedLists = 32;
let listViewer: string | undefined;
let listVersion = 0;

function clearPlayerCache() {
  listCache.clear();
  listVersion++;
}

function invalidatePlayerCache(viewer: string) {
  if (listViewer === viewer) clearPlayerCache();
}

subscribeCloudAccess(invalidatePlayerCache);

export async function requestCommunityPlayers(
  viewer: string,
  command: Extract<PlayerCommand, { action: "read" | "directory" | "find" }>,
): Promise<PlayerResult> {
  if (!viewer || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  if (listViewer !== viewer) {
    clearPlayerCache();
    listViewer = viewer;
  }
  const key = command.action === "read" ? "saved" : command.action === "find"
    ? JSON.stringify(["find", command.query.trim().toLowerCase(), command.stats === true])
    : JSON.stringify(["directory", command.cursor, command.query?.trim().toLowerCase()]);
  const cached = listCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.request;

  const version = listVersion;
  const entry = {
    expiresAt: Infinity,
    request: requestPlayers(viewer, command).then(
      result => {
        if (version !== listVersion || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC player list changed");
        if (listCache.get(key) === entry) {
          if (result.players || result.player) entry.expiresAt = Date.now() + listCacheTtlMs;
          else listCache.delete(key);
        }
        return result;
      },
      error => {
        if (listCache.get(key) === entry) listCache.delete(key);
        throw error;
      },
    ),
  };
  if (listCache.size >= maxCachedLists) listCache.delete(listCache.keys().next().value!);
  listCache.set(key, entry);
  return entry.request;
}

export async function requestPlayers(viewer: string, command: PlayerCommand): Promise<PlayerResult> {
  const assertViewer = () => {
    if (!viewer || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  };
  assertViewer();
  const request = normalizeCommand(command);
  const response = await callDeckyBackendMethod<Record<string, unknown>>("ac_cloud_request", "players", viewer, request);
  assertViewer();
  const { ok, reason: responseReason, players, player, updated, nextCursor } = response ?? {};
  if (ok !== true) throw new Error("AC players unavailable");
  if (responseReason !== undefined) {
    const reason = resultReasons.find(candidate => candidate === responseReason);
    if (reason) return { reason };
    throw new Error("Invalid AC player response");
  }

  switch (request.action) {
    case "read":
    case "directory": {
      const limit = request.action === "directory" ? directoryPageSize : 128;
      if (!Array.isArray(players) || players.length > limit) break;
      const entries = Array.from(players, parsePlayer);
      if (request.action === "read") {
        if (new Set(entries.map(entry => entry.id)).size !== entries.length) break;
        return { players: entries };
      }
      const ordered = entries.every((entry, index) =>
        !entry.muted && entry.relation !== "blocked"
        && entry.id > (entries[index - 1]?.id ?? request.cursor ?? ""));
      if (!ordered) break;
      if (nextCursor === null || (validAcPlayerId(nextCursor)
        && entries.length === limit && nextCursor === entries.at(-1)?.id)) {
        return { players: entries, nextCursor };
      }
      break;
    }
    case "find":
      return { player: parsePlayer(player) };
    default:
      if (updated === true) {
        if (request.action !== "report") {
          invalidatePlayerCache(viewer);
          relationListeners.forEach(listener => listener(viewer));
        }
        return { updated: true };
      }
  }
  throw new Error("Invalid AC player response");
}
