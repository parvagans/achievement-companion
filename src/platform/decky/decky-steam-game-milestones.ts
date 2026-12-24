import type { MilestoneState } from "./decky-milestones";
import type { SteamAchievementUnlock } from "./decky-steam-achievement-toast-events";

type GameRow = Pick<SteamAchievementUnlock, "id" | "title" | "unlockedAt" | "globalRate" | "art">;

export function steamMilestoneArt(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 1024) return;
  if (/^https:\/\/(?:i|media)\.retroachievements\.org\/Badge\/\d+\.png$/iu.test(value)) return value;
  return /^https:\/\/(?:steamloopback\.host\/clientassets\/achievements|(?:[\w-]+\.)*(?:steamstatic\.com|steamcontent\.com|akamaihd\.net)\/(?:steamcommunity\/public\/images|images)\/apps)\/\d+\/[a-f0-9]+\.(?:jpg|jpeg|png|webp)$/iu.test(value)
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
  if (!rows) return;
  const earned: GameRow[] = [];
  let undated = false;
  for (const { strID, strName, bAchieved, rtUnlocked, flAchieved, strImage } of rows) {
    if (!bAchieved) continue;
    if (typeof rtUnlocked !== "number" || !Number.isSafeInteger(rtUnlocked) || rtUnlocked <= 0 || rtUnlocked > 0xffffffff
      || typeof strName !== "string" || !strName.trim()) {
      undated = true;
      continue;
    }
    const globalRate = typeof flAchieved === "number" && flAchieved > 0 && flAchieved <= 100 ? flAchieved : undefined;
    earned.push({ id: String(strID), title: strName, art: steamMilestoneArt(strImage), unlockedAt: rtUnlocked * 1000, globalRate });
  }
  earned.sort((a, b) => a.unlockedAt - b.unlockedAt);
  const recent: MilestoneState["recent"] = [];
  function add(row: GameRow, kind: MilestoneState["recent"][number]["kind"]) {
    recent.push({ kind, count: 1, completed: kind === "streak", title: row.title, art: row.art, at: row.unlockedAt, rate: row.globalRate, provider, game: "" });
  }
  const first = !undated ? earned[0] : undefined;
  if (first) add(first, "first");
  const rare = earned.filter(row => row.globalRate !== undefined && row.globalRate < 10);
  rare.sort((a, b) => a.globalRate! - b.globalRate!);
  for (const row of rare) add(row, row.globalRate! < 1 ? "ultra" : "rare");
  const last = earned.at(-1);
  if (last && earned.length === rows.length) add(last, "streak");
  if (recent.length) return { first, rarest: rare[0], recent };
}
