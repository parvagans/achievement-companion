import assert from "node:assert/strict";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../src/platform/decky/decky-native-steam-achievement-conversion";
import test, { type TestContext } from "node:test";
import { createElement, forwardRef, type HTMLAttributes } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import { listRevealableNativeAchievements, readNativeHiddenAchievementDetails } from "../src/platform/decky/decky-native-hidden-achievement-data";
import {
  loadDeckyXeniaNativeProjection, xeniaNativeAchievementQueryAdapter,
} from "../src/platform/decky/providers/xenia/native-projection";
import {
  clearDeckyXeniaLibraryProjection, isDeckyXeniaShortcutCandidate, loadDeckyXeniaLibraryProjection,
  readDeckyXeniaLibraryProjection, readDeckyXeniaLibrarySnapshot,
} from "../src/platform/decky/providers/xenia/library-projection";
import { loadLocalComponent } from "./helpers/render-decky-component";

const APP_ID = 3_400_000_042;
const VIEWER = "76561198000000000";
const TITLE_ID = "58410ABC";
const ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9R5XkAAAAASUVORK5CYII=";
const achievement = {
  id: 0, title: "Earned achievement", description: "Completed a challenge.", gamerscore: 10,
  hidden: false, unlocked: true, unlockedAt: 1_746_336_000, iconUrl: ICON,
};

function ready(achievements: readonly unknown[], titleId = TITLE_ID) {
  return { status: "ready", title: "Fixture Xbox 360 game", titleId, achievements };
}

function mockResponse(context: TestContext, reply: () => unknown) {
  const calls: unknown[][] = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, ...args: unknown[]): Promise<T> => {
    calls.push([method, ...args]);
    return await reply() as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  return calls;
}

