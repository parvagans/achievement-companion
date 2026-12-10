import { routerHook } from "@decky/api";
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import type { NavigationPort, NavigationTarget } from "@core/platform";
import {
  Navigation as DeckyNavigation,
  QuickAccessTab,
  useParams,
} from "@decky/ui";
import { DeckyFullScreenProfilePage } from "./decky-full-screen-profile-page";
import { openDeckyAchievementDetailModal } from "./decky-achievement-detail-modal";
import { DeckyFullScreenAchievementHistoryPage } from "./decky-full-screen-achievement-history-page";
import { setDeckyCompactNavigation } from "./decky-compact-navigation";
import { openDeckyNativeProviderSettingsModal, type SettingsProvider } from "./decky-native-provider-settings-modal";
import { openDeckyPluginSettingsModal } from "./decky-plugin-settings-modal";
import {
  DeckyFullScreenFooterOverlay,
  RETROACHIEVEMENTS_PROFILE_FOOTER_NAVIGATION_ITEMS,
  STEAM_PROFILE_FOOTER_NAVIGATION_ITEMS,
} from "./decky-full-screen-footer-overlay";
import { DeckyFullScreenTerminalBackBridge } from "./decky-full-screen-terminal-back";
import {
  beginDeckyCompactOriginFullScreenSession,
  clearDeckyFullScreenSession,
  consumeDeckyCompactOriginFullScreenSession,
  isDeckyCompactOriginFullScreenSessionRoot,
  type DeckyFullScreenSessionRoot,
} from "./decky-full-screen-session";
import { createDeckyFullScreenTerminalReturn } from "./decky-full-screen-terminal-return";
import { dispatchDeckyScrollReset } from "./decky-scroll-viewport";
import { resetSteamGameSectionPageStates } from "./decky-steam-game-section-state";
import {
  beginDeckyProviderFullScreenDataSession,
  endDeckyProviderFullScreenDataSession,
  getDeckyProviderFullScreenDataSessionRevision,
  subscribeDeckyProviderFullScreenDataSession,
} from "./decky-app-services";
import { STEAM_PROVIDER_ID } from "./providers/steam";
import { resetDeckyActivityPageState } from "./decky-steam-full-screen-activity-state";
import { resetDeckyGamesPageState } from "./decky-steam-full-screen-games-state";
import { jumpDeckySteamProfileTabToTop } from "./decky-steam-profile-jump-top";
import { requestDeckySteamCompactFocusRestore } from "./decky-steam-compact-focus-state";
import type { CompletionProgressSelectionFilter } from "./decky-completion-progress-summary-card-data";
import {
  getAdjacentProviderFullScreenSessionTab,
  getProviderFullScreenSessionTabs,
  type ProviderFullScreenSessionTab,
} from "./decky-steam-full-screen-session-navigation";
import { RETROACHIEVEMENTS_PROVIDER_ID } from "../../providers/retroachievements";
import { DeckyFocusStyles } from "./decky-focus-styles";
import { createDeckyRouteRegistration } from "./decky-route-registration";
import {
  buildDeckyFullScreenAchievementHistoryRoute,
  buildDeckyFullScreenAchievementRoute,
  buildDeckyFullScreenGameRoute,
  buildDeckyFullScreenProfileRoute,
  DECKY_FULL_SCREEN_ROUTE_PATTERNS,
} from "./decky-routes";

interface FullScreenGameRouteParams {
  readonly providerId?: string;
  readonly gameId?: string;
}

interface FullScreenAchievementRouteParams {
  readonly providerId?: string;
  readonly gameId?: string;
  readonly achievementId?: string;
}

interface FullScreenAchievementHistoryRouteParams {
  readonly providerId?: string;
}

interface FullScreenProfileRouteParams {
  readonly providerId?: string;
}

interface FullScreenCompletionProgressRouteParams {
  readonly providerId?: string;
}

interface FullScreenProviderSettingsRouteParams {
  readonly providerId?: string;
}

let activeProviderFullScreenSessionId: string | undefined;
let providerFullScreenSessionTab: ProviderFullScreenSessionTab = "profile";
const providerFullScreenSessionListeners = new Set<() => void>();

