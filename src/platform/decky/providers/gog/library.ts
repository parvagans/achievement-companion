import {
  isGogProductId, parseGogAchievements, parseGogQuickAccessLibrary, type GogQuickAccessLibrary,
} from "../../../../providers/gog/model";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { nativeSteamText as t } from "../../native-localization";

const rowPattern = /^gog:[1-9]\d{0,19}:([1-9]\d{0,31})$/u;
export type { GogQuickAccessLibrary, GogShortcut } from "../../../../providers/gog/model";

export const gogReadIntervalMs = 5_000;

export interface GogProjection {
  readonly titleId: string;
  readonly accountId: string;
  readonly model: NativeSteamAchievements;
  readonly cacheRevision: string;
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
    && params.getAll("appName").length === 1 && isGogProductId(params.get("appName"));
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
  const data = parseGogAchievements(value, expectedTitle);
  if (data === undefined) return undefined;
  const { titleId, accountId, achievements, cacheRevision } = data;
  const earned: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  const keys = new Set<number>();
  for (const { id, title, description, hidden, unlockedAt, artworkUrl, revealArtworkUrl } of achievements) {
    const bAchieved = unlockedAt > 0;
    const secret = hidden && !bAchieved;
    const row: NativeSteamAchievement = {
      strID: `gog:${titleId}:${id}`, strName: secret ? t("hiddenAchievement") : title,
      strDescription: secret ? "" : description,
      strImage: secret ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : artworkUrl,
      bAchieved, bHidden: hidden, rtUnlocked: unlockedAt, flMinProgress: 0, flCurrentProgress: bAchieved ? 1 : 0, flMaxProgress: 1,
    };
    const key = gogQueryAdapter.key(row);
    if (key === undefined || keys.has(key)) return undefined;
    keys.add(key);
    if (secret) withNativeHiddenAchievementDetails(row, { title, description }, revealArtworkUrl);
    (bAchieved ? earned : locked).push(row);
  }
  earned.sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  return {
    titleId, accountId, cacheRevision,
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
    const response = await callDeckyBackendMethod<unknown>("get_gog_library", { steamId64: viewer });
    return parseGogQuickAccessLibrary(response);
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
