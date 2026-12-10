import { DialogButton, Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import type { GameDetailSnapshot } from "@core/domain";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { initialDeckyGameDetailState, loadDeckyGameDetailState, loadDeckySteamHuntersEnrichedGameDetail } from "./decky-app-services";
import { buildDeckyAchievementModalModel, type DeckyAchievementModalMetric } from "./decky-achievement-detail-modal-model";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, DeckyModalTabs, getDeckyModalTabStyle } from "./decky-modal-scroll";
import { applyAchievementCompanionTheme } from "./decky-theme-palette";
import { readDeckySettings } from "./decky-settings";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { isAchievementCompleteForPin } from "./decky-game-overview-recommendations";
import { DeckyOverviewMenuButton } from "./decky-overview-controls";
import { achievementCompanionQamTheme as theme } from "./decky-qam-theme";
import { raRecipes, raTheme } from "./ra-theme";
import { getSteamHuntersGameEnrichment } from "../../providers/steamhunters";
import { useAsyncResourceState } from "./useAsyncResourceState";
import calendarIconUrl from "./assets/calendar.svg";
import clockIconUrl from "./assets/clock.svg";
import usersIconUrl from "./assets/users.svg";
import pieChartIconUrl from "./assets/pie-chart.svg";
import { DeckySteamHuntersIcon } from "./decky-steam-icons";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { nativeSteamText as t } from "./native-localization";

const metricStyle: CSSProperties = {
  display: "flex", flexDirection: "column", alignItems: "start", gap: 2, minWidth: 0,
  padding: "6px 10px", borderRadius: 4, background: "rgba(255, 255, 255, .06)",
};

function getMetricColor(tone: DeckyAchievementModalMetric["tone"]): string {
  if (tone === "positive") return theme.color.success;
  if (tone === "hardcore") return raTheme.color.hardcore;
  if (tone === "softcore") return raTheme.color.softcore;
  if (tone === "warning") return theme.color.warning;
  if (tone === "danger") return theme.color.danger;
  return theme.color.textSecondary;
}

function MetricIcon({ metric }: { readonly metric: DeckyAchievementModalMetric }): JSX.Element | null {
  if (metric.icon === undefined) return null;
  if (metric.icon === "steam-hunters") return <DeckySteamHuntersIcon size={14} color={theme.color.accent} />;
  const url = metric.icon === "date" ? calendarIconUrl : metric.icon === "time" ? clockIconUrl : metric.icon === "community" ? pieChartIconUrl : usersIconUrl;
  return <span aria-hidden="true" style={{ width: 14, height: 14, flexShrink: 0, background: metric.tone ? getMetricColor(metric.tone) : theme.color.accent,
    WebkitMask: `url("${url}") center / contain no-repeat`, mask: `url("${url}") center / contain no-repeat` }} />;
}

function CommunityProgress({ progress }: { readonly progress: NonNullable<DeckyAchievementModalMetric["progress"]> }): JSX.Element {
  return <div role="progressbar" aria-label="Community unlock rate" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100}
    style={{ width: "100%", height: 4, flexShrink: 0, display: "flex", overflow: "hidden", borderRadius: theme.radius.pill, background: theme.surface.progressTrack }}>
    {progress.hardcorePercent !== undefined ? <>
      <span style={raRecipes.compactAchievementCommunity.segment("hardcore", progress.hardcorePercent)} />
      <span style={raRecipes.compactAchievementCommunity.segment("softcore", progress.percent - progress.hardcorePercent)} />
    </> : <div style={{ width: `${progress.percent}%`, background: theme.surface.progressFill }} />}
  </div>;
}

function scrollDetailRegion(event: GamepadEvent, region: HTMLElement | null): boolean {
  if (region === null) return false;
  const maxScroll = region.scrollHeight - region.clientHeight;
  const direction = event.detail.button;
  const nextScroll = direction === GamepadButton.DIR_DOWN && region.scrollTop < maxScroll - 1
    ? Math.min(maxScroll, region.scrollTop + 42)
    : direction === GamepadButton.DIR_UP && region.scrollTop > 1
      ? Math.max(0, region.scrollTop - 42)
      : undefined;
  if (nextScroll === undefined) return false;
  region.scrollTop = nextScroll;
  event.preventDefault();
  event.stopPropagation();
  if (!event.detail.is_repeat) playDeckySteamNavigationSound(region.ownerDocument);
  return true;
}

