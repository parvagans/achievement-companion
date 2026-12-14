const titleIdPattern = /^[0-9A-F]{8}$/u;
const maxUint32 = 0xffff_ffff;
export const maxXeniaAchievements = 1_000;
const maxTitleLength = 256;
const maxDescriptionLength = 2_048;
const maxUnlockTimestamp = 4_102_444_800;
const maxIconBytes = 96 * 1_024;
// Keep this budget in sync with the Xenia GPD reader.
const maxTotalIconBytes = 2 * 1_024 * 1_024;
const pngDataUrlPrefix = "data:image/png;base64,";
const pngSignaturePrefix = "iVBORw0KGgo";
const base64Pattern = /^[A-Za-z0-9+/]+={0,2}$/u;

interface XeniaAchievement {
  readonly id: number;
  readonly title: string;
  readonly description: string;
  readonly gamerscore: number;
  readonly hidden: boolean;
  readonly unlocked: boolean;
  readonly unlockedAt: number;
  readonly iconUrl: string | undefined;
  readonly hiddenDetails: unknown;
}

export interface XeniaAchievementData {
  readonly titleId: string;
  readonly title: string;
  readonly achievements: readonly XeniaAchievement[];
  readonly gamerscore: { readonly earned: number; readonly total: number };
}

export function isXeniaTitleId(value: unknown): value is string {
  return typeof value === "string" && titleIdPattern.test(value);
}

export function isXeniaAchievementId(value: unknown): value is number {
  return isUnsignedInteger(value, maxUint32);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBoundedText(value: unknown, limit: number): value is string {
  return typeof value === "string" && (value.length <= limit
    || value.length <= limit * 2 && [...value].length <= limit);
}

function isTitle(value: unknown): value is string {
  return isBoundedText(value, maxTitleLength) && value.trim() !== "";
}

function isUnsignedInteger(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

function iconByteCount(value: unknown): number | undefined {
  if (value === undefined) return 0;
  if (typeof value !== "string" || !value.startsWith(pngDataUrlPrefix)
    || value.length > pngDataUrlPrefix.length + Math.ceil(maxIconBytes / 3) * 4) return undefined;
  const encoded = value.slice(pngDataUrlPrefix.length);
  if (encoded.length % 4 !== 0 || !encoded.startsWith(pngSignaturePrefix) || !base64Pattern.test(encoded)) return undefined;
  const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
  const bytes = encoded.length / 4 * 3 - padding;
  return bytes <= maxIconBytes ? bytes : undefined;
}

export function parseXeniaAchievementData(response: unknown): XeniaAchievementData | undefined {
  if (!isRecord(response) || response["status"] !== "ready") return undefined;
  const { titleId, title, achievements } = response;
  if (!isXeniaTitleId(titleId) || !isTitle(title) || !Array.isArray(achievements)
    || achievements.length === 0 || achievements.length > maxXeniaAchievements) return undefined;

  const ids = new Set<number>();
  const rows: XeniaAchievement[] = [];
  let totalIconBytes = 0;
  let total = 0;
  let earned = 0;
  for (const raw of achievements) {
    if (!isRecord(raw)) return undefined;
    const { id, title, description, gamerscore, hidden, unlocked, unlockedAt, iconUrl, hiddenDetails } = raw;
    if (!isXeniaAchievementId(id) || ids.has(id) || !isTitle(title) || !isBoundedText(description, maxDescriptionLength)
      || !isUnsignedInteger(gamerscore, maxUint32) || typeof hidden !== "boolean" || typeof unlocked !== "boolean"
      || (unlockedAt !== undefined && !isUnsignedInteger(unlockedAt, maxUnlockTimestamp))) return undefined;
    const iconBytes = iconByteCount(iconUrl);
    if (iconBytes === undefined) return undefined;
    totalIconBytes += iconBytes;
    if (totalIconBytes > maxTotalIconBytes) return undefined;
    ids.add(id);
    total += gamerscore;
    if (unlocked) earned += gamerscore;
    rows.push({
      id, title, description, gamerscore, hidden, unlocked, hiddenDetails,
      unlockedAt: unlocked ? unlockedAt ?? 0 : 0,
      iconUrl: typeof iconUrl === "string" ? iconUrl : undefined,
    });
  }
  return { titleId, title, achievements: rows, gamerscore: { earned, total } };
}
