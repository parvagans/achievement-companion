import { isXeniaAchievementId, parseXeniaAchievementData } from "../../../../providers/xenia/achievements";
import { nativeSteamText as t, formatNativeSteamNumber } from "../../native-localization";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeSteamAchievementQueryAdapter } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";
import { xeniaGrayscaleIconUrl } from "./grayscale-artwork";

const ACHIEVEMENT_ROW_PATTERN = /^xenia:[0-9A-F]{8}:(0|[1-9][0-9]{0,9})$/u;
const hiddenScores = new WeakMap<NativeSteamAchievement, number>();

export function readXeniaGamerscore(row: NativeSteamAchievement): number | undefined {
  return row.xeniaScore?.gamerscore ?? hiddenScores.get(row);
}

export interface DeckyXeniaNativeProjection {
  readonly titleId: string;
  readonly accountId?: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly gamerscore: { readonly earned: number; readonly total: number };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readProjection(response: unknown): DeckyXeniaNativeProjection | undefined {
  const profile = isRecord(response) ? response["accountId"] : undefined;
  const data = parseXeniaAchievementData(response);
  if (data === undefined) return undefined;
  const { titleId, title, achievements, gamerscore } = data;
  const unlocked: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  for (const achievement of achievements) {
    const { id, title, description, gamerscore, hidden, unlocked: earned, unlockedAt, iconUrl, hiddenDetails } = achievement;
    const concealed = hidden && !earned;
    const lockedIcon = !earned && iconUrl !== undefined ? xeniaGrayscaleIconUrl(iconUrl) : undefined;
    const row = withNativeHiddenAchievementDetails({
      strID: `xenia:${titleId}:${id}`,
      strName: concealed ? t("hiddenAchievement") : title,
      strDescription: concealed ? "" : [`${formatNativeSteamNumber(gamerscore)} Gamerscore`, description].filter(Boolean).join(" · "),
      ...(concealed ? {} : { xeniaScore: { gamerscore, description } }),
      strImage: concealed ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : lockedIcon ?? iconUrl ?? "",
      bAchieved: earned,
      bHidden: hidden,
      rtUnlocked: unlockedAt,
      flMinProgress: 0,
      flCurrentProgress: earned ? 1 : 0,
      flMaxProgress: 1,
    }, hiddenDetails, lockedIcon);
    if (concealed) hiddenScores.set(row, gamerscore);
    (earned ? unlocked : locked).push(row);
  }
  return {
    ...(typeof profile === "string" && /^[0-9a-f]{64}$/u.test(profile) ? { accountId: profile } : {}),
    titleId, title, gamerscore,
    model: {
      nAchieved: unlocked.length, nTotal: achievements.length,
      vecHighlight: unlocked, vecAchievedHidden: [], vecUnachieved: locked,
    },
  };
}

export type DeckyXeniaNotice = "needs-profile" | "needs-initialization";

export async function loadDeckyXeniaNativeProjection(
  appId: number,
  viewer: string,
  reportNotice?: (notice: DeckyXeniaNotice) => void,
  expectedTitleId?: string,
): Promise<DeckyXeniaNativeProjection | undefined> {
  if (!Number.isInteger(appId) || appId < 0x8000_0000 || appId > 0xffff_ffff
    || typeof viewer !== "string" || !/^[1-9][0-9]{16}$/u.test(viewer)) return undefined;
  try {
    const response = await callDeckyBackendMethod<unknown>("get_xenia_shortcut_achievements", {
      appid: String(appId), steamId64: viewer,
      ...(expectedTitleId === undefined ? {} : { expectedTitleId }),
    });
    if (isRecord(response) && response["status"] === "unavailable"
      && (response["reason"] === "needs-profile" || response["reason"] === "needs-initialization")) {
      reportNotice?.(response["reason"]);
    }
    const projection = readProjection(response);
    return expectedTitleId === undefined || projection?.titleId === expectedTitleId ? projection : undefined;
  } catch {
    return undefined;
  }
}

export const xeniaNativeAchievementQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key(row) {
    const match = ACHIEVEMENT_ROW_PATTERN.exec(row.strID);
    if (match === null) return undefined;
    const id = Number(match[1]);
    // Steam's query model requires a positive safe integer. A Xenia ID can be zero.
    return isXeniaAchievementId(id) ? id + 1 : undefined;
  },
  achievedIcon(row) {
    return row.bHidden && !row.bAchieved ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  unachievedIcon(row) {
    if (row.bHidden) return NATIVE_HIDDEN_ACHIEVEMENT_ICON;
    if (row.strImage === "") return "";
    return row.bAchieved ? xeniaGrayscaleIconUrl(row.strImage) : row.strImage;
  },
  includeGlobalPercentages: "when-present",
};
