import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { observeNativeAchievementHeroLayout, resolveNativeAchievementHeroLayout } from "../src/platform/decky/decky-native-achievement-hero-layout";
import {
  findNativeOverlayAchievementPane, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS,
  NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR, observeNativeAchievementHeroHost, observeNativeAchievementHeroPane, readNativeAchievementHeroHost,
} from "../src/platform/decky/decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_FOCUSED_ROW, NATIVE_CONSOLE_HIDDEN_RING } from "../src/platform/decky/decky-native-console-achievement-markers";
import { observeNativeConsoleAchievementList, readNativePlayStationItem } from "../src/platform/decky/decky-native-playstation-list-style";
import { formatNativeSteamPercent } from "../src/platform/decky/native-localization";
import { observeModernNativeAchievementRarity } from "../src/platform/decky/decky-native-achievement-rarity";

test("modern Steam rarity decorates only rate-backed rows and cleans up recycled DOM", () => {
  const element = () => {
    const attributes = new Map<string, string>();
    return { attributes, setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name) };
  };
  const row = (rate: number | undefined, shown = "8,5 %", committed?: { key: number; rate: number }) => {
    const props = { achievement: { internal_key: 17 }, globalUnlockPercentage: rate };
    const hostProps = { children: shown };
    const text = { ...element(), textContent: shown, matches: () => true, __reactProps$test: hostProps,
      __reactFiber$test: committed === undefined ? undefined : {
        memoizedProps: { children: "stale" }, return: { memoizedProps: props },
        alternate: { memoizedProps: hostProps, return: { memoizedProps: {
          achievement: { internal_key: committed.key }, globalUnlockPercentage: committed.rate,
        } } },
      },
    };
    const icon = { ...element(), childElementCount: 1 };
    const badge = { ...element(), firstElementChild: icon, lastElementChild: text, childElementCount: 2 };
    const svg = { parentElement: { ...icon, parentElement: badge } };
    // Keep the relationship identical to the native two-child badge.
    badge.firstElementChild = svg.parentElement;
    let queries = 0;
    const mounted = { props, text, icon: svg.parentElement, badge, nodeType: 1, matches: () => true,
      closest: (): object => mounted, querySelectorAll: () => { queries += 1; return [svg]; }, get queries() { return queries; },
      __reactFiber$test: { return: { memoizedProps: props } } };
    return mounted;
  };
  const rare = row(8.5);
  const common = row(49, "49%");
  const unrelated = row(undefined);
  const notPercentage = row(25, "13 / 20");
  const cold = row(undefined, "8,0%", { key: 17, rate: 8 });
  const otherTitle = row(8, "8,0%", { key: 99, rate: 8 });
  let rows = [rare, common, unrelated, notPercentage, cold, otherTitle];
  let update: ((records: MutationRecord[]) => void) | undefined;
  let nextFrame: (() => void) | undefined;
  let paneScans = 0;
  const pane = {
    querySelectorAll: () => { paneScans += 1; return rows; },
    contains: (element: ReturnType<typeof row>) => rows.includes(element),
    ownerDocument: { defaultView: {
      requestAnimationFrame: (cb: () => void) => { nextFrame = cb; return 1; },
      cancelAnimationFrame() {},
      MutationObserver: class {
        constructor(cb: (records: MutationRecord[]) => void) { update = cb; }
        observe() {}
        disconnect() {}
      },
    } },
  } as unknown as HTMLElement;
  const stop = observeModernNativeAchievementRarity(pane);
  assert.equal(rare.badge.attributes.get("data-ac-native-rarity"), "rare");
  assert.equal(common.badge.attributes.get("data-ac-native-rarity"), "");
  assert.equal(unrelated.badge.attributes.size, 0);
  assert.equal(notPercentage.badge.attributes.size, 0);
  assert.equal(cold.badge.attributes.get("data-ac-native-rarity"), "rare");
  assert.equal(otherTitle.badge.attributes.size, 0);
  assert.equal(rare.text.textContent, "8,5 %");
  assert.ok(rare.icon.attributes.has("data-ac-native-rarity-icon"));
  assert.ok(rare.text.attributes.has("data-ac-native-rarity-text"));

  const removed = [common, notPercentage, cold, otherTitle];
  rows = [rare, unrelated];
  rare.props.globalUnlockPercentage = undefined;
  update?.([
    { type: "characterData", attributeName: null, target: { nodeType: 3, parentElement: rare } },
    { type: "childList", attributeName: null, target: { nodeType: 1, closest: () => null }, addedNodes: [], removedNodes: removed },
  ] as unknown as MutationRecord[]);
  nextFrame?.();
  assert.equal(paneScans, 1);
  assert.equal(common.queries, 1);
  assert.equal(unrelated.queries, 1, "another mounted row must not be rescanned");
  assert.equal(common.badge.attributes.size, 0);
  assert.equal(rare.badge.attributes.size, 0);
  assert.equal(rare.icon.attributes.size, 0);
  assert.equal(rare.text.attributes.size, 0);
  unrelated.props.globalUnlockPercentage = 0;
  unrelated.text.textContent = "0%";
  update?.([{ type: "characterData", attributeName: null, target: { nodeType: 3, parentElement: unrelated } }] as unknown as MutationRecord[]);
  nextFrame?.();
  assert.equal(paneScans, 1);
  assert.equal(rare.queries, 2);
  assert.equal(unrelated.queries, 2);
  assert.equal(unrelated.badge.attributes.get("data-ac-native-rarity"), "rare");
  stop();
  assert.equal(unrelated.badge.attributes.size, 0);
  assert.equal(unrelated.icon.attributes.size, 0);
  assert.equal(unrelated.text.attributes.size, 0);
});

