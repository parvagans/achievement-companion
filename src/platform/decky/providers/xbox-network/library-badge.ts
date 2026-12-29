import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { useCallback, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import {
  readSavedXboxNetworkProgress, subscribeXboxNetworkAccount, subscribeXboxNetworkBinding, subscribeXboxNetworkLibrary,
} from "./library";

export function useDeckyXboxNetworkLibraryBadge(appId: string): {
  readonly presentation: DeckyGamePageAchievementBadgePresentation;
  readonly ready: true;
  readonly notice?: undefined;
} | undefined {
  const shortcutId = Number(appId);
  const isShortcutId = Number.isInteger(shortcutId) && shortcutId >= 0x8000_0000 && shortcutId <= 0xFFFF_FFFF;
  const subscribe = useCallback((listener: () => void) => {
    if (!isShortcutId) return () => {};
    const unsubscribeBinding = subscribeXboxNetworkBinding((changedId) => { if (changedId === shortcutId) listener(); });
    const unsubscribeAccount = subscribeXboxNetworkAccount((viewer) => { if (viewer === readDeckySteamShortcutViewer()) listener(); });
    const unsubscribeLibrary = subscribeXboxNetworkLibrary(listener);
    return () => { unsubscribeBinding(); unsubscribeAccount(); unsubscribeLibrary(); };
  }, [isShortcutId, shortcutId]);
  const read = useCallback(() => {
    if (!isShortcutId) return undefined;
    const viewer = readDeckySteamShortcutViewer();
    return viewer === undefined ? undefined : readSavedXboxNetworkProgress(shortcutId, viewer);
  }, [isShortcutId, shortcutId]);
  const projection = useSyncExternalStore(subscribe, read, () => undefined);
  if (projection === undefined || projection.model.nTotal <= 0) return undefined;

  const { nAchieved, nTotal } = projection.model;
  const locale = readNativeSteamLocale();
  const countLabel = `${formatNativeSteamNumber(nAchieved, locale)} / ${formatNativeSteamNumber(nTotal, locale)}`;
  const complete = nAchieved === nTotal;
  const left = almostBadge(nAchieved, nTotal, locale);
  return { ready: true, presentation: {
    ariaLabel: `${t("xboxNetworkProvider", undefined, locale)} · ${t("myAchievements", undefined, locale)} · ${countLabel}` + (left ? " · " + left.text : ""),
    provider: "xbox-network",
    variant: complete ? "perfected" : "in-progress",
    ...(left && { almost: true }),
    statusLabel: left?.label ?? t(complete ? "badgeComplete" : "badgeProgress", undefined, locale),
    countLabel,
    progress: nAchieved / nTotal,
  } };
}
