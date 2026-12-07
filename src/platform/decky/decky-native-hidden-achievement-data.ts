import type { NativeSteamAchievement, NativeSteamAchievements, NativeTrophyGrade } from "./decky-native-steam-achievement-types";

export interface HiddenAchievementDetails {
  readonly title: string;
  readonly description: string;
  readonly artwork?: string;
  readonly grade?: NativeTrophyGrade;
}

export type NativeHiddenRowPresentation = ReadonlyMap<string, {
  readonly row: NativeSteamAchievement;
  readonly details: HiddenAchievementDetails;
}>;

// Spoilers stay off the public row and its Steam query/cache representation.
const hiddenDetails = new WeakMap<NativeSteamAchievement, HiddenAchievementDetails>();

export function withNativeHiddenAchievementDetails(
  row: NativeSteamAchievement, input: unknown, artwork?: string, grade?: NativeTrophyGrade,
): NativeSteamAchievement {
  if (!row.bHidden || row.bAchieved || typeof input !== "object" || input === null) return row;
  const { title, description } = input as Partial<HiddenAchievementDetails>;
  if (typeof title === "string" && title.trim() && typeof description === "string"
    && (title !== row.strName || description.trim())) {
    hiddenDetails.set(row, { title: title.slice(0, 512), description: description.slice(0, 4_096),
      ...(artwork ? { artwork } : {}), ...(grade ? { grade } : {}) });
  }
  return row;
}

export function readNativeHiddenAchievementDetails(row: NativeSteamAchievement): HiddenAchievementDetails | undefined {
  return hiddenDetails.get(row);
}

export function listRevealableNativeAchievements(model: NativeSteamAchievements | undefined): readonly NativeSteamAchievement[] {
  return model?.vecUnachieved.filter(row => hiddenDetails.has(row)) ?? [];
}

export function nativeHiddenRowPresentation(
  model: NativeSteamAchievements | undefined, all: boolean, revealed: ReadonlySet<string>, hint: string,
): NativeHiddenRowPresentation {
  const display = new Map<string, { row: NativeSteamAchievement; details: HiddenAchievementDetails }>();
  for (const row of listRevealableNativeAchievements(model)) {
    const details = all || revealed.has(row.strID) ? readNativeHiddenAchievementDetails(row) : undefined;
    display.set(row.strID, { row, details: details ?? { title: row.strName, description: hint } });
  }
  return display;
}
