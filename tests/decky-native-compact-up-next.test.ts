import assert from "node:assert/strict";
import test from "node:test";
import { createElement, forwardRef, useMemo, useRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ResourceState } from "../src/core/cache";
import type { GameDetailSnapshot, NormalizedAchievement, RecentlyPlayedGame } from "../src/core/domain";
import type { DeckyCompactUpNextControl } from "../src/platform/decky/decky-compact-up-next-card";
import { loadLocalComponent } from "./helpers/render-decky-component";

const gameId = "42";
const achievementId = "first-locked";
const directions = { DIR_DOWN: "down", DIR_UP: "up", DIR_LEFT: "left", DIR_RIGHT: "right" };

function renderHarness(providerId: "steam" | "retroachievements", { native = true, openGame = false } = {}) {
  const game: RecentlyPlayedGame = {
    providerId, gameId, title: "Fixture Game",
    ...(providerId === "retroachievements" ? { platformLabel: "SNES" } : {}),
    ...(openGame ? { coverImageUrl: "/fixture-cover.png" } : {}),
    summary: { unlockedCount: 1, totalCount: 2 },
  };
  const suggestion: NormalizedAchievement = {
    providerId, gameId, achievementId, title: "Find the secret",
    description: "Open the hidden door.", isUnlocked: false, metrics: [],
  };
  const cached: ResourceState<GameDetailSnapshot> = {
    status: "success", isStale: false, isRefreshing: false,
    data: {
      game: { ...game, status: "in_progress", metrics: [] },
      achievements: [
        suggestion,
        { ...suggestion, achievementId: "already-unlocked", isUnlocked: true },
      ],
    },
  };
  const events: unknown[][] = [];
  const controls = new Map<string, Record<string, any>>();
  const options: Array<{ compact: boolean; deckyDialogButton: boolean; preserveCompactSession: boolean }> = [];
  const prototypeNodes = new Map<string, HTMLDivElement>();
  const state: unknown[] = [];
  const mountedEffects: Array<() => unknown> = [];
  let stateIndex = 0;
  let mounted = false;
  const mode = providerId === "steam" ? "both" : "hardcore";

  const DialogButton = forwardRef<HTMLDivElement, Record<string, any>>((props, ref) => {
    const label = props["aria-label"];
    assert.equal(typeof label, "string");
    const target = prototypeNodes.get(label) ?? { id: label } as HTMLDivElement;
    prototypeNodes.set(label, target);
    if (typeof ref === "function") ref(target);
    else if (ref) ref.current = target;
    controls.set(label, { ...props, target });
    return createElement("button", { "aria-label": label }, props.children);
  });
  const scrollDeckyFocusTargetIntoView = () => {};
  const nativeButton = loadLocalComponent("src/platform/decky/decky-native-provider-menu-button.tsx", {
    "@decky/ui": { DialogButton },
    "./decky-focus-scroll": { scrollDeckyFocusTargetIntoView },
  }).exports;
  const { exports } = loadLocalComponent("src/platform/decky/decky-compact-up-next-card.tsx", {
    "@decky/ui": {
      Focusable: forwardRef<HTMLDivElement, Record<string, any>>((props, ref) => {
        const label = props["aria-label"];
        const key = label ?? (props["data-ac-native-compact-up-next"] ? "up-next-group" : "content");
        const target = prototypeNodes.get(key) ?? { id: key, matches: () => true } as HTMLDivElement;
        prototypeNodes.set(key, target);
        if (typeof ref === "function") ref(target);
        else if (ref) ref.current = target;
        controls.set(key, { ...props, target });
        return createElement("div", {
          role: props.role,
          "aria-label": label,
          "data-ac-qam-home-hero-identity": props["data-ac-qam-home-hero-identity"] === undefined ? undefined : "",
          "data-ac-native-compact-up-next": props["data-ac-native-compact-up-next"],
          "data-flow": props["flow-children"],
        }, props.children);
      }),
      Field({ label, description, icon, children }: { label?: string; description?: string; icon?: ReactNode; children?: ReactNode }) {
        return createElement("div", null, icon, label, description, children);
      },
      GamepadButton: directions,
      PanelSection({ title, children }: { title?: string; children?: ReactNode }) {
        return createElement("section", null, createElement("h2", null, title), children);
      },
      ProgressBar({ nProgress }: { nProgress: number }) {
        return createElement("progress", { value: nProgress, max: 100 });
      },
      useQuickAccessVisible: () => true,
    },
    react: {
      useMemo, useRef,
      useState<T>(initial?: T | (() => T)) {
        const index = stateIndex++;
        if (!(index in state)) state[index] = initial instanceof Function ? initial() : initial;
        return [state[index] as T, (next: T | ((previous: T) => T)) => {
          state[index] = next instanceof Function ? next(state[index] as T) : next;
        }];
      },
      useEffect(effect: () => unknown) { if (!mounted) mountedEffects.push(effect); },
      useLayoutEffect: () => {},
    },
    "./decky-native-provider-menu-button": nativeButton,
    "./decky-up-next-snapshot": { useDeckyUpNextSnapshot: (snapshot?: GameDetailSnapshot) => snapshot },
    "./decky-visual-focus-state": { useDeckyVisualFocusState: () => {} },
    "./decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: () => {} },
    "./decky-qam-home": {
      moveDeckyQamHomeFocus: (event: { preventDefault(): void; stopPropagation(): void }, target?: HTMLElement | null) => {
        if (!target) return false;
        events.push(["move", target.id]);
        event.preventDefault();
        event.stopPropagation();
        return true;
      },
    },
    "./decky-focus-scroll": { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop: () => {} },
    "./decky-game-artwork": {
      DeckyGameArtwork: ({ src, size, fit }: { src: string; size: number; fit: string }) =>
        createElement("img", { src, alt: "", "data-size": size, "data-fit": fit }),
    },
    "./decky-game-overview-preferences": {
      useDeckyGameOverviewPreferences: () => ({
        canPin: true, hiddenAchievementIds: [], steamPinIds: [],
        retroAchievementsGoal: "master", globalRetroAchievementsGoal: "master",
        hideSuggestion: (id: string) => { events.push(["skip", id]); },
        toggleQamPinnedAchievement: (id: string, achievementMode: string) => { events.push(["pin", id, achievementMode]); },
      }),
    },
    "./decky-overview-controls": {
      DeckyOverviewMenuButton(props: typeof options[number]) { options.push(props); return null; },
    },
    "./decky-compact-session-resources": {
      readDeckyCompactGameState(provider: string, id: string) {
        assert.deepEqual([provider, id], [providerId, gameId]);
        return cached;
      },
    },
    "./decky-app-services": {
      loadDeckyGameDetailState: () => assert.fail("the cached suggestion must not require a detail fetch"),
      loadDeckySteamHuntersEnrichedGameDetail: () => assert.fail("the existing enrichment must not be fetched again"),
    },
    "../../providers/steamhunters": { getSteamHuntersGameEnrichment: () => ({}) },
  });

  return {
    controls, events, options, game, suggestion, mode,
    render() {
      controls.clear();
      options.length = 0;
      stateIndex = 0;
      const markup = renderToStaticMarkup(createElement(exports.DeckyCompactUpNextCard, {
        native, home: !native, providerId, games: [game], activeGameId: gameId, achievementMode: mode,
        ...(openGame ? { onOpenGame: (target: RecentlyPlayedGame) => { events.push(["game", target.providerId, target.gameId]); } } : {}),
        onOpenAchievementDetail: (details: unknown) => { events.push(["details", details]); },
        onOpenAchievements: (target: RecentlyPlayedGame, id: string) => { events.push(["list", target.providerId, target.gameId, id]); },
        onCancel: () => { events.push(["back"]); },
        getFocusTargetProps: (control: DeckyCompactUpNextControl, id: string) => {
          assert.equal(id, gameId);
          return {
            preferredFocus: control === (openGame ? "game" : "achievements"),
            onActivated: (target: HTMLElement) => { events.push(["activated", control, target]); },
            onFocused: (target: HTMLElement) => { events.push(["focused", control, target]); },
          };
        },
      }));
      if (!mounted) {
        mounted = true;
        mountedEffects.forEach((effect) => effect());
      }
      return markup;
    },
  };
}