function resetDeckyProviderFullScreenSessionState(providerId: string): void {
  providerFullScreenSessionTab = "profile";
  resetDeckyActivityPageState(providerId);
  resetDeckyGamesPageState(providerId);
  resetSteamGameSectionPageStates();
}

const deckyFullScreenTerminalReturn = createDeckyFullScreenTerminalReturn({
  consumeSession: consumeDeckyCompactOriginFullScreenSession,
  clearSession: clearDeckyFullScreenSession,
  navigateBack: () => DeckyNavigation.NavigateBack(),
  openDeckyQuickAccessMenu: () => {
    DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
    requestDeckySteamCompactFocusRestore();
  },
  schedule: (callback, delayMs) => setTimeout(callback, delayMs),
  cancel: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
});

function setProviderFullScreenSessionTab(tab: ProviderFullScreenSessionTab): void {
  if (providerFullScreenSessionTab === tab) {
    return;
  }

  providerFullScreenSessionTab = tab;
  for (const listener of providerFullScreenSessionListeners) {
    listener();
  }
}

function subscribeToProviderFullScreenSession(listener: () => void): () => void {
  providerFullScreenSessionListeners.add(listener);
  return () => providerFullScreenSessionListeners.delete(listener);
}

function getProviderSessionTabForNavigationTarget(target: NavigationTarget): ProviderFullScreenSessionTab | undefined {
  if (
    target.surface !== "full-screen" ||
    (target.providerId !== STEAM_PROVIDER_ID && target.providerId !== RETROACHIEVEMENTS_PROVIDER_ID)
  ) {
    return undefined;
  }

  switch (target.view) {
    case "profile":
      return "profile";
    case "achievement-history":
      return "activity";
    default:
      return undefined;
  }
}

function getDeckyFullScreenSessionRoot(
  target: NavigationTarget,
): DeckyFullScreenSessionRoot | undefined {
  if (target.surface !== "full-screen") {
    return undefined;
  }

  switch (target.view) {
    case "profile":
      return target.providerId === undefined ? undefined : "profile";
    case "game":
      return target.providerId === undefined || target.gameId === undefined
        ? undefined
        : "game";
    case "achievement-history":
      return target.providerId === undefined
        ? undefined
        : "achievement-history";
    case "completion-progress":
      return target.providerId === undefined
        ? undefined
        : "completion-progress";
    default:
      return undefined;
  }
}

function beginDeckyCompactFullScreenEntry(rootRoute: DeckyFullScreenSessionRoot): void {
  // A newer compact launch supersedes any pending terminal handoff.
  deckyFullScreenTerminalReturn.cancelPendingReopen();
  beginDeckyCompactOriginFullScreenSession(rootRoute);
}

export function openDeckyProviderSettingsFromQam(providerId: SettingsProvider): void {
  openDeckyNativeProviderSettingsModal({ initialProvider: providerId });
}

function openQamSettings(providerId?: string): void {
  if (providerId === STEAM_PROVIDER_ID || providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    openDeckyNativeProviderSettingsModal({ settingsProviders: [providerId] });
  } else if (providerId === "playstation") {
    openDeckyProviderSettingsFromQam(providerId);
  } else {
    openDeckyPluginSettingsModal();
  }
}

export function openDeckyUpdatesFromNotification(): void {
  openDeckyPluginSettingsModal({ initialSection: "updates" });
}

function navigateBackFromFullScreenRoot(rootRoute: DeckyFullScreenSessionRoot): void {
  deckyFullScreenTerminalReturn.handleRootBack(rootRoute);
}

export function clearDeckyCompactOriginFullScreenSession(): void {
  deckyFullScreenTerminalReturn.clear();
}

function buildFullScreenGameRoute(target: NavigationTarget): string | undefined {
  if (
    target.surface !== "full-screen" ||
    target.view !== "game" ||
    target.providerId === undefined ||
    target.gameId === undefined
  ) {
    return undefined;
  }

  return buildDeckyFullScreenGameRoute(target.providerId, target.gameId);
}

function openQamGame(providerId: string, gameId: string): void {
  setDeckyCompactNavigation({ kind: "game", providerId, gameId, gameTitle: gameId });
  DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
}

