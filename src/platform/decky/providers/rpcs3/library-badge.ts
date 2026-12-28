import { createEmulatorSetupNotice } from "../ac-emulator-setup-notice";
import { nativeSteamText as t, readNativeSteamLocale, type NativeSteamMessage } from "../../native-localization";
import { Navigation } from "@decky/ui";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { DeckyGamePageAchievementBadgePresentation } from "../../decky-game-page-achievement-badge-presentation";
import { buildDeckyNativeSteamAchievementsRoute } from "../../decky-game-page-achievement-route";
import { requestDeckySteamGamepadFocusAfterMount } from "../../decky-steam-gamepad-focus";
import { resolveDeckyRpcs3LibraryBadgePresentation } from "./library-badge-presentation";
import {
  readDeckyRpcs3LibraryProjection,
  readDeckyRpcs3LibraryStatus,
  subscribeDeckyRpcs3LibraryProjection,
} from "./library-projection";
import type { DeckyRpcs3TrophyNotice } from "./native-projection";

interface Rpcs3LibraryBadge {
  readonly presentation: DeckyGamePageAchievementBadgePresentation | undefined;
  readonly ready: boolean;
  readonly notice?: string;
  readonly setupNotice?: string;
}

const trophyNotices: Readonly<Record<DeckyRpcs3TrophyNotice, NativeSteamMessage>> = {
  "needs-initialization": "rpcs3Initialize",
  "needs-collection-initialization": "rpcs3CollectionInitialize",
  "ambiguous-trophy-set": "rpcs3Ambiguous",
  "iso-metadata-unavailable": "rpcs3IsoUnavailable",
};

const loadingPresentation = (): DeckyGamePageAchievementBadgePresentation => ({
  ariaLabel: t("rpcs3Check"),
  variant: "loading",
  statusLabel: t("badgeWait"),
  countLabel: "-- / --",
  progress: 0.18,
});

let returnFocusToApp: string | undefined;

export const renderRpcs3SetupNotice = createEmulatorSetupNotice(useDeckyRpcs3LibraryBadge);

export function useDeckyRpcs3LibraryBadge(appId: string): Rpcs3LibraryBadge | undefined {
  const readSnapshot = useCallback(() => {
    const appIdNumber = Number(appId);
    return readDeckyRpcs3LibraryProjection(appIdNumber) ?? readDeckyRpcs3LibraryStatus(appIdNumber);
  }, [appId]);
  const snapshot = useSyncExternalStore(subscribeDeckyRpcs3LibraryProjection, readSnapshot, () => undefined);
  const locale = readNativeSteamLocale();
  return useMemo(() => {
    if (snapshot === undefined) return undefined;
    if (typeof snapshot !== "string") {
      if ("verifiedEarned" in snapshot) {
        const unknown = snapshot.total - snapshot.verifiedTotal;
        return {
          presentation: undefined,
          ready: false,
          notice: t("rpcs3Incomplete", { earned: snapshot.verifiedEarned, unknown }),
        };
      }
      const presentation = resolveDeckyRpcs3LibraryBadgePresentation(snapshot);
      return { presentation, ready: presentation !== undefined };
    }

    if (snapshot === "pending") return { presentation: loadingPresentation(), ready: false };
    if (snapshot === "unavailable" || snapshot === "ready") return { presentation: undefined, ready: false };
    const message = t(trophyNotices[snapshot]);
    if (snapshot === "needs-initialization" || snapshot === "needs-collection-initialization") {
      return { presentation: undefined, ready: false, setupNotice: message };
    }
    return { presentation: undefined, ready: false, notice: message };
  }, [snapshot, locale]);
}

export function openDeckyRpcs3LibraryTrophies(appId: string): string | undefined {
  const projection = readDeckyRpcs3LibraryProjection(Number(appId));
  if (projection === undefined) return undefined;
  const route = buildDeckyNativeSteamAchievementsRoute(Number(appId));
  returnFocusToApp = appId;
  try {
    Navigation.Navigate(route);
  } catch (error) {
    returnFocusToApp = undefined;
    throw error;
  }
  return route;
}

export function restoreDeckyRpcs3LibraryBadgeFocus(appId: string, element: HTMLDivElement | null): void {
  if (element === null || returnFocusToApp === undefined) return;
  const matchesApp = returnFocusToApp === appId;
  returnFocusToApp = undefined;
  if (matchesApp) requestDeckySteamGamepadFocusAfterMount(element, 6);
}

export function clearDeckyRpcs3LibraryBadgeFocus(): void {
  returnFocusToApp = undefined;
}
