import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import type { GamePageAchievementSummary } from "./decky-game-page-achievement-summary";

// Only publish the verified base game for a mounted library page. A selected
// achievement subset or a running game's overlay must never replace it.
const pages = new Map<string, NativeRetroAchievementsProjection>();
const listeners = new Set<() => void>();
export function subscribeLibraryProgress(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function readLibraryProgress(appId: string) { return pages.get(appId); }
export function publishLibraryProgress(value: NativeRetroAchievementsProjection) {
  pages.set(value.appId, value);
  listeners.forEach(listener => listener());
  return () => {
    if (pages.get(value.appId) !== value) return;
    pages.delete(value.appId);
    listeners.forEach(listener => listener());
  };
}

export function reconcileLibraryProgress(summary: GamePageAchievementSummary | undefined,
  detail: NativeRetroAchievementsProjection | undefined) {
  if (!detail || summary?.status !== "ready" || summary.provider !== "retroachievements"
    || summary.appId !== detail.appId || summary.gameId !== detail.raGameId
    || detail.total <= 0 || detail.total !== summary.total || detail.earned === summary.earned) return summary;
  const completionStatus: typeof summary.completionStatus = detail.earned === 0 || (detail.earned < detail.total && summary.completionStatus === "mastered")
    ? "in-progress" : summary.completionStatus;
  return { ...summary, earned: detail.earned, ...(completionStatus ? { completionStatus } : {}) };
}
