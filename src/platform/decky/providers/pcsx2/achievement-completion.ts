import type { NativeRetroAchievementsProjection } from "../../decky-native-retroachievements-projection";
import { isRetroAchievementsUnlockedInMode } from "../../decky-retroachievements-unlock-mode";
import type { EmulatorUnlock } from "../emulator-achievement-toast";

export interface Pcsx2Unlock extends EmulatorUnlock {
  readonly id: string;
  readonly achievementId: string;
  readonly gameId: string;
  readonly mode: "hardcore" | "softcore";
}

/** Use the verified core set as the denominator, even before RA receives the final local unlock. */
export function trackPcsx2Completion() {
  let owner: string | undefined;
  const earned = { hardcore: new Set<string>(), softcore: new Set<string>() };
  const celebrated = new Set<NativeRetroAchievementsProjection["mode"]>();
  return (key: string, game: NativeRetroAchievementsProjection | undefined, fresh: readonly Pcsx2Unlock[]) => {
    if (owner !== key) {
      owner = key;
      earned.hardcore.clear();
      earned.softcore.clear();
      celebrated.clear();
    }
    if (game === undefined) return undefined;
    const detail = game.detailSnapshot;
    if (detail === undefined || detail.achievements.length === 0
      || detail.reportedAchievementCount !== detail.achievements.length) return undefined;
    const ids = new Set(detail.achievements.map(row => row.achievementId));
    const valid = fresh.filter(unlock => unlock.gameId === game.raGameId && ids.has(unlock.achievementId)
      && !earned[unlock.mode].has(unlock.achievementId));
    for (const unlock of valid) earned[unlock.mode].add(unlock.achievementId);

    const mode = game.mode;
    const final = (mode === "both" ? valid : valid.filter(unlock => unlock.mode === mode)).at(-1);
    if (final === undefined || celebrated.has(mode)) return undefined;
    const complete = detail.achievements.every(row => mode === "both"
      ? row.isUnlocked || earned.hardcore.has(row.achievementId) || earned.softcore.has(row.achievementId)
      : isRetroAchievementsUnlockedInMode(row, mode) || earned[mode].has(row.achievementId));
    if (!complete) return undefined;
    celebrated.add(mode);
    return final;
  };
}
