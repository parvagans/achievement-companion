import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { useCallback, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import { readGogLibrary, subscribeGogLibrary } from "./library";

export function useDeckyGogLibraryBadge(appId: string): {
  readonly presentation: DeckyGamePageAchievementBadgePresentation;
  readonly ready: true;
  readonly notice?: undefined;
} | undefined {
  const read = useCallback(() => readGogLibrary(Number(appId)), [appId]);
  const projection = useSyncExternalStore(subscribeGogLibrary, read, () => undefined);
  if (projection === undefined) return undefined;
  const { nAchieved, nTotal } = projection.model;
  const locale = readNativeSteamLocale();
  const countLabel = `${formatNativeSteamNumber(nAchieved, locale)} / ${formatNativeSteamNumber(nTotal, locale)}`;
  const complete = nAchieved === nTotal;
  const left = almostBadge(nAchieved, nTotal, locale);
  return { ready: true, presentation: {
    ariaLabel: `GOG · ${t("myAchievements", undefined, locale)} · ${countLabel}` + (left ? " · " + left.text : ""),
    provider: "gog",
    variant: complete ? "perfected" : "in-progress",
    ...(left && { almost: true }),
    statusLabel: left?.label ?? t(complete ? "badgeComplete" : "badgeProgress", undefined, locale),
    countLabel,
    progress: nAchieved / nTotal,
  } };
}
