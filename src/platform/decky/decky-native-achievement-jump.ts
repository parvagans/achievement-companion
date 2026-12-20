import { tracePsnNativeDiagnostic } from "./decky-psn-native-diagnostics";
import { getNativeAchievementListIndex, getNativeAchievementVirtualIndex } from "./decky-native-achievement-jump-model";
import { readNativeRowNavigationNode } from "./decky-native-achievement-navigation-node";
import { buildDeckyNativeSteamAchievementsRoute } from "./decky-game-page-achievement-route";
import type { NativeAchievementSchemaTarget } from "./decky-native-steam-achievement-queries";

interface SteamAchievementIdentity {
  readonly strID: string;
}

interface SteamAchievementListProps {
  readonly rgAchieved: readonly SteamAchievementIdentity[];
  readonly rgUnachieved: readonly SteamAchievementIdentity[];
}

interface SteamFiber {
  readonly memoizedProps?: unknown;
  readonly return?: SteamFiber | null;
}

const ROW_SELECTOR = "div[style*='position: absolute']";
// Steam's current group header is a focusable tab stop without a button role.
const GROUP_HEADER_SELECTOR = "[tabindex='0'], [role='button'], button";
let pendingJump: { readonly window: Window; readonly timer: number; readonly generation: number } | undefined;
let generation = 0;

type NativeAchievementJumpSurface = "activity" | "up-next" | "badge" | "your-stuff" | "play-bar" | "game-info";
let opening: { readonly source: string; readonly route: string; readonly started: number } | undefined;
interface NativeAchievementNavigationHost {
  navigate(route: string): void;
  readSchema(appId: number, targetId: string): NativeAchievementSchemaTarget | undefined;
  focus(element: HTMLElement): (() => void) | undefined;
}
let host: NativeAchievementNavigationHost | undefined;
let releaseRetainedOrigin: (() => void) | undefined;
let restoreNativeFilters: (() => void) | undefined;

let returnFocus: {
  readonly appId: number;
  readonly targetRoute: string | undefined;
  readonly sourcePath: string;
  readonly surface: NativeAchievementJumpSurface;
  readonly key: string;
  visitedList: boolean;
} | undefined;