function openQamAllGames(providerId: string | undefined, initialFilter?: CompletionProgressSelectionFilter, initialPlatform?: string): void {
  if (providerId !== "steam" && providerId !== "retroachievements") return;
  setDeckyCompactNavigation({ kind: "all-games", providerId,
    ...(initialFilter === undefined ? {} : { initialFilter: initialFilter === "subsets" ? "all" : initialFilter }),
    ...(initialPlatform === undefined ? {} : { initialPlatform }),
  });
  DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
}

export function openDeckyFullScreenGameFromLibraryGamePage(
  providerId: string,
  gameId: string,
): string | undefined {
  const route = buildFullScreenGameRoute({
    view: "game",
    surface: "full-screen",
    providerId,
    gameId,
  });
  if (route !== undefined) {
    // A Steam Game Page launch did not originate in AC's compact panel.
    clearDeckyCompactOriginFullScreenSession();
    openQamGame(providerId, gameId);
  }

  return route;
}

function buildFullScreenAchievementRoute(target: NavigationTarget): string | undefined {
  if (
    target.surface !== "full-screen" ||
    target.view !== "achievement" ||
    target.providerId === undefined ||
    target.gameId === undefined ||
    target.achievementId === undefined
  ) {
    return undefined;
  }

  return buildDeckyFullScreenAchievementRoute(
    target.providerId,
    target.gameId,
    target.achievementId,
  );
}

function navigateToFullScreenAchievement(
  providerId: string,
  gameId: string,
  achievementId: string,
): void {
  openDeckyAchievementDetailModal({ providerId, gameId, achievementId });
}

function buildFullScreenProfileRoute(target: NavigationTarget): string | undefined {
  if (
    target.surface !== "full-screen" ||
    target.view !== "profile" ||
    target.providerId === undefined
  ) {
    return undefined;
  }

  return buildDeckyFullScreenProfileRoute(target.providerId);
}

function buildFullScreenAchievementHistoryRoute(target: NavigationTarget): string | undefined {
  if (
    target.surface !== "full-screen" ||
    target.view !== "achievement-history" ||
    target.providerId === undefined
  ) {
    return undefined;
  }

  return buildDeckyFullScreenAchievementHistoryRoute(target.providerId);
}

function DeckyFullScreenGameRoute(): null {
  const params = useParams<FullScreenGameRouteParams>();
  useEffect(() => {
    DeckyNavigation.NavigateBack();
    if (params.providerId !== undefined && params.gameId !== undefined) openQamGame(params.providerId, params.gameId);
  }, [params.providerId, params.gameId]);
  return null;
}

function DeckyFullScreenAchievementRoute(): null {
  const params = useParams<FullScreenAchievementRouteParams>();
  const openedRouteRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (params.providerId === undefined || params.gameId === undefined || params.achievementId === undefined) {
      return;
    }

    const route = buildDeckyFullScreenAchievementRoute(params.providerId, params.gameId, params.achievementId);
    if (openedRouteRef.current === route) {
      return;
    }
    openedRouteRef.current = route;
    let active = true;
    openDeckyAchievementDetailModal({
      providerId: params.providerId,
      gameId: params.gameId,
      achievementId: params.achievementId,
      onClose: () => {
        if (!active) return;
        DeckyNavigation.NavigateBack();
        openQamGame(params.providerId!, params.gameId!);
      },
    });
    return () => { active = false; };
  }, [params.achievementId, params.gameId, params.providerId]);

  return null;
}

function DeckyFullScreenAchievementHistoryRoute(): JSX.Element {
  const params = useParams<FullScreenAchievementHistoryRouteParams>();
  const returnFromAchievementHistory = (): void => {
    navigateBackFromFullScreenRoot("achievement-history");
  };

  return (
    <>
      <DeckyFocusStyles />
      {isDeckyCompactOriginFullScreenSessionRoot("achievement-history")
        ? <DeckyFullScreenTerminalBackBridge onBack={returnFromAchievementHistory} />
        : null}
      <DeckyFullScreenAchievementHistoryPage
        providerId={params.providerId}
        onBack={returnFromAchievementHistory}
        onOpenProfile={() => {
          if (params.providerId !== undefined) DeckyNavigation.Navigate(buildDeckyFullScreenProfileRoute(params.providerId));
        }}
        onOpenGames={() => openQamAllGames(params.providerId)}
        onOpenSettings={() => openQamSettings(params.providerId)}
        onOpenAchievementDetail={(gameId, achievementId) => {
          if (params.providerId !== undefined) {
            navigateToFullScreenAchievement(params.providerId, gameId, achievementId);
          }
        }}
      />
    </>
  );
}

