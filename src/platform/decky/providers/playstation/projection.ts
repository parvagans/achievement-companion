import type { PsnTitle, PsnTrophyStyle } from "../../../../providers/playstation/model";
import { parsePsnTrophies } from "../../../../providers/playstation/trophies";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { nativeSteamText } from "../../native-localization";

export interface PsnProjection {
  readonly titleId: string;
  readonly title: string;
  readonly platform: PsnTrophyStyle | undefined;
  readonly isPs5: boolean;
  readonly model: NativeSteamAchievements;
  readonly collection?: readonly { readonly title: string; readonly earned: number; readonly total: number; readonly target?: string | undefined }[];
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

export function projectPsnTrophies(input: unknown, title: PsnTitle, extraSet = false): PsnProjection | undefined {
  const data = parsePsnTrophies(input, title);
  if (data === undefined) return undefined;
  const rows: NativeSteamAchievement[] = [];
  const base: NativeSteamAchievement[] = [];
  const grouped = new Map<string, NativeSteamAchievement[]>([["default", base]]);
  for (const trophy of data.trophies) {
    const concealed = trophy.hidden && !trophy.unlocked;
    const row: NativeSteamAchievement = {
      strID: extraSet ? `psn:${title.service}:${title.npwr}:${trophy.id}` : `psn:${trophy.id}`, trophyGrade: trophy.grade, bAchieved: trophy.unlocked, bHidden: trophy.hidden,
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
  return {
    titleId: title.npwr, title: title.title, platform: data.platform, isPs5: data.platform === "ps5",
    model: model(rows), queryBase: model(base), querySubsets: subsets,
  };
}

export function projectPsnTrophyCollection(
  sets: readonly { readonly binding: PsnTitle; readonly data: unknown }[], title: string,
): PsnProjection | undefined {
  const [first, ...others] = sets;
  if (first === undefined) return undefined;
  const primary = projectPsnTrophies(first.data, first.binding);
  if (primary === undefined || others.length === 0) return primary;
  const summarize = (projection: PsnProjection) => ({ title: projection.title, earned: projection.model.nAchieved,
    total: projection.model.nTotal, target: (projection.model.vecHighlight[0] ?? projection.model.vecUnachieved.find(row => !row.bHidden))?.strID });
  const collection = [summarize(primary)];
  const querySubsets = [...primary.querySubsets];
  const rows = [...primary.model.vecHighlight, ...primary.model.vecUnachieved];
  let groupId = Math.max(0, ...querySubsets.map(group => group.id));
  for (const { binding, data } of others) {
    const projection = projectPsnTrophies(data, binding, true);
    if (projection === undefined) return undefined;
    collection.push(summarize(projection));
    querySubsets.push({ id: ++groupId, name: binding.title, model: projection.model });
    rows.push(...projection.model.vecHighlight, ...projection.model.vecUnachieved);
  }
  return { ...primary, title, model: model(rows), collection, querySubsets };
}

export const psnQueryAdapter: NativeSteamAchievementQueryAdapter = {
  // Sony starts at zero while Steam's injected query keys must be positive.
  key(row, groupId = 0) {
    if (/^psn:\d+$/u.test(row.strID)) return Number(row.strID.slice(4)) + 1;
    const extra = /^psn:(?:trophy|trophy2):NPWR\d{5,8}_\d{2}:(\d+)$/u.exec(row.strID);
    const number = Number(extra?.[1]);
    return groupId > 0 && number < 1_000_000 ? groupId * 1_000_000 + number + 1 : undefined;
  },
  achievedIcon: row => row.strImage,
  unachievedIcon: row => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: true,
};
