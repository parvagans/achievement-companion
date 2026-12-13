import { useEffect, useSyncExternalStore } from "react";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeTrophyGrade } from "../../decky-native-steam-achievement-types";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "../../storage";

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

export type LocalEmulatorTrophyCounts = Readonly<Record<NativeTrophyGrade, number>>;

interface LocalEmulatorTrophyGame extends LocalEmulatorGameProgress {
  readonly trophyCounts: LocalEmulatorTrophyCounts;
}

type LocalEmulatorProviderGame = XeniaProviderGame | LocalEmulatorTrophyGame;

interface LocalEmulatorHiddenGame {
  readonly titleId: string;
  readonly title: string;
}

export type LocalEmulatorProviderResult<Game extends LocalEmulatorProviderGame = LocalEmulatorProviderGame> =
  | { readonly status: "ready"; readonly profiles: readonly LocalEmulatorProviderProfile[]; readonly profileId: string; readonly games: readonly Game[] }
  | { readonly status: "choose-profile"; readonly profiles: readonly LocalEmulatorProviderProfile[] }
  | { readonly status: "no-shortcuts" | "no-profile" | "unavailable" };

export type XeniaProviderResult = LocalEmulatorProviderResult<XeniaProviderGame>;

interface LocalEmulatorProviderState {
  readonly enabled: boolean;
  readonly loading: boolean;
  readonly saveFailed: boolean;
  readonly selectedProfileId: string | undefined;
  readonly result: LocalEmulatorProviderResult | undefined;
  readonly checkedAt: number | undefined;
}

const profileIdPattern = /^[a-f0-9]{64}$/u;
const titleIdPatterns = {
  xenia: /^[0-9A-F]{8}$/u,
  rpcs3: /^(?:[A-Z]{4}[0-9]{5}|NPWR[0-9]{5}_[0-9]{2})$/u,
  shadps4: /^(?:CUSA[0-9]{5}|NPWR[0-9]{5}_[0-9]{2})$/u,
} satisfies Record<LocalEmulatorProviderKind, RegExp>;
const maxGames = 1024;
const maxProfiles = 64;
const maxXeniaAchievements = 1000;
const maxLocalTrophies = 1024;
const maxGamerscore = maxXeniaAchievements * 0xFFFF_FFFF;
const pngPrefixLength = "data:image/png;base64,".length;
const maxXeniaIconUrlLength = pngPrefixLength + 131_072;
const maxTrophyIconUrlLength = pngPrefixLength + 4 * Math.ceil(576 * 1024 / 3);
const pngDataUrlPattern = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/u;
const refreshIntervalMs = 30_000;
const inactive: LocalEmulatorProviderState = {
  enabled: false, loading: false, saveFailed: false,
  selectedProfileId: undefined, result: undefined, checkedAt: undefined,
};
const unavailable = { status: "unavailable" } as const;
const noHiddenGames: readonly LocalEmulatorHiddenGame[] = [];
const states = new Map<string, LocalEmulatorProviderState>();
const hiddenByProfile = new Map<string, readonly LocalEmulatorHiddenGame[]>();
const listeners = new Set<() => void>();

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

function isProfileId(value: unknown): value is string {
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
    const row = record(raw);
    if (row === undefined) return undefined;
    const { id, name, gamesCount } = row;
    if (!isProfileId(id) || ids.has(id)) return undefined;
    ids.add(id);
    profiles.push({
      id,
      ...(typeof name === "string" && name.trim() && name.length <= 96
        && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(name) ? { name: name.trim() } : {}),
      ...(validCount(gamesCount, maxGames) ? { gamesCount } : {}),
    });
  }
  return profiles;
}

function readTrophyCounts(input: unknown, unlocked: number): LocalEmulatorTrophyCounts | undefined {
  const { platinum, gold, silver, bronze } = record(input) ?? {};
  if (!validCount(platinum, unlocked) || !validCount(gold, unlocked)
    || !validCount(silver, unlocked) || !validCount(bronze, unlocked)
    || platinum + gold + silver + bronze > unlocked) return undefined;
  return { platinum, gold, silver, bronze };
}

