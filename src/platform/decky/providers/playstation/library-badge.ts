import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale, type NativeSteamLocale } from "../../native-localization";
import { readPsnLibrary, subscribePsnLibrary, type PsnProjection } from "./library";

export function resolvePsnLibraryBadge(
  projection: PsnProjection | undefined,
  locale: NativeSteamLocale,
): DeckyGamePageAchievementBadgePresentation | undefined {
  if (projection === undefined) return undefined;
  const { nAchieved, nTotal, vecHighlight } = projection.model;
  if (nTotal === 0) return undefined;
  const platinum = vecHighlight.some(trophy => trophy.bAchieved && trophy.trophyGrade === "platinum");
  const completed = nAchieved === nTotal;
  const left = platinum ? undefined : almostBadge(nAchieved, nTotal, locale);
  const earned = formatNativeSteamNumber(nAchieved, locale);
  const total = formatNativeSteamNumber(nTotal, locale);
  const accessibleStatus = left?.text ?? t(platinum ? "platinumEarned" : completed ? "trophiesEarned" : "inProgress");
  return {
    ariaLabel: [t("myAchievements"), projection.title, t("playStationTrophiesEarned", { earned, total }), accessibleStatus].join(". "),
    provider: projection.platform ?? "psn",
    variant: platinum || completed ? "perfected" : "in-progress",
    ...(left && { almost: true }),
    statusLabel: left?.label ?? t(platinum ? "badgePlatinum" : completed ? "badgeComplete" : "badgeProgress"),
    countLabel: `${earned} / ${total}`,
    progress: nAchieved / nTotal,
  };
}

export function useDeckyPsnLibraryBadge(appId: string) {
  const read = useCallback(() => readPsnLibrary(Number(appId)), [appId]);
  const projection = useSyncExternalStore(subscribePsnLibrary, read, () => undefined);
  const locale = readNativeSteamLocale();
  return useMemo(() => {
    const presentation = resolvePsnLibraryBadge(projection, locale);
    return presentation === undefined ? undefined : { presentation, ready: true, notice: undefined };
  }, [projection, locale]);
}