test("the native layout follows the available CSS size rather than the hardware or physical resolution", () => {
  for (const [width, height] of [[854, 534], [1000, 500], [900, 1080], [960, 540]]) {
    assert.equal(resolveNativeAchievementHeroLayout(width, height), "compact");
  }
  for (const [width, height] of [[1280, 720], [1706, 960], [2560, 1440], [1800, 620]]) {
    assert.equal(resolveNativeAchievementHeroLayout(width, height), "expanded");
  }
  assert.equal(resolveNativeAchievementHeroLayout(1200, 680, "compact"), "compact");
  assert.equal(resolveNativeAchievementHeroLayout(854, 454, "expanded"), "expanded");
  let resize: (() => void) | undefined;
  let disconnected = false;
  const callbacks = new Map<string, () => void>();
  const owner = {
    innerWidth: 854, innerHeight: 534,
    ResizeObserver: class {
      constructor(update: () => void) { resize = update; }
      observe() {}
      disconnect() { disconnected = true; }
    },
    addEventListener: (type: string, handler: () => void) => callbacks.set(type, handler),
    removeEventListener: (type: string) => callbacks.delete(type),
  };
  let paneWidth = 854;
  let paneHeight = 470;
  let paneReads = 0;
  const pane = { get clientWidth() { paneReads++; return paneWidth; }, get clientHeight() { paneReads++; return paneHeight; },
    scrollTop: 240, ownerDocument: { defaultView: owner } };
  const layouts: string[] = [];
  const stop = observeNativeAchievementHeroLayout(pane as unknown as HTMLElement, layout => layouts.push(layout));
  resize?.();
  assert.equal(paneReads, 0, "a handheld-sized CSS viewport can skip synchronous pane measurements");
  owner.innerWidth = 1280;
  owner.innerHeight = 720;
  paneWidth = 1280;
  paneHeight = 660;
  resize?.();
  paneHeight = 540;
  callbacks.get("resize")?.();
  assert.deepEqual(layouts, ["compact", "expanded", "compact"]);
  assert.equal(pane.scrollTop, 240);
  stop();
  assert.equal(disconnected, true);
  assert.equal(callbacks.size, 0);
  const fixed: string[] = [];
  const stopFixed = observeNativeAchievementHeroLayout(pane as unknown as HTMLElement, layout => fixed.push(layout), "expanded");
  assert.deepEqual(fixed, ["expanded"]);
  assert.equal(callbacks.size, 0);
  stopFixed();
});

