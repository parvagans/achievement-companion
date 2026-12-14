import { Focusable, GamepadButton, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import type { TrophyCounts } from "@core/trophy";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compareNetworkProfileGames, defaultNetworkProfileGameSort, matchesNetworkProfileGameFilter, networkProfileGameFilters,
  type NetworkProfileGameFilter, type NetworkProfileGameSort, type NetworkProfileTitle,
} from "../../../providers/network-profile";
import { registerCompactProviderCancelCallback } from "../decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop } from "../decky-focus-scroll";
import {
  DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles,
  moveDeckyQamBrowseRowFocus, restoreDeckyQamBrowseScrollAfterFocus,
} from "../decky-qam-browse-ui";
import { DeckyQamDesignIcon } from "../decky-qam-design-icon";
import { moveDeckyQamHomeFocus, moveDeckyQamHomeFocusToTab } from "../decky-qam-home";
import { getDeckyQamProviderPalette } from "../decky-qam-provider-palette";
import { DeckyQamInlineSync, DeckyQamLoadingMark, DeckyQamStateCard } from "../decky-qam-states";
import { useDeckyResponsiveSurface } from "../decky-responsive-surface";
import { findDeckyScrollContainerAncestor, TopAlignedScrollViewport } from "../decky-scroll-viewport";
import { useDeckySettings } from "../decky-settings";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "../decky-steam-gamepad-focus";
import { formatNativeSteamNumber as number, nativeSteamText as t, type NativeSteamMessage } from "../native-localization";
import { DeckyQamProviderProfileCard, TrophyGradeTotals } from "./xenia/provider-views";

const filterLabels: Record<NetworkProfileGameFilter, NativeSteamMessage> = {
  all: "qamHomeAllGames", remaining: "qamGamesRemaining", unfinished: "qamGamesUnfinished",
  perfected: "qamGamesPerfected", "no-achievements": "qamGamesNoAchievements",
};
const sortLabels: Record<NetworkProfileGameSort, NativeSteamMessage> = {
  "recently-played": "qamRecentlyPlayed",
  gamerscore: "xeniaGamerscore", trophies: "psnProfileTrophies", title: "qamGamesTitleAsc", "title-desc": "qamGamesTitleDesc",
  completion: "qamGamesCompletion", "fewest-remaining": "qamGamesFewest",
};
const pageSize = 40;
const noSelect = { [GamepadButton.OK]: null };
type FilterSheet = "main" | "show" | "sort";

export interface NetworkProfileReturn<System extends string> {
  readonly titleId: string;
  readonly scrollTop: number;
  readonly system: System | "all";
  readonly gameFilter: NetworkProfileGameFilter;
  readonly gameSort: NetworkProfileGameSort;
}

export interface NetworkProfileSource<Game extends NetworkProfileTitle, System extends string> {
  readonly kind: "xbox-network" | "psn";
  readonly label: NativeSteamMessage;
  readonly loadGameError: NativeSteamMessage;
  readonly scoreSort: "gamerscore" | "trophies";
  readonly systems: readonly System[];
  readonly systemLabels: Readonly<Record<System, NativeSteamMessage>>;
  readonly getSystems: (title: Game) => readonly System[];
  readonly readTitles: (viewer: string) => readonly Game[] | undefined;
  readonly refreshTitles: (viewer: string, force: boolean) => Promise<readonly Game[] | NativeSteamMessage>;
  readonly playHistory?: {
    readonly read: (viewer: string) => ReadonlyMap<string, number>;
    readonly refresh: (viewer: string) => Promise<ReadonlyMap<string, number> | undefined>;
  };
  readonly readHidden: (viewer: string) => readonly { readonly id: string }[];
  readonly hideTitle: (viewer: string, title: Game) => boolean;
  readonly readShortcuts: (viewer: string) => ReadonlyMap<string, number>;
  readonly subscribe: (listener: () => void) => () => void;
  readonly withSavedProgress?: (game: Game, viewer: string, appId: number) => Game;
  readonly getTotals: (titles: readonly Game[], system: System | "all") => {
    readonly earned?: number | undefined;
    readonly total?: number | undefined;
    readonly trophyCounts?: TrophyCounts | undefined;
  };
}

