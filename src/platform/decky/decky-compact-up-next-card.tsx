import { almostLeft } from "./ac-completion-progress";
import { resolveDeckyUpNextLabel } from "./decky-up-next-label";
import { DeckyUpNextPinIcon } from "./decky-up-next-pin-icon";
import { DeckyCompactUpNextContent } from "./decky-compact-up-next-content";
import { createUpNextPinAction } from "./decky-up-next-pin-action";
import { isAchievementCompleteForPin } from "./decky-game-overview-recommendations";
import { useDeckyUpNextSnapshot } from "./decky-up-next-snapshot";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { Field, Focusable, GamepadButton, PanelSection, ProgressBar, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import { moveDeckyQamHomeFocus, moveDeckyQamHomeFocusToTab } from "./decky-qam-home";
import type { ResourceState } from "@core/cache";
import type { GameDetailSnapshot, RecentlyPlayedGame } from "@core/domain";
import type { RetroAchievementsAchievementMode } from "@core/settings";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefCallback } from "react";
import { getSteamHuntersGameEnrichment } from "../../providers/steamhunters";
import { loadDeckyGameDetailState, loadDeckySteamHuntersEnrichedGameDetail } from "./decky-app-services";
import type { CompactAchievementTarget } from "./decky-compact-achievement-model";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { DeckyGameArtwork } from "./decky-game-artwork";
import { buildSteamPinMenu } from "./decky-steam-pin-menu";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { DeckyOverviewMenuButton } from "./decky-overview-controls";
import { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import {
  buildRetroAchievementsGoalSettingsMenuItem,
  type DeckyOverviewMenuItem,
} from "./decky-overview-menu-model";
import { achievementCompanionQamTheme as theme } from "./decky-qam-theme";
import { getRetroAchievementsModeGameProgress } from "./decky-retroachievements-mode-progress";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t } from "./native-localization";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { getSteamQamCoverArtworkSources } from "./decky-steam-game-artwork";
import {
  loadDeckyCompactGameState,
  loadDeckyCompactRecommendationGameState,
  readDeckyCompactGameState,
  readDeckyCompactRecommendationGameState,
  writeDeckyCompactGameState,
} from "./decky-compact-session-resources";
import {
  buildDeckyCompactUpNextModel,
  selectDeckyCompactUpNextCandidates,
  shouldAdvanceDeckyCompactUpNextCandidate,
} from "./decky-compact-up-next-model";

const AUTOMATIC_RETRY_DELAY_MS = 1_800;

const heroArtworkStyles = `
  [data-ac-qam-home-hero-art],
  [data-ac-qam-home-hero-art] > span {
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    overflow: visible !important;
  }
  [data-ac-qam-home-hero-art] > span {
    display: grid;
    place-items: center;
  }
  [data-ac-qam-home-hero-art] img {
    width: auto !important;
    height: auto !important;
    max-width: 100%;
    max-height: 100%;
    border-radius: .375rem;
  }
  [data-ac-qam-home-hero-art] > svg,
  [data-ac-qam-home-hero-art] [data-ac-game-artwork-fallback] {
    width: 2rem !important;
    height: 2rem !important;
    border-radius: .375rem;
  }
  [data-ac-native-compact-up-next] [data-ac-qam-home-hero-art] {
    display: inline-grid;
    place-items: center;
    width: 3.25rem;
    height: 4.25rem;
    flex-shrink: 0;
    border-radius: .5rem;
    background: ${theme.color.surface};
  }
  [data-ac-responsive-layout="compact"] [data-ac-native-compact-up-next] [data-ac-qam-home-hero-art] {
    width: 2.75rem;
    height: 3.75rem;
  }
  [data-ac-responsive-layout="expanded"] [data-ac-native-compact-up-next] [data-ac-qam-home-hero-art] {
    width: 4rem;
    height: 5.5rem;
  }
  [data-ac-qam-home-hero-identity][role="button"]:is(.gpfocus, :focus-visible) [data-ac-qam-home-hero-art] :is(img, svg, [data-ac-game-artwork-fallback]) {
    outline: 2px solid var(--ac-provider-ink, ${theme.color.textPrimary});
    outline-offset: 1px;
  }
`;

function unavailableState(cause?: unknown): ResourceState<GameDetailSnapshot> {
  return {
    status: "error",
    error: {
      kind: "unknown",
      userMessage: "Recommendations unavailable.",
      retryable: true,
      ...(cause === undefined ? {} : { cause }),
    },
    isStale: false,
    isRefreshing: false,
  };
}

export type DeckyCompactUpNextControl = "game" | "recommendation" | "achievements" | "pin" | "options";

export interface DeckyCompactUpNextFocusTargetProps {
  readonly elementRef?: RefCallback<HTMLDivElement>;
  readonly onActivated: (element: HTMLElement) => void;
  readonly onFocused: (element: HTMLElement) => void;
  readonly preferredFocus: boolean;
  readonly scrollOnFocus?: boolean;
}

