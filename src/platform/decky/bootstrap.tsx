import { AcCloudInvitation } from "./ac-cloud-invitation";
import { HistoryNotice } from "./ac-history-view";
import { AcCloudControls } from "./ac-cloud-controls";
import { subscribeMilestones, unreadMilestones } from "./decky-milestones";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefCallback,
} from "react";
import {
  Focusable,
  Navigation as DeckyNavigation,
  QuickAccessTab,
  useQuickAccessVisible,
  NavEntryPositionPreferences,
  PanelSection,
  PanelSectionRow,
} from "@decky/ui";
import {
  ACHIEVEMENT_CLIPS_AVAILABLE,
  type AchievementCompanionTheme,
  type QamProviderId,
} from "@core/settings";
import type { ResourceState } from "@core/cache";
import type { DashboardSnapshot, GameDetailSnapshot, ProviderId } from "@core/domain";
import type { DashboardRefreshProgressEvent } from "@core/services";
import { PlaceholderState } from "@ui/PlaceholderState";
import { createDeckyNavigationPort } from "./decky-navigation";
import { deckyDiagnosticLogger } from "./decky-diagnostic-logger";
import {
  createDeckyPlatform,
  initialDeckyBootstrapState,
  initialDeckyActivityCalendarState,
  initialDeckyAchievementHistoryState,
  initialDeckyGameDetailState,
  initialDeckySteamHuntersProfileState,
  getDeckyAchievementHistoryStateForProviderEntryInitial,
  getDeckySteamHuntersProfileStateForProviderEntryInitial,
  loadDeckyAchievementHistoryStateForProviderEntry,
  loadDeckyDashboardStateForProviderEntry,
  getDeckyDashboardStateForProviderEntryInitial,
  loadDeckyGameDetailState,
  loadDeckySteamHuntersProfileStateForProviderEntry,
  startDeckyProviderProfileDataSession,
  subscribeToDeckyDashboardProgress,
} from "./decky-app-services";
import {
  readDeckyCompactNavigation,
  setDeckyCompactNavigation,
  shouldRequestDeckyCompactDashboardFocusRestore,
  shouldRequestDeckyCompactGameFocusRestore,
  useDeckyCompactNavigation,
  returnFromDeckyCompactDestination,
  type DeckyCompactAchievementDestination,
  type DeckyCompactAchievementListDestination,
  type DeckyCompactGameDestination,
} from "./decky-compact-navigation";
import { readDeckyCompactGameOverviewState } from "./decky-compact-game-overview-state";
import { requestDeckyCompactFocusRestore } from "./decky-compact-focus-restore";
import { DeckyDashboardView } from "./decky-dashboard-view";
import { DeckyCompactLoadingState } from "./decky-compact-loading-state";
import { MilestoneGate, openMilestoneHistory } from "./decky-milestone-stats";
import { MyAcLevel } from "./ac-level";
import { useCommunityViewer } from "./ac-community-access";

import { DeckyQamGame, DeckyQamGameAchievement } from "./decky-qam-game";
import { DeckyQamAllGames, resetDeckyQamAllGamesState } from "./decky-qam-all-games";
import { DeckyQamFailureState, DeckyQamInlineSync, DeckyQamResourceScreen } from "./decky-qam-states";
import { DeckyFocusStyles } from "./decky-focus-styles";
import { shouldRefreshDashboardOnEntry } from "./dashboard-refresh";
import { useRetroAchievementsConnectionState } from "./providers/retroachievements/connection";
import { useSteamConnectionState } from "./providers/steam/connection";
import { readDeckySettings, useDeckySettings } from "./decky-settings";
import { DeckyAchievementClipsButton, DeckyAchievementClipSettings } from "./decky-achievement-clips-menu";
import { nativeSteamText as t } from "./native-localization";
import {
  DeckyCompactPillActionGroup,
  DeckyCompactPillActionItem,
} from "./decky-compact-pill-action-item";
import { dispatchDeckyScrollReset, TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { DeckyCompactAchievementList } from "./decky-compact-achievement-list";
import {
  buildCompactAchievementListModel,
  type CompactAchievementTarget,
} from "./decky-compact-achievement-model";
import { resolveDeckyCompactAchievementResource } from "./decky-compact-achievement-resource";
import {
  claimDeckyCompactRetroAchievementsDashboardRefresh,
  claimDeckyCompactSteamDashboardRefresh,
  clearDeckyCompactSessionResources,
  loadDeckyCompactDashboardState,
  loadDeckyCompactGameState,
  loadDeckyCompactSteamGameState,
  readDeckyCompactDashboardState,
  readDeckyCompactGameState,
  readDeckyCompactSteamGameState,
} from "./decky-compact-session-resources";
import {
  clearDeckyCompactAchievementRevealRequest,
  readDeckyCompactAchievementPageState,
  requestDeckyCompactAchievementReveal,
  resetDeckyCompactAchievementPageState,
} from "./decky-compact-achievement-page-state";
import {
  getDeckyProviderOptions,
  useDeckyProviderConfig,
  useDeckyProviderConfigs,
} from "./providers";
import {
  STEAM_PROVIDER_ID,
  type SteamProviderConfig,
  createDeckySteamLibraryScanDependencies,
  buildDeckySteamCompletionProgressSnapshotFromSummary,
  runAndCacheDeckySteamLibraryAchievementScan,
  useDeckySteamLibraryAchievementScanSummary,
} from "./providers/steam";
import { resolveProviderDashboardPreferences } from "@core/provider-dashboard-preferences";
import { readDeckyGamepadNavigationTrees } from "./decky-gamepad-navigation";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readDeckySteamCompactFocusScrollTop } from "./decky-steam-compact-focus-state";
import { readDeckyRetroAchievementsCompactFocusScrollTop } from "./decky-retroachievements-compact-focus-state";
import {
  createDeckyProviderInitialFocusAttempt,
  requestDeckyProviderInitialFocus,
  shouldRequestDeckyProviderInitialFocus,
} from "./decky-provider-initial-focus";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { DeckyNativeProviderMenuPage } from "./decky-native-provider-menu-page";
import { DeckyQamMenuDivider, DeckyQamProviderGroup, DeckyQamProviderMenuRow, DeckyQamProviderMenuStyles } from "./decky-qam-provider-menu-row";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { PsnPlayStationSymbol } from "./providers/playstation/shortcut-controls";
import { loadPsnAccountStatus, psnNeedsReconnect, readPsnAccount, subscribePsnAccount } from "./providers/playstation/library";
import { loadXboxNetworkAccountStatus, readXboxNetworkAccount, subscribeXboxNetworkAccount } from "./providers/xbox-network/library";
import { XboxNetworkSymbol } from "./providers/xbox-network/ui";
import { DeckyXboxNetworkProfile } from "./providers/xbox-network/profile";
import { DeckyGogProfile, useGogQuickAccessLibrary } from "./providers/gog/profile";
import { DeckyPsnProfile } from "./providers/playstation/profile";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { openDeckyNativeProviderSettingsModal, type SettingsProvider } from "./decky-native-provider-settings-modal";
import { openDeckyLocalEmulatorAchievements } from "./decky-native-steam-achievements";
import type { LocalEmulatorProviderKind } from "../../providers/local-emulators/profile";
import { readDeckyLocalEmulatorProviderState, useDeckyLocalEmulatorProvider } from "./providers/xenia/provider-state";
import { DeckyLocalEmulatorProviderOverview, localEmulatorProviderPresentation } from "./providers/xenia/provider-views";
import { AcAddGameSetting } from "./ac-add-game";
import { AcEmulatorUpdatesSetting } from "./ac-emulator-updates";
import { openDeckyPluginSettingsModal } from "./decky-plugin-settings-modal";
import { achievementCompanionThemeUsesDarkText } from "./decky-theme-palette";
import githubInvertocatBlackUrl from "./assets/brand/github-invertocat-black.svg";
import githubInvertocatWhiteUrl from "./assets/brand/github-invertocat-white.svg";
import kofiSymbolUrl from "./assets/brand/kofi-symbol.svg";
import gogLogoUrl from "./assets/achievement-badge/gog.svg";
import rpcs3ProviderIcon from "./assets/provider-icons/rpcs3.svg";
import shadps4ProviderIcon from "./assets/provider-icons/shadps4.svg";
import xeniaProviderIcon from "./assets/provider-icons/xenia.png";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyQamAchievementHistory, resetDeckyQamAchievementHistory } from "./decky-qam-achievement-history";

const localEmulatorProviderMenuIcons = {
  rpcs3: rpcs3ProviderIcon,
  shadps4: shadps4ProviderIcon,
  xenia: xeniaProviderIcon,
} satisfies Record<LocalEmulatorProviderKind, string>;

interface SteamLibraryScanActionState {
  readonly status: "idle" | "scanning" | "success" | "error";
  readonly message?: string;
}

const ACHIEVEMENT_COMPANION_GITHUB_URL = "https://github.com/parvagans/achievement-companion";
const ACHIEVEMENT_COMPANION_KOFI_URL = "https://ko-fi.com/parvagans";

function openDeckyLatestRelease(): void {
  DeckyNavigation.NavigateToExternalWeb(`${ACHIEVEMENT_COMPANION_GITHUB_URL}/releases/latest`);
}

function openDeckyIssueTracker(): void {
  DeckyNavigation.NavigateToExternalWeb(`${ACHIEVEMENT_COMPANION_GITHUB_URL}/issues`);
}

function getChooserActionRowStyle(): CSSProperties {
  return {
    display: "flex",
    justifyContent: "center",
    width: "100%",
    minWidth: 0,
  };
}

