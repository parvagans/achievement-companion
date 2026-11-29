import { nativeSteamText as t } from "../../native-localization";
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
  readonly notice?: string;
}

const loadingPresentation = (): DeckyGamePageAchievementBadgePresentation => ({
  ariaLabel: t("xeniaCheck"),
  variant: "loading",
  statusLabel: t("badgeWait"),
  countLabel: "-- / --",
  progress: 0.18,
});

let returnFocusToApp: string | undefined;

export function resolveDeckyXeniaLibraryBadgePresentation(
  projection: Pick<DeckyXeniaNativeProjection, "title" | "model">,
): DeckyGamePageAchievementBadgePresentation | undefined {
  const { nAchieved, nTotal } = projection.model;
  if (!Number.isSafeInteger(nTotal) || nTotal <= 0
    || !Number.isSafeInteger(nAchieved) || nAchieved < 0 || nAchieved > nTotal) return undefined;
  const completed = nAchieved === nTotal;
  const status = t(completed ? "achievementsEarned" : "inProgress");
  return {
    ariaLabel: t("xeniaAchievements", { title: projection.title, earned: nAchieved, total: nTotal, status }),
    provider: "xenia",
    variant: completed ? "perfected" : "in-progress",
    statusLabel: t(completed ? "badgeComplete" : "badgeProgress"),
    countLabel: `${nAchieved} / ${nTotal}`,
    progress: nAchieved / nTotal,
  };
}

export function useDeckyXeniaLibraryBadge(appId: string): XeniaLibraryBadge | undefined {
  const readSnapshot = useCallback(() => readDeckyXeniaLibrarySnapshot(Number(appId)), [appId]);
  const snapshot = useSyncExternalStore(subscribeDeckyXeniaLibraryProjection, readSnapshot, () => undefined);
  return useMemo(() => {
    if (snapshot === undefined) return undefined;
    if (typeof snapshot === "object") {
      const presentation = resolveDeckyXeniaLibraryBadgePresentation(snapshot);
      return { presentation, ready: presentation !== undefined };
    }
    if (snapshot === "needs-profile") {
      return { presentation: undefined, ready: false, notice: t("xeniaProfile") };
    }
    if (snapshot === "needs-initialization") {
      return { presentation: undefined, ready: false, notice: t("xeniaInitialize") };
    }
    return { presentation: snapshot === "pending" ? loadingPresentation() : undefined, ready: false };
  }, [snapshot]);
}

export function openDeckyXeniaLibraryAchievements(appId: string): string | undefined {
  const normalizedAppId = Number(appId);
  if (readDeckyXeniaLibraryProjection(normalizedAppId) === undefined) return undefined;
  const route = buildDeckyNativeSteamAchievementsRoute(normalizedAppId);
  returnFocusToApp = appId;
  try {
    Navigation.Navigate(route);
  } catch (error) {
    returnFocusToApp = undefined;
    throw error;
  }
  return route;
}

export function restoreDeckyXeniaLibraryBadgeFocus(appId: string, element: HTMLDivElement | null): void {
  if (element === null || returnFocusToApp === undefined) return;
  const matchesApp = returnFocusToApp === appId;
  returnFocusToApp = undefined;
  if (matchesApp) requestDeckySteamGamepadFocusAfterMount(element, 6);
}

export function clearDeckyXeniaLibraryBadgeFocus(): void {
  returnFocusToApp = undefined;
}
