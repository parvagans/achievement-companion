import type { NormalizedAchievement } from "@core/domain";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements, NativeTrophyGrade } from "./decky-native-steam-achievement-types";

export interface NativeRetroAchievementsActivityItem {
  readonly achievement: Pick<NormalizedAchievement, "achievementId" | "title" | "description" | "badgeImageUrl" | "unlockMode">;
  readonly nativeId: string;
  readonly virtualKey?: number;
  readonly trophyGrade?: NativeTrophyGrade;
  readonly unlockedAt: number;
}

export interface NativeRetroAchievementsActivityDay {
  readonly dayKey: string;
  readonly items: readonly NativeRetroAchievementsActivityItem[];
}

/** Every dated unlock in the selected RA achievement mode, newest first. */
export function getNativeRetroAchievementsActivityItems(
  achievements: readonly NormalizedAchievement[],
): readonly NativeRetroAchievementsActivityItem[] {
  const seen = new Set<string>();
  return achievements
    .filter((achievement) => achievement.isUnlocked
      && typeof achievement.unlockedAt === "number"
      && Number.isFinite(achievement.unlockedAt)
      && achievement.unlockedAt > 0)
    .sort((left, right) => (right.unlockedAt ?? 0) - (left.unlockedAt ?? 0))
    .filter((achievement) => {
      if (seen.has(achievement.achievementId)) return false;
      seen.add(achievement.achievementId);
      return true;
    })
    .map((achievement) => ({ achievement, nativeId: `ra:${achievement.achievementId}`, unlockedAt: achievement.unlockedAt! }));
}

function isDatedLocalUnlock(row: NativeSteamAchievement): boolean {
  return row.bAchieved && Number.isSafeInteger(row.rtUnlocked) && row.rtUnlocked > 0;
}

export function hasNativeLocalActivityItems(model: NativeSteamAchievements | undefined): boolean {
  return model !== undefined && (model.vecHighlight.some(isDatedLocalUnlock) || model.vecAchievedHidden.some(isDatedLocalUnlock));
}

export function getNativeLocalActivityItems(
  base: NativeSteamAchievements,
  subsets: readonly NativeSteamAchievementSet[],
  adapter: NativeSteamAchievementQueryAdapter,
): readonly NativeRetroAchievementsActivityItem[] {
  return [{ id: 0, model: base }, ...subsets].flatMap(({ id, model }) =>
    [...model.vecHighlight, ...model.vecAchievedHidden].filter(isDatedLocalUnlock).map((row) => {
      const virtualKey = adapter.key(row, id);
      return {
        achievement: {
          achievementId: row.strID, title: row.strName, description: row.strDescription, badgeImageUrl: row.strImage,
        },
        nativeId: row.strID,
        ...(row.trophyGrade === undefined ? {} : { trophyGrade: row.trophyGrade }),
        unlockedAt: row.rtUnlocked * 1_000,
        ...(virtualKey === undefined ? {} : { virtualKey }),
      };
    }),
  ).sort((left, right) => right.unlockedAt - left.unlockedAt);
}

/** Group unlocks by the same local calendar dates shown on Steam's Activity page. */
export function groupNativeRetroAchievementsActivityItems(
  items: readonly NativeRetroAchievementsActivityItem[],
): readonly NativeRetroAchievementsActivityDay[] {
  const days = new Map<string, NativeRetroAchievementsActivityItem[]>();
  for (const item of [...items].sort((left, right) => right.unlockedAt - left.unlockedAt)) {
    const date = new Date(item.unlockedAt);
    const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const day = days.get(dayKey) ?? [];
    day.push(item);
    days.set(dayKey, day);
  }
  return [...days].map(([dayKey, dayItems]) => ({ dayKey, items: dayItems }));
}
