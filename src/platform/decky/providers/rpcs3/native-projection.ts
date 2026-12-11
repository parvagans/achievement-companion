import { nativeSteamText as t } from "../../native-localization";
import { isNativeTrophyGrade } from "../../decky-native-trophy-grade-icon";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";

const SET_ID_PATTERN = /^NPWR[0-9]{5}_[0-9]{2}$/u;
const TROPHY_ROW_PATTERN = /^rpcs3:NPWR[0-9]{5}_[0-9]{2}:(0|[1-9][0-9]{0,2})$/u;
const MAX_TROPHIES = 1_000;
const MAX_TROPHY_SETS = 64;
const MAX_TROPHY_ID = 999;
const MAX_TITLE_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 2_048;
const MAX_UNLOCK_TIMESTAMP = 4_102_444_800;
const MAX_ICON_BYTES = 96 * 1_024;
const MAX_TOTAL_ICON_BYTES = 512 * 1_024;
const PNG_DATA_URL_PREFIX = "data:image/png;base64,";
const PNG_SIGNATURE_PREFIX = "iVBORw0KGgo";
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/u;

export type DeckyRpcs3TrophyNotice =
  | "needs-initialization"
  | "needs-collection-initialization"
  | "ambiguous-trophy-set"
  | "iso-metadata-unavailable";

export interface DeckyRpcs3IncompleteProgress {
  readonly verifiedEarned: number;
  readonly verifiedTotal: number;
  readonly total: number;
}