function moveDetailFocus(event: GamepadEvent, target: HTMLElement | null | undefined): void {
  if (!target || !takeDeckySteamGamepadFocus(target)) return;
  event.preventDefault();
  event.stopPropagation();
  playDeckySteamNavigationSound(target.ownerDocument);
}

const DETAIL_ACTION_ORDER = ["your-unlock", "community", "view-game", "up-next"] as const;
type DetailAction = typeof DETAIL_ACTION_ORDER[number];

function AchievementModalContent({ providerId, gameId, achievementId, focusCloseButton, onViewGame }: {
  readonly providerId: string;
  readonly gameId: string;
  readonly achievementId: string;
  readonly focusCloseButton: () => boolean;
  readonly onViewGame?: (() => void) | undefined;
}): JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null);
  const identityActionRef = useRef<HTMLDivElement>(null);
  const preferences = useDeckyGameOverviewPreferences(providerId, gameId);
  const identityContentRef = useRef<HTMLDivElement>(null);
  const actionButtons = useRef(new Map<DetailAction, HTMLDivElement>());
  const lastAction = useRef<DetailAction>("your-unlock");
  const metricsActionRef = useRef<HTMLDivElement>(null);
  const metricsViewport = useRef<HTMLElement | null>(null);
  const [activeTab, setActiveTab] = useState<"your-unlock" | "community">("your-unlock");
  const [identityFocused, setIdentityFocused] = useState(false);
  const [identityExpanded, setIdentityExpanded] = useState(false);
  const [identityHasOverflow, setIdentityHasOverflow] = useState(false);
  const [metricsHasOverflow, setMetricsHasOverflow] = useState(false);
  const [enrichment, setEnrichment] = useState<{ source: GameDetailSnapshot; enriched: GameDetailSnapshot }>();
  const loader = useMemo(() => () => loadDeckyGameDetailState(providerId, gameId, { forceRefresh: false }), [providerId, gameId]);
  const state = useAsyncResourceState(loader, initialDeckyGameDetailState);
  const snapshot = (state.status === "success" || state.status === "stale") ? state.data : undefined;

  useEffect(() => {
    const ownerDocument = rootRef.current?.ownerDocument;
    if (ownerDocument !== undefined) applyAchievementCompanionTheme(ownerDocument, readDeckySettings().theme);
  }, []);

  useEffect(() => {
    if (snapshot === undefined || snapshot.game.providerId !== "steam" || getSteamHuntersGameEnrichment(snapshot) !== undefined) return;
    let cancelled = false;
    void loadDeckySteamHuntersEnrichedGameDetail(snapshot).then((enriched) => {
      if (!cancelled) setEnrichment({ source: snapshot, enriched });
    }).catch(() => {
      // SteamHunters is optional; keep the cached Steam details visible.
    });
    return () => { cancelled = true; };
  }, [snapshot]);

  const currentSnapshot = enrichment !== undefined && enrichment.source === snapshot ? enrichment.enriched : snapshot;
  const model = currentSnapshot === undefined ? undefined : buildDeckyAchievementModalModel(currentSnapshot, achievementId, readDeckySettings().retroAchievementsAchievementMode);
  const isPinned = preferences.pinnedAchievementIds.includes(achievementId);
  const selectedAchievement = currentSnapshot?.achievements.find((achievement) => achievement.achievementId === achievementId);
  const canPin = preferences.canPin && selectedAchievement !== undefined && !isAchievementCompleteForPin(selectedAchievement, readDeckySettings().retroAchievementsAchievementMode);
  const pinLabel = t(providerId === "steam" ? (isPinned ? "unpin" : "pin") : (isPinned ? "removeNext" : "setNext"));
  const pinItems = preferences.canPin && (isPinned || canPin) ? [{ key: "pin", label: pinLabel, onSelect: () => preferences.togglePinnedAchievement(achievementId, readDeckySettings().retroAchievementsAchievementMode) }] : [];
  const metrics = activeTab === "your-unlock" ? model?.yourUnlockMetrics : model?.communityMetrics;
  const yourUnlock = t("detailYourUnlock");
  const tabs = [{ id: "your-unlock", label: yourUnlock }, { id: "community", label: t("community") }] as const;
  const boundedLine: CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  const showSteamCommunityHeading = model?.isSteamProvider && activeTab === "community" && (metrics?.length ?? 0) > 0;

  useLayoutEffect(() => {
    const content = identityContentRef.current;
    if (content === null || model === undefined) return;
    const ownerWindow = content.ownerDocument.defaultView;
    const updateOverflow = (): void => {
      setIdentityHasOverflow(content.scrollHeight > content.clientHeight + 1);
    };
    updateOverflow();
    const observer = ownerWindow === null ? undefined : new ownerWindow.ResizeObserver(updateOverflow);
    observer?.observe(content);
    return () => observer?.disconnect();
  }, [identityExpanded, model]);

  useLayoutEffect(() => {
    if (model === undefined) return;
    return requestDeckySteamGamepadFocusAfterMount(actionButtons.current.get("your-unlock"));
  }, [achievementId, model === undefined]);

  const canExpandIdentity = identityHasOverflow || identityExpanded;
  useLayoutEffect(() => {
    if (model === undefined) return;
    const dialog = rootRef.current?.closest("[role='dialog']");
    if (dialog === null || dialog === undefined) return;
    // The native footer and the body controls are in separate Steam focus groups.
    // Handle directions at their shared dialog so the Close button can return focus.
    const handleDirection = (nativeEvent: Event): void => {
      const event = nativeEvent as GamepadEvent;
      const target = event.target as HTMLElement | null;
      if (!target || event.defaultPrevented) return;
      const direction = event.detail.button;
      const down = direction === GamepadButton.DIR_DOWN;
      const up = direction === GamepadButton.DIR_UP;
      const row = DETAIL_ACTION_ORDER.filter(id => actionButtons.current.has(id));
      const previousAction = actionButtons.current.get(lastAction.current) ?? actionButtons.current.get("your-unlock");
      const metricsAction = metricsHasOverflow ? metricsActionRef.current : null;
      const moveToClose = (): void => {
        if (!focusCloseButton()) return;
        event.preventDefault();
        event.stopPropagation();
        playDeckySteamNavigationSound(dialog.ownerDocument);
      };
      if (identityActionRef.current?.contains(target)) {
        if (identityExpanded && scrollDetailRegion(event, identityContentRef.current)) return;
        if (down) moveDetailFocus(event, previousAction);
        return;
      }
      if (metricsAction?.contains(target)) {
        if (scrollDetailRegion(event, metricsViewport.current)) return;
        if (up) moveDetailFocus(event, previousAction);
        if (down) moveToClose();
        return;
      }
      if (target.closest(".DialogFooter")) {
        if (up) moveDetailFocus(event, metricsAction ?? previousAction);
        return;
      }
      const index = row.findIndex(id => actionButtons.current.get(id)?.contains(target));
      const action = row[index];
      if (action === undefined) return;
      if (direction === GamepadButton.DIR_LEFT || direction === GamepadButton.DIR_RIGHT) {
        const next = row[index + (direction === GamepadButton.DIR_LEFT ? -1 : 1)];
        if (next !== undefined) moveDetailFocus(event, actionButtons.current.get(next));
      } else if (up && canExpandIdentity) {
        lastAction.current = action;
        moveDetailFocus(event, identityActionRef.current);
      } else if (down) {
        lastAction.current = action;
        if (metricsAction) moveDetailFocus(event, metricsAction);
        else moveToClose();
      }
    };
    dialog.addEventListener("vgp_ondirection", handleDirection, true);
    return () => dialog.removeEventListener("vgp_ondirection", handleDirection, true);
  }, [model === undefined, canExpandIdentity, identityExpanded, metricsHasOverflow, focusCloseButton]);

  const updateMetricsOverflow = (): void => {
    const viewport = metricsViewport.current;
    setMetricsHasOverflow(viewport !== null && viewport.scrollHeight > viewport.clientHeight + 1);
  };

  if (model === undefined) return <DeckyModalScroll kind="achievement-details">
    <div ref={rootRef} role="status" style={{ paddingBlock: 12 }}>
      {snapshot === undefined && state.status !== "error" ? t("detailLoading") : state.error?.userMessage ?? t("detailUnavailable")}
    </div>
  </DeckyModalScroll>;

  const setActionButton = (id: DetailAction, button: HTMLDivElement | null): void => {
    if (button === null) actionButtons.current.delete(id);
    else actionButtons.current.set(id, button);
  };
  const actions = (onViewGame !== undefined || pinItems.length > 0) ? <>
    {onViewGame !== undefined ? <DialogButton ref={button => setActionButton("view-game", button)}
      onClick={onViewGame} style={getDeckyModalTabStyle(false)}>{t("detailViewGame")}</DialogButton> : null}
    {pinItems.length > 0 ? <DeckyOverviewMenuButton label={t("upNext")} items={pinItems} deckyDialogButton
      elementRef={button => setActionButton("up-next", button)}
      displayLabel={<>{t("upNext")} <span aria-hidden="true">▾</span></>}
      dialogButtonStyle={getDeckyModalTabStyle(false)} preserveCompactSession /> : null}
  </> : undefined;
  const identityAction = canExpandIdentity ? t(identityExpanded ? "detailCollapse" : "detailExpand") : undefined;
  const toggleIdentity = identityAction === undefined ? undefined : () => setIdentityExpanded(expanded => !expanded);
  return <>
      <div ref={rootRef} data-achievement-companion-achievement-modal="true" style={{
        display: "grid", gridTemplateColumns: model.artworkUrl ? "60px minmax(0, 1fr)" : "minmax(0, 1fr)",
        flex: "none", alignItems: "start", gap: 12, minWidth: 0, marginBottom: 8,
      }}>
        {model.artworkUrl ? <div style={{ width: 60, height: 60, borderRadius: 4, overflow: "hidden", background: "rgba(255, 255, 255, .06)" }}>
          <img src={model.artworkUrl} alt="" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        </div> : null}
        <Focusable ref={identityActionRef} noFocusRing tabIndex={canExpandIdentity ? 0 : -1} {...{ focusable: canExpandIdentity }}
          aria-label={identityAction === undefined ? model.title : `${model.title}. ${identityAction}`}
          {...(toggleIdentity === undefined ? {} : { role: "button", "aria-expanded": identityExpanded, onActivate: toggleIdentity, onClick: toggleIdentity })}
          onFocus={() => setIdentityFocused(true)} onGamepadFocus={() => setIdentityFocused(true)}
          onBlur={() => setIdentityFocused(false)} onGamepadBlur={() => setIdentityFocused(false)}
          style={{ position: "relative", minWidth: 0, overflow: "hidden", padding: "2px 4px", borderRadius: 4,
            outline: identityFocused ? "2px solid currentColor" : undefined, outlineOffset: -2 }}>
          <div ref={identityContentRef} style={{ display: "flex", flexDirection: "column", gap: 3,
            maxHeight: identityExpanded ? "clamp(74px, 30dvh, 158px)" : 88,
            overflowY: identityExpanded ? "auto" : "hidden", overscrollBehavior: "contain", paddingRight: identityExpanded ? 5 : 0, scrollbarWidth: "thin" }}>
            <div title={model.gameTitle} style={{ opacity: .8, fontSize: ".875rem", lineHeight: 1.2, ...boundedLine }}>{model.gameTitle}</div>
            <h2 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 700, lineHeight: 1.2, overflowWrap: "anywhere" }}>{model.title}</h2>
            <div title={model.description} style={{ opacity: .85, fontSize: ".875rem", lineHeight: 1.25, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{model.description}</div>
            {model.metadata.length > 0 ? <div style={{ display: "flex", flexWrap: "wrap", columnGap: 12, rowGap: 2, opacity: .75, fontSize: ".8125rem", lineHeight: 1.2 }}>
              {model.metadata.map((metric) => <span key={metric.label} style={{ overflowWrap: "anywhere" }}>{metric.label}: {metric.value}</span>)}
            </div> : null}
          </div>
          {identityAction === undefined ? null : <div aria-hidden="true" style={{ marginTop: 4, opacity: .8, fontSize: ".8125rem" }}>{identityAction}</div>}
        </Focusable>
      </div>
      <DeckyModalTabs label={t("achievementDetails")} tabs={tabs} active={activeTab} onSelect={setActiveTab}
        onFocusTab={setActiveTab} setButton={setActionButton}
        actions={actions} />
      <DeckyModalScroll key={activeTab} kind="achievement-details" viewportRef={metricsViewport} onViewportChange={updateMetricsOverflow}>
        <Focusable ref={metricsActionRef} role="tabpanel" tabIndex={metricsHasOverflow ? 0 : -1} {...{ focusable: metricsHasOverflow }}
          aria-label={activeTab === "your-unlock" ? yourUnlock : model.communityTitle}
          style={{ display: "grid", gap: 8, minWidth: 0 }}>
          {activeTab === "your-unlock" || showSteamCommunityHeading ? <div style={{ opacity: .8, fontSize: ".8125rem", lineHeight: 1.2, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" }}>
            {activeTab === "your-unlock" ? model.unlockHeading : model.communityTitle}
          </div> : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 8 }}>
            {metrics?.length ? metrics.map(metric => <div key={metric.label} style={metricStyle}>
              <div style={{ display: "flex", alignItems: "center", gap: 5, opacity: .8,
                color: metric.tone === "warning" || metric.tone === "danger" ? getMetricColor(metric.tone) : undefined,
                fontSize: ".8125rem", lineHeight: 1.2, fontWeight: 600, overflowWrap: "anywhere" }}>
                <MetricIcon metric={metric} />{metric.label}
              </div>
              <div style={{
                color: metric.valueTone === "points" ? raTheme.color.points : metric.valueTone === "retro-points" ? raTheme.color.retroPoints : undefined,
                opacity: metric.tone === "muted" ? .85 : undefined, fontSize: "1rem", lineHeight: 1.2, fontWeight: 700, overflowWrap: "anywhere",
              }}>{metric.value}</div>
              {metric.progress !== undefined ? <CommunityProgress progress={metric.progress} /> : null}
            </div>) : <div style={{ ...metricStyle, gridColumn: "1 / -1", opacity: .8 }}>{t(activeTab === "your-unlock" ? "detailNoUnlock" : "detailNoCommunity")}</div>}
          </div>
        </Focusable>
      </DeckyModalScroll>
  </>;
}

export function openDeckyAchievementDetailModal(args: {
  readonly providerId: string;
  readonly gameId: string;
  readonly achievementId: string;
  readonly onClose?: () => void;
  readonly compactContext?: {
    readonly onDismiss: () => void;
    readonly onViewGame: () => void;
  };
}): void {
  let viewGameRequested = false;
  openDeckyStandardModal({
    title: t("achievementDetails"), closeLabel: t("close"),
    renderContent: (closeModal, focusCloseButton) => <AchievementModalContent providerId={args.providerId} gameId={args.gameId}
      achievementId={args.achievementId} focusCloseButton={focusCloseButton}
      {...(args.compactContext !== undefined ? { onViewGame: () => {
        if (viewGameRequested) return;
        viewGameRequested = true;
        closeModal();
        args.compactContext?.onViewGame();
      } } : {})} />,
    onClose: () => {
      args.onClose?.();
      if (!viewGameRequested) args.compactContext?.onDismiss();
    },
    viewportSafe: true,
    fitSteamContent: true,
    preserveCompactSession: args.compactContext !== undefined,
  });
}
