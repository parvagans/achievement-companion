import { NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY, NATIVE_CONSOLE_ACHIEVEMENT_PAGE, type ConsoleAchievementStyle } from "./decky-native-console-achievement-backdrop";
import { NATIVE_CONSOLE_FOCUSED_ROW, NATIVE_CONSOLE_HIDDEN_RING, NATIVE_CONSOLE_SEARCH_TOOLBAR,
  NATIVE_CONSOLE_SET_CONTAINER } from "./decky-native-console-achievement-markers";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "./decky-native-steam-achievement-conversion";
import { formatNativeSteamPercent, readNativeSteamLocale, type NativeSteamLocale } from "./native-localization";

const emptyAttribute = "data-ac-playstation-empty-section";
const setAttribute = "data-ac-playstation-achievement-set";
const paneFor = (platform: string) => `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="${platform}"]`;
const playStationPane = `:is(${["ps1", "ps2", "ps3", "ps4", "ps5"].map(paneFor).join(",")})`;
const retroSetPanes = ["n64", "nes", "snes", "gba", "gb", "psp", "nds", "genesis", "dreamcast", "gbc", "gamecube", "wii"].map(paneFor).join(", ");
const setPane = `:is(${playStationPane}, ${retroSetPanes})`;
const overlay = `[${NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY}]`;
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`;
const themedOverlay = `${page}${overlay}`;
const focusRoot = ":is(#GamepadUI_Full_Root, #browserview_target)";
const set = `${setPane} [${setAttribute}]`;
const setProgress = '[style*="--percent:"]';
const nativeRow = "[data-tableindex][tabindex]";
const focusRow = `:is(${nativeRow}, [data-ac-xenia-blade-row])`;
const hiddenEye = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="8" fill="#222b3a"/>'
  + '<path d="M12 32s7-13 20-13 20 13 20 13-7 13-20 13-20-13-20-13Z" fill="none" stroke="#cbd7e8" stroke-width="2.5"/>'
  + '<circle cx="32" cy="32" r="5" fill="#cbd7e8"/><path d="m16 16 32 32" stroke="#222b3a" stroke-width="7"/>'
  + '<path d="m16 16 32 32" stroke="#cbd7e8" stroke-width="2.5" stroke-linecap="round"/></svg>',
)}`;

