import { xboxNetworkPagePreference } from "./providers/xbox-network/achievements-style";
import { gogPagePreference } from "./providers/gog/achievements-style";
import { steamPagePreference } from "./decky-native-steam-achievement-theme";
import { ps1AchievementStylePreference, isNativePs1AchievementPlatform } from "./decky-native-ps1-achievements";
import { nesAchievementStylePreference, isNativeNesAchievementPlatform } from "./decky-native-nes-achievements";
import { genesisAchievementStylePreference, isNativeGenesisAchievementPlatform } from "./decky-native-genesis-achievements";
import { gbTheme, ndsTheme, pspTheme } from "./decky-native-handheld-achievements";
import { guardNativeLibraryScroll } from "./decky-native-library-scroll";
import { moveLibraryFocus } from "./decky-library-focus";
import { LibrarySettingsGear, type LibrarySettings } from "./decky-library-settings";
import { subscribeNativeGlobalStatsPreference, readLibraryOption } from "./decky-native-achievement-global-stats";
import { useDeckySettings } from "./decky-settings";
import { resolveNativeAchievementHeroLayout } from "./decky-native-achievement-hero-layout";
import { connectLibraryRows, observeLibraryTabClearance } from "./decky-library-row-navigation";
import { publishLibraryProgress } from "./decky-native-library-progress";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { libraryTabId } from "./decky-native-library-tab-id";
import { wiiAchievementStylePreference, isNativeWiiAchievementPlatform, gbcAchievementStylePreference, isNativeGbcAchievementPlatform, gameCubeAchievementStylePreference, gbaAchievementStylePreference, isNativeGameCubeAchievementPlatform, isNativeGbaAchievementPlatform } from "./decky-native-nintendo-achievements";
import { snesAchievementStylePreference, isNativeSnesAchievementPlatform } from "./decky-native-snes-achievements";
import { dreamcastAchievementStylePreference, isNativeDreamcastAchievementPlatform } from "./decky-native-dreamcast-achievements";
import { isNativeN64AchievementPlatform, n64AchievementStylePreference } from "./decky-native-n64-achievements";
import { isNativePs2AchievementPlatform, ps2AchievementStylePreference } from "./decky-native-ps2-achievements";
import { bladesPagePreference } from "./providers/xenia/achievements-style";
import { playStationPagePreferences } from "./decky-native-playstation-trophy-banner";
import { gamePageCss, resolveGamePageStyle } from "./decky-native-game-page-style";
import { ShortcutMedia } from "./decky-shortcut-media";
import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { GamepadButton, type GamepadEvent } from "@decky/ui";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import type { ShortcutPlaytime } from "./decky-shortcut-playtime";
import { observeShortcutGameTime } from "./decky-shortcut-playtime-view";
import { MilestoneGate } from "./decky-milestone-stats";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { useSteamLibraryAchievements } from "./decky-steam-library-achievements";
import { steamCompletedGameIcons } from "./decky-steam-game-milestones";
import { SteamGameMilestones } from "./decky-steam-game-milestones-view";
import { SteamHuntersSummary } from "./decky-steam-hunters-summary";

type ProviderTab = "WhatsNew" | "YourStuff" | "Community" | "GameInfo";
type RestrictedTab = "Community" | "GameInfo";
type TabVisibility = (appId: number, tab: RestrictedTab) => boolean;

const pagePreferences = {
  ...playStationPagePreferences,
  xboxNetwork: xboxNetworkPagePreference,
  gog: gogPagePreference,
  steam: steamPagePreference,
  ps1: ps1AchievementStylePreference,
  nes: nesAchievementStylePreference,
  nds: ndsTheme.preference, psp: pspTheme.preference,
  genesis: genesisAchievementStylePreference,
  gb: gbTheme.preference,
  wii: wiiAchievementStylePreference,
  gbc: gbcAchievementStylePreference, gamecube: gameCubeAchievementStylePreference, gba: gbaAchievementStylePreference,
  snes: snesAchievementStylePreference, dreamcast: dreamcastAchievementStylePreference,
  n64: n64AchievementStylePreference, ps2: ps2AchievementStylePreference, blades: bladesPagePreference,
};