function currentNativePath(): string {
  return globalThis.location.pathname.replace(/^\/routes\//u, "/").replace(/\/$/u, "");
}

export function registerNativeAchievementNavigation(runtime: NativeAchievementNavigationHost): () => void {
  host = runtime;
  return () => {
    if (host !== runtime) return;
    cancelNativeAchievementJump();
    host = undefined;
  };
}

export interface NativeAchievementDestination {
  readonly appId: number;
  readonly targetId?: string | undefined;
  readonly virtualKey?: number | undefined;
  readonly surface?: NativeAchievementJumpSurface | undefined;
  readonly originKey?: string | undefined;
  readonly origin?: HTMLElement | null | undefined;
  readonly document?: Document | undefined;
}

/** Entry point for native game-page interactions. The destination is always Steam-owned. */
export function openNativeSteamAchievements(destination: NativeAchievementDestination): string | undefined {
  const { appId, targetId, virtualKey, surface, originKey, origin } = destination;
  if (host === undefined || !Number.isSafeInteger(appId) || appId <= 0 || appId > 0xffffffff) return undefined;
  const route = buildDeckyNativeSteamAchievementsRoute(appId);
  const source = currentNativePath();
  if (source === route || (opening?.source === source && opening.route === route && Date.now() - opening.started < 850)) return route;
  const document = origin?.ownerDocument ?? destination.document;
  if (document !== undefined && surface !== undefined && originKey !== undefined) {
    focusNativeAchievementAfterNavigation(document, appId, targetId, surface, originKey, virtualKey, origin);
  }
  opening = { source, route, started: Date.now() };
  tracePsnNativeDiagnostic("achievement-open", "requested", { appId, surface: "library" });
  try {
    host.navigate(route);
  } catch (error) {
    cancelNativeAchievementJump();
    throw error;
  }
  return route;
}

export function readNativeAchievementJumpReturn(appId: number, surface: NativeAchievementJumpSurface): string | undefined {
  return returnFocus?.visitedList && returnFocus.appId === appId && returnFocus.surface === surface
    && returnFocus.sourcePath === currentNativePath() ? returnFocus.key : undefined;
}

/** Preserve the destination's row visibility until the user leaves this visit. */
export function hasNativeAchievementJumpTarget(appId: number): boolean {
  const targetRoute = returnFocus?.targetRoute;
  return targetRoute !== undefined && targetRoute === buildDeckyNativeSteamAchievementsRoute(appId)
    && currentNativePath() === targetRoute;
}

export function restoreNativeAchievementJumpReturn(
  target: HTMLElement | null | undefined,
  appId: number,
  surface: NativeAchievementJumpSurface,
  key: string,
): (() => void) | undefined {
  if (target == null || readNativeAchievementJumpReturn(appId, surface) !== key) return;
  returnFocus = undefined;
  releaseRetainedOrigin?.();
  releaseRetainedOrigin = undefined;
  releaseNativeFilters();
  return host?.focus(target);
}

function nativeFiber(element: HTMLElement): SteamFiber | undefined {
  const key = Object.keys(element).find((name) => name.startsWith("__reactFiber$"));
  return key === undefined ? undefined : (element as unknown as Record<string, SteamFiber>)[key];
}

function rowIdentityAndList(row: HTMLElement): { readonly id: string; readonly list?: SteamAchievementListProps } | undefined {
  let fiber = nativeFiber(row);
  let id: string | undefined;
  let list: SteamAchievementListProps | undefined;
  for (let depth = 0; fiber !== undefined && fiber !== null && depth < 16; depth += 1, fiber = fiber.return ?? undefined) {
    const props = fiber.memoizedProps as Record<string, unknown> | undefined;
    const achievement = props?.["achievement"] as (SteamAchievementIdentity & { readonly api_name?: string }) | undefined;
    const rowId = achievement?.strID ?? achievement?.api_name;
    if (id === undefined && typeof rowId === "string") id = rowId;
    if (list === undefined && Array.isArray(props?.["rgAchieved"]) && Array.isArray(props?.["rgUnachieved"])) {
      list = props as unknown as SteamAchievementListProps;
    }
  }
  return id === undefined ? undefined : { id, ...(list !== undefined ? { list } : {}) };
}

/** Read the identity already supplied to Steam's native achievement card. */
export function nativeAchievementId(element: HTMLElement): string | undefined {
  return rowIdentityAndList(element)?.id;
}

function nativeRows(document: Document): readonly HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`${ROW_SELECTOR}, [data-tableindex]`)].filter(row =>
    (row.hasAttribute("data-tableindex") || row.parentElement?.style.position === "relative")
      && rowIdentityAndList(row) !== undefined);
}

interface SteamAchievementVirtualizer {
  readonly options?: { readonly count?: number; getItemKey?(index: number): unknown };
  scrollToIndex?(index: number, options: { readonly align: "center" }): void;
}

function readNativeVirtualizers(rows: readonly HTMLElement[]): readonly SteamAchievementVirtualizer[] {
  const virtualizers = new Set<SteamAchievementVirtualizer>();
  for (const row of rows) {
    for (let fiber: SteamFiber | null | undefined = nativeFiber(row); fiber != null; fiber = fiber.return) {
      const virtualizer = (fiber.memoizedProps as { virtualizer?: SteamAchievementVirtualizer } | undefined)?.virtualizer;
      if (typeof virtualizer?.options?.getItemKey === "function" && typeof virtualizer.scrollToIndex === "function") {
        virtualizers.add(virtualizer);
        break;
      }
    }
  }
  return Array.from(virtualizers);
}

