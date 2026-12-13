import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDeckyCompactParentDestination } from "../src/platform/decky/decky-compact-navigation";
import { loadLocalComponent } from "./helpers/render-decky-component";

const profileId = "a".repeat(64);
const otherProfileId = "b".repeat(64);
const firstViewer = "76561198000000000";
const secondViewer = "76561198000000001";
const game = { titleId: "584108A0", title: "Geometry Wars", earned: 120, total: 200, unlocked: 7, totalAchievements: 12 };
const ready = { status: "ready", profileId, profiles: [{ id: profileId, gamesCount: 1 }], games: [game] };
const iconUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgAB5Sf83AAAAABJRU5ErkJggg==";
const ps3Game = { titleId: "BLUS12345", title: "PS3 game", unlocked: 7, totalAchievements: 12,
  trophyCounts: { platinum: 1, gold: 2, silver: 3, bronze: 1 }, iconUrl };
const ps4Game = { ...ps3Game, titleId: "CUSA12345", title: "PS4 game", totalAchievements: 1024 };

function providerHarness() {
  let viewer = firstViewer;
  type Request = { method: string; payload: unknown; resolve: (value: unknown) => void };
  const requests: Request[] = [];
  const storage = new Map<string, string>();
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/provider-state.ts", {
    react: {
      useEffect() {},
      useSyncExternalStore(_subscribe: unknown, snapshot: () => unknown) { return snapshot(); },
    },
    "../../decky-backend-bridge": {
      callDeckyBackendMethod(method: string, payload: unknown) {
        return new Promise(resolve => requests.push({ method, payload, resolve }));
      },
    },
    "../../decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "../../storage": {
      readDeckyStorageText: (key: string) => storage.get(key),
      writeDeckyStorageTextPreservingExisting(key: string, value: string) {
        storage.set(key, value);
        return true;
      },
    },
  });
  return { provider: exports, requests, storage, setViewer: (active: string) => { viewer = active; } };
}

test("Xenia validates unique local titles and sums earned Gamerscore", () => {
  const { provider } = providerHarness();
  assert.deepEqual(provider.parseXeniaProviderResult(ready), ready);
  assert.deepEqual(provider.getXeniaProviderGamerscore([game, { ...game, earned: 25 }]), { earned: 145, total: 400 });
  for (const invalid of [
    { ...ready, games: [game, game] },
    { ...ready, games: [{ ...game, earned: 201 }] },
    { ...ready, profileId: "Xenia directory" },
  ]) {
    assert.deepEqual(provider.parseXeniaProviderResult(invalid), { status: "unavailable" });
  }
});

test("only verified emulator shortcut IDs can make a game row navigable", () => {
  const { provider } = providerHarness();
  for (const [kind, entry] of [["xenia", game], ["rpcs3", ps3Game], ["shadps4", ps4Game]] as const) {
    for (const shortcutAppId of ["2147483648", "4294967295"]) {
      const linked = { ...ready, games: [{ ...entry, shortcutAppId }] };
      assert.deepEqual(provider.parseLocalEmulatorProviderResult(kind, linked), linked);
    }
    for (const shortcutAppId of [1, 2147483648, "0100000000", "2147483647", "4294967296", "4294967295 "]) {
      assert.deepEqual(provider.parseLocalEmulatorProviderResult(kind, {
        ...ready, games: [{ ...entry, shortcutAppId }],
      }), { ...ready, games: [entry] });
    }
  }
});

test("Xenia accepts a display name and local PNG while rejecting unsupported artwork and name formatting", () => {
  const { provider } = providerHarness();
  const named = { ...ready, profiles: [{ ...ready.profiles[0], name: "Deck Player" }], games: [{ ...game, iconUrl }] };
  assert.deepEqual(provider.parseXeniaProviderResult(named), named);
  assert.deepEqual(provider.parseXeniaProviderResult({
    ...ready, profiles: [{ ...ready.profiles[0], name: "Deck\u202ePlayer" }],
    games: [{ ...game, iconUrl: "file:///home/deck/icon.png" }],
  }), ready);
});

