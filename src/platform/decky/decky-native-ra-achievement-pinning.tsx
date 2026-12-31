import { networkComparison } from "./ac-network-comparison";
import { FriendComparisonButton } from "./decky-friend-comparison";
import type { ComparisonProjection } from "./ac-comparison-set";
import { RaGameSummary } from "./ac-ra-game-summary";
import { comparisonSets } from "./decky-comparison-model";
import { afterPatch, beforePatch, findModuleExport, Toggle, type Patch } from "@decky/ui";
import { cloneElement, createElement, Fragment, isValidElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { isAchievementPinned, pinAchievement, unpinAchievement, usePinnedAchievementsForAccounts, useSavedPinnedAchievements } from "./decky-game-overview-preferences";
import { mapNativeChildren, wrapNativeRenderer, type NativeAchievementPinTarget, type NativeAchievementRow } from "./decky-native-achievement-actions";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { findNativeOverlayAchievementPane } from "./decky-native-achievement-hero-host";
import { NativeAchievementListArtwork } from "./decky-native-achievement-list-artwork";
import { nativeRaPinSetter } from "./decky-native-achievement-navigation-node";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { isNativeSteamAchievementQueryKey, readNativeSteamAchievementProgress, readNativeSteamAchievementSchema,
  readNativeSteamSpoilerNames, type NativeSteamAchievementProgressSource } from "./decky-native-steam-achievement-queries";
import type { ShortcutPlaytime } from "./decky-shortcut-playtime";
import { ShortcutPlaytimeText, type ShortcutClock } from "./decky-shortcut-playtime-view";
import { SteamHuntersSummary } from "./decky-steam-hunters-summary";
import { nativeSteamText } from "./native-localization";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { DeckyAchievementLoadingMark } from "./decky-achievement-loading-mark";
import { qamStateStyles } from "./decky-qam-state-styles";
import { readLibraryOption, readPinEditorPreference, writePinEditorPreference, NATIVE_GLOBAL_STATS_DISABLED, readNativeGlobalStatsPreference, subscribeNativeGlobalStatsPreference, writeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import { NATIVE_RA_FILTER_FOCUS_CSS, raAchievementControls, nativeRaAchievementSetFilter,
  readNativeRaAchievementSetFilter, type NativeRaAchievementToolbarAppearance, type NativeRaAchievementToolbarTheme } from "./decky-native-ra-achievement-controls";
import { createNativeAchievementDateDecorator } from "./decky-native-achievement-dates";
import { NativeRaAchievementSearch } from "./decky-native-ra-achievement-search";
import { hasNativeAchievementJumpTarget } from "./decky-native-achievement-jump";

const MY_ACHIEVEMENTS_PATH = "/library/app/:appid/achievements/my";
const EMPTY_SETS: readonly NativeRaAchievementSet[] = [];
const GLOBAL_STATS_TOKEN = "#Achievements_Toolbar_ShowGlobalStats";
type SteamLocalizer = { HasKey(token: string): boolean; Localize(token: string): string };
type Element = ReactElement<Record<string, unknown>>;

function findNativeBinding(match: (candidate: unknown) => boolean): unknown {
  const runtime = globalThis as { DFL?: { findVar?: (match: (candidate: unknown) => boolean) => unknown } };
  return findModuleExport(match) ?? runtime.DFL?.findVar?.(match);
}

export type RenderNativeAchievementToggle = (
  label: string, value: boolean, onChange: (value: boolean) => void,
) => ReactElement;

export function renderNativeAchievementToggle(label: string, value: boolean, onChange: (value: boolean) => void, accessibleLabel = label): ReactElement {
  return <div role="group" aria-label={accessibleLabel} style={{ display: "flex", alignItems: "center", gap: ".45em", fontSize: ".85em", maxWidth: "100%" }}>
    <span>{label}</span><Toggle value={value} onChange={onChange} />
  </div>;
}

type ReplaceGlobalStats = (renderToggle: RenderNativeAchievementToggle) => ReactElement;
type RenderNativeHeader = (appId: number, viewer: string) => ReactElement | undefined;

function appendNativeHeader(panel: Element, surface: "my-achievements" | "in-game-overlay",
  { isShortcut, subscribe }: Pick<PinningOptions, "isShortcut" | "subscribe">, renderHeader?: RenderNativeHeader): Element {
  const { appid, targetsteamid, headerContent } = panel.props;
  const header = typeof appid === "number" && typeof targetsteamid === "string"
    ? renderHeader?.(appid, targetsteamid) : undefined;
  if (typeof appid !== "number") return panel;
  const diagnostic = <DeckyViewportReadout key={appid} surface={surface} />;
  const artwork = <NativeAchievementListArtwork key={`${appid}:${targetsteamid}`} appId={appid} isShortcut={isShortcut}
    overlay={surface === "in-game-overlay"} subscribe={subscribe} />;
  return cloneElement(panel, {
    // Keep the hero directly beside the native header it measures.
    headerContent: createElement(Fragment, null, artwork, diagnostic, headerContent as ReactNode, header),
  });
}

interface PinningOptions {
  readonly shortcutTime?: ShortcutPlaytime;
  isShortcut(appId: number): boolean;
  readAccountRevision(): number;
  readPreparedLocalList?(appId: number, viewer: string): "pending" | "ready" | undefined;
  // A system key enables the shared preference. Null means the provider has no rates.
  readGlobalStatsSystem?(appId: number, viewer: string, forPins?: boolean): string | null | undefined;
  readSteamQueries?(appId: number, viewer: string): NativeSteamAchievementProgressSource | undefined;
  themedRaToolbar?: {
    read(appId: number, viewer: string): NativeRaAchievementToolbarTheme | undefined;
    readTheme(theme: NativeRaAchievementToolbarTheme): boolean;
    subscribe(listener: () => void): () => void;
  };
  watchConsoleToolbar?(appId: number, viewer: string): boolean;
  consoleStyles?: readonly {
    appliesTo(appId: number, viewer: string): boolean;
    render: ReplaceGlobalStats;
  }[];
  readProjection(appId: number, viewer: string): NativeRetroAchievementsProjection | undefined;
  readConsoleModel?(appId: number, viewer: string): NativeSteamAchievements | undefined;
  readComparisonProjection?(appId: number, viewer: string): ComparisonProjection | undefined;
  readConsoleScope?(appId: number, viewer: string): Omit<NativeAchievementPinTarget, "achievementId" | "mode"> | undefined;
  readSubsets?(base: NativeRetroAchievementsProjection): readonly NativeRaAchievementSet[] | undefined;
  onOpen?(base: NativeRetroAchievementsProjection, viewer: string): void;
  resolveTarget(appId: number, row: NativeAchievementRow): NativeAchievementPinTarget | undefined;
  subscribe(listener: () => void): () => void;
}

function isReactRouterRoute(value: unknown): value is { prototype: { render(): unknown } } {
  if (typeof value !== "function" || typeof value.prototype?.render !== "function") return false;
  const source = String(value.prototype.render);
  return source.includes("computedMatch") && source.includes(".Consumer") && source.includes(".Provider");
}

function createNativeRaPinPanel(options: PinningOptions, collapseEmptyEditor = false) {
  function RaPinPanel({ panel, appId, viewer }: { panel: Element; appId: number; viewer: string }): ReactElement {
    const [showEmptyEditor, setShowEmptyEditor] = useState(false);
    const readProjection = () => options.readProjection(appId, viewer);
    const projection = useSyncExternalStore(options.subscribe, readProjection, readProjection);
    const readConsoleModel = () => options.readConsoleModel?.(appId, viewer);
    const consoleModel = useSyncExternalStore(options.subscribe, readConsoleModel, readConsoleModel);
    const consoleScope = consoleModel === undefined ? undefined : options.readConsoleScope?.(appId, viewer);
    const { pins } = useSavedPinnedAchievements();
    const consolePins = usePinnedAchievementsForAccounts(consoleScope === undefined ? {} : { [consoleScope.providerId]: consoleScope.accountId });
    const readSubsets = () => projection === undefined ? EMPTY_SETS : options.readSubsets?.(projection) ?? EMPTY_SETS;
    const subsets = useSyncExternalStore(options.subscribe, readSubsets, readSubsets);
    const accountRevision = options.readAccountRevision();
    useEffect(() => {
      if (projection !== undefined) options.onOpen?.(projection, viewer);
    }, [projection, viewer]);
    if (projection === undefined && (consoleModel === undefined || consoleScope === undefined)) return panel;

    const displayedGameIds = new Set(projection === undefined ? [] : [projection.raGameId, ...subsets.map(set => set.projection.raGameId)]);
    const availableConsoleIds = new Set(consoleModel?.vecUnachieved.map(row => row.strID));
    const resolve = (apiName: string): NativeAchievementPinTarget | undefined => {
      if (consoleScope !== undefined && availableConsoleIds.has(apiName)) {
        return { ...consoleScope, achievementId: apiName, mode: "both" };
      }
      const target = options.resolveTarget(appId, { strID: apiName, bAchieved: false });
      return target?.providerId === "retroachievements" && displayedGameIds.has(target.gameId) ? target : undefined;
    };
    const relevantPins = consoleScope === undefined
      ? pins.filter(pin => pin.providerId === "retroachievements" && displayedGameIds.has(pin.gameId))
      : consolePins.filter(pin => pin.gameId === consoleScope.gameId);
    const displayedPins = new Map<string, NativeAchievementPinTarget>();
    for (const pin of relevantPins) {
      const apiName = pin.providerId === "retroachievements" ? `ra:${pin.achievementId}` : pin.achievementId;
      const target = resolve(apiName);
      if (target?.providerId === pin.providerId && target.gameId === pin.gameId && target.accountId === pin.accountId) {
        displayedPins.set(apiName, target);
      }
    }

    const pinnedNames = Array.from(displayedPins.keys());
    const emptyEditor = collapseEmptyEditor && pinnedNames.length === 0 && panel.props["acPinPreference"] === undefined;
    const setNativePinning = panel.props["setShowPinning"] as (value: boolean) => void;
    const setPinnedAchievements = Object.assign((next: readonly string[] | ((previous: string[]) => readonly string[])) => {
      if (options.readAccountRevision() !== accountRevision || readProjection() !== projection || readSubsets() !== subsets
        || readConsoleModel() !== consoleModel) return;
      const liveScope = options.readConsoleScope?.(appId, viewer);
      if (consoleScope !== undefined && (liveScope?.providerId !== consoleScope.providerId
        || liveScope.accountId !== consoleScope.accountId || liveScope.gameId !== consoleScope.gameId)) return;

      const current = pinnedNames.filter(name => {
        const target = displayedPins.get(name)!;
        return isAchievementPinned(target, target.achievementId);
      });
      const names = typeof next === "function" ? next(current) : next;
      if (!Array.isArray(names) || names.some(name => typeof name !== "string")) return;
      const requested = new Set(names);
      const added = Array.from(requested).filter(name => !displayedPins.has(name)).map(name => resolve(name));
      if (added.some(target => target === undefined)) return;
      for (const target of added.reverse()) {
        if (target !== undefined && !isAchievementPinned(target, target.achievementId)) pinAchievement(target, target.achievementId, target.mode);
      }
      if (emptyEditor && showEmptyEditor && added.length > 0) {
        setShowEmptyEditor(false);
        setNativePinning(true);
      }
      displayedPins.forEach((target, name) => {
        if (!requested.has(name) && isAchievementPinned(target, target.achievementId)) unpinAchievement(target, target.achievementId);
      });
    }, { [nativeRaPinSetter]: true });
    return cloneElement(panel, {
      pinnedAchievements: pinnedNames,
      setPinnedAchievements,
      ...(emptyEditor ? { showPinning: showEmptyEditor, setShowPinning: (next: boolean) => {
        setShowEmptyEditor(next);
        if (panel.props["acPinSystem"]) setNativePinning(next);
      } } : {}),
    });
  }

  return (panel: Element): Element => {
    const { appid, targetsteamid, setPinnedAchievements, setShowPinning } = panel.props;
    if (typeof appid !== "number" || typeof targetsteamid !== "string" || typeof setPinnedAchievements !== "function"
      || typeof setShowPinning !== "function" || !options.isShortcut(appid)) return panel;
    return <RaPinPanel key={`${appid}:${targetsteamid}`} panel={panel} appId={appid} viewer={targetsteamid} />;
  };
}

const disabledStatsPanes = new WeakMap<HTMLElement, number>();

function NativeGlobalStatsDisabled(): ReactElement {
  const marker = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = marker.current;
    if (element === null) return;
    const pane = findNativeOverlayAchievementPane(element) ?? findNativeConsoleAchievementPane(element);
    if (pane === undefined) return;
    disabledStatsPanes.set(pane, (disabledStatsPanes.get(pane) ?? 0) + 1);
    pane.setAttribute(NATIVE_GLOBAL_STATS_DISABLED, "");
    return () => {
      const count = disabledStatsPanes.get(pane) ?? 0;
      if (count > 1) disabledStatsPanes.set(pane, count - 1);
      else {
        disabledStatsPanes.delete(pane);
        pane.removeAttribute(NATIVE_GLOBAL_STATS_DISABLED);
      }
    };
  }, []);
  return <span ref={marker} hidden {...{ [NATIVE_GLOBAL_STATS_DISABLED]: "" }} />;
}

