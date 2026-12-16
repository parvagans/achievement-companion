import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { getNativeAchievementListIndex, getNativeAchievementVirtualIndex } from "../src/platform/decky/decky-native-achievement-jump-model";

test("native achievement jump locates an exact unlocked or locked RA ID in Steam's list order", () => {
  const earned = [{ strID: "ra:9" }, { strID: "ra:2" }];
  const locked = [{ strID: "ra:1" }, { strID: "ra:3" }];
  assert.equal(getNativeAchievementListIndex(earned, locked, "ra:2"), 1);
  assert.equal(getNativeAchievementListIndex(earned, locked, "ra:1"), 3);
  assert.equal(getNativeAchievementListIndex(earned, locked, "ra:3"), 4);
  assert.equal(getNativeAchievementListIndex(earned, locked, "missing"), undefined);
});

test("native achievement jump uses Steam's exact grouped row keys with headers and pinned rows present", () => {
  const keys = ["p:12", "h0", "s0:unlocked", "r0:2", "r0:9", "s0:locked", "r0:12", "h32", "s32:locked", "r32:120"];
  const read = (index: number) => keys[index];
  assert.equal(getNativeAchievementVirtualIndex(keys.length, read, "12"), 6);
  assert.equal(getNativeAchievementVirtualIndex(keys.length, read, "120"), 9);
  assert.equal(getNativeAchievementVirtualIndex(keys.length, read, "1"), undefined);
  assert.equal(getNativeAchievementVirtualIndex(keys.length, read, "0"), undefined);
});

