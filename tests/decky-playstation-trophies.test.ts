import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561198000000001";
const anotherViewer = "76561198000000002";
const shortcut = { appId: 2_580_000_000, viewer, title: "Game" };
const title = { npwr: "NPWR00012_00", service: "trophy2", title: "Game", platforms: ["PS5"] };
const account = { id: "12345", onlineId: "Player1" };
const image = "https://image.api.playstation.com/example.png";
const unlockDate = "2026-03-30T12:00:00Z";
const trophy = { trophyType: "gold", trophyHidden: false, trophyName: "Trophy", trophyDetail: "Description", trophyIconUrl: image };
const data = {
  trophies: [
    { ...trophy, trophyId: 0, trophyGroupId: "default" },
    { ...trophy, trophyId: 1, trophyGroupId: "default", trophyHidden: true },
    { ...trophy, trophyId: 2, trophyGroupId: "001" },
  ],
  groups: [{ trophyGroupId: "001", trophyGroupName: "Expansion" }],
  earned: [
    { trophyId: 0, earned: true, earnedDateTime: unlockDate, trophyEarnedRate: "8.5" },
    { trophyId: 1, earned: false }, { trophyId: 2, earned: false },
  ],
};

function setup() {
  const storage = new Map<string, string>();
  const exchange: { backend: (payload: Record<string, unknown>) => unknown } = {
    backend: payload => payload.action === "finish-sign-in" ? { status: "ok", account } : { status: "ok", data },
  };
  const diagnostics: unknown[] = [];
  function load() {
    return loadLocalComponent("src/platform/decky/providers/playstation/library.ts", {
      "../../decky-backend-bridge": {
        callDeckyBackendMethod: async (method: string, payload: Record<string, unknown>) => {
          assert.equal(method, "playstation_network");
          return exchange.backend(payload);
        },
      },
      "../../decky-diagnostic-logger": { deckyDiagnosticLogger: { record: (event: unknown) => diagnostics.push(event) } },
      "../../storage": {
        readDeckyStorageText: (key: string) => storage.get(key),
        removeDeckyStorageTextPreservingExisting: (key: string) => { storage.delete(key); return true; },
        removeDeckyStorageTextsByPrefix: (prefix: string) => {
          for (const key of storage.keys()) if (key.startsWith(prefix)) storage.delete(key);
        },
        writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { storage.set(key, value); return true; },
      },
    }).exports;
  }
  return { psn: load(), load, storage, exchange, diagnostics };
}

test("PSN projects ID zero, DLC, timestamps, rarity, and concealed trophies", () => {
  const { psn } = setup();
  const project = psn.projectPsnTrophies(data, title);
  assert.equal(project.isPs5, true);
  assert.equal(project.model.nTotal, 3);
  assert.equal(project.model.nAchieved, 1);
  assert.equal(project.queryBase.nTotal, 2);
  assert.equal(project.querySubsets[0].name, "Expansion");
  assert.equal(project.model.vecHighlight[0].rtUnlocked, Date.parse(unlockDate) / 1000);
  assert.equal(project.model.vecHighlight[0].flAchieved, 8.5);
  assert.equal(project.model.vecUnachieved[0].strDescription, "");
  assert.notEqual(project.model.vecUnachieved[0].strImage, image);
  assert.equal(psn.psnQueryAdapter.key(project.model.vecHighlight[0]), 1);
  assert.equal(psn.projectPsnTrophies({ ...data, earned: data.earned.slice(0, 2) }, title), undefined);
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PC"] }).isPs5, false);
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PC"], selectedPlatform: "PS5" }).isPs5, true);
});