/** Use Steam's stats switch when present and preserve the rest of its toolbar. */
function updateGlobalStatsSlot(rendered: ReactNode, controls: ConsoleToolbarControls, localized: string | undefined): ReactNode {
  if (!isValidElement<Record<string, unknown>>(rendered)) return rendered;
  const children = rendered.props["children"];
  if (!Array.isArray(children) || children.length < 2) return rendered;
  const [left, ...rest] = children;
  if (!isValidElement<Record<string, unknown>>(left) || left.props["minWidth"] !== "max-content") return rendered;
  const leftChildren = left.props["children"] as ReactNode;
  const items = Array.isArray(leftChildren) ? leftChildren as ReactNode[] : [leftChildren];
  let nativeStatsIndex = -1;
  let renderToggle = renderNativeAchievementToggle;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (!isValidElement<Record<string, unknown>>(item)) continue;
    const pair = item.props["children"];
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const [label, toggle] = pair;
    if (!isValidElement<Record<string, unknown>>(label) || !isValidElement<Record<string, unknown>>(toggle)
      || typeof toggle.props["value"] !== "boolean" || typeof toggle.props["onChange"] !== "function") continue;
    const labelProp = typeof label.props["label"] === "string" ? "label" : "children";
    const text = label.props[labelProp];
    if (typeof text !== "string" || (text !== GLOBAL_STATS_TOKEN && text !== "Show Global Stats" && text !== localized)) continue;
    nativeStatsIndex = index;
    renderToggle = (text, value, onChange) => cloneElement(item, { children: [
      cloneElement(label, { [labelProp]: text }), cloneElement(toggle, { value, onChange }),
    ] });
    break;
  }
  const style = controls.style?.(renderToggle);
  const extras = nativeStatsIndex === -1 && controls.globalStats?.fallback
    ? [cloneElement(renderToggle(nativeSteamText("showGlobalStats"), controls.globalStats.enabled, controls.globalStats.setEnabled), { key: "ac-global-stats" })]
    : [];
  const styleControl = style === undefined ? [] : [cloneElement(style, { key: "ac-console-style" })];
  const updatedLeft = nativeStatsIndex === -1
    ? [...items, ...extras, ...styleControl, controls.extra]
    : items.flatMap((item, index) => index === nativeStatsIndex
      ? [...(controls.hideStats ? [] : [item]), ...styleControl] : [item]).concat(controls.extra);
  if (controls.hideStats || controls.globalStats?.enabled === false) {
    updatedLeft.push(<NativeGlobalStatsDisabled key="ac-global-stats-disabled" />);
  }
  return cloneElement(rendered, {
    ...(controls.raAppearance === undefined ? { "data-ac-console-toolbar": "" } : {}),
    children: [cloneElement(left, { children: updatedLeft }), ...rest],
  });
}