/**
 * The full-screen provider session owns Profile and Activity.
 * Game, collection, and settings links open their Quick Access destinations.
 */
function DeckyProviderFullScreenSession({
  providerId,
  onBack,
}: {
  readonly providerId: string | undefined;
  readonly onBack: () => void;
}): JSX.Element {
  const providerTabs: readonly ProviderFullScreenSessionTab[] = getProviderFullScreenSessionTabs(providerId)
    .filter(tab => tab === "profile" || tab === "activity");
  const [activeTab, setActiveTab] = useState<ProviderFullScreenSessionTab>(() =>
    providerTabs.includes(providerFullScreenSessionTab) ? providerFullScreenSessionTab : "profile"
  );
  const dataSessionRevision = useSyncExternalStore(
    subscribeDeckyProviderFullScreenDataSession,
    getDeckyProviderFullScreenDataSessionRevision,
    getDeckyProviderFullScreenDataSessionRevision,
  );

  useEffect(() => {
    activeProviderFullScreenSessionId = providerId;
    const unsubscribe = subscribeToProviderFullScreenSession(() => {
      setActiveTab(providerTabs.includes(providerFullScreenSessionTab) ? providerFullScreenSessionTab : "profile");
    });

    return () => {
      unsubscribe();
      if (activeProviderFullScreenSessionId === providerId) {
        activeProviderFullScreenSessionId = undefined;
      }
    };
  }, [providerId]);

  const selectTab = (tab: ProviderFullScreenSessionTab): void => {
    if (!providerTabs.includes(tab)) return;
    setProviderFullScreenSessionTab(tab);
    setActiveTab(tab);
  };

  const openGames = (initialFilter?: CompletionProgressSelectionFilter): void => {
    openQamAllGames(providerId, initialFilter);
  };

  const openSystemGames = (system: { readonly systemId: string; readonly title: string }): void => {
    if (providerId !== RETROACHIEVEMENTS_PROVIDER_ID) return;
    openQamAllGames(providerId, undefined, system.systemId);
  };

  const exitSession = (): void => {
    if (providerId !== undefined) {
      endDeckyProviderFullScreenDataSession(providerId);
      resetDeckyProviderFullScreenSessionState(providerId);
    }
    onBack();
  };

  return (
    <>
      <DeckyFocusStyles />
      {activeTab === "profile" ?
        <DeckyFullScreenProfilePage
          key={`${providerId ?? "missing"}-profile-${dataSessionRevision}`}
          providerId={providerId}
          isActive={activeTab === "profile"}
          showSteamProfileFooter={false}
          onBack={exitSession}
          onOpenAchievementHistory={() => selectTab("activity")}
          onOpenAchievementDetail={(profileProviderId, gameId, achievementId) => {
            navigateToFullScreenAchievement(profileProviderId, gameId, achievementId);
          }}
          onOpenSettings={() => openQamSettings(providerId)}
          onOpenExternalUrl={(url) => DeckyNavigation.NavigateToExternalWeb(url)}
          onOpenCompletionProgress={(_profileProviderId, initialFilter) => openGames(initialFilter)}
          onOpenSystem={openSystemGames}
          onOpenGameDetail={(profileProviderId, gameId) => {
            openQamGame(profileProviderId, gameId);
          }}
        />
      : null}
      {activeTab === "activity" ?
        <DeckyFullScreenAchievementHistoryPage
          key={`${providerId ?? "missing"}-activity-${dataSessionRevision}`}
          providerId={providerId}
          isActive={activeTab === "activity"}
          showSteamProfileFooter={false}
          onBack={exitSession}
          onOpenGames={() => openGames()}
          onOpenProfile={() => selectTab("profile")}
          onOpenSettings={() => openQamSettings(providerId)}
          onOpenAchievementDetail={(gameId, achievementId) => {
            if (providerId !== undefined) {
              navigateToFullScreenAchievement(providerId, gameId, achievementId);
            }
          }}
        />
      : null}
      <DeckyFullScreenFooterOverlay
        activeNavigationItemId={activeTab}
        ariaLabel={`${providerId === RETROACHIEVEMENTS_PROVIDER_ID ? "RetroAchievements" : "Steam"} profile navigation`}
        navigationItems={(providerId === RETROACHIEVEMENTS_PROVIDER_ID
          ? RETROACHIEVEMENTS_PROFILE_FOOTER_NAVIGATION_ITEMS
          : STEAM_PROFILE_FOOTER_NAVIGATION_ITEMS).filter(item => item.id === "profile" || item.id === "activity")}
        {...(activeTab === "activity"
          ? {
              secondaryActionLabel: "Top",
              onSecondaryAction: (document: Document) => { jumpDeckySteamProfileTabToTop(document, activeTab); },
            }
          : {})}
        onPreviousNavigationItem={() => {
          selectTab(getAdjacentProviderFullScreenSessionTab(providerTabs, activeTab, "previous"));
        }}
        onNextNavigationItem={() => {
          selectTab(getAdjacentProviderFullScreenSessionTab(providerTabs, activeTab, "next"));
        }}
      />
    </>
  );
}

