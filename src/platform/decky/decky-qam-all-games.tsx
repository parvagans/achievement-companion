import { almostLeft } from "./ac-completion-progress";
import { Focusable, GamepadButton } from "@decky/ui";
import { DeckyTextField } from "./decky-text-field";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { NormalizedGame } from "@core/domain";
import { getDeckyCompletionProgressStateForProviderEntryInitial, loadDeckyCompletionProgressState } from "./decky-app-services";
import { registerCompactGameDetailCancelCallback } from "./decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetIntoView } from "./decky-focus-scroll";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { findDeckyScrollContainerAncestor, findDeckyScrollableAncestor, TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { formatSteamPlaytimeMinutes, getSteamCompletionProgressGameDetailId } from "./decky-stat-helpers";
import { getSteamHeroArtworkSources } from "./decky-steam-game-artwork";
import { filterRetroAchievementsGamesBySystem, getRetroAchievementsSystemKey } from "./decky-retroachievements-library-data";
import { formatRetroAchievementsCompletionIndicatorLabel, getRetroAchievementsCompletionIndicatorState } from "./decky-retroachievements-completion-indicator";
import { getRetroAchievementsModeGameProgress } from "./decky-retroachievements-mode-progress";
import { matchesSteamGamesFilter, selectSteamGames, type SteamGamesFilter, type SteamGamesSort } from "./decky-steam-games-data";
import { DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus, restoreDeckyQamBrowseScrollAfterFocus } from "./decky-qam-browse-ui";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyQamFailureState, DeckyQamListLoading, DeckyQamStateCard } from "./decky-qam-states";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { openDeckyNativeProviderSettingsModal } from "./decky-native-provider-settings-modal";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { useDeckySettings } from "./decky-settings";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { formatNativeSteamDate, formatNativeSteamNumber as number, formatNativeSteamPercent, nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

interface LibraryState {
  readonly filter: SteamGamesFilter;
  readonly sort: SteamGamesSort;
  readonly query: string;
  readonly searching: boolean;
  readonly platform: string | undefined;
  readonly focusedGameId: string | undefined;
  readonly scrollTop: number;
  readonly limit: number;
}

const pageSize = 24;
const defaults: LibraryState = { filter: "all", sort: "recent", query: "", searching: false, platform: undefined, focusedGameId: undefined, scrollTop: 0, limit: pageSize };
const checkpoints = new Map<string, LibraryState>();
const steamFilters = ["all", "played", "remaining", "unfinished", "mastered", "beaten"] as const;
const raFilters = ["all", "played", "remaining", "unfinished", "completed", "beaten", "mastered"] as const;
const shortcuts = { steam: ["all", "unfinished", "mastered"], retroachievements: ["all", "unfinished", "completed"] } as const;
const sorts = ["recent", "oldest", "completion", "fewest_remaining", "title", "title_desc"] as const;
const commonFilterLabels = { all: "qamHomeAllGames", played: "qamGamesPlayed", remaining: "qamGamesRemaining", completed: "qamGamesAwarded" } as const;

export function resetDeckyQamAllGamesState(): void {
  checkpoints.clear();
}

function filterLabel(filter: SteamGamesFilter, isRa: boolean): string {
  if (filter === "unfinished") return t(isRa ? "qamGamesInProgress" : "qamGamesUnfinished");
  if (filter === "mastered") return t(isRa ? "qamRaMastered" : "qamGamesPerfected");
  if (filter === "beaten") return t(isRa ? "qamGamesBeaten" : "qamGamesNoAchievements");
  return t(commonFilterLabels[filter]);
}

function sortLabel(sort: SteamGamesSort, isRa: boolean): string {
  if (sort === "recent" || sort === "oldest") return t(sort === "recent" ? "qamGamesNewest" : "qamGamesOldest", {
    activity: t(isRa ? "qamGamesLastUnlock" : "qamGamesLastPlayed"),
  });
  const keys: Record<Exclude<SteamGamesSort, "recent" | "oldest">, NativeSteamMessage> = {
    completion: "qamGamesCompletion", fewest_remaining: "qamGamesFewest", title: "qamGamesTitleAsc", title_desc: "qamGamesTitleDesc",
  };
  return t(keys[sort]);
}

type Sheet = "main" | "show" | "sort" | "platform";

export function DeckyQamAllGames({ providerId, initialFilter, initialPlatform, onBack, onGame }: {
  readonly providerId: "steam" | "retroachievements";
  readonly initialFilter?: SteamGamesFilter;
  readonly initialPlatform?: string;
  readonly onBack: () => void;
  readonly onGame: (gameId: string, title: string) => void;
}): JSX.Element {
  const catalogFilters = providerId === "steam" ? steamFilters : raFilters;
  const quickFilters: readonly SteamGamesFilter[] = shortcuts[providerId];
  const isRa = providerId === "retroachievements";
  const providerName = isRa ? "RetroAchievements" : "Steam";
  const settings = useDeckySettings();
  const mode = isRa ? settings.retroAchievementsAchievementMode : "both";
  const [revision, setRevision] = useState(0);
  const retry = (): void => setRevision(value => value + 1);
  const load = useMemo(() => () => loadDeckyCompletionProgressState(providerId), [providerId, revision]);
  const [initial] = useState(() => getDeckyCompletionProgressStateForProviderEntryInitial(providerId));
  const resource = useAsyncResourceState(load, initial, true);
  const [page, setPage] = useState(() => initialFilter !== undefined || initialPlatform !== undefined
    ? { ...defaults, filter: initialFilter ?? "all", platform: initialPlatform }
    : checkpoints.get(providerId) ?? defaults);
  const pageRef = useRef(page);
  const root = useRef<HTMLDivElement | null>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const [sheet, setSheet] = useState<Sheet>();
  const sheetRef = useRef<HTMLDivElement>(null);
  const sheetGroup = useRef<Sheet>("show");
  const sheetLauncherGameId = useRef<string>();
  const headerFilter = useRef<HTMLDivElement | null>(null);
  const searchButton = useRef<HTMLDivElement | null>(null);
  const searchRoot = useRef<HTMLDivElement>(null);
  const searchFocusPending = useRef(false);
  const firstGame = useRef<HTMLDivElement | null>(null);
  const rememberedGame = useRef<HTMLDivElement | null>(null);
  const endOfBatch = useRef<HTMLDivElement>(null);
  const initialScroll = useRef(page.scrollTop).current;
  const [scrollRestored, setScrollRestored] = useState(initialScroll === 0);
  const onScrollRestored = useCallback(() => setScrollRestored(true), []);
  const restoreSheetScroll = useRef<number>();
  const requestedRow = useRef(page.focusedGameId);
  const restoredRow = useRef<{ id: string; top: number }>();
  const began = useRef(false);
  const cancelInitialFocus = useRef<() => void>();
  const games = useMemo(() => (resource.data?.games ?? []).filter(game => !isRa || game.parentGameId === undefined), [isRa, resource.data]);
  const platforms = useMemo(() => {
    const systems = new Map<string, string>();
    for (const game of games) {
      const system = getRetroAchievementsSystemKey(game);
      if (system) systems.set(system.systemId, system.title);
    }
    return [...systems].sort((a, b) => a[1].localeCompare(b[1]));
  }, [games]);
  const scoped = useMemo(() => filterRetroAchievementsGamesBySystem(games, page.platform), [games, page.platform]);
  const results = useMemo(() => selectSteamGames({ games: scoped, filter: page.filter, sort: page.sort, query: page.query, mode }),
    [mode, page.filter, page.query, page.sort, scoped]);
  const counts = useMemo(() => new Map(catalogFilters.map(filter => [filter, scoped.filter(game => matchesSteamGamesFilter(game, filter, mode)).length])),
    [catalogFilters, mode, scoped]);
  const hasExtraFilters = page.sort !== "recent" || page.platform !== undefined || !quickFilters.includes(page.filter);
  const hasQuery = page.query.trim().length > 0;
  const hasFilters = hasExtraFilters || page.filter !== "all";
  const openAccount = (target: HTMLDivElement): void => openDeckyNativeProviderSettingsModal({
    initialProvider: providerId,
    onClose: () => { requestDeckySteamGamepadFocusAfterMount(target); },
  });

  const save = useCallback((patch: Partial<LibraryState>): void => {
    const state = { ...pageRef.current, ...patch };
    pageRef.current = state;
    checkpoints.set(providerId, state);
    setPage(state);
  }, [providerId]);
  const extendResults = useCallback((): void => {
    const limit = pageRef.current.limit;
    if (limit < results.length) save({ limit: limit + pageSize });
  }, [results.length, save]);
  useLayoutEffect(() => {
    const marker = endOfBatch.current;
    const Observer = marker?.ownerDocument.defaultView?.IntersectionObserver;
    if (sheet || !marker || !Observer) return;
    const observer = new Observer(entries => {
      if (entries.some(entry => entry.isIntersecting)) extendResults();
    }, { root: findDeckyScrollContainerAncestor(marker) });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [extendResults, page.limit, sheet]);
  const changeResults = (patch: Partial<LibraryState>, scrollToTop = true): void => {
    const scroll = scrollToTop && root.current && findDeckyScrollableAncestor(root.current);
    if (scroll) scroll.scrollTop = 0;
    save({ ...patch, focusedGameId: undefined, scrollTop: 0, limit: pageSize });
  };
  const clearFilters = (): void => {
    changeResults({ filter: "all", sort: "recent", platform: undefined, query: "" }, !page.searching);
    requestDeckySteamGamepadFocusAfterMount(page.searching ? searchRoot.current?.querySelector("input") : headerFilter.current);
  };
  const clearSearch = (): void => {
    changeResults({ query: "" }, !page.searching);
    if (page.searching) requestDeckySteamGamepadFocusAfterMount(searchRoot.current?.querySelector("input"));
    else openSearch();
  };
  const openSheet = (gameId?: string): void => {
    const scroll = root.current && findDeckyScrollableAncestor(root.current);
    sheetGroup.current = "show";
    sheetLauncherGameId.current = gameId;
    restoreSheetScroll.current = scroll?.scrollTop ?? 0;
    if (scroll) scroll.scrollTop = 0;
    setSheet("main");
  };
  const goBack = (): void => {
    if (sheet && sheet !== "main") { setSheet("main"); return; }
    if (sheet === "main") { setSheet(undefined); return; }
    if (page.searching) {
      save({ searching: false });
      requestDeckySteamGamepadFocusAfterMount(searchButton.current);
      return;
    }
    onBack();
  };
  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, goBack), [goBack]);
  useLayoutEffect(() => {
    if (sheet !== undefined) {
      const selected = sheet === "main" ? `[data-ac-qam-sheet-group='${sheetGroup.current}']` : "[aria-checked='true']";
      return requestDeckySteamGamepadFocusAfterMount(
        sheetRef.current?.querySelector<HTMLElement>(selected) ?? sheetRef.current?.querySelector("[data-ac-qam-browse-button]"),
      );
    }
    const top = restoreSheetScroll.current;
    if (top === undefined) return;
    const scroll = root.current && findDeckyScrollableAncestor(root.current);
    if (scroll) scroll.scrollTop = top;
    const gameId = sheetLauncherGameId.current;
    const row = gameId === undefined ? undefined
      : root.current?.querySelector<HTMLElement>(`[data-ac-qam-game-id="${CSS.escape(gameId)}"]`);
    if (row && gameId !== undefined) restoredRow.current = { id: gameId, top };
    sheetLauncherGameId.current = undefined;
    restoreSheetScroll.current = undefined;
    return requestDeckySteamGamepadFocusAfterMount(row ?? headerFilter.current);
  }, [sheet]);
  useLayoutEffect(() => {
    if (began.current || !resource.data || !scrollRestored) return;
    const game = rememberedGame.current ?? firstGame.current;
    if (game === null || pageRef.current.searching) return;
    began.current = true;
    if (rememberedGame.current !== null && requestedRow.current !== undefined) {
      restoredRow.current = { id: requestedRow.current, top: initialScroll };
    }
    // A provider refresh can commit again before Steam registers the focus node.
    // Keep that one initial request alive until the screen is left.
    cancelInitialFocus.current = requestDeckySteamGamepadFocusAfterMount(game);
  }, [resource.data, resource.isRefreshing, scrollRestored]);
  useLayoutEffect(() => () => cancelInitialFocus.current?.(), []);
  const openSearch = (): void => {
    if (page.searching) { goBack(); return; }
    searchFocusPending.current = true;
    save({ searching: true });
  };
  useLayoutEffect(() => {
    if (!page.searching || !searchFocusPending.current) return;
    searchFocusPending.current = false;
    return requestDeckySteamGamepadFocusAfterMount(searchRoot.current?.querySelector("input"));
  }, [page.searching]);
  const apply = (patch: Partial<LibraryState>): void => {
    changeResults(patch);
    sheetLauncherGameId.current = undefined;
    restoreSheetScroll.current = 0;
    setSheet("main");
  };
  const openChoices = (group: Sheet): void => {
    sheetGroup.current = group;
    setSheet(group);
  };
  const sheetTitle = t(sheet === "show" ? "qamGamesShow" : sheet === "sort" ? "qamGamesSort" : sheet === "platform" ? "qamGamesPlatform" : "qamGamesFilters");
  const platformTitle = platforms.find(([id]) => id === page.platform)?.[1];
  const row = (game: NormalizedGame, index: number): JSX.Element => {
    const gameId = isRa ? game.gameId : getSteamCompletionProgressGameDetailId(game);
    const counts = isRa ? getRetroAchievementsModeGameProgress(game, mode) : game.scanStatus === "scanned" ? game.summary : undefined;
    const total = counts?.totalCount;
    const fraction = counts && total && total > 0 ? Math.min(1, Math.max(0, counts.unlockedCount / total)) : undefined;
    const award = isRa ? getRetroAchievementsCompletionIndicatorState(game) : undefined;
    const left = !award && counts ? almostLeft(counts.unlockedCount, total) : 0;
    const progress = fraction !== undefined && counts && total !== undefined
      ? [`${number(counts.unlockedCount)} / ${number(total)}`, left ? t("almostLeft", { count: left }) : formatNativeSteamPercent(fraction)]
      : [t(total === 0 || game.scanStatus === "no-achievements" ? "qamGamesNoAchievements" : "qamGamesUnavailable")];
    const date = isRa ? game.lastUnlockAt : game.lastPlayedAt;
    const context = [isRa ? game.platformLabel : formatSteamPlaytimeMinutes(game.playtimeForeverMinutes),
      award && (mode === "both" || award.endsWith(mode)) ? formatRetroAchievementsCompletionIndicatorLabel(award)
        : date === undefined ? undefined : formatNativeSteamDate(new Date(date), { month: "short", day: "numeric", year: "numeric" })];
    const parts = [...progress, ...context].filter((part): part is string => Boolean(part));
    const open = (event: { currentTarget: EventTarget | null }): void => {
      const target = event.currentTarget as HTMLElement;
      save({ focusedGameId: game.gameId, scrollTop: findDeckyScrollableAncestor(target)?.scrollTop ?? 0 });
      onGame(gameId, game.title);
    };
    return <Focusable key={game.gameId} data-ac-qam-browse-row data-ac-qam-grow data-ac-qam-game-id={game.gameId}
      role="button" tabIndex={0} noFocusRing aria-label={[game.title, ...parts].join(" · ")}
      ref={node => { if (index === 0) firstGame.current = node; if (game.gameId === requestedRow.current) rememberedGame.current = node; }}
      onClick={open} onActivate={open} onGamepadDirection={moveDeckyQamBrowseRowFocus}
      onGamepadFocus={event => {
        const target = event.currentTarget as HTMLElement;
        if (restoredRow.current?.id === game.gameId) {
          restoreDeckyQamBrowseScrollAfterFocus(target, restoredRow.current.top);
          restoredRow.current = undefined;
        } else {
          scrollDeckyFocusTargetIntoView(target);
        }
        if (index >= pageRef.current.limit - 4) extendResults();
      }}>
      <DeckyQamBrowseArtwork src={game.coverImageUrl ?? game.boxArtImageUrl ?? (isRa ? game.systemIconUrl : getSteamHeroArtworkSources(game).src)} />
      <span data-ac-qam-browse-copy><strong>{game.title}</strong>
        <span data-ac-qam-browse-meta>{parts.map((part, index) => <span key={index}
          style={index === 1 && left ? { fontWeight: 700, color: "var(--ac-provider-success)" } : undefined}>
          {index === 0 ? "" : " · "}{part}</span>)}</span>
        {fraction === undefined ? null : <span data-ac-qam-browse-progress data-complete={fraction === 1 || undefined} aria-hidden="true">
          <span style={{ width: `${fraction * 100}%` }} /></span>}
      </span>
    </Focusable>;
  };
  return <TopAlignedScrollViewport scrollKey={`qam-games:${providerId}`} restoreAfterLayout
    restoreScrollTop={resource.data === undefined ? undefined : initialScroll} onRestoreAfterLayoutComplete={onScrollRestored}>
    <Focusable ref={responsiveRef} data-ac-qam-browse data-ac-qam-all-games={providerId} flow-children="column" tabIndex={-1}
      noFocusRing style={getDeckyQamProviderPalette(settings.theme === "ac-steam-decky" ? "ac-steam" : settings.theme)}
      onButtonDown={event => {
        if (resource.data === undefined || sheet || page.searching || ![GamepadButton.BUMPER_LEFT, GamepadButton.BUMPER_RIGHT].includes(event.detail.button)) return;
        const index = quickFilters.indexOf(page.filter);
        const step = event.detail.button === GamepadButton.BUMPER_RIGHT ? 1 : -1;
        changeResults({ filter: quickFilters[(Math.max(0, index) + step + quickFilters.length) % quickFilters.length]! });
        event.preventDefault(); event.stopPropagation();
      }}>
      <DeckyQamBrowseStyles />
       <DeckyQamBrowseHeader eyebrow={providerName} title={sheet ? sheetTitle : t("qamHomeAllGames")}>
         {sheet ? <DeckyQamBrowseButton onSelect={goBack} aria-label={t("qamGamesBack")}>{t("qamGamesBack")}</DeckyQamBrowseButton> : resource.data !== undefined ? <>
          <DeckyQamBrowseButton elementRef={node => { searchButton.current = node; }} onSelect={openSearch} aria-label={t("qamGamesSearch")}><DeckyQamDesignIcon name="search" /></DeckyQamBrowseButton>
          <DeckyQamBrowseButton elementRef={node => { headerFilter.current = node; }} onSelect={() => openSheet()} aria-label={t("qamGamesFilters")}><DeckyQamDesignIcon name="sliders-horizontal" /></DeckyQamBrowseButton>
         </> : null}
      </DeckyQamBrowseHeader>
      {sheet ? <div ref={sheetRef} data-ac-qam-browse-sheet>
        {sheet === "main" ? <>
          <DeckyQamBrowseButton data-ac-qam-sheet-group="show" onSelect={() => openChoices("show")}>{t("qamGamesShow")}<small>{filterLabel(page.filter, isRa)}</small></DeckyQamBrowseButton>
          <DeckyQamBrowseButton data-ac-qam-sheet-group="sort" onSelect={() => openChoices("sort")}>{t("qamGamesSort")}<small>{sortLabel(page.sort, isRa)}</small></DeckyQamBrowseButton>
          {isRa ? <DeckyQamBrowseButton data-ac-qam-sheet-group="platform" onSelect={() => openChoices("platform")}>{t("qamGamesPlatform")}<small>{platformTitle ?? t("qamGamesAllPlatforms")}</small></DeckyQamBrowseButton> : null}
          <DeckyQamBrowseButton onSelect={() => apply(defaults)}>{t("qamGamesClear")}</DeckyQamBrowseButton>
        </> : sheet === "show" ? catalogFilters.map(filter => <DeckyQamBrowseButton role="radio" aria-checked={page.filter === filter} key={filter}
          onSelect={() => apply({ filter })}>{filterLabel(filter, isRa)}<small>{number(counts.get(filter) ?? 0)}</small></DeckyQamBrowseButton>)
          : sheet === "sort" ? sorts.map(sort => <DeckyQamBrowseButton key={sort} role="radio" aria-checked={page.sort === sort} onSelect={() => apply({ sort })}>
            {sortLabel(sort, isRa)}</DeckyQamBrowseButton>)
          : [[undefined, t("qamGamesAllPlatforms")] as const, ...platforms].map(([id, title]) => <DeckyQamBrowseButton key={id ?? ""} role="radio"
            aria-checked={page.platform === id} onSelect={() => apply({ platform: id })}>{title}</DeckyQamBrowseButton>)}
       </div> : resource.data === undefined ? resource.status === "loading" || resource.status === "refreshing"
         ? <DeckyQamListLoading label={t("qamGamesLoading")} />
         : resource.status === "error" || resource.error !== undefined
           ? <DeckyQamFailureState provider={providerName} error={resource.error} onSignIn={openAccount} onRetry={retry} onBack={onBack} />
           : <DeckyQamStateCard kind="empty" title={t("qamGamesEmpty")} focusAction
             action={{ label: t("qamGamesBack"), onSelect: onBack }} /> : <>
         {resource.error === undefined ? null
           : <DeckyQamFailureState provider={providerName} error={resource.error} onSignIn={openAccount} onRetry={retry} cached />}
        {page.searching ? <div ref={searchRoot}><DeckyTextField label={t("qamGamesSearch")} value={page.query}
          onChange={event => changeResults({ query: event.currentTarget.value }, false)} /></div>
          : <Focusable data-ac-qam-browse-segments flow-children="left-right" role="radiogroup" aria-label={t("qamGamesShow")} noFocusRing tabIndex={-1}>
            {quickFilters.map(filter => <DeckyQamBrowseButton key={filter} role="radio" aria-checked={page.filter === filter}
              onSelect={() => changeResults({ filter })}>{filter === "all" ? t("qamGamesAll") : filterLabel(filter, isRa)}<span>{number(counts.get(filter) ?? 0)}</span></DeckyQamBrowseButton>)}
          </Focusable>}
         {results.length > 0 && (hasExtraFilters || page.query)
           ? <DeckyQamBrowseButton onSelect={clearFilters}>
          <span>{t("qamGamesResults", { count: number(results.length) })}</span><span>{t("qamGamesClear")}</span>
        </DeckyQamBrowseButton> : null}
         {results.length > 0 ? <Focusable data-ac-qam-browse-rows flow-children="column" noFocusRing tabIndex={-1}
          onOptionsActionDescription={t("qamGamesFilters")}
          onOptionsButton={event => {
            event.preventDefault(); event.stopPropagation();
            if (!event.detail.is_repeat) {
              const row = root.current?.querySelector("[data-ac-qam-game-id].gpfocus");
              openSheet(row?.getAttribute("data-ac-qam-game-id") ?? undefined);
            }
          }}>
          {results.slice(0, page.limit).map(row)}
          {results.length > page.limit ? <div ref={endOfBatch} aria-hidden="true" style={{ height: "1px" }} /> : null}
         </Focusable> : resource.isRefreshing && games.length === 0
           ? <DeckyQamListLoading label={t("qamGamesLoading")} />
           : <DeckyQamStateCard kind="empty" icon={hasQuery || hasFilters ? "search" : "trophy"}
             title={t(hasQuery ? "qamStateNoGameMatches" : hasFilters ? "qamGamesNoMatches" : "qamGamesEmpty")}
             focusAction={!page.searching && resource.error === undefined}
             action={hasQuery ? { label: t("qamStateClearSearch"), icon: "x", onSelect: clearSearch }
               : hasFilters ? { label: t("qamGamesClear"), icon: "x", onSelect: clearFilters }
                 : resource.error === undefined ? { label: t("qamGamesBack"), onSelect: onBack } : undefined} />}
      </>}
    </Focusable>
  </TopAlignedScrollViewport>;
}
