import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createGameOverviewPreferencesStore, enumeratePinnedAchievements } from "../src/platform/decky/decky-game-overview-preferences";
import { createPinnedMetadataResolver, pinnedGamesNearViewport } from "../src/platform/decky/decky-pinned-achievements-model";
import { loadLocalComponent } from "./helpers/render-decky-component";
import type { GameDetailSnapshot } from "../src/core/domain";
import { pinnedModalHarness } from "./helpers/pinned-modal-render";
import { components } from "./helpers/decky-component-declarations";

test("Quick Access browse rows move vertically and return to the selected filter", async () => {
  const first = { matches: () => true };
  const second = { matches: () => true };
  const selectedFilter = {};
  const marker = { matches: () => false };
  const targets: unknown[] = [];
  const root = { querySelector: (selector: string) => selector.includes("aria-checked") ? selectedFilter : undefined };
  const { moveDeckyQamBrowseRowFocus } = await components("decky-qam-browse-ui.tsx", ["moveDeckyQamBrowseRowFocus"], {
    GamepadButton: { DIR_UP: 9, DIR_DOWN: 10, DIR_LEFT: 11 },
    takeDeckySteamGamepadFocus: (target: unknown) => { targets.push(target); return target !== undefined; },
    playDeckySteamNavigationSound: () => {},
    moveDeckyQamHomeFocusToTab: () => targets.push("Quick Access tabs"),
    playDeckySteamNavigationSound: () => {},
  });
  const press = (button: number, siblings: object) => moveDeckyQamBrowseRowFocus({
    detail: { button }, currentTarget: { ...siblings, closest: () => root }, preventDefault() {}, stopPropagation() {},
  });
  press(10, { nextElementSibling: second });
  press(9, { previousElementSibling: first });
  press(9, {});
  press(10, { nextElementSibling: marker });
  press(11, {});
  assert.deepEqual(targets, [second, first, selectedFilter, undefined, "Quick Access tabs"]);
});

test("calendar always shows the grid and offers only the date-filter clear action", () => {
  for (const providerId of ["steam", "retroachievements"]) for (const selectedDay of [undefined, Date.UTC(2026, 9, 25)]) {
    const events: unknown[] = [];
    const { exports, controls } = loadLocalComponent("src/platform/decky/decky-compact-calendar-section.tsx", {
      "./decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: () => events.push("restore") },
      "./decky-visual-focus-state": { useDeckyVisualFocusState: () => {} },
    });
    const target = { preferredFocus: false, onActivated: () => {}, onFocused: () => {}, elementRef: () => {} };
    const html = renderToStaticMarkup(createElement(exports.DeckyCompactCalendarSection, {
      providerId, weeks: 12, selectedDay, onClear: () => events.push("clear"), onCancel: () => events.push("back"),
      clearTargetProps: target, children: createElement("div", { "data-calendar": true }, "calendar"),
    }));
    assert.match(html, /data-calendar=/u);
    assert.doesNotMatch(html, /aria-expanded|Expand|Collapse/u);
    assert.equal(controls.length, selectedDay === undefined ? 0 : 1);
    if (selectedDay === undefined) {
      assert.match(html, /Last 12 weeks/u);
    } else {
      assert.match(html, /Filtered:.*Clear date filter/u);
      controls[0].onActivate();
      assert.deepEqual(events, ["clear", "restore"]);
    }
  }
});

