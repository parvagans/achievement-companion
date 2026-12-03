import { deckyDiagnosticLogger } from "../../decky-diagnostic-logger";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { isNativeTrophyGrade } from "../../decky-native-trophy-grade-icon";
import { nativeSteamText } from "../../native-localization";
import { readDeckyStorageText, removeDeckyStorageTextPreservingExisting, writeDeckyStorageTextPreservingExisting } from "../../storage";

const origin = "https://api.psray.net";
const refreshIntervalMs = 15 * 60 * 1000;
const onlineIdPattern = /^[a-z0-9_-]{1,32}$/iu;
const npwrPattern = /^NPWR\d{5}_\d{2}$/u;
const imageHosts = new Set(["image.api.playstation.com", "psnobj.prod.dl.playstation.net", "image.playstation.com"]);

export interface PsRayShortcut {
  readonly appId: number;
  readonly viewer: string;
  readonly title: string;
}

export interface PsRayTitle {
  readonly setId: number;
  readonly npwr: string;
  readonly title: string;
  readonly platforms: readonly string[];
  readonly selectedPlatform?: string;
}

interface PsRayBinding extends PsRayTitle {
  readonly onlineId: string;
}

export interface PsRayProjection {
  readonly title: string;
  readonly isPs5: boolean;
  readonly model: NativeSteamAchievements;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
}

type JsonRecord = Record<string, unknown>;
function record(input: unknown): JsonRecord | undefined {
  return typeof input === "object" && input !== null && !Array.isArray(input) ? input as JsonRecord : undefined;
}

function isId(input: unknown): input is number {
  return typeof input === "number" && Number.isSafeInteger(input) && input > 0;
}

function readTitle(input: unknown): PsRayTitle | undefined {
  const set = record(input);
  if (!isId(set?.["id"]) || typeof set["np_communication_id"] !== "string" || !npwrPattern.test(set["np_communication_id"])
    || typeof set["name"] !== "string" || !set["name"].trim()) return undefined;
  return {
    setId: set["id"], npwr: set["np_communication_id"], title: set["name"],
    platforms: Array.isArray(set["platform"]) ? Array.from(new Set(set["platform"].filter((platform): platform is string => typeof platform === "string"))) : [],
  };
}

function imageUrl(input: unknown): string {
  if (typeof input !== "string" || input.length > 1024) return "";
  try {
    const url = new URL(input);
    if (url.protocol === "https:" && imageHosts.has(url.hostname) && !url.username && !url.password && !url.port) return url.href;
  } catch { /* Missing artwork is allowed. */ }
  return "";
}

function model(rows: readonly NativeSteamAchievement[]): NativeSteamAchievements {
  const earned = rows.filter(row => row.bAchieved).sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  return {
    nAchieved: earned.length, nTotal: rows.length, vecHighlight: earned, vecAchievedHidden: [],
    vecUnachieved: rows.filter(row => !row.bAchieved),
  };
}

