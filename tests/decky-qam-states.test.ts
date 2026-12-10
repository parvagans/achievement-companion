import assert from "node:assert/strict";
import test from "node:test";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText } from "../src/platform/decky/native-localization";
import { loadLocalComponent } from "./helpers/render-decky-component";

function stateHarness(locale: "en" | "de" | "es" | "pl" | "ru" = "en") {
  const actions: { readonly onSelect: () => void; readonly preferredFocus: boolean }[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/decky-qam-states.tsx", {
    react: { useRef: () => ({ current: null }), useLayoutEffect: () => undefined },
    "./decky-qam-browse-ui": {
      DeckyQamBrowseButton: (props: (typeof actions)[number] & { readonly children: ReactNode }) => {
        actions.push(props);
        return createElement("button", null, props.children);
      },
    },
    "./decky-qam-design-icon": { DeckyQamDesignIcon: () => null },
    "./decky-full-screen-cancel-bridge": {},
    "./decky-steam-gamepad-focus": {},
    "./decky-settings": {},
    "./decky-responsive-surface": {},
    "./decky-scroll-viewport": {},
    "./native-localization": {
      formatNativeSteamNumber: (value: number) => formatNativeSteamNumber(value, locale),
      formatNativeSteamPercent: (value: number) => formatNativeSteamPercent(value, locale),
      nativeSteamText: (key: Parameters<typeof nativeSteamText>[0], values: Parameters<typeof nativeSteamText>[1]) => nativeSteamText(key, values, locale),
    },
  });
  return { ...exports, actions };
}

test("QAM first-entry skeleton has five stable placeholders with no focus stops", () => {
  const { DeckyQamStateSkeleton, actions } = stateHarness();
  const html = renderToStaticMarkup(createElement(DeckyQamStateSkeleton, { label: "Loading achievements…" }));
  assert.equal((html.match(/data-ac-qam-state-skeleton-row/g) ?? []).length, 5);
  assert.match(html, /aria-busy="true"/);
  assert.equal(actions.length, 0);
});

test("QAM uses the four-arc LoadingMark and only shows progress based on a real count", () => {
  const { DeckyQamLoadingMark, actions } = stateHarness();
  const view = { title: "Syncing Steam" };
  const unknown = renderToStaticMarkup(createElement(DeckyQamLoadingMark, view));
  assert.equal((unknown.match(/<circle/g) ?? []).length, 4);
  assert.doesNotMatch(unknown, /<progress/);
  const html = renderToStaticMarkup(createElement(DeckyQamLoadingMark, { ...view, progress: { count: 2, total: 4 } }));
  assert.match(html, /<progress[^>]*value="2" max="4"/);
  assert.match(html, /2 of 4 steps complete/);
  assert.match(html, /2 \/ 4 · 50%/);
  assert.equal(actions.length, 0);
});

test("cached QAM sync uses the inline spinner without a blocking LoadingMark", () => {
  const { DeckyQamInlineSync } = stateHarness();
  const html = renderToStaticMarkup(createElement(DeckyQamInlineSync, { title: "Syncing Steam", progress: { count: 0, total: 4 } }));
  assert.match(html, /data-ac-qam-inline-sync/);
  assert.doesNotMatch(html, /data-ac-qam-loading-mark/);
  assert.match(html, /<progress[^>]*value="0" max="4"/);
});

test("QAM cached errors keep focus where it was and never render provider debug details", () => {
  const { DeckyQamFailureState, actions } = stateHarness();
  let retries = 0;
  const html = renderToStaticMarkup(createElement(DeckyQamFailureState, {
    provider: "Steam", cached: true, onRetry: () => { retries++; },
    error: { kind: "network", statusCode: 503, userMessage: "Raw provider error", debugMessage: "Private request path", retryable: true },
  }));
  assert.ok(html.includes(nativeSteamText("qamStateCached", undefined, "en")));
  assert.match(html, /503/);
  assert.doesNotMatch(html, /Raw provider error|Private request path/);
  assert.equal(actions.length, 1);
  assert.equal(actions[0]?.preferredFocus, false);
  actions[0]?.onSelect();
  assert.equal(retries, 1);
});

test("QAM sign-in uses one localized default action instead of retrying authentication", () => {
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    const { DeckyQamFailureState, actions } = stateHarness(locale);
    let opens = 0;
    const html = renderToStaticMarkup(createElement(DeckyQamFailureState, {
      provider: "RetroAchievements", accountIssue: "auth",
      onSignIn: () => { opens++; }, onRetry: () => assert.fail("authentication should open account settings"),
    }));
    assert.ok(html.includes(nativeSteamText("qamStateSignInAgain", undefined, locale)));
    assert.equal(actions.length, 1);
    assert.equal(actions[0]?.preferredFocus, true);
    actions[0]?.onSelect();
    assert.equal(opens, 1);
  }
});
