import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

let modalHtml = "";
const strip = loadLocalComponent("src/platform/decky/ac-steam-hunters-strip.tsx", {
  "./decky-modal-scroll": { DeckyModalScroll: "section" }, "./decky-standard-modal": {
    openDeckyStandardModal({ renderContent }: { renderContent: () => React.ReactElement }) {
      modalHtml = renderToStaticMarkup(renderContent());
    },
  }, "./decky-steam-gamepad-focus": {},
});
let hiddenFor = "";
const { raGameStats, raMedianRows, RaGameSummary } = loadLocalComponent("src/platform/decky/ac-ra-game-summary.tsx", {
  "./decky-native-achievement-global-stats": {
    readLibraryOption: (viewer: string, key: string) => key === "raGameStats" && viewer !== hiddenFor,
    subscribeNativeGlobalStatsPreference: () => () => {},
  },
  "./ac-steam-hunters-strip": strip.exports, "./decky-app-services": {},
}).exports;
const earned = { isUnlocked: true, points: 10, title: "First win", classification: "win-condition",
  metrics: [{ key: "hardcore-unlocked-count", value: "5" }, { key: "unlocked-count", value: "34" }] };
const base = { mode: "hardcore", raGameId: "31", totalPlayers: 100, achievements: [earned,
  { ...earned, isUnlocked: false, classification: "missable", title: "Secret" }] };
const bonus = { ...base, raGameId: "32", totalPlayers: 50, achievements: [{ ...earned, classification: "progression" }] };

test("RA uses the selected mode and each set's own population with an exclusive 10% boundary", () => {
  const result = raGameStats([base, bonus], true);
  assert.deepEqual(result.rows.map(([, value]: string[]) => value), ["20 / 30", "1 / 1", "1", "5%", "1 / 1", "0 / 1"]);
  assert.match(JSON.stringify(result.details), /First win · 5%/u);
  assert.doesNotMatch(JSON.stringify(result), /Secret/u);
  assert.equal(raGameStats([{ ...base, mode: "both" }], true).rows[2][1], "34%");
  for (const result of [raGameStats([base], false), raGameStats([base, { ...bonus, totalPlayers: undefined }], true)]) {
    assert.doesNotMatch(JSON.stringify(result), /%|First win/u);
  }
  const markup = renderToStaticMarkup(createElement(RaGameSummary, { viewer: "current", base, subsets: [{ projection: bonus }], selected: 32 }));
  assert.match(markup, /data-ac-ra-strip=""/u);
  assert.match(markup, /10 \/ 10/u);
  assert.doesNotMatch(markup, /SteamHunters|Secret|20 \/ 30/u);
});

test("RA stats use the opening console palette and expose every detail to the controller", () => {
  renderToStaticMarkup(createElement(RaGameSummary, { viewer: "current", base }));
  const opener = strip.controls.at(-1);
  opener.attach({ closest: () => ({ getAttribute: (name: string) => name === "data-ac-game-page-style" ? "snes" : null }) });
  const start = strip.controls.length;
  opener.onClick();
  const rows = strip.controls.slice(start);
  assert.match(modalHtml, /data-ac-stats-style="snes"/u);
  assert.match(modalHtml, /First win/u);
  assert.ok(rows.length >= 5);
  assert.ok(rows.every(row => row.focusable && row.tabIndex === 0 && row.role === "group"));
  assert.equal(rows[0].preferredFocus, true);
  assert.equal(rows.filter(row => row.preferredFocus).length, 1);
});

test("RA medians keep Hardcore mastery separate from Casual completion and exclude small samples", () => {
  const times = { medianMasterySeconds: 7200, masteredSamples: 5, medianCompletionSeconds: 3600, completedSamples: 9,
    medianBeatSeconds: 1800, beatenHardcoreSamples: 4, medianBeatSoftcoreSeconds: 900, beatenSamples: 6 };
  const values = (mode: string) => raMedianRows(times, mode).map(([, value]: string[]) => value);
  assert.deepEqual(values("hardcore"), ["2h"]);
  assert.deepEqual(values("softcore"), ["1h", "15m"]);
  assert.deepEqual(values("both"), ["2h", "1h", "15m"]);
  const markup = renderToStaticMarkup(createElement(RaGameSummary, { viewer: "current", base: { ...base, communityStats: times },
    subsets: [{ projection: bonus }] }));
  assert.doesNotMatch(markup, /Median 100%/u);
});

test("RA stats can be disabled for one viewer across Community and both achievements views", () => {
  hiddenFor = "disabled";
  for (const community of [true, false]) {
    const render = (viewer: string) => renderToStaticMarkup(createElement(RaGameSummary, { base, viewer, community }));
    assert.equal(render("disabled"), "");
    assert.match(render("other"), /data-ac-ra-strip=/u);
  }
  hiddenFor = "";
});

test("Community bridges the tab, RA stats and mode buttons in both directions", () => {
  const moved: unknown[] = [];
  const { connectLibraryRows } = loadLocalComponent("src/platform/decky/decky-library-row-navigation.ts", {
    "./decky-scroll-viewport": {},
    "./decky-library-focus": { moveLibraryFocus: (_event: unknown, element: unknown) => moved.push(element) },
  }).exports;
  const control = (attribute: string) => ({
    getBoundingClientRect: () => ({ top: 0, width: 800, height: 36 }),
    getAttribute: () => "panel", hasAttribute: (name: string) => name === attribute,
    ownerDocument: {}, closest(selector: string): unknown { return selector === ".Focusable" ? this : null; },
  });
  const tab = control("tab"), banner = control("data-ac-ra-strip"), mode = control("data-achievement-companion-native-community-mode");
  let handle: (event: unknown) => void;
  const root = { querySelector: () => tab, addEventListener: (_: string, handler: typeof handle) => { handle = handler; } };
  const pane = { id: "panel", scrollTop: 140, contains: () => true,
    querySelector: (selector: string) => selector.includes("data-ac-ra-strip") ? banner : mode };
  connectLibraryRows(root, pane, "Community");
  const press = (target: unknown, button: number) => handle({ target, detail: { button }, preventDefault() {}, stopPropagation() {} });
  press(tab, 10);
  press(banner, 10);
  press(mode, 9);
  press(banner, 9);
  assert.deepEqual(moved, [banner, mode, banner, tab]);
  assert.equal(pane.scrollTop, 0);
});
