import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { steamHuntersPersonalRows } from "../src/platform/decky/decky-steam-hunters-presentation";

const viewer = "76561198000000000";

const game = {
  app: { appId: 620, achievementCount: 3, tags: [] }, groups: [],
  achievements: [
    { apiName: "A", points: 240, localPercentage: 10, obtainability: "obtainable" },
    { apiName: "B", points: 1100, localPercentage: 4.5, obtainability: "obtainable" },
    { apiName: "C", points: 160, localPercentage: 1, obtainability: "obtainable" },
  ],
} as const;
const own = { result: 1, data: { rgAchievements: [
  { strID: "B", bAchieved: true }, { strID: "C", bAchieved: false }, { strID: "A", bAchieved: true },
] } };

async function profileSummary({ enabled = true, allowed = true, status = "success", data }: {
  enabled?: boolean; allowed?: boolean; status?: string; data?: unknown;
}) {
  const calls: string[] = [];
  let openSite: (() => void) | undefined;
  let result: unknown;
  let runEffects = true;
  let details = "";
  const strip = loadLocalComponent("src/platform/decky/ac-steam-hunters-strip.tsx", {
    "./decky-modal-scroll": { DeckyModalScroll: "section" },
    "./decky-steam-gamepad-focus": {},
    "./decky-standard-modal": {
      openDeckyStandardModal({ renderContent }: { renderContent: (close: () => void) => React.ReactElement }) {
        details = renderToStaticMarkup(renderContent(() => calls.push("close")));
      },
    },
  });
  const { exports } = loadLocalComponent("src/platform/decky/decky-steam-hunters-summary.tsx", {
    "./ac-steam-hunters-strip": strip.exports,
    "@decky/ui": {
      DialogButton: ({ onClick, children }: { onClick: () => void; children: string }) => {
        openSite = onClick;
        return React.createElement("button", {}, children);
      },
      Navigation: { NavigateToExternalWeb: (url: string) => calls.push(url) },
    },
    react: {
      ...React,
      useState: (initial: unknown) => [result === undefined ? initial : result, (value: unknown) => { result = value; }],
      useEffect: (effect: () => void) => { if (runEffects) effect(); },
    },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "./decky-settings": { useDeckySettings: () => ({ steamHuntersPersonalDataEnabled: allowed }) },
    "./decky-native-achievement-global-stats": {
      subscribeNativeGlobalStatsPreference: () => () => {},
      readLibraryOption: (_viewer: string, option: string) => option === "steamHuntersProfile" && enabled,
    },
    "./decky-app-services": {
      loadDeckySteamHuntersGameData: async (id: number) => { calls.push("game:" + id); return game; },
      loadDeckySteamHuntersApp: () => { calls.push("unexpected game request"); },
      loadDeckySteamHuntersProfileState: async (id: string) => {
        calls.push(id);
        return { status, data };
      },
    },
  });
  const render = () => renderToStaticMarkup(React.createElement(exports.SteamHuntersSummary, { appId: 620, viewer }));
  assert.equal(render(), "", "no message before the lookup finishes");
  await new Promise(resolve => setImmediate(resolve));
  runEffects = false;
  const row = render();
  if (row) {
    assert.equal(row.match(/data-ac-hunters-strip=/gu)?.length, 1);
    strip.controls.at(-1).onClick();
  }
  if (openSite) openSite();
  return { calls, html: details };
}

test("a missing profile offers a sync path only after a successful lookup", async () => {
  const missing = await profileSummary({});
  assert.deepEqual(missing.calls, [viewer, "close", "https://steamhunters.com/"]);
  assert.match(missing.html, /<button>steamhunters\.com<\/button>/u);
  assert.match(missing.html, /Plugin Settings → Theme/u);
  assert.doesNotMatch(missing.html, /\{\w+\}/u);
  assert.equal((await profileSummary({ status: "error" })).html, "");
  assert.equal((await profileSummary({ data: { steamId: "other", points: 200 } })).html, "");
  for (const options of [{ enabled: false }, { allowed: false }]) {
    assert.deepEqual(await profileSummary(options), { calls: [], html: "" });
  }
});

