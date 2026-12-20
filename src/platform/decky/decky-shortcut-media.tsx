import { Component, Fragment, isValidElement, createElement, useLayoutEffect, useState, type ComponentType, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import { shortcutMediaId } from "./decky-shortcut-media-id";
import { isNativeSteamShortcutOverview } from "./decky-native-steam-achievement-contract";

interface MediaClient {
  getQueryData(key: readonly string[]): Parameters<typeof shortcutMediaId>[1];
  getQueryCache(): { subscribe(fn: (event: { query?: { queryKey: readonly unknown[] } }) => void): () => void };
}

export function observeShortcutMedia(appId: number, client: unknown,
  overview: (id: number) => unknown, notify: (id?: string) => void) {
  if (!client || !isNativeSteamShortcutOverview(overview(appId), appId)) return;
  const cache = client as MediaClient;
  const update = () => {
    try {
      notify(shortcutMediaId(appId, cache.getQueryData(["screenshots", "local"]), id => !!overview(id)));
    } catch { notify(); }
  };
  const unsubscribe = cache.getQueryCache().subscribe(({ query }) => {
    if (query?.queryKey[0] === "screenshots" && query.queryKey[1] === "local") update();
  });
  update();
  return unsubscribe;
}

// Keep the native Media grid, viewer and original screenshot handles. Only
// this additional Media instance receives the lookup ID, never the app store.
class MediaBoundary extends Component<{ children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

// The empty native section contains controller glyph images too. Steam
// wraps its how-to instructions in a Fragment instead of a media grid.
function isEmptyMedia(region: HTMLElement) {
  for (const { memoizedProps: props } of nativeAncestors(region, 10)) {
    if (props?.["feature"] !== 3) continue;
    const body = props["children"];
    if (!isValidElement<{ children?: ReactNode }>(body)) return false;
    const child = body.props.children;
    if (isValidElement(child)) return child.type === Fragment;
    return Array.isArray(child) && child.some(item => isValidElement(item) && item.type === Fragment);
  }
  return false;
}

function lookup(panel: HTMLElement, appId: number, id: string) {
  for (const region of panel.querySelectorAll<HTMLElement>('[role="region"]')) {
    if (region.closest("[data-ac-shortcut-media]")) continue;
    let media = false;
    for (const { type, memoizedProps: props } of nativeAncestors(region, 12)) {
      if (props?.["feature"] === 3) media = true;
      if (!media || !props?.["overview"]) continue;
      const original = props["overview"] as { gameid?: string };
      if (typeof type !== "function" || !props["details"] || props["setSections"]
        || !isNativeSteamShortcutOverview(original, appId) || original.gameid === id) break;
      const overview = Object.create(original, { gameid: { value: id } });
      const element = createElement(type as ComponentType<Record<string, unknown>>, { ...props, overview });
      return { region, element };
    }
  }
  return;
}

export function ShortcutMedia({ appId, panel, rail, observe }: {
  appId: number;
  panel: HTMLElement;
  rail: HTMLElement | undefined;
  observe: (appId: number, notify: (id?: string) => void) => (() => void) | undefined;
}) {
  const [id, setId] = useState<string>();
  const [mount, setMount] = useState<{ host: HTMLElement; element: ReactNode }>();
  useLayoutEffect(() => observe(appId, setId), [appId, observe]);
  useLayoutEffect(() => {
    const owner = panel.ownerDocument.defaultView;
    if (!id || !owner) return;
    const host = panel.ownerDocument.createElement("div");
    host.dataset["acShortcutMedia"] = id;
    let current: HTMLElement | undefined;
    let previous = "";
    const restore = () => {
      if (current) current.style.display = previous;
      current = undefined;
      host.remove();
    };
    const sync = () => {
      if (!current || !panel.contains(current)) {
        restore();
        const match = lookup(panel, appId, id);
        if (!match) return;
        current = match.region;
        previous = current.style.display;

        setMount({ host, element: match.element });
      }
      // React can move the native regions after the portal mounts. Keep our
      // host next to Media, after the achievement rail, without moving Steam nodes.
      if (rail && rail.parentElement === current.parentElement && panel.contains(rail)) {
        if (rail.nextElementSibling !== host) rail.after(host);
      } else if (current.previousElementSibling !== host) current.before(host);
      // Never obscure native clips, recordings or correctly associated shots.
      const ready = !!host.querySelector('[role="button"] img[src*="/screenshots/"]');
      host.hidden = !ready;
      current.style.display = ready && isEmptyMedia(current) ? "none" : previous;
    };
    const observer = new owner.MutationObserver(sync);
    observer.observe(panel, { childList: true, subtree: true });
    sync();
    return () => { observer.disconnect(); restore(); setMount(undefined); };
  }, [appId, panel, rail, id]);
  return mount ? createPortal(<MediaBoundary>{mount.element}</MediaBoundary>, mount.host) : null;
}