export interface DeckyRpcs3NativeProjection {
  readonly setId: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly platinumEarned: boolean;
  readonly baseTrophySetTitle?: string;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly NativeSteamAchievementSet[];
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

function iconByteCount(value: unknown): number | undefined {
  if (value === undefined) return 0;
  if (typeof value !== "string" || !value.startsWith(PNG_DATA_URL_PREFIX)
    || value.length > PNG_DATA_URL_PREFIX.length + Math.ceil(MAX_ICON_BYTES / 3) * 4) return undefined;
  const encoded = value.slice(PNG_DATA_URL_PREFIX.length);
  if (encoded.length % 4 !== 0 || !encoded.startsWith(PNG_SIGNATURE_PREFIX) || !BASE64_PATTERN.test(encoded)) return undefined;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const bytes = encoded.length * 3 / 4 - padding;
  return bytes <= MAX_ICON_BYTES ? bytes : undefined;
}

function toNativeTrophyRow(setId: string, trophy: unknown): {
  readonly id: number;
  readonly row: NativeSteamAchievement;
  readonly iconBytes: number;
  readonly platinumEarned: boolean;
} | undefined {
  if (!isRecord(trophy)) return undefined;
  const { id, title, description, grade, hidden, unlocked, unlockedAt, iconUrl } = trophy;
  if (typeof id !== "number" || !Number.isInteger(id) || id < 0 || id > MAX_TROPHY_ID
    || !isTitle(title) || !isBoundedText(description, MAX_DESCRIPTION_LENGTH)
    || (grade !== "unknown" && !isNativeTrophyGrade(grade)) || typeof hidden !== "boolean" || typeof unlocked !== "boolean"
    || (unlockedAt !== undefined && (typeof unlockedAt !== "number" || !Number.isInteger(unlockedAt)
      || unlockedAt < 0 || unlockedAt > MAX_UNLOCK_TIMESTAMP))) return undefined;
  const iconBytes = iconByteCount(iconUrl);
  if (iconBytes === undefined) return undefined;

  const hiddenWhileLocked = hidden && !unlocked;
  return {
    id,
    iconBytes,
    platinumEarned: unlocked && grade === "platinum",
    row: withNativeHiddenAchievementDetails({
      strID: `rpcs3:${setId}:${id}`,
      strName: hiddenWhileLocked ? t("hiddenTrophy") : title,
      strDescription: hiddenWhileLocked ? "" : description,
      ...(!hiddenWhileLocked && grade !== "unknown" ? { trophyGrade: grade } : {}),
      strImage: hiddenWhileLocked ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : typeof iconUrl === "string" ? iconUrl : "",
      bAchieved: unlocked,
      bHidden: hidden,
      rtUnlocked: unlocked ? unlockedAt ?? 0 : 0,
      flMinProgress: 0,
      flCurrentProgress: unlocked ? 1 : 0,
      flMaxProgress: 1,
    }, trophy["hiddenDetails"], typeof iconUrl === "string" ? iconUrl : undefined, grade === "unknown" ? undefined : grade),
  };
}

function readTrophySet(value: unknown) {
  if (!isRecord(value)) return undefined;
  const { setId, title, trophies } = value;
  if (typeof setId !== "string" || !SET_ID_PATTERN.test(setId) || !isTitle(title)
    || !Array.isArray(trophies) || trophies.length === 0 || trophies.length > MAX_TROPHIES) return undefined;

  const ids = new Set<number>();
  const unlocked: NativeSteamAchievement[] = [];
  const locked: NativeSteamAchievement[] = [];
  let totalIconBytes = 0;
  let platinumEarned = false;
  for (const trophy of trophies) {
    const parsed = toNativeTrophyRow(setId, trophy);
    if (parsed === undefined || ids.has(parsed.id)) return undefined;
    ids.add(parsed.id);
    totalIconBytes += parsed.iconBytes;
    if (totalIconBytes > MAX_TOTAL_ICON_BYTES) return undefined;
    platinumEarned ||= parsed.platinumEarned;
    (parsed.row.bAchieved ? unlocked : locked).push(parsed.row);
  }

  return {
    setId,
    title,
    platinumEarned,
    iconBytes: totalIconBytes,
    model: {
      nAchieved: unlocked.length,
      nTotal: trophies.length,
      vecHighlight: unlocked,
      vecUnachieved: locked,
      vecAchievedHidden: [],
    },
  };
}

function readProjection(response: unknown): DeckyRpcs3NativeProjection | undefined {
  if (!isRecord(response) || response["status"] !== "ready" || !isTitle(response["title"])) return undefined;
  if (response["sets"] === undefined) {
    const parsed = readTrophySet(response);
    if (parsed === undefined) return undefined;
    return { setId: parsed.setId, title: parsed.title, model: parsed.model, platinumEarned: parsed.platinumEarned };
  }

  const entries = response["sets"];
  if (!Array.isArray(entries) || entries.length < 2 || entries.length > MAX_TROPHY_SETS
    || response["setId"] !== undefined || response["trophies"] !== undefined) return undefined;
  const setIds = new Set<string>();
  const sets = [];
  let total = 0;
  let iconBytes = 0;
  for (const entry of entries) {
    const set = readTrophySet(entry);
    if (set === undefined || setIds.has(set.setId)) return undefined;
    setIds.add(set.setId);
    total += set.model.nTotal;
    iconBytes += set.iconBytes;
    if (total > MAX_TROPHIES || iconBytes > MAX_TOTAL_ICON_BYTES) return undefined;
    sets.push(set);
  }
  const [base, ...additional] = sets;
  if (base === undefined) return undefined;
  const unlocked = sets.flatMap(({ model }) => model.vecHighlight);
  return {
    setId: base.setId, title: response["title"], platinumEarned: sets.every(set => set.platinumEarned),
    model: {
      nAchieved: unlocked.length, nTotal: total, vecHighlight: unlocked,
      vecUnachieved: sets.flatMap(({ model }) => model.vecUnachieved), vecAchievedHidden: [],
    },
    baseTrophySetTitle: base.title,
    queryBase: base.model,
    querySubsets: additional.map(({ title, model }, index) => ({ id: index + 1, name: title, model })),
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
    if (isRecord(response) && response["status"] === "unavailable") {
      const reason = response["reason"];
      const progress = response["progress"];
      if (reason === "trophy-progress-incomplete" && isRecord(progress)) {
        const { verifiedEarned, verifiedTotal, total } = progress;
        if (typeof verifiedEarned === "number" && Number.isSafeInteger(verifiedEarned) && verifiedEarned >= 0
          && typeof verifiedTotal === "number" && Number.isSafeInteger(verifiedTotal) && verifiedTotal >= verifiedEarned
          && verifiedTotal > 0 && typeof total === "number" && Number.isSafeInteger(total)
          && total > verifiedTotal && total <= MAX_TROPHIES) {
          return { verifiedEarned, verifiedTotal, total };
        }
      }
      if (reason === "needs-initialization" || reason === "needs-collection-initialization"
        || reason === "ambiguous-trophy-set" || reason === "iso-metadata-unavailable") {
        return reason;
      }
    }
    return readProjection(response);
  } catch {
    return undefined;
  }
}

export const rpcs3NativeAchievementQueryAdapter: NativeSteamAchievementQueryAdapter = {
  key(row, groupId = 0) {
    const match = TROPHY_ROW_PATTERN.exec(row.strID);
    // Keep the base keys stable and reserve a separate range for each collection group.
    return match === null ? undefined : groupId * MAX_TROPHIES + Number(match[1]) + 1;
  },
  achievedIcon(row) {
    return row.bHidden && !row.bAchieved ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  unachievedIcon(row) {
    return row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage;
  },
  includeGlobalPercentages: false,
};
