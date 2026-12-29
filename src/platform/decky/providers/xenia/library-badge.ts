import { almostBadge } from "../../decky-game-page-achievement-badge-presentation";
import { createEmulatorSetupNotice } from "../ac-emulator-setup-notice";
import { nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import { Navigation } from "@decky/ui";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { buildDeckyNativeSteamAchievementsRoute } from "../../decky-game-page-achievement-route";
import { requestDeckySteamGamepadFocusAfterMount } from "../../decky-steam-gamepad-focus";
import {
  readDeckyXeniaLibraryProjection,
  readDeckyXeniaLibrarySnapshot,
  subscribeDeckyXeniaLibraryProjection,
} from "./library-projection";
import type { DeckyXeniaNativeProjection } from "./native-projection";

interface XeniaLibraryBadge {
  readonly presentation: DeckyGamePageAchievementBadgePresentation | undefined;
  readonly ready: boolean;
  readonly gamerscore?: DeckyXeniaNativeProjection["gamerscore"];
  readonly setupNotice?: string;
}

const loadingPresentation = (): DeckyGamePageAchievementBadgePresentation => ({
  ariaLabel: t("xeniaCheck"),
  variant: "loading",
  statusLabel: t("badgeWait"),
  countLabel: "-- / --",
  progress: 0.18,
});

type XeniaAchievementOrigin = "badge" | "gamerscore";
let returnFocusTo: { appId: string; origin: XeniaAchievementOrigin } | undefined;

export function resolveDeckyXeniaLibraryBadgePresentation(
  projection: Pick<DeckyXeniaNativeProjection, "title" | "model">,
): DeckyGamePageAchievementBadgePresentation | undefined {
  const { nAchieved, nTotal } = projection.model;
  if (!Number.isSafeInteger(nTotal) || nTotal <= 0
    || !Number.isSafeInteger(nAchieved) || nAchieved < 0 || nAchieved > nTotal) return undefined;
  const completed = nAchieved === nTotal;
  const left = almostBadge(nAchieved, nTotal);
  const status = left?.text ?? t(completed ? "achievementsEarned" : "inProgress");
  return {
    ariaLabel: t("xeniaAchievements", { title: projection.title, earned: nAchieved, total: nTotal, status }),
    provider: "xenia",
    variant: completed ? "perfected" : "in-progress",
    ...(left && { almost: true }),
    statusLabel: left?.label ?? t(completed ? "badgeComplete" : "badgeProgress"),
    countLabel: `${nAchieved} / ${nTotal}`,
    progress: nAchieved / nTotal,
  };
}

export const renderXeniaSetupNotice = createEmulatorSetupNotice(useDeckyXeniaLibraryBadge);

export function useDeckyXeniaLibraryBadge(appId: string): XeniaLibraryBadge | undefined {
  const readSnapshot = useCallback(() => readDeckyXeniaLibrarySnapshot(Number(appId)), [appId]);
  const snapshot = useSyncExternalStore(subscribeDeckyXeniaLibraryProjection, readSnapshot, () => undefined);
  const locale = readNativeSteamLocale();
  return useMemo(() => {
    if (snapshot === undefined) return undefined;
    if (typeof snapshot === "object") {
      const presentation = resolveDeckyXeniaLibraryBadgePresentation(snapshot);
      return { presentation, ready: presentation !== undefined, gamerscore: snapshot.gamerscore };
    }
    if (snapshot === "needs-profile") {
      return { presentation: undefined, ready: false, setupNotice: t("xeniaProfile") };
    }
    if (snapshot === "needs-initialization") {
      return { presentation: undefined, ready: false, setupNotice: t("xeniaInitialize") };
    }
    return { presentation: snapshot === "pending" ? loadingPresentation() : undefined, ready: false };
  }, [snapshot, locale]);
}

export function openDeckyXeniaLibraryAchievements(appId: string, origin: XeniaAchievementOrigin = "badge"): string | undefined {
  const normalizedAppId = Number(appId);
  if (readDeckyXeniaLibraryProjection(normalizedAppId) === undefined) return undefined;
  const route = buildDeckyNativeSteamAchievementsRoute(normalizedAppId);
  returnFocusTo = { appId, origin };
  try {
    Navigation.Navigate(route);
  } catch (error) {
    returnFocusTo = undefined;
    throw error;
  }
  return route;
}

export function restoreDeckyXeniaLibraryBadgeFocus(
  appId: string, element: HTMLDivElement | null, origin: XeniaAchievementOrigin = "badge",
): void {
  if (element === null || returnFocusTo === undefined) return;
  if (returnFocusTo.appId !== appId) {
    returnFocusTo = undefined;
    return;
  }
  if (returnFocusTo.origin !== origin) return;
  returnFocusTo = undefined;
  requestDeckySteamGamepadFocusAfterMount(element, 6);
}

export function clearDeckyXeniaLibraryBadgeFocus(): void {
  returnFocusTo = undefined;
}