test("personal statistics are for this Steam game only, even when community stats are off", async t => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "SteamClient");
  t.after(() => prior ? Object.defineProperty(globalThis, "SteamClient", prior) : Reflect.deleteProperty(globalThis, "SteamClient"));
  Object.defineProperty(globalThis, "SteamClient", { configurable: true, value: {
    Apps: { GetMyAchievementsForApp: async (id: string) => id === "620" ? own : undefined },
  } });
  const { calls, html } = await profileSummary({data: { steamId: viewer, points: 1456, globalPointsRank: 42, completedGames: 5 }});
  assert.deepEqual(calls, [viewer, "game:620"]);
  assert.match(html, /Your SteamHunters progress/u);
  assert.match(html, /1,340 \/ 1,500/u);
  assert.match(html, /4.5%/u);
  assert.doesNotMatch(html, /#42|1,456|steamhunters\.com/u);
});

test("personal progress uses exact API IDs, excludes locked rows and localizes the result", () => {
  const values = (locale: "de" | "en" | "pl" | "ru" | "es") => steamHuntersPersonalRows(game, own, locale).map(([,value]) => value);
  assert.deepEqual(values("en"), ["1,340 / 1,500", "1", "4.5%"]);
  for (const locale of ["de", "pl", "ru", "es"] as const) assert.match(values(locale)[2]!, /4,5/u);
  for (const response of [undefined, { ...own, result: 2 }, ...[
    own.data.rgAchievements.slice(1), own.data.rgAchievements.map(row => ({ ...row, strID: "A" })),
    own.data.rgAchievements.map(row => ({ ...row, strID: row.strID.toLowerCase() })),
  ].map(rgAchievements => ({result: 1, data: {rgAchievements}}))]) {
    assert.deepEqual(steamHuntersPersonalRows(game, response), []);
  }
  assert.deepEqual(steamHuntersPersonalRows({ ...game, achievementsAvailable: false }, own), []);
  const locked = {result: 1, data: {rgAchievements: own.data.rgAchievements.map(row => ({...row, bAchieved: false}))}};
  assert.deepEqual(steamHuntersPersonalRows(game, locked, "en"), [["Points", "0 / 1,500"]]);
  const missing = { ...game, achievements: game.achievements.map(({localPercentage, ...rest}) => rest) };
  assert.deepEqual(steamHuntersPersonalRows(missing, own, "en"), [["Points", "1,340 / 1,500"]]);
});