interface ConsoleToolbarControls {
  readonly hasFriendBanner?: boolean;
  readonly comparison?: (id?: number, inBanner?: boolean) => ReactElement | null;
  readonly shortcutClock?: ShortcutClock;
  readonly raSummary?: (id?: number) => ReactElement;
  readonly steamSummary?: { appId: number; viewer: string };
  readonly hideStats: boolean;
  readonly raAppearance: NativeRaAchievementToolbarAppearance | undefined;
  readonly defaultRaSetToBase: boolean;
  readonly style: ReplaceGlobalStats | undefined;
  readonly extra: ReactElement | undefined;
  readonly globalStats: { readonly enabled: boolean; readonly setEnabled: (enabled: boolean) => void; readonly fallback: boolean } | undefined;
}

interface SteamSpoilerVisibility {
  readonly all: boolean;
  readonly resetVersion: number;
}

function SteamSpoilerGroups({ list, reveal }: { readonly list: ReactNode; readonly reveal: boolean }): ReactElement {
  useEffect(() => {
    if (!reveal || !isValidElement<Record<string, unknown>>(list)) return;
    const { nRows, getItemKey, renderItem } = list.props;
    if (typeof nRows !== "number" || typeof getItemKey !== "function" || typeof renderItem !== "function") return;
    // Recent Steam builds collapse spoilers into native summaries ahead of the individual rows.
    for (let index = 0; index < nRows; index++) {
      if (!/^hs\d+$/u.test(String(getItemKey(index)))) continue;
      const item: unknown = renderItem(index);
      if (!isValidElement<Record<string, unknown>>(item)) continue;
      const contents = item.props["children"];
      // The current client puts the native reveal summary and its divider under the same row.
      for (const child of Array.isArray(contents) ? contents : [contents]) {
        if (!isValidElement<{ onReveal?: unknown }>(child) || typeof child.props.onReveal !== "function") continue;
        child.props.onReveal();
        break;
      }
    }
  }, [list, reveal]);
  return <>{list}</>;
}