test("PSN reports personal progress for tracked visible locked trophies without using global rarity", () => {
  const { psn } = setup();
  const definitions = data.trophies.map(row => ({ ...row, trophyProgressTargetValue: "250" }));
  const earned = [
    { ...data.earned[0], progressRate: 100 },
    { ...data.earned[1], progressRate: 5 },
    { ...data.earned[2], progressRate: 39, progress: "99", trophyEarnedRate: "12.4" },
  ];
  const project = (personal: Record<string, unknown>, trophyDefinitions = definitions, platform = title) =>
    psn.projectPsnTrophies({ ...data, trophies: trophyDefinitions, earned: [...earned.slice(0, 2), personal] }, platform);
  const personal = earned[2]!;
  const projected = project(personal);
  assert.equal(projected.model.vecHighlight[0].psnProgress, undefined);
  assert.equal(projected.model.vecUnachieved[0].psnProgress, undefined);
  const row = projected.querySubsets[0].model.vecUnachieved[0];
  assert.equal(row.psnProgress, .39);
  assert.equal(row.flAchieved, 12.4);
  assert.equal(row.flCurrentProgress, 99);
  assert.equal(project(data.earned[2]!).querySubsets[0].model.vecUnachieved[0].psnProgress, undefined);
  assert.equal(project({ ...personal, progressRate: 200 }).querySubsets[0].model.vecUnachieved[0].psnProgress, .396);
  assert.equal(project({ trophyId: 2, earned: false, progressRate: 0 }, data.trophies.map(row => ({
    ...row, trophyProgressTargetValue: "",
  }))).querySubsets[0].model.vecUnachieved[0].psnProgress, 0);
  assert.equal(project(personal, definitions, { ...title, service: "trophy", platforms: ["PS4"] })
    .querySubsets[0].model.vecUnachieved[0].psnProgress, undefined);
});

test("PSN sign-in accepts Sony’s callback only for the active attempt", () => {
  const { readPsnAuthorizationCallback } = loadLocalComponent("src/platform/decky/providers/playstation/browser-sign-in.tsx", {
    "@decky/api": { routerHook: {} },
    "../../decky-full-screen-terminal-back": {},
    "./library": {},
  }).exports;
  const callback = "com.scee.psxandroid.scecompcall://redirect";
  assert.equal(readPsnAuthorizationCallback(`${callback}?code=one-time&state=current`, "current"), "one-time");
  assert.equal(readPsnAuthorizationCallback(`${callback}?code=one-time&state=stale`, "current"), null);
  assert.equal(readPsnAuthorizationCallback(`${callback}?code=one-time&state=current&state=forged`, "current"), null);
  assert.equal(readPsnAuthorizationCallback(`${callback}?error=access_denied&state=current`, "current"), null);
  assert.equal(readPsnAuthorizationCallback("https://redirect/?code=one-time&state=current", "current"), undefined);
  assert.equal(readPsnAuthorizationCallback(`${callback}/elsewhere?code=one-time&state=current`, "current"), undefined);
});

test("PSN account linking accepts only Sony's authorization page and sends the one-time callback to Decky", async () => {
  const { psn, exchange, storage } = setup();
  const state = "a".repeat(32);
  const code = "one-time";
  exchange.backend = () => ({ status: "ok", authorizationUrl: `https://example.com/api/authz/v3/oauth/authorize?state=${state}`, state });
  assert.equal(await psn.beginPsnBrowserSignIn(viewer), undefined);
  const authorizationUrl = `https://ca.account.sony.com/api/authz/v3/oauth/authorize?state=${state}`;
  exchange.backend = payload => payload.action === "begin-sign-in" ? { status: "ok", authorizationUrl, state } : {
    status: payload.state === state && payload.authorizationCode === code ? "ok" : "invalid-authorization",
    account,
  };
  assert.deepEqual(await psn.beginPsnBrowserSignIn(viewer), { authorizationUrl, state });
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, state, code), "ok");
  assert.deepEqual(psn.readPsnAccount(viewer), account);
  assert.equal(Array.from(storage.values()).some(value => value.includes(code)), false);
});

