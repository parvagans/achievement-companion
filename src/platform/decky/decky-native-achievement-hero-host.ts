import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";

const headerMarker = "data-ac-native-achievement-hero-replaced";
const actionsMarker = "data-ac-native-achievement-hero-actions";
export const NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS = "data-ac-native-hidden-achievement-controls";
export const NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR = "data-ac-native-overlay-achievement-anchor";
const visibleHeroAnchor = "[data-ac-native-achievement-hero-anchor][data-ac-native-achievement-hero-visible]";
const interactive = "button, a[href], input, select, textarea, [role='button'], [role='link'], [tabindex]:not([tabindex='-1'])";
const branchMarker = "data-ac-native-action-branch";
const preservedHeader = `:is(${visibleHeroAnchor} + [${actionsMarker}], ${visibleHeroAnchor} + [${NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS}] + [${actionsMarker}])`;
export type NativeAchievementHeroSurface = "library" | "overlay";

export const NATIVE_ACHIEVEMENT_HERO_HOST_CSS = `
${visibleHeroAnchor} + [${headerMarker}],
${visibleHeroAnchor} + [${NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS}] + [${headerMarker}] { display: none; }
[data-ac-native-achievement-hero-anchor]:not([data-ac-native-achievement-hero-visible], [data-ac-native-achievement-hero-fallback]) { display: none; }
`;

export const NATIVE_ACHIEVEMENT_HERO_ACTIONS_CSS = `
${preservedHeader} {
  display: flex; justify-content: flex-end; align-items: center;
  min-block-size: 0; margin: 0; padding-block: .2em;
}
${preservedHeader} > [${branchMarker}] {
  display: flex; justify-content: flex-end; align-items: center;
  min-block-size: 0; margin: 0; padding: 0;
}
${preservedHeader} > :not([${branchMarker}], ${interactive}),
${preservedHeader} [${branchMarker}] > :not([${branchMarker}], ${interactive}) { display: none; }
`;

export interface NativeAchievementHeroHost {
  readonly header: Element;
  readonly pane: HTMLElement;
  readonly title: string;
  readonly artwork?: string | undefined;
  readonly portrait: boolean;
  readonly preservesActions: boolean;
}

function nativeAchievementHeaderSibling(anchor: HTMLElement): Element | null {
  const sibling = anchor.nextElementSibling;
  // The reveal action can appear after the provider model loads.
  return sibling?.hasAttribute(NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS) ? sibling.nextElementSibling : sibling;
}

function nativeOverlayAchievementIdentity(anchor: HTMLElement): Element | null {
  return anchor.parentElement?.querySelector(":scope > [" + NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR + "]") ?? null;
}

/** Both Steam headers use named grid slots. The compact overlay omits the summary slot. */
export function readNativeAchievementHeroHost(
  anchor: HTMLElement, pane: HTMLElement, surface: NativeAchievementHeroSurface = "library", preserveHeaderActions = false,
): NativeAchievementHeroHost | undefined {
  const header = nativeAchievementHeaderSibling(anchor);
  if (header === null || header.matches(interactive)) return undefined;
  const preservesActions = header.querySelector(interactive) !== null;
  if (preservesActions && !preserveHeaderActions) return undefined;
  const slots = new Map(Array.from(header.children, (element) => [
    (element as HTMLElement).style?.getPropertyValue("--grid-area").trim(), element,
  ]));
  const capsule = slots.get("capsule");
  const title = slots.get("title")?.querySelector("h1,[role='heading']")?.textContent?.trim();
  const expectedSlots = surface === "overlay" ? 2 : 3;
  if (surface === "overlay" && header.children.length === expectedSlots && !slots.has("title") && !slots.has("capsule")
    && header.firstElementChild?.querySelector("h1,[role='heading']")) {
    // The compact Steam header now shows a generic heading and the aggregate count.
    // Use the game identity supplied by the owning Steam overlay, not that heading.
    const overlayTitle = nativeOverlayAchievementIdentity(anchor)?.getAttribute(NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR)?.trim();
    if (overlayTitle) return { header, pane, title: overlayTitle, portrait: false, preservesActions };
  }
  if (header.children.length !== expectedSlots || capsule === undefined || !title
    || (surface === "library" && !slots.has("header"))) return undefined;
  const image = capsule.querySelector("img");
  return { header, pane, title, preservesActions, artwork: image?.currentSrc || image?.getAttribute("src") || undefined,
    portrait: image !== null && image.naturalWidth > 0 && image.naturalHeight > image.naturalWidth * 1.25 };
}

/** Steam places the compact header region and the scrollable list next to each other. */
export function readNativeOverlayAchievementLayout(anchor: HTMLElement): { scope: HTMLElement; pane: HTMLElement } | undefined {
  const headerRegion = anchor.parentElement?.parentElement;
  const scope = headerRegion?.parentElement;
  const pane = headerRegion?.nextElementSibling;
  const view = anchor.ownerDocument.defaultView;
  if (scope == null || scope.childElementCount !== 2 || pane == null || view == null || !(pane instanceof view.HTMLElement)) return undefined;
  const { overflowY } = view.getComputedStyle(pane);
  return overflowY === "auto" || overflowY === "scroll" ? { scope, pane } : undefined;
}

/** Locate the verified list from an inline toolbar control, even if Steam fixes the toolbar outside the list. */
export function findNativeOverlayAchievementPane(control: HTMLElement): HTMLElement | undefined {
  for (let scope = control.parentElement; scope !== null && scope !== control.ownerDocument.body; scope = scope.parentElement) {
    if (scope.childElementCount !== 2) continue;
    const anchor = scope.firstElementChild?.querySelector<HTMLElement>(`[${NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR}]`);
    const layout = anchor == null ? undefined : readNativeOverlayAchievementLayout(anchor);
    if (layout?.scope === scope) return layout.pane;
  }
  return undefined;
}