test("the hero only replaces the verified passive native header and reuses the actual capsule", () => {
  const slot = (area: string, element?: unknown) => ({
    style: { getPropertyValue: () => area }, querySelector: () => element,
  });
  const image = { currentSrc: "image.png", naturalWidth: 300, naturalHeight: 450 };
  const header = {
    hasAttribute: () => false, matches: () => false, querySelector: () => null as object | null,
    children: [slot("capsule", image), slot("title", { textContent: " Native title " }), slot("header")],
  };
  const anchor = { nextElementSibling: header } as unknown as HTMLElement;
  const pane = {} as HTMLElement;
  assert.deepEqual(readNativeAchievementHeroHost(anchor, pane), {
    header, pane, title: "Native title", artwork: "image.png", portrait: true, preservesActions: false,
  });
  header.querySelector = () => ({ interactive: true });
  assert.equal(readNativeAchievementHeroHost(anchor, pane), undefined);
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "library", true)?.preservesActions, true);
  header.querySelector = () => null;
  header.children.push(slot("unrecognized"));
  assert.equal(readNativeAchievementHeroHost(anchor, pane), undefined);
  header.children.splice(2);
  assert.equal(readNativeAchievementHeroHost(anchor, pane), undefined);
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "overlay")?.artwork, "image.png");
  header.querySelector = () => ({ interactive: true });
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "overlay"), undefined);
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "overlay", true)?.preservesActions, true);
});

test("the overlay resolves its achievement list from Hidden in either a scrolling or fixed toolbar", () => {
  class Element {
    childElementCount = 0;
    parentElement: Element | null = null;
    nextElementSibling: Element | null = null;
    firstElementChild: Element | null = null;
    overflowY = "visible";
    querySelector(_selector: string): Element | null { return null; }
    ownerDocument = ownerDocument;
  }
  const ownerDocument = {
    body: null as Element | null,
    defaultView: { HTMLElement: Element, getComputedStyle: (element: Element) => ({ overflowY: element.overflowY }) },
  };
  ownerDocument.body = new Element();
  const scope = new Element();
  const header = new Element();
  const pane = new Element();
  const anchor = new Element();
  const wrapper = new Element();
  const toolbar = new Element();
  scope.parentElement = ownerDocument.body;
  scope.childElementCount = 2;
  scope.firstElementChild = header;
  header.parentElement = scope;
  header.querySelector = selector => selector === `[${NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR}]` ? anchor : null;
  header.nextElementSibling = pane;
  pane.parentElement = scope;
  pane.overflowY = "auto";
  wrapper.parentElement = header;
  anchor.parentElement = wrapper;
  toolbar.parentElement = pane;
  const control = toolbar as unknown as HTMLElement;
  assert.equal(findNativeOverlayAchievementPane(control), pane);
  toolbar.parentElement = header;
  assert.equal(findNativeOverlayAchievementPane(control), pane);
  pane.overflowY = "visible";
  assert.equal(findNativeOverlayAchievementPane(control), undefined);
});

