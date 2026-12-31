import {
  isXboxNetworkAchievementId, isXboxNetworkTitleId, parseXboxNetworkAchievements, type XboxNetworkTitle,
} from "../../../../providers/xbox-network/model";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { formatNativeSteamNumber, nativeSteamText } from "../../native-localization";

const rowPattern = /^xbox-network:([1-9]\d{0,9}):(0|[1-9]\d{0,9})$/u;

// A locked secret still contributes to the title total. Keep its score off the visible Steam row.
const secretScores = new WeakMap<NativeSteamAchievement, number>();

export function comparisonGamerscore(row: NativeSteamAchievement): number | undefined {
  return row.xboxNetworkScore?.gamerscore ?? secretScores.get(row);
}

export interface XboxNetworkProjection {
  readonly provider: "xbox-network";
  readonly titleId: string;
  readonly title: string;
  readonly artworkUrl?: string;
  readonly legacy: boolean;
  readonly reportedTotal?: number;
  readonly model: NativeSteamAchievements;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
  readonly gamerscore?: { readonly earned: number; readonly total: number };
}

export function projectXboxNetworkAchievements(input: unknown, title: XboxNetworkTitle): XboxNetworkProjection | undefined {
  const data = parseXboxNetworkAchievements(input, title);
  if (data === undefined) return undefined;
  const earned: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  for (const achievement of data.achievements) {
    const { id, title: name, description, revealDescription, artworkUrl, gamerscore, hidden, unlocked } = achievement;
    const concealed = hidden && !unlocked;
    const score = gamerscore === undefined ? "" : `${formatNativeSteamNumber(gamerscore)} G`;
    const row: NativeSteamAchievement = {
      strID: `xbox-network:${title.id}:${id}`,
      strName: concealed || !name ? nativeSteamText("hiddenAchievement") : name,
      strDescription: concealed ? "" : [score, description].filter(Boolean).join(" · "),
      ...(!concealed && gamerscore !== undefined ? { xboxNetworkScore: { gamerscore, description } } : {}),
      strImage: concealed ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : artworkUrl ?? "",
      bAchieved: unlocked,
      ...(!concealed && achievement.rarityPercent !== undefined ? { flAchieved: achievement.rarityPercent } : {}),
      bHidden: hidden,
      rtUnlocked: achievement.unlockedAt,
      flMinProgress: 0,
      flCurrentProgress: achievement.currentProgress,
      flMaxProgress: achievement.targetProgress,
    };
    if (concealed && gamerscore !== undefined) secretScores.set(row, gamerscore);
    if (concealed && name) {
      withNativeHiddenAchievementDetails(row, { title: name, description: [score, revealDescription].filter(Boolean).join(" · ") }, artworkUrl);
    }
    (unlocked ? earned : locked).push(row);
  }
  earned.sort((a, b) => b.rtUnlocked - a.rtUnlocked);
  const model: NativeSteamAchievements = {
    nAchieved: earned.length, nTotal: data.achievements.length, vecHighlight: earned, vecAchievedHidden: [], vecUnachieved: locked,
  };
  return {
    provider: "xbox-network", titleId: title.id, title: title.title, legacy: title.legacy, model, queryBase: model, querySubsets: [],
    ...(title.totalAchievements === undefined ? {} : { reportedTotal: title.totalAchievements }),
    ...(data.artworkUrl === undefined ? {} : { artworkUrl: data.artworkUrl }),
    ...(data.gamerscore === undefined ? {} : { gamerscore: data.gamerscore }),
  };
}

export const xboxNetworkQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key: row => {
    const match = rowPattern.exec(row.strID);
    return match && isXboxNetworkTitleId(match[1]) && isXboxNetworkAchievementId(match[2]) ? Number(match[2]) + 1 : undefined;
  },
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: "when-present",
};