function waitForProjection(): Promise<void> {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

test("verified Xenia progress uses namespaced Steam rows and keeps locked secret details private", async (context) => {
  const calls = mockResponse(context, () => ready([
    achievement,
    { ...achievement, id: 1, title: "Secret Achievement", description: "", hidden: true, unlocked: false,
      hiddenDetails: { title: "Secret title", description: "Secret task" } },
    { ...achievement, id: 2, title: "Locked achievement", unlocked: false },
    { ...achievement, id: 0xffff_ffff, title: "Revealed title", hidden: true },
  ]));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.ok(projection);
  assert.deepEqual(calls, [["get_xenia_shortcut_achievements", { appid: String(APP_ID), steamId64: VIEWER }]]);
  const { model, titleId } = projection;
  assert.equal(titleId, TITLE_ID);
  assert.deepEqual(projection.gamerscore, { earned: 20, total: 40 });
  assert.equal(model.nTotal, 4);
  assert.equal(model.nAchieved, 2);
  const [earned, revealed] = model.vecHighlight;
  const [secret, locked] = model.vecUnachieved;
  assert.ok(earned && revealed && secret && locked);
  assert.equal(earned.strImage, ICON);
  assert.match(locked.strImage, /^data:image\/svg\+xml,/u);
  const lockedSvg = decodeURIComponent(locked.strImage.slice("data:image/svg+xml,".length));
  assert.ok(lockedSvg.includes(ICON));
  assert.match(lockedSvg, /<feColorMatrix type="saturate" values="0"\/>/u);
  assert.equal(earned.strDescription, "10 Gamerscore · Completed a challenge.");
  assert.deepEqual(earned.xeniaScore, { gamerscore: 10, description: "Completed a challenge." });
  assert.equal(earned.rtUnlocked, 1_746_336_000);
  assert.equal(earned.strID, `xenia:${TITLE_ID}:0`);
  assert.equal(secret.strName, "Hidden Achievement");
  assert.equal(secret.strDescription, "");
  assert.equal(secret.xeniaScore, undefined);
  assert.equal(secret.strImage, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(secret.rtUnlocked, 0);
  assert.deepEqual(listRevealableNativeAchievements(model), [secret]);
  assert.deepEqual(readNativeHiddenAchievementDetails(secret), { title: "Secret title", description: "Secret task", artwork: locked.strImage });
  assert.equal(readNativeHiddenAchievementDetails(revealed), undefined);
  assert.equal(xeniaNativeAchievementQueryAdapter.achievedIcon(revealed), ICON);
  assert.equal(xeniaNativeAchievementQueryAdapter.unachievedIcon(revealed), NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(xeniaNativeAchievementQueryAdapter.key(revealed), 0x1_0000_0000);
  const queries = buildAchievementQueries(APP_ID, VIEWER, model, [], xeniaNativeAchievementQueryAdapter);
  assert.doesNotMatch(JSON.stringify({ model, queries }), /Secret title|Secret task|hiddenDetails/);
  assert.deepEqual(queries?.map((entry) => entry.queryKey[2]), ["schema", "schema_v2", "user_achievements"]);
  const schema = queries?.[0]?.value as { groups: readonly { achievements: readonly {
    api_name: string; icon_achieved: string; icon_unachieved: string;
  }[] }[] };
  const icons = schema.groups[0]?.achievements;
  assert.equal(icons?.find((row) => row.api_name === locked.strID)?.icon_unachieved, locked.strImage);
  assert.equal(icons?.find((row) => row.api_name === earned.strID)?.icon_achieved, ICON);
  assert.equal(icons?.find((row) => row.api_name === secret.strID)?.icon_unachieved, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
});

test("full local Gamerscore does not complete a game with a locked 0 G achievement", async (context) => {
  mockResponse(context, () => ready([
    { ...achievement, gamerscore: 620 },
    { ...achievement, id: 1, gamerscore: 680 },
    { ...achievement, id: 2, gamerscore: 0, unlocked: false },
  ]));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.ok(projection);
  assert.deepEqual(projection.gamerscore, { earned: 1300, total: 1300 });
  assert.equal(projection.model.nAchieved, 2);
  assert.equal(projection.model.nTotal, 3);
});

test("Xenia publishes large artwork sets up to its bounded response budget", async (context) => {
  const pngHeader = Buffer.from(ICON.split(",")[1] ?? "", "base64");
  const payload = Buffer.alloc(11_262);
  pngHeader.copy(payload);
  const iconUrl = `data:image/png;base64,${payload.toString("base64")}`;
  let count = 49;
  mockResponse(context, () => ready(Array.from({ length: count }, (_, id) => ({ ...achievement, id, iconUrl }))));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.equal(projection?.model.vecHighlight.length, 49);
  assert.ok(projection?.model.vecHighlight.every(row => row.strImage === iconUrl));

  count = 100;
  assert.equal((await loadDeckyXeniaNativeProjection(APP_ID, VIEWER))?.model.vecHighlight.length, 100);

  count = 187;
  assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, VIEWER), undefined);
});

test("Xenia rejects unverified or malformed snapshots before native publication", async (context) => {
  let response: unknown = { status: "unmatched" };
  const calls = mockResponse(context, () => response);
  assert.equal(await loadDeckyXeniaNativeProjection(620, VIEWER), undefined);
  assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, "0"), undefined);
  assert.deepEqual(calls, []);
  for (const invalid of [response, ready([], TITLE_ID), ready([achievement], "58410abc"),
    ready([achievement, achievement]), ready([{ ...achievement, id: 0x1_0000_0000 }]),
    ready([{ ...achievement, gamerscore: -1 }]), ready([{ ...achievement, hidden: "false" }]),
    ready([{ ...achievement, iconUrl: "https://example.invalid/icon.png" }])]) {
    response = invalid;
    assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, VIEWER), undefined);
  }
});

