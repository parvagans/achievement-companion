import type { NormalizedAchievement } from "@core/domain";
import type { NativeSteamAchievementQueryAdapter, NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievement, NativeSteamAchievements, NativeTrophyGrade } from "./decky-native-steam-achievement-types";

export interface NativeRetroAchievementsActivityItem {
  readonly achievement: Pick<NormalizedAchievement, "achievementId" | "title" | "description" | "badgeImageUrl" | "unlockMode" | "points">;
  readonly nativeId: string;
  readonly virtualKey?: number;
  readonly gamerscore?: number;
  readonly rate?: number;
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
      const score = row.xeniaScore ?? row.xboxNetworkScore;
      return {
        achievement: {
          achievementId: row.strID, title: row.strName, description: row.strDescription, badgeImageUrl: row.strImage,
        },
        nativeId: row.strID,
        ...(row.flAchieved === undefined ? {} : { rate: row.flAchieved }),
        ...(score && { gamerscore: score.gamerscore }),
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

export function shortcutSessionSummary(
  items: readonly NativeRetroAchievementsActivityItem[],
  intervals: readonly (readonly [number, number])[],
  model: NativeSteamAchievements,
  ra = false,
) {
  const end = intervals.at(-1)?.[1];
  if (!end) return;
  const earned = items.filter(item => intervals.some(([a, b]) =>
    // Steam stores local unlock times at second precision.
    item.unlockedAt >= Math.floor(a / 1000) * 1000 && item.unlockedAt <= b));
  const duration = intervals.reduce((sum, [a, b]) => sum + b - a, 0);
  if (!duration) return;
  const rates = ra ? new Map(model.vecHighlight.map(row => [row.strID, row.flAchieved])) : undefined;
  const values = earned.map(item => ra ? item.achievement.points : item.gamerscore);
  const score = values.length && values.every((value): value is number => value !== undefined && Number.isFinite(value) && value >= 0)
    ? values.reduce((sum, value) => sum + value, 0) : undefined;
  const percentages = earned.map(item => rates?.get(item.nativeId) ?? item.rate);
  const rarest = percentages.length && percentages.every((rate): rate is number => rate !== undefined && rate >= 0 && rate <= 100)
    ? Math.min(...percentages) : undefined;
  return { end, duration, earned, score, rarest, total: model.nTotal, unlocked: model.nAchieved };
}

export type ShortcutSessionSummary = NonNullable<ReturnType<typeof shortcutSessionSummary>>;

interface SteamIdentity {
  currentUserSteamID?: { ConvertTo64BitString?(): string };
  GetFriendState?(id: object): {
    steamid64?: string;
    display_name?: string;
    persona?: { avatar_url_medium?: string; avatar_url?: string };
  } | undefined;
}

export function steamActivityActor(store: SteamIdentity | undefined, viewer: string | undefined) {
  try {
    const id = store?.currentUserSteamID;
    if (!viewer || !id || id.ConvertTo64BitString?.() !== viewer) return {};
    const self = store?.GetFriendState?.(id);
    if (!self || self.steamid64 !== viewer) return {};
    const actorName = self.display_name?.trim();
    const avatar = self.persona?.avatar_url_medium || self.persona?.avatar_url;
    if (actorName) return { actorName, ...(avatar?.startsWith("https://") && { actorAvatarUrl: avatar }) };
  } catch { /* The Steam friends store may be unavailable during sign-in. */ }
  return {};
}