test("a styled hero waits for the native library or overlay scroll pane to hydrate", () => {
  for (const surface of ["library", "overlay"] as const) {
    class Element {
      childElementCount = 0;
      parentElement: Element | null = null;
      nextElementSibling: Element | null = null;
      overflowY = "visible";
      readonly isConnected = true;
      readonly ownerDocument = ownerDocument;
    }
    const observed = new Set<Element>();
    let onMutation: (() => void) | undefined;
    let nextFrame: (() => void) | undefined;
    const ownerDocument = {
      body: null as Element | null,
      defaultView: {
        HTMLElement: Element,
        getComputedStyle: (element: Element) => ({ overflowY: element.overflowY }),
        MutationObserver: class {
          constructor(callback: () => void) { onMutation = callback; }
          observe(target: Element, options: MutationObserverInit) {
            assert.equal(options.subtree, undefined);
            observed.add(target);
          }
          disconnect() { observed.clear(); }
        },
        requestAnimationFrame: (callback: () => void) => { nextFrame = callback; return 1; },
        cancelAnimationFrame: () => { nextFrame = undefined; },
      },
    };
    ownerDocument.body = new Element();
    const scope = new Element();
    const header = new Element();
    const wrapper = new Element();
    const anchor = new Element();
    const scrollPane = surface === "overlay" ? new Element() : scope;
    scope.parentElement = ownerDocument.body;
    scope.childElementCount = 1;
    header.parentElement = scope;
    wrapper.parentElement = header;
    anchor.parentElement = wrapper;
    const ready: object[] = [];
    const start = () => observeNativeAchievementHeroPane(anchor as unknown as HTMLElement, surface, layout => ready.push(layout));

    const cancel = start();
    assert.equal(observed.has(scope), true);
    assert.ok(nextFrame);
    cancel();
    assert.equal(observed.size, 0);
    assert.equal(nextFrame, undefined);

    const dispose = start();
    if (surface === "overlay") {
      // Steam can add the list sibling before assigning its scroll style.
      scope.childElementCount = 2;
      header.nextElementSibling = scrollPane;
      scrollPane.parentElement = scope;
      onMutation?.();
      assert.equal(observed.has(scrollPane), true);
    }
    assert.equal(ready.length, 0);
    scrollPane.overflowY = "auto";
    onMutation?.();
    assert.deepEqual(ready, [surface === "overlay" ? { pane: scrollPane, overlayScope: scope } : { pane: scope }]);
    assert.equal(observed.size, 0);
    assert.equal(nextFrame, undefined);
    dispose();

    // A native layout that was already ready does not need a discovery observer.
    const stopWarm = start();
    assert.equal(ready.length, 2);
    assert.equal(observed.size, 0);
    assert.equal(nextFrame, undefined);
    stopWarm();
  }
});

test("the current overlay uses the running game's identity when Steam shows a generic heading", () => {
  const header = {
    hasAttribute: () => false, matches: () => false, querySelector: () => null,
    firstElementChild: { querySelector: () => ({ textContent: "Achievements" }) },
    children: [{}, {}],
  };
  const identity = { getAttribute: (attribute: string) => attribute === NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR ? "Geometry Wars" : null };
  const parent = { querySelector: (_selector: string) => identity as typeof identity | null };
  const anchor = { nextElementSibling: header, parentElement: parent } as unknown as HTMLElement;
  const pane = {} as HTMLElement;
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "overlay", true)?.title, "Geometry Wars");
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "library", true), undefined);
  parent.querySelector = () => null;
  assert.equal(readNativeAchievementHeroHost(anchor, pane, "overlay", true), undefined);
});

test("the overlay adopts a late game title without waiting for Steam's generic header to change", () => {
  let title = "";
  const observers = new Map<object, { options: MutationObserverInit; update: () => void }>();
  const attributes = new Set<string>();
  const header = {
    hasAttribute: () => false, matches: () => false, querySelector: () => null,
    firstElementChild: { querySelector: () => ({ textContent: "Achievements" }) },
    children: [{}, {}],
    addEventListener() {}, removeEventListener() {},
    setAttribute: (name: string) => attributes.add(name),
    removeAttribute: (name: string) => attributes.delete(name),
  };
  const identity = { getAttribute: () => title };
  const anchor = {
    nextElementSibling: header,
    parentElement: { querySelector: () => identity },
    ownerDocument: { defaultView: { MutationObserver: class {
      private readonly nodes = new Set<object>();
      constructor(private readonly update: () => void) {}
      observe(node: object, options: MutationObserverInit) {
        this.nodes.add(node);
        observers.set(node, { options, update: this.update });
      }
      disconnect() {
        for (const node of this.nodes) observers.delete(node);
        this.nodes.clear();
      }
    } } },
  };
  const changes: (string | undefined)[] = [];
  const stop = observeNativeAchievementHeroHost(anchor as unknown as HTMLElement, {} as HTMLElement,
    host => changes.push(host?.title), "overlay");
  assert.deepEqual(changes, []);
  assert.equal(attributes.size, 0);
  assert.deepEqual(observers.get(identity)?.options.attributeFilter, [NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR]);
  title = "Geometry Wars";
  observers.get(identity)?.update();
  assert.deepEqual(changes, ["Geometry Wars"]);
  assert.equal(attributes.size, 1);
  stop();
  assert.equal(observers.size, 0);
  assert.equal(attributes.size, 0);
});