test("a verified Xenia snapshot is reused on the native visit without another backend read", async (context) => {
  const calls = mockResponse(context, () => ready([achievement]));
  context.after(clearDeckyXeniaLibraryProjection);
  const prepared = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER, undefined, TITLE_ID);
  assert.ok(prepared);
  assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, VIEWER, undefined, "58410DED"), undefined);

  let isCurrent = true;
  const scope = { appId: APP_ID, identity: "shortcut signature", viewer: VIEWER, isCurrent: () => isCurrent };
  loadDeckyXeniaLibraryProjection(scope, () => assert.fail("departed visit published"), prepared);
  assert.equal(readDeckyXeniaLibraryProjection(APP_ID), prepared);
  isCurrent = false;
  await Promise.resolve();
  assert.equal(readDeckyXeniaLibraryProjection(APP_ID), undefined);

  isCurrent = true;
  const published: unknown[] = [];
  loadDeckyXeniaLibraryProjection({ ...scope, identity: "new visit signature" }, model => published.push(model), prepared);
  assert.equal(readDeckyXeniaLibraryProjection(APP_ID), prepared);
  assert.deepEqual(published, []);
  await Promise.resolve();
  assert.deepEqual(published, [prepared]);
  assert.deepEqual(calls, [TITLE_ID, "58410DED"].map(expectedTitleId => ["get_xenia_shortcut_achievements", {
    appid: String(APP_ID), steamId64: VIEWER, expectedTitleId,
  }]));
});

test("the Xenia badge opens the matching native list only while its verified library visit is current", async (context) => {
  const script = '"/run/media/deck/SD Card/Emulation/tools/launchers/xenia.sh"';
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: script }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/bash", strShortcutLaunchOptions: `${script} game.iso` }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/bash", strShortcutLaunchOptions: `-c ${script}` }), false);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/home/deck/apps/xenia-custom.sh" }), false);
  const portable = '"/home/deck/Apps/Another Xenia/xenia_canary.exe"';
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: portable }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/home/deck/Apps/xenia-canary" }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/wine64", strShortcutLaunchOptions: `${portable} game.iso` }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/home/deck/Proton/proton", strShortcutLaunchOptions: `run ${portable} game.iso` }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/wine64", strShortcutLaunchOptions: '"/home/deck/other.exe" game.iso' }), false);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/bash", strShortcutLaunchOptions: `-c ${portable}` }), false);

  let settleOld: (value: unknown) => void = () => assert.fail("old request did not start");
  let response: unknown = new Promise((resolve) => { settleOld = resolve; });
  mockResponse(context, () => response);
  context.after(clearDeckyXeniaLibraryProjection);
  let previousCurrent = true;
  const visits = { appId: APP_ID, identity: "shortcut signature", viewer: VIEWER };
  loadDeckyXeniaLibraryProjection({ ...visits, isCurrent: () => previousCurrent }, () => assert.fail("old owner published"));
  assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), "pending");
  previousCurrent = false;
  assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), undefined);
  response = ready([achievement]);
  const current = { ...visits, viewer: "76561198000000001", isCurrent: () => true };
  loadDeckyXeniaLibraryProjection(current, () => undefined);
  settleOld(ready([achievement], "58410DED"));
  await waitForProjection();
  const projection = readDeckyXeniaLibraryProjection(APP_ID);
  assert.ok(projection);
  assert.equal(projection.titleId, TITLE_ID);

  const routes: string[] = [];
  const restored: unknown[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/library-badge.ts", {
    "@decky/ui": { Navigation: { Navigate: (route: string) => routes.push(route) } },
    "./library-projection": { readDeckyXeniaLibraryProjection },
    "../../decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: (element: unknown) => restored.push(element) },
  });
  const completed = exports.resolveDeckyXeniaLibraryBadgePresentation(projection);
  assert.equal(completed.provider, "xenia");
  assert.equal(completed.statusLabel, "COMPLETE");
  const inProgress = exports.resolveDeckyXeniaLibraryBadgePresentation({ ...projection, model: { ...projection.model, nAchieved: 0 } });
  assert.equal(inProgress.statusLabel, "IN PROGRESS");
  assert.equal(inProgress.countLabel, "0 / 1");

  const route = `/library/app/${APP_ID}/achievements/my/individual`;
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID + 1)), undefined);
  const badge = {};
  const score = {};
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID)), route);
  exports.restoreDeckyXeniaLibraryBadgeFocus(String(APP_ID), score, "gamerscore");
  exports.restoreDeckyXeniaLibraryBadgeFocus(String(APP_ID), badge);
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID), "gamerscore"), route);
  exports.restoreDeckyXeniaLibraryBadgeFocus(String(APP_ID), badge);
  exports.restoreDeckyXeniaLibraryBadgeFocus(String(APP_ID), score, "gamerscore");
  exports.restoreDeckyXeniaLibraryBadgeFocus(String(APP_ID), score, "gamerscore");
  assert.deepEqual(restored, [badge, score]);
  clearDeckyXeniaLibraryProjection();
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID)), undefined);
  assert.deepEqual(routes, [route, route]);
});