export const NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS = `
${focusRoot} [${NATIVE_CONSOLE_HIDDEN_RING}] { visibility: hidden; opacity: 0; }
${page} ${nativeRow} img[src="${NATIVE_HIDDEN_ACHIEVEMENT_ICON}"] { content: url("${hiddenEye}") / ""; }
${page} [${emptyAttribute}] {
  height: 0 !important; min-height: 0 !important; max-height: 0 !important;
  padding-block: 0 !important; overflow: hidden; visibility: hidden;
}
/* Steam's compact list and draggable pins otherwise paint slate over the console backdrop. */
${themedOverlay} [data-index] > [style*="--background: var(--color-greyneutral-4)"] {
  background-color: transparent;
}
${themedOverlay} [data-index] [data-rbd-draggable-id] {
  --color-greyneutral-4: transparent;
}
${paneFor("n64")}, [data-ac-native-achievement-hero="n64"] {
  --ac-hero-track: #121618;
  --ac-hero-fill: linear-gradient(180deg, #79d48a, #44a55e);
  --ac-hero-fill-highlight: inset 0 1px #d1ffb85c;
  --ac-set-glass: linear-gradient(172deg, #353a3d, #2b2e31 52%, #25282a);
  --ac-set-edge: #5a6064;
  --ac-set-open-edge: #8dbaff;
  --ac-set-reflection: #c8d0d014;
  --ac-set-open-reflection: #8dbaff40;
  --ac-set-symbol: #dedfd9;
}
${paneFor("nes")}, [data-ac-native-achievement-hero="nes"] {
  --ac-hero-track: linear-gradient(#101012, #2d2b2e);
  --ac-hero-fill: linear-gradient(180deg, #ffd8cf58, transparent 44%), linear-gradient(90deg, #a9212d, #e85050);
  --ac-hero-fill-highlight: inset 0 1px #ffd5c1a8;
  --ac-set-glass: linear-gradient(180deg, #444144, #2c2a2d 40%, #232124);
  --ac-set-edge: #8e8685b0;
  --ac-set-open-edge: #f1867d;
  --ac-set-reflection: #f5e1d947;
  --ac-set-open-reflection: #e85f56;
  --ac-set-symbol: #f5eee8;
}
${paneFor("snes")}, [data-ac-native-achievement-hero="snes"] {
  --ac-hero-track: linear-gradient(#1b1721, #32283d);
  --ac-hero-fill: linear-gradient(180deg, #e5d1ff80, transparent 45%), linear-gradient(90deg, #8461bd, #bba2ef);
  --ac-hero-fill-highlight: inset 0 1px #ebddffc0;
  --ac-set-glass: linear-gradient(180deg, #625970, #484052 23%, #3b3447 87%, #343042);
  --ac-set-edge: #8c789cbd;
  --ac-set-open-edge: #c4a8f4;
  --ac-set-reflection: #f0def64f;
  --ac-set-open-reflection: #ad8ee1;
  --ac-set-symbol: #ecddfb;
}
${paneFor("ps1")}, [data-ac-native-achievement-hero="ps1"] {
  --ac-hero-track: linear-gradient(#1b272d, #34454a);
  --ac-hero-fill: linear-gradient(180deg, #dae7e15e, transparent 50%), linear-gradient(90deg, #337e6d, #69b49c);
  --ac-hero-fill-highlight: inset 0 1px #bcdfd0c2;
  --ac-set-glass:
    linear-gradient(180deg, #d0e7e31c 0 2%, #b1c8cc2b 4% 5%, transparent 5.5%),
    linear-gradient(179deg, #4c5b61, #334247 41%, #2a383d);
  --ac-set-edge: #84959bab;
  --ac-set-open-edge: #aad2c7;
  --ac-set-reflection: #c8dbda66;
  --ac-set-open-reflection: #75b59f;
  --ac-set-symbol: #c9e2dd;
}
${paneFor("ps2")}, [data-ac-native-achievement-hero="ps2"] {
  --ac-hero-track: linear-gradient(#080a20, #141434);
  --ac-hero-fill:
    linear-gradient(90deg, transparent calc(100% - 1.5px), #c0e8ffb5 100%),
    linear-gradient(180deg, #e0f6ff6e, transparent 48%),
    linear-gradient(108deg, #67d9ff, #407bf6 46%, #4138dd 85%, #7088fd);
  --ac-hero-fill-highlight: inset 0 1px #c5f3ffc2;
  --ac-set-glass:
    linear-gradient(140deg, transparent 68%, #5e67be1f 68.15%, #4a42a631 86%, #a6a4ff28 86.15%, transparent 98%),
    radial-gradient(ellipse at 87% 150%, #42358775, transparent 60%),
    linear-gradient(175deg, #201d42, #0b0b1b 65%, #141330);
  --ac-set-edge: #879dff72;
  --ac-set-open-edge: #a7b3ffb3;
  --ac-set-reflection: #c6d3ff53;
  --ac-set-open-reflection: #8299fa99;
  --ac-set-symbol: #c1ccf6;
}
${paneFor("ps3")}, [data-ac-native-achievement-hero="ps3"] {
  --ac-hero-track: linear-gradient(#07111e, #112438);
  --ac-hero-fill: linear-gradient(180deg, #f3fbff69, transparent 53%), linear-gradient(90deg, #7295b9, #c0dcf2 82%, #ebf6ff);
  --ac-hero-fill-highlight: inset 0 1px #f4fbff9c;
  --ac-set-glass:
    radial-gradient(ellipse 75% 265% at 63% -155%, transparent 87%, #afcde232 94%, #7098c02b 97%, transparent),
    linear-gradient(173deg, #263d57, #142a42 42%, #0c192c);
  --ac-set-edge: #8ca9c879;
  --ac-set-open-edge: #b7cde5aa;
  --ac-set-reflection: #e6f4ff59;
  --ac-set-open-reflection: #c7dcec8a;
  --ac-set-symbol: #ceddea;
}
${paneFor("ps4")}, [data-ac-native-achievement-hero="ps4"] {
  --ac-hero-track: linear-gradient(#041532, #082552);
  --ac-hero-fill:
    linear-gradient(90deg, transparent calc(100% - 1.5px), #d7f0ff95 100%),
    linear-gradient(180deg, #bfe7ff73, transparent 55%),
    linear-gradient(90deg, #267de0, #459fff 82%, #7dcbff);
  --ac-hero-fill-highlight: inset 0 1px #c9edff8c;
  --ac-set-glass:
    linear-gradient(132deg, transparent 63%, #51a0ef24 63.2%, #438bd83d 80%, #8ecaff33 80.4%, transparent 93%),
    linear-gradient(177deg, #3172b25e, transparent 55%),
    linear-gradient(108deg, #15376b, #0d2752 62%, #163b72);
  --ac-set-edge: #6aa9ee74;
  --ac-set-open-edge: #7dc5ffa3;
  --ac-set-reflection: #b8e4ff52;
  --ac-set-open-reflection: #72bcff8a;
  --ac-set-symbol: #b8dbf9;
}
${paneFor("ps5")}, [data-ac-native-achievement-hero="ps5"] {
  --ac-hero-track: linear-gradient(#080a10, #191e29);
  --ac-hero-fill: linear-gradient(180deg, #f8fbff86, transparent 57%), linear-gradient(90deg, #3180ff, #76caff 65%, #f5feff);
  --ac-hero-fill-highlight: inset 0 1px #f1f7ffbf;
  --ac-set-glass: linear-gradient(160deg, #2d313c, #222630 39%, #1a1e29 76%);
  --ac-set-edge: #b2c4de85;
  --ac-set-open-edge: #eef8ff;
  --ac-set-reflection: #ecf4ff4a;
  --ac-set-open-reflection: #8bc8ff;
  --ac-set-symbol: #dce7f8;
}
${setPane} [${NATIVE_CONSOLE_SET_CONTAINER}] { background: none; }
${set} {
  box-sizing: border-box; min-block-size: 3.25rem;
  padding: .38em .6em; border: 1px solid var(--ac-set-edge); border-radius: .32em;
  background: var(--ac-set-glass);
  box-shadow: inset 0 1px var(--ac-set-reflection), 0 2px 6px #050d2861;
}
${set}[${setAttribute}="expanded"] {
  border-color: var(--ac-set-open-edge);
  box-shadow: inset 0 1px var(--ac-set-reflection), inset 2px 0 var(--ac-set-open-reflection), 0 2px 6px #050d2861;
}
${page}[data-ac-native-achievement-layout="expanded"] [${setAttribute}] {
  min-block-size: 3.75rem; padding: .5em .85em;
}
${set}:is(.gpfocus,:focus-visible) {
  border-color: var(--ac-set-open-edge); outline: 1px solid var(--ac-set-symbol); outline-offset: -2px;
}
${set} > :first-child { height: 1.72em; flex: none; }
${set} > :nth-child(2) { min-width: 0; overflow-wrap: anywhere; }
${set} > :last-child { flex: none; }
${set} > :is(:first-child,:last-child) svg { color: var(--ac-set-symbol); }
${set}:is(.gpfocus,:focus-visible) > :is(:first-child,:last-child) svg { color: #eef7ff; }
${set} ${setProgress} {
  height: .42em; min-width: 1em;
  background: var(--ac-hero-track);
  box-shadow: inset 0 1px #030e22ba;
}
${set} ${setProgress}::after {
  background: var(--ac-hero-fill);
  box-shadow: var(--ac-hero-fill-highlight);
}
[data-ac-native-achievement-hero="ps4"] .ac-native-hero-set-trigger {
  background: linear-gradient(#193d74c2, #0a214bbb);
  border-color: #a0caff53;
}
[data-ac-native-achievement-hero="ps4"] .ac-native-hero-set-trigger:is(.gpfocus,:focus-visible) {
  background: linear-gradient(#397ebad9, #215097);
  border-color: #c9e6ff;
}
`;

