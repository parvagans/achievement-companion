import { isIntegerInRange, isLocalTrophyRecord, type LocalTrophy } from "../../../../providers/local-emulators/trophies";
import { parseShadPs4Trophies, readShadPs4TrophyId, shadPs4TrophiesPerSet } from "../../../../providers/shadps4/trophies";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { nativeSteamText } from "../../native-localization";
import { toNativeLocalTrophyModel, toNativeLocalTrophyRow } from "../local-trophy-projection";

export interface DeckyShadPs4NativeProjection {
  readonly accountId?: string;
  readonly titleId: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly platinumEarned: boolean;
  readonly baseTrophySetTitle?: string;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
}

function readProjection(response: unknown, appId: number): DeckyShadPs4NativeProjection | undefined {
  if (!isLocalTrophyRecord(response) || response["appId"] !== appId) return undefined;
  const profile = (response as { accountId?: unknown } | undefined)?.accountId;
  const owner = typeof profile === "string" && /^[0-9a-f]{64}$/u.test(profile) ? { accountId: profile } : {};
  const data = parseShadPs4Trophies(response);
  if (data === undefined) return undefined;
  const { titleId, title, trophies, base, additional, baseTrophySetTitle, platinumEarned } = data;
  const rows = new Map(trophies.map(trophy => [trophy.id, toNativeLocalTrophyRow(`shadps4:${trophy.id}`, trophy)]));
  // The parsed groups reference the same trophies as the overall list.
  const rowsFor = (set: readonly LocalTrophy<string>[]) => set.map(trophy => rows.get(trophy.id)!);
  return {
    ...owner, titleId, title, platinumEarned,
    model: toNativeLocalTrophyModel([...rows.values()]),
    ...(baseTrophySetTitle === undefined ? {} : { baseTrophySetTitle }),
    queryBase: toNativeLocalTrophyModel(rowsFor(base)),
    querySubsets: additional.map((group, index) => ({
      id: index + 1,
      name: "name" in group ? group.name : nativeSteamText("trophyGroup", { id: group.groupId }),
      model: toNativeLocalTrophyModel(rowsFor(group.trophies)),
    })),
  };
}

export async function loadDeckyShadPs4NativeProjection(
  appId: number,
  viewer: string,
  reportUninitialized?: () => void,
  expectedTitleId?: string,
  includeArtwork = true,
): Promise<DeckyShadPs4NativeProjection | undefined> {
  if (!isIntegerInRange(appId, 0x8000_0000, 0xffff_ffff) || !/^[1-9][0-9]{16}$/u.test(viewer)) return undefined;
  try {
    const response = await callDeckyBackendMethod<unknown>("get_shadps4_shortcut_trophies", {
      appid: String(appId), steamId64: viewer,
      ...(expectedTitleId === undefined ? {} : { expectedTitleId }),
      ...(includeArtwork ? {} : { includeArtwork: false }),
    });
    if (isLocalTrophyRecord(response) && response["status"] === "unavailable" && response["reason"] === "needs-initialization") {
      reportUninitialized?.();
    }
    const projection = readProjection(response, appId);
    return expectedTitleId === undefined || projection?.titleId === expectedTitleId ? projection : undefined;
  } catch {
    return undefined;
  }
}

export const shadPs4NativeAchievementQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key(row) {
    if (!row.strID.startsWith("shadps4:")) return undefined;
    const id = readShadPs4TrophyId(row.strID.slice("shadps4:".length));
    return id === undefined ? undefined : (id.set * 100 + id.revision) * shadPs4TrophiesPerSet + id.trophy + 1;
  },
  achievedIcon: (row) => row.strImage,
  unachievedIcon: (row) => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: "when-present",
};
