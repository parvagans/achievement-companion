import { useLayoutEffect, useRef } from "react";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";

const artworkMarker = "data-ac-native-list-art";
const lockedMarker = "data-ac-native-list-art-locked";
const rowSelector = "[data-tableindex], [data-ac-native-locked-achievement]";

const artworkCss = `
img[${artworkMarker}] { object-fit: cover; }
img[${artworkMarker}][${lockedMarker}] { filter: grayscale(1); }
`;

interface ArtworkFiber {
  readonly memoizedProps?: {
    readonly achievement?: { readonly api_name?: unknown; readonly strID?: unknown };
    readonly unlocked?: unknown;
  };
  readonly return?: ArtworkFiber | null;
}

export function readNativeAchievementArtworkUnlocked(image: HTMLImageElement): boolean | undefined {
  const key = Object.keys(image).find(name => name.startsWith("__reactFiber$"));
  if (key === undefined) return undefined;
  let fiber = (image as unknown as Record<string, ArtworkFiber>)[key];
  for (let depth = 0; fiber != null && depth < 8; depth++) {
    const props = fiber.memoizedProps;
    const id = props?.achievement?.api_name ?? props?.achievement?.strID;
    if (typeof id === "string" && id.length > 0 && typeof props?.unlocked === "boolean") return props.unlocked;
    fiber = fiber.return ?? undefined;
  }
  return undefined;
}

/** Batch updates for mounted virtual rows in the active pane. Steam owns focus, filters, and image loading. */
function observeArtwork(pane: HTMLElement, subscribe: (listener: () => void) => () => void): () => void {
  const owner = pane.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (owner === null) return () => {};
  const painted = new Set<HTMLImageElement>();
  let frame: number | undefined;
  const clear = (image: HTMLImageElement) => {
    image.removeAttribute(artworkMarker);
    image.removeAttribute(lockedMarker);
    painted.delete(image);
  };
  const apply = () => {
    frame = undefined;
    for (const image of painted) if (!pane.contains(image) || image.closest(rowSelector) === null) clear(image);
    for (const row of pane.querySelectorAll(rowSelector)) {
      for (const image of row.querySelectorAll("img")) {
        const unlocked = readNativeAchievementArtworkUnlocked(image);
        if (unlocked === undefined) {
          if (painted.has(image)) clear(image);
          continue;
        }
        image.toggleAttribute(artworkMarker, true);
        image.toggleAttribute(lockedMarker, !unlocked);
        painted.add(image);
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

export function NativeAchievementListArtwork({ overlay, subscribe }: {
  readonly overlay: boolean;
  readonly subscribe: (listener: () => void) => () => void;
}): JSX.Element {
  const anchor = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = anchor.current;
    if (element === null) return;
    const pane = (overlay ? readNativeOverlayAchievementLayout(element)?.pane : undefined)
      ?? findNativeConsoleAchievementPane(element);
    if (pane !== undefined) return observeArtwork(pane, subscribe);
  }, [overlay, subscribe]);
  return <><span ref={anchor} data-ac-native-list-artwork-anchor="" hidden /><style>{artworkCss}</style></>;
}
