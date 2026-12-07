import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";

interface HiddenAchievementDetails {
  readonly title: string;
  readonly description: string;
}

// Spoilers stay off the public row and its Steam query/cache representation.
const hiddenDetails = new WeakMap<NativeSteamAchievement, HiddenAchievementDetails>();

export function withNativeHiddenAchievementDetails(
  row: NativeSteamAchievement, input: unknown,
): NativeSteamAchievement {
  if (!row.bHidden || row.bAchieved || typeof input !== "object" || input === null) return row;
  const { title, description } = input as Partial<HiddenAchievementDetails>;
  if (typeof title === "string" && title.trim() && typeof description === "string"
    && (title !== row.strName || description.trim())) {
    hiddenDetails.set(row, { title: title.slice(0, 512), description: description.slice(0, 4_096) });
  }
  return row;
}

export function readNativeHiddenAchievementDetails(row: NativeSteamAchievement): HiddenAchievementDetails | undefined {
  return hiddenDetails.get(row);
}

export function listRevealableNativeAchievements(model: NativeSteamAchievements | undefined): readonly NativeSteamAchievement[] {
  return model?.vecUnachieved.filter(row => hiddenDetails.has(row)) ?? [];
}
