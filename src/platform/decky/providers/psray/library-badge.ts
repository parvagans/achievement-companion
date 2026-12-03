import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale, type NativeSteamLocale } from "../../native-localization";
import { readPsRayLibrary, subscribePsRayLibrary, type PsRayProjection } from "./library";

export function resolvePsRayPs5LibraryBadge(
  projection: PsRayProjection | undefined,
  locale: NativeSteamLocale,
): DeckyGamePageAchievementBadgePresentation | undefined {
  if (projection?.isPs5 !== true) return undefined;
  const { nAchieved, nTotal, vecHighlight } = projection.model;
  if (nTotal === 0) return undefined;
  const platinum = vecHighlight.some(trophy => trophy.bAchieved && trophy.trophyGrade === "platinum");
  const completed = nAchieved === nTotal;
  const earned = formatNativeSteamNumber(nAchieved, locale);
  const total = formatNativeSteamNumber(nTotal, locale);
  const accessibleStatus = t(platinum ? "platinumEarned" : completed ? "trophiesEarned" : "inProgress");
  return {
    ariaLabel: [t("myAchievements"), projection.title, t("playStationTrophiesEarned", { earned, total }), accessibleStatus].join(". "),
    provider: "ps5",
    variant: platinum || completed ? "perfected" : "in-progress",
    statusLabel: t(platinum ? "badgePlatinum" : completed ? "badgeComplete" : "badgeProgress"),
    countLabel: `${earned} / ${total}`,
    progress: nAchieved / nTotal,
  };
}

export function useDeckyPsRayPs5LibraryBadge(appId: string) {
  const read = useCallback(() => readPsRayLibrary(Number(appId)), [appId]);
  const projection = useSyncExternalStore(subscribePsRayLibrary, read, () => undefined);
  const locale = readNativeSteamLocale();
  return useMemo(() => {
    const presentation = resolvePsRayPs5LibraryBadge(projection, locale);
    return presentation === undefined ? undefined : { presentation, ready: true, notice: undefined };
  }, [projection, locale]);
}