function assertConsumed(handler: (event: unknown) => void, isRepeat = false, button?: string): void {
  const calls: string[] = [];
  handler({
    preventDefault: () => { calls.push("prevent default"); },
    stopPropagation: () => { calls.push("stop propagation"); },
    detail: { is_repeat: isRepeat, button },
  });
  assert.deepEqual(calls, ["prevent default", "stop propagation"]);
}

test("QAM game identity records its own focus and opens the game in both Home themes", () => {
  for (const providerId of ["steam", "retroachievements"] as const) {
    for (const native of [true, false]) {
      const harness = renderHarness(providerId, { native, openGame: true });
      harness.render();
      const markup = harness.render();
      assert.match(markup, /role="button" aria-label="Now playing · Fixture Game" data-ac-qam-home-hero-identity/u);
      assert.match(markup.replaceAll("&quot;", '"'), /\[data-ac-qam-home-hero-identity\]\[role="button"\]:is\(\.gpfocus, :focus-visible\) \[data-ac-qam-home-hero-art\] :is\(img, svg, \[data-ac-game-artwork-fallback\]\) \{\s*outline: 2px solid/u);
      assert.match(markup, /\[data-ac-qam-home-hero-art\] img \{\s*width: auto !important;\s*height: auto !important;\s*max-width: 100%;\s*max-height: 100%;/u);
      assert.match(markup, /<span data-ac-qam-home-hero-art="true" aria-hidden="true"><img src="\/fixture-cover\.png" alt="" data-size="52" data-fit="contain"/u);
      const identity = harness.controls.get("Now playing · Fixture Game")!;
      assert.equal(identity.noFocusRing, true);
      assert.equal(identity["data-ac-qam-home-control"], undefined);
      assert.equal(identity.preferredFocus, true);
      assert.equal(identity.onOKActionDescription, "Game");
      identity.onGamepadFocus();
      identity.onActivate();
      assert.deepEqual(harness.events, [
        ["focused", "game", identity.target],
        ["activated", "game", identity.target],
        ["game", providerId, gameId],
      ]);
      if (!native) {
        const recommendation = harness.controls.get("Find the secret. Open the hidden door.")!;
        assertConsumed(recommendation.onGamepadDirection, false, directions.DIR_UP);
        assertConsumed(identity.onGamepadDirection, false, directions.DIR_DOWN);
        assertConsumed(recommendation.onGamepadDirection, false, directions.DIR_DOWN);
        assert.deepEqual(harness.events.slice(3), [
          ["move", identity.target.id],
          ["move", recommendation.target.id],
          ["move", "View achievements for Fixture Game"],
        ]);
      }
    }
  }
});

test("native Up Next renders the cached Steam and RetroAchievements game and preserves its actions", () => {
  for (const providerId of ["steam", "retroachievements"] as const) {
    const harness = renderHarness(providerId);
    assert.match(harness.render(), /Loading Up Next/u);
    const markup = harness.render();
    assert.match(markup, /data-ac-native-compact-up-next="true" data-flow="column"/u);
    assert.match(markup, /Fixture Game/u);
    assert.match(markup, /1 \/ 2 achievements/u);
    assert.match(markup, /<progress value="50" max="100"/u);
    if (providerId === "retroachievements") assert.match(markup, /SNES/u);
    assert.match(markup, /Find the secret/u);
    assert.match(markup, /Open the hidden door/u);
    assert.equal(harness.options[0]?.compact, true);
    assert.equal(harness.options[0]?.deckyDialogButton, true);
    assert.equal(harness.options[0]?.preserveCompactSession, true);

    const initial = harness.controls.get("Find the secret")!;
    assert.equal(initial.onOKActionDescription, "Details");
    assert.equal(initial.onSecondaryButton, undefined);
    assert.equal(initial.onOptionsButton, undefined);
    initial.onGamepadFocus({ currentTarget: initial.target });
    harness.render();

    const recommendation = harness.controls.get("Find the secret")!;
    const achievements = harness.controls.get("View achievements for Fixture Game")!;
    const pin = harness.controls.get("Pin achievement")!;
    assert.equal(achievements.preferredFocus, true);
    assert.equal(recommendation.onSecondaryActionDescription, "Skip");
    assert.equal(recommendation.onOptionsActionDescription, "List");

    recommendation.onClick({ currentTarget: recommendation.target });
    assertConsumed(recommendation.onSecondaryButton);
    assertConsumed(recommendation.onOptionsButton);
    assertConsumed(recommendation.onSecondaryButton, true);
    assertConsumed(recommendation.onOptionsButton, true);
    achievements.onClick({ currentTarget: achievements.target });
    pin.onClick({ currentTarget: pin.target });
    assertConsumed(harness.controls.get("up-next-group")!.onCancel);
    assert.deepEqual(harness.events, [
      ["focused", "recommendation", recommendation.target],
      ["activated", "recommendation", recommendation.target],
      ["details", {
        game: {
          providerId, gameId, title: harness.game.title,
          ...(harness.game.platformLabel === undefined ? {} : { platformLabel: harness.game.platformLabel }),
        },
        achievement: harness.suggestion,
      }],
      ["skip", achievementId],
      ["activated", "recommendation", recommendation.target],
      ["list", providerId, gameId, achievementId],
      ["activated", "achievements", achievements.target],
      ["list", providerId, gameId, achievementId],
      ["activated", "pin", pin.target],
      ["pin", achievementId, harness.mode],
      ["back"],
    ]);

    recommendation.onGamepadBlur();
    harness.render();
    assert.equal(harness.controls.get("Find the secret")?.onOptionsButton, undefined);
  }
});
