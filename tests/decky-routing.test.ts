import assert from "node:assert/strict";
import { getDeckyQamHomeRailState } from "../src/platform/decky/decky-qam-home-rail-state";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";
import {
  ensureCompactAchievementCancelBridgeRegisteredForBackButtonElement,
  ensureCompactGameDetailCancelBridgeRegisteredForBackButtonElement,
  ensureCompactProviderCancelBridgeRegisteredForBackButtonElement,
  removeDeckyCompactCancelBridges,
} from "../src/platform/decky/decky-compact-cancel-bridge";
import {
  createDeckyCompactSessionLifecycle,
  endDeckyCompactSession,
} from "../src/platform/decky/decky-compact-session-lifecycle";
import {
  readDeckyCompactAchievementPageState,
  writeDeckyCompactAchievementPageState,
} from "../src/platform/decky/decky-compact-achievement-page-state";
import {
  getDeckyCompactParentDestination,
  readDeckyCompactNavigation,
  resetDeckyCompactNavigationForTests,
  setDeckyCompactNavigation,
  useDeckyCompactNavigation,
} from "../src/platform/decky/decky-compact-navigation";
import {
  beginDeckyCompactPopup,
  hasActiveDeckyCompactPopup,
  resetDeckyCompactPopupStateForTests,
} from "../src/platform/decky/decky-compact-popup-state";
import {
  readDeckyPluginSettingsExpanded,
  writeDeckyPluginSettingsExpanded,
  readDeckyThemeSettingsExpanded,
  writeDeckyThemeSettingsExpanded,
  readDeckyGamePageBadgeSettingsExpanded,
  writeDeckyGamePageBadgeSettingsExpanded,
  readDeckyEmulatorToastSettingsExpanded,
  writeDeckyEmulatorToastSettingsExpanded,
  readDeckyLanguageSettingsExpanded,
  writeDeckyLanguageSettingsExpanded,
  readDeckyUpdatesExpanded,
  writeDeckyUpdatesExpanded,
} from "../src/platform/decky/decky-provider-menu-session-state";

test("the navigation port opens history and achievement details in QAM for both providers", () => {
  const opened: unknown[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/decky-navigation.tsx", {
    "@decky/ui": { Navigation: { OpenQuickAccessMenu: (tab: unknown) => opened.push(tab) }, QuickAccessTab: { Decky: "decky" } },
    "./decky-compact-navigation": { getDeckyCompactParentDestination, setDeckyCompactNavigation, readDeckyCompactNavigation },
    "./decky-native-provider-settings-modal": {},
    "./decky-plugin-settings-modal": {},
  });
  const port = exports.createDeckyNavigationPort();
  for (const providerId of ["steam", "retroachievements"]) {
    port.go({ view: "achievement-history", providerId });
    assert.deepEqual(readDeckyCompactNavigation(), { kind: "achievement-history", providerId });
    setDeckyCompactNavigation({ kind: "achievement", parent: "achievement-history", providerId, gameId: "game", gameTitle: "Game", achievementId: "unlock" });
    port.back();
    assert.deepEqual(readDeckyCompactNavigation(), { kind: "achievement-history", providerId });
    port.back();
    assert.deepEqual(readDeckyCompactNavigation(), { kind: "provider-dashboard", providerId });
  }
  assert.deepEqual(opened, ["decky", "decky"]);
  resetDeckyCompactNavigationForTests();
});

test("Quick Access keeps the library origin through Game, achievements and detail for both providers", () => {
  for (const providerId of ["steam", "retroachievements"] as const) {
    const game = { kind: "game" as const, gameId: "10", gameTitle: "Example", providerId, fromAllGames: true as const };
    const list = { ...game, kind: "achievement-list" as const, parent: "game" as const };
    const detail = { ...game, kind: "achievement" as const, achievementId: "2", parent: "achievement-list" as const,
      achievementListParent: "game" as const };
    assert.deepEqual(getDeckyCompactParentDestination(detail), list);
    assert.deepEqual(getDeckyCompactParentDestination(list), game);
    const library = { kind: "all-games" as const, providerId };
    assert.deepEqual(getDeckyCompactParentDestination(game), library);
    assert.deepEqual(getDeckyCompactParentDestination(library), { kind: "provider-dashboard", providerId });
  }
  const parent = { kind: "game" as const, gameId: "10", gameTitle: "Base set", providerId: "retroachievements", fromAllGames: true as const };
  const subset = { kind: "game" as const, gameId: "11", gameTitle: "Subset", providerId: parent.providerId, returnToParentGame: parent };
  const subsetList = { ...subset, kind: "achievement-list" as const, parent: "game" as const };
  assert.deepEqual(getDeckyCompactParentDestination(subsetList), subset);
  assert.equal(getDeckyCompactParentDestination(subset), parent);
});

