import { afterPatch, beforePatch, findModuleExport, type Patch } from "@decky/ui";
import { cloneElement, createElement, Fragment, isValidElement, useEffect, useState, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { isAchievementPinned, pinAchievement, unpinAchievement, usePinnedAchievementsForAccounts, useSavedPinnedAchievements } from "./decky-game-overview-preferences";
import { mapNativeChildren, wrapNativeRenderer, type NativeAchievementPinTarget, type NativeAchievementRow } from "./decky-native-achievement-actions";
import { NativeAchievementListArtwork } from "./decky-native-achievement-list-artwork";
import { nativeRaPinSetter } from "./decky-native-achievement-navigation-node";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeSteamText } from "./native-localization";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { DeckyAchievementLoadingMark } from "./decky-achievement-loading-mark";
import { qamStateStyles } from "./decky-qam-state-styles";
import { readNativeGlobalStatsPreference, subscribeNativeGlobalStatsPreference, writeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";

const MY_ACHIEVEMENTS_PATH = "/library/app/:appid/achievements/my";
const EMPTY_SETS: readonly NativeRaAchievementSet[] = [];
type Element = ReactElement<Record<string, unknown>>;

export type RenderNativeAchievementToggle = (
  label: string, value: boolean, onChange: (value: boolean) => void,
) => ReactElement;

type ReplaceGlobalStats = (renderToggle: RenderNativeAchievementToggle) => ReactElement;
type RenderNativeHeader = (appId: number, viewer: string) => ReactElement | undefined;

function appendNativeHeader(panel: Element, surface: "my-achievements" | "in-game-overlay",
  subscribe: PinningOptions["subscribe"], renderHeader?: RenderNativeHeader): Element {
  const { appid, targetsteamid, headerContent } = panel.props;
  const header = typeof appid === "number" && typeof targetsteamid === "string"
    ? renderHeader?.(appid, targetsteamid) : undefined;
  const diagnostic = DECKY_VIEWPORT_DIAGNOSTICS && typeof appid === "number"
    ? <DeckyViewportReadout surface={surface} /> : undefined;
  if (typeof appid !== "number") return panel;
  const artwork = <NativeAchievementListArtwork key={`${appid}:${targetsteamid}`} overlay={surface === "in-game-overlay"} subscribe={subscribe} />;
  return cloneElement(panel, {
    // Keep the hero directly beside the native header it measures.
    headerContent: createElement(Fragment, null, artwork, diagnostic, headerContent as ReactNode, header),
  });
}

interface PinningOptions {
  isShortcut(appId: number): boolean;
  readAccountRevision(): number;
  readPreparedLocalList?(appId: number, viewer: string): "pending" | "ready" | undefined;
  // A system key enables the shared preference. Null means the provider has no rates.
  readGlobalStatsSystem?(appId: number, viewer: string): string | null | undefined;
  watchConsoleToolbar?(appId: number, viewer: string): boolean;
  consoleStyles?: readonly {
    appliesTo(appId: number, viewer: string): boolean;
    render: ReplaceGlobalStats;
  }[];
  readProjection(appId: number, viewer: string): NativeRetroAchievementsProjection | undefined;
  readConsoleModel?(appId: number, viewer: string): NativeSteamAchievements | undefined;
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
    const emptyEditor = collapseEmptyEditor && pinnedNames.length === 0;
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
      ...(emptyEditor ? { showPinning: showEmptyEditor, setShowPinning: setShowEmptyEditor } : {}),
    });
  }

  return (panel: Element): Element => {
    const { appid, targetsteamid, setPinnedAchievements, setShowPinning } = panel.props;
    if (typeof appid !== "number" || typeof targetsteamid !== "string" || typeof setPinnedAchievements !== "function"
      || typeof setShowPinning !== "function" || !options.isShortcut(appid)) return panel;
    return <RaPinPanel key={`${appid}:${targetsteamid}`} panel={panel} appId={appid} viewer={targetsteamid} />;
  };
}

/** Replace or remove the stats group, preserving the rest of Steam's toolbar. */
function updateGlobalStatsSlot(rendered: ReactNode, replace?: ReplaceGlobalStats, keepGlobalStats = false, extra?: ReactElement): ReactNode {
  if (!isValidElement<Record<string, unknown>>(rendered)) return rendered;
  const children = rendered.props["children"];
  if (!Array.isArray(children) || children.length < 2) return rendered;
  const [left, ...rest] = children;
  if (!isValidElement<Record<string, unknown>>(left) || left.props["minWidth"] !== "max-content") return rendered;
  const leftChildren = left.props["children"];
  const withControls = (controls: ReactNode[]) => cloneElement(rendered, { children: [cloneElement(left, { children: controls }), ...rest] });
  const withExtra = () => extra === undefined ? rendered : withControls([
    ...(Array.isArray(leftChildren) ? leftChildren : [leftChildren as ReactNode]), extra,
  ]);
  // The compact overlay can omit the stats switch while still accepting provider controls.
  if ((keepGlobalStats && replace === undefined) || !Array.isArray(leftChildren)) return withExtra();
  const [stats, ...leftRest] = leftChildren;
  if (!isValidElement<Record<string, unknown>>(stats)) return withExtra();
  const pair = stats.props["children"];
  if (!Array.isArray(pair) || pair.length !== 2) return withExtra();
  const [label, toggle] = pair;
  if (!isValidElement<Record<string, unknown>>(label) || typeof label.props["children"] !== "string"
    || !isValidElement<Record<string, unknown>>(toggle) || typeof toggle.props["value"] !== "boolean"
    || typeof toggle.props["onChange"] !== "function") return withExtra();
  const replacement = replace?.((text, value, onChange) => cloneElement(stats, { children: [
    cloneElement(label, { children: text }),
    cloneElement(toggle, { value, onChange }),
  ] }));
  const updatedLeft = [
    ...(keepGlobalStats ? [stats] : []),
    ...(replacement === undefined ? [] : [cloneElement(replacement, { key: keepGlobalStats ? "ac-console-style" : stats.key })]),
    ...leftRest,
    extra,
  ];
  return withControls(updatedLeft);
}