test("the hidden achievement action can mount and unmount between the hero and Steam's header", () => {
  assert.ok(NATIVE_ACHIEVEMENT_HERO_HOST_CSS.includes(`+ [${NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS}] + [data-ac-native-achievement-hero-replaced]`));
  for (const surface of ["library", "overlay"] as const) {
    const callbacks: (() => void)[] = [];
    const observed: unknown[] = [];
    const markers = new Set<string>();
    const slot = (area: string, value?: unknown) => ({
      style: { getPropertyValue: () => area }, querySelector: () => value,
    });
    const header = {
      hasAttribute: (name: string) => markers.has(name), setAttribute: (name: string) => markers.add(name),
      removeAttribute: (name: string) => markers.delete(name), matches: () => false, querySelector: () => null,
      children: [slot("capsule", null), slot("title", { textContent: "Steam game" }), ...(surface === "library" ? [slot("header")] : [])],
      addEventListener() {}, removeEventListener() {},
    };
    const branches = new Set<object>();
    const branch = () => ({
      parentElement: header, matches: () => false,
      setAttribute() { branches.add(this); }, removeAttribute() { branches.delete(this); },
    });
    let container = branch();
    Object.assign(header, { querySelector: () => ({}), querySelectorAll: () => [{ parentElement: container }] });
    const controls = {
      hasAttribute: (name: string) => name === NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS,
      nextElementSibling: header,
    };
    const unrelated = { ...controls, hasAttribute: () => false, matches: () => true,
      addEventListener() {}, removeEventListener() {} };
    const anchor = {
      nextElementSibling: controls as typeof controls | typeof header,
      parentElement: { querySelector: () => null }, ownerDocument: { defaultView: { MutationObserver: class {
        constructor(update: () => void) { callbacks.push(update); }
        observe(node: unknown) { observed.push(node); }
        disconnect() {}
      } } },
    };
    const changes: (string | undefined)[] = [];
    const stop = observeNativeAchievementHeroHost(anchor as unknown as HTMLElement, {} as HTMLElement,
      host => changes.push(host?.title), surface, true);
    assert.ok(branches.has(container));
    container = branch();
    callbacks[0]!();
    assert.equal(branches.size, 1);
    assert.ok(branches.has(container));
    assert.deepEqual(changes, ["Steam game"]);
    assert.deepEqual(observed, [anchor.parentElement, header]);
    anchor.nextElementSibling = header;
    callbacks[1]!();
    anchor.nextElementSibling = controls;
    callbacks[1]!();
    assert.deepEqual(changes, ["Steam game"]);
    assert.equal(markers.size, 1);
    anchor.nextElementSibling = unrelated;
    callbacks[1]!();
    assert.deepEqual(changes, ["Steam game", undefined]);
    assert.equal(markers.size, 0);
    anchor.nextElementSibling = controls;
    callbacks[1]!();
    assert.equal(markers.size, 1);
    stop();
    assert.equal(branches.size, 0);
    assert.equal(markers.size, 0);
  }
});

test("hardware adapter makes a single request and exposes only normalized fields", async () => {
  let calls = 0;
  const { exports } = loadLocalComponent("src/platform/decky/decky-steam-hardware.ts", {
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (method: string) => {
        assert.equal(method, "get_native_steam_hardware");
        calls++;
        return { kind: "steam-machine", isSteamOS: true, formFactor: "unexpected", serial: "ignored" };
      },
    },
  });
  assert.deepEqual(await Promise.all([exports.loadDeckySteamHardware(), exports.loadDeckySteamHardware()]), [
    { kind: "steam-machine", formFactor: "computer", isSteamOS: true },
    { kind: "steam-machine", formFactor: "computer", isSteamOS: true },
  ]);
  assert.deepEqual(exports.normalizeDeckySteamHardware({ kind: "__proto__", isSteamOS: null }),
    { kind: "unknown", formFactor: "unknown", isSteamOS: false });
  assert.equal(calls, 1);
});

