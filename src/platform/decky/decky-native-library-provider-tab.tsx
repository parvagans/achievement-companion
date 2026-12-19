import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { GamepadButton, Navigation, type GamepadEvent } from "@decky/ui";
import { nativeAncestors } from "./decky-native-playstation-list-style";

type ProviderTab = "WhatsNew" | "YourStuff" | "Community";
type RestrictedTab = "Community" | "GameInfo";
type TabVisibility = (appId: number, tab: RestrictedTab) => boolean;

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
      id: /(?:»|:)(\w+)$/u.exec(element.id)?.[1],
    })).filter((tab): tab is { element: HTMLElement; id: string } => tab.id !== undefined);
  };
  const blocked = (id: string) => (id === "Community" || id === "GameInfo") && shouldHideTab(appId, id);
  const showTab = (tab: string) => {
    if (tab === "WhatsNew" || tab === "YourStuff") Navigation.Navigate(`/library/app/${appId}/tab/${tab}`);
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
      showTab("YourStuff");
    }
  };
  const onButton = (rawEvent: Event) => {
    const event = rawEvent as GamepadEvent;
    const button = event.detail?.button;
    if (event.defaultPrevented || hidden.size === 0
      || (button !== GamepadButton.BUMPER_LEFT && button !== GamepadButton.BUMPER_RIGHT)) return;
    const target = event.target as Element | null;
    const pane = target?.closest?.('[role="tablist"], [role="tabpanel"]');
    if (pane == null || !root.contains(pane)) return;
    const tabs = readTabs().filter(({ id }) => !blocked(id));
    const index = tabs.findIndex(({ element }) => element.getAttribute("aria-selected") === "true");
    if (index < 0 || tabs.length < 2) return;
    const step = button === GamepadButton.BUMPER_LEFT ? -1 : 1;
    const next = tabs[(index + step + tabs.length) % tabs.length];
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    showTab(next.id);
  };
  const observer = new owner.MutationObserver(sync);
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
  root.addEventListener("vgp_onbuttondown", onButton, true);
  sync();
  return () => {
    observer.disconnect();
    root.removeEventListener("vgp_onbuttondown", onButton, true);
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

function readSelectedTab(root: HTMLElement, appId: number): NativeTab | undefined {
  const selected = root.querySelector('[role="tab"][aria-selected="true"]');
  const labelId = selected?.id;
  const panelId = selected?.getAttribute("aria-controls") || (labelId ? labelId + "_Content" : "");
  const panel = panelId ? root.ownerDocument.getElementById(panelId) : null;
  if (panel === null || !root.contains(panel) || panel.getAttribute("role") !== "tabpanel") return undefined;
  const id = /(?:»|:)(WhatsNew|YourStuff|Community)_Content$/u.exec(panelId)?.[1];
  if (id === "YourStuff") return { id, panel, rail: readYourStuffRail(panel, appId) };
  if (id === "WhatsNew" || id === "Community") return { id, panel, stockFeed: readStockFeed(panel, appId, id) };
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

export function NativeLibraryProviderTab({ appId, subscribe, readContent, observeArtwork, readMastery, shouldHideTab, artworkCss }: {
  readonly appId: number;
  readonly subscribe: (listener: () => void) => () => void;
  readonly readContent: (appId: number, tab: ProviderTab) => ReactElement | undefined;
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
  const [active, setActive] = useState<NativeTab>();
  const [host, setHost] = useState<HTMLElement>();

  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    const owner = root?.ownerDocument.defaultView;
    if (root == null || owner == null) return;
    const update = () => {
      const next = readSelectedTab(root, appId);
      setActive(previous => previous?.panel === next?.panel && previous?.id === next?.id
        && previous?.rail === next?.rail && previous?.stockFeed === next?.stockFeed ? previous : next);
    };
    const observer = new owner.MutationObserver(update);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
    update();
    return () => observer.disconnect();
  }, [appId]);

  const hideCommunity = shouldHideTab(appId, "Community");
  const hideGameInfo = shouldHideTab(appId, "GameInfo");
  useLayoutEffect(() => {
    const root = anchor.current?.parentElement;
    if (root == null || (!hideCommunity && !hideGameInfo)) return;
    return restrictNativeLibraryTabs(root, appId, shouldHideTab);
  }, [appId, hideCommunity, hideGameInfo, shouldHideTab]);

  const tab = active?.id;
  const pane = active?.panel;
  const rail = active?.rail;
  const stockFeed = active?.stockFeed;
  const content = tab === undefined ? undefined : readContent(appId, tab);
  const hasContent = content !== undefined;
  const mastery = tab === "YourStuff" && rail !== undefined ? readMastery(appId, rail) : undefined;
  const hasMastery = mastery !== undefined;
  useLayoutEffect(() => {
    if (tab === "YourStuff" && pane !== undefined && !pane.querySelector("[data-ac-your-stuff-artwork]")) {
      return observeArtwork(pane, appId);
    }
  }, [appId, observeArtwork, pane, tab]);
  useLayoutEffect(() => {
    if (pane === undefined || !hasContent || (tab === "YourStuff" && rail === undefined)) return;
    const existing = tab === "YourStuff" ? caption : tab === "Community" ? "[data-achievement-companion-native-community]"
      : "[data-achievement-companion-ra-activity], [data-ac-native-local-activity]";
    if (pane.querySelector(existing) !== null) return;
    const mount = pane.ownerDocument.createElement("div");
    if (tab === "YourStuff") rail?.before(mount);
    else if (tab === "WhatsNew") pane.prepend(mount);
    else pane.append(mount);
    setHost(mount);
    return () => {
      mount.remove();
      setHost(previous => previous === mount ? undefined : previous);
    };
  }, [appId, hasContent, pane, rail, tab]);
  useLayoutEffect(() => {
    if (stockFeed === undefined || !hasContent) return;
    const display = stockFeed.style.display;
    stockFeed.style.display = "none";
    return () => { stockFeed.style.display = display; };
  }, [hasContent, stockFeed]);
  useLayoutEffect(() => {
    if (rail === undefined || !hasMastery) return;
    rail.setAttribute("data-ac-your-stuff-mastered", "");
    return () => rail.removeAttribute("data-ac-your-stuff-mastered");
  }, [hasMastery, rail]);

  return <>
    <span ref={anchor} data-ac-library-provider-tab-anchor="" hidden />
    {tab === "YourStuff" && <style>{artworkCss}</style>}
    {host !== undefined && pane?.contains(host) && content !== undefined ? createPortal(content, host) : null}
    {rail !== undefined && mastery !== undefined ? createPortal(mastery, rail) : null}
  </>;
}