interface SteamFiber {
  readonly type?: unknown;
  readonly memoizedProps?: Record<string, unknown> | null;
  readonly return?: SteamFiber | null;
  readonly alternate?: SteamFiber | null;
}

export function* nativeAncestors(element: Element | undefined, limit = 24): Iterable<SteamFiber> {
  if (element === undefined) return;
  const key = Object.keys(element).find(name => name.startsWith("__reactFiber$"));
  if (key === undefined) return;
  const state = element as unknown as Record<string, unknown>;
  let fiber = state[key] as SteamFiber | undefined;
  const hostProps = state[key.replace("__reactFiber$", "__reactProps$")];
  // React leaves the attached Fiber in place when its alternate commits an update.
  // The host's current props distinguish the two when React updated this element.
  if (hostProps != null && fiber?.memoizedProps !== hostProps && fiber?.alternate?.memoizedProps === hostProps) {
    fiber = fiber.alternate;
  }
  for (let depth = 0; fiber != null && depth < limit; depth++, fiber = fiber.return ?? undefined) yield fiber;
}

export function readNativePlayStationItem(item: HTMLElement): {
  readonly hideSection: boolean;
  readonly groupHeader?: HTMLElement;
  readonly groupState?: "collapsed" | "expanded";
} {
  const index = Number(item.dataset["index"]);
  const focusable = item.querySelector<HTMLElement>("[tabindex='0']");
  if (focusable?.hasAttribute("data-tableindex")) return { hideSection: false };
  const content = focusable ?? item.firstElementChild?.firstElementChild ?? undefined;
  let empty = false;
  let nativeKey: unknown;
  let collapsed: boolean | undefined;
  let groupId: number | undefined;
  for (const { memoizedProps: props } of nativeAncestors(content)) {
    const options = (props?.["virtualizer"] as { options?: { count?: number; getItemKey?(index: number): unknown } } | undefined)?.options;
    if (nativeKey === undefined && Number.isSafeInteger(index) && index >= 0 && index < (options?.count ?? 0)) {
      nativeKey = options?.getItemKey?.(index);
    }
    if (props?.["isEmpty"] === true && typeof props["title"] === "string" && Object.hasOwn(props, "dividerWhenEmpty")) empty = true;
    if (typeof props?.["collapsed"] === "boolean" && typeof props["setCollapsed"] === "function") {
      const group = props["group"] as { id?: number } | undefined;
      if (typeof group?.id === "number") {
        collapsed = props["collapsed"];
        groupId = group.id;
      }
    }
  }
  const hideSection = empty && typeof nativeKey === "string" && /^s\d+:(?:unlocked|locked)$/u.test(nativeKey);
  if (focusable !== null && collapsed !== undefined && nativeKey === `h${groupId}`) {
    return { hideSection, groupHeader: focusable, groupState: collapsed ? "collapsed" : "expanded" };
  }
  return { hideSection };
}