test("PSN full-screen sign-in exchanges the callback once and returns to Quick Access on close or Back", async (t) => {
  const events = new Map<string, (...args: any[]) => void>();
  const exchanges: unknown[][] = [];
  const cancellations: unknown[][] = [];
  const navigation: string[] = [];
  const browserBounds: number[][] = [];
  let bounds = { x: 21, y: 48, width: 812, height: 428 };
  let destroyCount = 0;
  let route: (() => any) | undefined;
  let onCancel: (() => void) | undefined;
  let cleanups: (() => void)[] = [];
  const cleanup = () => {
    const pending = cleanups;
    cleanups = [];
    for (const dispose of pending.reverse()) dispose();
  };
  const oldSteamClient = Object.getOwnPropertyDescriptor(globalThis, "SteamClient");
  const oldResizeObserver = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  const browserView = {
    Create: (options: { parentPopupBrowserID?: number }) => {
      assert.equal(options.parentPopupBrowserID, 27);
      return {
        SetBounds(...value: number[]) { browserBounds.push(value); },
        SetFocus() {}, SetVisible() {}, SetBlockedProtocols() {}, EnableSteamInput() {}, LoadURL() {}, SetWindowStackingOrder() {},
      on: (event: string, handler: (...args: any[]) => void) => events.set(event, handler),
      off: (event: string) => events.delete(event),
      };
    },
    Destroy: () => { destroyCount++; },
  };
  Object.defineProperty(globalThis, "SteamClient", { configurable: true, value: {
    Browser: { GetBrowserID: () => assert.fail("SharedJSContext cannot supply the route browser ID") },
    BrowserView: browserView,
  } });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true, value: class { observe() {} disconnect() {} },
  });
  t.after(() => {
    if (oldSteamClient) Object.defineProperty(globalThis, "SteamClient", oldSteamClient);
    else Reflect.deleteProperty(globalThis, "SteamClient");
    if (oldResizeObserver) Object.defineProperty(globalThis, "ResizeObserver", oldResizeObserver);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  });
  const { signInToPlayStation, registerDeckyPsnSignInRoute } = loadLocalComponent("src/platform/decky/providers/playstation/browser-sign-in.tsx", {
    "@decky/api": { routerHook: {
      addRoute: (path: string, component: () => any) => {
        assert.equal(path, "/achievement-companion/playstation/sign-in");
        route = component;
      },
      removeRoute: () => { route = undefined; },
    } },
    "@decky/ui": { Focusable: "div", DialogButton: "button", QuickAccessTab: { Decky: 999 }, Navigation: {
      Navigate: () => {
        navigation.push("open-full-screen");
        const element = route!();
        onCancel = element.props.onCancel;
        const browser = element.props.children.at(-1);
        browser.type(browser.props);
      },
      NavigateBack: () => { navigation.push("back"); cleanup(); },
      CloseSideMenus: () => { navigation.push("hide-qam"); },
      OpenQuickAccessMenu: (tab: number) => { assert.equal(tab, 999); navigation.push("reopen-qam"); },
    } },
    "../../decky-full-screen-terminal-back": { DeckyFullScreenTerminalBackBridge: () => null },
    "../../decky-full-screen-terminal-return": { DECKY_COMPACT_ORIGIN_QAM_REOPEN_DELAY_MS: 0 },
    react: {
      useEffect: (mount: () => (() => void) | undefined) => {
        const dispose = mount();
        if (dispose) cleanups.push(dispose);
      },
      useState: (initial: boolean | (() => unknown)) => [typeof initial === "function" ? initial() : initial, () => undefined],
      useRef: () => ({ current: {
        getBoundingClientRect: () => bounds,
        ownerDocument: { defaultView: { SteamClient: { Browser: { GetBrowserID: async () => 27 } }, addEventListener() {}, removeEventListener() {} } },
      } }),
    },
    "./library": {
      beginPsnBrowserSignIn: async () => ({ authorizationUrl: "https://ca.account.sony.com", state: "current" }),
      finishPsnBrowserSignIn: async (...args: unknown[]) => { exchanges.push(args); return "ok"; },
      cancelPsnBrowserSignIn: async (...args: unknown[]) => { cancellations.push(args); },
    },
  }).exports;

  const unregister = registerDeckyPsnSignInRoute();
  t.after(unregister);
  const connected = signInToPlayStation(viewer, () => true, () => navigation.push("restore-focus"),
    () => navigation.push("dismiss-account-dialog"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(browserBounds.at(-1), [21, 48, 812, 428]);
  // The host can still be scaling during the initial route transition.
  bounds = { x: 0, y: 40, width: 854, height: 450 };
  events.get("finished-request")?.("https://my.account.sony.com/");
  assert.deepEqual(browserBounds.at(-1), [0, 40, 854, 450]);
  const callback = "com.scee.psxandroid.scecompcall://redirect?code=one-time&state=current";
  const repeated = events.get("start-request");
  assert.ok(repeated);
  events.get("blocked-request")?.(callback);
  repeated(callback);
  assert.equal(await connected, "ok");
  assert.deepEqual(exchanges, [[viewer, "current", "one-time"]]);
  assert.equal(events.size, 0);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(navigation.splice(0), ["dismiss-account-dialog", "open-full-screen", "hide-qam", "back", "reopen-qam", "restore-focus"]);

  const cancelled = signInToPlayStation(viewer, () => true);
  await new Promise(resolve => setImmediate(resolve));
  onCancel?.();
  assert.equal(await cancelled, "cancelled");
  assert.deepEqual(cancellations, [[viewer, "current"]]);
  assert.equal(destroyCount, 2);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(navigation.splice(0), ["open-full-screen", "hide-qam", "back", "reopen-qam"]);

  const nativeBack = signInToPlayStation(viewer, () => true);
  await new Promise(resolve => setImmediate(resolve));
  cleanup();
  assert.equal(await nativeBack, "cancelled");
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(navigation, ["open-full-screen", "hide-qam", "reopen-qam"]);
  assert.equal(destroyCount, 3);
});

