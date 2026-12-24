import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { deckyStorageKeysWithPrefix, readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export const NATIVE_GLOBAL_STATS_DISABLED = "data-ac-native-global-stats-disabled";

const listeners = new Set<() => void>();
const changedPreferences = new Map<string, boolean>();

function storageKey(viewer: string, system: string): string {
  return "ac-native-achievement-global-stats:" + viewer + ":" + system;
}

export function readNativeGlobalStatsPreference(viewer: string, system: string): boolean {
  const key = storageKey(viewer, system);
  const changed = changedPreferences.get(key);
  if (changed !== undefined) return changed;
  const stored = readDeckyStorageText(key);
  if (stored === "on" || stored === "off") return stored === "on";
  return system === "*" || readNativeGlobalStatsPreference(viewer, "*");
}

export function globalStatsSnapshot(viewer: string): Record<string, boolean> {
  const prefix = storageKey(viewer, "");
  const systems = ["*", ...deckyStorageKeysWithPrefix(prefix).map(key => key.slice(prefix.length))];
  return Object.fromEntries(systems.map(system => [system, readNativeGlobalStatsPreference(viewer, system)]));
}

function notifyPreferences() {
  listeners.forEach(listener => listener());
}

function preparePreference(key: string, enabled: boolean) {
  return { key, value: enabled ? "on" : "off",
    cache: () => { changedPreferences.set(key, enabled); }, notify: notifyPreferences };
}

function savePreference(change: ReturnType<typeof preparePreference>) {
  if (!writeDeckyStorageTextPreservingExisting(change.key, change.value)) return false;
  change.cache();
  change.notify();
  return true;
}

export function prepareGlobalStatsPreference(viewer: string, system: string, enabled: boolean) {
  return preparePreference(storageKey(viewer, system), enabled);
}

export function writeNativeGlobalStatsPreference(viewer: string, system: string, enabled: boolean): boolean {
  return readNativeGlobalStatsPreference(viewer, system) === enabled ||
    savePreference(prepareGlobalStatsPreference(viewer, system, enabled));
}

export function subscribeNativeGlobalStatsPreference(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function hasNativeGlobalStats(model: NativeSteamAchievements): boolean {
  return [model.vecHighlight, model.vecAchievedHidden, model.vecUnachieved].some(rows => rows.some(row =>
    typeof row.flAchieved === "number" && Number.isFinite(row.flAchieved) && row.flAchieved >= 0 && row.flAchieved <= 100));
}

// Unlike rates, a missing pin preference lets the native editor choose its
// initial state. Explicit off and on both survive removing the last pin.
export function readPinEditorPreference(viewer: string, system: string): boolean | undefined {
  const key = "ac-native-pin-editor:" + viewer + ":" + system;
  const stored = readDeckyStorageText(key);
  return changedPreferences.get(key) ?? (stored === "on" ? true : stored === "off" ? false : undefined);
}

export function writePinEditorPreference(viewer: string, system: string, value: boolean): void {
  const key = "ac-native-pin-editor:" + viewer + ":" + system;
  savePreference(preparePreference(key, value));
}

const libraryDefaults = { metadata: true, raGameStats: true, steamHunters: true, steamHuntersProfile: true, comparisons: true, summaries: true } as const;
type LibraryOption = keyof typeof libraryDefaults | `hidden:${string}`;

export function readLibraryOption(viewer: string, option: LibraryOption): boolean {
  const key = "ac-native-library:" + viewer + ":" + option;
  const saved = changedPreferences.get(key);
  if (saved !== undefined) return saved;
  const stored = readDeckyStorageText(key);
  if (stored === "on" || stored === "off") return stored === "on";
  // Hidden achievements stay concealed until the player opts in for that system.
  return Object.hasOwn(libraryDefaults, option) && libraryDefaults[option as keyof typeof libraryDefaults];
}

export function prepareLibraryOption(viewer: string, option: LibraryOption, enabled: boolean) {
  return preparePreference("ac-native-library:" + viewer + ":" + option, enabled);
}

export function writeLibraryOption(viewer: string, option: LibraryOption, enabled: boolean): boolean {
  return savePreference(prepareLibraryOption(viewer, option, enabled));
}