function DeckyFullScreenProfileRoute(): JSX.Element {
  const params = useParams<FullScreenProfileRouteParams>();
  const providerId = params.providerId;
  const returnFromProfile = (): void => {
    if (providerId === STEAM_PROVIDER_ID) {
      dispatchDeckyScrollReset("dashboard");
    }

    navigateBackFromFullScreenRoot("profile");
  };
  const terminalBackBridge = isDeckyCompactOriginFullScreenSessionRoot("profile")
    ? <DeckyFullScreenTerminalBackBridge onBack={returnFromProfile} />
    : null;

  if (providerId === STEAM_PROVIDER_ID || providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
    return (
      <>
        {terminalBackBridge}
        <DeckyProviderFullScreenSession providerId={providerId} onBack={returnFromProfile} />
      </>
    );
  }

  return (
    <>
      {terminalBackBridge}
      <DeckyFullScreenProfilePage
      providerId={providerId}
      onBack={returnFromProfile}
      onOpenAchievementHistory={(profileProviderId) => {
        DeckyNavigation.Navigate(
          buildDeckyFullScreenAchievementHistoryRoute(profileProviderId),
        );
      }}
      onOpenAchievementDetail={(profileProviderId, gameId, achievementId) => {
        navigateToFullScreenAchievement(profileProviderId, gameId, achievementId);
      }}
      onOpenSettings={() => openQamSettings(providerId)}
      onOpenExternalUrl={(url) => {
        DeckyNavigation.NavigateToExternalWeb(url);
      }}
      onOpenCompletionProgress={(profileProviderId, initialFilter) => {
        openQamAllGames(profileProviderId, initialFilter);
      }}
      onOpenGameDetail={(profileProviderId, gameId) => {
        openQamGame(profileProviderId, gameId);
      }}
      />
    </>
  );
}

function DeckyFullScreenCompletionProgressRoute(): null {
  const params = useParams<FullScreenCompletionProgressRouteParams>();
  useEffect(() => {
    DeckyNavigation.NavigateBack();
    openQamAllGames(params.providerId);
  }, [params.providerId]);
  return null;
}

function DeckyLegacySettingsRoute(): null {
  useEffect(() => {
    DeckyNavigation.NavigateBack();
    openDeckyPluginSettingsModal();
  }, []);
  return null;
}

function DeckyLegacyProviderSettingsRoute(): null {
  const { providerId } = useParams<FullScreenProviderSettingsRouteParams>();
  useEffect(() => {
    DeckyNavigation.NavigateBack();
    if (providerId === "steam" || providerId === "retroachievements" || providerId === "playstation") {
      openDeckyProviderSettingsFromQam(providerId);
    } else {
      openDeckyPluginSettingsModal();
    }
  }, [providerId]);
  return null;
}

function withFullScreenViewportDiagnostics(Route: ComponentType, section: string): ComponentType {
  if (!DECKY_VIEWPORT_DIAGNOSTICS) return Route;
  return function ViewportDiagnosticRoute() {
    return <><Route /><DeckyViewportReadout surface="full-screen" section={section} /></>;
  };
}