test("history restores the opened achievement and its exact scroll, then Y returns to the first row", () => {
  for (const providerId of ["steam", "retroachievements"]) {
    const entries = ["softcore", "first", "second"].map(achievementId => ({
      game: { providerId, gameId: "game" }, achievement: {
        achievementId, title: achievementId, unlockMode: achievementId === "softcore" ? "softcore" : "hardcore",
      },
    }));
    const actions: unknown[] = [];
    const pane = { scrollTop: 260 };
    const effects: Array<() => void> = [];
    const { exports, controls } = loadLocalComponent("src/platform/decky/decky-qam-achievement-history.tsx", {
      react: { ...React, useLayoutEffect: (effect: () => void) => effects.push(effect) },
      "./decky-app-services": { getDeckyAchievementHistoryStateForProviderEntryInitial: () => undefined },
      "./decky-compact-cancel-bridge": { registerCompactGameDetailCancelCallback: () => {} },
      "./decky-qam-browse-ui": {
        DeckyQamBrowseArtwork: () => null, DeckyQamBrowseHeader: () => null, DeckyQamBrowseStyles: () => null,
        restoreDeckyQamBrowseScrollAfterFocus: (row: unknown, top: number) => actions.push(row, top),
      },
      "./decky-qam-states": {},
      "./decky-responsive-surface": {
        useDeckyResponsiveSurface: (_key: string, ref: { current: unknown }) => (row: unknown) => { ref.current = row; },
      },
      "./decky-settings": { useDeckySettings: () => ({ theme: "ac-steam", retroAchievementsAchievementMode: "hardcore" }) },
      "./decky-steam-gamepad-focus": {
        requestDeckySteamGamepadFocusAfterMount: (row: unknown) => actions.push(row),
        takeDeckySteamGamepadFocus: (row: unknown) => { actions.push(row); return true; },
      },
      "./decky-focus-scroll": { scrollDeckyFocusTargetToTop: (row: unknown, _isFocused: unknown, viewport: unknown) => actions.push(row, viewport) },
      "./decky-scroll-viewport": { findDeckyScrollContainerAncestor: () => pane },
      "./useAsyncResourceState": { useAsyncResourceState: () => ({ data: { entries } }) },
    });
    const renderHistory = () => {
      effects.length = 0;
      return renderToStaticMarkup(createElement(exports.DeckyQamAchievementHistory, {
        providerId, onBack: () => {}, onAchievement: () => {},
      }));
    };
    assert.equal(renderHistory().includes(">softcore</strong>"), providerId === "steam");
    controls.find(control => control["data-ac-qam-achievement-history"] === providerId).attach({});
    controls.filter(control => control["data-ac-qam-browse-row"] !== undefined)[1].onActivate();
    controls.length = 0;
    renderHistory();
    const [first, second] = controls.filter(control => control["data-ac-qam-browse-row"] !== undefined);
    const firstElement = { matches: () => false };
    const secondElement = { matches: () => true };
    first.attach(firstElement);
    second.attach(secondElement);
    pane.scrollTop = 0;
    effects.forEach(effect => effect());
    assert.equal(pane.scrollTop, 260);
    second.onGamepadFocus({ currentTarget: secondElement });
    assert.deepEqual(actions, [secondElement, secondElement, 260]);
    actions.length = 0;
    controls.find(control => control.onOptionsActionDescription === "Go to top").onOptionsButton({
      preventDefault: () => actions.push("prevent"), stopPropagation: () => actions.push("stop"),
    });
    assert.deepEqual(actions, [firstElement, firstElement, pane, "prevent", "stop"]);
  }
});

test("Steam and RetroAchievements history automatically reveal every fetched row as controller focus advances", () => {
  for (const providerId of ["steam", "retroachievements"]) {
    const entries = Array.from({ length: 55 }, (_, index) => {
      const achievementId = String(index);
      return {
        game: { providerId, gameId: "game" },
        achievement: { achievementId, title: `Achievement ${achievementId}`, unlockMode: "hardcore" },
      };
    });
    const state: unknown[] = [];
    let hook = 0;
    const { exports, controls } = loadLocalComponent("src/platform/decky/decky-qam-achievement-history.tsx", {
      react: {
        ...React,
        useLayoutEffect: () => {},
        useState<T>(initial: T | (() => T)) {
          const index = hook++;
          if (!(index in state)) state[index] = typeof initial === "function" ? (initial as () => T)() : initial;
          return [state[index] as T, (next: (previous: T) => T) => { state[index] = next(state[index] as T); }];
        },
      },
      "./decky-app-services": { getDeckyAchievementHistoryStateForProviderEntryInitial: () => undefined },
      "./decky-qam-browse-ui": {
        centerDeckyQamBrowseTarget: () => {},
        DeckyQamBrowseArtwork: () => null, DeckyQamBrowseHeader: () => null, DeckyQamBrowseStyles: () => null,
      },
      "./decky-qam-states": {},
      "./decky-responsive-surface": { useDeckyResponsiveSurface: () => undefined },
      "./decky-settings": { useDeckySettings: () => ({ theme: "ac-steam", retroAchievementsAchievementMode: "hardcore" }) },
      "./decky-steam-gamepad-focus": {},
      "./decky-scroll-viewport": {},
      "./useAsyncResourceState": { useAsyncResourceState: () => ({ data: { entries } }) },
    });
    const renderRows = () => {
      hook = 0;
      controls.length = 0;
      const markup = renderToStaticMarkup(createElement(exports.DeckyQamAchievementHistory, {
        providerId, onBack: () => {}, onAchievement: () => {},
      }));
      assert.doesNotMatch(markup, />More</u);
      return controls.filter(control => control["data-ac-qam-browse-row"] !== undefined);
    };
    const event = { currentTarget: {} };
    let rows = renderRows();
    assert.equal(rows.length, 24);
    rows[20].onGamepadFocus(event);
    rows[21].onGamepadFocus(event);
    rows = renderRows();
    assert.equal(rows.length, 48, "events from one rendered batch must not over-append");
    rows[47].onGamepadFocus(event);
    rows = renderRows();
    assert.equal(rows.length, 55);
    rows[54].onGamepadFocus(event);
    assert.equal(renderRows().length, 55);
  }
});

