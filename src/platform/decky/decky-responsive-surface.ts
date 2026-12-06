import { useCallback, useRef, type MutableRefObject, type RefCallback } from "react";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { loadDeckySteamHardware, type DeckySteamHardware } from "./decky-steam-hardware";

export type DeckyResponsiveSurface = "qam" | "full-screen";
export type DeckySurfaceLayout = "compact" | "regular" | "expanded";

export function resolveDeckySurfaceLayout(
  surface: DeckyResponsiveSurface,
  width: number,
  height: number,
  formFactor: DeckySteamHardware["formFactor"],
): DeckySurfaceLayout {
  // The host's usable CSS size wins. A computer can use the more spacious
  // TV presentation at an intermediate size, but both axes still need room.
  if (surface === "qam") {
    if (width < 285 || height < 390) return "compact";
    return width >= (formFactor === "computer" ? 346 : 368) && height >= 440 ? "expanded" : "regular";
  }
  if (width < 700 || height < 480) return "compact";
  const [expandedWidth, expandedHeight] = formFactor === "computer" ? [1050, 600] : [1180, 640];
  return width >= expandedWidth && height >= expandedHeight ? "expanded" : "regular";
}

const surfaceMarker = "data-ac-responsive-surface";
const layoutMarker = "data-ac-responsive-layout";
const narrowMarker = "data-ac-responsive-narrow";
const hardwareMarker = "data-ac-responsive-hardware";

/** Measure the visible QAM scroll pane, without using the growing list height. */
export function observeDeckySurfaceLayout(
  root: HTMLElement,
  surface: DeckyResponsiveSurface,
  hardwareResult: Promise<DeckySteamHardware>,
): () => void {
  const owner = root.ownerDocument.defaultView;
  const pane = surface === "qam" ? findDeckyScrollContainerAncestor(root) : root;
  let hardware: Pick<DeckySteamHardware, "kind" | "formFactor"> = { kind: "unknown", formFactor: "unknown" };
  let lastLayout: DeckySurfaceLayout | undefined;
  let wasNarrow: boolean | undefined;
  let active = true;
  const update = () => {
    const width = root.clientWidth;
    const height = pane?.clientHeight ?? owner?.innerHeight ?? 0;
    // Hidden or retained routes may briefly report zero before Steam lays
    // them out. Keep the last fit until a useful measurement is available.
    if (width <= 0 || height <= 0) return;
    const layout = resolveDeckySurfaceLayout(surface, width, height, hardware.formFactor);
    if (layout !== lastLayout) {
      root.setAttribute(layoutMarker, layout);
      lastLayout = layout;
    }
    const narrow = surface === "full-screen" && width < 700;
    if (narrow !== wasNarrow) {
      root.toggleAttribute(narrowMarker, narrow);
      wasNarrow = narrow;
    }
  };
  root.setAttribute(surfaceMarker, surface);
  root.setAttribute(hardwareMarker, hardware.kind);
  update();
  void hardwareResult.then(result => {
    if (!active) return;
    hardware = result;
    if (root.getAttribute(hardwareMarker) !== result.kind) root.setAttribute(hardwareMarker, result.kind);
    update();
  });
  const Resize = (owner as (Window & typeof globalThis) | null)?.ResizeObserver;
  const observer = Resize === undefined ? undefined : new Resize(update);
  observer?.observe(root);
  if (pane !== null && pane !== root) observer?.observe(pane);
  owner?.addEventListener("resize", update);
  const visualViewport = owner?.visualViewport;
  visualViewport?.addEventListener("resize", update);
  return () => {
    active = false;
    observer?.disconnect();
    owner?.removeEventListener("resize", update);
    visualViewport?.removeEventListener("resize", update);
    for (const marker of [surfaceMarker, layoutMarker, narrowMarker, hardwareMarker]) root.removeAttribute(marker);
  };
}

/** Resize updates only scoped attributes, so Decky focus and scroll stay mounted. */
export function useDeckyResponsiveSurface<T extends HTMLElement>(
  surface: DeckyResponsiveSurface,
  elementRef?: MutableRefObject<T | null>,
): RefCallback<T> {
  const disconnect = useRef<() => void>();
  return useCallback((element: T | null) => {
    disconnect.current?.();
    if (elementRef !== undefined) elementRef.current = element;
    disconnect.current = element === null
      ? undefined
      : observeDeckySurfaceLayout(element, surface, loadDeckySteamHardware());
  }, [elementRef, surface]);
}
