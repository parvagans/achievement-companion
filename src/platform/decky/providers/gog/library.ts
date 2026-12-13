import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { nativeSteamText as t } from "../../native-localization";

const productIdPattern = /^[1-9]\d{0,19}$/u;
const rowPattern = /^gog:[1-9]\d{0,19}:([1-9]\d{0,31})$/u;
const maxAchievements = 4_096;
export const gogReadIntervalMs = 5_000;

export interface GogProjection {
  readonly titleId: string;
  readonly accountId: string;
  readonly model: NativeSteamAchievements;
  readonly cacheRevision: string;
}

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

function productId(value: unknown): value is string {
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

export function isDeckyGogShortcutCandidate(details: {
  readonly strShortcutExe?: string;
  readonly strShortcutLaunchOptions?: string;
}): boolean {
  const command = `${details.strShortcutExe ?? ""} ${details.strShortcutLaunchOptions ?? ""}`;
  const targets = [...command.matchAll(/(?:^|[\s"'])(heroic:\/\/[^\s"']+)/gu)];
  if (targets.length !== 1) return false;
  const target = /^\s*(?:"([^"]+)"|'([^']+)'|([^\s"']+))/u.exec(details.strShortcutExe ?? "");
  const launcher = (target?.[1] ?? target?.[2] ?? target?.[3])?.split("/").at(-1);
  if (!launcher) return false;
  const heroic = /^heroic(?:-games-launcher|-.*\.appimage|\.appimage)?$/iu.test(launcher);
  const flatpak = /^(?:flatpak|flatpak-spawn)$/u.test(launcher)
    && /(?:^|[\s"'])com\.heroicgameslauncher\.hgl(?=[\s"']|$)/u.test(command);
  if (!heroic && !flatpak) return false;
  const uri = targets[0]?.[1] ?? "";
  if (/^heroic:\/\/launch\/gog\/[1-9]\d{0,19}\/?$/u.test(uri)) return true;
  // Steam's embedded browser can treat the authority of a custom URI as part of its path.
  const query = /^heroic:\/\/launch\/?\?([^#]+)$/u.exec(uri)?.[1];
  if (query === undefined) return false;
  const params = new URLSearchParams(query);
  return params.getAll("runner").length === 1 && params.get("runner") === "gog"
    && params.getAll("appName").length === 1 && productId(params.get("appName"));
}

export const gogQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key: row => {
    const id = rowPattern.exec(row.strID)?.[1];
    return id === undefined ? undefined : Number(BigInt(id) % BigInt(Number.MAX_SAFE_INTEGER)) + 1;
  },
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: false,
};

export function projectGogAchievements(value: unknown, expectedTitle?: string): GogProjection | undefined {
  const response = record(value);
  if (response?.["status"] !== "ok") return undefined;
  const { titleId, accountId, achievements } = response;
  if (!productId(titleId) || !productId(accountId) || (expectedTitle !== undefined && expectedTitle !== titleId)
    || !Array.isArray(achievements) || achievements.length === 0 || achievements.length > maxAchievements) return undefined;
  const earned: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  const keys = new Set<number>();
  for (const data of achievements) {
    const item = record(data);
    if (item === undefined) return undefined;
    const { id, title, description, hidden, unlockedAt } = item;
    if (typeof id !== "string" || typeof title !== "string" || !title.trim() || title.length > 1_024
      || typeof description !== "string" || description.length > 8_192
      || typeof hidden !== "boolean" || !integer(unlockedAt, 0, 0xFFFF_FFFF)) return undefined;
    const bAchieved = unlockedAt > 0;
    const secret = hidden && !bAchieved;
    const row: NativeSteamAchievement = {
      strID: `gog:${titleId}:${id}`, strName: secret ? t("hiddenAchievement") : title,
      strDescription: secret ? "" : description,
      strImage: secret ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : image(item["image"]),
      bAchieved, bHidden: hidden, rtUnlocked: unlockedAt, flMinProgress: 0, flCurrentProgress: bAchieved ? 1 : 0, flMaxProgress: 1,
    };
    const key = gogQueryAdapter.key(row);
    if (key === undefined || keys.has(key)) return undefined;
    keys.add(key);
    if (secret) withNativeHiddenAchievementDetails(row, { title, description }, image(item["revealImage"]));
    (bAchieved ? earned : locked).push(row);
  }
  earned.sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  return {
    titleId, accountId, cacheRevision: JSON.stringify([accountId, titleId, achievements]),
    model: { nAchieved: earned.length, nTotal: achievements.length,
      vecHighlight: earned, vecAchievedHidden: [], vecUnachieved: locked },
  };
}

export async function loadGogShortcut(appId: number, viewer: string, expectedTitleId?: string): Promise<GogProjection | undefined> {
  try {
    const response = await callDeckyBackendMethod<unknown>("get_gog_shortcut_achievements", {
      appid: String(appId), steamId64: viewer, ...(expectedTitleId === undefined ? {} : { expectedTitleId }),
    });
    return projectGogAchievements(response, expectedTitleId);
  } catch {
    return undefined;
  }
}

export async function loadGogQuickAccessLibrary(viewer: string): Promise<GogQuickAccessLibrary | undefined> {
  try {
    const response = record(await callDeckyBackendMethod<unknown>("get_gog_library", { steamId64: viewer }));
    if (response?.["status"] === "unmatched") return { games: [] };
    if (response?.["status"] !== "ok" || !Array.isArray(response["games"])) return undefined;
    const games = response["games"].flatMap((data): GogShortcut[] => {
      const row = record(data);
      if (row === undefined) return [];
      const { appId, titleId, title, earned, total } = row;
      if (!integer(appId, 0x8000_0000, 0xFFFF_FFFF) || !productId(titleId) || typeof title !== "string" || title.length > 1_024) return [];
      const artworkUrl = image(row["artworkUrl"]);
      return [{ appId, titleId, title, ...(artworkUrl === "" ? {} : { artworkUrl }),
        ...(integer(total, 0, maxAchievements) && integer(earned, 0, total) ? { earned, total } : {}) }];
    }).sort((a, b) => a.title.localeCompare(b.title));
    const account = record(response["profile"]);
    const name = account?.["name"];
    if (typeof name !== "string" || !name.trim() || name.length > 128) return { games };
    const avatarUrl = image(account?.["avatarUrl"]);
    return { games, profile: { name: name.trim(), ...(avatarUrl ? { avatarUrl } : {}) } };
  } catch {
    return undefined;
  }
}

interface LibraryScope {
  readonly appId: number;
  readonly identity: string;
  readonly viewer: string;
  readonly isCurrent: () => boolean;
  readonly reload?: boolean;
  readonly onUnavailable?: () => void;
}

interface LibraryEntry extends LibraryScope {
  projection?: GogProjection | undefined;
  startedAt: number;
  pending: boolean;
}

let active: LibraryEntry | undefined;
const listeners = new Set<() => void>();

export function subscribeGogLibrary(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function notifyGogLibrary(): void {
  queueMicrotask(() => listeners.forEach(listener => listener()));
}

export function readGogLibrary(appId: number): GogProjection | undefined {
  return active?.appId === appId && active.isCurrent() ? active.projection : undefined;
}

export function clearGogLibrary(): void {
  const hadProjection = active?.projection !== undefined;
  active = undefined;
  if (hadProjection) notifyGogLibrary();
}

export function loadGogLibrary(scope: LibraryScope, onReady: (projection: GogProjection) => void, prepared?: GogProjection): void {
  if (!scope.isCurrent()) return;
  let entry = active;
  if (entry?.appId !== scope.appId || entry.identity !== scope.identity || entry.viewer !== scope.viewer || !entry.isCurrent()) {
    clearGogLibrary();
    entry = { ...scope, startedAt: -Infinity, pending: false };
    active = entry;
  }
  if (entry.pending && prepared === undefined) return;
  if (prepared === undefined && (Date.now() - entry.startedAt < gogReadIntervalMs
    || (entry.startedAt !== -Infinity && !scope.reload))) return;
  const pending = entry;
  pending.startedAt = Date.now();
  pending.pending = true;
  void (prepared !== undefined ? Promise.resolve(prepared) : loadGogShortcut(scope.appId, scope.viewer)).then(projection => {
    if (active !== pending || !scope.isCurrent()) return;
    if (projection === undefined) {
      if (pending.projection !== undefined) {
        delete pending.projection;
        notifyGogLibrary();
        scope.onUnavailable?.();
      }
      return;
    }
    if (prepared === undefined && pending.projection?.cacheRevision === projection.cacheRevision) return;
    pending.projection = projection;
    notifyGogLibrary();
    onReady(projection);
  }).finally(() => { pending.pending = false; });
}