export function projectPsRayTrophies(input: unknown, title: PsRayTitle, onlineId: string): PsRayProjection | undefined {
  const payload = record(input);
  const set = readTitle(payload?.["trophy_set"]);
  const viewer = record(payload?.["viewer_progress"]);
  const groups = payload?.["groups"];
  if (set?.setId !== title.setId || set.npwr !== title.npwr || typeof viewer?.["psnid"] !== "string"
    || viewer["psnid"].toLowerCase() !== onlineId.toLowerCase() || !Array.isArray(viewer["earned_trophies"])
    || !viewer["earned_trophies"].every(isId) || !Array.isArray(groups) || groups.length < 1 || groups.length > 40) return undefined;
  const earned = new Set(viewer["earned_trophies"] as number[]);
  const timestamps = record(viewer["earned_trophies_at"]);
  const rowIds = new Set<number>();
  const groupIds = new Set<string>();
  const rows: NativeSteamAchievement[] = [];
  const subsets: NativeSteamAchievementSet[] = [];
  let base: NativeSteamAchievements | undefined;
  for (const rawGroup of groups) {
    const group = record(rawGroup);
    const groupId = group?.["psn_group_id"];
    if (typeof groupId !== "string" || groupId === "000" || !/^(?:default|\d{3})$/u.test(groupId)
      || groupIds.has(groupId) || !Array.isArray(group?.["trophies"])) return undefined;
    groupIds.add(groupId);
    const groupRows: NativeSteamAchievement[] = [];
    for (const rawTrophy of group["trophies"]) {
      const trophy = record(rawTrophy);
      if (!isId(trophy?.["id"]) || rowIds.has(trophy["id"]) || !isNativeTrophyGrade(trophy["type"])
        || typeof trophy["name"] !== "string" || typeof trophy["is_hidden"] !== "boolean" || rowIds.size >= 1000) return undefined;
      const unlocked = earned.has(trophy["id"]);
      const hidden = trophy["is_hidden"] && !unlocked;
      const icon = imageUrl(trophy["icon_url"]);
      const description = typeof trophy["localized_detail"] === "string" ? trophy["localized_detail"] : trophy["detail"];
      const date = timestamps?.[String(trophy["id"])];
      const time = typeof date === "string" ? Date.parse(date) / 1000 : NaN;
      const rate = typeof trophy["psn_earned_rate"] === "string" && trophy["psn_earned_rate"].trim() !== ""
        ? Number(trophy["psn_earned_rate"]) : trophy["psn_earned_rate"];
      groupRows.push({
        strID: `psray:${trophy["id"]}`, trophyGrade: trophy["type"], bAchieved: unlocked, bHidden: trophy["is_hidden"],
        strName: hidden ? nativeSteamText("hiddenTrophy") : typeof trophy["localized_name"] === "string" ? trophy["localized_name"] : trophy["name"],
        strDescription: !hidden && typeof description === "string" ? description : "",
        strImage: hidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : icon,
        rtUnlocked: unlocked && Number.isFinite(time) && time > 0 ? Math.floor(time) : 0,
        flMinProgress: 0, flCurrentProgress: unlocked ? 1 : 0, flMaxProgress: 1,
        ...(typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= 100 ? { flAchieved: rate } : {}),
      });
      rowIds.add(trophy["id"]);
    }
    rows.push(...groupRows);
    if (groupId === "default") base = model(groupRows);
    else if (groupRows.length > 0) subsets.push({
      id: Number(groupId), name: typeof group["localized_name"] === "string" ? group["localized_name"]
        : typeof group["name"] === "string" ? group["name"] : nativeSteamText("trophyGroup", { id: Number(groupId) }),
      model: model(groupRows),
    });
  }
  const overall = model(rows);
  if (base === undefined || overall.nTotal === 0 || overall.nAchieved !== earned.size) return undefined;
  const platforms = set.platforms.length ? set.platforms : title.platforms;
  // A shared set needs an explicit PS5 choice. A confirmed single-platform set is unambiguous.
  const isPs5 = platforms.includes("PS5")
    && (title.selectedPlatform === undefined ? platforms.length === 1 : title.selectedPlatform === "PS5");
  return { title: set.title, isPs5, model: overall, queryBase: base, querySubsets: subsets };
}

async function request(path: string, params: URLSearchParams): Promise<unknown> {
  const reply = await fetch(`${origin}${path}?${params}`, {
    credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12_000),
  });
  if (!reply.ok) throw new Error(`http-${reply.status}`);
  return record(await reply.json())?.["data"];
}

export async function searchPsRayTitles(title: string): Promise<readonly PsRayTitle[]> {
  const response = await request("/trophies", new URLSearchParams({ q: title.trim().slice(0, 100), per_page: "12" }));
  if (!Array.isArray(response)) throw new Error("invalid-response");
  return response.map(readTitle).filter((value): value is PsRayTitle => value !== undefined);
}

function storageKey(appId: number, viewer: string): string {
  return `ac-psray-binding-v1:${viewer}:${appId}`;
}

export function readPsRayBinding(appId: number, viewer: string): PsRayBinding | undefined {
  try {
    const stored = JSON.parse(readDeckyStorageText(storageKey(appId, viewer)) ?? "null") as PsRayBinding | null;
    if (stored && isId(stored.setId) && npwrPattern.test(stored.npwr) && onlineIdPattern.test(stored.onlineId)
      && typeof stored.title === "string" && Array.isArray(stored.platforms)) return stored;
  } catch { /* A missing or malformed test binding is ignored. */ }
  return undefined;
}

type Failure = "no-public-progress" | "unavailable";
type Result = PsRayProjection | Failure;
interface CacheEntry { readonly key: string; readonly until: number; readonly request: Promise<Result>; }
let cached: CacheEntry | undefined;
const listeners = new Set<(appId: number) => void>();