function getChooserPillGroupStyle(): CSSProperties {
  return {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    width: "fit-content",
    maxWidth: "100%",
    marginInline: "auto",
    gap: "8px 10px",
  };
}

function QamSettingsMenuIcon(): JSX.Element {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 3h4l.6 2.4 2 .9 2.2-1.2 2 3.5-1.7 1.8v2.3l1.7 1.8-2 3.5-2.2-1.2-2 .9L14 21h-4l-.6-2.4-2-.9-2.2 1.2-2-3.5 1.7-1.8v-2.3L3.2 9.5l2-3.5 2.2 1.2 2-.9Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>;
}

function ProviderLauncherCard({
  providerId,
  iconSrc,
  label,
  ariaLabel,
  onClick,
  onFocused,
  preferredFocus = false,
  native = false,
  elementRef,
}: {
  readonly providerId: ProviderId | LocalEmulatorProviderKind | "playstation" | "settings" | "news";
  readonly iconSrc: string | undefined;
  readonly label: string;
  readonly ariaLabel?: string;
  readonly onClick: () => void;
  readonly onFocused?: () => void;
  readonly preferredFocus?: boolean;
  readonly native?: boolean;
  readonly elementRef?: RefCallback<HTMLElement>;
}): JSX.Element {
  if (native) return <DeckyNativeProviderMenuButton
    label={label} ariaLabel={ariaLabel} iconSrc={iconSrc}
    icon={providerId === "playstation" ? <PsnPlayStationSymbol /> : providerId === "xbox-network" ? <XboxNetworkSymbol /> : undefined}
    preferredFocus={preferredFocus} elementRef={elementRef} onFocused={onFocused} onSelect={onClick}
  />;
  return <DeckyQamProviderMenuRow
    label={label}
    ariaLabel={ariaLabel}
    preferredFocus={preferredFocus}
    elementRef={elementRef}
    onFocused={onFocused}
    onSelect={onClick}
    provider={providerId !== "settings" && providerId !== "news"}
    icon={iconSrc !== undefined ? <img alt="" src={iconSrc} /> : providerId === "news" ? (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <rect x="6" y="7" width="6" height="6" rx=".5" />
        <path d="M15 8h3m-3 4h3M6 17h12" />
      </svg>
    ) : providerId === "playstation" ? <PsnPlayStationSymbol /> : providerId === "xbox-network" ? <XboxNetworkSymbol /> : <QamSettingsMenuIcon />}
  />;
}

function QamSupportActions({ theme }: { readonly theme: AchievementCompanionTheme }): JSX.Element {
  const githubIconUrl = achievementCompanionThemeUsesDarkText(theme)
    ? githubInvertocatBlackUrl
    : githubInvertocatWhiteUrl;
  return <>
    <DeckyQamProviderMenuRow link label={t("qamStarGitHub")} icon={<img alt="" src={githubIconUrl} />}
      onSelect={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_GITHUB_URL)} />
    <DeckyQamProviderMenuRow link label={t("qamSupportKoFi")} icon={<img alt="" src={kofiSymbolUrl} />}
      onSelect={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_KOFI_URL)} />
    <DeckyQamProviderMenuRow link label={t("qamReportIssue")} icon={<DeckyQamDesignIcon name="triangle-alert" />} onSelect={openDeckyIssueTracker} />
    <div style={{ padding: "4px 10px", fontSize: 13, overflowWrap: "anywhere" }}>{t("qamSupportContact")}</div>
  </>;
}