test("Xenia’s library state keeps actionable setup reasons without publishing progress", async (context) => {
  let response: unknown;
  mockResponse(context, () => response);
  context.after(clearDeckyXeniaLibraryProjection);
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/library-badge.ts", {
    "@decky/ui": { Navigation: {} },
    react: {
      useCallback: (callback: () => unknown) => callback,
      useMemo: (factory: () => unknown) => factory(),
      useSyncExternalStore: (_subscribe: unknown, read: () => unknown) => read(),
    },
    "./library-projection": { readDeckyXeniaLibrarySnapshot },
    "../../decky-steam-gamepad-focus": {},
  });
  for (const reason of ["needs-profile", "needs-initialization", "unmatched-media"]) {
    response = { status: "unavailable", reason };
    loadDeckyXeniaLibraryProjection({ appId: APP_ID, identity: reason, viewer: VIEWER, isCurrent: () => true },
      () => assert.fail("setup status published achievements"));
    await waitForProjection();
    assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), reason === "unmatched-media" ? "unavailable" : reason);
    const abovePlay = renderToStaticMarkup(exports.renderXeniaSetupNotice(APP_ID));
    assert.equal(renderToStaticMarkup(exports.renderXeniaSetupNotice(APP_ID + 1)), "");
    if (reason === "unmatched-media") assert.equal(abovePlay, "");
    else {
      assert.match(abovePlay, /role="status"/u);
      assert.match(abovePlay, reason === "needs-profile" ? /Select a Xenia profile/u : /Launch once in Xenia/u);
      assert.doesNotMatch(abovePlay, /tabindex|role="button"/u);
    }
  }
});

test("the Xenia Gamerscore card displays the verified score and exposes native activation only in a safe slot", () => {
  let visible = true;
  let placement: { left: number; top: number } | undefined = { left: 18, top: 68 };
  let progress: number | undefined;
  let activations = 0;
  const control = { current: undefined as { onActivate: () => void; tabIndex: number } | undefined };
  const Focusable = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & {
    readonly onActivate: () => void;
    readonly tabIndex: number;
  }>((props, ref) => {
    control.current = props;
    const { onActivate: _, ...rest } = props;
    return createElement("div", { ...rest, ref });
  });
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/gamerscore-card.tsx", {
    "@decky/ui": { Focusable, ProgressBar: ({ nProgress }: { nProgress: number }) => { progress = nProgress; return null; } },
    "../../decky-native-badge-companion-placement": {
      useNativeBadgeCompanionPlacement: () => ({ cardRef: { current: null }, placement }),
    },
    "../../decky-native-game-page-visibility": { useNativeGamePageSurfaceVisible: () => visible },
  });
  const render = (earned: number, total: number) => renderToStaticMarkup(createElement(exports.DeckyXeniaGamerscoreCard, {
    appId: String(APP_ID), badge: {}, score: { earned, total }, onActivate: () => { activations += 1; },
  }));

  assert.match(render(10, 1000), /aria-label="Gamerscore 10 \/ 1,000 G\. View My Achievements"/u);
  assert.equal(progress, 1);
  assert.equal(control.current?.tabIndex, 0);
  control.current?.onActivate();
  assert.equal(activations, 1);

  placement = undefined;
  assert.match(render(0, 1000), /visibility:hidden/u);
  assert.equal(control.current?.tabIndex, -1);
  progress = undefined;
  assert.match(render(0, 0), /aria-label="Gamerscore 0 G\. View My Achievements"/u);
  assert.equal(progress, undefined);
  visible = false;
  assert.equal(render(10, 1000), "");
});