const nativePercentSuffix = /\([\p{Nd}.,\s]+%\)$/u;

/** Steam supplies the exact fraction to its bar and renders a separate localized text node. */
function localizeSetPercentage(header: HTMLElement, locale: NativeSteamLocale, labels: Map<Text, { original: string; applied: string }>): Text | undefined {
  const bar = header.querySelector<HTMLElement>(setProgress);
  const value = bar?.style.getPropertyValue("--percent").trim();
  const label = bar?.previousElementSibling?.firstElementChild;
  const node = label?.firstChild;
  if (label?.tagName !== "SPAN" || node?.nodeType !== 3 || node.nextSibling !== null
    || value === undefined || value === "") return undefined;
  const fraction = Number(value);
  if (!Number.isFinite(fraction) || fraction < 0 || fraction > 1) return undefined;
  const current = node as Text;
  const previous = labels.get(current);
  const original = previous?.applied === current.data ? previous.original : current.data;
  if (!nativePercentSuffix.test(original)) return undefined;
  const applied = original.replace(nativePercentSuffix, `(${formatNativeSteamPercent(fraction, locale)})`);
  if (applied !== current.data) current.data = applied;
  if (applied !== original) labels.set(current, { original, applied });
  else labels.delete(current);
  return current;
}

/** Steam projects its controller ring into a sibling portal. Verify the renderer before marking it. */
export function findNativeFloatingFocusRing(root: Element, pane: HTMLElement): Element | undefined {
  for (const portal of root.children) {
    if (portal.contains(pane)) continue;
    // The current client mounts the ring inside a persistent portal. The portal
    // can be empty until Steam finishes moving focus and measuring the row.
    for (const { type, memoizedProps } of nativeAncestors(portal, 5)) {
      if (typeof type === "function" && memoizedProps != null && Object.hasOwn(memoizedProps, "navTarget")
        && Object.hasOwn(memoizedProps, "bFocusWithin") && Object.hasOwn(memoizedProps, "refMeasure")
        && String(type).includes("navTarget")) return portal;
    }
    for (const candidate of portal.children) {
      const style = (candidate as HTMLElement).style;
      if (candidate.childElementCount !== 0 || !style?.left || !style.width || !style.height) continue;
      for (const { type, memoizedProps } of nativeAncestors(candidate)) {
        if (typeof type === "function" && memoizedProps !== null && memoizedProps !== undefined
          && Object.hasOwn(memoizedProps, "target") && String(type).includes(".FocusRing")) return candidate;
      }
    }
  }
  return undefined;
}