function createConsolePanelWrapper(options: PinningOptions, wrapPinPanel: (panel: Element) => Element) {
  const subscribeRaToolbar = (listener: () => void) => {
    const unsubscribe = options.subscribe(listener);
    const unsubscribeStyle = options.themedRaToolbar?.subscribe(listener);
    return () => { unsubscribe(); unsubscribeStyle?.(); };
  };
  const decorateDateList = createNativeAchievementDateDecorator();
  const markRaFilterOptions = wrapNativeRenderer((rendered, props) => mapNativeChildren(rendered, node => {
    if (!Object.hasOwn(node.props, "value") || typeof node.type !== "function" || !String(node.type).includes("onItemSelectionChange")) return node;
    return cloneElement(node, { [raAchievementControls.option]: props["acRaControlAppearance"] });
  }));

  function decorateRaToolbar(rendered: ReactNode, appearance: NativeRaAchievementToolbarAppearance): ReactNode {
    if (!isValidElement<Record<string, unknown>>(rendered)) return rendered;
    const children = rendered.props["children"];
    if (!Array.isArray(children) || !isValidElement<Record<string, unknown>>(children[0]) || children[0].props["minWidth"] !== "max-content") return rendered;
    const [left, ...controls] = children as [Element, ...ReactNode[]];
    const wrap = appearance === "native" ? {} : { wrap: "wrap" };
    const switches = cloneElement(left, { ...wrap, [raAchievementControls.switches]: "" });
    const rest = controls.map(control => {
      if (!isValidElement<Record<string, unknown>>(control)) return control;
      const entry = control.props["children"];
      if (isValidElement<Record<string, unknown>>(entry) && typeof entry.props["onTextChange"] === "function") {
        return cloneElement(control, { [raAchievementControls.search]: "", children: <NativeRaAchievementSearch entry={entry} /> });
      }
      if (control.type === "input") return cloneElement(control, { [raAchievementControls.search]: "" });
      if (control.props["direction"] !== "row") return control;
      const filters = mapNativeChildren(entry as ReactNode, node => {
        if (typeof node.type !== "function" || typeof node.props["setTypeFilter"] !== "function") return node;
        const source = String(node.type);
        return source.includes("#Achievements_Filter_AllAchievements") || source.includes("#Achievements_Filter_AllSets")
          ? markRaFilterOptions(cloneElement(node, { acRaControlAppearance: appearance })) : node;
      });
      return cloneElement(control, { ...wrap, [raAchievementControls.filters]: "", children: filters });
    });
    // Steam uses the native wrap prop to choose grid navigation when controls span two lines.
    const toolbar = cloneElement(rendered, { ...wrap, [raAchievementControls.toolbar]: "", children: [switches, ...rest] });
    return appearance === "native" ? <><style>{NATIVE_RA_FILTER_FOCUS_CSS}</style>{toolbar}</> : toolbar;
  }

  let localizer: SteamLocalizer | null | undefined;
  const wrapToolbar = wrapNativeRenderer((rendered, props) => {
    const controls = props["acToolbar"] as ConsoleToolbarControls;
    if (localizer === undefined) localizer = (findNativeBinding((value: unknown) => {
      const candidate = value as Partial<SteamLocalizer> | undefined;
      return typeof candidate?.Localize === "function" && typeof candidate.HasKey === "function" && candidate.HasKey(GLOBAL_STATS_TOKEN);
    }) as SteamLocalizer | undefined) ?? null;
    const toolbar = updateGlobalStatsSlot(rendered, controls, localizer?.Localize(GLOBAL_STATS_TOKEN));
    if (controls.steamSummary) return <>{toolbar}<SteamHuntersSummary {...controls.steamSummary} /></>;
    const filters = controls.raAppearance === undefined ? toolbar : decorateRaToolbar(toolbar, controls.raAppearance);
    const summary = controls.raSummary?.(props["acRaSelection"] as number | undefined);
    if (!controls.shortcutClock && !summary) return filters;
    return <>{controls.shortcutClock && <ShortcutPlaytimeText key={controls.shortcutClock.appId} {...controls.shortcutClock} plain />}
      {filters}{summary}</>;
  });
  const wrapSpoilerList = wrapNativeRenderer((rendered, props) => <SteamSpoilerGroups list={rendered} reveal={props["acRevealSpoilers"] === true} />);
  // Keep Steam's multi-friend picker and count intact. The banner may render
  // nothing while friends load or when nobody plays, so only move our action
  // out of the filters while its destination is mounted.
  const wrapFriendBanner = wrapNativeRenderer((rendered, props) => {
    if (!isValidElement<Record<string, unknown>>(rendered)) return rendered;
    const action = props["acHeadToHead"] as () => ReactElement | null;
    const content = mapNativeChildren(rendered, node => {
      const picker = node.props["children"];
      if (!isValidElement(picker) || typeof picker.type !== "function"
          || !String(picker.type).includes("#Achievements_Compare_FriendPickerPlaceholder")) return node;
      return createElement(node.type, {
        direction: "row", align: "center", justify: "end", gap: "2", wrap: "wrap",
        navProps: { preferredFocus: true }, key: node.key,
      }, action(), node);
    });
    return isValidElement<Record<string, unknown>>(content)
      ? cloneElement(content, { "data-ac-friend-banner": "" }) : content;
  });
  const wrapPanel = wrapNativeRenderer((rendered, props) => {
    const controls = props["acToolbar"] as ConsoleToolbarControls;
    if (!isValidElement<Record<string, unknown>>(rendered)) return rendered;
    const value = rendered.props["value"] as Record<string, unknown> | undefined;
    const context = value?.["appid"] === props["appid"] && value?.["targetsteamid"] === props["targetsteamid"] ? value : undefined;
    const spoilers = props["acSteamSpoilers"] as (SteamSpoilerVisibility & { names: readonly string[]; setAll(value: boolean): void }) | undefined;
    const nativeRevealed = context?.["revealedAchievements"];
    const setNativeRevealed = context?.["setRevealedAchievements"];
    const showSpoilers = spoilers !== undefined && spoilers.names.length > 0 && typeof setNativeRevealed === "function"
      && Object.prototype.toString.call(nativeRevealed) === "[object Set]";
    const hidden = showSpoilers ? renderNativeAchievementToggle(nativeSteamText("hiddenAchievementsToggle"), spoilers.all, value => {
      if (!value && spoilers.all) setNativeRevealed(new Set());
      spoilers.setAll(value);
    }, nativeSteamText("showHiddenAchievements")) : undefined;
    let setFilter: ReturnType<typeof readNativeRaAchievementSetFilter>;
    const themed = controls.raAppearance !== undefined && controls.raAppearance !== "native";
    let comparisonSet: number | undefined;
    let list = mapNativeChildren(rendered, node => {
      if (typeof node.type !== "function") return node;
      const source = String(node.type);
      if (controls.steamSummary && controls.comparison && node.props["appid"] === props["appid"]
          && typeof node.props["onSelectionChange"] === "function" && "selectedValue" in node.props
          && source.includes("refFriends") && source.includes("refRow")) {
        // React renders this child after the traversal reads the toolbar's selected group.
        return wrapFriendBanner(cloneElement(node, { acHeadToHead: () => controls.comparison?.(comparisonSet, true) }));
      }
      if (typeof node.props["setTypeFilter"] === "function" && source.includes(GLOBAL_STATS_TOKEN) && source.includes("setShowGlobalRate")) {
        const selection = readNativeRaAchievementSetFilter(node.props, controls.defaultRaSetToBase);
        if (themed) setFilter = selection;
        comparisonSet = themed && selection?.initializeBase ? 0 : selection?.selectedId;
        const compare = controls.hasFriendBanner ? null : controls.comparison?.(comparisonSet);
        return wrapToolbar(cloneElement(node, { acRaSelection: comparisonSet, acToolbar: { ...controls, extra: <>{controls.extra}{hidden}{compare}</> } }));
      }
      if (!source.includes("revealedHiddenGroups") || !source.includes("hintVirtualizeType")) return node;
      const withDates = decorateDateList(node);
      if (!showSpoilers || !isValidElement<Record<string, unknown>>(withDates)) return withDates;
      return wrapSpoilerList(cloneElement(withDates, {
        // Steam's list owns expanded hidden groups independently of the individual-reveal context.
        key: `${node.key ?? "ac-steam-list"}:${spoilers.resetVersion}`,
        acRevealSpoilers: spoilers.all,
      }));
    });
    if (context !== undefined && isValidElement<Record<string, unknown>>(list)) {
      const manageStats = (controls.globalStats !== undefined || controls.hideStats)
        && typeof context["showGlobalRate"] === "boolean" && typeof context["setShowGlobalRate"] === "function";
      list = cloneElement(list, { value: {
        ...context,
        ...(manageStats ? { showGlobalRate: controls.globalStats?.enabled ?? false,
          setShowGlobalRate: controls.globalStats?.setEnabled ?? context["setShowGlobalRate"] } : {}),
        ...(showSpoilers && spoilers.all ? { revealedAchievements: new Set([...Array.from(nativeRevealed as ReadonlySet<string>), ...spoilers.names]) } : {}),
      } });
    }
    return <nativeRaAchievementSetFilter.Provider value={setFilter}>{list}</nativeRaAchievementSetFilter.Provider>;
  });

  function ConsolePanel({ panel, appId, viewer, extra, overlay }: {
    readonly panel: Element;
    readonly appId: number;
    readonly viewer: string;
    readonly extra?: ReactElement;
    readonly overlay: boolean;
  }): ReactElement {
    const readSystem = () => options.readGlobalStatsSystem?.(appId, viewer);
    const system = useSyncExternalStore(options.subscribe, readSystem, readSystem);
    const readPinSystem = () => options.readGlobalStatsSystem?.(appId, viewer, true);
    const pinSystem = useSyncExternalStore(options.subscribe, readPinSystem, readPinSystem);
    const readPinPreference = () => typeof pinSystem === "string" ? readPinEditorPreference(viewer, pinSystem) : undefined;
    const pinPreference = useSyncExternalStore(subscribeNativeGlobalStatsPreference, readPinPreference, readPinPreference);
    const readEnabled = () => typeof system === "string" && readNativeGlobalStatsPreference(viewer, system);
    const enabled = useSyncExternalStore(subscribeNativeGlobalStatsPreference, readEnabled, readEnabled);
    const readStyle = () => overlay ? undefined : options.consoleStyles?.find(option => option.appliesTo(appId, viewer))?.render;
    const style = useSyncExternalStore(options.subscribe, readStyle, readStyle);
    const readRaAppearance = () => {
      const toolbar = options.themedRaToolbar;
      const theme = toolbar?.read(appId, viewer);
      return theme === undefined ? undefined : toolbar?.readTheme(theme) ? theme : "native";
    };
    const raAppearance = useSyncExternalStore(subscribeRaToolbar, readRaAppearance, readRaAppearance);
    const client = options.readSteamQueries?.(appId, viewer);
    const subscribeQueries = useCallback((listener: () => void) => client?.getQueryCache().subscribe(({ query }) => {
      if (isNativeSteamAchievementQueryKey(query?.queryKey, appId, viewer)) listener();
    }) ?? (() => undefined), [client, appId, viewer]);
    const readSchema = () => readNativeSteamAchievementSchema(client, appId);
    const readProgress = () => readNativeSteamAchievementProgress(client, appId, viewer);
    const readRates = () => client?.getQueryData(["achievements", appId, "globalpercentages"]);
    const schema = useSyncExternalStore(subscribeQueries, readSchema, readSchema);
    const progress = useSyncExternalStore(subscribeQueries, readProgress, readProgress);
    const rates = useSyncExternalStore(subscribeQueries, readRates, readRates) as { percentages?: Record<string, unknown> } | undefined;
    const steamHasRates = useMemo(() => Object.values(rates?.percentages ?? {}).some(rate =>
      typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= 100), [rates]);
    const spoilerNames = useMemo(() => readNativeSteamSpoilerNames(schema, progress), [schema, progress]);
    const [spoilerVisibility, setSpoilerVisibility] = useState<SteamSpoilerVisibility>(() => ({ all: readLibraryOption(viewer, "hidden:steam"), resetVersion: 0 }));
    const readBase = () => options.readProjection(appId, viewer);
    const base = useSyncExternalStore(options.subscribe, readBase, readBase);
    const readSets = () => base && options.readSubsets?.(base);
    const sets = useSyncExternalStore(options.subscribe, readSets, readSets);
    const revision = options.readAccountRevision();
    const [hasFriendBanner, setHasFriendBanner] = useState(false);
    const readModel = () => options.readConsoleModel?.(appId, viewer);
    const model = useSyncExternalStore(options.subscribe, readModel, readModel);
    const provider = model && options.readConsoleScope?.(appId, viewer)?.providerId;
    const network = useMemo(() => networkComparison(provider, appId, viewer, model, readModel), [provider, appId, viewer, model]);
    const readConsole = () => options.readComparisonProjection?.(appId, viewer);
    const local = provider && readConsole();
    const localTitle = local && (local.titleId ?? local.setId);
    const acOnly = !!(localTitle && (provider === "gog" || provider === "xenia" || provider === "rpcs3" || provider === "shadps4"));
    const controls: ConsoleToolbarControls = {
      hasFriendBanner,
      ...(base && panel.props["overlayPinned"] !== true ? {
        raSummary: (id?: number) => <RaGameSummary viewer={viewer} base={base} {...(sets && { subsets: sets })}
          {...(id !== undefined && { selected: id })} showRates={enabled} />,
      } : {}),
      ...(panel.props["overlayPinned"] !== true && (system === "steam" || base || network || acOnly) ? {
        comparison: (id?: number, inBanner?: boolean) => {
          const selected = base ? comparisonSets(base, sets ?? [], id) : [];
          if (base && !selected.length) return null;
          return <FriendComparisonButton {...(inBanner ? { banner: setHasFriendBanner } : {})} scope={{
            network, subscribe: options.subscribe, appId, viewer, sets: selected, reveal: spoilerVisibility.all, steamSchema: schema, selectedSet: id,
            ...(provider && (acOnly || network) ? { console: { provider, read: readConsole } } : {}),
            readSets: () => {
              const latest = readBase();
              return latest ? comparisonSets(latest, options.readSubsets?.(latest) ?? [], id) : [];
            },
            current: () => acOnly && local
              ? options.readConsoleScope?.(appId, viewer)?.providerId === provider &&
                (readConsole()?.titleId ?? readConsole()?.setId) === localTitle && readConsole()?.accountId === local.accountId
              : network
              ? readModel() !== undefined && options.readConsoleScope?.(appId, viewer)?.providerId === provider && network.sameTitle()
              : base
              ? revision === options.readAccountRevision() && readBase()?.raGameId === base.raGameId && readBase()?.mode === base.mode
              : readSystem() === "steam",
            resolve: row => options.resolveTarget(appId, row),
          }} />;
        },
      } : {}),
      hideStats: system === null, style, extra, raAppearance,
      ...(options.shortcutTime && panel.props["overlayPinned"] !== true && options.isShortcut(appId)
        ? { shortcutClock: { appId, tracker: options.shortcutTime } } : {}),
      ...(system === "steam" && panel.props["overlayPinned"] !== true ? { steamSummary: { appId, viewer } } : {}),
      defaultRaSetToBase: panel.props["overlayPinned"] !== true && (overlay || !hasNativeAchievementJumpTarget(appId)),
      globalStats: typeof system !== "string" ? undefined : {
        enabled, fallback: system !== "steam" || steamHasRates,
        setEnabled: next => {
          if (readSystem() === system) writeNativeGlobalStatsPreference(viewer, system, next);
        },
      },
    };
    const wrapped = wrapPanel(cloneElement(panel, { acToolbar: controls,
      ...(typeof pinSystem === "string" && typeof panel.props["setShowPinning"] === "function" ? {
        acPinSystem: pinSystem, acPinPreference: pinPreference,
        showPinning: pinPreference ?? panel.props["showPinning"],
        setShowPinning(next: boolean) {
          if (readPinSystem() !== pinSystem) return;
          writePinEditorPreference(viewer, pinSystem, next);
        },
      } : {}),
      acSteamSpoilers: client === undefined ? undefined : { ...spoilerVisibility, names: spoilerNames, setAll: (all: boolean) => {
        setSpoilerVisibility(current => current.all === all ? current : {
          all, resetVersion: all ? current.resetVersion : current.resetVersion + 1,
        });
      } },
    }));
    return wrapPinPanel(isValidElement<Record<string, unknown>>(wrapped) ? wrapped : panel);
  }

  return (panel: Element, extra: ReactElement | undefined, overlay = false): ReactElement => {
    const { appid, targetsteamid } = panel.props;
    if (typeof appid !== "number" || typeof targetsteamid !== "string"
      || (extra === undefined && options.readGlobalStatsSystem?.(appid, targetsteamid) === undefined
        && options.readSteamQueries?.(appid, targetsteamid) === undefined
        && options.themedRaToolbar?.read(appid, targetsteamid) === undefined
        && !options.watchConsoleToolbar?.(appid, targetsteamid)
        && (overlay || !options.consoleStyles?.some(option => option.appliesTo(appid, targetsteamid))))) {
      return wrapPinPanel(panel);
    }
    return <ConsolePanel key={appid + ":" + targetsteamid} panel={panel} appId={appid} viewer={targetsteamid}
      {...(extra === undefined ? {} : { extra })} overlay={overlay} />;
  };
}

