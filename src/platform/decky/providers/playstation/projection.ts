import type { PsnTitle } from "../../../../providers/playstation/model";
import { parsePsnTrophies } from "../../../../providers/playstation/trophies";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { nativeSteamText } from "../../native-localization";

export interface PsnProjection {
  readonly title: string;
  readonly isPs5: boolean;
  readonly model: NativeSteamAchievements;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
}

function model(rows: readonly NativeSteamAchievement[]): NativeSteamAchievements {
  const earned = rows.filter(row => row.bAchieved).sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  return {
    nAchieved: earned.length, nTotal: rows.length, vecHighlight: earned, vecAchievedHidden: [],
    vecUnachieved: rows.filter(row => !row.bAchieved),
  };
}

export function projectPsnTrophies(input: unknown, title: PsnTitle): PsnProjection | undefined {
  const data = parsePsnTrophies(input, title);
  if (data === undefined) return undefined;
  const rows: NativeSteamAchievement[] = [];
  const base: NativeSteamAchievement[] = [];
  const grouped = new Map<string, NativeSteamAchievement[]>([["default", base]]);
  for (const trophy of data.trophies) {
    const concealed = trophy.hidden && !trophy.unlocked;
    const row: NativeSteamAchievement = {
      strID: `psn:${trophy.id}`, trophyGrade: trophy.grade, bAchieved: trophy.unlocked, bHidden: trophy.hidden,
      strName: concealed ? nativeSteamText("hiddenTrophy") : trophy.name,
      strDescription: concealed ? "" : trophy.description ?? "",
      strImage: concealed ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : trophy.artworkUrl,
      rtUnlocked: trophy.unlockedAt,
      flMinProgress: 0,
      flCurrentProgress: trophy.currentProgress,
      flMaxProgress: trophy.targetProgress,
      ...(trophy.personalProgress === undefined ? {} : { psnProgress: trophy.personalProgress }),
      ...(trophy.globalRarity === undefined ? {} : { flAchieved: trophy.globalRarity }),
    };
    withNativeHiddenAchievementDetails(row, { title: trophy.name, description: trophy.description }, trophy.artworkUrl, trophy.grade);
    rows.push(row);
    const groupRows = grouped.get(trophy.groupId);
    if (groupRows) groupRows.push(row);
    else grouped.set(trophy.groupId, [row]);
  }
  const subsets = Array.from(grouped.entries()).filter(([id]) => id !== "default")
    .sort(([a], [b]) => Number(a) - Number(b)).map(([id, groupRows]) => ({
      id: Number(id), name: data.groupNames.get(id) || nativeSteamText("trophyGroup", { id: Number(id) }), model: model(groupRows),
    }));
  return { title: title.title, isPs5: data.isPs5, model: model(rows), queryBase: model(base), querySubsets: subsets };
}

export const psnQueryAdapter: NativeSteamAchievementQueryAdapter = {
  // Sony starts at zero while Steam's injected query keys must be positive.
  key: row => /^psn:\d+$/u.test(row.strID) ? Number(row.strID.slice(4)) + 1 : undefined,
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: true,
};