test("a hero set action stays on the current page and reveals the exact virtualized native group", () => {
  const scheduled = new Map<number, () => void>();
  let nextFrame = 0;
  const frame = () => {
    const [key, fn] = scheduled.entries().next().value ?? [];
    if (key !== undefined) scheduled.delete(key);
    fn?.();
  };
  let collapsed = true;
  let mounted = false;
  const action: string[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-achievement-jump.ts");
  const dispose = exports.registerNativeAchievementNavigation({
    navigate: () => assert.fail("set selection must not navigate"),
    focus: () => { action.push("native focus"); },
  });
  const header = {
    scrollIntoView: () => { action.push("scroll into view"); },
    get __reactFiber$test() { return { memoizedProps: {
      group: { id: 2 }, collapsed, setCollapsed: (value: boolean) => { collapsed = value; action.push("expand"); },
    } }; },
  };
  const virtual = {
    options: { count: 4, getItemKey: (index: number) => ["h0", "h1", "r1:9", "h2"][index] },
    scrollToIndex: (index: number) => { action.push(`virtual ${index}`); mounted = true; },
  };
  const item = { __reactFiber$test: { memoizedProps: { virtualizer: virtual } }, querySelectorAll: () => mounted ? [header] : [] };
  const pane = { isConnected: true, querySelectorAll: () => [item], ownerDocument: { defaultView: {
    requestAnimationFrame: (fn: () => void) => { scheduled.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame: (id: number) => scheduled.delete(id),
  } } };
  try {
    exports.focusNativeAchievementSet(pane, 2, () => assert.fail("known group"));
    frame();
    frame();
    assert.equal(collapsed, false);
    assert.deepEqual(action, ["virtual 3", "expand", "scroll into view", "native focus"]);
    let unavailable = false;
    const cancel = exports.focusNativeAchievementSet(pane, 99, () => { unavailable = true; });
    frame();
    cancel();
    assert.equal(scheduled.size, 0);
    assert.equal(unavailable, false);
    exports.focusNativeAchievementSet(pane, 99, () => { unavailable = true; });
    for (let i = 0; i < 12; i++) frame();
    assert.equal(unavailable, true);
  } finally { dispose(); }
});
test("the native jump scrolls to the offscreen row and restores only the originating Up Next card", () => {
  const previousLocation = Object.getOwnPropertyDescriptor(globalThis, "location");
  const location = { pathname: "/routes/library/app/7/tab/Activity" };
  Object.defineProperty(globalThis, "location", { configurable: true, value: location });
  const scheduled: (() => void)[] = [];
  const focused: unknown[] = [];
  const scrolled: number[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-achievement-jump.ts");
  const release = exports.registerNativeAchievementNavigation({
    navigate: () => undefined, readSchema: () => undefined,
    focus: (element: unknown) => { focused.push(element); return () => {}; },
  });
  const virtualizer = {
    options: { count: 5, getItemKey: (index: number) => ["h0", "r0:1", "h32", "s32:locked", "r32:12"][index] },
    scrollToIndex: (index: number) => { scrolled.push(index); },
  };
  function createRow(id: string) {
    const row = {
      hasAttribute: (attribute: string) => attribute === "data-tableindex",
      querySelector: () => null,
      scrollIntoView: () => {},
      __reactFiber$test: { memoizedProps: { achievement: { api_name: id } }, return: { memoizedProps: { virtualizer } } },
    };
    return row;
  }
  const visible = createRow("ra:1");
  const target = createRow("ra:12");
  let rows = [visible];
  const document = {
    defaultView: { setTimeout: (callback: () => void) => scheduled.push(callback), clearTimeout: () => {} },
    querySelectorAll: () => rows,
  };
  const card = {};
  try {
    exports.focusNativeAchievementAfterNavigation(document, 7, "ra:12", "up-next", "12");
    assert.equal(exports.readNativeAchievementJumpReturn(7, "up-next"), undefined);
    assert.equal(exports.hasNativeAchievementJumpTarget(7), false);
    location.pathname = "/routes/library/app/7/achievements/my/individual";
    assert.equal(exports.hasNativeAchievementJumpTarget(7), true);
    assert.equal(exports.hasNativeAchievementJumpTarget(9), false);
    scheduled.shift()?.();
    assert.deepEqual(scrolled, [4]);
    rows = [target];
    scheduled.shift()?.();
    assert.deepEqual(focused, [target]);
    assert.equal(exports.hasNativeAchievementJumpTarget(7), true);
    location.pathname = "/routes/library/app/9/tab/Activity";
    assert.equal(exports.hasNativeAchievementJumpTarget(7), false);
    assert.equal(exports.readNativeAchievementJumpReturn(9, "up-next"), undefined);
    location.pathname = "/routes/library/app/7/tab/Activity";
    assert.equal(exports.readNativeAchievementJumpReturn(7, "activity"), undefined);
    assert.equal(exports.readNativeAchievementJumpReturn(7, "up-next"), "12");
    exports.restoreNativeAchievementJumpReturn(card, 7, "up-next", "12");
    assert.deepEqual(focused, [target, card]);
    assert.equal(exports.readNativeAchievementJumpReturn(7, "up-next"), undefined);

    const local = createRow("rpcs3:NPWR12345_00:0");
    rows = [visible];
    exports.focusNativeAchievementAfterNavigation(document, 7, "rpcs3:NPWR12345_00:0", "activity", "trophy", 12);
    location.pathname = "/routes/library/app/7/achievements/my/individual";
    scheduled.shift()?.();
    assert.deepEqual(scrolled, [4, 4], "Uses the actual group query key for local trophies");
    rows = [target, local];
    scheduled.shift()?.();
    assert.deepEqual(focused, [target, card, local], "Matches the exact local row instead of the RA row with the same key");
    location.pathname = "/routes/library/app/7/tab/Activity";
    assert.equal(exports.readNativeAchievementJumpReturn(7, "activity"), "trophy");
  } finally {
    release();
    if (previousLocation === undefined) Reflect.deleteProperty(globalThis, "location");
    else Object.defineProperty(globalThis, "location", previousLocation);
  }
});

test("one native navigation reveals the requested trophy set, restores filters and returns focus", () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
  const source = "/routes/library/app/7/tab/YourStuff";
  const path = { pathname: source };
  Object.defineProperty(globalThis, "location", { configurable: true, value: path });
  const requests: string[] = [];
  const focus: unknown[] = [];
  const scroll: number[] = [];
  const callbacks: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-achievement-jump.ts");
  const initialFilter = { status: "unlocked" };
  let filter: Record<string, unknown> = initialFilter;
  let search = "unrelated title";
  let collapsed = true;
  const targetId = "shadps4:NPWR01234_00:5";
  const virtual = {
    options: { count: 4, getItemKey: (index: number) => ["h0", "h44", "s44:locked", collapsed ? "f44" : "r44:1006"][index] },
    scrollToIndex: (index: number) => { scroll.push(index); },
  };
  const group = {
    get __reactFiber$test() { return { memoizedProps: { group: { id: 44 }, collapsed, setCollapsed: (value: boolean) => { collapsed = value; } } }; },
  };
  const item = { __reactFiber$test: { memoizedProps: { virtualizer: virtual } }, querySelectorAll: () => [group] };
  const toolbar = { get __reactFiber$test() {
    return { memoizedProps: { typeFilter: filter, setTypeFilter: (value: typeof filter) => { filter = value; } },
      return: { memoizedProps: { value: { appid: 7, filter: search, setFilter: (value: string) => { search = value; } } } } };
  } };
  const target = { __reactFiber$test: { memoizedProps: { achievement: { api_name: targetId } } },
    hasAttribute: () => true, querySelector: () => null, scrollIntoView: () => {} };
  let targetMounted = false;
  let schemaLoaded = false;
  const document = {
    defaultView: {
      setTimeout: (callback: () => void) => callbacks.push(callback), clearTimeout: () => {},
      addEventListener: (_name: string, callback: () => void) => listeners.add(callback),
      removeEventListener: (_name: string, callback: () => void) => listeners.delete(callback),
    },
    querySelectorAll: (selector: string) => selector === "[data-index]" ? [item]
      : selector.startsWith("input") ? [toolbar] : targetMounted ? [target] : [],
  };
  const origin = { ownerDocument: document, isConnected: true };
  const release = exports.registerNativeAchievementNavigation({
    navigate: (route: string) => requests.push(route),
    focus: (node: unknown) => { focus.push(node); },
    readSchema: (appId: number, id: string) => schemaLoaded && appId === 7 && id === targetId
      ? { key: 1006, group: 44, name: "DLC trophy", description: "", hidden: false } : undefined,
  });
  try {
    const destination = { appId: 7, targetId, origin, surface: "your-stuff", originKey: targetId };
    const route = exports.openNativeSteamAchievements(destination);
    exports.openNativeSteamAchievements(destination);
    assert.deepEqual(requests, ["/library/app/7/achievements/my/individual"]);
    path.pathname = "/routes" + route;
    callbacks.shift()?.();
    assert.equal(search, "unrelated title", "A cold query must wait for verified metadata");
    schemaLoaded = true;
    callbacks.shift()?.();
    assert.equal(collapsed, false);
    assert.equal(search, "");
    assert.deepEqual(filter, {});
    callbacks.shift()?.();
    assert.deepEqual(scroll, [3]);
    targetMounted = true;
    callbacks.shift()?.();
    assert.deepEqual(focus, [target]);
    path.pathname = source;
    for (const handle of [...listeners]) handle();
    assert.deepEqual(focus, [target, origin]);
    assert.equal(search, "unrelated title");
    assert.equal(filter, initialFilter);
    assert.equal(listeners.size, 0);
    assert.equal(exports.openNativeSteamAchievements({ appId: -7, targetId }), undefined);
  } finally {
    release();
    exports.cancelNativeAchievementJump();
    if (previous === undefined) Reflect.deleteProperty(globalThis, "location");
    else Object.defineProperty(globalThis, "location", previous);
  }
});