test("the estimate belongs to game stats and only reads the current viewer's Steam game", t => {
  let id = 620, unlocked = 5, active = viewer, enabled = true;
  const stores = {
    appStore: { GetAppOverviewByAppID: () => ({ appid: id, minutes_playtime_forever: 300 }) },
    appDetailsStore: { GetAchievements: () => ({ nAchieved: unlocked, nTotal: 10 }) },
  };
  for (const [key, value] of Object.entries(stores)) {
    const prior = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => prior ? Object.defineProperty(globalThis, key, prior) : Reflect.deleteProperty(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  const { exports } = loadLocalComponent("src/platform/decky/decky-steam-hunters-summary.tsx", {
    "./ac-steam-hunters-strip": loadLocalComponent("src/platform/decky/ac-steam-hunters-strip.tsx", {
      "./decky-modal-scroll": {}, "./decky-standard-modal": {}, "./decky-steam-gamepad-focus": {},
    }).exports,
    react: { ...React, useState: () => [{ appId: 620, achievementCount: 10, medianCompletionTime: 600, tags: [] }] },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => active },
    "./decky-settings": { useDeckySettings: () => ({ steamHuntersPersonalDataEnabled: false }) },
    "./decky-native-achievement-global-stats": {
      subscribeNativeGlobalStatsPreference: () => () => {},
      readLibraryOption: (_viewer: string, key: string) => enabled && key === "steamHunters",
    },
  });
  const render = () => renderToStaticMarkup(React.createElement(exports.SteamHuntersSummary, { appId: 620, viewer }));
  const summary = render();
  assert.equal(summary.match(/data-ac-hunters-strip=/gu)?.length, 1);
  assert.match(summary, /To 100%.*≈ 5h/u);
  assert.equal(exports.readSteamGameMinutes(620, viewer, 275), 300);
  assert.equal(exports.readSteamGameMinutes(620, viewer, 320), 320);
  assert.equal(exports.readSteamGameMinutes(620, "another", 275), 275);
  assert.equal(exports.readSteamGameMinutes(621, viewer, 275), 275);
  unlocked = 10;
  assert.doesNotMatch(render(), /To 100%/u);
  unlocked = 5;
  id = 621;
  assert.doesNotMatch(render(), /To 100%/u);
  id = 620;
  active = "another";
  assert.doesNotMatch(render(), /To 100%/u);
  active = viewer;
  enabled = false;
  assert.equal(render(), "");
});

test("a tab can reuse a Steam progress read, scoped to the viewer", async () => {
  const { createSteamProgressReader } = await import("../src/platform/decky/decky-steam-library-achievements");
  const original = ["SteamClient", "friendStore"].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  let current = viewer, calls = 0;
  try {
    Object.defineProperty(globalThis, "friendStore", { configurable: true, value: {
      currentUserSteamID: { ConvertTo64BitString: () => current },
    } });
    Object.defineProperty(globalThis, "SteamClient", { configurable: true, value: {
      Apps: { GetMyAchievementsForApp: async () => { calls++; return own; } },
    } });
    const read = createSteamProgressReader(620, viewer);
    assert.deepEqual(await Promise.all([read(), read()]), [own, own]);
    assert.equal(await read(), own);
    assert.equal(calls, 1);
    const pending = read();
    current = "76561198000000001";
    assert.equal(await pending, undefined);
    assert.equal(await read(), undefined);
    assert.equal(calls, 1);
    assert.equal(await createSteamProgressReader(620, current)(), own);
    assert.equal(calls, 2);
  } finally {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});

test("Community Up reaches SteamHunters from the first grid row only, then the tab", () => {
  const moved: unknown[] = [];
  const { connectLibraryRows } = loadLocalComponent("src/platform/decky/decky-library-row-navigation.ts", {
    "./decky-scroll-viewport": {},
    "./decky-library-focus": { moveLibraryFocus: (_event: unknown, element: unknown) => moved.push(element) },
  }).exports;
  const control = (banner = false) => ({
    getBoundingClientRect: () => ({ top: 0, width: 800, height: 36 }),
    getAttribute: () => "panel", hasAttribute: (name: string) => banner && name === "data-ac-hunters-strip",
    ownerDocument: {}, closest(selector: string): unknown { return selector === ".Focusable" ? this : null; },
  });
  const tab = control(), strip = control(true);
  const post = (top: number) => ({
    ...control(), closest(selector: string): unknown {
      if (selector === ".Focusable") return this;
      return selector === '[role="gridcell"]' ? { getBoundingClientRect: () => ({ top }), closest: () => control() } : null;
    },
  });
  let handle: (event: unknown) => void;
  const root = { querySelector: () => tab, addEventListener: (_: string, handler: typeof handle) => { handle = handler; } };
  const pane = { id: "panel", scrollTop: 140, contains: () => true, querySelector: () => strip };
  connectLibraryRows(root, pane, "Community");
  const press = (target: unknown, button: number) => handle({ target, detail: { button }, preventDefault() {}, stopPropagation() {} });
  press(post(180), 9);
  assert.equal(moved.length, 0);
  press(post(0), 9);
  assert.equal(pane.scrollTop, 0);
  press(strip, 9);
  press(tab, 10);
  assert.deepEqual(moved, [strip, tab, strip]);
});