test("PSN keeps cached progress across restart, expiry and offline startup", async () => {
  const { psn, load, exchange, storage, diagnostics } = setup();
  const code = "one-use-authorization-code";
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "state", code), "ok");
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, anotherViewer), undefined);
  exchange.backend = () => ({ status: "reconnect" });
  const restarted = load();
  assert.equal(restarted.readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 1);
  assert.equal((await restarted.loadPsnRunningProjection(shortcut.appId, viewer)).model.nAchieved, 1);
  assert.equal(restarted.psnNeedsReconnect(viewer), true);
  assert.equal(Array.from(storage.values()).some(value => value.includes(code)), false);
  assert.equal(JSON.stringify(diagnostics).includes(code), false);

  exchange.backend = payload => payload.action === "finish-sign-in" ? { status: "ok", account } : { status: "unavailable" };
  assert.equal(await restarted.finishPsnBrowserSignIn(viewer, "state", code), "ok");
  assert.equal(restarted.psnNeedsReconnect(viewer), false);
  assert.equal((await restarted.loadPsnRunningProjection(shortcut.appId, viewer)).model.nAchieved, 1);
  restarted.retryPsnOnReconnect();
  let recovered = 0;
  const updated = { ...data, earned: data.earned.map(row => row.trophyId === 2 ? { ...row, earned: true } : row) };
  assert.equal(restarted.projectPsnTrophies(updated, title).model.nAchieved, 2);
  exchange.backend = () => { recovered++; return { status: "ok", data: updated }; };
  const projection = await restarted.loadPsnRunningProjection(shortcut.appId, viewer);
  assert.equal(recovered, 1, "an unavailable result must not throttle reconnect");
  assert.equal(projection.model.nAchieved, 2);
  assert.equal(load().readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 2);
});

test("switching PSN accounts or unlinking discards in-flight responses from a previous scope", async () => {
  const { psn, exchange } = setup();
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "first", "old-code"), "ok");
  let finish: (value: unknown) => void = () => undefined;
  exchange.backend = payload => payload.action === "finish-sign-in"
    ? { status: "ok", account: { id: "4567", onlineId: "Player2" } }
    : new Promise(resolve => { finish = resolve; });
  const pending = psn.savePsnBinding(shortcut, title, () => true);
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "second", "new-code"), "ok");
  finish({ status: "ok", data });
  assert.equal(await pending, "save-failed");
  assert.equal(psn.readPsnBinding(shortcut.appId, viewer), undefined);
  exchange.backend = () => ({ status: "ok", data });
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.removePsnBinding(shortcut), true);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, viewer), undefined);
});