export interface DeckyCompactUpNextCardProps {
  readonly providerId: string;
  readonly native?: boolean;
  readonly home?: boolean;
  readonly games: readonly RecentlyPlayedGame[];
  readonly activeGameId?: string;
  readonly initialHomeGameId?: string;
  readonly achievementMode: RetroAchievementsAchievementMode;
  readonly onOpenGame?: (game: RecentlyPlayedGame) => void;
  readonly onOpenAchievementDetail: (target: CompactAchievementTarget) => void;
  readonly onOpenAchievements: (game: RecentlyPlayedGame, achievementId?: string) => void;
  readonly onCancel: () => void;
  readonly onHomeActionDirection?: (event: GamepadEvent) => void;
  readonly onHomeGameDirection?: (event: GamepadEvent) => void;
  readonly onHomeGameChange?: (gameId: string | undefined) => void;
  readonly onOpenGameInfo?: (onClose: () => void) => void;
  readonly onOpenLibrary?: () => void;
  readonly getFocusTargetProps: (
    control: DeckyCompactUpNextControl,
    gameId: string,
    unavailableControls?: readonly DeckyCompactUpNextControl[],
  ) => DeckyCompactUpNextFocusTargetProps;
}

function percent(unlocked: number, total: number | undefined, fallback: number | undefined): number | undefined {
  if (fallback !== undefined && Number.isFinite(fallback)) return Math.max(0, Math.min(100, Math.round(fallback)));
  return total !== undefined && total > 0 ? Math.max(0, Math.min(100, Math.round(unlocked / total * 100))) : undefined;
}

function formatCount(unlocked: number, total: number | undefined): string {
  return total === undefined ? `${unlocked.toLocaleString()} unlocked` : `${unlocked.toLocaleString()} / ${total.toLocaleString()} achievements`;
}

