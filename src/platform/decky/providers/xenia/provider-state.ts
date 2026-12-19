import { useEffect, useSyncExternalStore } from "react";
import {
  isLocalEmulatorProfileId, isLocalEmulatorTitleId, maxLocalEmulatorGames, parseLocalEmulatorProviderResult,
  readLocalEmulatorRecord, unavailableLocalEmulatorProviderResult, type LocalEmulatorProviderKind, type LocalEmulatorProviderResult,
} from "../../../../providers/local-emulators/profile";
import { providerRequestOutcome, recordSupportDiagnostic } from "../../decky-support-diagnostics";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "../../storage";

interface LocalEmulatorHiddenGame {
  readonly titleId: string;
  readonly title: string;
}

interface LocalEmulatorProviderState {
  readonly enabled: boolean;
  readonly loading: boolean;
  readonly saveFailed: boolean;
  readonly selectedProfileId: string | undefined;
  readonly result: LocalEmulatorProviderResult | undefined;
  readonly checkedAt: number | undefined;
}

const refreshIntervalMs = 30_000;
const inactive: LocalEmulatorProviderState = {
  enabled: false, loading: false, saveFailed: false,
  selectedProfileId: undefined, result: undefined, checkedAt: undefined,
};
const noHiddenGames: readonly LocalEmulatorHiddenGame[] = [];
const states = new Map<string, LocalEmulatorProviderState>();
const hiddenByProfile = new Map<string, readonly LocalEmulatorHiddenGame[]>();
const listeners = new Set<() => void>();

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
        for (const entry of rows.slice(0, maxLocalEmulatorGames)) {
          const { titleId, title } = readLocalEmulatorRecord(entry) ?? {};
          if (isLocalEmulatorTitleId(kind, titleId)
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
  if (viewer === undefined || profileId === undefined || !isLocalEmulatorTitleId(kind, titleId)) return false;
  const active = currentProfile(readDeckyLocalEmulatorProviderState(kind, viewer));
  if (active?.profileId !== profileId) return false;

  const key = hiddenGamesKey(kind, viewer, profileId);
  const hidden = readHiddenGames(kind, key);
  const wasHidden = hidden.some(game => game.titleId === titleId);
  if (shouldHide === wasHidden) return false;
  const visibleGame = shouldHide ? active.games.find(game => game.titleId === titleId) : undefined;
  if (shouldHide && (visibleGame === undefined || hidden.length >= maxLocalEmulatorGames)) return false;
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
      const saved = readLocalEmulatorRecord(JSON.parse(text));
      const { enabled, profileId } = saved ?? {};
      if (typeof enabled === "boolean") {
        state = { ...inactive, enabled, selectedProfileId: isLocalEmulatorProfileId(profileId) ? profileId : undefined };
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
  const started = Date.now();
  recordSupportDiagnostic({ provider: kind, operation: "profile-scan", outcome: "started", surface: "qam" });
  let result: LocalEmulatorProviderResult = unavailableLocalEmulatorProviderResult;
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
  recordSupportDiagnostic({ provider: kind, operation: "profile-scan", outcome: providerRequestOutcome(result.status),
    detail: result.status, surface: "qam", durationMs: Date.now() - started,
    ...(result.status === "ready" ? { count: result.games.length } : {}) }, true, result.status === "ready");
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