export function DeckyNetworkProfile<Game extends NetworkProfileTitle, System extends string>({
  viewer, accountId, name, profileIcon, source, restore, onFocusRestored, onBack, onSettings, onOpenAchievements,
}: {
  readonly viewer: string;
  readonly accountId: string;
  readonly name: string;
  readonly profileIcon?: ReactNode;
  readonly source: NetworkProfileSource<Game, System>;
  readonly restore?: NetworkProfileReturn<System> | undefined;
  readonly onFocusRestored: () => void;
  readonly onBack: () => void;
  readonly onSettings: (onClose: () => void) => void;
  readonly onOpenAchievements: (appId: number, checkpoint: NetworkProfileReturn<System>) => Promise<boolean>;
}): JSX.Element {
  const [titles, setTitles] = useState(() => source.readTitles(viewer));
  const [hidden, setHidden] = useState(() => source.readHidden(viewer));
  const [system, setSystem] = useState<System | "all">(restore?.system ?? "all");
  const [gameFilter, setGameFilter] = useState<NetworkProfileGameFilter>(restore?.gameFilter ?? "all");
  const [gameSort, setGameSort] = useState<NetworkProfileGameSort>(restore?.gameSort ?? defaultNetworkProfileGameSort);
  const [playHistory, setPlayHistory] = useState(() => source.playHistory?.read(viewer));
  const [sheet, setSheet] = useState<FilterSheet>();
  const [platformOpen, setPlatformOpen] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<NativeSteamMessage>();
  const [openingId, setOpeningId] = useState<string>();
  const [shortcuts, setShortcuts] = useState(() => source.readShortcuts(viewer));
  const systemLabel = (value: System | "all"): string => t(value === "all" ? "qamGamesAllPlatforms" : source.systemLabels[value as System]);
  const refreshAttempt = useRef(0);
  const surface = useRef<HTMLDivElement>(null);
  const layout = useDeckyResponsiveSurface("qam", surface);
  const settings = useRef<HTMLDivElement | null>(null);
  const filter = useRef<HTMLDivElement | null>(null);
  const platformList = useRef<HTMLDivElement>(null);
  const platformId = useId();
  const restorePlatformTrigger = useRef(false);
  const filterButton = useRef<HTMLDivElement | null>(null);
  const filterSheet = useRef<HTMLDivElement>(null);
  const filterSection = useRef<Exclude<FilterSheet, "main">>("show");
  const restoreFilterButton = useRef(false);
  const restoreRow = useRef<HTMLDivElement>(null);
  const endOfBatch = useRef<HTMLDivElement>(null);
  const visible = useQuickAccessVisible();
  const theme = useDeckySettings().theme;

  const { platformGames, availableSystems } = useMemo(() => {
    const hiddenIds = new Set(hidden.map(title => title.id));
    const bySystem = (titles ?? []).filter(title => !hiddenIds.has(title.id))
      .map(title => ({ title, systems: source.getSystems(title) }));
    const available = new Set(bySystem.flatMap(entry => entry.systems));
    const availableSystems: (System | "all")[] = ["all", ...source.systems.filter(candidate => available.has(candidate))];
    const platformGames = bySystem.filter(entry => system === "all" || entry.systems.includes(system as System)).map(({ title }) => {
      const appId = shortcuts.get(title.id);
      return appId === undefined ? title : source.withSavedProgress?.(title, viewer, appId) ?? title;
    });
    return { availableSystems, platformGames };
  }, [titles, hidden, system, shortcuts, viewer, source.getSystems, source.systems, source.withSavedProgress]);
  const games = useMemo(() => platformGames.filter(title => matchesNetworkProfileGameFilter(title, gameFilter))
    .map(title => {
      const lastPlayedAt = playHistory?.get(title.id);
      return lastPlayedAt === undefined ? title : { ...title, lastPlayedAt };
    })
    .sort((a, b) => compareNetworkProfileGames(a, b, gameSort)), [platformGames, gameFilter, gameSort, playHistory]);
  const restorationIndex = restore === undefined ? -1 : games.findIndex(title => title.id === restore.titleId);
  const systemOptions = availableSystems.includes(system) ? availableSystems : [...availableSystems, system];
  const shown = Math.max(limit, restorationIndex + 1);
  const score = source.getTotals(platformGames, system);

  const extendResults = useCallback(() => {
    setLimit(current => Math.max(current, Math.min(games.length, shown + pageSize)));
  }, [games.length, shown]);

  useLayoutEffect(() => {
    const marker = endOfBatch.current;
    const Observer = marker?.ownerDocument.defaultView?.IntersectionObserver;
    if (sheet || !marker || !Observer) return;
    const observer = new Observer(entries => {
      if (entries.some(entry => entry.isIntersecting)) extendResults();
    }, { root: findDeckyScrollContainerAncestor(marker) });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [extendResults, sheet]);

  async function refresh(force: boolean): Promise<void> {
    const attempt = ++refreshAttempt.current;
    setLoading(true);
    setFailure(undefined);
    const result = await source.refreshTitles(viewer, force);
    if (attempt !== refreshAttempt.current) return;
    if (typeof result === "string") {
      setFailure(result);
    } else {
      setTitles(result);
      setShortcuts(source.readShortcuts(viewer));
    }
    setLoading(false);
  }

  useEffect(() => {
    void refresh(restore === undefined);
    let active = true;
    const history = source.playHistory;
    setPlayHistory(history?.read(viewer));
    void history?.refresh(viewer).then(result => { if (active && result !== undefined) setPlayHistory(result); });
    const stop = source.subscribe(() => setShortcuts(source.readShortcuts(viewer)));
    return () => { active = false; refreshAttempt.current++; stop(); };
  }, [viewer, accountId]);
  function closeFilterSheet(): void {
    restoreFilterButton.current = true;
    setSheet(undefined);
  }

  function closePlatformList(): void {
    restorePlatformTrigger.current = true;
    setPlatformOpen(false);
  }

  function goBack(): void {
    if (platformOpen) closePlatformList();
    else if (sheet === undefined) onBack();
    else if (sheet === "main") closeFilterSheet();
    else setSheet("main");
  }

  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, goBack), [onBack, platformOpen, sheet]);
  useLayoutEffect(() => {
    if (platformOpen) return requestDeckySteamGamepadFocusAfterMount(platformList.current?.querySelector<HTMLElement>("[aria-selected='true']"));
    if (!restorePlatformTrigger.current) return;
    restorePlatformTrigger.current = false;
    return requestDeckySteamGamepadFocusAfterMount(filter.current);
  }, [platformOpen]);
  useLayoutEffect(() => {
    if (sheet !== undefined) {
      const selector = sheet === "main" ? `[data-ac-qam-sheet-group='${filterSection.current}']` : "[aria-checked='true']";
      return requestDeckySteamGamepadFocusAfterMount(filterSheet.current?.querySelector<HTMLElement>(selector));
    }
    if (!restoreFilterButton.current) return;
    restoreFilterButton.current = false;
    return requestDeckySteamGamepadFocusAfterMount(filterButton.current);
  }, [sheet]);
  useLayoutEffect(() => {
    if (restore === undefined) return requestDeckySteamGamepadFocusAfterMount(settings.current);
  }, []);
  useLayoutEffect(() => {
    if (!visible || restore === undefined) return;
    const target = restorationIndex >= 0 ? restoreRow.current : loading ? null : settings.current;
    if (target !== null) return requestDeckySteamGamepadFocusAfterMount(target, 12);
  }, [restore, loading, visible, restorationIndex]);

  async function open(appId: number, title: Game, target: HTMLElement | null): Promise<void> {
    if (openingId !== undefined) return;
    setOpeningId(title.id);
    setFailure(undefined);
    try {
      const scrollTop = target === null ? 0 : findDeckyScrollContainerAncestor(target)?.scrollTop ?? 0;
      if (!await onOpenAchievements(appId, { titleId: title.id, system, scrollTop, gameFilter, gameSort })) {
        setFailure(source.loadGameError);
      }
    } catch {
      setFailure(source.loadGameError);
    } finally { setOpeningId(undefined); }
  }

  function goToTop(event: GamepadEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (platformOpen && !event.detail.is_repeat) {
      setPlatformOpen(false);
      requestDeckySteamGamepadFocusAfterMount(settings.current);
    }
    const target = sheet === undefined ? settings.current : filterSheet.current?.querySelector<HTMLElement>("[data-ac-qam-browse-button]");
    if (event.detail.is_repeat || target == null) return;
    if (!target.matches(".gpfocus") && !takeDeckySteamGamepadFocus(target)) return;
    scrollDeckyFocusTargetToTop(target, () => target.matches(".gpfocus"), findDeckyScrollContainerAncestor(target));
  }

  function applyGameView(nextFilter: NetworkProfileGameFilter, nextSort: NetworkProfileGameSort): void {
    setGameFilter(nextFilter);
    setGameSort(nextSort);
    setLimit(pageSize);
    closeFilterSheet();
  }

  function moveFromHeader(event: GamepadEvent, fromSettings: boolean): void {
    const direction = event.detail.button;
    if (direction === GamepadButton.DIR_LEFT) {
      if (fromSettings) moveDeckyQamHomeFocus(event, filterButton.current);
      else moveDeckyQamHomeFocusToTab(event);
    } else if (direction === GamepadButton.DIR_RIGHT && !fromSettings) {
      moveDeckyQamHomeFocus(event, settings.current);
    } else if (direction === GamepadButton.DIR_DOWN) {
      moveDeckyQamHomeFocus(event, filter.current ?? surface.current?.querySelector<HTMLElement>("[data-ac-qam-browse-row]"));
    }
  }

  return <TopAlignedScrollViewport scrollKey={`${source.kind}-provider`}>
    <Focusable ref={layout} flow-children="column" tabIndex={-1} data-ac-qam-browse
      data-ac-qam-xbox-network-profile={source.kind === "xbox-network" || undefined} data-ac-qam-psn-profile={source.kind === "psn" || undefined}
      {...{ focusable: false }} onCancel={goBack} onOptionsActionDescription={t("qamGoToTop")} onOptionsButton={goToTop}
      style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-blue" : theme)}>
      <DeckyQamBrowseStyles />
      {sheet ? <>
        <DeckyQamBrowseHeader eyebrow={t(source.label)} title={t(sheet === "main" ? "qamGamesFilters" : sheet === "show" ? "qamGamesShow" : "qamGamesSort")}>
          <DeckyQamBrowseButton onSelect={goBack}>{t("qamGamesBack")}</DeckyQamBrowseButton>
        </DeckyQamBrowseHeader>
        <div ref={filterSheet} data-ac-qam-browse-sheet>
          {sheet === "main" ? <>
            <DeckyQamBrowseButton data-ac-qam-sheet-group="show" onSelect={() => { filterSection.current = "show"; setSheet("show"); }}>
              {t("qamGamesShow")}<small>{t(filterLabels[gameFilter])}</small>
            </DeckyQamBrowseButton>
            <DeckyQamBrowseButton data-ac-qam-sheet-group="sort" onSelect={() => { filterSection.current = "sort"; setSheet("sort"); }}>
              {t("qamGamesSort")}<small>{t(sortLabels[gameSort])}</small>
            </DeckyQamBrowseButton>
            <DeckyQamBrowseButton onSelect={() => applyGameView("all", defaultNetworkProfileGameSort)}>{t("qamGamesClear")}</DeckyQamBrowseButton>
          </> : sheet === "show" ? networkProfileGameFilters.map(value => <DeckyQamBrowseButton key={value} role="radio" aria-checked={gameFilter === value}
            onSelect={() => applyGameView(value, gameSort)}>{t(filterLabels[value])}
            <span style={{ display: "flex", alignItems: "center", gap: ".375rem" }}>
              <small>{number(platformGames.filter(title => matchesNetworkProfileGameFilter(title, value)).length)}</small>
              {gameFilter === value && <DeckyQamDesignIcon name="circle-check" />}
            </span>
          </DeckyQamBrowseButton>) : ([defaultNetworkProfileGameSort, source.scoreSort, "title", "title-desc", "completion", "fewest-remaining"] as const).map(value => <DeckyQamBrowseButton key={value} role="radio" aria-checked={gameSort === value}
            onSelect={() => applyGameView(gameFilter, value)}>{t(sortLabels[value])}
            {gameSort === value && <DeckyQamDesignIcon name="circle-check" />}
          </DeckyQamBrowseButton>)}
        </div>
      </> : <>
        <DeckyQamBrowseHeader eyebrow={t(source.label)} title={t("qamHomeTitle")}>
          <DeckyQamBrowseButton aria-label={t("qamGamesFilters")} onOKActionDescription={t("qamGamesFilters")}
            onGamepadDirection={event => moveFromHeader(event, false)}
            elementRef={element => { filterButton.current = element; }} onSelect={() => {
              setPlatformOpen(false);
              filterSection.current = "show";
              setSheet("main");
            }}>
            <DeckyQamDesignIcon name="sliders-horizontal" />
          </DeckyQamBrowseButton>
          <DeckyQamBrowseButton preferredFocus aria-label={t("qamSettings")} onOKActionDescription={t("qamSettings")}
            onGamepadDirection={event => moveFromHeader(event, true)}
            elementRef={element => { settings.current = element; }} onGamepadFocus={() => {
              if (restore !== undefined && restorationIndex === -1 && !loading) onFocusRestored();
            }} onSelect={() => onSettings(() => {
              setHidden(source.readHidden(viewer));
              requestDeckySteamGamepadFocusAfterMount(settings.current);
            })}><DeckyQamDesignIcon name="settings" /></DeckyQamBrowseButton>
        </DeckyQamBrowseHeader>
        <DeckyQamProviderProfileCard kind={source.kind} name={name} icon={profileIcon} games={titles === undefined ? undefined : platformGames.length} {...score} />
        {titles !== undefined && systemOptions.length > 1 && <div style={{ display: "flex", flexDirection: "column", gap: ".375rem" }}>
          <span data-ac-qam-browse-label>{t("qamGamesPlatform")}</span>
          <DeckyQamBrowseButton aria-label={t("qamGamesPlatform")} aria-haspopup="listbox" aria-expanded={platformOpen}
            aria-controls={platformOpen ? platformId : undefined} style={{ justifyContent: "space-between", textAlign: "start" }}
            onGamepadDirection={event => {
              if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocusToTab(event);
              if (event.detail.button === GamepadButton.DIR_UP) moveDeckyQamHomeFocus(event, settings.current);
              if (event.detail.button === GamepadButton.DIR_DOWN) moveDeckyQamHomeFocus(event, platformOpen
                ? platformList.current?.querySelector<HTMLElement>("[aria-selected='true']")
                : surface.current?.querySelector<HTMLElement>("[data-ac-qam-browse-row]"));
            }}
            elementRef={element => { filter.current = element; }} onSelect={() => platformOpen ? closePlatformList() : setPlatformOpen(true)}>
            {systemLabel(system)}<DeckyQamDesignIcon name={platformOpen ? "chevron-up" : "chevron-down"} />
          </DeckyQamBrowseButton>
          {platformOpen && <Focusable ref={platformList} id={platformId} role="listbox" aria-label={t("qamGamesPlatform")}
            data-ac-qam-browse-sheet flow-children="column" tabIndex={-1} {...{ focusable: false }}>
            {systemOptions.map(value => <DeckyQamBrowseButton key={value} role="option" aria-selected={value === system}
              onGamepadDirection={event => {
                const button = event.detail.button;
                const row = event.currentTarget as HTMLElement;
                const adjacent = button === GamepadButton.DIR_DOWN ? row.nextElementSibling
                  : button === GamepadButton.DIR_UP ? row.previousElementSibling : null;
                if (adjacent?.matches("[role='option']") && moveDeckyQamHomeFocus(event, adjacent as HTMLElement)) return;
                event.preventDefault();
                event.stopPropagation();
              }} onSelect={() => { setSystem(value); setLimit(pageSize); closePlatformList(); }}>
              {systemLabel(value)}{value === system && <DeckyQamDesignIcon name="circle-check" />}
            </DeckyQamBrowseButton>)}
          </Focusable>}
        </div>}
        {failure !== undefined && <DeckyQamStateCard kind="error" title={t(failure)} inline />}
        {loading && (titles === undefined ? <DeckyQamLoadingMark title={t("qamGamesLoading")} /> : <DeckyQamInlineSync title={t("qamGamesLoading")} />)}
        {!loading && failure === undefined && games.length === 0 && <DeckyQamStateCard kind="empty"
          title={t(platformGames.length === 0 ? "qamGamesEmpty" : "qamGamesNoMatches")} inline />}
        {games.length > 0 && <Focusable tabIndex={-1} flow-children="column" data-ac-qam-browse-rows {...{ focusable: false }}>
          {games.slice(0, shown).map((title, index) => {
            const appId = shortcuts.get(title.id);
            const activate = appId === undefined ? undefined : (event: { currentTarget: EventTarget | null }) => {
              void open(appId, title, event.currentTarget as HTMLElement | null);
            };
            return <Focusable key={title.id} tabIndex={0} noFocusRing {...{ focusable: true }} data-ac-qam-browse-row data-ac-qam-grow
              ref={title.id === restore?.titleId ? restoreRow : undefined} role={activate === undefined ? undefined : "button"}
              {...(activate === undefined ? { actionDescriptionMap: noSelect }
                : { onActivate: activate, onClick: activate, onOKActionDescription: t("myAchievements") })}
              onGamepadDirection={event => {
                if (index === 0 && event.detail.button === GamepadButton.DIR_UP
                  && moveDeckyQamHomeFocus(event, filter.current ?? settings.current)) return;
                moveDeckyQamBrowseRowFocus(event);
              }} onGamepadFocus={event => {
                const target = event.currentTarget as HTMLElement;
                if (title.id === restore?.titleId) {
                  restoreDeckyQamBrowseScrollAfterFocus(target, restore.scrollTop);
                  setLimit(shown);
                  onFocusRestored();
                } else scrollDeckyFocusTargetIntoView(target);
                if (shown < games.length && index >= shown - 4) extendResults();
              }} onSecondaryActionDescription={t("xeniaProviderHideGame")} onSecondaryButton={(event: GamepadEvent) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.detail.is_repeat) return;
                const row = event.currentTarget as HTMLElement;
                if (!source.hideTitle(viewer, title)) { setFailure("qamOperationFailed"); return; }
                setHidden(source.readHidden(viewer));
                const next = row.nextElementSibling;
                const previous = row.previousElementSibling;
                const adjacent = next?.matches("[data-ac-qam-browse-row]") ? next : previous;
                requestDeckySteamGamepadFocusAfterMount((adjacent as HTMLElement | null) ?? filter.current ?? settings.current);
              }}>
              <DeckyQamBrowseArtwork src={title.artworkUrl} />
              <div data-ac-qam-browse-copy>
                <strong>{title.title}</strong>
                {title.earnedGamerscore !== undefined && <span>{number(title.earnedGamerscore)}
                  {title.totalGamerscore !== undefined && ` / ${number(title.totalGamerscore)}`} G</span>}
                {title.trophyCounts !== undefined && <TrophyGradeTotals counts={title.trophyCounts} />}
                {openingId === title.id ? <DeckyQamInlineSync title={t("qamStateLoadingAchievements")} />
                  : title.earnedAchievements === undefined ? null : <span>{title.totalAchievements === undefined
                    ? t("qamStatsUnlockedCount", { count: number(title.earnedAchievements) })
                    : t(source.kind === "psn" ? "localTrophyProviderGameTrophies" : "xeniaProviderGameAchievements", {
                      unlocked: number(title.earnedAchievements), total: number(title.totalAchievements),
                    })}</span>}
              </div>
            </Focusable>;
          })}
          {games.length > shown && <div ref={endOfBatch}><DeckyQamInlineSync title={t("qamGamesLoading")} /></div>}
        </Focusable>}
      </>}
    </Focusable>
  </TopAlignedScrollViewport>;
}