test("pin enumeration isolates providers/accounts and unpin keeps the authoritative store", () => {
  let text: string | null = null;
  const store = createGameOverviewPreferencesStore({ getItem: () => text, setItem: (_key, value) => { text = value; } });
  const steam = { providerId: "steam", gameId: "1", accountId: "current" };
  store.pinAchievement(steam, "a", "both");
  store.pinAchievement({ ...steam, accountId: "old" }, "secret");
  store.pinAchievement({ providerId: "retroachievements", gameId: "2", accountId: "ra" }, "b", "hardcore");
  const accounts = { steam: "current", retroachievements: "ra" };
  const pins = enumeratePinnedAchievements(store.read(), accounts);
  assert.deepEqual(pins.map((pin) => pin.achievementId), ["a", "b"]);
  assert.equal(pins[1]?.completionMode, "hardcore");
  assert.deepEqual(enumeratePinnedAchievements(store.read(), {}), []);
  store.unpinAchievement(steam, "a");
  assert.deepEqual(enumeratePinnedAchievements(store.read(), accounts).map((pin) => pin.achievementId), ["b"]);
  assert.equal(store.readPinnedAchievement({ ...steam, accountId: "old" })?.achievementId, "secret");
});

test("metadata hydration reuses canonical snapshots, bounds concurrency and discards cancelled/account-changed work", async () => {
  let calls = 0, running = 0, maximum = 0;
  const state = { status: "success" as const, data: {} as GameDetailSnapshot, isStale: false, isRefreshing: false };
  const resolve = createPinnedMetadataResolver({ read: (pin) => pin.gameId === "1" ? state : undefined,
    load: async () => { calls++; maximum = Math.max(maximum, ++running); await new Promise((done) => setTimeout(done, 2)); running--; return state; } });
  const pin = { providerId: "steam", gameId: "1", accountId: "current", achievementId: "a", completionMode: "both" as const };
  assert.equal(await resolve(pin, () => true), state);
  assert.equal(calls, 0);
  await Promise.all([resolve({ ...pin, gameId: "2" }, () => true), resolve({ ...pin, gameId: "3" }, () => true)]);
  assert.equal(maximum, 1);
  assert.equal(await resolve(pin, () => false), undefined);
  assert.equal(calls, 2);
  let current = true;
  const changing = createPinnedMetadataResolver({ read: () => undefined, load: async () => { current = false; return state; } });
  assert.equal(await changing(pin, () => current), undefined);
});

test("opening the viewer does not hydrate every offscreen pin", () => {
  const rows = Array.from({ length: 100 }, (_, index) => ({ gameId: String(index), top: index * 100, bottom: index * 100 + 90 }));
  assert.deepEqual(pinnedGamesNearViewport(rows, { top: 0, bottom: 220 }), ["0", "1", "2", "3"]);
  assert.deepEqual(pinnedGamesNearViewport(rows, { top: 5000, bottom: 5220 }), ["48", "49", "50", "51", "52", "53"]);
});

