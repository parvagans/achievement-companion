import { DECKY_PSN_NATIVE_DIAGNOSTICS } from "./decky-psn-native-diagnostics-build";
import { observePsnNativeAchievementLoad } from "./decky-psn-native-diagnostics";
import { getNativeSteamAchievementArtworkSources } from "../../providers/steam/artwork";
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { isSupportCaptureActive, subscribeSupportDiagnostics } from "./decky-support-diagnostics";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import { observeChangedNativeAchievementRows } from "./decky-native-achievement-row-observer";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "./decky-native-steam-achievement-conversion";
import { readXeniaGrayscaleIconSource } from "./providers/xenia/grayscale-artwork";

const artworkMarker = "data-ac-native-list-art";
const lockedMarker = "data-ac-native-list-art-locked";
const rowAttributes = ["data-tableindex", "data-ac-native-locked-achievement"];
const listRowSelector = rowAttributes.map(attribute => `[${attribute}]`).join(", ");

export const nativeAchievementArtworkCss = `
img[${artworkMarker}] { object-fit: cover; }
/* Steam expands the selected carousel tile. Reserve the square before
   laying out its description, including when a theme changes row height. */
[role="tabpanel"] [role="listitem"] [role="button"] > :has(> img[${artworkMarker}]) {
  flex: 0 0 auto !important;
  aspect-ratio: 1;
  width: auto !important;
}
[role="tabpanel"] [role="listitem"] [role="button"] > :has(> img[${artworkMarker}]) + * {
  min-width: 0 !important;
  flex: 1 1 0% !important;
}
img[${artworkMarker}][${lockedMarker}] { filter: grayscale(1); }
`;

interface ArtworkProps {
  readonly achievement?: {
    readonly api_name?: unknown;
    readonly strID?: unknown;
    readonly icon_achieved?: unknown;
    readonly icon_unachieved?: unknown;
  };
  readonly unlocked?: unknown;
}

function readNativeAchievementArtwork(image: HTMLImageElement) {
  for (const { memoizedProps } of nativeAncestors(image, 8)) {
    const props = memoizedProps as ArtworkProps | undefined;
    const achievement = props?.achievement;
    const id = achievement?.api_name ?? achievement?.strID;
    if (typeof id === "string" && id.length > 0 && typeof props?.unlocked === "boolean") {
      return { id, unlocked: props.unlocked, icon: props.unlocked ? achievement?.icon_achieved : achievement?.icon_unachieved };
    }
  }
  return undefined;
}

export function readNativeAchievementArtworkUnlocked(image: HTMLImageElement): boolean | undefined {
  return readNativeAchievementArtwork(image)?.unlocked;
}

const providerRowId = /^(ra|rpcs3|shadps4|xenia|psn|xbox-network|gog):.+$/u;
const inlineIcon = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/u;

export function providerAchievementIcon(rowId: string, icon: string): string | undefined {
  const provider = providerRowId.exec(rowId)?.[1];
  if (provider === undefined) return undefined;
  if (icon === NATIVE_HIDDEN_ACHIEVEMENT_ICON || inlineIcon.test(icon)) return icon;
  if (provider === "xenia") {
    const contained = readXeniaGrayscaleIconSource(icon);
    if (contained !== undefined && inlineIcon.test(contained)) return icon;
  }
  if (icon.length > 2_048 || !icon.startsWith("https://")) return undefined;
  try {
    const url = new URL(icon);
    if (!url.hostname || url.username || url.password || url.port) return undefined;
    // Network providers have already validated the URLs before publishing their rows.
    // RA also accepts relative badge paths. Limit those rows to RA's own hosts here.
    if (provider !== "ra" || url.hostname === "retroachievements.org" || url.hostname.endsWith(".retroachievements.org")) return icon;
  } catch { /* Leave an invalid source to Steam. */ }
  return undefined;
}

export function readSteamCachedAchievementIcon(source: string | null, cachePath: string): string | undefined {
  const steamOrigin = "https://steamloopback.host";
  const path = source?.startsWith(steamOrigin + "/") ? source.slice(steamOrigin.length) : source;
  return path?.startsWith(cachePath) ? path.slice(cachePath.length) : undefined;
}