function CompactRootProbe(): JSX.Element {
  const destination = useDeckyCompactNavigation();
  return createElement("output", undefined, JSON.stringify(destination));
}

function renderFreshCompactRoot(): string {
  // renderToStaticMarkup completes and disposes this React tree. Calling it
  // again below models a new QAM compact-root lifetime with no component state.
  return renderToStaticMarkup(createElement(CompactRootProbe));
}

for (const providerId of ["retroachievements", "steam"] as const) {
  test(`${providerId} Home survives a fresh QAM React root after returning from the library`, () => {
    setDeckyCompactNavigation({ kind: "provider-dashboard", providerId });
    const firstCompactRoot = renderFreshCompactRoot();
    assert.match(firstCompactRoot, new RegExp(`provider-dashboard.*${providerId}`, "u"));

    const library = { kind: "all-games" as const, providerId };
    setDeckyCompactNavigation(library);
    assert.match(renderFreshCompactRoot(), new RegExp(`all-games.*${providerId}`, "u"));
    setDeckyCompactNavigation(getDeckyCompactParentDestination(library));

    const secondFreshCompactRoot = renderFreshCompactRoot();
    assert.match(secondFreshCompactRoot, new RegExp(`provider-dashboard.*${providerId}`, "u"));
    assert.doesNotMatch(secondFreshCompactRoot, /provider-chooser/u);
  });
}

test("plugin-lifetime compact navigation resets only on explicit plugin cleanup", () => {
  setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "steam" });
  assert.equal(readDeckyCompactNavigation().kind, "provider-dashboard");

  resetDeckyCompactNavigationForTests();
  assert.deepStrictEqual(readDeckyCompactNavigation(), { kind: "provider-chooser" });
});

test("plugin cleanup removes every compact cancel bridge listener", () => {
  const removedEventTypes: string[] = [];
  const ownerWindow = {
    addEventListener() {},
    removeEventListener(type: string) {
      removedEventTypes.push(type);
    },
  } as unknown as Window;
  const ownerDocument = { defaultView: ownerWindow } as Document;
  const element = { ownerDocument } as Element;

  ensureCompactProviderCancelBridgeRegisteredForBackButtonElement(element);
  ensureCompactAchievementCancelBridgeRegisteredForBackButtonElement(element);
  ensureCompactGameDetailCancelBridgeRegisteredForBackButtonElement(element);
  removeDeckyCompactCancelBridges();

  // All compact scopes share one capture listener per Steam UI window.
  assert.deepStrictEqual(removedEventTypes, ["vgp_oncancel"]);
});

test("compact modal popup tracking preserves the session and releases exactly once", () => {
  const changes: string[] = [];
  const releasePopup = beginDeckyCompactPopup();
  assert.equal(hasActiveDeckyCompactPopup(), true);
  const lifecycle = createDeckyCompactSessionLifecycle({
    setCancelEnabled: (enabled) => changes.push(`cancel:${enabled}`),
    endSession: () => changes.push("end"),
    shouldPreserveHiddenSession: hasActiveDeckyCompactPopup,
  });

  lifecycle.setVisible(false);
  assert.deepEqual(changes, ["cancel:false"]);
  releasePopup();
  releasePopup();
  assert.equal(hasActiveDeckyCompactPopup(), false);
  lifecycle.setVisible(true);
  lifecycle.setVisible(false);
  assert.deepEqual(changes, ["cancel:false", "cancel:true", "cancel:false", "end"]);
  lifecycle.end();
});
