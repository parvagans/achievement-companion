import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { NATIVE_HIDDEN_ACHIEVEMENT_ICON } from "../src/platform/decky/decky-native-steam-achievement-conversion";
import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import test, { type TestContext } from "node:test";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import {
  loadDeckyRpcs3NativeProjection,
  rpcs3NativeAchievementQueryAdapter,
} from "../src/platform/decky/providers/rpcs3/native-projection";

const APP_ID = 3_400_000_042;
const VIEWER = "76561198000000000";
const SET_ID = "NPWR01234_00";
const ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9R5XkAAAAASUVORK5CYII=";
const TIMESTAMP = 1_746_336_000;

const trophy = {
  id: 0, title: "Earned trophy", description: "Completed a challenge.",
  grade: "bronze", unlocked: true, hidden: false, iconUrl: ICON, unlockedAt: TIMESTAMP,
};

function ready(trophies: readonly unknown[], setId = SET_ID) {
  return { status: "ready", title: "Fixture trophy set", setId, trophies };
}

function mockResponse(context: TestContext, reply: () => unknown) {
  const calls: unknown[][] = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, ...args: unknown[]): Promise<T> => {
    calls.push([method, ...args]);
    return reply() as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  return calls;
}

test("RPCS3 projects only local trophies, with a Steam-compatible key for trophy zero", async (context) => {
  const calls = mockResponse(context, () => ready([
    { ...trophy, grade: "platinum" },
    { ...trophy, id: 1, title: "Secret title", description: "Secret task", unlocked: false, hidden: true },
    { ...trophy, id: 2, title: "Earned without a date", grade: "unknown", unlockedAt: undefined },
    { ...trophy, id: 3, title: "Revealed title", hidden: true },
    { ...trophy, id: 4, title: "Visible locked title", unlocked: false },
  ]));
  const projection = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  assert.ok(projection && typeof projection === "object");
  assert.deepEqual(calls, [["get_rpcs3_shortcut_trophies", { appid: String(APP_ID), steamId64: VIEWER }]]);
  assert.equal(projection.setId, SET_ID);
  assert.equal(projection.title, "Fixture trophy set");
  assert.equal(projection.platinumEarned, true);
  assert.equal(projection.model.nTotal, 5);
  assert.equal(projection.model.nAchieved, 3);

  const [platinum, unknownDate, revealed] = projection.model.vecHighlight;
  const [hiddenLocked, visibleLocked] = projection.model.vecUnachieved;
  assert.ok(platinum && unknownDate && revealed && hiddenLocked && visibleLocked);
  assert.deepEqual(projection.model.vecAchievedHidden, []);
  assert.equal(platinum.strID, "rpcs3:NPWR01234_00:0");
  assert.equal(platinum.rtUnlocked, TIMESTAMP);
  assert.equal(platinum.strDescription, "Completed a challenge.");
  assert.equal(platinum.trophyGrade, "platinum");
  assert.equal(platinum.flCurrentProgress, 1);
  assert.equal(unknownDate.rtUnlocked, 0);
  assert.equal(revealed.strName, "Revealed title");
  assert.equal(revealed.strImage, ICON);
  assert.equal(revealed.bHidden, true);
  assert.equal(hiddenLocked.strName, "Hidden Trophy");
  assert.equal(hiddenLocked.strDescription, "");
  assert.equal(hiddenLocked.trophyGrade, undefined);
  assert.equal(unknownDate.trophyGrade, undefined);
  assert.equal(hiddenLocked.strImage, NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(hiddenLocked.bHidden, true);
  assert.equal(hiddenLocked.bAchieved, false);
  assert.equal(hiddenLocked.rtUnlocked, 0);
  assert.equal(visibleLocked.strImage, ICON);
  assert.equal(visibleLocked.flCurrentProgress, 0);
  assert.equal(visibleLocked.rtUnlocked, 0);
  assert.equal(Object.hasOwn(platinum, "flAchieved"), false);

  const adapter = rpcs3NativeAchievementQueryAdapter;
  assert.equal(adapter.key(platinum), 1);
  assert.equal(adapter.key(hiddenLocked), 2);
  assert.equal(adapter.key({ ...platinum, strID: "ra:42" }), undefined);
  assert.equal(adapter.key({ ...platinum, strID: "rpcs3:NPWR01234_00:01" }), undefined);
  assert.equal(adapter.achievedIcon(hiddenLocked), NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(adapter.unachievedIcon(hiddenLocked), NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(adapter.achievedIcon(revealed), ICON);
  assert.equal(adapter.unachievedIcon(revealed), NATIVE_HIDDEN_ACHIEVEMENT_ICON);
  assert.equal(adapter.unachievedIcon(visibleLocked), ICON);
  assert.equal(adapter.includeGlobalPercentages, "when-present");
});

test("RPCS3 sends the verified game serial independently from the trophy set ID", async (context) => {
  const expectedTitleId = "BCUS98174";
  const calls = mockResponse(context, () => ready([trophy]));
  const projection = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER, false, false, expectedTitleId, false);
  assert.ok(projection && typeof projection === "object" && "setId" in projection);
  assert.equal(projection.setId, SET_ID);
  assert.deepEqual(calls, [["get_rpcs3_shortcut_trophies", {
    appid: String(APP_ID), steamId64: VIEWER, expectedTitleId, includeArtwork: false,
  }]]);
});

test("RPCS3 retains separate identities across sets and reports only an explicit Platinum unlock", async (context) => {
  let response = ready([trophy]);
  mockResponse(context, () => response);
  const first = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  assert.ok(first && typeof first === "object");
  assert.equal(first.platinumEarned, false);
  assert.equal(first.model.nAchieved, first.model.nTotal);
  response = ready([{ ...trophy, grade: "platinum", unlocked: false }], "NPWR01234_01");
  const second = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  assert.ok(second && typeof second === "object");
  assert.equal(second.platinumEarned, false);
  assert.equal(first.model.vecHighlight[0]?.strID, "rpcs3:NPWR01234_00:0");
  assert.equal(second.model.vecUnachieved[0]?.strID, "rpcs3:NPWR01234_01:0");
});

test("RPCS3 puts verified collection sets into Steam groups with distinct trophy keys", async (context) => {
  const sets = [
    ready([{ ...trophy, grade: "platinum" }, { ...trophy, id: 1, unlocked: false }]),
    { ...ready([{ ...trophy, unlocked: false }], "NPWR01234_01"), title: "Second game" },
  ];
  let response: unknown = { status: "ready", title: "Fixture collection", sets };
  mockResponse(context, () => response);
  const projection = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  assert.ok(projection && typeof projection === "object");
  assert.equal(projection.model.nTotal, 3);
  assert.equal(projection.model.nAchieved, 1);
  assert.equal(projection.platinumEarned, false);
  assert.equal(projection.queryBase?.nTotal, 2);
  assert.equal(projection.baseTrophySetTitle, "Fixture trophy set");
  assert.deepEqual(projection.querySubsets?.map(({ name, model }) => [name, model.nTotal]), [["Second game", 1]]);
  const entries = buildAchievementQueries(APP_ID, VIEWER, projection.queryBase ?? projection.model,
    projection.querySubsets, rpcs3NativeAchievementQueryAdapter);
  assert.ok(entries);
  const schema = entries.find(({ queryKey }) => queryKey[2] === "schema")?.value as {
    groups: { achievements: { internal_key: number; api_name: string }[] }[];
  };
  assert.deepEqual(schema.groups.map(({ achievements }) => achievements.map(row => [row.internal_key, row.api_name])),
    [[[1, "rpcs3:NPWR01234_00:0"], [2, "rpcs3:NPWR01234_00:1"]], [[1001, "rpcs3:NPWR01234_01:0"]]]);
  response = { status: "ready", title: "Fixture collection", sets: [sets[0], sets[0]] };
  assert.equal(await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER), undefined);
});

test("PS3 hero keeps grade totals and collapsed trophy sets with a localized latest unlock in both layouts", async (context) => {
  const recent = Date.parse("2026-08-31T12:06:00Z") / 1_000;
  mockResponse(context, () => ({ status: "ready", title: "Fixture collection", sets: [
    { ...ready([{ ...trophy, grade: "platinum" }, { ...trophy, id: 1, grade: "silver" }]), title: "First game" },
    { ...ready([{ ...trophy, grade: "platinum", hidden: true, unlocked: false },
      { ...trophy, id: 1, title: "Latest challenge trophy", grade: "unknown", unlockedAt: recent }], "NPWR01234_01"), title: "Second game" },
  ] }));
  const projection = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  assert.ok(projection && typeof projection === "object" && "model" in projection);

  let saved: string | undefined;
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
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-playstation-trophy-banner.tsx", {
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps3-controller.svg": "ps3-controller.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps4-controller.svg": "ps4-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": dates,
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/ps5-controller.svg": "ps5-controller.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports,
  });
  assert.equal(exports.formatPlayStationHeroTitle("ps4", "Bloodborne™ [shadPS4]", "Bloodborne"), "Bloodborne™");
  assert.equal(exports.formatPlayStationHeroTitle("ps3", "Bloodborne [shadPS4]", "Bloodborne"), "Bloodborne [shadPS4]");
  assert.equal(exports.formatPlayStationHeroTitle("ps4", "Bloodborne [shadPS4]", "Bloodborne [shadPS4]"), "Bloodborne [shadPS4]");
  assert.equal(exports.formatPlayStationHeroTitle("ps4", "My shortcut [shadPS4]", "Bloodborne"), "My shortcut [shadPS4]");
  assert.equal(exports.formatPlayStationHeroTitle("ps4", "Bloodborne [PS4]", "Bloodborne"), "Bloodborne [PS4]");
  const render = (surface: string) => renderToStaticMarkup(
    createElement(exports.PlayStationTrophyBanner, { platform: "ps3", projection, surface }));
  const renderHero = (platform: string, layout: string, model = projection.model) => renderToStaticMarkup(
    createElement(exports.PlayStationHeroContent, {
      platform, layout, projection: { ...projection, model },
      host: { title: "Native collection name", artwork: "capsule.png", portrait: false },
    }));
  for (const surface of ["library", "overlay"]) assert.match(render(surface), /data-ac-native-achievement-hero-anchor="ps3"/u);
  for (const layout of ["compact", "expanded"]) {
    const banner = renderHero("ps3", layout);
    assert.match(banner, /aria-label="Trophy Collection"/u);
    assert.match(banner, /Native collection name/u);
    assert.match(banner, /<progress[^>]*value="3" max="4"/u);
    assert.equal((banner.match(/<progress/gu) ?? []).length, 1);
    assert.match(banner, /alt="Silver"[^>]*\/><span>1<\/span>/u);
    assert.match(banner, /alt="Platinum"[^>]*\/><span>1<\/span>/u);
    assert.match(banner, /Grade unknown: 1/u);
    assert.match(banner, /1 \/ 2 complete/u);
    assert.match(banner, /aria-expanded="false"/u);
    assert.doesNotMatch(banner, /Second game/u);
    assert.match(banner, /Latest challenge trophy/u);
    assert.match(banner, /<time[^>]*class="ac-native-achievement-unlock-time"[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
  }
  const withoutDatedTrophy = { ...projection.model,
    vecHighlight: projection.model.vecHighlight.map(row => ({ ...row, rtUnlocked: 0 })), vecAchievedHidden: [] };
  assert.doesNotMatch(renderHero("ps3", "compact", withoutDatedTrophy), /ac-native-hero-latest/u);

  let changeStyle: ((enabled: boolean) => void) | undefined;
  renderToStaticMarkup(exports.renderRpcs3StyleToggle((label: string, value: boolean, onChange: (enabled: boolean) => void) => {
    changeStyle = onChange;
    return createElement("button", { role: "switch", "aria-checked": value }, label);
  }));
  changeStyle?.(false);
  assert.equal(saved, "steam");
  for (const surface of ["library", "overlay"]) assert.equal(render(surface), "");
});

test("PlayStation styles scope the native scroll surface and clean up retained routes", () => {
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-console-achievement-backdrop.ts");
  const body = {};
  const attributes = new Map<string, string>();
  const scrollPane = {
    parentElement: body, overflowY: "auto",
    setAttribute: (attribute: string, value: string) => attributes.set(attribute, value),
    removeAttribute: (attribute: string) => attributes.delete(attribute),
  };
  const wrapper = { parentElement: scrollPane, overflowY: "visible" };
  const document = { body, defaultView: { getComputedStyle: (element: { overflowY: string }) => element } };
  const anchor = { ownerDocument: document, parentElement: wrapper, isConnected: true };
  const marker = "data-ac-console-achievement-page";
  const releasePs3 = exports.attachNativeConsoleAchievementPage(anchor, "ps3");
  assert.equal(attributes.get(marker), "ps3");
  const releasePs4 = exports.attachNativeConsoleAchievementPage({ ...anchor }, "ps4");
  releasePs3();
  assert.equal(attributes.get(marker), "ps4");
  releasePs4();
  assert.equal(attributes.has(marker), false);
  assert.equal(exports.attachNativeConsoleAchievementPage({ ...anchor, parentElement: body }, "ps3"), undefined);
  assert.equal(exports.attachNativeConsoleAchievementPage({ ...anchor, isConnected: false }, "ps2"), undefined);

  const nativeBackdrop = {
    position: "absolute",
    setAttribute: (attribute: string, value: string) => attributes.set(attribute, value),
    removeAttribute: (attribute: string) => attributes.delete(attribute),
  };
  const frame = { matches: () => true, closest: () => null, firstElementChild: nativeBackdrop,
    style: { removeProperty: () => {} },
    setAttribute: scrollPane.setAttribute, removeAttribute: scrollPane.removeAttribute };
  const framedPane = { ...scrollPane, parentElement: {
    parentElement: frame, previousElementSibling: nativeBackdrop,
  } };
  const framedAnchor = { ...anchor, parentElement: framedPane };
  const releaseFrame = exports.attachNativeConsoleAchievementPage(framedAnchor, "ps4");
  assert.equal(attributes.get("data-ac-console-achievement-native-backdrop"), "");
  assert.match(exports.NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, /\[data-ac-console-achievement-native-backdrop\]\s*\{\s*z-index: 0/u);
  releaseFrame();
  assert.equal(attributes.size, 0);

  // The route is translated 13px mid-transition, but its layout starts at 0.
  const root = { getBoundingClientRect: () => ({ top: 0 }) };
  let inset = "";
  let initialize: (() => void) | undefined;
  class AnimatedFrame {
    matches = () => true;
    closest = () => root;
    offsetTop = 0;
    offsetParent = root;
    getBoundingClientRect = () => ({ top: 13 });
    setAttribute = scrollPane.setAttribute;
    removeAttribute = scrollPane.removeAttribute;
    style = {
      getPropertyValue: () => inset,
      setProperty: (_key: string, value: string) => { inset = value; },
      removeProperty: () => { inset = ""; },
    };
  }
  const route = new AnimatedFrame();
  const view = {
    HTMLElement: AnimatedFrame,
    requestAnimationFrame: (cb: () => void) => { initialize = cb; return 1; },
    cancelAnimationFrame: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => "40px" }),
  };
  const pane = { ...scrollPane, parentElement: { parentElement: route } };
  const release = exports.attachNativeConsoleAchievementPage(
    { ...anchor, ownerDocument: { body, defaultView: view } }, "n64", undefined, pane);
  assert.equal(inset, "");
  initialize!();
  assert.equal(inset, "40px");
  release();
  assert.equal(inset, "");
  assert.equal(attributes.size, 0);
});

