import { nativeSteamText as t, formatNativeSteamNumber } from "../../native-localization";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeSteamAchievementQueryAdapter } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";

const TITLE_ID_PATTERN = /^[0-9A-F]{8}$/u;
const ACHIEVEMENT_ROW_PATTERN = /^xenia:[0-9A-F]{8}:(0|[1-9][0-9]{0,9})$/u;
const MAX_UINT32 = 0xffff_ffff;
const MAX_ACHIEVEMENTS = 1_000;
const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 2_048;
const MAX_UNLOCK_TIMESTAMP = 4_102_444_800;
const MAX_ICON_BYTES = 96 * 1_024;
// Keep this budget in sync with the Xenia GPD reader.
const MAX_TOTAL_ICON_BYTES = 2 * 1_024 * 1_024;
const PNG_DATA_URL_PREFIX = "data:image/png;base64,";
const PNG_SIGNATURE_PREFIX = "iVBORw0KGgo";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/u;

export interface DeckyXeniaNativeProjection {
  readonly titleId: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly gamerscore: { readonly earned: number; readonly total: number };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && (value.length <= limit
    || value.length <= limit * 2 && [...value].length <= limit);
}

function isTitle(value: unknown): value is string {
  return isBoundedText(value, MAX_TITLE_LENGTH) && value.trim() !== "";
}

function isUnsignedInteger(value: unknown, max = MAX_UINT32): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

function iconByteCount(value: unknown): number | undefined {
  if (value === undefined) return 0;
  if (typeof value !== "string" || !value.startsWith(PNG_DATA_URL_PREFIX)
    || value.length > PNG_DATA_URL_PREFIX.length + Math.ceil(MAX_ICON_BYTES / 3) * 4) return undefined;
  const encoded = value.slice(PNG_DATA_URL_PREFIX.length);
  if (encoded.length % 4 !== 0 || !encoded.startsWith(PNG_SIGNATURE_PREFIX) || !BASE64_PATTERN.test(encoded)) return undefined;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const bytes = encoded.length / 4 * 3 - padding;
  return bytes <= MAX_ICON_BYTES ? bytes : undefined;
}

// Steam's legacy carousel and current query-based list share these data URLs.
function grayscaleIconUrl(iconUrl: string): string {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64">'
    + '<filter id="gray" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/></filter>'
    + `<image href="${iconUrl}" width="64" height="64" filter="url(#gray)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function toNativeAchievement(titleId: string, value: unknown): {
  readonly id: number;
  readonly row: NativeSteamAchievement;
  readonly iconBytes: number;
  readonly gamerscore: number;
} | undefined {
  if (!isRecord(value)) return undefined;
  const { id, title, description, gamerscore, hidden, unlocked, unlockedAt, iconUrl } = value;
  if (!isUnsignedInteger(id) || !isTitle(title) || !isBoundedText(description, MAX_DESCRIPTION_LENGTH)
    || !isUnsignedInteger(gamerscore) || typeof hidden !== "boolean" || typeof unlocked !== "boolean"
    || (unlockedAt !== undefined && !isUnsignedInteger(unlockedAt, MAX_UNLOCK_TIMESTAMP))) return undefined;
  const iconBytes = iconByteCount(iconUrl);
  if (iconBytes === undefined) return undefined;
  const hiddenWhileLocked = hidden && !unlocked;
  const image = !hiddenWhileLocked && typeof iconUrl === "string" ? iconUrl : "";
  return {
    id,
    iconBytes,
    gamerscore,
    row: withNativeHiddenAchievementDetails({
      strID: `xenia:${titleId}:${id}`,
      strName: hiddenWhileLocked ? t("hiddenAchievement") : title,
      strDescription: hiddenWhileLocked ? "" : [`${formatNativeSteamNumber(gamerscore)} Gamerscore`, description].filter(Boolean).join(" · "),
      ...(hiddenWhileLocked ? {} : { xeniaScore: { gamerscore, description } }),
      strImage: hiddenWhileLocked ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : !unlocked && image !== "" ? grayscaleIconUrl(image) : image,
      bAchieved: unlocked,
      bHidden: hidden,
      rtUnlocked: unlocked ? unlockedAt ?? 0 : 0,
      flMinProgress: 0,
      flCurrentProgress: unlocked ? 1 : 0,
      flMaxProgress: 1,
    }, value["hiddenDetails"], typeof iconUrl === "string" ? grayscaleIconUrl(iconUrl) : undefined),
  };
}

function readProjection(response: unknown): DeckyXeniaNativeProjection | undefined {
  if (!isRecord(response) || response["status"] !== "ready") return undefined;
  const { titleId, title, achievements } = response;
  if (typeof titleId !== "string" || !TITLE_ID_PATTERN.test(titleId) || !isTitle(title)
    || !Array.isArray(achievements) || achievements.length === 0 || achievements.length > MAX_ACHIEVEMENTS) return undefined;

  const ids = new Set<number>();
  const unlocked: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  let totalIconBytes = 0;
  let totalGamerscore = 0;
  let earnedGamerscore = 0;
  for (const achievement of achievements) {
    const parsed = toNativeAchievement(titleId, achievement);
    if (parsed === undefined || ids.has(parsed.id)) return undefined;
    ids.add(parsed.id);
    totalIconBytes += parsed.iconBytes;
    if (totalIconBytes > MAX_TOTAL_ICON_BYTES) return undefined;
    totalGamerscore += parsed.gamerscore;
    if (parsed.row.bAchieved) {
      earnedGamerscore += parsed.gamerscore;
      unlocked.push(parsed.row);
    } else {
      locked.push(parsed.row);
    }
  }

  return {
    titleId,
    title,
    gamerscore: { earned: earnedGamerscore, total: totalGamerscore },
    model: {
      nAchieved: unlocked.length,
      nTotal: achievements.length,
      vecHighlight: unlocked,
      vecAchievedHidden: [],
      vecUnachieved: locked,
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
  if (!isUnsignedInteger(appId) || appId < 0x8000_0000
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
    return isUnsignedInteger(id) ? id + 1 : undefined;
  },
  achievedIcon(row) {
    return row.bHidden && !row.bAchieved ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  unachievedIcon(row) {
    if (row.bHidden) return NATIVE_HIDDEN_ACHIEVEMENT_ICON;
    if (row.strImage === "") return "";
    return row.bAchieved ? grayscaleIconUrl(row.strImage) : row.strImage;
  },
  includeGlobalPercentages: false,
};