type NativeTypeFilter = Record<string, unknown>;

function readNativeListControls(document: Document, appId: number) {
  let search: { value: string; set(value: string): void } | undefined;
  let type: { value: NativeTypeFilter; set(value: NativeTypeFilter): void } | undefined;
  for (const element of document.querySelectorAll<HTMLElement>("input, [role='button'], [role='combobox']")) {
    let toolbarType: typeof type;
    for (let fiber = nativeFiber(element), depth = 0; fiber != null && depth < 55; fiber = fiber.return ?? undefined, depth++) {
      const props = fiber.memoizedProps as Record<string, unknown> | undefined;
      if (props === undefined || props === null) continue;
      if (typeof props["setTypeFilter"] === "function" && typeof props["typeFilter"] === "object" && props["typeFilter"] !== null) {
        toolbarType = { value: props["typeFilter"] as NativeTypeFilter, set: props["setTypeFilter"] as (value: NativeTypeFilter) => void };
      }
      const value = props["value"] as { appid?: unknown; filter?: unknown; setFilter?: unknown } | undefined;
      if (value?.appid !== appId || typeof value.filter !== "string" || typeof value.setFilter !== "function") continue;
      search ??= { value: value.filter, set: value.setFilter as (value: string) => void };
      type ??= toolbarType;
      break;
    }
    if (search !== undefined && type !== undefined) break;
  }
  return { search, type };
}

function temporarilyRevealNativeFilters(document: Document, appId: number, target: NativeAchievementSchemaTarget): boolean {
  const { search, type } = readNativeListControls(document, appId);
  const term = search?.value.toLocaleLowerCase() ?? "";
  const resetSearch = term !== "" && !target.name.toLocaleLowerCase().includes(term) && !target.description.toLocaleLowerCase().includes(term);
  const resetType = type !== undefined && Object.keys(type.value).length > 0;
  if (!resetSearch && !resetType) return false;
  const unfiltered = {};
  if (resetSearch) search?.set("");
  if (resetType) type.set(unfiltered);
  restoreNativeFilters = () => {
    const current = readNativeListControls(document, appId);
    if (resetSearch && current.search?.value === "") search?.set(search.value);
    if (resetType && current.type?.value === unfiltered) type.set(type.value);
  };
  return true;
}

function findNativeAchievementGroup(elements: readonly HTMLElement[], groupId: number) {
  for (const element of elements) {
    let fiber = nativeFiber(element);
    for (let depth = 0; fiber != null && depth < 12; fiber = fiber.return ?? undefined, depth++) {
      const props = fiber.memoizedProps as { group?: { id?: number }; collapsed?: boolean; setCollapsed?: (collapsed: boolean) => void } | undefined;
      if (props?.group?.id === groupId && typeof props.setCollapsed === "function") return { element, props };
    }
  }
  return undefined;
}

function expandNativeAchievementGroup(elements: readonly HTMLElement[], groupId: number): boolean {
  const group = findNativeAchievementGroup(elements, groupId);
  if (group?.props.collapsed !== true) return false;
  group.props.setCollapsed?.(false);
  return true;
}