function restrictNativeLibraryTabs(root: HTMLElement, appId: number, shouldHideTab: TabVisibility): () => void {
  const owner = root.ownerDocument.defaultView;
  if (owner === null) return () => undefined;
  const hidden = new Map<HTMLElement, { display: string; inert: boolean }>();
  const restore = (element: HTMLElement) => {
    const state = hidden.get(element);
    if (state === undefined) return;
    hidden.delete(element);
    element.style.display = state.display;
    element.inert = state.inert;
  };
  const readTabs = () => {
    const list = Array.from(root.querySelectorAll<HTMLElement>('[role="tablist"]')).find(element =>
      element.querySelector('[role="tab"][id$="WhatsNew"]') && element.querySelector('[role="tab"][id$="YourStuff"]'));
    return Array.from(list?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [], element => ({
      element,
      id: libraryTabId(element.id),
    })).filter((tab): tab is { element: HTMLElement; id: string } => tab.id !== undefined);
  };
  const blocked = (id: string) => (id === "Community" || id === "GameInfo") && shouldHideTab(appId, id);
  // Steam selects the tab on focus. Routing alone can leave GamepadUI on
  // a hidden Community node, even when the visible panel changed.
  const showTab = ({ element, id }: { element: HTMLElement; id: string }) => {
    if (blocked(id)) return;
    if (!takeDeckySteamGamepadFocus(element)) element.click();
  };
  let redirecting: HTMLElement | undefined;
  const sync = () => {
    const tabs = readTabs();
    const restricted = new Set(tabs.filter(({ id }) => blocked(id)).map(({ element }) => element));
    for (const element of hidden.keys()) if (!restricted.has(element)) restore(element);
    for (const element of restricted) {
      if (!hidden.has(element)) hidden.set(element, { display: element.style.display, inert: element.inert });
      element.style.display = "none";
      element.inert = true;
    }
    const selected = tabs.find(({ element }) => element.getAttribute("aria-selected") === "true");
    if (selected === undefined || !blocked(selected.id)) {
      redirecting = undefined;
      return;
    }
    // A client reload can restore a tab that is unsupported for this shortcut.
    if (redirecting !== selected.element) {
      redirecting = selected.element;
      const fallback = tabs.find(tab => tab.id === "YourStuff");
      if (fallback) showTab(fallback);
    }
  };
  const onButton = (rawEvent: Event) => {
    const event = rawEvent as GamepadEvent;
    const button = event.detail?.button;
    if (event.defaultPrevented || hidden.size === 0) return;
    const horizontal = event.type === "vgp_ondirection";
    const left = horizontal ? GamepadButton.DIR_LEFT : GamepadButton.BUMPER_LEFT;
    const right = horizontal ? GamepadButton.DIR_RIGHT : GamepadButton.BUMPER_RIGHT;
    if (button !== left && button !== right) return;
    const target = event.target as Element | null;
    const pane = target?.closest?.('[role="tablist"], [role="tabpanel"]');
    if (pane == null || !root.contains(pane)) return;
    if (horizontal && !target?.closest('[role="tab"]')) return;
    const tabs = readTabs().filter(({ id }) => !blocked(id));
    const index = tabs.findIndex(({ element }) => element.getAttribute("aria-selected") === "true");
    if (index < 0 || tabs.length < 2) return;
    const step = button === left ? -1 : 1;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (next === undefined) return;
    if (horizontal) {
      if (!moveLibraryFocus(event, next.element)) next.element.click();
    } else showTab(next);
    event.preventDefault();
    event.stopPropagation();
  };
  const observer = new owner.MutationObserver(sync);
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
  root.addEventListener("vgp_onbuttondown", onButton, true);
  root.addEventListener("vgp_ondirection", onButton, true);
  sync();
  return () => {
    observer.disconnect();
    root.removeEventListener("vgp_onbuttondown", onButton, true);
    root.removeEventListener("vgp_ondirection", onButton, true);
    for (const element of hidden.keys()) restore(element);
  };
}
interface NativeTab {
  readonly id: ProviderTab;
  readonly panel: HTMLElement;
  readonly rail?: HTMLElement | undefined;
  readonly stockFeed?: HTMLElement | undefined;
}

const caption = "[data-ac-native-xenia-gamerscore], [data-ac-native-xbox-network-gamerscore], [data-ac-native-playstation-trophies]";