export function installNativeRaAchievementPinning(
  options: PinningOptions,
  renderNativeHeader?: RenderNativeHeader,
  renderHiddenControl?: RenderNativeHeader,
): Patch | undefined {
  const route = findModuleExport(isReactRouterRoute);
  if (!isReactRouterRoute(route)) return undefined;
  const wrapPinPanel = createNativeRaPinPanel(options, true);
  const wrapConsolePanel = createConsolePanelWrapper(options, wrapPinPanel);

  function PreparedLocalList({ panel, appId, viewer }: {
    readonly panel: ReactNode; readonly appId: number; readonly viewer: string;
  }): ReactElement {
    const read = () => options.readPreparedLocalList?.(appId, viewer);
    const loading = useSyncExternalStore(options.subscribe, read, read) === "pending";
    return loading
      ? <div data-ac-native-local-list-loading data-ac-qam-loading-region style={getDeckyQamProviderPalette("ac-blue")}>
          <style>{qamStateStyles}</style>
          <DeckyAchievementLoadingMark title={nativeSteamText("qamStateLoadingAchievements")} />
        </div>
      : <>{panel}</>;
  }

  return afterPatch(route.prototype, "render", function (this: { props?: { path?: unknown } }, _args, consumer: unknown) {
    if (this.props?.path !== MY_ACHIEVEMENTS_PATH || !isValidElement<Record<string, unknown>>(consumer)) return consumer;
    const renderRoute = consumer.props["children"];
    if (typeof renderRoute !== "function") return consumer;

    return cloneElement(consumer, { children: (context: unknown) => {
      const provider: unknown = renderRoute(context);
      if (!isValidElement<Record<string, unknown>>(provider)) return provider;
      const panel = provider.props["children"];
      if (!isValidElement<Record<string, unknown>>(panel)) return provider;
      const { appid, targetsteamid } = panel.props;
      const withHeader = appendNativeHeader(panel, "my-achievements", options, renderNativeHeader);
      const extra = typeof appid === "number" && typeof targetsteamid === "string" ? renderHiddenControl?.(appid, targetsteamid) : undefined;
      const wrapped = wrapConsolePanel(withHeader, extra);
      if (typeof appid === "number" && typeof targetsteamid === "string" && options.readPreparedLocalList?.(appid, targetsteamid) !== undefined) {
        return cloneElement(provider, { children: <PreparedLocalList appId={appid} viewer={targetsteamid} panel={wrapped} /> });
      }
      return wrapped === panel ? provider : cloneElement(provider, { children: wrapped });
    } });
  });
}