/** Reveal an existing set header in-place, using Steam's group IDs and virtualizer. */
export function focusNativeAchievementSet(pane: HTMLElement, groupId: number, onUnavailable: () => void): () => void {
  const owner = pane.ownerDocument.defaultView;
  if (owner === null) return () => undefined;
  let frame: number | undefined;
  let frames = 0;
  let requestedScroll = false;
  let releaseFocus: (() => void) | undefined;
  const attempt = () => {
    frame = undefined;
    if (!pane.isConnected) return;
    const items = [...pane.querySelectorAll<HTMLElement>("[data-index]")];
    const headers = items.flatMap(item => Array.from(item.querySelectorAll<HTMLElement>(GROUP_HEADER_SELECTOR)));
    const group = findNativeAchievementGroup(headers, groupId);
    if (group !== undefined) {
      if (group.props.collapsed) group.props.setCollapsed?.(false);
      group.element.scrollIntoView({ block: "nearest" });
      if (readNativeRowNavigationNode(group.element)?.BTakeFocus() !== true) releaseFocus = host?.focus(group.element);
      return;
    }
    if (!requestedScroll) {
      for (const virtualizer of readNativeVirtualizers(items)) {
        const options = virtualizer.options;
        const count = options?.count ?? 0;
        for (let index = 0; index < count; index++) {
          if (options?.getItemKey?.(index) !== `h${groupId}`) continue;
          virtualizer.scrollToIndex?.(index, { align: "center" });
          requestedScroll = true;
          break;
        }
        if (requestedScroll) break;
      }
    }
    if (++frames < 12) frame = owner.requestAnimationFrame(attempt);
    else onUnavailable();
  };
  frame = owner.requestAnimationFrame(attempt);
  return () => {
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    releaseFocus?.();
  };
}

function releaseNativeFilters(): void {
  restoreNativeFilters?.();
  restoreNativeFilters = undefined;
}

export function cancelNativeAchievementJump(): void {
  opening = undefined;
  returnFocus = undefined;
  releaseRetainedOrigin?.();
  releaseRetainedOrigin = undefined;
  releaseNativeFilters();
  generation += 1;
  if (pendingJump !== undefined) pendingJump.window.clearTimeout(pendingJump.timer);
  pendingJump = undefined;
}

