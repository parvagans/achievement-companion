import { isTrophyGrade, type TrophyGrade } from "@core/trophy";
import { isPsnTrophyId, readPsnArtworkUrl, readPsnRecord, type PsnTitle } from "./model";

interface PsnTrophy {
  readonly id: number;
  readonly groupId: string;
  readonly grade: TrophyGrade;
  readonly name: string;
  readonly description: string | undefined;
  readonly artworkUrl: string;
  readonly unlocked: boolean;
  readonly hidden: boolean;
  readonly unlockedAt: number;
  readonly currentProgress: number;
  readonly targetProgress: number;
  readonly personalProgress: number | undefined;
  readonly globalRarity: number | undefined;
}

export function parsePsnTrophies(input: unknown, title: PsnTitle): {
  readonly trophies: readonly PsnTrophy[];
  readonly groupNames: ReadonlyMap<string, string>;
  readonly isPs5: boolean;
} | undefined {
  const payload = readPsnRecord(input);
  const definitions = payload?.["trophies"];
  const progress = payload?.["earned"];
  const groups = payload?.["groups"];
  if (!Array.isArray(definitions) || !Array.isArray(progress) || !Array.isArray(groups)
    || definitions.length === 0 || definitions.length !== progress.length) return undefined;
  const earned = new Map<number, Record<string, unknown>>();
  for (const raw of progress) {
    const row = readPsnRecord(raw);
    const id = row?.["trophyId"];
    if (!isPsnTrophyId(id) || row === undefined || typeof row["earned"] !== "boolean" || earned.has(id)) return undefined;
    earned.set(id, row);
  }
  const groupNames = new Map<string, string>();
  for (const raw of groups) {
    const group = readPsnRecord(raw);
    if (typeof group?.["trophyGroupId"] === "string" && typeof group["trophyGroupName"] === "string") {
      groupNames.set(group["trophyGroupId"], group["trophyGroupName"]);
    }
  }
  const ids = new Set<number>();
  const trophies: PsnTrophy[] = [];
  for (const raw of definitions) {
    const trophy = readPsnRecord(raw);
    const id = trophy?.["trophyId"];
    const groupId = trophy?.["trophyGroupId"] ?? (groupNames.size <= 1 ? "default" : undefined);
    const unlockedRow = isPsnTrophyId(id) ? earned.get(id) : undefined;
    if (trophy === undefined || !isPsnTrophyId(id) || ids.has(id) || unlockedRow === undefined
      || typeof groupId !== "string" || !/^(?:default|(?!000)\d{3})$/u.test(groupId)
      || typeof trophy["trophyName"] !== "string" || !isTrophyGrade(trophy["trophyType"])
      || typeof trophy["trophyHidden"] !== "boolean") return undefined;

    const unlocked = unlockedRow["earned"] === true;
    const hidden = trophy["trophyHidden"];
    const date = unlockedRow["earnedDateTime"];
    const time = typeof date === "string" ? Date.parse(date) / 1000 : NaN;
    const rate = numericValue(unlockedRow["trophyEarnedRate"]);
    const goal = numericValue(trophy["trophyProgressTargetValue"]);
    const current = numericValue(unlockedRow["progress"]);
    const tracksProgress = goal !== undefined && goal > 0 && current !== undefined && current >= 0;
    const progressRate = numericValue(unlockedRow["progressRate"]);
    const personalProgress = hidden || unlocked || title.service !== "trophy2" ? undefined
      : progressRate !== undefined && progressRate >= 0 && progressRate <= 100 ? progressRate / 100
        : tracksProgress ? Math.min(current / goal, 1) : undefined;
    const description = trophy["trophyDetail"] ?? "";
    trophies.push({
      id, groupId, unlocked, hidden, grade: trophy["trophyType"], name: trophy["trophyName"],
      description: typeof description === "string" ? description : undefined,
      artworkUrl: readPsnArtworkUrl(trophy["trophyIconUrl"]),
      unlockedAt: unlocked && Number.isFinite(time) && time > 0 ? Math.floor(time) : 0,
      currentProgress: tracksProgress ? unlocked ? goal : Math.min(current, goal) : unlocked ? 1 : 0,
      targetProgress: tracksProgress ? goal : 1,
      personalProgress,
      globalRarity: rate !== undefined && rate >= 0 && rate <= 100 ? rate : undefined,
    });
    ids.add(id);
  }
  if (!trophies.some(trophy => trophy.groupId === "default")) return undefined;
  const isPs5 = title.platforms.includes("PS5") && title.service === "trophy2"
    && (title.selectedPlatform === undefined ? title.platforms.length === 1 : title.selectedPlatform === "PS5");
  return { trophies, groupNames, isPs5 };
}

function numericValue(input: unknown): number | undefined {
  const value = typeof input === "string" && input.trim() !== "" ? Number(input) : input;
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