test("the Xbox 360 view keeps verified Gamerscore, localized latest unlock, and the native fallback in both layouts", async (context) => {
  let saved: string | undefined;
  let changeStyle: ((enabled: boolean) => void) | undefined;
  const { exports: preference } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: () => saved,
      writeDeckyStorageTextPreservingExisting: (_key: string, value: string) => { saved = value; return true; },
    },
  });
  const { exports: dates } = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  });
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/achievements-style.tsx", {
    "../../assets/achievement-badge/xbox-360-gamerscore-logo.png": "xbox-360-gamerscore-logo.png",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": dates,
    "../../decky-native-achievement-jump": {},
    "../../decky-native-console-style-preference": preference,
  });
  const recent = Date.parse("2026-08-31T12:06:00Z") / 1_000;
  mockResponse(context, () => ready([10, 20, 30, 35, 35, 35, 35].map((gamerscore, id) => ({
    ...achievement, id, gamerscore, title: id === 1 ? "Latest Xbox 360 unlock" : `Xbox 360 achievement ${id}`,
    unlocked: id < 3, unlockedAt: id === 1 ? recent : achievement.unlockedAt,
  }))));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.ok(projection);
  assert.deepEqual(projection.gamerscore, { earned: 60, total: 200 });
  const render = (surface: string) => renderToStaticMarkup(createElement(exports.XeniaAchievementsStyle, {
    projection, surface,
    readProjection: () => undefined,
    standardSummary: createElement("div", null, "Standard Gamerscore"),
  }));
  for (const surface of ["library", "overlay"]) {
    const initiallyOn = render(surface);
    assert.match(initiallyOn, /data-ac-native-achievement-hero-anchor="blades"/u);
    assert.match(initiallyOn, /data-ac-native-achievement-hero-actions/u);
    assert.doesNotMatch(initiallyOn, /Standard Gamerscore/u);
  }
  renderToStaticMarkup(exports.renderXeniaBladesToggle((label: string, value: boolean, onChange: (enabled: boolean) => void) => {
    changeStyle = onChange;
    return createElement("button", { role: "switch", "aria-checked": value }, label);
  }));
  changeStyle?.(false);
  assert.equal(saved, "steam");
  for (const surface of ["library", "overlay"]) {
    const off = render(surface);
    assert.match(off, /data-ac-xenia-achievements-style="steam"/u);
    assert.match(off, /Standard Gamerscore/u);
    assert.doesNotMatch(off, /xbox-360-gamerscore-logo|data-ac-native-achievement-hero-anchor/u);
  }
  changeStyle?.(true);
  assert.equal(saved, "blades");

  const renderHero = (layout: string, value = projection) => renderToStaticMarkup(createElement(exports.XeniaBladesHeroContent, {
    layout, host: { title: "Gears of War", pane: {} }, projection: value, readProjection: () => value,
  }));
  for (const layout of ["compact", "expanded"]) {
    const on = renderHero(layout);
    assert.match(on, /data-ac-native-achievement-hero="blades"/u);
    assert.match(on, /<img[^>]*src="xbox-360-gamerscore-logo\.png"[^>]*alt="Xbox 360™"/u);
    assert.match(on, /<strong>60<\/strong><span class="ac-xenia-score-unit"><span>\/ 200<\/span><svg class="ac-xenia-score-symbol"/u);
    assert.match(on, /value="3" max="7"><\/progress><span>42\.9%<\/span>/u);
    assert.doesNotMatch(on, /data-ac-trophy-set|data-ac-playstation-style|Standard Gamerscore/u);
    assert.match(on, /Latest Xbox 360 unlock/u);
    assert.match(on, /<time[^>]*class="ac-native-achievement-unlock-time"[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
  }
  const undated = { ...projection, model: { ...projection.model,
    vecHighlight: projection.model.vecHighlight.map(row => ({ ...row, rtUnlocked: 0 })) } };
  assert.doesNotMatch(renderHero("compact", undated), /ac-native-hero-latest/u);
  changeStyle?.(false);
  assert.equal(saved, "steam");
  const untracked = renderToStaticMarkup(createElement(exports.XeniaAchievementsStyle, {
    projection: undefined, surface: "overlay", readProjection: () => undefined,
    standardSummary: createElement("div", null, "Standard Gamerscore"),
  }));
  assert.match(untracked, /Standard Gamerscore/u);
  assert.doesNotMatch(untracked, /data-ac-native-achievement-hero-anchor/u);
});