/** Focus an achievement inside Steam's virtualized Your Stuff achievement list. */
export function focusNativeAchievementAfterNavigation(
  document: Document,
  appId: number,
  targetId: string | undefined,
  surface: NativeAchievementJumpSurface,
  originKey: string,
  virtualKey?: number,
  originElement?: HTMLElement | null,
): void {
  cancelNativeAchievementJump();
  const ownerWindow = document.defaultView;
  if (ownerWindow === null) return;
  const currentGeneration = generation;
  const route = buildDeckyNativeSteamAchievementsRoute(appId);
  const sourcePath = currentNativePath();
  const sourceAppId = Number(/^\/library\/app\/(\d+)/u.exec(sourcePath)?.[1]) || appId;
  const origin = { appId: sourceAppId, targetRoute: targetId === undefined ? undefined : route,
    sourcePath, surface, key: originKey, visitedList: false };
  returnFocus = origin;
  if (typeof ownerWindow.addEventListener === "function") {
    const windows = new Set([ownerWindow, globalThis.window].filter(Boolean));
    const restore = (): void => {
      const path = currentNativePath();
      if (path === route && returnFocus === origin) origin.visitedList = true;
      if (origin.visitedList && path !== route) releaseNativeFilters();
      if (originElement?.isConnected) restoreNativeAchievementJumpReturn(originElement, sourceAppId, surface, originKey);
      if (returnFocus === origin && path !== route && path !== origin.sourcePath) cancelNativeAchievementJump();
    };
    windows.forEach(window => window.addEventListener("popstate", restore));
    releaseRetainedOrigin = () => { windows.forEach(window => window.removeEventListener("popstate", restore)); };
  }
  let scrollRequest: { readonly virtualizer: SteamAchievementVirtualizer; readonly index: number } | undefined;
  let expandedGroup = false;
  let clearedFilters = false;
  let attempts = 0;
  let scrolled = false;

  const attempt = (): void => {
    if (generation !== currentGeneration) return;
    attempts += 1;
    const pathname = currentNativePath();
    if (pathname === route) {
      origin.visitedList = true;
      opening = undefined;
      if (targetId === undefined) { pendingJump = undefined; return; }
    }
    if (pathname !== route && (origin.visitedList || pathname !== origin.sourcePath || attempts >= 25)) {
      pendingJump = undefined;
      if (pathname !== origin.sourcePath && returnFocus === origin) cancelNativeAchievementJump();
      return;
    }
    const rows = pathname === route ? nativeRows(document) : [];
    const target = targetId === undefined ? undefined : rows.find((row) => rowIdentityAndList(row)?.id === targetId);
    if (target !== undefined) {
      target.scrollIntoView({ block: "center" });
      const node = readNativeRowNavigationNode(target);
      const focus = node === undefined ? target.querySelector<HTMLElement>(".Focusable") ?? target : target;
      if (node?.BTakeFocus() !== true) host?.focus(focus);
      pendingJump = undefined;
      return;
    }
    const schema = pathname === route && targetId !== undefined ? host?.readSchema(appId, targetId) : undefined;
    const queryRowKey = targetId === undefined ? "" : (virtualKey ?? schema?.key)?.toString()
      ?? (targetId.startsWith("ra:") ? targetId.slice(3) : "");
    const items = schema === undefined ? [] : [...document.querySelectorAll<HTMLElement>("[data-index]")];
    let hasVirtualTarget = false;
    for (const virtualizer of queryRowKey === "" ? [] : readNativeVirtualizers([...rows, ...items])) {
      const options = virtualizer.options;
      if (options === undefined || options.count === undefined || options.getItemKey === undefined) continue;
      const index = getNativeAchievementVirtualIndex(options.count, position => options.getItemKey?.(position), queryRowKey);
      if (index === undefined) continue;
      if (scrollRequest?.virtualizer !== virtualizer || scrollRequest.index !== index) {
        virtualizer.scrollToIndex?.(index, { align: "center" });
        scrollRequest = { virtualizer, index };
      }
      hasVirtualTarget = true;
      break;
    }
    if (schema !== undefined && !hasVirtualTarget) {
      if (!clearedFilters) clearedFilters = temporarilyRevealNativeFilters(document, appId, schema);
      if (!expandedGroup) {
        const headers = items.flatMap(item => Array.from(item.querySelectorAll<HTMLElement>(GROUP_HEADER_SELECTOR)));
        expandedGroup = expandNativeAchievementGroup(headers, schema.group);
        if (!expandedGroup) {
          for (const virtualizer of readNativeVirtualizers(items)) {
            const count = virtualizer.options?.count ?? 0;
            const read = virtualizer.options?.getItemKey;
            if (read === undefined) continue;
            const index = Array.from({ length: count }, (_, position) => position).find(position => read(position) === `h${schema.group}`);
            if (index === undefined) continue;
            if (scrollRequest?.virtualizer !== virtualizer || scrollRequest.index !== index) {
              virtualizer.scrollToIndex?.(index, { align: "center" });
              scrollRequest = { virtualizer, index };
            }
            break;
          }
        }
      }
    }
    const first = rows[0];
    const list = first === undefined ? undefined : rowIdentityAndList(first)?.list;
    const wrapper = first?.parentElement;
    const scroller = wrapper?.parentElement?.parentElement;
    if (targetId !== undefined && list !== undefined && wrapper !== undefined && wrapper !== null && scroller !== undefined && scroller !== null && !scrolled) {
      const index = getNativeAchievementListIndex(list.rgAchieved, list.rgUnachieved, targetId);
      if (index !== undefined) {
        const count = list.rgAchieved.length + list.rgUnachieved.length + (list.rgUnachieved.length > 0 ? 1 : 0);
        const estimatedCenter = wrapper.clientHeight * (index + 0.5) / Math.max(1, count);
        scroller.scrollTop = Math.max(0, estimatedCenter - scroller.clientHeight / 2);
        scrolled = true;
      }
    }
    if (attempts >= 120) { pendingJump = undefined; return; }
    pendingJump = { window: ownerWindow, timer: ownerWindow.setTimeout(attempt, 100), generation: currentGeneration };
  };
  pendingJump = { window: ownerWindow, timer: ownerWindow.setTimeout(attempt, 100), generation: currentGeneration };
}
