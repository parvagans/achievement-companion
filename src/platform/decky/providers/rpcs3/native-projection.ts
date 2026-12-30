import {
  maxRpcs3Trophies, parseRpcs3Trophies, readRpcs3TrophyUnavailable, type Rpcs3IncompleteProgress, type Rpcs3TrophyNotice,
} from "../../../../providers/rpcs3/trophies";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { toNativeLocalTrophyModel, toNativeLocalTrophyRow } from "../local-trophy-projection";

const TROPHY_ROW_PATTERN = /^rpcs3:NPWR[0-9]{5}_[0-9]{2}:(0|[1-9][0-9]{0,2})$/u;

export type DeckyRpcs3TrophyNotice = Rpcs3TrophyNotice;
export type DeckyRpcs3IncompleteProgress = Rpcs3IncompleteProgress;

export interface DeckyRpcs3NativeProjection {
  readonly accountId?: string;
  readonly setId: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly platinumEarned: boolean;
  readonly baseTrophySetTitle?: string;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly NativeSteamAchievementSet[];
}

function readProjection(response: unknown): DeckyRpcs3NativeProjection | undefined {
  const profile = (response as { accountId?: unknown } | undefined)?.accountId;
  const owner = typeof profile === "string" && /^[0-9a-f]{64}$/u.test(profile) ? { accountId: profile } : {};
  const data = parseRpcs3Trophies(response);
  if (data === undefined) return undefined;
  const { title, base, additional, platinumEarned } = data;
  const setId = base.setId;
  const projectSet = (set: typeof base) => toNativeLocalTrophyModel(
    set.trophies.map(trophy => toNativeLocalTrophyRow(`rpcs3:${set.setId}:${trophy.id}`, trophy)),
  );
  const queryBase = projectSet(base);
  if (additional.length === 0) return { ...owner, setId, title, platinumEarned, model: queryBase };

  const querySubsets = additional.map((set, index) => ({ id: index + 1, name: set.title, model: projectSet(set) }));
  const models = [queryBase, ...querySubsets.map(set => set.model)];
  const earned = models.flatMap(model => model.vecHighlight);
  const locked = models.flatMap(model => model.vecUnachieved);
  return {
    ...owner, setId, title, platinumEarned,
    model: {
      nAchieved: earned.length, nTotal: earned.length + locked.length, vecHighlight: earned,
      vecUnachieved: locked, vecAchievedHidden: [],
    },
    baseTrophySetTitle: base.title,
    queryBase,
    querySubsets,
  };
}

export async function loadDeckyRpcs3NativeProjection(
  appId: number,
  viewer: string,
  useSavedDiscMatch = false,
  verifyRunningDisc = false,
  expectedTitleId?: string,
  includeArtwork = true,
): Promise<DeckyRpcs3NativeProjection | DeckyRpcs3TrophyNotice | DeckyRpcs3IncompleteProgress | undefined> {
  if (!Number.isInteger(appId) || appId < 1 || appId > 0xffff_ffff
    || typeof viewer !== "string" || !/^[1-9][0-9]{16}$/u.test(viewer)) {
    return undefined;
  }
  try {
    const response = await callDeckyBackendMethod<unknown>("get_rpcs3_shortcut_trophies", {
      appid: String(appId), steamId64: viewer,
      ...(useSavedDiscMatch ? { useSavedDiscMatch: true } : {}),
      ...(verifyRunningDisc ? { verifyRunningDisc: true } : {}),
      ...(expectedTitleId === undefined ? {} : { expectedTitleId }),
      ...(includeArtwork ? {} : { includeArtwork: false }),
    });
    return readRpcs3TrophyUnavailable(response) ?? readProjection(response);
  } catch {
    return undefined;
  }
}

export const rpcs3NativeAchievementQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key(row, groupId = 0) {
    const match = TROPHY_ROW_PATTERN.exec(row.strID);
    // Keep the base keys stable and reserve a separate range for each collection group.
    return match === null ? undefined : groupId * maxRpcs3Trophies + Number(match[1]) + 1;
  },
  achievedIcon(row) {
    return row.bHidden && !row.bAchieved ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  unachievedIcon(row) {
    return row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  includeGlobalPercentages: "when-present",
};