test("Xenia opts in per Steam viewer and ignores results that arrive after disabling", async () => {
  const { provider, requests, storage, setViewer } = providerHarness();
  assert.equal(provider.readDeckyXeniaProviderState().enabled, false);
  provider.setDeckyXeniaProviderEnabled(firstViewer, true);
  assert.equal(requests[0]?.method, "get_xenia_profile_summary");
  assert.deepEqual(requests[0]?.payload, { steamId64: firstViewer });
  requests[0]!.resolve({ status: "choose-profile", profiles: [{ id: profileId }, { id: otherProfileId }] });
  await Promise.resolve();
  provider.selectDeckyXeniaProviderProfile(firstViewer, profileId);
  assert.deepEqual(requests[1]?.payload, { steamId64: firstViewer, profileId });

  setViewer(secondViewer);
  assert.equal(provider.readDeckyXeniaProviderState().enabled, false);
  provider.setDeckyXeniaProviderEnabled(firstViewer, false);
  setViewer(firstViewer);
  assert.equal(provider.readDeckyXeniaProviderState().enabled, true);
  assert.equal(storage.get(`ac-xenia-provider-v1:${firstViewer}`), JSON.stringify({ enabled: true, profileId }));
  provider.setDeckyXeniaProviderEnabled(firstViewer, false);
  requests[1]!.resolve(ready);
  await Promise.resolve();
  const last = provider.readDeckyXeniaProviderState();
  assert.equal(last.enabled, false);
  assert.equal(last.result, undefined);
  assert.equal(last.loading, false);
});

test("Back from any local emulator breakdown stays within the provider menu", () => {
  for (const provider of ["xenia", "rpcs3", "shadps4"] as const) {
    assert.deepEqual(getDeckyCompactParentDestination({ kind: "local-emulator-provider", provider }), { kind: "provider-chooser" });
  }
});

test("Saving an RPCS3 disc match supersedes a pending profile scan", async () => {
  const { provider, requests } = providerHarness();
  const state = () => provider.useDeckyLocalEmulatorProvider("rpcs3", false);
  state().onEnableChange(true);
  provider.refreshDeckyRpcs3ProviderAfterDiscMatch();
  assert.equal(requests.length, 2);
  const updated = { ...ready, games: [{ ...ps3Game, shortcutAppId: "2147483648" }] };
  requests[1]!.resolve(updated);
  await Promise.resolve();
  requests[0]!.resolve({ ...ready, games: [] });
  await Promise.resolve();
  assert.deepEqual(state().result, updated);
});

test("both PlayStation providers read and persist separately with validated trophy data", async () => {
  const { provider, requests, storage } = providerHarness();
  for (const [kind, game] of [["rpcs3", ps3Game], ["shadps4", ps4Game]] as const) {
    const result = { ...ready, games: [game] };
    const state = () => provider.useDeckyLocalEmulatorProvider(kind, false);
    assert.equal(state().enabled, false);
    state().onEnableChange(true);
    const request = requests.shift();
    assert.equal(request?.method, "get_local_trophy_profile_summary");
    assert.deepEqual(request?.payload, { provider: kind, steamId64: firstViewer });
    request?.resolve(result);
    await Promise.resolve();
    assert.deepEqual(state().result, result);
    assert.deepEqual(state().hiddenGames, []);
    assert.equal(state().onHideGame(game.titleId), true);
    assert.deepEqual(state().hiddenGames, [{ titleId: game.titleId, title: game.title }]);
    assert.deepEqual(provider.useDeckyXeniaProvider(false).hiddenGames, []);
    assert.equal(storage.has(`ac-${kind}-provider-v1:${firstViewer}:hidden:${profileId}`), true);

    assert.deepEqual(provider.parseLocalEmulatorProviderResult(kind, {
      ...result, games: [{ ...game, trophyCounts: { ...game.trophyCounts, bronze: 5 } }],
    }), { status: "unavailable" });
    assert.deepEqual(provider.parseLocalEmulatorProviderResult(kind, { ...result, games: [game, game] }),
      { status: "unavailable" });
  }
  assert.equal(provider.useDeckyLocalEmulatorProvider("rpcs3", false).onRestoreGame(ps4Game.titleId), false);
  assert.equal(provider.useDeckyLocalEmulatorProvider("rpcs3", false).onRestoreGame(ps3Game.titleId), true);
  assert.equal(provider.useDeckyLocalEmulatorProvider("shadps4", false).hiddenGames.length, 1);
});