test("the PlayStation list styles exact Steam set headers and only semantically empty section headings", () => {
  const createItem = (key: string, props: Record<string, unknown>, interactive = false) => {
    const node = { hasAttribute: () => false, __reactFiber$test: { memoizedProps: props, return: { memoizedProps: {
      virtualizer: { options: { count: 4, getItemKey: (index: number) => index === 1 ? key : "unused" } },
    } } } };
    const item = { dataset: { index: "1" }, querySelector: () => interactive ? node : null,
      firstElementChild: { firstElementChild: node } } as unknown as HTMLElement;
    return { item, node };
  };
  const empty = { isEmpty: true, title: "Any locale", dividerWhenEmpty: true };
  assert.equal(readNativePlayStationItem(createItem("s0:unlocked", empty).item).hideSection, true);
  assert.equal(readNativePlayStationItem(createItem("s7:locked", empty).item).hideSection, true);
  assert.equal(readNativePlayStationItem(createItem("s7:locked", { ...empty, isEmpty: false }).item).hideSection, false);
  for (const key of ["s7:hidden", "f7", "r7:425"]) {
    assert.equal(readNativePlayStationItem(createItem(key, empty).item).hideSection, false);
  }
  const group = createItem("h7", { group: { id: 7 }, collapsed: true, setCollapsed: () => undefined }, true);
  assert.deepEqual(readNativePlayStationItem(group.item), {
    hideSection: false, groupHeader: group.node, groupState: "collapsed",
  });
  assert.deepEqual(readNativePlayStationItem(createItem("h8", { group: { id: 7 }, collapsed: false,
    setCollapsed: () => undefined }, true).item), { hideSection: false });
});

test("the native percentage formatter keeps precision and locale-specific punctuation", () => {
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    const decimal = locale === "en" ? "." : ",";
    const format = (value: number) => formatNativeSteamPercent(value, locale).replace(/\s/gu, "");
    assert.deepEqual([format(0), format(111 / 261), format(129 / 539), format(1)], [
      "0%", `42${decimal}5%`, `23${decimal}9%`, "100%",
    ]);
  }
});

test("only themed native group labels use the Steam bar fraction and restore their original text", () => {
  const attributes = new Map<string, string>();
  const nativeText = { nodeType: 3, nextSibling: null, data: "Unlocked 111 / 261 (42,5%)" };
  const bar = {
    style: { getPropertyValue: () => "0.425287356321839" },
    previousElementSibling: { firstElementChild: { tagName: "SPAN", firstChild: nativeText } },
  };
  const header = {
    hasAttribute: () => false,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    getAttribute: (name: string) => attributes.get(name) ?? null,
    removeAttribute: (name: string) => attributes.delete(name),
    querySelector: () => bar,
    __reactFiber$test: { memoizedProps: {
      group: { id: 8 }, collapsed: false, setCollapsed: () => undefined,
      virtualizer: { options: { count: 1, getItemKey: () => "h8" } },
    } },
  };
  const pane = {
    ownerDocument: { defaultView: { navigator: { language: "en-US" },
      MutationObserver: class { observe() {} disconnect() {} },
    } },
    closest: () => null,
    isConnected: true,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    querySelector: () => null,
    querySelectorAll: (selector: string) => selector !== "[data-index]" ? [] : [{
      dataset: { index: "0" }, querySelector: () => header, toggleAttribute: () => undefined,
    }],
  } as unknown as HTMLElement;
  for (const platform of ["steam", "blades", "ps1", "ps2", "ps3", "ps4", "ps5", "n64", "nes", "snes"] as const) {
    const active = platform !== "steam" && platform !== "blades";
    const stop = observeNativeConsoleAchievementList(pane, platform);
    assert.equal(attributes.get("data-ac-playstation-achievement-set"), active ? "expanded" : undefined);
    assert.equal(nativeText.data, active ? "Unlocked 111 / 261 (42.5%)" : "Unlocked 111 / 261 (42,5%)");
    stop();
    assert.equal(nativeText.data, "Unlocked 111 / 261 (42,5%)");
    assert.equal(attributes.size, 0);
  }
});