function readYourStuffRail(panel: HTMLElement, appId: number): HTMLElement | undefined {
  for (const list of panel.querySelectorAll<HTMLElement>('[role="list"]')) {
    const carousel = Array.from(nativeAncestors(list, 14)).some(({ memoizedProps }) =>
      memoizedProps?.["appid"] === appId && Array.isArray(memoizedProps["achievements"])
      && typeof memoizedProps["onRequestPriority"] === "function",
    );
    if (carousel) return list.closest<HTMLElement>('[role="region"]') ?? undefined;
  }
  return undefined;
}

function readSelectedTab(root: HTMLElement, appId: number, previous: NativeTab | undefined, steam: boolean): NativeTab | undefined {
  const selected = root.querySelector('[role="tab"][aria-selected="true"]');
  const labelId = selected?.id;
  const panelId = selected?.getAttribute("aria-controls") || (labelId ? labelId + "_Content" : "");
  const panel = panelId ? root.ownerDocument.getElementById(panelId) : null;
  if (panel === null || !root.contains(panel) || panel.getAttribute("role") !== "tabpanel") return undefined;
  // Steam streams art, posts and metadata into the panel. Only repeat the
  // fiber lookup if the actual mount point disappeared or has yet to arrive.
  const id = libraryTabId(panelId, true);
  if (previous?.panel === panel && previous.id === id) {
    const mount = previous.rail ?? previous.stockFeed;
    if (mount && panel.contains(mount)) return previous;
    if (steam && (id === "Community" || id === "WhatsNew")) return previous;
  }
  if (id === "GameInfo") {
    for (const element of panel.querySelectorAll<HTMLElement>("div")) {
      if (element.closest("[data-ac-native-game-info]")) continue;
      for (const { type, memoizedProps } of nativeAncestors(element, 12)) {
        if (typeof type === "function" && typeof type.prototype?.setBoxHeight === "function"
          && (memoizedProps?.["overview"] as { readonly appid?: number } | undefined)?.appid === appId) {
          return { id, panel, stockFeed: element };
        }
      }
    }
    return { id, panel };
  }
  if (id === "YourStuff") return { id, panel, rail: readYourStuffRail(panel, appId) };
  if (id === "WhatsNew" || id === "Community") return { id, panel, stockFeed: steam ? undefined : readStockFeed(panel, appId, id) };
  return undefined;
}

function readStockFeed(panel: HTMLElement, appId: number, tab: "WhatsNew" | "Community"): HTMLElement | undefined {
  for (const region of panel.querySelectorAll<HTMLElement>('[role="region"]')) {
    for (const { type, memoizedProps } of nativeAncestors(region, 16)) {
      if (memoizedProps?.["appid"] !== appId || typeof type !== "function") continue;
      const prototype = type.prototype as Record<string, unknown> | undefined;
      const source = Function.prototype.toString.call(type);
      if (tab === "WhatsNew"
        ? typeof prototype?.["ShowMoreContent"] === "function" || source.includes("AppDetailsActivitySectionDays")
        : typeof prototype?.["LoadAdditionalContent"] === "function" || (source.includes("useId()") && source.includes("labelId"))) {
        return region;
      }
    }
  }
  return undefined;
}

