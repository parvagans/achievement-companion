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
  type ReactNode,
  type RefCallback,
} from "react";
import {
  Focusable,
  Navigation as DeckyNavigation,
  NavEntryPositionPreferences,
  PanelSection,
  PanelSectionRow,
} from "@decky/ui";
import {
  ACHIEVEMENT_CLIPS_AVAILABLE,
  type AchievementCompanionTheme,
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
  getDeckyAchievementHistoryStateForFullScreenEntryInitial,
  getDeckySteamHuntersProfileStateForFullScreenEntryInitial,
  loadDeckyAchievementHistoryStateForFullScreenEntry,
  loadDeckyDashboardStateForFullScreenEntry,
  getDeckyDashboardStateForFullScreenEntryInitial,
  isDeckyRetroAchievementsProfileFresh,
  loadDeckyGameDetailState,
  loadDeckySteamHuntersProfileStateForFullScreenEntry,
  startDeckyProviderProfileDataSession,
  subscribeToDeckyDashboardProgress,
} from "./decky-app-services";
import { DeckyAchievementDetailView } from "./decky-achievement-detail-view";
import { openDeckyAchievementDetailModal } from "./decky-achievement-detail-modal";
import {
  buildDeckyCompactAchievementModalGameDestination,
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
import { DeckyGameDetailView } from "./decky-game-detail-view";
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
  buildCompactAchievementDetailModel,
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
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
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
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { openDeckyNativeProviderSettingsModal, type SettingsProvider } from "./decky-native-provider-settings-modal";
import { openDeckyPluginSettingsModal } from "./decky-plugin-settings-modal";
import { achievementCompanionThemeUsesDarkText } from "./decky-theme-palette";
import githubInvertocatBlackUrl from "./assets/brand/github-invertocat-black.svg";
import githubInvertocatWhiteUrl from "./assets/brand/github-invertocat-white.svg";
import kofiSymbolUrl from "./assets/brand/kofi-symbol.svg";
import infoIconUrl from "./assets/info.svg";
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
  readonly providerId: ProviderId | "playstation" | "settings" | "news";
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
    icon={providerId === "playstation" ? <PsnPlayStationSymbol /> : undefined}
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
    ) : providerId === "playstation" ? <PsnPlayStationSymbol /> : <QamSettingsMenuIcon />}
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
    <DeckyQamProviderMenuRow link label={t("qamReportIssue")} icon={<img alt="" src={infoIconUrl} />} onSelect={openDeckyIssueTracker} />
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
  onOpenProfile,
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
  readonly onOpenProfile: (providerId: string) => void;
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
        ? claimDeckyCompactRetroAchievementsDashboardRefresh() && !isDeckyRetroAchievementsProfileFresh()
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

      const loader = () => loadDeckyDashboardStateForFullScreenEntry(providerId, "qam-entry");
      return loadDeckyCompactDashboardState(providerId, loader, forceRefresh);
    },
    [dashboardRefreshNonce, providerId],
  );
  const initialDashboardState = readDeckyCompactDashboardState(providerId)
    ?? (providerId === "retroachievements" ? getDeckyDashboardStateForFullScreenEntryInitial(providerId) : initialDeckyBootstrapState);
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
      ? loadDeckyAchievementHistoryStateForFullScreenEntry(providerId)
      : Promise.resolve(initialDeckyAchievementHistoryState),
    [dashboardRefreshNonce, providerId],
  );
  const steamActivityState = useAsyncResourceState(
    steamActivityLoader,
    providerId === STEAM_PROVIDER_ID
      ? getDeckyAchievementHistoryStateForFullScreenEntryInitial(providerId)
      : initialDeckyAchievementHistoryState,
  );
  const steamId = providerId === STEAM_PROVIDER_ID
    ? (providerConfig as SteamProviderConfig | undefined)?.steamId64.trim()
    : undefined;
  const steamHuntersPersonalDataEnabled = settings.steamHuntersPersonalDataEnabled;
  const steamHuntersProfileLoader = useMemo(
    () => () => {
      if (!steamHuntersPersonalDataEnabled || steamId === undefined || steamId.length === 0) {
        return Promise.resolve(getDeckySteamHuntersProfileStateForFullScreenEntryInitial(undefined));
      }

      return loadDeckySteamHuntersProfileStateForFullScreenEntry(STEAM_PROVIDER_ID);
    },
    [dashboardRefreshNonce, steamId, steamHuntersPersonalDataEnabled],
  );
  const steamHuntersProfileInitialState = providerId === STEAM_PROVIDER_ID
    ? getDeckySteamHuntersProfileStateForFullScreenEntryInitial(providerId)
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

    return {
      ...state,
      data: {
        ...state.data,
        recentAchievements: state.data.recentAchievements.slice(0, dashboardPreferences.recentAchievementsCount),
        recentUnlocks: state.data.recentUnlocks.slice(0, dashboardPreferences.recentAchievementsCount),
        recentlyPlayedGames: state.data.recentlyPlayedGames.slice(0, dashboardPreferences.recentlyPlayedCount),
      },
    };
  }, [dashboardPreferences.recentAchievementsCount, dashboardPreferences.recentlyPlayedCount, state]);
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
            ...((activityCalendarState.data ?? state.data?.activityCalendarUnlocks) !== undefined
              ? { retroAchievementsActivityCalendarUnlocks: activityCalendarState.data ?? state.data?.activityCalendarUnlocks! }
              : {}),
            retroAchievementsConnectionState,
            onUpdateRetroAchievementsCredentials: onOpenSettings,
          }
        : {})}
      {...(providerId === "steam" ? { steamConnectionState, onUpdateSteamCredentials: onOpenSettings } : {})}
      onOpenGameDetail={onOpenGameDetail}
      onOpenGameAchievements={onOpenGameAchievements}
      onOpenAchievementDetail={onOpenAchievementDetail}
      onOpenProfile={onOpenProfile}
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
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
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
      {isRenderableGameDetailState(loader) ? (game.providerId === "steam" || game.providerId === "retroachievements"
        ? <DeckyQamGame snapshot={loader.data} onBack={onBackToDashboard} onAchievements={() => onOpenCompactAchievements(game)}
          onLibrary={onOpenLibrary}
          onDetails={onOpenAchievementDetail} refreshing={loader.isRefreshing} onRefresh={retryGame}
          statusNotice={refresh > 0 && loader.isRefreshing
            ? <DeckyQamInlineSync title={t("qamStateSyncing", { provider: providerName })} />
            : loader.error === undefined ? undefined
              : <DeckyQamFailureState provider={providerName} error={loader.error} cached onRetry={retryGame}
                onSignIn={qamProvider === undefined ? undefined : target => openQamAccount(qamProvider, target)} />}
          onRelatedGame={onRelatedGame} />
        : (
        <DeckyGameDetailView
          achievementMode={achievementMode}
          onBackToDashboard={onBackToDashboard}
          onOpenAchievementDetail={onOpenAchievementDetail}
          onOpenFullScreenPage={undefined}
          onOpenCompactAchievements={(achievementId) => onOpenCompactAchievements(game, achievementId)}
          state={loader}
        />
      )) : qamProvider !== undefined ? (
        <DeckyQamResourceScreen provider={providerName} eyebrow={game.gameTitle} title={t("qamGameTitle")} loading="qamStateLoadingGame"
          error={loader.error} missing={loader.status === "error" && loader.error === undefined ? t("qamGamesUnavailable") : undefined}
          onRetry={retryGame} onSignIn={target => openQamAccount(qamProvider, target)} onBack={onBackToDashboard} />
      ) : game.providerId === STEAM_PROVIDER_ID ? (
        <DeckyCompactLoadingState
          steamTheme
          description={loader.error?.userMessage ?? "Fetching the latest Steam game and SteamHunters data."}
          isError={loader.status === "error"}
          onCancel={onBackToDashboard}
          title={loader.status === "error" ? "Steam game unavailable" : `Loading ${game.gameTitle}...`}
        />
      ) : (
        <DeckyCompactLoadingState
          description={loader.error?.userMessage ?? "Fetching game details from RetroAchievements."}
          isError={loader.status === "error"}
          onCancel={onBackToDashboard}
          title={loader.status === "error" ? "RetroAchievements game unavailable" : `Loading ${game.gameTitle}...`}
        />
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

function DeckySteamCompactAchievementDetailSurface({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const surfaceRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const ownerWindow = surface?.ownerDocument.defaultView;
    if (surface === null || ownerWindow === null || ownerWindow === undefined) {
      return;
    }
    const frame = ownerWindow.requestAnimationFrame(() => {
      // The page wrapper must not own focus: a Focusable wrapper traps QAM's
      // vertical navigation before it can reach the clickable game context.
      const initialFocusTarget = surface.querySelector<HTMLElement>("[role='group'][aria-label^='Achievement ']")
        ?? surface.querySelector<HTMLElement>("[role='button']");
      takeDeckySteamGamepadFocus(initialFocusTarget);
    });
    return () => ownerWindow.cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      ref={surfaceRef}
      aria-label="Achievement details"
    >
      {children}
    </div>
  );
}

function CompactAchievementDetailScreen({
  destination,
  onBack,
  onOpenCompactGame,
}: {
  readonly destination: DeckyCompactAchievementDestination;
  readonly onBack: () => void;
  readonly onOpenCompactGame: () => void;
}): JSX.Element {
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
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
  const model = isRenderableGameDetailState(loader)
    ? buildCompactAchievementDetailModel(loader.data, destination.achievementId, achievementMode)
    : undefined;

  const detailContent = model === undefined ? undefined : (
    <DeckyAchievementDetailView
      model={model}
      onBack={onBack}
      onOpenCompactGame={onOpenCompactGame}
      onOpenFullScreenGame={undefined}
    />
  );

  return (
    <TopAlignedScrollViewport
      key={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
      scrollKey={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
    >
      {model !== undefined ? (destination.providerId === "steam" || destination.providerId === "retroachievements") && isRenderableGameDetailState(loader)
        ? <DeckyQamGameAchievement snapshot={loader.data} achievementId={destination.achievementId} onBack={onBack} />
        : (
        <DeckySteamCompactAchievementDetailSurface>
          {detailContent}
        </DeckySteamCompactAchievementDetailSurface>
      ) : qamProvider !== undefined ? (
        <DeckyQamResourceScreen provider={providerName} eyebrow={destination.gameTitle} title={t("achievementDetails")}
          loading="qamStateLoadingDetails" error={loader.error}
          missing={loader.error === undefined && (loader.status === "error" || isRenderableGameDetailState(loader)) ? t("detailUnavailable") : undefined}
          onRetry={isRenderableGameDetailState(loader) ? undefined : () => retry(value => value + 1)}
          onSignIn={target => openQamAccount(qamProvider, target)} onBack={onBack} />
      ) : (
        <DeckyCompactLoadingState
          steamTheme={destination.providerId === STEAM_PROVIDER_ID}
          description={loader.error?.userMessage ?? (
            destination.providerId === STEAM_PROVIDER_ID
              ? "Fetching the Steam achievement and SteamHunters data."
              : "Fetching achievement details from RetroAchievements."
          )}
          isError={loader.status === "error" || isRenderableGameDetailState(loader)}
          onCancel={onBack}
          title={loader.status === "error" || isRenderableGameDetailState(loader)
            ? "Achievement unavailable"
            : "Loading achievement details..."}
        />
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
  const previousCompactNavigation = useRef(compactNavigation);
  const previousNativeProviderMenu = useRef(nativeProviderMenu);
  const nativeSettingsEntry = useRef<HTMLElement | null>(null);
  const addProviderEntry = useRef<HTMLElement | null>(null);
  const providerSettingsEntry = useRef<HTMLElement | null>(null);
  const psnProviderEntry = useRef<HTMLElement | null>(null);
  const psnViewer = readDeckySteamShortcutViewer();
  const psnStatus = useSyncExternalStore(subscribePsnAccount, () => {
    if (psnViewer === undefined || readPsnAccount(psnViewer) === undefined) return "disconnected";
    return psnNeedsReconnect(psnViewer) ? "reconnect" : "connected";
  });
  useEffect(() => {
    if (psnViewer !== undefined) void loadPsnAccountStatus(psnViewer);
  }, [psnViewer]);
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
  const openProviderDashboard = useCallback((providerId: ProviderId) => {
    void deckyDiagnosticLogger.record({ event: "provider_opened", providerId, entryPoint: "qam" });
    // A chooser selection must never reuse a previous provider's transient
    // loading state or cached promise, including when Back and A are batched
    // by GamepadUI before React commits the chooser in between.
    clearDeckyCompactSessionResources();
    setDeckyCompactNavigation({ kind: "provider-dashboard", providerId });
  }, []);
  const openCompactAchievementModal = useCallback((target: {
    readonly providerId: ProviderId;
    readonly gameId: string;
    readonly gameTitle: string;
    readonly achievementId: string;
    readonly onDismiss?: () => void;
  }) => {
    const origin = compactNavigation;
    openDeckyAchievementDetailModal({
      providerId: target.providerId,
      gameId: target.gameId,
      achievementId: target.achievementId,
      compactContext: {
        onDismiss: () => {
          if (target.onDismiss !== undefined) target.onDismiss();
          else requestDeckyCompactFocusRestore();
        },
        onViewGame: () => {
          if (origin.kind === "game" && origin.providerId === target.providerId && origin.gameId === target.gameId) {
            requestDeckyCompactFocusRestore();
            return;
          }
          setDeckyCompactNavigation(buildDeckyCompactAchievementModalGameDestination(origin, target));
        },
      },
    });
  }, [compactNavigation]);
  const [providerListHasReceivedFocus, setProviderListHasReceivedFocus] = useState(false);
  const providerInitialFocusTargetRef = useRef<HTMLElement | null>(null);
  const providerConfigsSignature = `${providerConfigs.retroAchievements?.username ?? ""}:${providerConfigs.retroAchievements?.hasApiKey ? 1 : 0}:${providerConfigs.steam?.steamId64 ?? ""}:${providerConfigs.steam?.hasApiKey ? 1 : 0}`;
  const enabledProviders = useMemo(() => getDeckyProviderOptions(providerConfigs), [providerConfigs]);
  const visibleProviders = useMemo(
    () => enabledProviders.filter(provider => provider.enabled && provider.connected),
    [enabledProviders],
  );
  const noConfiguredProviders = visibleProviders.length === 0 && psnStatus === "disconnected";
  const openProviderSettings = (onClose: () => void): void => {
    const settingsProviders = visibleProviders.map(({ id }) => id)
      .filter((id): id is SettingsProvider => id === "retroachievements" || id === "steam");
    if (psnStatus !== "disconnected") settingsProviders.push("playstation");
    openDeckyNativeProviderSettingsModal({ settingsProviders, onClose });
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

  const openProviderFullScreenView = useCallback((
    providerId: string,
    view: "profile" | "achievement-history" | "completion-progress",
  ) => {
    dispatchDeckyScrollReset("dashboard");
    void platform.navigation?.go({
      view,
      providerId,
      surface: "full-screen",
    });
  }, []);

  useEffect(() => {
    const previousSignature = lastProviderConfigsSignature.current;
    lastProviderConfigsSignature.current = providerConfigsSignature;

    if (previousSignature === undefined || previousSignature === providerConfigsSignature) {
      return;
    }

    resetDeckyCompactAchievementPageState();
    resetDeckyQamAllGamesState();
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
      {selectedAchievement !== undefined ? (
        <CompactAchievementDetailScreen
          destination={selectedAchievement}
          onBack={() => {
            returnFromCompactDestination();
          }}
          onOpenCompactGame={() => {
            setDeckyCompactNavigation({
              kind: "game",
              providerId: selectedAchievement.providerId,
              gameId: selectedAchievement.gameId,
              gameTitle: selectedAchievement.gameTitle,
              returnToAchievement: {
                achievementId: selectedAchievement.achievementId,
                parent: selectedAchievement.parent,
                ...(selectedAchievement.achievementListParent !== undefined
                  ? { achievementListParent: selectedAchievement.achievementListParent }
                  : {}),
                ...(selectedAchievement.fromAllGames ? { fromAllGames: true } : {}),
                ...(selectedAchievement.returnToParentGame ? { returnToParentGame: selectedAchievement.returnToParentGame } : {}),
              },
            });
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
            onOpenAchievementDetail={(achievementId, onClose) => {
              openCompactAchievementModal({
                providerId: selectedGame.providerId,
                gameId: selectedGame.gameId,
                achievementId,
                gameTitle: selectedGame.gameTitle,
                ...(onClose !== undefined ? { onDismiss: onClose } : {}),
              });
            }}
          />
        </>
  ) : (
        <>
          {compactNavigation.kind === "provider-menu" ? (
            <DeckyNativeProviderMenuPage destination={compactNavigation} onBack={returnFromCompactDestination}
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
                      // Prefer RA only on first entry; afterward native focus should resume the last card.
                      {...(!providerListHasReceivedFocus
                        ? { navEntryPreferPosition: NavEntryPositionPreferences.PREFERRED_CHILD }
                        : {})}
                      preferredFocus
                      data-ac-qam-provider-menu-group={!nativeProviderMenu ? "true" : undefined}
                      data-ac-qam-provider-stack={!nativeProviderMenu ? "true" : undefined}
                    >
                      <DeckyQamProviderGroup label={t("qamProviders")} palette={settings.theme}>
                        {visibleProviders.map((provider, index) => (
                          <ProviderLauncherCard
                            key={provider.id}
                            native={nativeProviderMenu}
                            providerId={provider.id}
                            iconSrc={provider.iconSrc}
                            label={provider.label}
                            preferredFocus={index === 0}
                            onFocused={() => setProviderListHasReceivedFocus(true)}
                            {...(index === 0 ? { elementRef: setProviderInitialFocusTarget } : {})}
                            onClick={() => openProviderDashboard(provider.id)}
                          />
                        ))}
                        {psnStatus !== "disconnected" && <ProviderLauncherCard
                          native={nativeProviderMenu}
                          providerId="playstation"
                          iconSrc={undefined}
                          label="PlayStation"
                          preferredFocus={visibleProviders.length === 0}
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          elementRef={element => {
                            psnProviderEntry.current = element;
                            if (visibleProviders.length === 0 && element) setProviderInitialFocusTarget(element);
                          }}
                          onClick={() => openDeckyNativeProviderSettingsModal({
                            initialProvider: "playstation",
                            onClose: () => requestDeckySteamGamepadFocusAfterMount(psnProviderEntry.current ?? addProviderEntry.current),
                          })}
                        />}
                        <ProviderMenuAction
                          label={t("qamAddProvider")}
                          preferredFocus={noConfiguredProviders}
                          elementRef={element => {
                            addProviderEntry.current = element;
                            if (noConfiguredProviders && element) setProviderInitialFocusTarget(element);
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
                key={selectedProviderId}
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
                  openCompactAchievementModal({
                    providerId: target.game.providerId,
                    gameId: target.game.gameId,
                    achievementId: target.achievement.achievementId,
                    gameTitle: target.game.title,
                  });
                }}
                onOpenProfile={(providerId) => {
                  openProviderFullScreenView(providerId, "profile");
                }}
                onOpenAchievementHistory={(providerId) => {
                  openProviderFullScreenView(providerId, "achievement-history");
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
