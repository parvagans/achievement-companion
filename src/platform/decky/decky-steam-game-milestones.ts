import { isTrophyGrade, type TrophyGrade } from "@core/trophy";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import type { MilestoneState } from "./decky-milestones";
import type { SteamAchievementUnlock } from "./decky-steam-achievement-toast-events";

// Details come from the active game only. They are never added to synced history.
interface GameDetails {
  order?: number;
  total?: number;
  description?: string;
  grade?: TrophyGrade;
  gamerscore?: number;
  rarest?: boolean;
  elapsedMs?: number;
}
export type GameMilestoneEntry = MilestoneState["recent"][number] & GameDetails;
type GameRow = Pick<SteamAchievementUnlock, "id" | "title" | "unlockedAt" | "globalRate" | "art"> & {
  details: GameDetails;
};

export function steamMilestoneArt(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 1024) return;
  if (/^https:\/\/(?:i|media)\.retroachievements\.org\/Badge\/\d+\.png$/iu.test(value)) return value;
  return /^https:\/\/(?:steamloopback\.host\/clientassets\/achievements|(?:[\w-]+\.)*(?:steamstatic\.com|steamcontent\.com|akamaihd\.net)\/(?:steamcommunity\/public\/images|images)\/apps)\/\d+\/[a-z0-9_-]{1,160}\.(?:jpg|jpeg|png|webp)$/iu.test(value)
    ? value : undefined;
}

function readRows(response: unknown) {
  const result = response as { result?: number; data?: { rgAchievements?: unknown[] } } | undefined;
  const rows = result?.data?.rgAchievements;
  if (result?.result !== 1 || !Array.isArray(rows) || !rows.length) return;
  const seen = new Set<string>();
  const valid: Record<string, unknown>[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") return;
    const row = raw as Record<string, unknown>;
    const { strID, bAchieved } = row;
    if (typeof bAchieved !== "boolean" || typeof strID !== "string" || !strID || seen.has(strID)) return;
    seen.add(strID);
    valid.push(row);
  }
  return valid;
}

// Completion does not depend on dates, public rarity, or the milestones switch.
export function steamCompletedGameIcons(response: unknown): string[] | undefined {
  const rows = readRows(response);
  if (!rows || !rows.every(row => row["bAchieved"] === true)) return;
  return rows.flatMap(row => steamMilestoneArt(row["strImage"]) ?? []);
}

// This read-only summary can include older Steam achievements. It never writes
// to the device's live milestone counter or dispatches a notification.
export function steamGameMilestones(response: unknown, provider = "steam") {
  const rows = readRows(response);
  if (rows) return summarize(rows, provider, true);
}

// Use the same verified rows as the rail. A partial set must never look like
// a finished game, and repeated achievement IDs in different sets are valid.
export function shortcutGameMilestones(provider: string, models: readonly NativeSteamAchievements[],
  complete: boolean, icon: (id: string, image: string) => string | undefined) {
  const rows: MilestoneRow[] = [];
  for (const model of models) {
    const earned = [...model.vecHighlight, ...model.vecAchievedHidden];
    if (earned.length !== model.nAchieved || earned.length + model.vecUnachieved.length !== model.nTotal
      || earned.some(row => !row.bAchieved) || model.vecUnachieved.some(row => row.bAchieved)) return;
    const seen = new Set<string>();
    for (const row of [...earned, ...model.vecUnachieved]) {
      if (!row.strID || seen.has(row.strID)) return;
      seen.add(row.strID);
      rows.push(row);
    }
  }
  return summarize(rows, provider, complete, icon);
}

type MilestoneRow = Partial<Record<"strID" | "strName" | "bAchieved" | "rtUnlocked" | "flAchieved" | "strImage"
  | "strDescription" | "trophyGrade" | "xeniaScore" | "xboxNetworkScore", unknown>>;

function unlockDetails(row: MilestoneRow): GameDetails {
  const details: GameDetails = {};
  if (isTrophyGrade(row.trophyGrade)) details.grade = row.trophyGrade;
  let description = row.strDescription;
  const score = row.xeniaScore ?? row.xboxNetworkScore;
  if (score && typeof score === "object" && "gamerscore" in score &&
      typeof score.gamerscore === "number" && Number.isSafeInteger(score.gamerscore) && score.gamerscore >= 0) {
    details.gamerscore = score.gamerscore;
    if ("description" in score) description = score.description;
  }
  if (typeof description === "string" && description.trim() && description.trim() !== row.strName) {
    details.description = description.trim();
  }
  return details;
}