function lineClamp(lines: number): CSSProperties {
  return { overflow: "hidden", display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical" };
}

function Initials({ title }: { readonly title: string }): JSX.Element {
  const value = title.trim().split(/\s+/u).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "AC";
  return <span aria-hidden="true" style={{ width: 46, height: 46, flex: "0 0 46px", display: "grid", placeItems: "center", borderRadius: theme.radius.small, border: `1px solid ${theme.color.borderSubtle}`, background: theme.surface.contentStat, color: theme.color.accent, fontSize: 13, fontWeight: 800 }}>{value}</span>;
}

function SecondaryAction({ label, children, onActivate, onCancel, onGamepadDirection, targetProps, actionDescription }: {
  readonly label: string;
  readonly actionDescription?: string;
  readonly children: ReactNode;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
  readonly targetProps: DeckyCompactUpNextFocusTargetProps;
}): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  useDeckyVisualFocusState(ref, setFocused);
  const activate = (): void => {
    if (ref.current !== null) targetProps.onActivated(ref.current);
    onActivate();
  };
  return <Focusable noFocusRing role="button" tabIndex={0} aria-label={label} {...(actionDescription ? { onOKActionDescription: actionDescription } : {})} preferredFocus={targetProps.preferredFocus}
    ref={(node) => { ref.current = node; targetProps.elementRef?.(node); }} onActivate={activate} onClick={activate} onCancel={onCancel}
    {...(onGamepadDirection !== undefined ? { onGamepadDirection } : {})}
    onGamepadFocus={() => {
      setFocused(true);
      if (ref.current !== null) {
        if (targetProps.scrollOnFocus !== false) scrollDeckyFocusTargetIntoView(ref.current);
        targetProps.onFocused(ref.current);
      }
    }} onGamepadBlur={() => setFocused(false)}
    style={{ minHeight: 44, minWidth: 0, padding: "0 12px", borderRadius: theme.radius.small, border: `1px solid ${focused ? theme.focus.compactBorder : theme.color.borderSubtle}`,
      background: focused ? theme.surface.focusedContentStat : theme.surface.contentStat, boxShadow: focused ? theme.focus.compactShadow : "none",
      color: theme.color.textPrimary, fontSize: 13, fontWeight: 750, display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box" }}>{children}</Focusable>;
}

export function DeckyCompactUpNextCard({
  providerId, native = false, home = false, games, activeGameId, initialHomeGameId, achievementMode,
  onOpenGame, onOpenAchievementDetail, onOpenAchievements, onCancel, getFocusTargetProps, onHomeActionDirection, onHomeGameDirection,
  onHomeGameChange, onOpenGameInfo, onOpenLibrary,
}: DeckyCompactUpNextCardProps): JSX.Element | null {
  const candidates = useMemo(() => selectDeckyCompactUpNextCandidates({ providerId, games, ...(activeGameId !== undefined ? { activeGameId } : {}) }), [activeGameId, games, providerId]);
  const candidateSignature = candidates.map((game) => game.gameId).join("\u0000");
  const [candidateIndex, setCandidateIndex] = useState(() => Math.max(0, candidates.findIndex(game => game.gameId === initialHomeGameId)));
  const previousCandidateSignature = useRef(candidateSignature);
  const restoredIdentityGameId = useRef(initialHomeGameId);
  const currentGame = candidates[Math.min(candidateIndex, Math.max(0, candidates.length - 1))];
  const [state, setState] = useState<ResourceState<GameDetailSnapshot>>({ status: "idle", isStale: false, isRefreshing: false });
  const [loadedGameKey, setLoadedGameKey] = useState("");
  const [loadRevision, setLoadRevision] = useState(0);
  const forceRefreshGameKeyRef = useRef<string>();
  const automaticallyRetriedGameKeysRef = useRef(new Set<string>());
  const isQuickAccessVisible = useQuickAccessVisible();
  const identityRef = useRef<HTMLDivElement | null>(null);
  const achievementsRef = useRef<HTMLDivElement | null>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);
  const recommendationRef = useRef<HTMLDivElement | null>(null);
  const [recommendationFocused, setRecommendationFocused] = useState(false);
  useDeckyVisualFocusState(recommendationRef, setRecommendationFocused);
  const preferences = useDeckyGameOverviewPreferences(providerId, currentGame?.gameId ?? "");

  useEffect(() => {
    const previous = previousCandidateSignature.current;
    if (previous === candidateSignature) return;
    previousCandidateSignature.current = candidateSignature;
    const restoredGame = restoredIdentityGameId.current;
    if (previous !== "" && !candidates.some(game => game.gameId === restoredGame)) restoredIdentityGameId.current = undefined;
    setCandidateIndex(Math.max(0, candidates.findIndex(game => game.gameId === restoredIdentityGameId.current)));
  }, [candidateSignature, candidates]);
  useLayoutEffect(() => onHomeGameChange?.(currentGame?.gameId), [currentGame?.gameId, onHomeGameChange]);
  useEffect(() => {
    if (currentGame === undefined) return;
    let active = true;
    const gameKey = JSON.stringify([providerId, currentGame.gameId]);
    const cached = readDeckyCompactGameState(providerId, currentGame.gameId)
      ?? (providerId === "retroachievements" ? readDeckyCompactRecommendationGameState(currentGame.gameId) : undefined);
    const forceRefresh = forceRefreshGameKeyRef.current === gameKey;
    setLoadedGameKey(gameKey);
    if (!forceRefresh && cached !== undefined) {
      console.debug("[Achievement Companion][QAM Up Next] cache hit", { providerId, gameId: currentGame.gameId, resource: "recommendation-game-detail", cacheStatus: cached.status });
      setState(cached);
      return () => { active = false; };
    }
    setState(cached?.data !== undefined
      ? { ...cached, isRefreshing: true }
      : { status: "loading", isStale: false, isRefreshing: false });
    console.debug("[Achievement Companion][QAM Up Next] load", { providerId, gameId: currentGame.gameId, resource: "recommendation-game-detail", cacheStatus: cached?.status ?? "miss", retry: forceRefresh });
    void (providerId === "retroachievements"
      ? loadDeckyCompactRecommendationGameState(
          currentGame.gameId,
          () => loadDeckyGameDetailState(providerId, currentGame.gameId, { forceRefresh, recommendationOnly: true, entryPoint: "qam-up-next" }),
          forceRefresh,
        )
      : loadDeckyCompactGameState(
          providerId,
          currentGame.gameId,
          () => loadDeckyGameDetailState(providerId, currentGame.gameId, { forceRefresh }),
          forceRefresh,
        ))
      .then((next) => {
        if (forceRefreshGameKeyRef.current === gameKey) forceRefreshGameKeyRef.current = undefined;
        console.debug("[Achievement Companion][QAM Up Next] load settled", { providerId, gameId: currentGame.gameId, resource: "recommendation-game-detail", status: next.status, failureKind: next.error?.kind });
        if (active) setState(next);
      })
      .catch((cause: unknown) => {
        if (forceRefreshGameKeyRef.current === gameKey) forceRefreshGameKeyRef.current = undefined;
        console.warn("[Achievement Companion][QAM Up Next] load failed", { providerId, gameId: currentGame.gameId, resource: "recommendation-game-detail", failureKind: "unknown" });
        if (active) setState(unavailableState(cause));
      });
    return () => { active = false; };
  }, [currentGame?.gameId, loadRevision, providerId]);

  const currentGameKey = currentGame === undefined ? "" : JSON.stringify([providerId, currentGame.gameId]);
  const effectiveState: ResourceState<GameDetailSnapshot> = loadedGameKey === currentGameKey
    ? state
    : { status: "loading", isStale: false, isRefreshing: false };
  const upNextSnapshot = useDeckyUpNextSnapshot(effectiveState.data);
  const model = useMemo(() => upNextSnapshot === undefined ? undefined : buildDeckyCompactUpNextModel({
    snapshot: upNextSnapshot,
    hiddenAchievementIds: preferences.hiddenAchievementIds,
    pinnedAchievement: preferences.pinnedAchievement,
    steamPinIds: preferences.steamPinIds,
    pinnedAchievementIds: preferences.pinnedAchievementIds,
    qamUpNext: preferences.qamUpNext,
    goal: preferences.retroAchievementsGoal,
    achievementMode,
  }), [achievementMode, upNextSnapshot, preferences.hiddenAchievementIds, preferences.pinnedAchievement, preferences.steamPinIds,
    preferences.pinnedAchievementIds, preferences.qamUpNext, preferences.retroAchievementsGoal]);
  const hasNextCandidate = candidateIndex + 1 < candidates.length;
  const shouldAdvance = (restoredIdentityGameId.current === undefined || restoredIdentityGameId.current !== currentGame?.gameId) && shouldAdvanceDeckyCompactUpNextCandidate({
    providerId,
    ...(activeGameId !== undefined ? { activeGameId } : {}),
    ...(currentGame !== undefined ? { currentGameId: currentGame.gameId } : {}),
    ...(model?.outcome.kind !== undefined ? { outcomeKind: model.outcome.kind } : {}),
    hasFatalError: effectiveState.status === "error" && effectiveState.data === undefined,
    hasNextCandidate,
  });
  useEffect(() => {
    if (shouldAdvance) setCandidateIndex((index) => Math.min(index + 1, candidates.length - 1));
  }, [candidates.length, shouldAdvance]);

  const retryRecommendation = (): void => {
    if (currentGame === undefined) return;
    const gameKey = JSON.stringify([providerId, currentGame.gameId]);
    forceRefreshGameKeyRef.current = gameKey;
    console.debug("[Achievement Companion][QAM Up Next] retry requested", { providerId, gameId: currentGame.gameId, resource: "recommendation-game-detail" });
    setLoadRevision((revision) => revision + 1);
  };

  useEffect(() => {
    if (
      currentGame === undefined
      || providerId === "retroachievements"
      || shouldAdvance
      || effectiveState.status !== "error"
      || effectiveState.data !== undefined
      || effectiveState.error?.retryable === false
      || effectiveState.error?.kind === "rate_limit"
      || automaticallyRetriedGameKeysRef.current.has(currentGameKey)
    ) {
      return;
    }
    automaticallyRetriedGameKeysRef.current.add(currentGameKey);
    const ownerWindow = recommendationRef.current?.ownerDocument.defaultView ?? window;
    const timer = ownerWindow.setTimeout(retryRecommendation, AUTOMATIC_RETRY_DELAY_MS);
    return () => ownerWindow.clearTimeout(timer);
  }, [currentGame?.gameId, currentGameKey, effectiveState, providerId, shouldAdvance]);

  useEffect(() => {
    if (providerId !== "steam" || model?.outcome.kind !== "suggestion" || getSteamHuntersGameEnrichment(model.snapshot) !== undefined) return;
    let active = true;
    void loadDeckySteamHuntersEnrichedGameDetail(model.snapshot).then((snapshot) => {
      if (active && snapshot !== model.snapshot) setState((current) => {
        const next = { ...current, data: snapshot };
        writeDeckyCompactGameState(providerId, snapshot.game.gameId, next);
        return next;
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [model, providerId]);

  const suggestion = model?.outcome.kind === "suggestion" ? model.outcome.suggestion : undefined;
  const recommendationActionable = effectiveState.status !== "idle" && effectiveState.status !== "loading" && !shouldAdvance
    && (suggestion !== undefined || effectiveState.status === "error" && effectiveState.data === undefined || model?.outcome.kind === "all-hidden");
  const loading = effectiveState.status === "idle" || effectiveState.status === "loading" || shouldAdvance;
  const pinAction = createUpNextPinAction(suggestion, achievementMode, preferences.canPin
    ? id => preferences.toggleQamPinnedAchievement(id, achievementMode) : undefined);
  const unavailableControls: readonly DeckyCompactUpNextControl[] = [
    ...(!recommendationActionable && !(home && loading) ? ["recommendation" as const] : []),
    ...(home || pinAction === undefined ? ["pin" as const] : []),
  ];
  const achievementsTargetProps = getFocusTargetProps("achievements", currentGame?.gameId ?? "", unavailableControls);
  const identityTargetProps = onOpenGame === undefined ? undefined : getFocusTargetProps("game", currentGame?.gameId ?? "", unavailableControls);
  useLayoutEffect(() => {
    if (!isQuickAccessVisible || currentGame === undefined) return;
    if (identityTargetProps?.preferredFocus) return requestDeckySteamGamepadFocusAfterMount(identityRef.current);
    if (achievementsTargetProps.preferredFocus) return requestDeckySteamGamepadFocusAfterMount(achievementsRef.current);
  }, [isQuickAccessVisible, currentGame?.gameId, achievementsTargetProps.preferredFocus, identityTargetProps?.preferredFocus]);
  if (currentGame === undefined) return null;
  const displayedGame = model?.snapshot.game ?? currentGame;
  const identityStatus = activeGameId === displayedGame.gameId ? t("qamHomeNowPlaying") : t("qamHomeLastPlayed");
  const activateGame = (): void => {
    if (identityRef.current !== null) identityTargetProps?.onActivated(identityRef.current);
    onOpenGame?.(displayedGame);
  };
  const identityAction = identityTargetProps === undefined ? undefined : {
    ref: (node: HTMLDivElement | null) => {
      identityRef.current = node;
      identityTargetProps.elementRef?.(node);
    },
    role: "button",
    tabIndex: 0,
    noFocusRing: true,
    "aria-label": `${identityStatus} · ${displayedGame.title}`,
    preferredFocus: identityTargetProps.preferredFocus,
    onOKActionDescription: t("qamGameTitle"),
    onActivate: activateGame,
    onClick: activateGame,
    onCancel,
    onGamepadFocus: () => {
      const node = identityRef.current;
      if (node === null) return;
      if (identityTargetProps.scrollOnFocus !== false) {
        if (home) scrollDeckyFocusTargetToTop(node, () => node.matches(".gpfocus, :focus"));
        else scrollDeckyFocusTargetIntoView(node);
      }
      identityTargetProps.onFocused(node);
    },
  };
  const progress = providerId === "retroachievements"
    ? getRetroAchievementsModeGameProgress(displayedGame, achievementMode) ?? displayedGame.summary
    : displayedGame.summary;
  const remaining = almostLeft(progress.unlockedCount, progress.totalCount);
  const leftLabel = remaining ? t("almostLeft", { count: remaining }) : undefined;
  const completionPercent = percent(progress.unlockedCount, progress.totalCount, progress.completionPercent);
  const recommendationsUnavailable = effectiveState.status === "error" && effectiveState.data === undefined;
  const recommendationLabel = suggestion?.selectedQamUpNext ? t("upNext") : resolveDeckyUpNextLabel(suggestion, providerId, preferences.retroAchievementsGoal);
  const recommendationTargetProps = getFocusTargetProps("recommendation", currentGame.gameId, unavailableControls);
  const openAchievements = (): void => onOpenAchievements(currentGame, suggestion?.achievement.achievementId);
  const openDetails = (): void => {
    if (suggestion === undefined) return;
    onOpenAchievementDetail({ game: {
      providerId: displayedGame.providerId,
      gameId: displayedGame.gameId,
      title: displayedGame.title,
      ...(displayedGame.platformLabel !== undefined ? { platformLabel: displayedGame.platformLabel } : {}),
      ...(displayedGame.coverImageUrl !== undefined ? { coverImageUrl: displayedGame.coverImageUrl } : {}),
    }, achievement: suggestion.achievement });
  };
  const activateRecommendation = (): void => {
    if (recommendationRef.current !== null) recommendationTargetProps.onActivated(recommendationRef.current);
    if (recommendationsUnavailable) retryRecommendation();
    else if (model?.outcome.kind === "all-hidden") preferences.restoreAllSuggestions();
    else if (suggestion !== undefined) openDetails();
  };
  const skip = (): void => {
    if (suggestion === undefined) return;
    if (suggestion.selectedQamUpNext) preferences.setQamUpNext(null);
    preferences.hideSuggestion(suggestion.achievement.achievementId);
  };
  const menuItems: readonly DeckyOverviewMenuItem[] = [
    ...buildSteamPinMenu(upNextSnapshot, preferences),
    ...(pinAction === undefined ? [] : [{ key: "pin", label: t(pinAction.pinned ? "unpin" : "pin"), onSelect: pinAction.activate }]),
    ...(suggestion === undefined || !preferences.canSetQamUpNext || isAchievementCompleteForPin(suggestion.achievement, achievementMode) ? [] : [{
      key: "up-next", label: t(suggestion.selectedQamUpNext ? "removeNext" : "setNext"),
      onSelect: () => preferences.setQamUpNext(suggestion.selectedQamUpNext
        ? null : { achievementId: suggestion.achievement.achievementId, completionMode: achievementMode }),
    }]),
    ...(providerId === "retroachievements" ? [buildRetroAchievementsGoalSettingsMenuItem({
      globalGoal: preferences.globalRetroAchievementsGoal,
      ...(preferences.retroAchievementsGoalOverride !== undefined
        ? { gameGoalOverride: preferences.retroAchievementsGoalOverride }
        : {}),
      onSetGlobalGoal: preferences.setGlobalRetroAchievementsGoal,
      onSetGameGoalOverride: preferences.setRetroAchievementsGameGoal,
    })] : []),
    { key: "manage", label: `Manage Suggestions (${model?.hiddenAchievements.length ?? 0} hidden)`, items: model?.hiddenAchievements.length
      ? model.hiddenAchievements.map((achievement) => ({ key: `restore:${achievement.achievementId}`, label: `Restore ${achievement.title}`, tone: "positive" as const, onSelect: () => preferences.restoreSuggestion(achievement.achievementId) }))
      : [{ key: "none", label: "No hidden suggestions" }] },
    { key: "restore-all", label: "Restore All Suggestions", tone: "positive", onSelect: () => preferences.restoreAllSuggestions() },
    ...(suggestion === undefined ? [] : [{ key: "skip", label: "Skip Current Suggestion", tone: "destructive" as const, onSelect: skip }]),
    ...(onOpenGameInfo === undefined ? [] : [{ key: "game-info", label: t("qamGameInfo"),
      onSelect: (navigation: Parameters<NonNullable<DeckyOverviewMenuItem["onSelect"]>>[0]) => onOpenGameInfo(() => navigation.restoreCurrent("game-info")) }]),
  ];
  const artworkUrl = displayedGame.coverImageUrl ?? displayedGame.boxArtImageUrl ?? displayedGame.systemIconUrl;
  const homeArtwork = providerId === "steam" ? getSteamQamCoverArtworkSources(displayedGame)
    : { src: artworkUrl, fallbackSrc: displayedGame.systemIconUrl };
  const statusText = loading ? undefined : effectiveState.status === "error" && effectiveState.data === undefined
    ? effectiveState.error?.userMessage ?? "Recommendations unavailable"
    : model?.outcome.kind === "completed"
      ? providerId === "steam" ? "Perfected" : `${preferences.retroAchievementsGoal === "beat" ? "Beat" : "Master"} goal complete`
      : model?.outcome.kind === "all-hidden" ? "All suggestions hidden"
        : model?.outcome.kind === "empty" ? "No eligible recommendations right now." : undefined;

  const recommendationFooterActions = !recommendationActionable || suggestion === undefined || !recommendationFocused ? {} : {
          onSecondaryActionDescription: home && pinAction ? pinAction.label : "Skip",
          onOptionsActionDescription: onOpenLibrary ? t("qamHomeAllGames") : "List",
          onSecondaryButton: (event: GamepadEvent) => {
            event.preventDefault(); event.stopPropagation();
            if (!event.detail.is_repeat) {
              if (home && pinAction) pinAction.activate();
              else skip();
            }
          },
          onOptionsButton: (event: GamepadEvent) => {
            event.preventDefault();
            event.stopPropagation();
            if (!event.detail.is_repeat) {
              if (recommendationRef.current !== null) recommendationTargetProps.onActivated(recommendationRef.current);
              if (onOpenLibrary) onOpenLibrary();
              else openAchievements();
            }
          },
        };
  const displayArtwork = artworkUrl !== undefined || displayedGame.appid !== undefined
    ? <DeckyGameArtwork compact size={46} title={displayedGame.title}
      {...(artworkUrl !== undefined ? { src: artworkUrl } : {})}
      {...(displayedGame.appid !== undefined ? { steamAppId: displayedGame.appid } : {})} />
    : <Initials title={displayedGame.title} />;
  const heroArtwork = <span data-ac-qam-home-hero-art aria-hidden="true">
    {homeArtwork.src
      ? <DeckyGameArtwork compact fluid frameless size={52} fit="contain" title={displayedGame.title} src={homeArtwork.src} fallbackSrc={homeArtwork.fallbackSrc} />
      : <DeckyQamDesignIcon name="gamepad-2" size="lg" />}
  </span>;

  if (native) {
    const count = formatCount(progress.unlockedCount, progress.totalCount);
    const summary = [
      providerId === "retroachievements" ? displayedGame.platformLabel : undefined,
      count,
      completionPercent === undefined ? undefined : `${completionPercent}%`,
    ].filter(Boolean).join(" · ");
    const suggested = suggestion?.achievement;
    const optionTarget = getFocusTargetProps("options", currentGame.gameId);
    const pinTarget = pinAction === undefined ? undefined : getFocusTargetProps("pin", currentGame.gameId);
    const gameField = <Field label={displayedGame.title} description={summary} icon={heroArtwork} focusable={false} childrenLayout="below">
      {completionPercent === undefined ? null : <ProgressBar nProgress={completionPercent} focusable={false} />}
    </Field>;
    return <Focusable data-ac-compact-up-next={providerId} data-ac-native-compact-up-next="true"
      flow-children="column" tabIndex={-1} onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }}>
      <style>{heroArtworkStyles}</style>
      <PanelSection title={suggestion === undefined ? "Up Next" : recommendationLabel}>
        {identityAction === undefined ? gameField : <Focusable data-ac-qam-home-hero-identity {...identityAction}>{gameField}</Focusable>}
        {recommendationActionable ? <DeckyNativeProviderMenuButton
          label={suggested?.title ?? statusText ?? "Up Next"}
          ariaLabel={recommendationsUnavailable ? "Recommendations unavailable. Retry" : leftLabel && suggested ? suggested.title + ". " + leftLabel : undefined}
          description={leftLabel ? <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <DeckyQamDesignIcon name="target" size="sm" />{leftLabel}</span> : suggested?.description}
          iconSrc={suggested?.badgeImageUrl}
          actionDescription={suggested !== undefined ? "Details" : recommendationsUnavailable ? "Retry" : "Restore Suggestions"}
          elementRef={(node) => {
            recommendationRef.current = node as HTMLDivElement | null;
            recommendationTargetProps.elementRef?.(recommendationRef.current);
          }}
          preferredFocus={recommendationTargetProps.preferredFocus}
          onFocused={(node) => { setRecommendationFocused(true); recommendationTargetProps.onFocused(node); }}
          footerActions={{ ...recommendationFooterActions, onGamepadBlur: () => setRecommendationFocused(false) }}
          onSelect={activateRecommendation}
        /> : <Field {...{ role: "status" }} label={loading ? "Loading Up Next" : statusText} focusable={false} />}
        <DeckyNativeProviderMenuButton label="Achievements" ariaLabel={`View achievements for ${currentGame.title}`}
          elementRef={(node) => {
            achievementsRef.current = node as HTMLDivElement | null;
            achievementsTargetProps.elementRef?.(achievementsRef.current);
          }}
          preferredFocus={achievementsTargetProps.preferredFocus} onFocused={achievementsTargetProps.onFocused}
          onSelect={(node) => { achievementsTargetProps.onActivated(node); openAchievements(); }}
        />
        {pinAction === undefined || pinTarget === undefined ? null : <DeckyNativeProviderMenuButton
          label={pinAction.label} ariaLabel={pinAction.pinned ? "Unpin achievement" : "Pin achievement"}
          elementRef={pinTarget.elementRef} preferredFocus={pinTarget.preferredFocus} onFocused={pinTarget.onFocused}
          onSelect={(node) => { pinTarget.onActivated(node); pinAction.activate(); }}
        />}
        <DeckyOverviewMenuButton label="Suggestion options" items={menuItems} compact deckyDialogButton preserveCompactSession
          preferredFocus={optionTarget.preferredFocus}
          {...(optionTarget.elementRef === undefined ? {} : { elementRef: optionTarget.elementRef })}
          onActivated={optionTarget.onActivated} onFocused={optionTarget.onFocused} />
      </PanelSection>
    </Focusable>;
  }

  const RecommendationContainer = recommendationActionable ? Focusable : "div";
  const Identity = identityAction ? Focusable : "div";
  const platformLabel = home && providerId === "steam" ? undefined : displayedGame.platformLabel;
  const platformLines = providerId === "retroachievements" && onOpenGameInfo !== undefined ? 2 : 1;
  return <section data-ac-compact-up-next={providerId} data-ac-qam-home-hero={home ? "" : undefined} style={{ display: "flex", flexDirection: "column", gap: theme.compactProfileSpacing.content, minWidth: 0 }}>
    {home ? <style>{heroArtworkStyles}</style> : null}
    <div data-ac-qam-home-hero-surface={home ? "" : undefined} style={{ width: "100%", minWidth: 0, padding: 10, display: "flex", flexDirection: "column", gap: 8, boxSizing: "border-box", borderRadius: theme.radius.medium,
      border: `1px solid ${theme.color.borderSubtle}`, background: theme.surface.contentCard, color: theme.color.textPrimary }}>
      <Identity data-ac-qam-home-hero-identity={home ? "" : undefined}
        {...(identityAction ? { ...identityAction, onGamepadDirection: (event: GamepadEvent) => {
          if (event.detail.button === GamepadButton.DIR_DOWN) {
            moveDeckyQamHomeFocus(event, recommendationActionable ? recommendationRef.current : achievementsRef.current);
          } else if (event.detail.button === GamepadButton.DIR_LEFT) {
            moveDeckyQamHomeFocusToTab(event);
          } else {
            onHomeGameDirection?.(event);
          }
        } } : {})}
        style={{ display: "grid", gridTemplateColumns: "46px minmax(0, 1fr)", alignItems: "center", gap: 9, minWidth: 0,
          ...(identityAction ? { cursor: "pointer" } : {}) }}>
        {home ? heroArtwork : displayArtwork}
        <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
          {home && onOpenGameInfo === undefined ? <span data-ac-qam-home-hero-eyebrow>{identityStatus}</span> : null}
          <strong title={displayedGame.title} style={{ ...lineClamp(2), fontSize: theme.type.roomy.title, fontWeight: 800, lineHeight: 1.2 }}>{displayedGame.title}</strong>
          {home || providerId === "retroachievements" && platformLabel ? <span data-ac-qam-home-hero-platform={home ? "" : undefined}
            style={{ ...lineClamp(platformLines), overflowWrap: "anywhere", color: theme.color.textMuted, fontSize: theme.type.compact.metadata, lineHeight: 1.2 }}>
            {platformLabel ?? (home && progress.totalCount !== undefined
                ? `${formatNativeSteamNumber(progress.unlockedCount)} / ${formatNativeSteamNumber(progress.totalCount)}`
                : formatCount(progress.unlockedCount, progress.totalCount))}
          </span> : null}
        </div>
        {home && completionPercent !== undefined ? <div data-ac-qam-home-hero-ring role="progressbar"
          aria-label={formatCount(progress.unlockedCount, progress.totalCount)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completionPercent}
          style={{ "--ac-qam-home-ring-progress": `${completionPercent}%` } as CSSProperties}>
          <span>{formatNativeSteamPercent(completionPercent / 100)}</span>
        </div> : null}
      </Identity>
      {!home ? <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, minWidth: 0, color: theme.color.textSecondary, fontSize: 13, fontWeight: 700, lineHeight: 1.1 }}>
          <span style={{ minWidth: 0, whiteSpace: "nowrap" }}>{formatCount(progress.unlockedCount, progress.totalCount)}</span>
          {completionPercent !== undefined ? <span style={{ flexShrink: 0 }}>{completionPercent}%</span> : null}
        </div>
        {completionPercent !== undefined ? <div aria-label={`${completionPercent}% complete`} style={{ width: "100%", height: 4, overflow: "hidden", borderRadius: theme.radius.pill, background: theme.surface.progressTrack }}><span style={{ display: "block", width: `${completionPercent}%`, height: "100%", background: theme.surface.progressFill }} /></div> : null}
      </div> : null}
      <RecommendationContainer data-ac-qam-home-hero-next={home ? "" : undefined}
        data-ac-qam-home-control={home && recommendationActionable ? "" : undefined}
        role={recommendationActionable ? "button" : "status"} tabIndex={recommendationActionable ? 0 : -1} aria-label={recommendationsUnavailable ? "Recommendations unavailable. Retry" : suggestion === undefined ? statusText ?? "Loading recommendation" : `${suggestion.achievement.title}. ${leftLabel ?? suggestion.achievement.description ?? ""}`}
        {...(recommendationActionable ? { noFocusRing: true, preferredFocus: recommendationTargetProps.preferredFocus } : {})} ref={(node) => { recommendationRef.current = node; recommendationTargetProps.elementRef?.(recommendationActionable ? node : null); }}
        {...(recommendationActionable ? { onActivate: activateRecommendation, onClick: activateRecommendation, onOKActionDescription: suggestion !== undefined ? "Details" : recommendationsUnavailable ? "Retry" : "Restore Suggestions" } : {})} {...(recommendationActionable ? { onCancel } : {})}
        {...(recommendationActionable && home ? { onGamepadDirection: (event: GamepadEvent) => {
          if (event.detail.button === GamepadButton.DIR_DOWN) moveDeckyQamHomeFocus(event, achievementsRef.current);
          if (event.detail.button === GamepadButton.DIR_UP && identityAction) moveDeckyQamHomeFocus(event, identityRef.current);
        } } : {})}
        {...recommendationFooterActions}
        {...(recommendationActionable ? { onGamepadFocus: () => {
          setRecommendationFocused(true);
          if (recommendationRef.current !== null) {
            if (recommendationTargetProps.scrollOnFocus !== false) {
              if (home) scrollDeckyFocusTargetToTop(recommendationRef.current, () => recommendationRef.current?.matches(".gpfocus, :focus") === true);
              else scrollDeckyFocusTargetIntoView(recommendationRef.current);
            }
            recommendationTargetProps.onFocused(recommendationRef.current);
          }
        }, onGamepadBlur: () => setRecommendationFocused(false) } : {})}
        style={{ minWidth: 0, padding: "8px 9px", boxSizing: "border-box", borderRadius: theme.radius.small,
          border: `1px solid ${recommendationActionable && recommendationFocused ? theme.focus.compactBorder : theme.color.borderSubtle}`, background: recommendationFocused ? theme.surface.focusedContentStat : theme.surface.contentStat,
          boxShadow: recommendationFocused ? theme.focus.compactShadow : "none", display: "flex", flexDirection: "column", gap: 6 }}>
        {loading ? <div aria-label="Loading Up Next" style={{ display: "flex", flexDirection: "column", gap: 7 }}><span style={{ width: 62, height: 7, borderRadius: theme.radius.pill, background: theme.surface.progressTrack }} /><span style={{ width: "72%", height: 12, borderRadius: 4, background: theme.surface.interactive }} /><span style={{ width: "92%", height: 9, borderRadius: 4, background: theme.surface.progressTrack }} /></div>
          : suggestion !== undefined ? <DeckyCompactUpNextContent leftLabel={leftLabel} label={recommendationLabel} achievement={suggestion.achievement} homeDensity={home} />
            : <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 4, minWidth: 0 }}><strong style={{ fontSize: 13 }}>{statusText}</strong>{recommendationsUnavailable ? <span style={{ color: theme.color.accent, fontSize: 13, fontWeight: 800 }}>Retry</span> : model?.outcome.kind === "all-hidden" ? <span style={{ color: theme.color.textMuted, fontSize: 13 }}>A Restore Suggestions</span> : null}</div>}
      </RecommendationContainer>
      <Focusable data-ac-qam-home-hero-actions={home ? "" : undefined} flow-children="left-right" noFocusRing tabIndex={-1}
        style={{ display: "grid", gridTemplateColumns: !home && pinAction ? "minmax(0, 1fr) 44px 48px" : "minmax(0, 1fr) 48px", gap: 7, minWidth: 0 }}>
        <SecondaryAction label={`View achievements for ${currentGame.title}`} onActivate={openAchievements} onCancel={onCancel}
          {...(onHomeActionDirection ? { onGamepadDirection: (event: GamepadEvent) => {
            if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocusToTab(event);
            else if (event.detail.button === GamepadButton.DIR_RIGHT) moveDeckyQamHomeFocus(event, optionsRef.current);
            else onHomeActionDirection(event);
          } } : {})}
          targetProps={{ ...achievementsTargetProps, elementRef: (node) => { achievementsRef.current = node; achievementsTargetProps.elementRef?.(node); } }}>
          {home ? <><DeckyQamDesignIcon name="trophy" size="sm" /><span>{t("achievements")}</span></> : "Achievements"}
        </SecondaryAction>
        {!home && pinAction ? <SecondaryAction actionDescription={pinAction.label} label={pinAction.pinned ? "Unpin achievement" : "Pin achievement"} onActivate={pinAction.activate} onCancel={onCancel} targetProps={getFocusTargetProps("pin", currentGame.gameId)}><DeckyUpNextPinIcon filled={pinAction.pinned} /></SecondaryAction> : null}
        {(() => {
          const optionTargetProps = getFocusTargetProps("options", currentGame.gameId);
          return <DeckyOverviewMenuButton label="Suggestion options" displayLabel={home ? <DeckyQamDesignIcon name="ellipsis" /> : <span aria-hidden="true" style={{ fontSize: 16, letterSpacing: 2 }}>•••</span>} items={menuItems} compact preserveCompactSession minHeight={44} onCancel={onCancel}
            {...(onHomeActionDirection ? { onGamepadDirection: (event: GamepadEvent) => {
              if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocus(event, achievementsRef.current);
              else onHomeActionDirection(event);
            } } : {})}
            preferredFocus={optionTargetProps.preferredFocus}
            elementRef={(node) => { optionsRef.current = node; optionTargetProps.elementRef?.(node); }}
            onActivated={optionTargetProps.onActivated}
            onFocused={optionTargetProps.onFocused} />;
        })()}
      </Focusable>
    </div>
  </section>;
}