function formatSteamLibraryScanUpdatedLabel(scannedAt: string | undefined): string | undefined {
  if (scannedAt === undefined) {
    return undefined;
  }

  const parsed = Date.parse(scannedAt);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  const elapsedMs = Date.now() - parsed;
  const absoluteMs = Math.abs(elapsedMs);
  const formatter = new Intl.RelativeTimeFormat(undefined, {
    numeric: "auto",
  });

  if (absoluteMs < 60_000) {
    const value = Math.max(1, Math.round(absoluteMs / 1000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "second");
  }

  if (absoluteMs < 3_600_000) {
    const value = Math.max(1, Math.round(absoluteMs / 60_000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "minute");
  }

  if (absoluteMs < 86_400_000) {
    const value = Math.max(1, Math.round(absoluteMs / 3_600_000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "hour");
  }

  const value = Math.max(1, Math.round(absoluteMs / 86_400_000));
  return formatter.format(elapsedMs >= 0 ? -value : value, "day");
}

const platform = createDeckyPlatform(createDeckyNavigationPort());
let lastDeckyDashboardSettingsSignature: string | undefined;

function loadGameDetailState(providerId: ProviderId, gameId: string): Promise<ResourceState<GameDetailSnapshot>> {
  return loadDeckyGameDetailState(providerId, gameId, { entryPoint: "qam-game" });
}

function isRenderableDashboardState(
  state: ResourceState<DashboardSnapshot>,
): state is ResourceState<DashboardSnapshot> & { readonly data: DashboardSnapshot } {
  return (state.status === "success" || state.status === "stale") && state.data !== undefined;
}

function isRenderableGameDetailState(
  state: ResourceState<GameDetailSnapshot>,
): state is ResourceState<GameDetailSnapshot> & { readonly data: GameDetailSnapshot } {
  return (state.status === "success" || state.status === "stale") && state.data !== undefined;
}

function openQamAccount(provider: "steam" | "retroachievements", target: HTMLDivElement): void {
  openDeckyNativeProviderSettingsModal({
    initialProvider: provider,
    onClose: () => requestDeckySteamGamepadFocusAfterMount(target),
  });
}

function DashboardScreen({
  providerId,
  onOpenGameDetail,
  onOpenGameAchievements,
  onOpenAchievementDetail,
  onOpenAchievementHistory,
  onOpenCompletionProgress,
  onBackToProviders,
  onOpenSettings,
  isShowingSteamCompactSettings,
  isShowingRetroAchievementsCompactSettings,
  onCloseSteamCompactSettings,
  onCloseRetroAchievementsCompactSettings,
}: {
  readonly providerId: ProviderId;
  readonly onOpenGameDetail: (providerId: ProviderId, gameId: string, gameTitle: string) => void;
  readonly onOpenGameAchievements: (providerId: ProviderId, gameId: string, gameTitle: string, achievementId?: string) => void;
  readonly onOpenAchievementDetail: (target: CompactAchievementTarget) => void;
  readonly onOpenAchievementHistory: (providerId: string) => void;
  readonly onOpenCompletionProgress: (providerId: string) => void;
  readonly onBackToProviders: () => void;
  readonly onOpenSettings: () => void;
  readonly isShowingSteamCompactSettings: boolean;
  readonly isShowingRetroAchievementsCompactSettings: boolean;
  readonly onCloseSteamCompactSettings: () => void;
  readonly onCloseRetroAchievementsCompactSettings: () => void;
}): JSX.Element {
  const settings = useDeckySettings();
  const qamHome = settings.theme !== "ac-steam-decky" && (providerId === "steam" || providerId === "retroachievements");
  const providerName = providerId === "steam" ? "Steam" : "RetroAchievements";
  const providerConfig = useDeckyProviderConfig(providerId);
  const qamVisible = useQuickAccessVisible();
  const retroAchievementsConnectionState = useRetroAchievementsConnectionState();
  const steamConnectionState = useSteamConnectionState();
  const [dashboardRefreshNonce, setDashboardRefreshNonce] = useState(0);
  const [dashboardProgress, setDashboardProgress] = useState<number>();
  useEffect(() => {
    if (!qamHome) return;
    const finished = new Set<DashboardRefreshProgressEvent["stepId"]>();
    setDashboardProgress(undefined);
    return subscribeToDeckyDashboardProgress(providerId, ({ stepId, status }) => {
      if (status === "complete") finished.add(stepId);
      setDashboardProgress(finished.size);
    });
  }, [providerId, qamHome, dashboardRefreshNonce]);
  const progress = dashboardProgress === undefined ? undefined : { count: dashboardProgress, total: 4 };
  const [steamLibraryScanState, setSteamLibraryScanState] = useState<SteamLibraryScanActionState>({
    status: "idle",
  });
  // Keep the existing fresh-account check when entering Steam from Quick Access.
  // The custom Home can render cached profile data while the check finishes.
  const initialProviderRefresh = useRef<boolean | undefined>(undefined);
  if (initialProviderRefresh.current === undefined) {
    initialProviderRefresh.current = providerId === STEAM_PROVIDER_ID
      ? claimDeckyCompactSteamDashboardRefresh()
      : providerId === "retroachievements"
        ? claimDeckyCompactRetroAchievementsDashboardRefresh()
        : false;
  }
  const dashboardForceRefreshNextLoad = useRef(initialProviderRefresh.current);
  const activityCalendarForceRefreshNextLoad = useRef(initialProviderRefresh.current);
  const dashboardPreferences = useMemo(
    () => resolveProviderDashboardPreferences(providerConfig, settings),
    [providerConfig, settings],
  );
  const steamLibraryAchievementScanSummary = useDeckySteamLibraryAchievementScanSummary(providerId);
  // Count settings are presentation slices over a maximum-size dashboard snapshot.
  const dashboardSettingsSignature = providerId;
  const requestDashboardReload = useCallback((forceRefresh: boolean) => {
    if (forceRefresh) {
      dashboardForceRefreshNextLoad.current = true;
      activityCalendarForceRefreshNextLoad.current = true;
    }

    setDashboardRefreshNonce((value) => value + 1);
  }, []);
  // Decky can keep the provider mounted while the Quick Access overlay is closed.
  const wasQamVisible = useRef(qamVisible);
  useEffect(() => {
    const reopened = qamVisible && !wasQamVisible.current;
    wasQamVisible.current = qamVisible;
    if (reopened && (providerId === STEAM_PROVIDER_ID || providerId === "retroachievements")) requestDashboardReload(true);
  }, [providerId, qamVisible, requestDashboardReload]);
  const requestSteamLibraryScan = useCallback(async () => {
    if (providerId !== STEAM_PROVIDER_ID || providerConfig === undefined || steamLibraryScanState.status === "scanning") {
      return;
    }

    const steamProviderConfig = providerConfig as SteamProviderConfig;
    setSteamLibraryScanState({ status: "scanning" });
    try {
      await runAndCacheDeckySteamLibraryAchievementScan(
        steamProviderConfig,
        createDeckySteamLibraryScanDependencies(),
      );
      setSteamLibraryScanState({ status: "success" });
    } catch {
      setSteamLibraryScanState({
        status: "error",
        message: "Steam library scan failed. Try again.",
      });
    }
  }, [providerConfig, providerId, steamLibraryScanState.status]);
  const dashboardLoader = useMemo(
    () => () => {
      const forceRefresh = dashboardForceRefreshNextLoad.current;
      dashboardForceRefreshNextLoad.current = false;

      if (forceRefresh) {
        startDeckyProviderProfileDataSession(providerId);
      }

      const loader = () => loadDeckyDashboardStateForProviderEntry(providerId, "qam-entry", forceRefresh);
      return loadDeckyCompactDashboardState(providerId, loader, forceRefresh);
    },
    [dashboardRefreshNonce, providerId],
  );
  const initialDashboardState = readDeckyCompactDashboardState(providerId)
    ?? (providerId === "retroachievements" ? getDeckyDashboardStateForProviderEntryInitial(providerId) : initialDeckyBootstrapState);
  const state = useAsyncResourceState(dashboardLoader, initialDashboardState, qamHome);
  const activityCalendarLoader = useMemo(
    () => () => {
      activityCalendarForceRefreshNextLoad.current = false;
      // RA calendar data is hydrated from verified history during profile entry,
      // then presented atomically with that profile. This hook starts no import.
      return Promise.resolve(initialDeckyActivityCalendarState);
    },
    [dashboardRefreshNonce, providerId],
  );
  const activityCalendarState = useAsyncResourceState(
    activityCalendarLoader,
    providerId === "retroachievements" && initialDashboardState.data?.activityCalendarUnlocks !== undefined
      ? { ...initialDeckyActivityCalendarState, data: initialDashboardState.data.activityCalendarUnlocks }
      : initialDeckyActivityCalendarState,
  );
  const steamActivityLoader = useMemo(
    () => () => providerId === STEAM_PROVIDER_ID
      ? loadDeckyAchievementHistoryStateForProviderEntry(providerId)
      : Promise.resolve(initialDeckyAchievementHistoryState),
    [dashboardRefreshNonce, providerId],
  );
  const steamActivityState = useAsyncResourceState(
    steamActivityLoader,
    providerId === STEAM_PROVIDER_ID
      ? getDeckyAchievementHistoryStateForProviderEntryInitial(providerId)
      : initialDeckyAchievementHistoryState,
  );
  const steamId = providerId === STEAM_PROVIDER_ID
    ? (providerConfig as SteamProviderConfig | undefined)?.steamId64.trim()
    : undefined;
  const steamHuntersPersonalDataEnabled = settings.steamHuntersPersonalDataEnabled;
  const steamHuntersProfileLoader = useMemo(
    () => () => {
      if (!steamHuntersPersonalDataEnabled || steamId === undefined || steamId.length === 0) {
        return Promise.resolve(getDeckySteamHuntersProfileStateForProviderEntryInitial(undefined));
      }

      return loadDeckySteamHuntersProfileStateForProviderEntry(STEAM_PROVIDER_ID);
    },
    [dashboardRefreshNonce, steamId, steamHuntersPersonalDataEnabled],
  );
  const steamHuntersProfileInitialState = providerId === STEAM_PROVIDER_ID
    ? getDeckySteamHuntersProfileStateForProviderEntryInitial(providerId)
    : initialDeckySteamHuntersProfileState;
  const steamHuntersProfileState = useAsyncResourceState(
    steamHuntersProfileLoader,
    steamHuntersProfileInitialState,
  );
  const steamHuntersProfile = steamHuntersPersonalDataEnabled
    && steamHuntersProfileInitialState.status !== "error"
    && steamHuntersProfileState.data?.steamId === steamId
    ? steamHuntersProfileState.data
    : undefined;
  const isSteamCompactProfileLoading =
    providerId === STEAM_PROVIDER_ID &&
    state.status !== "error" &&
    (!isRenderableDashboardState(state) || state.isRefreshing === true ||
      (steamHuntersPersonalDataEnabled && steamId !== undefined && steamId.length > 0 &&
        (steamHuntersProfileInitialState.status === "loading" ||
          steamHuntersProfileState.status === "idle" || steamHuntersProfileState.status === "loading" ||
          steamHuntersProfileState.status === "refreshing" || steamHuntersProfileState.isRefreshing === true)));
  const isRetroAchievementsCompactProfileLoading =
    providerId === "retroachievements" &&
    state.status !== "error" &&
    (!isRenderableDashboardState(state) || state.isRefreshing === true);
  const isCompactProfileLoading = isSteamCompactProfileLoading || isRetroAchievementsCompactProfileLoading;
  const dashboardReentryRefreshKey = `${providerId}:${state.status}:${state.data?.profile.providerId ?? "none"}:${state.error?.kind ?? "none"}:${state.error?.debugMessage ?? "none"}`;
  const lastDashboardReentryRefreshKey = useRef<string | undefined>(undefined);

  useEffect(() => {
    const previousSettingsSignature = lastDeckyDashboardSettingsSignature;
    lastDeckyDashboardSettingsSignature = dashboardSettingsSignature;

    if (previousSettingsSignature === undefined || previousSettingsSignature === dashboardSettingsSignature) {
      return;
    }

    requestDashboardReload(true);
  }, [dashboardSettingsSignature, requestDashboardReload]);

  useEffect(() => {
    if (readDeckyCompactDashboardState(providerId) !== undefined) {
      lastDashboardReentryRefreshKey.current = undefined;
      return;
    }

    if (!shouldRefreshDashboardOnEntry({ providerId, state })) {
      lastDashboardReentryRefreshKey.current = undefined;
      return;
    }

    if (lastDashboardReentryRefreshKey.current === dashboardReentryRefreshKey) {
      return;
    }

    lastDashboardReentryRefreshKey.current = dashboardReentryRefreshKey;
    requestDashboardReload(true);
  }, [dashboardReentryRefreshKey, providerId, requestDashboardReload, state]);

  const visibleState = useMemo(() => {
    if (!isRenderableDashboardState(state)) {
      return state;
    }

    const { data } = state;
    // RetroAchievements applies its mode before the row count in its profile.
    const deferRecentLimit = providerId === "retroachievements";
    return {
      ...state,
      data: {
        ...data,
        recentAchievements: deferRecentLimit ? data.recentAchievements : data.recentAchievements.slice(0, dashboardPreferences.recentAchievementsCount),
        recentUnlocks: deferRecentLimit ? data.recentUnlocks : data.recentUnlocks.slice(0, dashboardPreferences.recentAchievementsCount),
        recentlyPlayedGames: qamHome ? data.recentlyPlayedGames : data.recentlyPlayedGames.slice(0, dashboardPreferences.recentlyPlayedCount),
      },
    };
  }, [dashboardPreferences.recentAchievementsCount, dashboardPreferences.recentlyPlayedCount, providerId, qamHome, state]);
  const steamLibraryScanStatusLabel =
    providerId === STEAM_PROVIDER_ID
      ? steamLibraryScanState.status === "scanning"
        ? "Scanning library… this can take a few minutes"
        : steamLibraryScanState.status === "error"
          ? steamLibraryScanState.message
          : steamLibraryScanState.status === "success"
            ? "Library scan completed just now"
            : steamLibraryAchievementScanSummary !== undefined
              ? `Library scan updated ${formatSteamLibraryScanUpdatedLabel(steamLibraryAchievementScanSummary.scannedAt) ?? "just now"}`
              : "No full-library scan yet"
      : undefined;

  const steamLibraryScanButtonLabel =
    providerId === STEAM_PROVIDER_ID
      ? steamLibraryScanState.status === "scanning"
        ? "Scanning full Steam library…"
        : steamLibraryScanState.status === "success" || steamLibraryScanState.status === "error"
          ? "Scan full Steam library again"
          : steamLibraryAchievementScanSummary !== undefined
            ? "Scan full Steam library again"
            : "Scan full Steam library"
      : undefined;

  const connection = providerId === "steam" ? steamConnectionState.status : retroAchievementsConnectionState.status;
  const accountIssue = connection === "privacy-restricted" ? "privacy"
    : connection === "authentication-required" || connection === "account-invalid" ? "auth" : undefined;
  const retryProfile = (): void => requestDashboardReload(true);
  const notice = qamHome && isRenderableDashboardState(visibleState) ? state.isRefreshing
    ? progress !== undefined || dashboardRefreshNonce > 0
      ? <DeckyQamInlineSync title={t("qamStateSyncing", { provider: providerName })} progress={progress} />
      : undefined
    : state.error !== undefined || accountIssue !== undefined || connection === "temporarily-unavailable"
      ? <DeckyQamFailureState provider={providerName} error={state.error} accountIssue={accountIssue} onSignIn={onOpenSettings} onRetry={retryProfile} cached />
      : undefined
    : undefined;
  return isRenderableDashboardState(visibleState) && (!isCompactProfileLoading || qamHome) ? (
    <DeckyDashboardView
      state={visibleState}
      {...(notice === undefined ? {} : { statusNotice: notice })}
      {...(state.data !== undefined ? { upNextCandidateGames: state.data.recentlyPlayedGames } : {})}
      {...(providerId === STEAM_PROVIDER_ID && state.data !== undefined
        ? {
            steamActivityKnownGames: [
              ...(steamLibraryAchievementScanSummary === undefined
                ? []
                : buildDeckySteamCompletionProgressSnapshotFromSummary(steamLibraryAchievementScanSummary).games),
              ...state.data.recentlyPlayedGames,
            ],
          }
        : {})}
      {...(providerId === STEAM_PROVIDER_ID && steamActivityState.data !== undefined
        ? { steamActivityEntries: steamActivityState.data.entries }
        : {})}
      {...(steamLibraryAchievementScanSummary !== undefined
        ? { steamLibraryAchievementScanSummary }
        : {})}
      onBackToProviders={onBackToProviders}
      onOpenSettings={onOpenSettings}
      isShowingSteamCompactSettings={isShowingSteamCompactSettings}
      onCloseSteamCompactSettings={onCloseSteamCompactSettings}
      isShowingRetroAchievementsCompactSettings={isShowingRetroAchievementsCompactSettings}
      onCloseRetroAchievementsCompactSettings={onCloseRetroAchievementsCompactSettings}
      onRefreshDashboard={() => {
        requestDashboardReload(true);
      }}
      {...(providerId === "retroachievements"
        ? {
            ...((state.data?.activityCalendarUnlocks ?? activityCalendarState.data) !== undefined
              ? { retroAchievementsActivityCalendarUnlocks: state.data?.activityCalendarUnlocks ?? activityCalendarState.data! }
              : {}),
            retroAchievementsConnectionState,
            onUpdateRetroAchievementsCredentials: onOpenSettings,
          }
        : {})}
      {...(providerId === "steam" ? { steamConnectionState, onUpdateSteamCredentials: onOpenSettings } : {})}
      onOpenGameDetail={onOpenGameDetail}
      onOpenGameAchievements={onOpenGameAchievements}
      onOpenAchievementDetail={onOpenAchievementDetail}
      onOpenAchievementHistory={onOpenAchievementHistory}
      onOpenCompletionProgress={onOpenCompletionProgress}
      {...(steamHuntersProfile !== undefined ? { steamHuntersProfile } : {})}
      {...(providerId === STEAM_PROVIDER_ID && steamLibraryScanButtonLabel !== undefined && steamLibraryScanStatusLabel !== undefined
        ? {
            steamLibraryScanAction: {
              label: steamLibraryScanButtonLabel,
              statusLabel: steamLibraryScanStatusLabel,
              disabled: providerConfig === undefined || steamLibraryScanState.status === "scanning",
              onClick: requestSteamLibraryScan,
            },
          }
        : {})}
    />
  ) : qamHome ? (
    <DeckyQamResourceScreen provider={providerName} title={t("qamHomeTitle")} loading="qamStateLoadingHome"
      progress={progress} error={state.status === "error" ? state.error : undefined}
      missing={state.status === "error" && state.error === undefined ? t("qamStateFailed", { provider: providerName }) : undefined}
      accountIssue={state.status === "loading" && dashboardRefreshNonce > 0 ? undefined : accountIssue}
      onRetry={retryProfile} onSignIn={onOpenSettings} onBack={onBackToProviders} />
  ) : providerId === STEAM_PROVIDER_ID ? (
    <DeckyCompactLoadingState
      steamTheme
      description={state.error?.userMessage ?? (steamHuntersPersonalDataEnabled
        ? "Fetching the latest Steam profile and SteamHunters data."
        : "Fetching the latest Steam profile data.")}
      isError={state.status === "error"}
      onCancel={onBackToProviders}
      title={state.status === "error" ? "Steam profile unavailable" : "Loading Steam profile..."}
    />
  ) : providerId === "retroachievements" ? (
    <DeckyCompactLoadingState
      description={state.error?.userMessage ?? "Fetching the latest RetroAchievements profile and unlock activity."}
      isError={state.status === "error"}
      onCancel={onBackToProviders}
      title={state.status === "error" ? "RetroAchievements profile unavailable" : "Loading RetroAchievements profile..."}
    />
  ) : (
    <PlaceholderState
      title="Achievement Companion"
      description="Loading your selected provider dashboard."
      providerId={providerId}
      state={visibleState}
      footer={
        <div style={getChooserActionRowStyle()}>
          <DeckyCompactPillActionGroup style={getChooserPillGroupStyle()}>
            <DeckyCompactPillActionItem
              label="Back"
              ariaLabel="Return to provider chooser"
              onClick={onBackToProviders}
              onCancelButton={onBackToProviders}
            />
            <DeckyCompactPillActionItem
              label="Settings"
              onClick={onOpenSettings}
              onCancelButton={onBackToProviders}
            />
          </DeckyCompactPillActionGroup>
          <span>The compact panel will show your overview, recent achievements, and recently played games when data is ready.</span>
        </div>
      }
    />
  );
}

function GameDetailScreen({
  game,
  onOpenCompactAchievements,
  onOpenLibrary,
  onBackToDashboard,
  onOpenAchievementDetail,
  onRelatedGame,
}: {
  readonly game: DeckyCompactGameDestination;
  readonly onOpenCompactAchievements: (game: DeckyCompactGameDestination, achievementId?: string) => void;
  readonly onOpenLibrary: () => void;
  readonly onBackToDashboard: () => void;
  readonly onOpenAchievementDetail: (achievementId: string, onClose?: () => void) => void;
  readonly onRelatedGame: (game: import("@core/domain").RelatedGameSummary) => void;
}): JSX.Element {
  const qamProvider = game.providerId === "steam" || game.providerId === "retroachievements" ? game.providerId : undefined;
  const providerName = qamProvider === "steam" ? "Steam" : "RetroAchievements";
  const [refresh, setRefresh] = useState(0);
  const retryGame = (): void => setRefresh(value => value + 1);
  const loadSelectedGameDetail = useMemo(
    () => () => refresh > 0
      ? loadDeckyCompactGameState(game.providerId, game.gameId,
        () => loadDeckyGameDetailState(game.providerId, game.gameId, { entryPoint: "qam-game", forceRefresh: true }), true)
      : game.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        game.gameId,
        () => resolveDeckyCompactAchievementResource(game.providerId, game.gameId),
      )
      : loadDeckyCompactGameState(
        game.providerId,
        game.gameId,
        () => loadGameDetailState(game.providerId, game.gameId),
      ),
    [game.gameId, game.providerId, refresh],
  );
  const initialGameDetailState = game.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(game.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(game.providerId, game.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadSelectedGameDetail, initialGameDetailState, qamProvider !== undefined);
  const overviewState = readDeckyCompactGameOverviewState(game.providerId, game.gameId);
  return (
    <TopAlignedScrollViewport
      restoreAfterLayout={overviewState.scrollTop !== undefined && overviewState.scrollTop > 0}
      restoreScrollTop={overviewState.scrollTop}
      scrollKey={`game-detail:${game.providerId}:${game.gameId}`}
    >
      {isRenderableGameDetailState(loader) ? (
        <DeckyQamGame snapshot={loader.data} onBack={onBackToDashboard} onAchievements={() => onOpenCompactAchievements(game)}
          onLibrary={onOpenLibrary} onDetails={onOpenAchievementDetail} onRelatedGame={onRelatedGame}
          statusNotice={refresh > 0 && loader.isRefreshing
            ? <DeckyQamInlineSync title={t("qamStateSyncing", { provider: providerName })} />
            : loader.error === undefined ? undefined
              : <DeckyQamFailureState provider={providerName} error={loader.error} cached onRetry={retryGame}
                onSignIn={qamProvider === undefined ? undefined : target => openQamAccount(qamProvider, target)} />} />
      ) : (
        <DeckyQamResourceScreen provider={providerName} eyebrow={game.gameTitle} title={t("qamGameTitle")} loading="qamStateLoadingGame"
          error={loader.error} missing={loader.status === "error" && loader.error === undefined ? t("qamGamesUnavailable") : undefined}
          onRetry={retryGame} onSignIn={qamProvider === undefined ? undefined : target => openQamAccount(qamProvider, target)} onBack={onBackToDashboard} />
      )}
    </TopAlignedScrollViewport>
  );
}

function CompactAchievementListScreen({
  destination,
  onBack,
  onOpenAchievement,
}: {
  readonly destination: DeckyCompactAchievementListDestination;
  readonly onBack: () => void;
  readonly onOpenAchievement: (achievementId: string) => void;
}): JSX.Element {
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
  const qamProvider = destination.providerId === "steam" || destination.providerId === "retroachievements" ? destination.providerId : undefined;
  const providerName = qamProvider === "steam" ? "Steam" : "RetroAchievements";
  const [revision, retry] = useState(0);
  const loadAchievementList = useMemo(
    () => () => revision > 0
      ? loadDeckyCompactGameState(destination.providerId, destination.gameId,
        () => loadDeckyGameDetailState(destination.providerId, destination.gameId, { entryPoint: "qam-game", forceRefresh: true }), true)
      : destination.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      )
      : loadDeckyCompactGameState(
        destination.providerId,
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      ),
    [destination.gameId, destination.providerId, revision],
  );
  const initialGameDetailState = destination.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(destination.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(destination.providerId, destination.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadAchievementList, initialGameDetailState, qamProvider !== undefined);
  const model = isRenderableGameDetailState(loader)
    ? buildCompactAchievementListModel(loader.data, achievementMode)
    : undefined;
  const restoredPageState = readDeckyCompactAchievementPageState(
    destination.providerId,
    destination.gameId,
    model?.initialVisibleCount ?? 12,
  );
  const [isScrollRestored, setIsScrollRestored] = useState(false);
  const handleScrollRestoreComplete = useCallback(() => setIsScrollRestored(true), []);
  const handleBack = useCallback(() => {
    clearDeckyCompactAchievementRevealRequest(destination.providerId, destination.gameId);
    onBack();
  }, [destination.gameId, destination.providerId, onBack]);
  const focusRestorationReady = restoredPageState.scrollTop <= 0 || isScrollRestored;

  return (
    <TopAlignedScrollViewport
      onRestoreAfterLayoutComplete={handleScrollRestoreComplete}
      restoreAfterLayout
      restoreScrollTop={restoredPageState.scrollTop}
      scrollKey={`achievement-list:${destination.providerId}:${destination.gameId}`}
    >
      {model !== undefined ? (
        <DeckyCompactAchievementList
          embedded={false}
          focusRestorationReady={focusRestorationReady}
          model={model}
          {...((destination.providerId === "steam" || destination.providerId === "retroachievements") && isRenderableGameDetailState(loader) ? { qamSnapshot: loader.data } : {})}
          onBack={handleBack}
          onOpenAchievement={onOpenAchievement}
          statusNotice={qamProvider === undefined || loader.error === undefined ? undefined
            : <DeckyQamFailureState provider={providerName} error={loader.error} cached onRetry={() => retry(value => value + 1)}
              onSignIn={target => openQamAccount(qamProvider, target)} />}
        />
      ) : qamProvider !== undefined ? (
        <DeckyQamResourceScreen provider={providerName} eyebrow={destination.gameTitle} title={t("achievements")}
          loading="qamStateLoadingAchievements" skeleton error={loader.error}
          missing={loader.status === "error" && loader.error === undefined ? t("qamGamesUnavailable") : undefined}
          onRetry={() => retry(value => value + 1)} onSignIn={target => openQamAccount(qamProvider, target)} onBack={handleBack} />
      ) : (
        <DeckyCompactLoadingState
          steamTheme={destination.providerId === STEAM_PROVIDER_ID}
          description={loader.error?.userMessage ?? (
            destination.providerId === STEAM_PROVIDER_ID
              ? "Fetching Steam achievements and SteamHunters data."
              : "Fetching achievements from RetroAchievements."
          )}
          isError={loader.status === "error"}
          onCancel={handleBack}
          title={loader.status === "error" ? "Achievements unavailable" : `Loading ${destination.gameTitle} achievements...`}
        />
      )}
    </TopAlignedScrollViewport>
  );
}

function CompactAchievementDetailScreen({
  destination,
  onBack,
}: {
  readonly destination: DeckyCompactAchievementDestination;
  readonly onBack: () => void;
}): JSX.Element {
  const qamProvider = destination.providerId === "steam" || destination.providerId === "retroachievements" ? destination.providerId : undefined;
  const providerName = qamProvider === "steam" ? "Steam" : "RetroAchievements";
  const [revision, retry] = useState(0);
  const loadAchievementGameDetail = useMemo(
    () => () => revision > 0
      ? loadDeckyCompactGameState(destination.providerId, destination.gameId,
        () => loadDeckyGameDetailState(destination.providerId, destination.gameId, { entryPoint: "qam-game", forceRefresh: true }), true)
      : destination.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      )
      : loadDeckyCompactGameState(
        destination.providerId,
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      ),
    [destination.gameId, destination.providerId, revision],
  );
  const initialGameDetailState = destination.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(destination.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(destination.providerId, destination.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadAchievementGameDetail, initialGameDetailState, qamProvider !== undefined);
  const detail = isRenderableGameDetailState(loader) ? loader.data : undefined;
  return (
    <TopAlignedScrollViewport
      key={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
      scrollKey={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
      resetOnEntry={detail === undefined}
    >
      {detail !== undefined ? (
        <DeckyQamGameAchievement snapshot={detail} achievementId={destination.achievementId} onBack={onBack} />
      ) : (
        <DeckyQamResourceScreen provider={providerName} eyebrow={destination.gameTitle} title={t("achievementDetails")}
          loading="qamStateLoadingDetails" error={loader.error}
          missing={loader.error === undefined && loader.status === "error" ? t("detailUnavailable") : undefined}
          onRetry={() => retry(value => value + 1)}
          onSignIn={qamProvider === undefined ? undefined : target => openQamAccount(qamProvider, target)} onBack={onBack} />
      )}
    </TopAlignedScrollViewport>
  );
}

function DeckyBootstrapStateBridge(): JSX.Element {
  const providerMenuLayoutRef = useDeckyResponsiveSurface<HTMLDivElement>("qam");
  const providerConfigs = useDeckyProviderConfigs();
  const settings = useDeckySettings();
  const nativeProviderMenu = settings.theme === "ac-steam-decky";
  const compactNavigation = useDeckyCompactNavigation();
  const activeEmulator = compactNavigation.kind === "local-emulator-provider" ? compactNavigation.provider : undefined;
  const emulatorReturn = compactNavigation.kind === "local-emulator-provider" ? compactNavigation.returnToGame : undefined;
  const localProviders = {
    xenia: useDeckyLocalEmulatorProvider("xenia", activeEmulator === "xenia"),
    rpcs3: useDeckyLocalEmulatorProvider("rpcs3", activeEmulator === "rpcs3"),
    shadps4: useDeckyLocalEmulatorProvider("shadps4", activeEmulator === "shadps4"),
  };
  const enabledEmulators = (["xenia", "rpcs3", "shadps4"] as const).filter(kind => localProviders[kind].enabled);
  const previousCompactNavigation = useRef(compactNavigation);
  const previousNativeProviderMenu = useRef(nativeProviderMenu);
  const nativeSettingsEntry = useRef<HTMLElement | null>(null);
  const addProviderEntry = useRef<HTMLElement | null>(null);
  const providerSettingsEntry = useRef<HTMLElement | null>(null);
  const psnProviderEntry = useRef<HTMLElement | null>(null);
  const xboxProviderEntry = useRef<HTMLElement | null>(null);
  const gogProviderEntry = useRef<HTMLElement | null>(null);
  const emulatorEntries = useRef(new Map<LocalEmulatorProviderKind, HTMLElement>());
  const psnViewer = readDeckySteamShortcutViewer();
  const communityViewer = useCommunityViewer(psnViewer);
  const menuVisible = useQuickAccessVisible();
  const milestoneTitle = communityViewer ? t("community") : t("mileHistory");
  const unreadCount = useSyncExternalStore(subscribeMilestones, () => unreadMilestones(psnViewer).length);
  const gogLibrary = useGogQuickAccessLibrary(psnViewer, compactNavigation.kind === "gog-profile");
  const psnStatus = useSyncExternalStore(subscribePsnAccount, () => {
    const account = psnViewer === undefined ? undefined : readPsnAccount(psnViewer);
    return account === undefined || psnViewer === undefined ? "disconnected"
      : `${psnNeedsReconnect(psnViewer) ? "reconnect" : "connected"}:${account.id}`;
  });
  const psnAccount = psnViewer === undefined ? undefined : readPsnAccount(psnViewer);
  useEffect(() => {
    if (psnViewer !== undefined) void loadPsnAccountStatus(psnViewer);
  }, [psnViewer]);
  const xboxAccount = useSyncExternalStore(subscribeXboxNetworkAccount, () =>
    psnViewer === undefined ? undefined : readXboxNetworkAccount(psnViewer));
  const xboxConnected = xboxAccount !== undefined;
  useEffect(() => {
    if (psnViewer !== undefined) void loadXboxNetworkAccountStatus(psnViewer);
  }, [psnViewer]);
  const milestoneEntry = useRef<HTMLElement | null>(null);
  const cloudEntry = useRef<HTMLElement | null>(null);
  const weeklyEntry = useRef<HTMLElement | null>(null);
  const rankingEntry = useRef<HTMLElement | null>(null);
  const pluginSettingsEntry = useRef<HTMLElement | null>(null);
  const shouldRestorePluginSettings = useRef(false);
  const [providerChooserFocusRequest, setProviderChooserFocusRequest] = useState(
    () => shouldRequestDeckyProviderInitialFocus(compactNavigation) ? 1 : 0,
  );
  useLayoutEffect(() => {
    const previous = previousCompactNavigation.current;
    const wasNative = previousNativeProviderMenu.current;
    previousCompactNavigation.current = compactNavigation;
    previousNativeProviderMenu.current = nativeProviderMenu;
    if (compactNavigation.kind === "provider-chooser") {
      if (previous.kind === "ac-cloud") {
        const entry = previous.section === "weekly" ? weeklyEntry : previous.section === "leaderboard" ? rankingEntry : cloudEntry;
        return requestDeckySteamGamepadFocusAfterMount(entry.current ?? cloudEntry.current);
      }
      if (previous.kind === "psn-profile") {
        return requestDeckySteamGamepadFocusAfterMount(psnProviderEntry.current ?? addProviderEntry.current);
      }
      if (previous.kind === "xbox-network-profile") {
        return requestDeckySteamGamepadFocusAfterMount(xboxProviderEntry.current ?? addProviderEntry.current);
      }
      if (previous.kind === "gog-profile") {
        return requestDeckySteamGamepadFocusAfterMount(gogProviderEntry.current ?? addProviderEntry.current);
      }
      if (previous.kind === "local-emulator-provider") {
        return requestDeckySteamGamepadFocusAfterMount(emulatorEntries.current.get(previous.provider) ?? addProviderEntry.current);
      }
      if (nativeProviderMenu && (previous.kind === "provider-menu" || !wasNative)) {
        return requestDeckySteamGamepadFocusAfterMount(nativeSettingsEntry.current);
      }
      if (!nativeProviderMenu && shouldRestorePluginSettings.current) {
        shouldRestorePluginSettings.current = false;
        return requestDeckySteamGamepadFocusAfterMount(pluginSettingsEntry.current);
      }
    }
    if (
      shouldRequestDeckyCompactDashboardFocusRestore(previous, compactNavigation)
      || shouldRequestDeckyCompactGameFocusRestore(previous, compactNavigation)
    ) {
      requestDeckyCompactFocusRestore();
    }
  }, [compactNavigation, nativeProviderMenu]);
  const returnFromCompactDestination = useCallback(() => {
    returnFromDeckyCompactDestination(compactNavigation);
  }, [compactNavigation]);
  const returnToProviderChooser = useCallback(() => {
    // Back from a provider loader is a cancellation boundary. Invalidate its
    // in-flight work before another provider can mount so a fast B -> provider
    // handoff always starts the newly selected provider's own refresh.
    clearDeckyCompactSessionResources();
    returnFromDeckyCompactDestination(compactNavigation);
    dispatchDeckyScrollReset("providers");
    setProviderChooserFocusRequest((request) => request + 1);
  }, [compactNavigation]);
  const [providerEntry, setProviderEntry] = useState(0);
  const openProviderDashboard = useCallback((providerId: ProviderId) => {
    void deckyDiagnosticLogger.record({ event: "provider_opened", providerId, entryPoint: "qam" });
    // A chooser selection must never reuse a previous provider's transient
    // loading state or cached promise, including when Back and A are batched
    // by GamepadUI before React commits the chooser in between.
    clearDeckyCompactSessionResources();
    resetDeckyQamAchievementHistory(providerId);
    setProviderEntry(entry => entry + 1);
    setDeckyCompactNavigation({ kind: "provider-dashboard", providerId });
  }, []);
  const [providerListHasReceivedFocus, setProviderListHasReceivedFocus] = useState(false);
  const providerInitialFocusTargetRef = useRef<HTMLElement | null>(null);
  const providerConfigsSignature = `${providerConfigs.retroAchievements?.username ?? ""}:${providerConfigs.retroAchievements?.hasApiKey ? 1 : 0}:${providerConfigs.steam?.steamId64 ?? ""}:${providerConfigs.steam?.hasApiKey ? 1 : 0}`;
  const enabledProviders = useMemo(() => getDeckyProviderOptions(providerConfigs), [providerConfigs]);
  const visibleProviders = useMemo(
    () => enabledProviders.filter(provider => provider.enabled && provider.connected),
    [enabledProviders],
  );
  const providerRows = new Map<QamProviderId, {
    label: string; iconSrc?: string | undefined; onClick: () => void; elementRef?: RefCallback<HTMLElement>;
  }>();
  for (const { id, label, iconSrc } of visibleProviders) {
    if (id === "retroachievements" || id === "steam") providerRows.set(id, { label, iconSrc, onClick: () => openProviderDashboard(id) });
  }
  if (psnStatus !== "disconnected") providerRows.set("playstation", {
    label: t("psnProfileProvider"), elementRef: element => { psnProviderEntry.current = element; },
    onClick: () => setDeckyCompactNavigation({ kind: "psn-profile" }),
  });
  if (xboxConnected) providerRows.set("xbox-network", {
    label: t("xboxNetworkProvider"), elementRef: element => { xboxProviderEntry.current = element; },
    onClick: () => setDeckyCompactNavigation({ kind: "xbox-network-profile" }),
  });
  for (const kind of enabledEmulators) providerRows.set(kind, {
    label: localEmulatorProviderPresentation[kind].label, iconSrc: localEmulatorProviderMenuIcons[kind],
    elementRef: element => {
      if (element === null) emulatorEntries.current.delete(kind);
      else emulatorEntries.current.set(kind, element);
    },
    onClick: () => setDeckyCompactNavigation({ kind: "local-emulator-provider", provider: kind }),
  });
  if ((gogLibrary?.games.length ?? 0) > 0) providerRows.set("gog", {
    label: "GOG", iconSrc: gogLogoUrl, elementRef: element => { gogProviderEntry.current = element; },
    onClick: () => setDeckyCompactNavigation({ kind: "gog-profile" }),
  });
  const orderedProviderRows = settings.qamProviderOrder.flatMap(id => {
    const row = providerRows.get(id);
    return row === undefined ? [] : [{ ...row, id }];
  });
  const returnToProvider = compactNavigation.kind === "provider-chooser" ? compactNavigation.returnToProvider : undefined;
  const preferredProviderId = orderedProviderRows.find(row => row.id === returnToProvider)?.id ?? orderedProviderRows[0]?.id;
  const noConfiguredProviders = orderedProviderRows.length === 0;
  const openProviderSettings = (onClose: () => void): void => {
    const orderedProviders = orderedProviderRows.map(({ id, label }) => ({ id, label }));
    const settingsProviders = orderedProviders.map(({ id }) => id).filter((id): id is SettingsProvider => id !== "gog");
    openDeckyNativeProviderSettingsModal({ settingsProviders, orderedProviders, onClose });
  };
  const openPluginSettings = (restoreLauncher: () => void): void => {
    openDeckyPluginSettingsModal({
      onClose: () => {
        const isNative = readDeckySettings().theme === "ac-steam-decky";
        if (nativeProviderMenu === isNative) restoreLauncher();
        else if (isNative) setDeckyCompactNavigation({ kind: "provider-menu", page: "hub", returnFocus: "plugin-settings" });
        else {
          shouldRestorePluginSettings.current = true;
          setDeckyCompactNavigation({ kind: "provider-chooser" });
        }
      },
    });
  };
  const ProviderMenuSection = nativeProviderMenu ? PanelSection : Fragment;
  const ProviderMenuSectionRow = nativeProviderMenu ? PanelSectionRow : Fragment;
  const ProviderMenuAction = nativeProviderMenu ? DeckyNativeProviderMenuButton : DeckyQamProviderMenuRow;
  const selectedProviderId = compactNavigation.kind === "provider-dashboard" || compactNavigation.kind === "settings"
    ? compactNavigation.providerId
    : undefined;
  const selectedGame = compactNavigation.kind === "game" ? compactNavigation : undefined;
  const selectedAllGames = compactNavigation.kind === "all-games" ? compactNavigation : undefined;
  const selectedAchievementList = compactNavigation.kind === "achievement-list" ? compactNavigation : undefined;
  const selectedAchievement = compactNavigation.kind === "achievement" ? compactNavigation : undefined;
  const selectedProviderConfig =
    selectedProviderId === "retroachievements"
      ? providerConfigs.retroAchievements
      : selectedProviderId === "steam"
        ? providerConfigs.steam
        : undefined;
  const lastProviderConfigsSignature = useRef<string | undefined>(undefined);

  const setProviderInitialFocusTarget = useCallback((node: HTMLElement | null) => {
    providerInitialFocusTargetRef.current = node;
  }, []);

  useLayoutEffect(() => {
    if (compactNavigation.kind !== "provider-chooser" || providerChooserFocusRequest === 0 || providerInitialFocusTargetRef.current === null) {
      return;
    }

    const attempt = createDeckyProviderInitialFocusAttempt({
      requestAnimationFrame: window.requestAnimationFrame.bind(window),
      cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
      requestFocus: (target) => requestDeckyProviderInitialFocus(target, {
        getNavigationTrees: readDeckyGamepadNavigationTrees,
      }),
    });
    attempt.start(providerInitialFocusTargetRef.current);

    return () => {
      attempt.cancel();
    };
  }, [providerChooserFocusRequest, selectedProviderId]);

  useEffect(() => {
    const previousSignature = lastProviderConfigsSignature.current;
    lastProviderConfigsSignature.current = providerConfigsSignature;

    if (previousSignature === undefined || previousSignature === providerConfigsSignature) {
      return;
    }

    resetDeckyCompactAchievementPageState();
    resetDeckyQamAllGamesState();
    resetDeckyQamAchievementHistory();
    const destination = readDeckyCompactNavigation();
    // Saving an account from the modal must keep its chooser or hub button mounted.
    if (destination.kind !== "provider-menu" && destination.kind !== "provider-chooser") {
      setDeckyCompactNavigation({ kind: "provider-chooser" });
    }
  }, [providerConfigsSignature]);

  useEffect(() => {
    if (selectedProviderId === undefined || selectedProviderConfig !== undefined) {
      return;
    }

    setDeckyCompactNavigation({ kind: "provider-chooser" });
  }, [selectedProviderConfig, selectedProviderId]);

  return (
    <>
      {compactNavigation.kind === "ac-cloud" ? (
        <AcCloudControls key={psnViewer} section={compactNavigation.section} viewer={psnViewer} theme={settings.theme} onBack={returnFromCompactDestination} />
      ) : compactNavigation.kind === "psn-profile" && psnAccount !== undefined && psnViewer !== undefined ? (
        <DeckyPsnProfile key={`${psnViewer}:${psnAccount.id}`} viewer={psnViewer} account={psnAccount}
          restore={compactNavigation.returnToGame} onBack={returnFromCompactDestination}
          onFocusRestored={() => {
            if (readDeckyCompactNavigation() === compactNavigation) setDeckyCompactNavigation({ kind: "psn-profile" });
          }}
          onOpenAchievements={async (appId, checkpoint) => {
            const opened = await openDeckyLocalEmulatorAchievements({
              provider: "psn", appId, titleId: checkpoint.titleId,
              isCurrent: () => readDeckyCompactNavigation() === compactNavigation,
              onReturn: () => {
                setDeckyCompactNavigation(readPsnAccount(psnViewer)?.id === psnAccount.id
                  ? { kind: "psn-profile", returnToGame: checkpoint } : { kind: "provider-chooser" });
                DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
              },
            });
            if (opened) DeckyNavigation.CloseSideMenus();
            return opened;
          }}
          onSettings={restoreFocus => openDeckyNativeProviderSettingsModal({
            initialProvider: "playstation", settingsProviders: ["playstation"],
            onClose: () => {
              if (readPsnAccount(psnViewer) === undefined) returnFromCompactDestination();
              else restoreFocus();
            },
          })} />
      ) : compactNavigation.kind === "xbox-network-profile" && xboxAccount !== undefined && psnViewer !== undefined ? (
        <DeckyXboxNetworkProfile key={`${psnViewer}:${xboxAccount.id}`} viewer={psnViewer} account={xboxAccount}
          restore={compactNavigation.returnToGame} onBack={returnFromCompactDestination}
          onFocusRestored={() => {
            if (readDeckyCompactNavigation() === compactNavigation) setDeckyCompactNavigation({ kind: "xbox-network-profile" });
          }}
          onOpenAchievements={async (appId, checkpoint) => {
            const opened = await openDeckyLocalEmulatorAchievements({
              provider: "xbox-network", appId, titleId: checkpoint.titleId,
              isCurrent: () => readDeckyCompactNavigation() === compactNavigation,
              onReturn: () => {
                setDeckyCompactNavigation(readXboxNetworkAccount(psnViewer) === undefined
                  ? { kind: "provider-chooser" } : { kind: "xbox-network-profile", returnToGame: checkpoint });
                DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
              },
            });
            if (opened) DeckyNavigation.CloseSideMenus();
            return opened;
          }}
          onSettings={restoreFocus => openDeckyNativeProviderSettingsModal({
            initialProvider: "xbox-network", settingsProviders: ["xbox-network"],
            onClose: () => {
              if (readXboxNetworkAccount(psnViewer) === undefined) returnFromCompactDestination();
              else restoreFocus();
            },
          })} />
      ) : compactNavigation.kind === "gog-profile" ? (
        <DeckyGogProfile key={psnViewer} {...(gogLibrary ?? { games: [] })} restore={compactNavigation.returnToGame}
          onBack={returnFromCompactDestination}
          onFocusRestored={() => {
            if (readDeckyCompactNavigation() === compactNavigation) setDeckyCompactNavigation({ kind: "gog-profile" });
          }}
          onOpenAchievements={async (game, checkpoint) => {
            const opened = await openDeckyLocalEmulatorAchievements({
              provider: "gog", appId: game.appId, titleId: game.titleId,
              isCurrent: () => readDeckyCompactNavigation() === compactNavigation,
              onReturn: () => {
                setDeckyCompactNavigation({ kind: "gog-profile", returnToGame: checkpoint });
                DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
              },
            });
            if (opened) DeckyNavigation.CloseSideMenus();
            return opened;
          }} />
      ) : activeEmulator !== undefined ? (
        <DeckyLocalEmulatorProviderOverview key={activeEmulator} kind={activeEmulator}
          state={localProviders[activeEmulator]} onBack={returnFromCompactDestination}
          {...(emulatorReturn === undefined ? {} : {
            restoreFocusTitleId: emulatorReturn.titleId,
            restoreFocusScrollTop: emulatorReturn.scrollTop,
            onFocusRestored: () => {
              if (readDeckyCompactNavigation() === compactNavigation) {
                setDeckyCompactNavigation({ kind: "local-emulator-provider", provider: activeEmulator });
              }
            },
          })}
          onOpenAchievements={async (shortcutAppId, titleId, scrollTop) => {
            const opened = await openDeckyLocalEmulatorAchievements({
              provider: activeEmulator, appId: Number(shortcutAppId), titleId,
              isCurrent: () => readDeckyCompactNavigation() === compactNavigation,
              onReturn: () => {
                setDeckyCompactNavigation(readDeckyLocalEmulatorProviderState(activeEmulator).enabled
                  ? { kind: "local-emulator-provider", provider: activeEmulator, returnToGame: { titleId, scrollTop } }
                  : { kind: "provider-chooser" });
                DeckyNavigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
              },
            });
            if (opened) DeckyNavigation.CloseSideMenus();
            return opened;
          }}
          onSettings={restoreFocus => openDeckyNativeProviderSettingsModal({
            initialProvider: activeEmulator,
            settingsProviders: [activeEmulator],
            onClose: () => {
              if (!readDeckyLocalEmulatorProviderState(activeEmulator).enabled) returnFromCompactDestination();
              else restoreFocus();
            },
          })} />
      ) : selectedAchievement !== undefined ? (
        <CompactAchievementDetailScreen
          destination={selectedAchievement}
          onBack={() => {
            returnFromCompactDestination();
          }}
        />
      ) : selectedAchievementList !== undefined ? (
        <CompactAchievementListScreen
          destination={selectedAchievementList}
          onBack={() => {
            returnFromCompactDestination();
          }}
          onOpenAchievement={(achievementId) => {
              setDeckyCompactNavigation({
                kind: "achievement",
              providerId: selectedAchievementList.providerId,
              gameId: selectedAchievementList.gameId,
              gameTitle: selectedAchievementList.gameTitle,
              achievementId,
                parent: "achievement-list",
                achievementListParent: selectedAchievementList.parent,
                ...(selectedAchievementList.fromAllGames ? { fromAllGames: true } : {}),
                ...(selectedAchievementList.returnToParentGame ? { returnToParentGame: selectedAchievementList.returnToParentGame } : {}),
            });
          }}
        />
      ) : compactNavigation.kind === "achievement-history" ? (
        <DeckyQamAchievementHistory key={compactNavigation.providerId} providerId={compactNavigation.providerId}
          onBack={returnFromCompactDestination} onAchievement={(game, achievementId) => {
            setDeckyCompactNavigation({ kind: "achievement", providerId: game.providerId, gameId: game.gameId,
              gameTitle: game.title, achievementId, parent: "achievement-history" });
          }} />
      ) : selectedAllGames !== undefined ? (
        <DeckyQamAllGames key={selectedAllGames.providerId} providerId={selectedAllGames.providerId}
          {...(selectedAllGames.initialFilter === undefined ? {} : { initialFilter: selectedAllGames.initialFilter })}
          {...(selectedAllGames.initialPlatform === undefined ? {} : { initialPlatform: selectedAllGames.initialPlatform })}
          onBack={returnFromCompactDestination}
          onGame={(gameId, gameTitle) => setDeckyCompactNavigation({ kind: "game", providerId: selectedAllGames.providerId, gameId, gameTitle, fromAllGames: true })} />
      ) : selectedGame !== undefined ? (
        <>
          <GameDetailScreen
            key={`${selectedGame.providerId}:${selectedGame.gameId}`}
            game={selectedGame}
            onOpenLibrary={() => {
              if (selectedGame.providerId === STEAM_PROVIDER_ID || selectedGame.providerId === "retroachievements") {
                setDeckyCompactNavigation({ kind: "all-games", providerId: selectedGame.providerId });
              }
            }}
            onOpenCompactAchievements={(game, achievementId) => {
              if (achievementId === undefined) {
                clearDeckyCompactAchievementRevealRequest(game.providerId, game.gameId);
              } else {
                requestDeckyCompactAchievementReveal(game.providerId, game.gameId, achievementId);
              }
              setDeckyCompactNavigation({
                kind: "achievement-list",
                providerId: game.providerId,
                gameId: game.gameId,
                gameTitle: game.gameTitle,
                parent: "game",
                ...(game.fromAllGames ? { fromAllGames: true } : {}),
                ...(game.returnToParentGame ? { returnToParentGame: game.returnToParentGame } : {}),
              });
            }}
            onBackToDashboard={() => {
              returnFromCompactDestination();
            }}
            onRelatedGame={related => setDeckyCompactNavigation({ kind: "game", providerId: related.providerId, gameId: related.gameId,
              gameTitle: related.title, returnToParentGame: selectedGame })}
            onOpenAchievementDetail={(achievementId) => {
              setDeckyCompactNavigation({
                kind: "achievement",
                providerId: selectedGame.providerId,
                gameId: selectedGame.gameId,
                achievementId,
                gameTitle: selectedGame.gameTitle,
                parent: "game",
                ...(selectedGame.fromAllGames ? { fromAllGames: true } : {}),
                ...(selectedGame.returnToParentGame ? { returnToParentGame: selectedGame.returnToParentGame } : {}),
              });
            }}
          />
        </>
  ) : (
        <>
          {compactNavigation.kind === "provider-menu" ? (
            <DeckyNativeProviderMenuPage destination={compactNavigation} onBack={returnFromCompactDestination}
              tools={<QamTools native />}
              onProviderSettings={openProviderSettings}
              onPluginSettings={openPluginSettings}
              onOpenLatestRelease={openDeckyLatestRelease}
              onOpenGitHub={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_GITHUB_URL)}
              onOpenKoFi={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_KOFI_URL)}
              onOpenIssueTracker={openDeckyIssueTracker}
            />
          ) : selectedProviderId === undefined ? (
            <TopAlignedScrollViewport scrollKey="providers">
              <div ref={providerMenuLayoutRef} data-ac-qam-provider-settings={!nativeProviderMenu ? "true" : undefined}>
                {!nativeProviderMenu ? <DeckyQamProviderMenuStyles /> : null}
                <ProviderMenuSection>
                  <ProviderMenuSectionRow>
                    <Focusable
                      // On entry, prefer the returned provider or the first available card.
                      {...(!providerListHasReceivedFocus
                        ? { navEntryPreferPosition: NavEntryPositionPreferences.PREFERRED_CHILD }
                        : {})}
                      preferredFocus
                      data-ac-qam-provider-menu-group={!nativeProviderMenu ? "true" : undefined}
                      data-ac-qam-provider-stack={!nativeProviderMenu ? "true" : undefined}
                    >
                      <DeckyQamProviderGroup label={t("qamProviders")} palette={settings.theme}>
                        {orderedProviderRows.map(({ id, label, iconSrc, elementRef, onClick }) => (
                          <ProviderLauncherCard
                            key={id}
                            native={nativeProviderMenu}
                            providerId={id}
                            iconSrc={iconSrc}
                            label={label}
                            preferredFocus={id === preferredProviderId}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            elementRef={element => {
                              elementRef?.(element);
                              if (id === preferredProviderId) setProviderInitialFocusTarget(element);
                            }}
                            onClick={onClick}
                          />
                        ))}
                        <ProviderMenuAction
                          label={t("qamAddProvider")}
                          preferredFocus={noConfiguredProviders}
                          elementRef={element => {
                            addProviderEntry.current = element;
                            if (noConfiguredProviders) setProviderInitialFocusTarget(element);
                          }}
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          onSelect={() => openDeckyNativeProviderSettingsModal({
                            chooseProvider: true,
                            onClose: () => requestDeckySteamGamepadFocusAfterMount(addProviderEntry.current),
                          })}
                          icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                            strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>}
                        />
                      </DeckyQamProviderGroup>
                      {psnViewer && <HistoryNotice key={psnViewer} viewer={psnViewer} palette={settings.theme}
                        restore={() => requestDeckySteamGamepadFocusAfterMount(milestoneEntry.current ?? cloudEntry.current)} />}
                      <DeckyQamProviderGroup label={t("acCloudTitle")} palette={settings.theme}>
                      {psnViewer && menuVisible && !communityViewer && <AcCloudInvitation key={psnViewer} viewer={psnViewer}
                        restore={() => requestDeckySteamGamepadFocusAfterMount(milestoneEntry.current ?? cloudEntry.current)} />}
                        <MilestoneGate community={!!communityViewer}>
                          <ProviderMenuAction label={milestoneTitle + (unreadCount ? " (" + unreadCount + ")" : "")}
                            icon={<DeckyQamDesignIcon name={communityViewer ? "trophy" : "medal"} />}
                            accessory={menuVisible && communityViewer ? <MyAcLevel viewer={communityViewer} /> : null}
                            elementRef={element => { milestoneEntry.current = element; }}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            onSelect={() => openMilestoneHistory(undefined,
                              () => requestDeckySteamGamepadFocusAfterMount(milestoneEntry.current), undefined, communityViewer)} />
                        </MilestoneGate>
                        {communityViewer && <>
                          <ProviderMenuAction label={t("acWeeklyTitle")} icon={<DeckyQamDesignIcon name="medal" />}
                            elementRef={element => { weeklyEntry.current = element; }}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            onSelect={() => setDeckyCompactNavigation({ kind: "ac-cloud", section: "weekly" })} />
                          <ProviderMenuAction label={t("acRankingsTitle")} icon={<DeckyQamDesignIcon name="chart-column" />}
                            elementRef={element => { rankingEntry.current = element; }}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            onSelect={() => setDeckyCompactNavigation({ kind: "ac-cloud", section: "leaderboard" })} />
                        </>}
                        <ProviderMenuAction label={t("qamSettings")} icon={<DeckyQamDesignIcon name="settings" />}
                          elementRef={element => { cloudEntry.current = element; }}
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          onSelect={() => setDeckyCompactNavigation({ kind: "ac-cloud" })} />
                      </DeckyQamProviderGroup>
                      {nativeProviderMenu ? (ACHIEVEMENT_CLIPS_AVAILABLE && <DeckyAchievementClipsButton native />) : <>
                        {ACHIEVEMENT_CLIPS_AVAILABLE && <>
                          <DeckyQamMenuDivider />
                          <DeckyQamProviderGroup label={t("clipsTitle")} palette={settings.theme}>
                            <DeckyAchievementClipsButton />
                            <DeckyAchievementClipSettings preferences={settings.achievementClips} />
                          </DeckyQamProviderGroup>
                        </>}
                        <DeckyQamMenuDivider />
                        <DeckyQamProviderGroup label={t("qamSettings")} palette={settings.theme}>
                          <ProviderLauncherCard
                            providerId="settings"
                            iconSrc={undefined}
                            label={t("qamProviderSettings")}
                            ariaLabel={t("qamOpenProviderSettings")}
                            elementRef={element => { providerSettingsEntry.current = element; }}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            onClick={() => openProviderSettings(() => requestDeckySteamGamepadFocusAfterMount(providerSettingsEntry.current))}
                          />
                          <DeckyQamProviderMenuRow label={t("qamPluginSettings")} icon={<QamSettingsMenuIcon />}
                            elementRef={element => { pluginSettingsEntry.current = element; }}
                            onSelect={() => openPluginSettings(() => requestDeckySteamGamepadFocusAfterMount(pluginSettingsEntry.current))} />
                        </DeckyQamProviderGroup>
                        <DeckyQamMenuDivider />
                        <DeckyQamProviderGroup label={t("qamTools")} palette={settings.theme}>
                          <QamTools />
                        </DeckyQamProviderGroup>
                        <DeckyQamMenuDivider />
                        <DeckyQamProviderGroup label={t("qamAbout")} palette={settings.theme}>
                          <ProviderLauncherCard
                            providerId="news"
                            iconSrc={undefined}
                            label={t("qamWhatsNew")}
                            ariaLabel={t("qamOpenLatestRelease")}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            onClick={openDeckyLatestRelease}
                          />
                          <QamSupportActions theme={settings.theme} />
                        </DeckyQamProviderGroup>
                      </>}
                    </Focusable>
                  </ProviderMenuSectionRow>
                </ProviderMenuSection>

                {nativeProviderMenu ? <PanelSection>
                  <DeckyNativeProviderMenuButton label={t("qamSettingsSupport")}
                    elementRef={element => { nativeSettingsEntry.current = element; }}
                    onSelect={() => setDeckyCompactNavigation({ kind: "provider-menu", page: "hub" })}
                  />
                </PanelSection> : null}

              </div>
            </TopAlignedScrollViewport>
          ) : (
            <TopAlignedScrollViewport
              restoreAfterLayout={selectedProviderId === STEAM_PROVIDER_ID || selectedProviderId === "retroachievements"}
              restoreScrollTop={
                compactNavigation.kind !== "provider-dashboard"
                  ? undefined
                  : selectedProviderId === STEAM_PROVIDER_ID
                    ? readDeckySteamCompactFocusScrollTop()
                    : selectedProviderId === "retroachievements"
                      ? readDeckyRetroAchievementsCompactFocusScrollTop()
                      : undefined
              }
              scrollKey="dashboard"
            >
              <DashboardScreen
                key={selectedProviderId + ":" + providerEntry}
                providerId={selectedProviderId}
                onBackToProviders={() => {
                  returnToProviderChooser();
                }}
                onOpenSettings={() => {
                  void platform.navigation?.go({
                    view: "settings",
                    surface: "side-panel",
                    providerId: selectedProviderId,
                  });
                }}
                isShowingSteamCompactSettings={compactNavigation.kind === "settings" && selectedProviderId === STEAM_PROVIDER_ID}
                isShowingRetroAchievementsCompactSettings={compactNavigation.kind === "settings" && selectedProviderId === "retroachievements"}
                onCloseSteamCompactSettings={() => {
                  setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: STEAM_PROVIDER_ID });
                }}
                onCloseRetroAchievementsCompactSettings={() => {
                  setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "retroachievements" });
                }}
                onOpenGameDetail={(providerId, gameId, gameTitle) => {
                  setDeckyCompactNavigation({
                    kind: "game",
                    providerId,
                    gameId,
                    gameTitle,
                  });
                }}
                onOpenGameAchievements={(providerId, gameId, gameTitle, achievementId) => {
                  if (achievementId === undefined) {
                    clearDeckyCompactAchievementRevealRequest(providerId, gameId);
                  } else {
                    requestDeckyCompactAchievementReveal(providerId, gameId, achievementId);
                  }
                  setDeckyCompactNavigation({
                    kind: "achievement-list",
                    providerId,
                    gameId,
                    gameTitle,
                    parent: "provider-dashboard",
                  });
                }}
                onOpenAchievementDetail={(target) => {
                  setDeckyCompactNavigation({
                    kind: "achievement",
                    providerId: target.game.providerId,
                    gameId: target.game.gameId,
                    achievementId: target.achievement.achievementId,
                    gameTitle: target.game.title,
                    parent: "provider-dashboard",
                  });
                }}
                onOpenAchievementHistory={(providerId) => {
                  setDeckyCompactNavigation({ kind: "achievement-history", providerId });
                }}
                onOpenCompletionProgress={(providerId) => {
                  if (providerId === "steam" || providerId === "retroachievements") {
                    setDeckyCompactNavigation({ kind: "all-games", providerId });
                  }
                }}
              />
            </TopAlignedScrollViewport>
          )}
        </>
      )}
    </>
  );
}

export function DeckyBootstrap(): JSX.Element {
  useEffect(() => {
    console.debug("[Achievement Companion] Decky bootstrap mounted");
  }, []);

  return (
    <>
      <DeckyFocusStyles />
      <DeckyBootstrapStateBridge />
    </>
  );
}

export default DeckyBootstrap;

function QamTools({ native = false }: { native?: boolean }) {
  return <>
    <AcAddGameSetting native={native} />
    <AcAddGameSetting native={native} disc />
    <AcEmulatorUpdatesSetting native={native} />
  </>;
}
