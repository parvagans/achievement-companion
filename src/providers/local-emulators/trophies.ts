import { isTrophyGrade, type TrophyGrade } from "@core/trophy";

const pngPrefix = "data:image/png;base64,";
const maxIconBytes = 96 * 1_024;
const maxIconLength = pngPrefix.length + Math.ceil(maxIconBytes / 3) * 4;

export interface LocalTrophy<Id extends string | number> {
  readonly id: Id;
  readonly title: string;
  readonly description: string;
  readonly grade: TrophyGrade | "unknown";
  readonly hidden: boolean;
  readonly unlocked: boolean;
  readonly unlockedAt: number;
  readonly iconUrl: string | undefined;
  readonly hiddenDetails: unknown;
}

export function isLocalTrophyRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isLocalTrophyText(value: unknown, limit: number): value is string {
  return typeof value === "string" && (value.length <= limit || value.length <= limit * 2 && [...value].length <= limit);
}

export function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

export function parseLocalTrophy<Id extends string | number>(
  input: Record<string, unknown>, id: Id, artworkPattern: RegExp,
): { readonly trophy: LocalTrophy<Id>; readonly iconBytes: number } | undefined {
  const { title, description, grade, hidden, unlocked, unlockedAt, iconUrl, hiddenDetails } = input;
  if (!isLocalTrophyText(title, 256) || title.trim() === "" || !isLocalTrophyText(description, 2_048)
    || (grade !== "unknown" && !isTrophyGrade(grade)) || typeof hidden !== "boolean" || typeof unlocked !== "boolean"
    || (unlockedAt !== undefined && !isIntegerInRange(unlockedAt, 0, 4_102_444_800))) return undefined;

  let iconBytes = 0;
  if (iconUrl !== undefined) {
    if (typeof iconUrl !== "string" || !iconUrl.startsWith(pngPrefix) || iconUrl.length > maxIconLength) return undefined;
    const encoded = iconUrl.slice(pngPrefix.length);
    if (encoded.length % 4 !== 0 || !artworkPattern.test(encoded)) return undefined;
    const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0;
    iconBytes = encoded.length / 4 * 3 - padding;
  }
  return {
    trophy: { id, title, description, grade, hidden, unlocked, hiddenDetails, iconUrl, unlockedAt: unlocked ? unlockedAt ?? 0 : 0 },
    iconBytes,
  };
}