export function subscribePsRayBinding(listener: (appId: number) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function isPsRayOnlineId(value: string): boolean {
  return onlineIdPattern.test(value.trim());
}

const onlineIdListeners = new Set<(viewer: string) => void>();
const defaultOnlineIdKey = (viewer: string) => `ac-psray-default-online-id:${viewer}`;

export function readPsRayDefaultOnlineId(viewer: string): string | undefined {
  const saved = readDeckyStorageText(defaultOnlineIdKey(viewer));
  return saved !== undefined && saved !== null && isPsRayOnlineId(saved) ? saved : undefined;
}

export function savePsRayDefaultOnlineId(viewer: string, value: string): boolean {
  if (!/^[1-9]\d{16}$/u.test(viewer)) return false;
  const id = value.trim();
  if (id !== "" && !isPsRayOnlineId(id)) return false;
  const key = defaultOnlineIdKey(viewer);
  const saved = id === "" ? removeDeckyStorageTextPreservingExisting(key) : writeDeckyStorageTextPreservingExisting(key, id);
  if (saved) onlineIdListeners.forEach(listener => listener(viewer));
  return saved;
}

export function subscribePsRayDefaultOnlineId(listener: (viewer: string) => void): () => void {
  onlineIdListeners.add(listener);
  return () => { onlineIdListeners.delete(listener); };
}

function readRemote(appId: number, binding: PsRayBinding, entryPoint = "native-game-page"): Promise<Result> {
  const key = `${appId}:${binding.setId}:${binding.npwr}:${binding.onlineId.toLowerCase()}:${binding.selectedPlatform ?? ""}`;
  if (cached?.key === key && cached.until > Date.now()) return cached.request;
  const load = async (): Promise<Result> => {
    let result: Result;
    try {
      const response = await request(`/trophies/${binding.setId}`, new URLSearchParams({ psnid: binding.onlineId }));
      result = projectPsRayTrophies(response, binding, binding.onlineId)
        ?? (record(response)?.["viewer_progress"] === null ? "no-public-progress" : "unavailable");
    } catch { result = "unavailable"; }
    void deckyDiagnosticLogger.record({
      event: typeof result === "object" ? "resource_refresh_completed" : "resource_refresh_failed",
      providerId: "psray", resource: "public-trophies", entryPoint, appId: String(appId), gameId: binding.npwr,
      ...(typeof result === "object" ? { source: "live" } : { errorKind: result }),
    });
    return result;
  };
  const pending = { key, until: Date.now() + refreshIntervalMs, request: load() };
  cached = pending;
  void pending.request.then(result => {
    if (cached === pending && typeof result !== "object") cached = { ...pending, until: Date.now() + 60_000 };
  });
  return pending.request;
}

export async function loadPsRayRunningProjection(appId: number, viewer: string): Promise<PsRayProjection | undefined> {
  const binding = readPsRayBinding(appId, viewer);
  if (binding === undefined) return undefined;
  const result = await readRemote(appId, binding, "steam-overlay");
  return typeof result === "object" ? result : undefined;
}

export async function savePsRayBinding(
  shortcut: PsRayShortcut, title: PsRayTitle, onlineId: string, isCurrent: () => boolean,
): Promise<Result | "save-failed"> {
  const binding: PsRayBinding = { ...title, onlineId: onlineId.trim() };
  if (!isPsRayOnlineId(binding.onlineId)) return "save-failed";
  cached = undefined;
  const result = await readRemote(shortcut.appId, binding);
  if (typeof result !== "object") return result;
  if (!isCurrent() || !writeDeckyStorageTextPreservingExisting(storageKey(shortcut.appId, shortcut.viewer), JSON.stringify(binding))) return "save-failed";
  listeners.forEach(listener => listener(shortcut.appId));
  return result;
}

export function removePsRayBinding(shortcut: PsRayShortcut): boolean {
  if (!removeDeckyStorageTextPreservingExisting(storageKey(shortcut.appId, shortcut.viewer))) return false;
  cached = undefined;
  listeners.forEach(listener => listener(shortcut.appId));
  return true;
}

interface LibraryScope extends Pick<PsRayShortcut, "appId" | "viewer"> {
  readonly identity: string;
  readonly isCurrent: () => boolean;
}
let active: { readonly scope: LibraryScope; projection?: PsRayProjection } | undefined;
const libraryListeners = new Set<() => void>();
let libraryNotificationQueued = false;

function notifyPsRayLibrary(): void {
  if (libraryNotificationQueued) return;
  libraryNotificationQueued = true;
  queueMicrotask(() => {
    libraryNotificationQueued = false;
    libraryListeners.forEach(listener => listener());
  });
}

export function subscribePsRayLibrary(listener: () => void): () => void {
  libraryListeners.add(listener);
  return () => { libraryListeners.delete(listener); };
}

export function clearPsRayLibrary(): void {
  if (active === undefined) return;
  active = undefined;
  notifyPsRayLibrary();
}

export function readPsRayLibrary(appId: number): PsRayProjection | undefined {
  return active?.scope.appId === appId && active.scope.isCurrent() ? active.projection : undefined;
}

export function loadPsRayLibrary(scope: LibraryScope, onReady: (projection: PsRayProjection) => void): void {
  if (active?.scope.appId === scope.appId && active.scope.identity === scope.identity
    && active.scope.viewer === scope.viewer && active.scope.isCurrent()) return;
  const binding = readPsRayBinding(scope.appId, scope.viewer);
  if (binding === undefined) return;
  const entry: NonNullable<typeof active> = { scope };
  active = entry;
  notifyPsRayLibrary();
  void readRemote(scope.appId, binding).then(result => {
    if (entry !== active || !scope.isCurrent() || typeof result !== "object") return;
    entry.projection = result;
    notifyPsRayLibrary();
    onReady(result);
  });
}

export const psRayQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key: row => /^psray:[1-9]\d*$/u.test(row.strID) ? Number(row.strID.slice(6)) : undefined,
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: true,
};