export function parseLocalEmulatorProviderResult(kind: "xenia", input: unknown): XeniaProviderResult;
export function parseLocalEmulatorProviderResult(kind: LocalEmulatorProviderKind, input: unknown): LocalEmulatorProviderResult;
export function parseLocalEmulatorProviderResult(kind: LocalEmulatorProviderKind, input: unknown): LocalEmulatorProviderResult {
  const response = record(input);
  if (response === undefined) return unavailable;
  const { status, profileId, games } = response;
  if (status === "no-shortcuts" || status === "no-profile") return { status };
  if (status !== "ready" && status !== "choose-profile") return unavailable;
  const profiles = readProfiles(response["profiles"]);
  if (profiles === undefined) return unavailable;
  if (status === "choose-profile") return { status, profiles };
  if (!isProfileId(profileId) || !profiles.some(profile => profile.id === profileId)
    || !Array.isArray(games) || games.length > maxGames) return unavailable;

  const verifiedGames: LocalEmulatorProviderGame[] = [];
  const titleIds = new Set<string>();
  const titleIdPattern = titleIdPatterns[kind];
  const achievementLimit = kind === "xenia" ? maxXeniaAchievements : maxLocalTrophies;
  const maxIconUrlLength = kind === "xenia" ? maxXeniaIconUrlLength : maxTrophyIconUrlLength;
  for (const raw of games) {
    const row = record(raw);
    if (row === undefined) return unavailable;
    const { titleId, title, unlocked, totalAchievements, iconUrl, shortcutAppId } = row;
    if (typeof titleId !== "string" || !titleIdPattern.test(titleId) || titleIds.has(titleId)
      || typeof title !== "string" || !title.trim() || title.length > 256
      || !validCount(totalAchievements, achievementLimit) || totalAchievements === 0
      || !validCount(unlocked, totalAchievements)) return unavailable;
    titleIds.add(titleId);
    const progress = {
      titleId, title: title.trim(), unlocked, totalAchievements,
      ...(typeof iconUrl === "string" && iconUrl.length <= maxIconUrlLength && pngDataUrlPattern.test(iconUrl) ? { iconUrl } : {}),
      ...(validShortcutAppId(shortcutAppId) ? { shortcutAppId } : {}),
    };
    if (kind === "xenia") {
      const { earned, total } = row;
      if (!validCount(total, maxGamerscore) || !validCount(earned, total)) return unavailable;
      verifiedGames.push({ ...progress, earned, total });
    } else {
      const trophyCounts = readTrophyCounts(row["trophyCounts"], unlocked);
      if (trophyCounts === undefined) return unavailable;
      verifiedGames.push({ ...progress, trophyCounts });
    }
  }
  return { status, profiles, profileId, games: verifiedGames };
}

