import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { nativeSteamText as t } from "../../native-localization";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import type { DeckyRpcs3NativeProjection } from "./native-projection";

type TrophyBadgeData = Pick<DeckyRpcs3NativeProjection, "title" | "platinumEarned"> & {
  readonly model: Pick<DeckyRpcs3NativeProjection["model"], "nAchieved" | "nTotal">;
};

export function resolveDeckyRpcs3LibraryBadgePresentation(
  projection: TrophyBadgeData,
): DeckyGamePageAchievementBadgePresentation | undefined {
  const { nAchieved, nTotal } = projection.model;
  if (!Number.isSafeInteger(nTotal) || nTotal <= 0 ||
      !Number.isSafeInteger(nAchieved) || nAchieved < 0 || nAchieved > nTotal) {
    return undefined;
  }

  const completed = nAchieved === nTotal;
  const left = projection.platinumEarned ? undefined : almostBadge(nAchieved, nTotal);
  const statusLabel = left?.label ?? t(projection.platinumEarned ? "badgePlatinum" : completed ? "badgeComplete" : "badgeProgress");
  const accessibleStatus = left?.text ?? t(projection.platinumEarned ? "rpcs3PlatinumEarned" : completed ? "trophiesEarned" : "inProgress");

  return {
    ariaLabel: t("rpcs3Trophies", { title: projection.title, earned: nAchieved, total: nTotal, status: accessibleStatus }),
    provider: "rpcs3",
    variant: projection.platinumEarned || completed ? "perfected" : "in-progress",
    statusLabel,
    ...(left && { almost: true }),
    countLabel: `${nAchieved} / ${nTotal}`,
    progress: nAchieved / nTotal,
  };
}