export function NativeLibraryProviderTab({ appId, shortcutTime, readSettings, subscribe, readBaseGame, readContent, observeMedia, observeArtwork, readMastery, shouldHideTab, artworkCss }: {
  readonly appId: number;
  readonly subscribe: (listener: () => void) => () => void;
  readonly shortcutTime?: ShortcutPlaytime;
  readonly readSettings: (appId: number) => LibrarySettings | undefined;
  readonly readBaseGame: (id: number) => NativeRetroAchievementsProjection | undefined;
  readonly readContent: (appId: number, tab: ProviderTab) => ReactElement | undefined;
  readonly observeMedia: (appId: number, notify: (id?: string) => void) => (() => void) | undefined;
  readonly observeArtwork: (pane: HTMLElement, appId: number) => () => void;
  readonly readMastery: (appId: number, rail: HTMLElement) => ReactElement | undefined;
  readonly shouldHideTab: TabVisibility;
  readonly artworkCss: string;
}): ReactElement {
  const anchor = useRef<HTMLSpanElement>(null);
  const revision = useRef(0);
  const subscribeToRevision = useCallback((listener: () => void) =>
    subscribe(() => { revision.current++; listener(); }), [subscribe]);
  useSyncExternalStore(subscribeToRevision, () => revision.current);
  const settings = readSettings(appId);
  useSyncExternalStore(subscribeNativeGlobalStatsPreference, () =>
    settings?.system === "steam" && readLibraryOption(settings.viewer, "metadata"));
  const [strip, setStrip] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (shortcutTime && root) return observeShortcutGameTime(root, { appId, tracker: shortcutTime });
  }, [appId, shortcutTime]);
  const base = readBaseGame(appId);
  useLayoutEffect(() => base ? publishLibraryProgress(base) : undefined, [base]);
  const { nativeAchievementLayout } = useDeckySettings();
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!root || !base) return;
    const owner = root.ownerDocument.defaultView;
    if (!owner) return;
    const update = () => {
      const layout = resolveNativeAchievementHeroLayout(owner.innerWidth, owner.innerHeight, nativeAchievementLayout);
      root.dataset["acLibraryLayout"] = layout;
    };
    update();
    owner.addEventListener("resize", update);
    return () => { owner.removeEventListener("resize", update); delete root.dataset["acLibraryLayout"]; };
  }, [nativeAchievementLayout, base]);
  const retro = base && isNativePs2AchievementPlatform(base) ? "ps2"
    : base && isNativeWiiAchievementPlatform(base) ? "wii"
    : base && ndsTheme.matches(base) ? "nds"
    : base && pspTheme.matches(base) ? "psp"
    : base && isNativeGenesisAchievementPlatform(base) ? "genesis"
    : base && gbTheme.matches(base) ? "gb"
    : base && isNativeNesAchievementPlatform(base) ? "nes"
    : base && isNativePs1AchievementPlatform(base) ? "ps1"
    : base && isNativeGameCubeAchievementPlatform(base) ? "gamecube"
    : base && isNativeGbcAchievementPlatform(base) ? "gbc"
    : base && isNativeGbaAchievementPlatform(base) ? "gba"
    : base && isNativeSnesAchievementPlatform(base) ? "snes"
    : base && isNativeDreamcastAchievementPlatform(base) ? "dreamcast"
    : base && isNativeN64AchievementPlatform(base) ? "n64" : undefined;
  const platform = resolveGamePageStyle(settings?.system, retro, settings?.psnPlatform);
  const preference = pagePreferences[platform ?? "n64"];
  const enabled = useSyncExternalStore(preference.subscribeGamePage, preference.readGamePage);
  const themed = platform !== undefined && enabled;
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!themed || !root || !platform) return;
    root.setAttribute("data-ac-game-page-style", platform);
    return () => root.removeAttribute("data-ac-game-page-style");
  }, [themed, appId, platform]);
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!root || !themed) return;
    return observeLibraryTabClearance(root);
  }, [themed, appId, platform]);
  const steam = settings?.system === "steam";
  const [active, setActive] = useState<NativeTab>();
  const [host, setHost] = useState<HTMLElement>();

  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    const owner = root?.ownerDocument.defaultView;
    if (root == null || owner == null) return;
    let current: NativeTab | undefined;
    let stripNode: HTMLElement | null = null;
    const update = () => {
      if (!stripNode || !root.contains(stripNode)) {
        stripNode = root.querySelector<HTMLElement>('[role="tablist"] [role="tab"][id$="WhatsNew"]')?.parentElement ?? null;
        setStrip(stripNode);
      }
      const next = readSelectedTab(root, appId, current, steam);
      if (current && next === current) return;
      current = next;
      setActive(previous => previous?.panel === next?.panel && previous?.id === next?.id
        && previous?.rail === next?.rail && previous?.stockFeed === next?.stockFeed ? previous : next);
    };
    const observer = new owner.MutationObserver(update);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
    update();
    return () => observer.disconnect();
  }, [appId, steam]);

  const hideCommunity = shouldHideTab(appId, "Community");
  const hideGameInfo = shouldHideTab(appId, "GameInfo");
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (root == null || (!hideCommunity && !hideGameInfo)) return;
    return restrictNativeLibraryTabs(root, appId, shouldHideTab);
  }, [appId, hideCommunity, hideGameInfo, shouldHideTab]);

  const tab = active?.id;
  const pane = active?.panel;
  useLayoutEffect(() => pane && guardNativeLibraryScroll(pane.ownerDocument), [pane]);
  const rail = active?.rail;
  useLayoutEffect(() => {
    if (!themed || !rail) return;
    rail.setAttribute("data-ac-game-page-rail", "");
    return () => rail.removeAttribute("data-ac-game-page-rail");
  }, [rail, themed]);
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!root || !pane || (tab !== "YourStuff" && tab !== "WhatsNew" && tab !== "Community")) return;
    return connectLibraryRows(root, pane, tab);
  }, [tab, pane]);
  const stockFeed = active?.stockFeed;
  const steamInfo = tab === "GameInfo" && settings?.system === "steam";
  const steamCommunity = settings?.system === "steam" && tab === "Community";
  const content = steamCommunity ? <>
    <MilestoneGate><SteamGameMilestones key={settings.viewer + ":" + appId} appId={appId} viewer={settings.viewer} /></MilestoneGate>
    <SteamHuntersSummary key={appId} appId={appId} viewer={settings.viewer} />
  </>
    : tab === undefined ? undefined : readContent(appId, tab);
  const hasContent = content !== undefined;
  const yourStuff = tab === "YourStuff" && rail !== undefined;
  const steamViewer = yourStuff && settings?.system === "steam" ? settings.viewer : undefined;
  const steamRows = useSteamLibraryAchievements(appId, steamViewer);
  const steamIcons = useMemo(() => steamCompletedGameIcons(steamRows), [steamRows]);
  const steamIdentity = useMemo(() => steamViewer ? { appid: appId, steamid: steamViewer } : undefined, [appId, steamViewer]);
  // Leave Steam's own background alone on clients that already supply one.
  const mastery = !yourStuff ? undefined : !steamIdentity ? readMastery(appId, rail)
    : steamIcons && !rail.querySelector('[style*="--tile-width:"i]:not(.ac-native-mastery-foil *)')
      ? <>
        <style>{NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS}</style>
        <NativeAchievementMasteryFoil identity={steamIdentity} models={[]} steamIcons={steamIcons} />
      </> : undefined;
  const hasMastery = mastery !== undefined;
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (!hasContent || tab !== "GameInfo" || pane === undefined || host === undefined || root == null) return;
    const enter = (rawEvent: Event) => {
      const event = rawEvent as GamepadEvent;
      const button = event.detail?.button;
      if (event.defaultPrevented || (event.type === "vgp_ondirection"
        ? button !== GamepadButton.DIR_DOWN : button !== GamepadButton.OK)) return;
      const target = event.target as HTMLElement | null;
      const selectedTab = target?.closest('[role="tab"][aria-selected="true"][id$="GameInfo"]');
      if (!selectedTab || selectedTab.getAttribute("aria-controls") !== pane.id) return;
      const reader = host.querySelector<HTMLElement>(".ac-info-read");
      if (!moveLibraryFocus(event, reader)) return;
      pane.scrollTop = 0;
      event.preventDefault();
      event.stopPropagation();
    };
    root.addEventListener("vgp_ondirection", enter, true);
    root.addEventListener("vgp_onbuttondown", enter, true);
    return () => {
      root.removeEventListener("vgp_ondirection", enter, true);
      root.removeEventListener("vgp_onbuttondown", enter, true);
    };
  }, [hasContent, host, pane, tab]);
  useLayoutEffect(() => {
    if (tab === "YourStuff" && pane !== undefined && !pane.querySelector("[data-ac-your-stuff-artwork]")) {
      return observeArtwork(pane, appId);
    }
  }, [appId, observeArtwork, pane, tab]);
  useLayoutEffect(() => {
    if (pane === undefined || !hasContent || (tab === "YourStuff" && rail === undefined)) return;
    const existing = tab === "YourStuff" ? caption : tab === "Community" ? "[data-achievement-companion-native-community]"
      : "[data-achievement-companion-ra-activity], [data-ac-native-local-activity]";
    if (pane.querySelector(tab === "GameInfo" ? "[data-ac-native-game-info]" : existing) !== null) return;
    const mount = pane.ownerDocument.createElement("div");
    if (steamCommunity) {
      mount.style.display = "contents";
      pane.prepend(mount);
    } else if (tab === "YourStuff") rail?.before(mount);
    else if (tab === "GameInfo" && stockFeed !== undefined) stockFeed.before(mount);
    else if (tab === "WhatsNew" || tab === "GameInfo") pane.prepend(mount);
    else pane.append(mount);
    setHost(mount);
    return () => {
      mount.remove();
      setHost(previous => previous === mount ? undefined : previous);
    };
  }, [appId, hasContent, pane, rail, steamCommunity, stockFeed, tab]);
  useLayoutEffect(() => {
    if (stockFeed === undefined || !hasContent) return;
    if (steamInfo) {
      // Steam groups compatibility and Steam Play with its description. Keep the
      // native container mounted and only condense the known overview grid.
      const owner = stockFeed.ownerDocument.defaultView;
      if (!owner || !host) return;
      let cleanup: (() => void) | undefined;
      const sync = () => {
        if (stockFeed.querySelector("[data-ac-steam-features] > [data-ac-steam-duplicate]")) return;
        const candidates = stockFeed.querySelectorAll<HTMLElement>("div");
        const grid = Array.from(candidates).find(node => {
          const areas = owner.getComputedStyle(node).gridTemplateAreas.split(/[\s"]+/u);
          return ["portrait", "desc", "stats", "features"].every(name => areas.includes(name));
        });
        if (!grid) return;
        const children = [...grid.children] as HTMLElement[];
        const features = children.find(node => owner.getComputedStyle(node).gridColumnStart === "features");
        if (!features || !features.childElementCount) return;
        const duplicates = children.filter(node => ["portrait", "desc"].includes(owner.getComputedStyle(node).gridColumnStart));
        if (duplicates.length !== 2) return;
        if (duplicates.some(node => node.querySelector('button, a, .Focusable, [tabindex], [role="button"]'))) return;
        grid.setAttribute("data-ac-steam-features", "");
        duplicates.forEach(node => node.setAttribute("data-ac-steam-duplicate", ""));
        cleanup = () => {
          grid.removeAttribute("data-ac-steam-features");
          duplicates.forEach(node => node.removeAttribute("data-ac-steam-duplicate"));
        };
      };
      const observer = new owner.MutationObserver(sync);
      observer.observe(stockFeed, { childList: true, subtree: true });
      sync();
      return () => { observer.disconnect(); cleanup?.(); };
    }
    const display = stockFeed.style.display;
    stockFeed.style.display = "none";
    return () => { stockFeed.style.display = display; };
  }, [hasContent, stockFeed, steamInfo, host]);
  useLayoutEffect(() => {
    if (rail === undefined || !hasMastery) return;
    rail.setAttribute("data-ac-your-stuff-mastered", "");
    return () => rail.removeAttribute("data-ac-your-stuff-mastered");
  }, [hasMastery, rail]);

  return <>
    <span ref={anchor} data-ac-library-provider-tab-anchor="" hidden />
    {settings && strip && <style>{`
      /* Keep the native right bumper hint after the gear without moving Steam-owned nodes. */
      [role="tablist"] [role="tab"] + :not([role="tab"]):has(+ [data-ac-library-gear]) { order: 1; }
      [data-ac-library-gear] { color: inherit; background: rgba(255,255,255,.09); }
      [data-ac-library-gear]:is(.gpfocus,:hover,:focus-visible) { background: #e4edf5; color: #172331; }
    `}</style>}
    {settings && strip && createPortal(<LibrarySettingsGear key={appId} settings={settings} strip={strip} pane={pane} />, strip)}
    {steamInfo && hasContent && <style>{`
      [role="tabpanel"]:has(.ac-game-info .ac-info-prose) [data-ac-steam-features] {
        display: flex !important; flex-wrap: wrap; gap: 12px; height: auto !important;
      }
      [role="tabpanel"]:has(.ac-game-info .ac-info-prose) [data-ac-steam-features] > [data-ac-steam-duplicate] {
        display: none !important;
      }
      [role="tabpanel"]:has(.ac-game-info .ac-info-prose) [data-ac-steam-features] > :not([data-ac-steam-duplicate]) {
        flex: 1 1 240px; min-width: 0;
      }
    `}</style>}
    {themed && <style>{gamePageCss[platform]}</style>}
    {tab === "YourStuff" && pane && <ShortcutMedia key={appId} appId={appId} panel={pane} rail={rail} observe={observeMedia} />}
    {tab === "YourStuff" && <style>{artworkCss}</style>}
    {host !== undefined && pane?.contains(host) && content !== undefined ? createPortal(content, host) : null}
    {rail !== undefined && mastery !== undefined ? createPortal(mastery, rail) : null}
  </>;
}