/** Decorate only the currently mounted Steam virtual rows and remove markers on teardown. */
export function observeNativeConsoleAchievementList(pane: HTMLElement, platform: ConsoleAchievementStyle | "steam"): () => void {
  const view = pane.ownerDocument.defaultView;
  if (view === null) return () => undefined;
  const owner = view;
  const root = pane.closest(focusRoot)
    ?? pane.parentElement?.closest(overlay)?.parentElement ?? null;
  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const items = new Set<HTMLElement>();
  const headers = new Set<HTMLElement>();
  const setContainers = new Set<HTMLElement>();
  const labels = new Map<Text, { original: string; applied: string }>();
  let ring: Element | undefined;
  let focusedRow: HTMLElement | undefined;
  let searchToolbar: Element | undefined;
  let frame: number | undefined;
  let dirty = platform !== "steam";
  let focusDirty = true;

  function restoreLabel(node: Text): void {
    const change = labels.get(node);
    if (change !== undefined && node.data === change.applied) node.data = change.original;
    labels.delete(node);
  }

  function update(): void {
    frame = undefined;
    if (!pane.isConnected) return;
    if (focusDirty) {
      focusDirty = false;
      // Steam owns navigation. Decorate the row it focused and its verified portal ring.
      const controllerFocus = pane.querySelector<HTMLElement>(".gpfocus");
      const active = controllerFocus ?? pane.ownerDocument.activeElement;
      const row = active?.closest<HTMLElement>(focusRow)
        ?? (controllerFocus?.childElementCount === 1 && controllerFocus.firstElementChild?.matches(focusRow)
          ? controllerFocus.firstElementChild as HTMLElement : undefined);
      const next = row && pane.contains(row) ? row : undefined;
      if (next !== focusedRow) {
        focusedRow?.removeAttribute(NATIVE_CONSOLE_FOCUSED_ROW);
        next?.setAttribute(NATIVE_CONSOLE_FOCUSED_ROW, "");
        focusedRow = next;
      }
      if (next !== undefined && root !== null && !ring?.isConnected) ring = findNativeFloatingFocusRing(root, pane);
      ring?.toggleAttribute(NATIVE_CONSOLE_HIDDEN_RING, next !== undefined);
    }

    if (!dirty) return;
    dirty = false;
    if ((searchToolbar === undefined || !pane.contains(searchToolbar))
      && ["ps1", "ps2", "ps5", "n64", "nes", "snes", "gba", "gb", "psp", "nds", "genesis", "dreamcast", "gbc", "gamecube", "wii"].includes(platform)) {
      const searches = pane.querySelectorAll('[style*="--min-width: 15%"] input');
      const toolbar = [...searches].map(input => input.closest('[style*="--min-width: 15%"]')?.parentElement)
        .find(candidate => candidate?.matches('[style*="--wrap: nowrap"]'));
      if (toolbar !== searchToolbar) {
        searchToolbar?.removeAttribute(NATIVE_CONSOLE_SEARCH_TOOLBAR);
        toolbar?.setAttribute(NATIVE_CONSOLE_SEARCH_TOOLBAR, "");
        searchToolbar = toolbar ?? undefined;
      }
    }
    const locale = readNativeSteamLocale(owner);
    const nextHeaders = new Set<HTMLElement>();
    const nextContainers = new Set<HTMLElement>();
    const nextLabels = new Set<Text>();
    for (const item of pane.querySelectorAll<HTMLElement>("[data-index]")) {
      const { hideSection, groupHeader, groupState } = readNativePlayStationItem(item);
      item.toggleAttribute(emptyAttribute, hideSection);
      if (hideSection) items.add(item);
      else items.delete(item);
      if (platform !== "blades" && groupHeader !== undefined && groupState !== undefined) {
        if (groupHeader.getAttribute(setAttribute) !== groupState) groupHeader.setAttribute(setAttribute, groupState);
        nextHeaders.add(groupHeader);
        const container = groupHeader.parentElement;
        if (container?.parentElement === item) {
          container.toggleAttribute(NATIVE_CONSOLE_SET_CONTAINER, true);
          nextContainers.add(container);
        }
        const label = localizeSetPercentage(groupHeader, locale, labels);
        if (label !== undefined) nextLabels.add(label);
      }
    }
    for (const item of items) {
      if (pane.contains(item)) continue;
      item.removeAttribute(emptyAttribute);
      items.delete(item);
    }
    for (const header of headers) if (!nextHeaders.has(header)) header.removeAttribute(setAttribute);
    headers.clear();
    for (const header of nextHeaders) headers.add(header);
    for (const container of setContainers) if (!nextContainers.has(container)) container.removeAttribute(NATIVE_CONSOLE_SET_CONTAINER);
    setContainers.clear();
    for (const container of nextContainers) setContainers.add(container);
    for (const label of labels.keys()) if (!nextLabels.has(label)) restoreLabel(label);
  }
  const schedule = () => { frame ??= owner.requestAnimationFrame(update); };
  const scheduleFocus = () => { focusDirty = true; schedule(); };
  const observer = new Observer(records => {
    for (const record of records) {
      const element = record.target.nodeType === 1 ? record.target as Element : record.target.parentElement;
      if (record.attributeName === "class") {
        const wasFocused = /(?:^|\s)gpfocus(?:\s|$)/u.test(record.oldValue ?? "");
        if (element?.classList.contains("gpfocus") !== wasFocused) focusDirty = true;
      } else if (element?.closest(focusRow) == null) {
        // Percentage and artwork decorators change ordinary rows. Set headings,
        // empty sections, and row mounts or removals change their outer wrappers.
        if (platform !== "steam") dirty = true;
        if (record.type === "childList") focusDirty = true;
      }
    }
    if (dirty || focusDirty) schedule();
  });
  observer.observe(pane, { childList: true, subtree: true, characterData: true,
    attributes: true, attributeOldValue: true, attributeFilter: ["data-index", "aria-expanded", "class"] });
  const portalObserver = new Observer(() => {
    if (focusedRow !== undefined && !ring?.isConnected) scheduleFocus();
  });
  if (root !== null) portalObserver.observe(root, { childList: true });
  pane.addEventListener("focusin", scheduleFocus);
  pane.addEventListener("focusout", scheduleFocus);
  update();
  return () => {
    pane.removeEventListener("focusin", scheduleFocus);
    pane.removeEventListener("focusout", scheduleFocus);
    observer.disconnect();
    portalObserver.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    for (const item of items) item.removeAttribute(emptyAttribute);
    for (const header of headers) header.removeAttribute(setAttribute);
    for (const container of setContainers) container.removeAttribute(NATIVE_CONSOLE_SET_CONTAINER);
    for (const label of labels.keys()) restoreLabel(label);
    ring?.removeAttribute(NATIVE_CONSOLE_HIDDEN_RING);
    focusedRow?.removeAttribute(NATIVE_CONSOLE_FOCUSED_ROW);
    searchToolbar?.removeAttribute(NATIVE_CONSOLE_SEARCH_TOOLBAR);
  };
}
