import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { createShortcutPlaytime, recentShortcutMinutes, recordShortcutInterval,
  type ShortcutTime } from "../src/platform/decky/decky-shortcut-playtime";

const day = 86_400_000;

test("shortcut history counts only the rolling two-week window and skips sleep and clock jumps", () => {
  const history: [number, number][] = [];
  for (let i = 0; i < 8; i++) recordShortcutInterval(history, i * 15_000, (i + 1) * 15_000, 15_000);
  assert.deepEqual(history, [[0, 120_000]]);
  assert.equal(recordShortcutInterval(history, 120_000, day, 15_000), 0);
  assert.equal(recordShortcutInterval(history, 120_000, day, day - 120_000), 0);
  assert.equal(recordShortcutInterval(history, day, day - 1, 200), 0);
  assert.equal(recentShortcutMinutes(history, 14 * day + 60_000), 1);
  assert.equal(recentShortcutMinutes(history, 15 * day), 0);
});

test("lifetime is separate from tracked time across suspend, reload, logout, and native Steam games", async t => {
  const storage = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  });
  let now = 100 * day;
  t.mock.method(Date, "now", () => now);
  t.mock.method(performance, "now", () => now);
  let viewer = "first";
  const calls: number[] = [];
  const runtime = {
    viewer: () => viewer,
    isShortcut: (id: number) => id === 42,
    getPlaytime: async (id: number) => {
      calls.push(id);
      return { nPlaytimeForever: 240, nPlaytimeLastTwoWeeks: 240 };
    },
  };
  let clock = createShortcutPlaytime(runtime);
  t.after(() => clock.dispose());
  let time: ShortcutTime | undefined;
  const observe = (value: ShortcutTime | undefined) => { time = value; };
  clock.watch(620, observe);
  clock.watch(42, observe);
  clock.running(42, true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [42]);
  assert.deepEqual(time, { total: 240, recent: 0, since: now });
  assert.deepEqual(clock.lastSession(42), []);
  const start = now;
  now += 30_000;
  clock.suspend(true);
  now += day;
  clock.suspend(false);
  now += 30_000;
  clock.running(42, false);
  assert.equal(time?.recent, 1);
  assert.equal(time?.total, 241);
  clock.dispose();
  clock = createShortcutPlaytime(runtime);
  clock.watch(42, observe);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(time?.recent, 1);
  assert.deepEqual(clock.lastSession(42), [[start, start + 30000], [now - 30000, now]]);
  now += 60000;
  clock.running(42, true);
  assert.deepEqual(clock.lastSession(42), []);
  now += 15000;
  clock.running(42, false);
  assert.deepEqual(clock.lastSession(42), [[now - 15000, now]]);
  viewer = "second";
  assert.deepEqual(clock.lastSession(42), []);
  clock.watch(42, observe);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(time?.recent, 0);
  viewer = "first";
  now += 15 * day;
  assert.deepEqual(clock.lastSession(42), []);
  clock.watch(42, observe);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(time, { total: 240, recent: 0 });
});

test("game page finds the native clock after Steam wraps its render method and restores the original on exit", () => {
  class Clock {
    render() { return "nPlaytimeForever"; }
  }
  Clock.prototype.render = () => "wrapped";
  const { exports: view } = loadLocalComponent("src/platform/decky/decky-shortcut-playtime-view.tsx", {
    "./decky-native-playstation-list-style": { nativeAncestors: () => [{}, { type: Clock, memoizedProps: { overview: { appid: 42 } } }] },
  });
  const text = { nodeValue: "4 hours", nodeType: 3, isConnected: true };
  const pair = { children: [{ className: "heading" }, { className: "content" }], lastElementChild: { firstChild: text } };
  const panel = { clientWidth: 450, scrollWidth: 390 };
  let mounted: any;
  const field = { lastElementChild: pair, parentElement: panel, after(node: any) { mounted = node; node.isConnected = true; } };
  class Observer { observe() {} disconnect() {} }
  const root = {
    querySelectorAll: () => [{ parentElement: { parentElement: field } }],
    ownerDocument: {
      defaultView: { ResizeObserver: Observer, MutationObserver: Observer },
      createElement: () => ({
        isConnected: false, style: {}, dataset: {}, children: [] as unknown[],
        append(...nodes: unknown[]) { this.children.push(...nodes); },
        remove() { this.isConnected = false; },
      }),
    },
  };
  assert.equal(view.findShortcutTimeField(root, 43), undefined);
  let update!: (time: ShortcutTime) => void;
  const tracker = { watch(_id: number, listener: typeof update) { update = listener; return () => {}; } };
  const stop = view.observeShortcutGameTime(root, { appId: 42, tracker });
  update({ total: 237, recent: 0 });
  assert.equal(text.nodeValue, "3h 57m");
  assert.equal(mounted, undefined);
  update({ total: 237, recent: 11 });
  assert.equal(mounted.children[0].children[0].textContent, "Last two weeks");
  assert.equal(mounted.children[0].children[1].textContent, "11m");
  panel.clientWidth = 250;
  update({ total: 238, recent: 12 });
  assert.equal(mounted.style.display, "none");
  stop();
  assert.equal(text.nodeValue, "4 hours");
  assert.equal(mounted.isConnected, false);
});