interface ConsoleToolbarControls {
  readonly hideStats: boolean;
  readonly style: ReplaceGlobalStats | undefined;
  readonly extra: ReactElement | undefined;
  readonly globalStats: { readonly enabled: boolean; readonly setEnabled: (enabled: boolean) => void } | undefined;
}

function createConsolePanelWrapper(options: PinningOptions, wrapPinPanel: (panel: Element) => Element) {
  const wrapToolbar = wrapNativeRenderer((rendered, props) => {
    const controls = props["acToolbar"] as ConsoleToolbarControls;
    return updateGlobalStatsSlot(rendered, controls.style, !controls.hideStats, controls.extra);
  });
  const wrapPanel = wrapNativeRenderer((rendered, props) => {
    const controls = props["acToolbar"] as ConsoleToolbarControls;
    const toolbar = mapNativeChildren(rendered, node => {
      if (typeof node.props["setTypeFilter"] !== "function" || typeof node.type !== "function") return node;
      const source = String(node.type);
      return source.includes("#Achievements_Toolbar_ShowGlobalStats") && source.includes("setShowGlobalRate")
        ? wrapToolbar(cloneElement(node, { acToolbar: controls })) : node;
    });
    if ((controls.globalStats === undefined && !controls.hideStats) || !isValidElement<Record<string, unknown>>(toolbar)) return toolbar;
    // Steam reads the same context in its toolbar and rows. Override the provider
    // value before rendering either so there is no intermediate off state.
    const context = toolbar.props["value"] as Record<string, unknown> | undefined;
    if (context?.["appid"] !== props["appid"] || context?.["targetsteamid"] !== props["targetsteamid"]
      || typeof context?.["showGlobalRate"] !== "boolean" || typeof context["setShowGlobalRate"] !== "function"
      || typeof context["setRevealedAchievements"] !== "function") return toolbar;
    return cloneElement(toolbar, { value: {
      ...context,
      showGlobalRate: controls.globalStats?.enabled ?? false,
      setShowGlobalRate: controls.globalStats?.setEnabled ?? context["setShowGlobalRate"],
    } });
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
    const readEnabled = () => typeof system === "string" && readNativeGlobalStatsPreference(viewer, system);
    const enabled = useSyncExternalStore(subscribeNativeGlobalStatsPreference, readEnabled, readEnabled);
    const readStyle = () => overlay ? undefined : options.consoleStyles?.find(option => option.appliesTo(appId, viewer))?.render;
    const style = useSyncExternalStore(options.subscribe, readStyle, readStyle);
    const controls: ConsoleToolbarControls = {
      hideStats: system === null, style, extra,
      globalStats: typeof system !== "string" ? undefined : {
        enabled,
        setEnabled: next => {
          if (readSystem() === system) writeNativeGlobalStatsPreference(viewer, system, next);
        },
      },
    };
    const wrapped = wrapPanel(cloneElement(panel, { acToolbar: controls }));
    return wrapPinPanel(isValidElement<Record<string, unknown>>(wrapped) ? wrapped : panel);
  }

  return (panel: Element, extra: ReactElement | undefined, overlay = false): ReactElement => {
    const { appid, targetsteamid } = panel.props;
    if (typeof appid !== "number" || typeof targetsteamid !== "string"
      || (extra === undefined && options.readGlobalStatsSystem?.(appid, targetsteamid) === undefined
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
      const withHeader = appendNativeHeader(panel, "my-achievements", options.subscribe, renderNativeHeader);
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
    && source.includes("GamepadPage") && Object.getOwnPropertyDescriptor(component, "render")?.writable === true;
}

/** Steam's in-game page passes the compact achievement panel through its native layout. */
export function installNativeRaOverlayAchievementPinning(
  options: PinningOptions,
  renderNativeHeader?: RenderNativeHeader,
  renderHiddenControl?: RenderNativeHeader,
): Patch | undefined {
  const layout = findModuleExport(isSteamOverlayPage);
  if (!isSteamOverlayPage(layout)) return undefined;
  const wrapPinPanel = createNativeRaPinPanel(options, true);
  const wrapConsolePanel = createConsolePanelWrapper(options, wrapPinPanel);

  function wrapOverlayPanel(node: ReactNode, depth = 0): ReactNode {
    if (depth > 6 || !isValidElement<Record<string, unknown>>(node)) return node;
    if (node.props["asPanel"] === true && node.props["headerVariant"] === "compact") {
      const { appid, targetsteamid } = node.props;
      const withHeader = appendNativeHeader(node, "in-game-overlay", options.subscribe, renderNativeHeader);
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