interface NativeAchievementHeroPane {
  readonly pane: HTMLElement;
  readonly overlayScope?: HTMLElement;
}

/** Wait for Steam to commit the surrounding layout before binding the header and list. */
export function observeNativeAchievementHeroPane(
  anchor: HTMLElement, surface: NativeAchievementHeroSurface, onReady: (layout: NativeAchievementHeroPane) => void,
): () => void {
  const { body, defaultView: owner } = anchor.ownerDocument;
  if (owner === null) return () => undefined;
  const read = (): NativeAchievementHeroPane | undefined => {
    if (surface === "overlay") {
      const layout = readNativeOverlayAchievementLayout(anchor);
      return layout === undefined ? undefined : { pane: layout.pane, overlayScope: layout.scope };
    }
    const pane = findNativeConsoleAchievementPane(anchor);
    return pane === undefined ? undefined : { pane };
  };
  const initial = read();
  if (initial !== undefined) {
    onReady(initial);
    return () => undefined;
  }

  const options = { childList: true, attributes: true, attributeFilter: ["class", "style"] };
  const observeCandidates = () => {
    observer.disconnect();
    if (surface === "overlay") {
      const headerRegion = anchor.parentElement?.parentElement;
      for (const candidate of [anchor.parentElement, headerRegion, headerRegion?.parentElement, headerRegion?.nextElementSibling]) {
        if (candidate != null && candidate !== body) observer.observe(candidate, options);
      }
    } else {
      for (let parent = anchor.parentElement; parent !== null && parent !== body; parent = parent.parentElement) {
        observer.observe(parent, options);
      }
    }
  };
  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const observer = new Observer(retry);
  let frame: number | undefined;
  function stop(): void {
    observer.disconnect();
    if (frame !== undefined) owner?.cancelAnimationFrame(frame);
    frame = undefined;
  }
  function retry(): void {
    const next = read();
    if (next === undefined) observeCandidates();
    else {
      stop();
      onReady(next);
    }
  }
  observeCandidates();
  frame = owner.requestAnimationFrame(() => {
    frame = undefined;
    retry();
  });
  return stop;
}

export function observeNativeAchievementHeroHost(
  anchor: HTMLElement,
  pane: HTMLElement,
  onChange: (host: NativeAchievementHeroHost | undefined) => void,
  surface: NativeAchievementHeroSurface = "library",
  preserveHeaderActions = false,
): () => void {
  const parent = anchor.parentElement;
  const owner = anchor.ownerDocument.defaultView;
  if (parent === null || owner === null) return () => undefined;
  let current: NativeAchievementHeroHost | undefined;
  let observedHeader: Element | null = null;
  let observedIdentity: Element | null = null;
  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const headerObserver = new Observer(update);
  const parentObserver = new Observer(update);
  parentObserver.observe(parent, { childList: true });

  // Only inspect the verified header when its controls change. Relational CSS
  // selectors here also made Chromium inspect every virtualized achievement row.
  let branches = new Set<Element>();
  function syncActionBranches(header?: Element): void {
    if (!header && !branches.size) return;
    const next = new Set<Element>();
    for (const action of Array.from(header?.querySelectorAll(interactive) ?? [])) {
      for (let node = action.parentElement; node && node !== header; node = node.parentElement) {
        if (node.matches(interactive) || next.has(node)) break;
        next.add(node);
      }
    }
    for (const node of branches) if (!next.has(node)) node.removeAttribute(branchMarker);
    for (const node of next) if (!branches.has(node)) node.setAttribute(branchMarker, "");
    branches = next;
  }

  const clearHeaderMarkers = (header: Element | undefined): void => {
    header?.removeAttribute(headerMarker);
    header?.removeAttribute(actionsMarker);
  };

  function update(): void {
    const header = nativeAchievementHeaderSibling(anchor);
    const identity = surface === "overlay" ? nativeOverlayAchievementIdentity(anchor) : null;
    if (header !== observedHeader || identity !== observedIdentity) {
      headerObserver.disconnect();
      observedHeader?.removeEventListener("load", update, true);
      observedHeader = header;
      observedIdentity = identity;
      if (identity !== null) headerObserver.observe(identity, { attributeFilter: [NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR] });
      if (header !== null) {
        headerObserver.observe(header, { childList: true, subtree: true, characterData: true,
          attributes: true, attributeFilter: ["src", "srcset", "style", "role", "tabindex", "href"] });
        header.addEventListener("load", update, true);
      }
    }
    const next = readNativeAchievementHeroHost(anchor, pane, surface, preserveHeaderActions);
    syncActionBranches(next?.preservesActions ? next.header : undefined);
    if (next?.header === current?.header && next?.title === current?.title
      && next?.artwork === current?.artwork && next?.portrait === current?.portrait
      && next?.preservesActions === current?.preservesActions) return;
    clearHeaderMarkers(current?.header);
    if (next !== undefined) next.header.setAttribute(next.preservesActions ? actionsMarker : headerMarker, "");
    current = next;
    onChange(next);
  }
  update();
  return () => {
    parentObserver.disconnect();
    syncActionBranches();
    headerObserver.disconnect();
    observedHeader?.removeEventListener("load", update, true);
    clearHeaderMarkers(current?.header);
  };
}