const fullScreenRouteRegistration = createDeckyRouteRegistration(routerHook, [
  { path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.profile, component: withFullScreenViewportDiagnostics(DeckyFullScreenProfileRoute, "Profile") },
  { path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.game, component: withFullScreenViewportDiagnostics(DeckyFullScreenGameRoute, "Game") },
  { path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.achievement, component: withFullScreenViewportDiagnostics(DeckyFullScreenAchievementRoute, "Achievement") },
  {
    path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.achievementHistory,
    component: withFullScreenViewportDiagnostics(DeckyFullScreenAchievementHistoryRoute, "Achievement History"),
  },
  {
    path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.completionProgress,
    component: withFullScreenViewportDiagnostics(DeckyFullScreenCompletionProgressRoute, "Completion"),
  },
  { path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.settings, component: DeckyLegacySettingsRoute },
  {
    path: DECKY_FULL_SCREEN_ROUTE_PATTERNS.providerSettings,
    component: DeckyLegacyProviderSettingsRoute,
  },
]);

export function registerDeckyFullScreenRoutes(): () => void {
  fullScreenRouteRegistration.register();
  return fullScreenRouteRegistration.unregister;
}

export function createDeckyNavigationPort(): NavigationPort {
  return {
    go(target) {
      if (target.view === "settings") {
        openQamSettings(target.providerId);
        return;
      }
      if (target.view === "game" && target.providerId !== undefined && target.gameId !== undefined) {
        openQamGame(target.providerId, target.gameId);
        return;
      }
      if (target.view === "completion-progress" && (target.providerId === "steam" || target.providerId === "retroachievements")) {
        openQamAllGames(target.providerId);
        return;
      }
      if (target.surface === "full-screen") {
        if (buildFullScreenAchievementRoute(target) !== undefined) {
          // An achievement opened from QAM keeps that panel as its modal backdrop.
          navigateToFullScreenAchievement(target.providerId!, target.gameId!, target.achievementId!);
          return;
        }

        const providerSessionTab = getProviderSessionTabForNavigationTarget(target);
        if (
          providerSessionTab !== undefined &&
          target.providerId !== undefined &&
          activeProviderFullScreenSessionId === target.providerId
        ) {
          // Compact-panel Profile actions must reveal the existing visit rather
          // than push another full-screen route or restart its refresh session.
          setProviderFullScreenSessionTab(providerSessionTab);
          DeckyNavigation.CloseSideMenus();
          return;
        }

        if (target.providerId === STEAM_PROVIDER_ID || target.providerId === RETROACHIEVEMENTS_PROVIDER_ID) {
          // The prior route tree has fully unmounted by the time a new visit is
          // launched, so stale cleanup cannot repopulate these session stores.
          resetDeckyProviderFullScreenSessionState(target.providerId);
          beginDeckyProviderFullScreenDataSession(target.providerId);
        }

        if (providerSessionTab !== undefined && target.providerId !== undefined) {
          setProviderFullScreenSessionTab(providerSessionTab);
          const profileRoute = buildFullScreenProfileRoute({
            view: "profile",
            surface: "full-screen",
            providerId: target.providerId,
          });
          if (profileRoute !== undefined) {
            // Provider compact tabs share the profile route/session. The
            // origin remains that root profile, not an in-session footer tab.
            beginDeckyCompactFullScreenEntry("profile");
            DeckyNavigation.Navigate(profileRoute);
            DeckyNavigation.CloseSideMenus();
          }
          return;
        }

        const achievementHistoryRoute = buildFullScreenAchievementHistoryRoute(target);
        if (achievementHistoryRoute !== undefined) {
          const sessionRoot = getDeckyFullScreenSessionRoot(target);
          if (sessionRoot !== undefined) {
            beginDeckyCompactFullScreenEntry(sessionRoot);
          }
          DeckyNavigation.Navigate(achievementHistoryRoute);
          DeckyNavigation.CloseSideMenus();
          return;
        }

        const profileRoute = buildFullScreenProfileRoute(target);
        if (profileRoute !== undefined) {
          const sessionRoot = getDeckyFullScreenSessionRoot(target);
          if (sessionRoot !== undefined) {
            beginDeckyCompactFullScreenEntry(sessionRoot);
          }
          DeckyNavigation.Navigate(profileRoute);
          DeckyNavigation.CloseSideMenus();
          return;
        }

        return;
      }

      DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
    },
    back() {
      DeckyNavigation.NavigateBack();
    },
  };
}