/** Batch updates for mounted virtual rows in the active pane. Steam owns focus, filters, and image loading. */
export function observeNativeAchievementArtwork(pane: HTMLElement, appId: number, isShortcut: (appId: number) => boolean,
  subscribe: (listener: () => void) => () => void, surface: "list" | "your-stuff" = "list"): () => void {
  const yourStuff = surface === "your-stuff";
  const rowSelector = yourStuff ? "img" : listRowSelector;
  const painted = new Map<HTMLImageElement, HTMLElement>();
  const repaired = new Map<HTMLImageElement, { original: string; replacement: string; steamRowId?: string }>();
  const cachePath = `/clientassets/achievements/${appId}/`;
  const restore = (image: HTMLImageElement) => {
    const repair = repaired.get(image);
    if (repair === undefined) return;
    repaired.delete(image);
    if (image.getAttribute("src") === repair.replacement) image.setAttribute("src", repair.original);
  };
  const clear = (image: HTMLImageElement) => {
    restore(image);
    image.removeAttribute(artworkMarker);
    image.removeAttribute(lockedMarker);
    painted.delete(image);
  };
  const repairFailedSteamIcon = (image: HTMLImageElement, artwork: ReturnType<typeof readNativeAchievementArtwork>) => {
    if (artwork === undefined || typeof artwork.icon !== "string" || providerRowId.test(artwork.id)
      || isShortcut(appId) || repaired.has(image)) return;
    const src = image.getAttribute("src");
    if (src === null) return;
    const candidates = getNativeSteamAchievementArtworkSources(appId, artwork.icon);
    const current = src.startsWith(cachePath) ? "https://steamloopback.host" + src : src;
    const fallback = candidates.find(candidate => candidate !== current);
    if (!candidates.includes(current) || fallback === undefined) return;
    repaired.set(image, { original: src, replacement: fallback, steamRowId: artwork.id });
    image.setAttribute("src", fallback);
  };
  const onImageError = (event: Event) => {
    const image = event.target as HTMLImageElement | null;
    if (image?.tagName !== "IMG" || !pane.contains(image) || !image.closest(rowSelector)) return;
    repairFailedSteamIcon(image, readNativeAchievementArtwork(image));
  };
  pane.addEventListener("error", onImageError, true);
  const apply = (changedRows?: ReadonlySet<HTMLElement>) => {
    const canRepair = isShortcut(appId);
    for (const [image, row] of painted) {
      if (changedRows !== undefined && !changedRows.has(row)) continue;
      if (!pane.contains(image) || image.closest(rowSelector) !== row) clear(image);
    }
    for (const row of changedRows ?? pane.querySelectorAll<HTMLElement>(rowSelector)) {
      if (!pane.contains(row) || !row.matches(rowSelector)) continue;
      for (const image of yourStuff ? [row as HTMLImageElement] : row.querySelectorAll("img")) {
        if (image.closest(rowSelector) !== row) continue;
        const artwork = readNativeAchievementArtwork(image);
        if (artwork === undefined || (yourStuff && !providerRowId.test(artwork.id))) {
          if (painted.has(image)) clear(image);
          continue;
        }
        image.toggleAttribute(artworkMarker, true);
        image.toggleAttribute(lockedMarker, !artwork.unlocked);
        painted.set(image, row);

        const src = image.getAttribute("src");
        const repair = repaired.get(image);
        if (repair !== undefined && repair.replacement !== src) repaired.delete(image);
        if (!canRepair) {
          if (repair?.steamRowId !== undefined && src === repair.replacement &&
            (repair.steamRowId !== artwork.id || typeof artwork.icon !== "string"
              || !getNativeSteamAchievementArtworkSources(appId, artwork.icon).includes(repair.replacement))) restore(image);
          if (image.complete && image.currentSrc && image.naturalWidth === 0) repairFailedSteamIcon(image, artwork);
          continue;
        }
        // Steam's new client treats provider URLs as filenames in its own offline cache.
        // Only repair the exact cache URL for the native row's currently selected icon.
        const rowIcon = typeof artwork.icon === "string" ? readSteamCachedAchievementIcon(artwork.icon, cachePath) ?? artwork.icon : undefined;
        const cachedIcon = readSteamCachedAchievementIcon(src, cachePath);
        if (src !== null && cachedIcon !== undefined && cachedIcon === rowIcon) {
          const icon = providerAchievementIcon(artwork.id, cachedIcon);
          if (icon !== undefined) {
            repaired.set(image, { original: src, replacement: icon });
            image.setAttribute("src", icon);
          }
        } else if (repair !== undefined && src === repair.replacement && rowIcon !== src) {
          restore(image);
        }
      }
    }
  };
  const observation = observeChangedNativeAchievementRows(pane, {
    selector: rowSelector, rowAttributes: yourStuff ? [] : rowAttributes, contentAttributes: ["src"],
    ignoreMutation(record) {
      if (record.attributeName !== "src") return false;
      const image = record.target as HTMLImageElement;
      return repaired.get(image)?.replacement === image.getAttribute("src");
    },
  }, apply);
  const unsubscribe = subscribe(observation.scheduleFull);
  return () => {
    unsubscribe();
    pane.removeEventListener("error", onImageError, true);
    observation.stop();
    for (const image of painted.keys()) clear(image);
  };
}