test("emulator views keep totals passive and expose actions only on the correct rows", async () => {
  const rows: Array<Record<string, unknown>> = [];
  const buttons: Array<Record<string, unknown>> = [];
  const hidden: string[] = [];
  const restored: string[] = [];
  const focusRequests: unknown[] = [];
  const scrollRestores: Array<[unknown, number]> = [];
  const dropdowns: Array<{ label: string; options: string[]; formatOption: (id: string) => string; onChange: (id: string) => void }> = [];
  const ignored = { ...game, titleId: "12345678", title: "Hidden title", earned: 40 };
  const hiddenGames = [ignored];
  const state = {
    enabled: true, canEnable: true, hiddenGames,
    result: { ...ready, profiles: [{ id: otherProfileId, name: "Other Player" }, { id: profileId, name: "Deck Player" }],
      games: [{ ...game, iconUrl }, ignored] },
    onHideGame: (titleId: string) => { hidden.push(titleId); return true; },
    onRestoreGame: (titleId: string) => { restored.push(titleId); return true; },
  };
  const moveDirection = () => undefined;
  const Pass = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/provider-views.tsx", {
    react: { useLayoutEffect() {}, useRef: (current: unknown) => ({ current }), useState: () => [false, () => undefined] },
    "@decky/ui": {
      GamepadButton: { OK: 1, DIR_DOWN: 10 },
      ButtonItem: Pass, ToggleField: () => null, useQuickAccessVisible: () => true,
      Focusable(props: Record<string, unknown>) {
        if ("data-ac-qam-browse-row" in props) rows.push(props);
        return createElement("div", { role: props.role }, props.children as ReactNode);
      },
    },
    "../../assets/achievement-badge/xbox-360-toast-sphere.png": "xbox-360.png",
    "../../assets/achievement-badge/ps3.svg": "ps3.svg",
    "../../assets/achievement-badge/ps4.svg": "ps4.svg",
    "../../decky-compact-cancel-bridge": {},
    "../../decky-focus-scroll": { scrollDeckyFocusTargetIntoView() {} },
    "../../decky-native-trophy-grade-icon": { nativeTrophyGradeIcon: (grade: string) => ({ src: `${grade}.svg`, alt: grade }) },
    "../../decky-qam-browse-ui": {
      DeckyQamBrowseArtwork: ({ src }: { src?: string }) => createElement("img", { src }),
      DeckyQamBrowseButton: (props: Record<string, unknown>) => {
        buttons.push(props);
        return createElement(Pass, { children: props.children as ReactNode });
      },
      DeckyQamBrowseHeader: Pass, DeckyQamBrowseStyles: () => null,
      moveDeckyQamBrowseRowFocus: moveDirection,
      restoreDeckyQamBrowseScrollAfterFocus: (target: unknown, top: number) => scrollRestores.push([target, top]),
    },
    "../../decky-qam-design-icon": { DeckyQamDesignIcon: () => null },
    "../../decky-qam-home": {},
    "../../decky-qam-provider-palette": { getDeckyQamProviderPalette: () => ({}) },
    "../../decky-qam-states": {},
    "../../decky-responsive-surface": { useDeckyResponsiveSurface() {} },
    "../../decky-scroll-viewport": {
      TopAlignedScrollViewport: Pass,
      findDeckyScrollContainerAncestor: (target: { viewport?: { scrollTop: number } }) => target.viewport,
    },
    "../../decky-settings": { useDeckySettings: () => ({ theme: "ac-blue" }) },
    "../../decky-steam-gamepad-focus": {
      requestDeckySteamGamepadFocusAfterMount: (target: unknown) => focusRequests.push(target),
    },
    "../../native-localization": {
      nativeSteamText: (key: string) => key,
      formatNativeSteamNumber: (value: number) => new Intl.NumberFormat("de-DE").format(value),
      formatNativeSteamPercent: (value: number) => new Intl.NumberFormat("de-DE", { style: "percent", maximumFractionDigits: 1 }).format(value),
    },
    "../../decky-settings-dropdown": { DeckySettingsDropdown: (props: (typeof dropdowns)[number]) => { dropdowns.push(props); return null; } },
    "./provider-state": {
      getXeniaProviderGamerscore: (games: readonly typeof game[]) => games.reduce(
        (sum, entry) => ({ earned: sum.earned + entry.earned, total: sum.total + entry.total }), { earned: 0, total: 0 }),
      useDeckyLocalEmulatorProvider: () => state,
    },
  });
  const html = renderToStaticMarkup(createElement(exports.DeckyXeniaProviderOverview, {
    state, onSettings() {}, onBack() {},
  }));
  assert.match(html, /<section data-ac-xenia-gamerscore="true"[^>]+>.*Deck Player.*120 \/ 200 G.*60\s%/u);
  assert.match(html, /width:60%;height:100%/u);
  assert.match(html, /xeniaProviderGamesTracked: 1/u);
  assert.match(html, /src="xbox-360\.png"/u);
  assert.doesNotMatch(html, /Other Player/u);
  assert.doesNotMatch(html, /Hidden title|160 \/ 400 G/u);
  assert.ok(html.includes(iconUrl));
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.focusable, true);
  assert.equal(rows[0]?.onGamepadDirection, moveDirection);
  assert.deepEqual(rows[0]?.actionDescriptionMap, { 1: null });
  assert.equal(rows[0]?.onSecondaryActionDescription, "xeniaProviderHideGame");
  assert.equal(rows[0]?.onActivate, undefined);
  assert.equal(rows[0]?.onClick, undefined);
  const nextRow = {};
  const hide = rows[0]?.onSecondaryButton as (event: unknown) => void;
  const event = { preventDefault() {}, stopPropagation() {}, currentTarget: { nextElementSibling: nextRow } };
  hide({ ...event, detail: { is_repeat: true } });
  assert.deepEqual(hidden, []);
  hide({ ...event, detail: { is_repeat: false } });
  assert.deepEqual(hidden, [game.titleId]);
  assert.deepEqual(focusRequests, [nextRow]);

  renderToStaticMarkup(createElement(exports.DeckyXeniaProviderSettings));
  const restore = dropdowns.find(dropdown => dropdown.label === "xeniaProviderRestoreGame");
  assert.ok(restore);
  assert.deepEqual(restore.options, ["", ignored.titleId]);
  assert.equal(restore.formatOption(ignored.titleId), ignored.title);
  restore.onChange("");
  assert.deepEqual(restored, []);
  restore.onChange(ignored.titleId);
  assert.deepEqual(restored, [ignored.titleId]);

  for (const [kind, game] of [["rpcs3", ps3Game], ["shadps4", ps4Game]] as const) {
    rows.length = 0;
    const shortcutAppId = "2147483650";
    const linkedTrophies = { ...game, shortcutAppId };
    const unlinkedTrophies = { ...game, titleId: "NPWR12345_01", title: "Unlinked title", unlocked: 1,
      trophyCounts: { platinum: 0, gold: 0, silver: 0, bronze: 0 } };
    const hiddenTrophies = { ...game, titleId: "NPWR12345_00", title: "Hidden title" };
    const opened: Array<[string, string, number]> = [];
    const focusedRow = { viewport: { scrollTop: 146 } };
    const trophyOverview = renderToStaticMarkup(createElement(exports.DeckyLocalEmulatorProviderOverview, {
      kind,
      state: { ...state, result: { ...ready, games: [linkedTrophies, unlinkedTrophies, hiddenTrophies] },
        hiddenGames: [hiddenTrophies] },
      onSettings() {}, onBack() {},
      onOpenAchievements(appId: string, titleId: string, scrollTop: number) { opened.push([appId, titleId, scrollTop]); return true; },
    }));
    assert.match(trophyOverview, /localTrophyProviderGameTrophies/u);
    assert.ok(trophyOverview.includes(`<section data-ac-emulator-profile-card="${kind}" aria-label="localTrophyProviderTotal"`));
    assert.match(trophyOverview, kind === "rpcs3" ? /8 \/ 24<\/strong>.*33,3\s%/u : /8 \/ 2\.048<\/strong>.*0,4\s%/u);
    for (const [grade, count] of Object.entries(game.trophyCounts)) {
      assert.match(trophyOverview, new RegExp(`alt="${grade}"[^>]+/>${count}</span>`, "u"));
    }
    assert.doesNotMatch(trophyOverview, /Hidden title| G<\/strong>/u);
    const [linked, unlinked] = rows;
    assert.equal(linked?.onOKActionDescription, "myAchievements");
    assert.equal(linked?.onSecondaryActionDescription, "xeniaProviderHideGame");
    (linked?.onActivate as (event: unknown) => void)({ currentTarget: focusedRow });
    assert.deepEqual(opened, [[shortcutAppId, game.titleId, 146]]);
    assert.equal(unlinked?.onSecondaryActionDescription, "xeniaProviderHideGame");
    assert.equal(unlinked?.onActivate, undefined);
    assert.deepEqual(unlinked?.actionDescriptionMap, { 1: null });
  }

  rows.length = 0;
  const opened: string[][] = [];
  let resolveFirst: (ok: boolean) => void = () => undefined;
  const linked = { ...game, earned: 19999, total: 20000, shortcutAppId: "2147483648" };
  const linkedOverview = renderToStaticMarkup(createElement(exports.DeckyXeniaProviderOverview, {
    state: { ...state, result: { ...ready, games: [linked] }, hiddenGames: [] },
    onSettings() {}, onBack() {},
    onOpenAchievements(appId: string, titleId: string) {
      opened.push([appId, titleId]);
      return opened.length === 1 ? new Promise<boolean>(resolve => { resolveFirst = resolve; }) : true;
    },
  }));
  assert.match(linkedOverview, /99,9\s%/u);
  const linkedRow = rows[0]!;
  assert.equal(linkedRow.role, "button");
  assert.equal(linkedRow.onOKActionDescription, "myAchievements");
  assert.equal(linkedRow.onSecondaryActionDescription, "xeniaProviderHideGame");
  const activate = linkedRow.onActivate as () => void;
  const click = linkedRow.onClick as () => void;
  const keyDown = linkedRow.onKeyDown as (event: unknown) => void;
  const keyEvent = { preventDefault() {}, stopPropagation() {} };
  activate();
  click();
  keyDown({ ...keyEvent, key: "Enter" });
  assert.deepEqual(opened, [[linked.shortcutAppId, game.titleId]]);
  resolveFirst(true);
  await Promise.resolve();
  keyDown({ ...keyEvent, key: "Enter", repeat: true });
  keyDown({ ...keyEvent, key: "x" });
  assert.equal(opened.length, 1);
  keyDown({ ...keyEvent, key: " " });
  await Promise.resolve();
  click();
  assert.deepEqual(opened, Array.from({ length: 3 }, () => [linked.shortcutAppId, game.titleId]));

  rows.length = 0;
  buttons.length = 0;
  const newer = { ...linked, titleId: "12345679", title: "Different game" };
  const returnRow = { viewport: { scrollTop: 0 } };
  const returnProps = {
    state: { ...state, result: { ...ready, games: [newer, linked] }, hiddenGames: [ignored] },
    onSettings() {}, onBack() {}, restoreFocusScrollTop: 146,
  };
  let restoredFocus = 0;
  renderToStaticMarkup(createElement(exports.DeckyXeniaProviderOverview, {
    ...returnProps, restoreFocusTitleId: game.titleId, onFocusRestored: () => { restoredFocus += 1; },
  }));
  assert.deepEqual(rows.map(row => row.preferredFocus), [false, true], "the returning game is still preferred after rows reorder");
  assert.equal(buttons[0]?.preferredFocus, false);
  const onFocus = rows[1]?.onGamepadFocus as (event: unknown) => void;
  onFocus({ currentTarget: returnRow });
  onFocus({ currentTarget: returnRow });
  assert.deepEqual(scrollRestores, [[returnRow, 146]]);
  assert.equal(restoredFocus, 1);

  rows.length = 0;
  buttons.length = 0;
  renderToStaticMarkup(createElement(exports.DeckyXeniaProviderOverview, {
    ...returnProps, restoreFocusTitleId: ignored.titleId, onFocusRestored: () => { restoredFocus += 1; },
  }));
  assert.equal(buttons[0]?.preferredFocus, true, "Settings is preferred when the returning game is no longer visible");
  assert.ok(rows.every(row => row.preferredFocus === false));
  (buttons[0]?.onGamepadFocus as (event: unknown) => void)({ currentTarget: {} });
  assert.equal(restoredFocus, 2);
});
