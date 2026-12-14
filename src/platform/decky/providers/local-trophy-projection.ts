import type { LocalTrophy } from "../../../providers/local-emulators/trophies";
import { withNativeHiddenAchievementDetails } from "../decky-native-hidden-achievement-data";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../decky-native-steam-achievement-types";
import { nativeSteamText } from "../native-localization";

export function toNativeLocalTrophyRow(strID: string, trophy: LocalTrophy<string | number>): NativeSteamAchievement {
  const { title, description, grade, hidden, unlocked, unlockedAt, iconUrl, hiddenDetails } = trophy;
  const concealed = hidden && !unlocked;
  const trophyGrade = grade === "unknown" ? undefined : grade;
  return withNativeHiddenAchievementDetails({
    strID,
    strName: concealed ? nativeSteamText("hiddenTrophy") : title,
    strDescription: concealed ? "" : description,
    ...(!concealed && trophyGrade !== undefined ? { trophyGrade } : {}),
    strImage: concealed ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : iconUrl ?? "",
    bAchieved: unlocked,
    bHidden: hidden,
    rtUnlocked: unlockedAt,
    flMinProgress: 0,
    flCurrentProgress: unlocked ? 1 : 0,
    flMaxProgress: 1,
  }, hiddenDetails, iconUrl, trophyGrade);
}

export function toNativeLocalTrophyModel(rows: readonly NativeSteamAchievement[]): NativeSteamAchievements {
  const unlocked = rows.filter(row => row.bAchieved);
  return {
    nAchieved: unlocked.length, nTotal: rows.length, vecHighlight: unlocked,
    vecAchievedHidden: [], vecUnachieved: rows.filter(row => !row.bAchieved),
  };
}