/** Observe the native carousel without replacing its controller targets or image effects. */
export function NativeYourStuffArtwork({ appId, children, subscribe }: {
  readonly appId: number;
  readonly children: ReactNode;
  readonly subscribe: (listener: () => void) => () => void;
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (host.current === null) return;
    return observeNativeAchievementArtwork(host.current, appId, () => true, subscribe, "your-stuff");
  }, [appId, subscribe]);
  return <div ref={host} data-ac-your-stuff-artwork="" style={{ display: "contents" }}>
    <style>{nativeAchievementArtworkCss}</style>
    {children}
  </div>;
}

export function NativeAchievementListArtwork({ appId, isShortcut, overlay, subscribe }: {
  readonly appId: number;
  readonly isShortcut: (appId: number) => boolean;
  readonly overlay: boolean;
  readonly subscribe: (listener: () => void) => () => void;
}): JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null);
  const capturing = useSyncExternalStore(subscribeSupportDiagnostics, isSupportCaptureActive, isSupportCaptureActive);
  useEffect(() => {
    const element = anchor.current;
    if (element === null) return;
    const pane = (overlay ? readNativeOverlayAchievementLayout(element)?.pane : undefined)
      ?? element.closest<HTMLElement>("[data-ac-console-achievement-page]")
      ?? findNativeConsoleAchievementPane(element);
    if (pane === undefined) return;
    return observeNativeAchievementArtwork(pane, appId, isShortcut, subscribe);
  }, [appId, isShortcut, overlay, subscribe]);
  useLayoutEffect(() => {
    const element = anchor.current;
    if (element === null || (!capturing && !DECKY_PSN_NATIVE_DIAGNOSTICS)) return;
    const readPane = () => overlay ? readNativeOverlayAchievementLayout(element)?.pane : findNativeConsoleAchievementPane(element);
    const pane = readPane();
    if (pane !== undefined) return observePsnNativeAchievementLoad(pane, appId, overlay);
    // Steam may mount the header before adding the scroll pane.
    const host = element.parentElement?.parentElement?.parentElement;
    const owner = element.ownerDocument.defaultView;
    if (host == null || owner === null) return;
    let cleanup: (() => void) | undefined;
    const observer = new owner.MutationObserver(() => {
      const current = readPane();
      if (current === undefined) return;
      observer.disconnect();
      cleanup = observePsnNativeAchievementLoad(current, appId, overlay);
    });
    observer.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    return () => { observer.disconnect(); cleanup?.(); };
  }, [appId, capturing, overlay]);
  return <><span ref={anchor} data-ac-native-list-artwork-anchor="" hidden /><style>{nativeAchievementArtworkCss}</style></>;
}