function isSteamOverlayPage(value: unknown): value is { render: (...args: unknown[]) => unknown } {
  if (typeof value !== "object" || value === null) return false;
  const component = value as { $$typeof?: symbol; render?: unknown };
  if (component.$$typeof !== Symbol.for("react.forward_ref") || typeof component.render !== "function") return false;
  const source = String(component.render);
  return source.includes("padForHeader") && source.includes("padForFooter") && source.includes("contentMaxWidth")
    && (source.includes("GamepadPage") || (source.includes("scrollable") && source.includes("headerVisibility")))
    && Object.getOwnPropertyDescriptor(component, "render")?.writable === true;
}

/** Steam's in-game page passes the compact achievement panel through its native layout. */
export function installNativeRaOverlayAchievementPinning(
  options: PinningOptions,
  renderNativeHeader?: RenderNativeHeader,
  renderHiddenControl?: RenderNativeHeader,
): Patch | undefined {
  // The current client keeps this layout private to its Vite module.
  const layout = findNativeBinding(isSteamOverlayPage);
  if (!isSteamOverlayPage(layout)) return undefined;
  const wrapPinPanel = createNativeRaPinPanel(options, true);
  const wrapConsolePanel = createConsolePanelWrapper(options, wrapPinPanel);

  function wrapOverlayPanel(node: ReactNode, depth = 0): ReactNode {
    if (depth > 6 || !isValidElement<Record<string, unknown>>(node)) return node;
    if (node.props["asPanel"] === true && node.props["headerVariant"] === "compact") {
      const { appid, targetsteamid } = node.props;
      const withHeader = appendNativeHeader(node, "in-game-overlay", options, renderNativeHeader);
      if (typeof appid !== "number" || typeof targetsteamid !== "string") return wrapPinPanel(withHeader);
      const hidden = renderHiddenControl?.(appid, targetsteamid);
      return wrapConsolePanel(withHeader, hidden, true);
    }
    const children = node.props["children"] as ReactNode;
    const wrapped = wrapOverlayPanel(children, depth + 1);
    return children === wrapped ? node : cloneElement(node, { children: wrapped });
  }

  return beforePatch(layout, "render", (args: Record<string, unknown>[]) => {
    const [props] = args;
    if (props?.["padForHeader"] !== false || props["padForFooter"] !== false || props["scrollable"] !== false) return;
    const children = props["children"] as ReactNode;
    const wrapped = wrapOverlayPanel(children);
    if (wrapped !== children) args[0] = { ...props, children: wrapped };
  });
}
