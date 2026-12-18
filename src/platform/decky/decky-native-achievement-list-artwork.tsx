import { useLayoutEffect, useRef } from "react";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "./decky-native-steam-achievement-conversion";
import { readXeniaGrayscaleIconSource } from "./providers/xenia/grayscale-artwork";

const artworkMarker = "data-ac-native-list-art";
const lockedMarker = "data-ac-native-list-art-locked";
const rowSelector = "[data-tableindex], [data-ac-native-locked-achievement]";

const artworkCss = `
img[${artworkMarker}] { object-fit: cover; }
img[${artworkMarker}][${lockedMarker}] { filter: grayscale(1); }
`;

interface ArtworkFiber {
  readonly memoizedProps?: {
    readonly achievement?: {
      readonly api_name?: unknown;
      readonly strID?: unknown;
      readonly icon_achieved?: unknown;
      readonly icon_unachieved?: unknown;
    };
    readonly unlocked?: unknown;
  };
  readonly return?: ArtworkFiber | null;
}

function readNativeAchievementArtwork(image: HTMLImageElement) {
  const key = Object.keys(image).find(name => name.startsWith("__reactFiber$"));
  if (key === undefined) return undefined;
  let fiber = (image as unknown as Record<string, ArtworkFiber>)[key];
  for (let depth = 0; fiber != null && depth < 8; depth++) {
    const props = fiber.memoizedProps;
    const achievement = props?.achievement;
    const id = achievement?.api_name ?? achievement?.strID;
    if (typeof id === "string" && id.length > 0 && typeof props?.unlocked === "boolean") {
      return { id, unlocked: props.unlocked, icon: props.unlocked ? achievement?.icon_achieved : achievement?.icon_unachieved };
    }
    fiber = fiber.return ?? undefined;
  }
  return undefined;
}

export function readNativeAchievementArtworkUnlocked(image: HTMLImageElement): boolean | undefined {
  return readNativeAchievementArtwork(image)?.unlocked;
}

const providerRowId = /^(ra|rpcs3|shadps4|xenia|psn|xbox-network|gog):.+$/u;
const inlineIcon = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/u;

function providerAchievementIcon(rowId: string, icon: string): string | undefined {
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
  subscribe: (listener: () => void) => () => void): () => void {
  const owner = pane.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (owner === null) return () => {};
  const painted = new Set<HTMLImageElement>();
  const repaired = new Map<HTMLImageElement, { original: string; replacement: string }>();
  const cachePath = `/clientassets/achievements/${appId}/`;
  let frame: number | undefined;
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
  const apply = () => {
    frame = undefined;
    const canRepair = isShortcut(appId);
    for (const image of painted) if (!pane.contains(image) || image.closest(rowSelector) === null) clear(image);
    for (const row of pane.querySelectorAll(rowSelector)) {
      for (const image of row.querySelectorAll("img")) {
        const artwork = readNativeAchievementArtwork(image);
        if (artwork === undefined) {
          if (painted.has(image)) clear(image);
          continue;
        }
        image.toggleAttribute(artworkMarker, true);
        image.toggleAttribute(lockedMarker, !artwork.unlocked);
        painted.add(image);

        const src = image.getAttribute("src");
        const repair = repaired.get(image);
        if (repair !== undefined && repair.replacement !== src) repaired.delete(image);
        // Steam's new client treats provider URLs as filenames in its own offline cache.
        // Only repair the exact cache URL for the native row's currently selected icon.
        const rowIcon = typeof artwork.icon === "string" ? readSteamCachedAchievementIcon(artwork.icon, cachePath) ?? artwork.icon : undefined;
        const cachedIcon = canRepair ? readSteamCachedAchievementIcon(src, cachePath) : undefined;
        if (src !== null && cachedIcon !== undefined && cachedIcon === rowIcon) {
          const icon = providerAchievementIcon(artwork.id, cachedIcon);
          if (icon !== undefined) {
            repaired.set(image, { original: src, replacement: icon });
            image.setAttribute("src", icon);
          }
        } else if (repair !== undefined && src === repair.replacement && (!canRepair || rowIcon !== src)) {
          restore(image);
        }
      }
    }
  };
  const schedule = () => { if (frame === undefined) frame = owner.requestAnimationFrame(apply); };
  const observer = new owner.MutationObserver(schedule);
  observer.observe(pane, { childList: true, subtree: true, attributes: true, attributeFilter: ["src", "data-tableindex"] });
  const unsubscribe = subscribe(schedule);
  apply();
  return () => {
    unsubscribe();
    observer.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    for (const image of painted) clear(image);
  };
}

export function NativeAchievementListArtwork({ appId, isShortcut, overlay, subscribe }: {
  readonly appId: number;
  readonly isShortcut: (appId: number) => boolean;
  readonly overlay: boolean;
  readonly subscribe: (listener: () => void) => () => void;
}): JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = anchor.current;
    if (element === null) return;
    const pane = (overlay ? readNativeOverlayAchievementLayout(element)?.pane : undefined)
      ?? findNativeConsoleAchievementPane(element);
    if (pane !== undefined) return observeNativeAchievementArtwork(pane, appId, isShortcut, subscribe);
  }, [appId, isShortcut, overlay, subscribe]);
  return <><span ref={anchor} data-ac-native-list-artwork-anchor="" hidden /><style>{artworkCss}</style></>;
}
