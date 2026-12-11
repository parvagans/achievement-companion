import { nativeSteamText as t } from "../../native-localization";
import { isNativeTrophyGrade } from "../../decky-native-trophy-grade-icon";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../../decky-native-steam-achievement-conversion";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type {
  NativeSteamAchievementQueryAdapter,
  NativeSteamAchievementSet,
} from "../../decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { withNativeHiddenAchievementDetails } from "../../decky-native-hidden-achievement-data";

const TITLE_ID_PATTERN = /^CUSA[0-9]{5}$/u;
const TROPHY_ID_PATTERN = /^NPWR([0-9]{5})_([0-9]{2}):(0|[1-9][0-9]{0,2})$/u;
const PS4_TROPHIES_PER_SET = 128;
const MAX_PS4_TROPHY_SETS = 8;
const BASE_GAME_GROUP_ID = -1;
const PNG_PREFIX = "data:image/png;base64,";
const BASE64_PNG_PATTERN = /^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/u;
const MAX_ICON_LENGTH = PNG_PREFIX.length + 4 * (96 * 1024 / 3);
// Keep this budget in sync with the shadPS4 trophy reader.
const MAX_TOTAL_ICON_BYTES = 2 * 1024 * 1024;

export interface DeckyShadPs4NativeProjection {
  readonly titleId: string;
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly platinumEarned: boolean;
  readonly baseTrophySetTitle?: string;
  readonly queryBase: NativeSteamAchievements;
  readonly querySubsets: readonly NativeSteamAchievementSet[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.length <= 2 * max && [...value].length <= max;
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

function parseTrophy(trophy: unknown) {
  if (!isRecord(trophy)) return undefined;
  const { id, title, description, grade, hidden, unlocked, unlockedAt, iconUrl, groupId, groupTitle, setTitle } = trophy;
  const match = typeof id === "string" ? TROPHY_ID_PATTERN.exec(id) : null;
  if (typeof id !== "string" || match === null || Number(match[3]) >= PS4_TROPHIES_PER_SET
    || !isText(title, 256) || title.trim() === "" || !isText(description, 2048)
    || (grade !== "unknown" && !isNativeTrophyGrade(grade)) || typeof hidden !== "boolean" || typeof unlocked !== "boolean"
    || (unlockedAt !== undefined && !isIntegerInRange(unlockedAt, 0, 4_102_444_800))
    || (groupId !== undefined && !isIntegerInRange(groupId, 0, 999))
    || (groupTitle !== undefined && !isText(groupTitle, 256))
    || (setTitle !== undefined && !isText(setTitle, 256))) return undefined;

  let iconBytes = 0;
  if (iconUrl !== undefined) {
    if (typeof iconUrl !== "string" || !iconUrl.startsWith(PNG_PREFIX) || iconUrl.length > MAX_ICON_LENGTH) return undefined;
    const encoded = iconUrl.slice(PNG_PREFIX.length);
    if (encoded.length % 4 !== 0 || !BASE64_PNG_PATTERN.test(encoded)) return undefined;
    const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
    iconBytes = encoded.length / 4 * 3 - padding;
  }
  const hiddenWhileLocked = hidden && !unlocked;
  const row: NativeSteamAchievement = {
    strID: `shadps4:${id}`,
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
  };
  withNativeHiddenAchievementDetails(row, trophy["hiddenDetails"], typeof iconUrl === "string" ? iconUrl : undefined,
    grade === "unknown" ? undefined : grade);
  return { id, row, iconBytes, groupId: groupId ?? BASE_GAME_GROUP_ID, groupTitle, setTitle, platinumEarned: unlocked && grade === "platinum" };
}

function toModel(rows: readonly NativeSteamAchievement[]): NativeSteamAchievements {
  const unlocked = rows.filter((row) => row.bAchieved);
  return {
    nAchieved: unlocked.length,
    nTotal: rows.length,
    vecHighlight: unlocked,
    vecAchievedHidden: [],
    vecUnachieved: rows.filter((row) => !row.bAchieved),
  };
}

function readProjection(response: unknown, appId: number): DeckyShadPs4NativeProjection | undefined {
  if (!isRecord(response) || response["status"] !== "matched" || response["appId"] !== appId) return undefined;
  const { titleId, title, trophies } = response;
  if (typeof titleId !== "string" || !TITLE_ID_PATTERN.test(titleId) || !isText(title, 256) || title.trim() === ""
    || !Array.isArray(trophies) || trophies.length === 0 || trophies.length > MAX_PS4_TROPHY_SETS * PS4_TROPHIES_PER_SET) return undefined;

  const rows: NativeSteamAchievement[] = [];
  const baseRows: NativeSteamAchievement[] = [];
  const subsets = new Map<string, { readonly name: string; readonly rows: NativeSteamAchievement[] }>();
  const ids = new Set<string>();
  const trophySets = new Set<string>();
  let baseSet: string | undefined;
  let baseTrophySetTitle: string | undefined;
  let platinumEarned = false;
  let totalIconBytes = 0;
  for (const trophy of trophies) {
    const parsed = parseTrophy(trophy);
    if (parsed === undefined || ids.has(parsed.id)) return undefined;
    ids.add(parsed.id);
    totalIconBytes += parsed.iconBytes;
    if (totalIconBytes > MAX_TOTAL_ICON_BYTES) return undefined;

    const setId = parsed.id.slice(0, 12);
    trophySets.add(setId);
    if (trophySets.size > MAX_PS4_TROPHY_SETS) return undefined;
    baseSet ??= setId;
    rows.push(parsed.row);
    if (setId === baseSet && parsed.groupId === BASE_GAME_GROUP_ID) {
      baseRows.push(parsed.row);
      if (parsed.setTitle?.trim()) baseTrophySetTitle ??= parsed.setTitle;
      platinumEarned ||= parsed.platinumEarned;
      continue;
    }
    const groupKey = `${setId}:${parsed.groupId}`;
    const group = subsets.get(groupKey);
    if (group !== undefined) group.rows.push(parsed.row);
    else subsets.set(groupKey, {
      name: parsed.groupTitle || (setId === baseSet ? t("trophyGroup", { id: parsed.groupId }) : parsed.setTitle || setId),
      rows: [parsed.row],
    });
  }

  return {
    titleId, title, platinumEarned,
    model: toModel(rows),
    ...(baseTrophySetTitle === undefined ? {} : { baseTrophySetTitle }),
    queryBase: toModel(baseRows),
    querySubsets: [...subsets.values()].map(({ name, rows: groupRows }, index) => ({
      id: index + 1, name, model: toModel(groupRows),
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
    if (isRecord(response) && response["status"] === "unavailable" && response["reason"] === "needs-initialization") {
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
    const match = TROPHY_ID_PATTERN.exec(row.strID.slice("shadps4:".length));
    if (match === null || Number(match[3]) >= PS4_TROPHIES_PER_SET) return undefined;
    return (Number(match[1]) * 100 + Number(match[2])) * PS4_TROPHIES_PER_SET + Number(match[3]) + 1;
  },
  achievedIcon: (row) => row.strImage,
  unachievedIcon: (row) => row.bHidden ? NATIVE_HIDDEN_ACHIEVEMENT_ICON : row.strImage,
  includeGlobalPercentages: false,
};