function summarize(rows: readonly MilestoneRow[], provider: string, complete: boolean,
  icon?: (id: string, image: string) => string | undefined) {
  const earned: GameRow[] = [];
  let undated = false;
  for (const row of rows) {
    const { strID, strName, bAchieved, rtUnlocked, flAchieved, strImage } = row;
    if (!bAchieved) continue;
    if (typeof rtUnlocked !== "number" || !Number.isSafeInteger(rtUnlocked) || rtUnlocked <= 0 || rtUnlocked > 0xffffffff
      || typeof strName !== "string" || !strName.trim()) {
      undated = true;
      continue;
    }
    const globalRate = typeof flAchieved === "number" && flAchieved > 0 && flAchieved <= 100 ? flAchieved : undefined;
    const art = icon && typeof strImage === "string" ? icon(String(strID), strImage) : steamMilestoneArt(strImage);
    earned.push({ id: String(strID), title: strName, art, unlockedAt: rtUnlocked * 1000, globalRate, details: unlockDetails(row) });
  }
  earned.sort((a, b) => a.unlockedAt - b.unlockedAt);
  if (complete && !undated) earned.forEach((row, i) => {
    if (row.unlockedAt === earned[i - 1]?.unlockedAt || row.unlockedAt === earned[i + 1]?.unlockedAt) return;
    row.details.order = i + 1;
    row.details.total = rows.length;
  });
  const recent: GameMilestoneEntry[] = [];
  function add(row: GameRow, kind: MilestoneState["recent"][number]["kind"]) {
    const { rarest, ...details } = row.details;
    recent.push({ ...details, ...(rarest && (kind === "rare" || kind === "ultra") ? { rarest } : {}),
      kind, targetId: row.id, count: 1, completed: kind === "streak", title: row.title, art: row.art,
      at: row.unlockedAt, rate: row.globalRate, provider, game: "" });
  }
  const first = !undated ? earned[0] : undefined;
  if (first) add(first, "first");
  const rare = earned.filter(row => row.globalRate !== undefined && row.globalRate < 10);
  rare.sort((a, b) => a.globalRate! - b.globalRate!);
  // A missing rate could belong to an even rarer unlock. Keep the known
  // awards visible, but only distinguish the rarest when we can compare.
  const comparable = complete && !undated && earned.length > 1 && earned.every(row => row.globalRate !== undefined);
  for (const row of rare) {
    if (comparable && row.globalRate === rare[0]?.globalRate) row.details.rarest = true;
    add(row, row.globalRate! < 1 ? "ultra" : "rare");
  }
  const last = earned.at(-1);
  const completed = complete && earned.length === rows.length ? last : undefined;
  if (completed) {
    if (first && completed.unlockedAt > first.unlockedAt) completed.details.elapsedMs = completed.unlockedAt - first.unlockedAt;
    add(completed, "streak");
  }
  if (!earned.length) return;
  const daily = new Map<number, number>();
  for (const row of earned) {
    const day = new Date(row.unlockedAt).setHours(0, 0, 0, 0);
    daily.set(day, (daily.get(day) ?? 0) + 1);
  }
  const best = [...daily].sort(([a, x], [b, y]) => y - x || b - a)[0];
  // Only date reached thresholds for a fully enumerated set with dated unlocks.
  const checkpoints = complete && !undated ? [25, 50, 75, 100].flatMap(percent => {
    const row = earned[Math.ceil(rows.length * percent / 100) - 1];
    return row ? [{ percent, at: row.unlockedAt }] : [];
  }) : [];
  const lowest = comparable ? earned.reduce((a, b) => a.globalRate! <= b.globalRate! ? a : b) : undefined;
  return { first, rarest: rare[0], lowest, completed, recent, provider, best, checkpoints,
    earned: rows.filter(row => row.bAchieved).length, total: complete ? rows.length : undefined,
    rareCount: rare.length, days: daily.size };
}