test("RPCS3 rejects malformed trophy payloads without exposing partial progress", async (context) => {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const paddedIcon = (length: number) =>
    "data:image/png;base64," + Buffer.concat([signature, Buffer.alloc(length - signature.length)]).toString("base64");

  const invalid: Array<[string, unknown]> = [
    ["unmatched", { status: "unmatched" }],
    ["unavailable", { status: "unavailable" }],
    ["empty", ready([])],
    ["path instead of set ID", ready([trophy], "../NPWR01234_00")],
    ["incomplete trophy", ready([trophy, { id: 1 }])],
    ["duplicate ID", ready([trophy, trophy])],
    ["negative ID", ready([{ ...trophy, id: -1 }])],
    ["out of range ID", ready([{ ...trophy, id: 1_000 }])],
    ["invalid title", ready([{ ...trophy, title: "" }])],
    ["overlong title", ready([{ ...trophy, title: "\u{1f3c6}".repeat(257) }])],
    ["overlong description", ready([{ ...trophy, description: "a".repeat(2_049) }])],
    ["invalid grade", ready([{ ...trophy, grade: "diamond" }])],
    ["invalid lock state", ready([{ ...trophy, unlocked: "true" }])],
    ["invalid date", ready([{ ...trophy, unlockedAt: 4_102_444_801 }])],
    ["network image", ready([{ ...trophy, iconUrl: "https://example.invalid/trophy.png" }])],
    ["non-PNG image", ready([{ ...trophy, iconUrl: "data:image/png;base64,aW52YWxpZA==" }])],
    ["malformed base64", ready([{ ...trophy, iconUrl: ICON.replace("AAA", "@AA") }])],
    ["oversized icon", ready([{ ...trophy, iconUrl: paddedIcon(96 * 1_024 + 1) }])],
    ["oversized aggregate", ready(Array.from({ length: 6 }, (_, id) => ({
      ...trophy, id, iconUrl: paddedIcon(96 * 1_024),
    })))],
    ["oversized set", ready(Array.from({ length: 1_001 }, (_, id) => ({ ...trophy, id })))],
  ];
  let response: unknown;
  mockResponse(context, () => response);
  for (const [name, candidate] of invalid) {
    response = candidate;
    assert.equal(await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER), undefined, name);
  }

  response = ready([{ ...trophy, id: 999, title: "\u{1f3c6}".repeat(256), iconUrl: paddedIcon(96 * 1_024) }]);
  const boundary = await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER);
  const lastRow = typeof boundary === "object" ? boundary.model.vecHighlight[0] : undefined;
  assert.ok(lastRow);
  assert.equal(rpcs3NativeAchievementQueryAdapter.key(lastRow), 1_000);
});

test("RPCS3 requires a valid shortcut and account identity and handles an unavailable backend", async (context) => {
  const calls = mockResponse(context, () => { throw new Error("RPCS3 is unavailable"); });
  assert.equal(await loadDeckyRpcs3NativeProjection(0, VIEWER), undefined);
  assert.equal(await loadDeckyRpcs3NativeProjection(0x1_0000_0000, VIEWER), undefined);
  assert.equal(await loadDeckyRpcs3NativeProjection(APP_ID, "0"), undefined);
  assert.deepEqual(calls, []);
  assert.equal(await loadDeckyRpcs3NativeProjection(APP_ID, VIEWER), undefined);
  assert.equal(calls.length, 1);
});