test("all console styles share Steam row focus and class changes skip virtual list decoration", () => {
  function node() {
    const markers = new Set<string>();
    return {
      markers, setAttribute: (name: string) => markers.add(name), removeAttribute: (name: string) => markers.delete(name),
      toggleAttribute: (name: string, value: boolean) => value ? markers.add(name) : markers.delete(name),
    };
  }
  for (const platform of ["ps1", "ps2", "ps3", "ps4", "ps5", "blades", "n64", "nes", "snes", "gba", "gb", "psp", "nds", "genesis", "dreamcast", "gbc", "gamecube", "wii", "xbox-network", "gog", "steam"] as const) {
    const first = { ...node(), matches: () => true };
    const second = { ...node(), matches: () => true };
    const controller = { closest: () => first };
    const wrapped = { closest: () => null, childElementCount: 1, firstElementChild: second };
    const ring = { ...node(), isConnected: true, childElementCount: 0, style: { left: "0", width: "10px", height: "10px" },
      __reactFiber$test: { type: () => ".FocusRing", memoizedProps: { target: first } } };
    function focusPortal({ navTarget }: { navTarget: unknown }) { return navTarget; }
    const portal = { ...node(), isConnected: true, contains: () => false, children: [],
      __reactFiber$test: { type: focusPortal, memoizedProps: { navTarget: first, bFocusWithin: false, refMeasure: undefined } } };
    const usesModernPortal = platform !== "blades";
    const ringLayer = usesModernPortal ? portal : ring;
    let gp: typeof controller | typeof wrapped | null = controller;
    let active = { closest: () => second as typeof second | null };
    let onMutation: ((records: { attributeName: string; target: {nodeType: number; classList: { contains(name: string): boolean }}; oldValue: string }[]) => void) | undefined;
    let frame: (() => void) | undefined;
    let listReads = 0;
    let connected = true;
    const ownerDocument = {
      get activeElement() { return active; },
      defaultView: {
        MutationObserver: class {
          constructor(callback: typeof onMutation) { onMutation ??= callback; }
          observe() {}
          disconnect() { connected = false; }
        },
        requestAnimationFrame: (update: () => void) => { frame = update; return 1; },
      },
    };
    const pane = {
      ownerDocument, isConnected: true, closest: () => ({ children: [usesModernPortal ? portal : { contains: () => false, children: [ring] }] }),
      querySelector: () => gp, contains: (row: unknown) => row === first || row === second,
      querySelectorAll: (selector: string) => { if (selector === "[data-index]") listReads++; return []; },
      addEventListener() {}, removeEventListener() {},
    } as unknown as HTMLElement;
    const stop = observeNativeConsoleAchievementList(pane, platform);
    assert.equal(first.markers.has(NATIVE_CONSOLE_FOCUSED_ROW), true);
    assert.equal(second.markers.size, 0);
    assert.equal(ringLayer.markers.has(NATIVE_CONSOLE_HIDDEN_RING), true);

    const focusRecord = (oldValue: string, focused: boolean) => ({ attributeName: "class", oldValue,
      target: { nodeType: 1, classList: { contains: (name: string) => focused && name === "gpfocus" } } });
    gp = wrapped;
    onMutation?.([focusRecord("old-class", false)]);
    assert.equal(frame, undefined, "ordinary row classes do not schedule a focus scan");
    onMutation?.([focusRecord("old-class", true)]);
    frame?.();
    assert.equal(first.markers.size, 0);
    assert.equal(second.markers.has(NATIVE_CONSOLE_FOCUSED_ROW), true);
    assert.equal(listReads, platform === "steam" ? 0 : 1);

    gp = null;
    onMutation?.([focusRecord("gpfocus old-class", false)]);
    frame?.();
    assert.equal(second.markers.has(NATIVE_CONSOLE_FOCUSED_ROW), true);
    active = { closest: () => null };
    onMutation?.([focusRecord("gpfocus old-class", false)]);
    frame?.();
    assert.equal(second.markers.size, 0);
    assert.equal(ringLayer.markers.size, 0);

    gp = controller;
    onMutation?.([focusRecord("gpfocus old-class", false)]);
    frame?.();
    stop();
    assert.equal(first.markers.size, 0);
    assert.equal(ringLayer.markers.size, 0);
    assert.equal(connected, false);
  }
});