test("Blades decorates verified Xbox rows, preserves hidden achievements and restores recycled rows", () => {
  let id = "xenia:1";
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/achievements-style.tsx", {
    "../../assets/achievement-badge/xbox-360-gamerscore-logo.png": "xbox-360-gamerscore-logo.png",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": {},
  });
  let frame: FrameRequestCallback | undefined;
  let notify: () => void = () => {};
  let disconnected = false;
  const badge = {
    dataset: {}, textContent: "", parentNode: null as object | null,
    remove() { this.parentNode = null; },
  };
  const parent = { insertBefore() { badge.parentNode = this; } };
  const text = { nodeType: 3, parentNode: parent, data: "60 Gamerscore · Real description" };
  const card = { get "__reactFiber$test"() { return { memoizedProps: { achievement: { strID: id } } }; },
    dataset: {}, isConnected: true, contains: () => badge.parentNode === parent,
    querySelectorAll: () => [{ childNodes: [text] }] };
  const document = {
    createElement: () => badge,
    defaultView: {
      MutationObserver: class {
        constructor(callback: () => void) { notify = callback; }
        observe() {}
        disconnect() { disconnected = true; }
      },
      requestAnimationFrame: (callback: FrameRequestCallback) => { frame = callback; return 1; },
      cancelAnimationFrame: () => { frame = undefined; },
    },
  };
  const row = { strID: id, bAchieved: true, strDescription: text.data, xeniaScore: { gamerscore: 60, description: "Real description" } };
  const projection = { model: { vecHighlight: [row], vecAchievedHidden: [], vecUnachieved: [
    { ...row, strID: "xenia:2", bHidden: true, bAchieved: false },
    { ...row, strID: "xenia:3", bAchieved: false },
  ] } };
  const dispose = exports.observeXeniaBladesRows({ ownerDocument: document, querySelectorAll: () => [card] }, () => projection);
  frame?.(0);
  assert.deepEqual(card.dataset, { acXeniaBladeRow: "earned" });
  assert.equal(badge.textContent, "60 G");
  assert.equal(text.data, "Real description");
  id = "xenia:2";
  notify();
  frame?.(0);
  assert.deepEqual(card.dataset, {});
  assert.equal(badge.parentNode, null);
  assert.equal(text.data, row.strDescription);
  id = "xenia:3";
  notify();
  frame?.(0);
  assert.deepEqual(card.dataset, { acXeniaBladeRow: "locked" });
  dispose();
  assert.deepEqual(card.dataset, {});
  assert.equal(text.data, row.strDescription);
  assert.equal(disconnected, true);
});
