import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export const NATIVE_GLOBAL_STATS_DISABLED = "data-ac-native-global-stats-disabled";

const listeners = new Set<() => void>();
const changedPreferences = new Map<string, boolean>();

function storageKey(viewer: string, system: string): string {
  return "ac-native-achievement-global-stats:" + viewer + ":" + system;
}

export function readNativeGlobalStatsPreference(viewer: string, system: string): boolean {
  const key = storageKey(viewer, system);
  return changedPreferences.get(key) ?? readDeckyStorageText(key) !== "off";
}

export function writeNativeGlobalStatsPreference(viewer: string, system: string, enabled: boolean): void {
  if (readNativeGlobalStatsPreference(viewer, system) === enabled) return;
  const key = storageKey(viewer, system);
  changedPreferences.set(key, enabled);
  writeDeckyStorageTextPreservingExisting(key, enabled ? "on" : "off");
  listeners.forEach(listener => listener());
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
  changedPreferences.set(key, value);
  writeDeckyStorageTextPreservingExisting(key, value ? "on" : "off");
  listeners.forEach(listener => listener());
}

const libraryDefaults = { metadata: true, steamHunters: true, steamHuntersProfile: true } as const;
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

export function writeLibraryOption(viewer: string, option: LibraryOption, enabled: boolean): void {
  const key = "ac-native-library:" + viewer + ":" + option;
  changedPreferences.set(key, enabled);
  writeDeckyStorageTextPreservingExisting(key, enabled ? "on" : "off");
  listeners.forEach(listener => listener());
}