test("pinned viewer shows real provider counts, bounded content, metadata and isolated empty states", () => {
  const pin = { providerId: "steam", gameId: "1", accountId: "current", achievementId: "a", completionMode: "both" };
  const snapshot = { game: { providerId: "steam", gameId: "1", title: "Game One" }, achievements: [{ achievementId: "a", title: "Real achievement", description: "Actual description" }] };
  const harness = pinnedModalHarness({ pins: [pin], metadata: { '["steam","current","1"]': { status: "success", data: snapshot } } });
  const html = renderToStaticMarkup(createElement(harness.exports.PinnedAchievementsContent, { initialProvider: "steam", focusCloseButton: () => true, onDetails: () => {} }));
  assert.match(html, /Steam \(1\)/u);
  assert.match(html, /RetroAchievements \(0\)/u);
  assert.ok(html.includes("Game One") && html.includes("Real achievement") && html.includes("Actual description"));
  assert.match(html, /data-ac-modal-scroll-cue="none" aria-hidden="true" style="height:0;/u);
  assert.doesNotMatch(html, />View in Achievements</u);
  harness.controls.find((control) => control.onOKActionDescription === "Unpin").onActivate();
  assert.deepEqual(harness.removed, [[pin, "a"]]);
  const single = pinnedModalHarness({ accounts: { steam: "current" } });
  const empty = renderToStaticMarkup(createElement(single.exports.PinnedAchievementsContent, { initialProvider: "steam", focusCloseButton: () => true, onDetails: () => {} }));
  assert.ok(empty.includes("No pinned achievements yet."));
  assert.doesNotMatch(empty, /role="tablist"/u);
});

test("Details handoff closes the pinned native modal before opening details and preserves QAM ownership", () => {
  const harness = pinnedModalHarness();
  let restores = 0;
  harness.exports.openDeckyPinnedAchievementsModal({ providerId: "steam", onClose: () => restores++ });
  const modal = harness.opened[0];
  assert.equal(modal.title, "Pinned Achievements");
  assert.equal(modal.preserveCompactSession, true);
  assert.equal(modal.viewportSafe, true);
  let closed = false;
  const content = modal.renderContent(() => { closed = true; modal.onClose(); }, () => true);
  const pin = { providerId: "steam", gameId: "1", accountId: "current", achievementId: "a" };
  content.props.onDetails(pin, { game: { providerId: "steam", gameId: "1" } });
  assert.equal(closed, true);
  assert.equal(restores, 0);
  assert.equal(harness.details.length, 1);
  assert.equal(harness.popup.hasActiveDeckyCompactPopup(), true);
  harness.details[0].compactContext.onDismiss();
  assert.equal(harness.opened.length, 2);
  assert.equal(harness.opened[1].renderContent(() => {}, () => true).props.focusGameId, "1");
  assert.equal(harness.popup.hasActiveDeckyCompactPopup(), false);
  harness.opened[1].onClose();
  assert.equal(restores, 1);
});

test("Details View Game opens QAM game overview, and Back reopens the originating pin modal", () => {
  const harness = pinnedModalHarness();
  const nav = harness.navigation;
  nav.resetDeckyCompactNavigationForTests();
  nav.setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "steam" });
  let restores = 0;
  harness.exports.openDeckyPinnedAchievementsModal({ providerId: "steam", onClose: () => restores++ });
  const modal = harness.opened[0];
  const content = modal.renderContent(() => modal.onClose(), () => true);
  const pin = { providerId: "retroachievements", gameId: "2", accountId: "ra", achievementId: "b" };
  content.props.onDetails(pin, { game: { providerId: "retroachievements", gameId: "2", title: "Game Two" } });
  harness.details[0].compactContext.onViewGame();
  assert.deepEqual(nav.readDeckyCompactNavigation(), { kind: "game", providerId: "retroachievements", gameId: "2", gameTitle: "Game Two" });
  assert.equal(restores, 0);
  // Follow the same parent-navigation function that handles real QAM Back.
  nav.returnFromDeckyCompactDestination(nav.readDeckyCompactNavigation());
  assert.deepEqual(nav.readDeckyCompactNavigation(), { kind: "provider-dashboard", providerId: "steam" });
  assert.equal(harness.opened.length, 2);
  const returned = harness.opened[1].renderContent(() => {}, () => true);
  assert.equal(returned.props.initialProvider, "retroachievements");
  assert.equal(returned.props.focusGameId, "2");
  harness.opened[1].onClose();
  assert.equal(restores, 1);
  assert.equal(harness.popup.hasActiveDeckyCompactPopup(), false);
});

test("closing the compact session cancels a pending pin-modal return", () => {
  const harness = pinnedModalHarness();
  const nav = harness.navigation;
  nav.resetDeckyCompactNavigationForTests();
  nav.setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "steam" });
  harness.exports.openDeckyPinnedAchievementsModal({ providerId: "steam", onClose: () => {} });
  const modal = harness.opened[0];
  modal.renderContent(() => modal.onClose(), () => true).props.onDetails(
    { providerId: "steam", gameId: "1", accountId: "current", achievementId: "a" },
    { game: { providerId: "steam", gameId: "1", title: "Game One" } });
  harness.details[0].compactContext.onViewGame();
  nav.resetDeckyCompactNavigation();
  nav.setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "steam" });
  assert.equal(harness.opened.length, 1);
});