export function parseXeniaProviderResult(input: unknown): XeniaProviderResult {
  return parseLocalEmulatorProviderResult("xenia", input);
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

function subscribeToProvider(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(key: string, state: LocalEmulatorProviderState): void {
  states.set(key, state);
  for (const notify of listeners) notify();
}

function preferenceKey(kind: LocalEmulatorProviderKind, viewer: string): string {
  return `ac-${kind}-provider-v1:${viewer}`;
}

function hiddenGamesKey(kind: LocalEmulatorProviderKind, viewer: string, profileId: string): string {
  return `${preferenceKey(kind, viewer)}:hidden:${profileId}`;
}

function readHiddenGames(kind: LocalEmulatorProviderKind, key: string): readonly LocalEmulatorHiddenGame[] {
  const cached = hiddenByProfile.get(key);
  if (cached !== undefined) return cached;

  const hidden = new Map<string, LocalEmulatorHiddenGame>();
  const saved = readDeckyStorageText(key);
  if (saved !== undefined) {
    try {
      const rows: unknown = JSON.parse(saved);
      if (Array.isArray(rows)) {
        for (const entry of rows.slice(0, maxGames)) {
          const { titleId, title } = record(entry) ?? {};
          if (typeof titleId === "string" && titleIdPatterns[kind].test(titleId)
            && typeof title === "string" && title.trim() && title.length <= 256) {
            hidden.set(titleId, { titleId, title: title.trim() });
          }
        }
      }
    } catch { /* Invalid optional storage leaves the game list visible. */ }
  }
  const games = hidden.size === 0 ? noHiddenGames : Array.from(hidden.values());
  hiddenByProfile.set(key, games);
  return games;
}

function currentProfile(state: LocalEmulatorProviderState): Extract<LocalEmulatorProviderResult, { status: "ready" }> | undefined {
  return state.enabled && state.result?.status === "ready" ? state.result : undefined;
}

function saveHiddenGame(kind: LocalEmulatorProviderKind, viewer: string | undefined,
  profileId: string | undefined, titleId: string, shouldHide: boolean): boolean {
  if (viewer === undefined || profileId === undefined || !titleIdPatterns[kind].test(titleId)) return false;
  const active = currentProfile(readDeckyLocalEmulatorProviderState(kind, viewer));
  if (active?.profileId !== profileId) return false;

  const key = hiddenGamesKey(kind, viewer, profileId);
  const hidden = readHiddenGames(kind, key);
  const wasHidden = hidden.some(game => game.titleId === titleId);
  if (shouldHide === wasHidden) return false;
  const visibleGame = shouldHide ? active.games.find(game => game.titleId === titleId) : undefined;
  if (shouldHide && (visibleGame === undefined || hidden.length >= maxGames)) return false;
  const next = visibleGame !== undefined
    ? [...hidden, { titleId, title: visibleGame.title }]
    : hidden.filter(game => game.titleId !== titleId);
  if (!writeDeckyStorageTextPreservingExisting(key, JSON.stringify(next))) return false;
  hiddenByProfile.set(key, next);
  for (const notify of listeners) notify();
  return true;
}

export function readDeckyLocalEmulatorProviderState(
  kind: LocalEmulatorProviderKind, viewer = readDeckySteamShortcutViewer(),
): LocalEmulatorProviderState {
  if (viewer === undefined || viewer !== readDeckySteamShortcutViewer()) return inactive;
  const key = preferenceKey(kind, viewer);
  const cached = states.get(key);
  if (cached !== undefined) return cached;

  let state = inactive;
  const text = readDeckyStorageText(key);
  if (text !== undefined) {
    try {
      const saved = record(JSON.parse(text));
      const { enabled, profileId } = saved ?? {};
      if (typeof enabled === "boolean") {
        state = { ...inactive, enabled, selectedProfileId: isProfileId(profileId) ? profileId : undefined };
      }
    } catch { /* Invalid saved settings leave the provider off. */ }
  }
  states.set(key, state);
  return state;
}

function savePreference(kind: LocalEmulatorProviderKind, viewer: string, next: LocalEmulatorProviderState): boolean {
  const key = preferenceKey(kind, viewer);
  const previous = readDeckyLocalEmulatorProviderState(kind, viewer);
  if (!writeDeckyStorageTextPreservingExisting(key, JSON.stringify({
    enabled: next.enabled, profileId: next.selectedProfileId,
  }))) {
    publish(key, { ...previous, loading: false, saveFailed: true });
    return false;
  }
  publish(key, next);
  return true;
}

export async function refreshDeckyLocalEmulatorProvider(
  kind: LocalEmulatorProviderKind,
  viewer = readDeckySteamShortcutViewer(),
  force = false,
): Promise<void> {
  if (viewer === undefined || viewer !== readDeckySteamShortcutViewer()) return;
  const key = preferenceKey(kind, viewer);
  const previous = readDeckyLocalEmulatorProviderState(kind, viewer);
  if (!previous.enabled || previous.loading
    || (!force && previous.checkedAt !== undefined && Date.now() - previous.checkedAt < refreshIntervalMs)) return;

  const pending = { ...previous, loading: true };
  publish(key, pending);
  let result: LocalEmulatorProviderResult = unavailable;
  try {
    const method = kind === "xenia" ? "get_xenia_profile_summary" : "get_local_trophy_profile_summary";
    result = parseLocalEmulatorProviderResult(kind, await callDeckyBackendMethod<unknown>(method, {
      ...(kind === "xenia" ? {} : { provider: kind }),
      steamId64: viewer,
      ...(pending.selectedProfileId === undefined ? {} : { profileId: pending.selectedProfileId }),
    }));
  } catch { /* A missing or unreadable local profile is retryable. */ }
  if (states.get(key) !== pending) return;
  // Only the active account can consume the result, including after a late response.
  if (viewer !== readDeckySteamShortcutViewer()) {
    publish(key, { ...previous, loading: false });
    return;
  }
  publish(key, { ...pending, result, loading: false, checkedAt: Date.now() });
}

export function refreshDeckyRpcs3ProviderAfterDiscMatch(viewer = readDeckySteamShortcutViewer()): void {
  if (viewer === undefined || viewer !== readDeckySteamShortcutViewer()) return;
  const state = readDeckyLocalEmulatorProviderState("rpcs3", viewer);
  if (!state.enabled) return;
  // An in-flight scan may have read the previous match. Supersede its result.
  if (state.loading) publish(preferenceKey("rpcs3", viewer), { ...state, loading: false });
  void refreshDeckyLocalEmulatorProvider("rpcs3", viewer, true);
}

function setDeckyLocalEmulatorProviderEnabled(kind: LocalEmulatorProviderKind, viewer: string | undefined, enabled: boolean): void {
  if (viewer === undefined || viewer !== readDeckySteamShortcutViewer()) return;
  const previous = readDeckyLocalEmulatorProviderState(kind, viewer);
  if (previous.enabled === enabled) return;
  const next = { ...inactive, enabled, selectedProfileId: previous.selectedProfileId };
  if (savePreference(kind, viewer, next) && enabled) void refreshDeckyLocalEmulatorProvider(kind, viewer);
}

function selectDeckyLocalEmulatorProviderProfile(kind: LocalEmulatorProviderKind, viewer: string | undefined, profileId?: string): void {
  if (viewer === undefined || viewer !== readDeckySteamShortcutViewer()) return;
  const state = readDeckyLocalEmulatorProviderState(kind, viewer);
  const result = state.result;
  if (!state.enabled || state.loading || profileId === state.selectedProfileId
    || (profileId !== undefined && (result === undefined || !("profiles" in result)
      || !result.profiles.some(profile => profile.id === profileId)))) return;
  const next = { ...inactive, enabled: true, selectedProfileId: profileId };
  if (savePreference(kind, viewer, next)) void refreshDeckyLocalEmulatorProvider(kind, viewer);
}

export function useDeckyLocalEmulatorProvider(kind: LocalEmulatorProviderKind, refreshOnOpen: boolean) {
  const viewer = readDeckySteamShortcutViewer();
  const state = useSyncExternalStore(subscribeToProvider,
    () => readDeckyLocalEmulatorProviderState(kind, viewer), () => inactive);
  const profileId = currentProfile(state)?.profileId;
  const hiddenGames = useSyncExternalStore(subscribeToProvider,
    () => viewer === undefined || profileId === undefined || currentProfile(readDeckyLocalEmulatorProviderState(kind, viewer))?.profileId !== profileId
      ? noHiddenGames : readHiddenGames(kind, hiddenGamesKey(kind, viewer, profileId)),
    () => noHiddenGames);
  useEffect(() => {
    if (refreshOnOpen && state.enabled && viewer !== undefined) void refreshDeckyLocalEmulatorProvider(kind, viewer);
  }, [kind, refreshOnOpen, state.enabled, viewer]);
  return {
    ...state,
    hiddenGames,
    canEnable: viewer !== undefined,
    onEnableChange: (enabled: boolean) => setDeckyLocalEmulatorProviderEnabled(kind, viewer, enabled),
    onRefresh: () => { if (viewer !== undefined) void refreshDeckyLocalEmulatorProvider(kind, viewer, true); },
    onSelectProfile: (profileId?: string) => selectDeckyLocalEmulatorProviderProfile(kind, viewer, profileId),
    onHideGame: (titleId: string) => saveHiddenGame(kind, viewer, profileId, titleId, true),
    onRestoreGame: (titleId: string) => saveHiddenGame(kind, viewer, profileId, titleId, false),
  };
}

export function readDeckyXeniaProviderState(viewer = readDeckySteamShortcutViewer()) {
  return readDeckyLocalEmulatorProviderState("xenia", viewer);
}

export function refreshDeckyXeniaProvider(viewer = readDeckySteamShortcutViewer(), force = false): Promise<void> {
  return refreshDeckyLocalEmulatorProvider("xenia", viewer, force);
}

export function setDeckyXeniaProviderEnabled(viewer: string | undefined, enabled: boolean): void {
  setDeckyLocalEmulatorProviderEnabled("xenia", viewer, enabled);
}

export function selectDeckyXeniaProviderProfile(viewer: string | undefined, profileId?: string): void {
  selectDeckyLocalEmulatorProviderProfile("xenia", viewer, profileId);
}

export function useDeckyXeniaProvider(refreshOnOpen: boolean) {
  return useDeckyLocalEmulatorProvider("xenia", refreshOnOpen);
}
