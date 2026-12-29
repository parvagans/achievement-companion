import { Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import type { GameDetailSnapshot, RelatedGameSummary } from "@core/domain";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { DeckyCompactUpNextCard, type DeckyCompactUpNextControl } from "./decky-compact-up-next-card";
import { checkpointDeckyCompactGameOverview, readDeckyCompactGameOverviewState, type DeckyCompactGameOverviewFocusTarget } from "./decky-compact-game-overview-state";
import { readDeckyCompactFocusRestoreRequest, subscribeToDeckyCompactFocusRestore } from "./decky-compact-focus-restore";
import { registerCompactGameDetailCancelCallback } from "./decky-compact-cancel-bridge";
import { openDeckyOverviewDetails } from "./decky-overview-controls";
import { buildDeckyRetroAchievementsGameInfoRows, buildDeckySteamGameInfoRows } from "./decky-overview-format";
import { DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles, restoreDeckyQamBrowseScrollAfterFocus } from "./decky-qam-browse-ui";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { moveDeckyQamHomeFocus } from "./decky-qam-home";
import { DeckyQamStateCard } from "./decky-qam-states";
import { DeckyQamHomeStyles } from "./decky-qam-home-styles";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { getRetroAchievementsModeGameProgress } from "./decky-retroachievements-mode-progress";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { useDeckySettings } from "./decky-settings";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { formatSteamPlaytimeMinutes } from "./decky-stat-helpers";
import { formatNativeSteamDate, formatNativeSteamNumber as number, nativeSteamText as t } from "./native-localization";
import { buildDeckyQamAchievementModel } from "./decky-achievement-detail-modal-model";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { isAchievementCompleteForPin } from "./decky-game-overview-recommendations";
import { getSteamHuntersGameEnrichment } from "../../providers/steamhunters";
import { estimateSteamMinutesLeft, steamHuntersRows } from "./decky-steam-hunters-presentation";
import { readDeckyProviderConfigs } from "./providers/provider-config-store";
import { readSteamGameMinutes, useSteamHuntersApp } from "./decky-steam-hunters-summary";
import { readDeckyRetroAchievementsVerifiedSubsets } from "./decky-app-services";

const date = (timestamp: number): string => formatNativeSteamDate(new Date(timestamp), { year: "numeric", month: "short", day: "numeric" });

function scrollGameContent(event: GamepadEvent, section: HTMLElement | null, retainBottomFocus = false): boolean {
  const direction = event.detail.button;
  if (section === null || (direction !== GamepadButton.DIR_DOWN && direction !== GamepadButton.DIR_UP)) return false;
  const viewport = findDeckyScrollContainerAncestor(section);
  if (viewport === null) return false;
  const maxTop = Math.max(0, viewport.scrollHeight - viewport.clientHeight);
  const viewportBottom = viewport.getBoundingClientRect().top + viewport.clientTop + viewport.clientHeight;
  const sectionBottom = section.getBoundingClientRect().bottom + viewport.scrollTop;
  const nextTop = direction === GamepadButton.DIR_UP ? 0 : Math.min(maxTop, Math.max(0, Math.ceil(sectionBottom - viewportBottom)));
  const canMove = direction === GamepadButton.DIR_UP ? viewport.scrollTop > 1 : nextTop - viewport.scrollTop > 1;
  if (!canMove && !event.detail.is_repeat && (direction !== GamepadButton.DIR_DOWN || !retainBottomFocus)) return false;
  event.preventDefault();
  event.stopPropagation();
  if (canMove && !event.detail.is_repeat) {
    viewport.scrollTop = nextTop;
    playDeckySteamNavigationSound(section.ownerDocument);
  }
  return true;
}

export function DeckyQamGame({ snapshot, onBack, onAchievements, onLibrary, onDetails, onRelatedGame, statusNotice }: {
  readonly snapshot: GameDetailSnapshot;
  readonly onBack: () => void;
  readonly onAchievements: () => void;
  readonly onLibrary: () => void;
  readonly onDetails: (achievementId: string) => void;
  readonly onRelatedGame: (game: RelatedGameSummary) => void;
  readonly statusNotice?: ReactNode;
}): JSX.Element {
  const game = snapshot.game;
  const { providerId, gameId } = game;
  const isRa = providerId === "retroachievements";
  const settings = useDeckySettings();
  const mode = isRa ? settings.retroAchievementsAchievementMode : "both";
  const root = useRef<HTMLDivElement | null>(null);
  const facts = useRef<HTMLDListElement>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const controls = useRef(new Map<DeckyCompactUpNextControl, HTMLDivElement>());
  const restore = useSyncExternalStore(subscribeToDeckyCompactFocusRestore, readDeckyCompactFocusRestoreRequest, readDeckyCompactFocusRestoreRequest);
  const candidates = useMemo(() => [game], [game]);
  const [related, setRelated] = useState<readonly RelatedGameSummary[]>([]);
  const saved = readDeckyCompactGameOverviewState(providerId, gameId);
  const focused = saved.focusTarget?.kind === "recommendation" ? "recommendation" : saved.focusTarget?.kind === "actions" ? "options" : "achievements";
  const restoreFocusScroll = useRef<{ control: DeckyCompactUpNextControl; top: number }>();
  const progress = isRa ? getRetroAchievementsModeGameProgress(game, mode) : game.summary;
  const locked = progress?.totalCount === undefined ? undefined : Math.max(0, progress.totalCount - progress.unlockedCount);
  const points = snapshot.achievements.reduce((total, achievement) => total + (achievement.points ?? 0), 0);
  const latest = game.lastUnlockAt ?? snapshot.achievements.reduce((last, achievement) => Math.max(last, achievement.unlockedAt ?? 0), 0);
  const steamAppId = providerId === "steam" ? game.appid ?? Number(gameId) : undefined;
  const played = steamAppId === undefined ? game.playtimeForeverMinutes
    : readSteamGameMinutes(steamAppId, readDeckyProviderConfigs().steam?.steamId64, game.playtimeForeverMinutes);
  const hunters = useSteamHuntersApp(steamAppId,
    getSteamHuntersGameEnrichment(snapshot)?.app);
  const rows = [
    ...(isRa && points > 0 ? [[t("points"), number(points)]] : []),
    ...(!isRa && played !== undefined ? [[t("qamGamePlaytime"), formatSteamPlaytimeMinutes(played)]] : []),
    ...(latest > 0 ? [[t("qamGamesLastUnlock"), date(latest)]] : []),
    ...(locked === undefined ? [] : [[t("qamGamesLocked"), number(locked)]]),
    ...steamHuntersRows(hunters, false, undefined,
      snapshot.achievementStateIsComplete === false ? undefined : estimateSteamMinutesLeft(hunters, played, progress?.unlockedCount, progress?.totalCount)),
  ];

  useEffect(() => {
    if (!isRa) return;
    let active = true;
    void readDeckyRetroAchievementsVerifiedSubsets(game).then(games => {
      if (active) setRelated(games);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [game, isRa]);

  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, onBack), [onBack]);
  useLayoutEffect(() => {
    const surface = root.current;
    if (surface === null) return;
    // Reveal the information without moving focus out of the action row. At
    // either edge Steam can still move to a neighboring interactive control.
    const onDirection = (nativeEvent: Event): void => {
      const event = nativeEvent as GamepadEvent;
      const target = event.target as HTMLElement | null;
      if (!event.defaultPrevented && target?.closest("[data-ac-qam-home-hero-actions]")) {
        scrollGameContent(event, facts.current);
      }
    };
    surface.addEventListener("vgp_ondirection", onDirection, true);
    return () => surface.removeEventListener("vgp_ondirection", onDirection, true);
  }, []);
  useLayoutEffect(() => {
    restoreFocusScroll.current = { control: focused, top: saved.scrollTop ?? 0 };
    return requestDeckySteamGamepadFocusAfterMount(controls.current.get(focused));
  // The target is read from the checkpoint whenever the page opens or receives a modal restore request.
  }, [gameId, providerId, restore]);
  const checkpoint = (control: DeckyCompactUpNextControl, node: HTMLElement): void => {
    const target: DeckyCompactGameOverviewFocusTarget = control === "recommendation"
      ? { kind: "recommendation", achievementId: "", index: 0 }
      : control === "options" ? { kind: "actions" } : { kind: "achievements" };
    checkpointDeckyCompactGameOverview(providerId, gameId, target, node);
  };
  const openGameInfo = (onClose: () => void): void => {
    const releaseDate = game.metrics.find(metric => metric.key === "released")?.value;
    const refreshed = snapshot.refreshedAt === undefined ? undefined : date(snapshot.refreshedAt);
    const info = isRa ? buildDeckyRetroAchievementsGameInfoRows({ gameId,
      ...(game.platformLabel ? { system: game.platformLabel } : {}),
      ...(releaseDate ? { releaseDate } : {}),
      ...(refreshed ? { lastSync: refreshed } : {}),
      ...(points ? { totalSetPoints: number(points) } : {}),
    }) : buildDeckySteamGameInfoRows({ appId: String(game.appid ?? gameId),
      ...(releaseDate ? { releaseDate } : {}),
      ...(refreshed ? { lastRefreshed: refreshed } : {}),
      ...(played !== undefined ? { steamPlaytime: formatSteamPlaytimeMinutes(played)! } : {}),
    });
    openDeckyOverviewDetails(game.title, info, undefined, onClose, { preserveCompactSession: true });
  };
  return <Focusable ref={responsiveRef} flow-children="column" tabIndex={-1} noFocusRing
    data-ac-qam-browse data-ac-qam-game={providerId} style={getDeckyQamProviderPalette(settings.theme === "ac-steam-decky" ? "ac-steam" : settings.theme)}
    onOptionsActionDescription={t("qamHomeAllGames")}
    onOptionsButton={(event: GamepadEvent) => {
      if (event.detail.button !== GamepadButton.OPTIONS) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.detail.is_repeat) onLibrary();
    }}>
    <DeckyQamBrowseStyles />
    <DeckyQamHomeStyles />
    <DeckyQamBrowseHeader eyebrow={isRa ? "RetroAchievements" : "Steam"} title={t("qamGameTitle")} />
    {statusNotice}
    <DeckyCompactUpNextCard providerId={providerId} activeGameId={gameId} home games={candidates} achievementMode={mode}
      onCancel={onBack} onOpenAchievementDetail={target => onDetails(target.achievement.achievementId)}
      onOpenAchievements={onAchievements} onOpenGameInfo={openGameInfo} onOpenLibrary={onLibrary} getFocusTargetProps={control => ({
        preferredFocus: control === focused,
        scrollOnFocus: false,
        elementRef: node => { if (node) controls.current.set(control, node); else controls.current.delete(control); },
        onActivated: node => checkpoint(control, node),
        onFocused: node => {
          if (restoreFocusScroll.current?.control === control) {
            restoreDeckyQamBrowseScrollAfterFocus(node, restoreFocusScroll.current.top);
            restoreFocusScroll.current = undefined;
          }
          checkpoint(control, node);
        },
      })} />
    {rows.length ? <>
      <h3 data-ac-qam-browse-label style={{ margin: 0 }}>{t("qamGameAbout")}</h3>
      <dl ref={facts} data-ac-qam-browse-facts>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </> : null}
    {related.length > 0 ? <>
      <h3 data-ac-qam-browse-label style={{ margin: 0 }}>{t("qamGameSets")}</h3>
      <Focusable flow-children="column" tabIndex={-1} data-ac-qam-browse-rows noFocusRing>
        {related.map(set => <DeckyQamBrowseButton key={set.gameId} onSelect={() => onRelatedGame(set)}>{set.title}</DeckyQamBrowseButton>)}
      </Focusable>
    </> : null}
  </Focusable>;
}

export function DeckyQamGameAchievement({ snapshot, achievementId, onBack }: {
  readonly snapshot: GameDetailSnapshot;
  readonly achievementId: string;
  readonly onBack: () => void;
}): JSX.Element {
  const { providerId, gameId } = snapshot.game;
  const settings = useDeckySettings();
  const mode = providerId === "retroachievements" ? settings.retroAchievementsAchievementMode : "both";
  const preferences = useDeckyGameOverviewPreferences(providerId, gameId);
  const root = useRef<HTMLDivElement | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const facts = useRef<HTMLDListElement>(null);
  const upNextAction = useRef<HTMLDivElement | null>(null);
  const pinAction = useRef<HTMLDivElement | null>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const model = buildDeckyQamAchievementModel(snapshot, achievementId, mode);
  const achievement = snapshot.achievements.find(achievement => achievement.achievementId === achievementId);
  const available = achievement !== undefined && !isAchievementCompleteForPin(achievement, mode);
  const pinned = preferences.pinnedAchievementIds.includes(achievementId);
  const upNext = preferences.qamUpNext?.achievementId === achievementId;
  const canSetUpNext = preferences.canSetQamUpNext && (available || upNext);
  const canPin = preferences.canPin && (available || pinned);
  const pinLabel = t(pinned ? "unpin" : "pin");
  const upNextLabel = t(upNext ? "removeNext" : "setNext");

  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, onBack), [onBack]);
  useLayoutEffect(() => {
    const target = content.current;
    const owner = target?.ownerDocument.defaultView;
    if (!target || !owner) return;
    const pane = findDeckyScrollContainerAncestor(target);
    if (pane) pane.scrollTop = 0;
    const stopFocusRequest = requestDeckySteamGamepadFocusAfterMount(target);
    const resetAfterEntry = owner.requestAnimationFrame(() => {
      if (pane?.isConnected) pane.scrollTop = 0;
    });
    return () => {
      stopFocusRequest();
      owner.cancelAnimationFrame(resetAfterEntry);
    };
  }, [achievementId, model !== undefined]);

  const moveFromDetail = (event: GamepadEvent): void => {
    if (scrollGameContent(event, facts.current, true)) return;
    if (event.detail.button === GamepadButton.DIR_UP) {
      moveDeckyQamHomeFocus(event, upNextAction.current ?? pinAction.current);
    }
  };
  const moveFromAction = (event: GamepadEvent): void => {
    const direction = event.detail.button;
    if (direction === GamepadButton.DIR_DOWN) moveDeckyQamHomeFocus(event, content.current);
    if (direction === GamepadButton.DIR_LEFT && event.currentTarget === pinAction.current) {
      moveDeckyQamHomeFocus(event, upNextAction.current);
    }
    if (direction === GamepadButton.DIR_RIGHT && event.currentTarget === upNextAction.current) {
      moveDeckyQamHomeFocus(event, pinAction.current);
    }
  };

  return <Focusable ref={responsiveRef} flow-children="column" tabIndex={-1} noFocusRing {...{ focusable: false }}
    data-ac-qam-browse data-ac-qam-game-achievement={providerId}
    style={getDeckyQamProviderPalette(settings.theme === "ac-steam-decky" ? "ac-steam" : settings.theme)}>
    <DeckyQamBrowseStyles />
    {model === undefined ? <>
      <DeckyQamBrowseHeader eyebrow={snapshot.game.title} title={t("achievementDetails")} />
      <DeckyQamStateCard kind="empty" title={t("detailUnavailable")} focusAction
        action={{ label: t("qamGamesBack"), onSelect: onBack }} />
    </> : <>
      <DeckyQamBrowseHeader eyebrow={model.gameTitle} title={model.title}>
        {canSetUpNext || canPin ? <>
          {canSetUpNext && <DeckyQamBrowseButton primary={upNext}
            elementRef={node => { upNextAction.current = node; }} onGamepadDirection={moveFromAction}
          aria-label={upNextLabel} aria-pressed={upNext} onOKActionDescription={upNextLabel} onCancel={onBack}
          onSelect={() => preferences.setQamUpNext(upNext ? null : { achievementId, completionMode: mode })}>
          <DeckyQamDesignIcon name="target" />
        </DeckyQamBrowseButton>}
          {canPin && <DeckyQamBrowseButton primary={pinned}
            elementRef={node => { pinAction.current = node; }} onGamepadDirection={moveFromAction}
          aria-label={pinLabel} aria-pressed={pinned} onOKActionDescription={pinLabel} onCancel={onBack}
          onSelect={() => preferences.toggleQamPinnedAchievement(achievementId, mode)}>
          <DeckyQamDesignIcon name="pin" />
        </DeckyQamBrowseButton>}
        </> : undefined}
      </DeckyQamBrowseHeader>
      <Focusable ref={content} role="region" tabIndex={0} noFocusRing aria-label={model.title} data-ac-qam-browse-detail-copy
        {...{ focusable: true, scrollOnFocus: false }} preferredFocus onGamepadDirection={moveFromDetail} onCancel={onBack}
        style={{ display: "flex", flexDirection: "column", gap: ".75rem" }}>
        <div data-ac-qam-browse-sheet style={{ display: "grid", gridTemplateColumns: "2.75rem minmax(0,1fr)", gap: ".625rem", alignItems: "start" }}>
          <DeckyQamBrowseArtwork src={achievement?.fullBadgeImageUrl ?? model.artworkUrl} dimmed={!model.isUnlocked} />
          <div style={{ display: "grid", gap: ".25rem" }}>
            {model.unlockHeading && <strong style={{ fontSize: ".8125rem" }}>{model.unlockHeading}</strong>}
            <p style={{ margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: "var(--ac-provider-ink-soft)" }}>{model.description}</p>
          </div>
        </div>
        <dl ref={facts} data-ac-qam-browse-facts>
          {[...model.yourUnlockMetrics, ...model.metadata, ...model.communityMetrics].map((metric, index) =>
            <div key={`${metric.label}:${index}`}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}
        </dl>
      </Focusable>
    </>}
  </Focusable>;
}
