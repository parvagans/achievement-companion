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
