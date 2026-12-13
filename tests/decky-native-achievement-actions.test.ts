import assert from "node:assert/strict";
import test from "node:test";
import { cloneElement, createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { readNativeAchievementArtworkUnlocked } from "../src/platform/decky/decky-native-achievement-list-artwork";
import { nativeRaPinSetter } from "../src/platform/decky/decky-native-achievement-navigation-node";

const locked = { strID: "ra:12", bAchieved: false, flAchieved: 4 };
const earned = { strID: "ra:13", bAchieved: true, flAchieved: 6.5 };
const style = { position: "absolute", top: 96 };

function fixture(rows = [locked, earned]) {
  const controls: Record<string, any>[] = [];
  const toggles: unknown[][] = [];
  const destinations: unknown[] = [];
  let pinned = false;
  let accountId = "first";
  const resolveTarget = (appId: number, row: typeof locked) => appId === 1 && row === locked ? {
    accountId, providerId: "retroachievements", gameId: "42", achievementId: "12", mode: "hardcore",
  } : undefined;
  const activate = () => {};
  function Control(props: Record<string, any>) {
    controls.push(props);
    return createElement("div", null, props.children ?? props.achievement.strID);
  }
  function Art({ achievement, className }: Record<string, any>) {
    return createElement("div", { className }, createElement("img", { alt: achievement.strID }));
  }
  function Tile({ achievement, onFocus }: Record<string, any>) {
    return createElement(Control, { achievement, onFocus, onActivate: activate, focusable: true }, createElement(Art, {
      achievement, unlocked: achievement.bAchieved, className: "steam-art", globalUnlockPercentage: achievement.flAchieved,
    }));
  }
  function Rail({ achievements, appid }: Record<string, any>) {
    return createElement("div", null, achievements.map((achievement: typeof locked) => createElement(Tile, {
      achievement, appid, detailed: false, onFocus: () => {}, key: achievement.strID,
    })));
  }
  const section = { type: () => createElement(Rail, { achievements: rows, appid: 1, onRequestPriority: () => {} }) };
  const harness = loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx", {
    "@decky/ui": {
      GamepadButton: { OPTIONS: 4 },
      createModuleMapping: (matches: (module: unknown) => boolean) => {
        const remainder = Object.assign(() => {}, { toString: () => "function({nRemaining}){return css().RemainderContainer}" });
        const candidate = { section, remainder };
        return new Map(matches(candidate) ? [["native", candidate]] : []);
      },
      afterPatch: (component: typeof section, key: "type", handler: (args: unknown[], result: ReactElement) => ReactElement) => {
        const original = component[key];
        component[key] = (...args: unknown[]) => handler(args, original());
        return { unpatch: () => { component[key] = original; } };
      },
    },
    "./decky-game-overview-preferences": {
      useDeckyGameOverviewPreferences: (provider: string, gameId: string) => ({
        pinnedAchievementIds: pinned ? ["12"] : [],
        canPin: true, pinnedAchievement: pinned ? { achievementId: "12" } : undefined,
        togglePinnedAchievement: (id: string, mode: string) => { toggles.push([provider, gameId, id, mode]); pinned = !pinned; },
      }),
    },
    "./decky-native-achievement-jump": {
      openNativeSteamAchievements: (destination: unknown) => destinations.push(destination),
      restoreNativeAchievementJumpReturn: () => undefined,
    },
  });
  return { ...harness.exports, controls, toggles, destinations, activate, resolveTarget, Control, section, switchAccount: () => { accountId = "second"; } };
}

function pressY(control: Record<string, any>, is_repeat = false): void {
  control.onOptionsButton({ detail: { is_repeat }, preventDefault() {}, stopPropagation() {} });
}

test("My Achievements grays only locked artwork and adds Y without changing native row positioning", () => {
  const f = fixture();
  function List({ fnRenderAchievement }: { fnRenderAchievement: (row: typeof locked) => ReactElement }) {
    return createElement("div", null, [locked, earned].map((row) => cloneElement(fnRenderAchievement(row), { key: row.strID, style })));
  }
  const page = () => createElement(List, {
    rgUnachieved: [locked], rgAchieved: [earned], fnRenderAchievement: (achievement: typeof locked) => createElement(f.Control, { achievement, onActivate: f.activate }),
  } as React.ComponentProps<typeof List>);
  const content = createElement(page, { appid: 1, accountIDToCompare: 0 } as Record<string, unknown>);
  const global = { id: "global", content };
  const enhance = f.createNativeMyAchievementsEnhancer(f.resolveTarget);
  const tabs = enhance([{ id: "achievements", content }, global]);
  assert.equal(tabs[1], global);
  assert.match(renderToStaticMarkup(tabs[0].content), /filter: grayscale\(1\)/u);
  assert.equal(f.controls[0]?.["data-ac-native-locked-achievement"], true);
  assert.equal(f.controls[0]?.style, style);
  assert.equal(f.controls[0]?.onActivate, f.activate);
  assert.equal(f.controls[0]?.onOptionsActionDescription, "Pin");
  assert.equal(f.controls[1]?.["data-ac-native-locked-achievement"], undefined);
  assert.equal(f.controls[1]?.onOptionsButton, undefined);
  pressY(f.controls[0]!);
  pressY(f.controls[0]!, true);
  assert.deepEqual(f.toggles, [["retroachievements", "42", "12", "hardcore"]]);
  renderToStaticMarkup(tabs[0].content);
  assert.equal(f.controls[2]?.onOptionsActionDescription, "Unpin");
  f.switchAccount();
  pressY(f.controls[2]!);
  assert.equal(f.toggles.length, 1);
});

test("Your Stuff keeps locked tile pinning and routes both locked and earned tiles to their exact native row", () => {
  const f = fixture();
  const [patch] = f.installNativeYourStuffAchievementActions(f.resolveTarget);
  assert.ok(patch);
  renderToStaticMarkup((f.section.type as (props: unknown) => ReactElement)({ details: { unAppID: 1 } }));
  f.controls[0]?.onActivate();
  f.controls[1]?.onClick();
  assert.deepEqual(f.destinations, [
    { appId: 1, targetId: "ra:12", origin: null, surface: "your-stuff", originKey: "ra:12" },
    { appId: 1, targetId: "ra:13", origin: null, surface: "your-stuff", originKey: "ra:13" },
  ]);
  assert.equal(f.controls[0]?.onOptionsActionDescription, "Pin");
  assert.equal(f.controls[1]?.onOptionsButton, undefined);
  pressY(f.controls[0]!);
  assert.deepEqual(f.toggles, [["retroachievements", "42", "12", "hardcore"]]);
  patch.unpatch();
  renderToStaticMarkup(f.section.type());
  assert.equal(f.controls[2]?.onOptionsButton, undefined);
});

test("Your Stuff keeps art square and applies gold only to unlocked achievements below ten percent", () => {
  const f = fixture([locked, earned, { strID: "psn:boundary", bAchieved: true, flAchieved: 10 }]);
  const [patch] = f.installNativeYourStuffAchievementActions(f.resolveTarget);
  const markup = renderToStaticMarkup((f.section.type as (props: unknown) => ReactElement)({ details: { unAppID: 1 } }));
  assert.match(markup, /class="steam-art ac-your-stuff-art ac-your-stuff-art--locked"><img alt="ra:12"/u);
  assert.match(markup, /class="steam-art ac-your-stuff-art ac-your-stuff-art--rare"><img alt="ra:13"/u);
  assert.match(markup, /class="steam-art ac-your-stuff-art"><img alt="psn:boundary"/u);
  assert.match(markup, /flex-shrink: 0/u);
  patch.unpatch();
});

test("native artwork uses Steam’s own lock state and ignores unrelated row icons", () => {
  const imageWithParent = (memoizedProps: unknown) => ({
    __reactFiber$test: { return: { memoizedProps } },
  }) as unknown as HTMLImageElement;
  assert.equal(readNativeAchievementArtworkUnlocked(imageWithParent({ achievement: { api_name: "gog:1" }, unlocked: false })), false);
  assert.equal(readNativeAchievementArtworkUnlocked(imageWithParent({ achievement: { strID: "ra:13" }, unlocked: true })), true);
  assert.equal(readNativeAchievementArtworkUnlocked(imageWithParent({ achievement: { api_name: "psn:2" } })), undefined);
  assert.equal(readNativeAchievementArtworkUnlocked(imageWithParent({ unlocked: false })), undefined);
});

test("native rows use the Y fallback only outside Steam's own pin panel", () => {
  const game = { providerId: "retroachievements", gameId: "42", accountId: "alice", achievementId: "12", mode: "hardcore" };
  const original = { actionDescriptionMap: { 1: { value: "Select" } } };
  let saved: { achievementId: string } | undefined;
  let notifyPinChanged = () => {};
  let resolve = () => game;
  const windowEvents = new Map<string, (event: unknown) => void>();
  const documentEvents = new Map<string, () => void>();
  let frame: (() => void) | undefined;
  interface PanelFiber { memoizedProps?: { setPinnedAchievements: () => void }; return?: PanelFiber }
  const pinPanel: PanelFiber = { memoizedProps: { setPinnedAchievements: Object.assign(() => {}, { [nativeRaPinSetter]: true }) } };
  const achievementFiber = { memoizedProps: {
    appid: 1, achievement: { api_name: "ra:12" }, unlockedForSelf: false, progress: { unlocked: false }, compareTo: {},
  }, return: undefined as PanelFiber | undefined };
  const row = { closest: () => row, __reactFiber$fixture: undefined as unknown };
  const node = {
    m_element: row, m_Properties: original,
    BTakeFocus: () => true, BHasFocus: () => true,
    GetActiveActionDescriptions() { return this.m_Properties.actionDescriptionMap; },
    SetProperties(props: typeof original) { this.m_Properties = props; },
  };
  row.__reactFiber$fixture = { return: { memoizedProps: { value: node }, return: achievementFiber } };
  const document = {
    activeElement: row, querySelector: () => null,
    addEventListener: (name: string, callback: () => void) => documentEvents.set(name, callback),
    removeEventListener: (name: string) => documentEvents.delete(name),
    defaultView: {
      addEventListener: (name: string, callback: (event: unknown) => void) => windowEvents.set(name, callback),
      removeEventListener: (name: string) => windowEvents.delete(name),
      requestAnimationFrame(callback: () => void) { frame = callback; return 1; },
      cancelAnimationFrame() { frame = undefined; },
    },
  };
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx", {
    "@decky/ui": { GamepadButton: { OPTIONS: 4 } },
    "./decky-game-overview-preferences": {
      isAchievementPinned: (_target: unknown, id: string) => saved?.achievementId === id,
      pinAchievement(_target: unknown, achievementId: string) { saved = { achievementId }; notifyPinChanged(); },
      unpinAchievement() { saved = undefined; notifyPinChanged(); },
      subscribeToPinnedAchievementChanges(callback: () => void) { notifyPinChanged = callback; return () => {}; },
    },
  });
  const cleanup = exports.observeNativeQueryAchievementActions(document, () => 1, () => resolve());
  const description = () => (node.m_Properties.actionDescriptionMap as Record<number, { value: string }>)[4]?.value;
  const press = () => windowEvents.get("vgp_onbuttondown")!({ detail: { button: 4 }, preventDefault() {}, stopPropagation() {} });
  frame!();
  assert.equal(description(), "Pin");
  assert.equal(node.m_Properties.actionDescriptionMap[1].value, "Select");
  press(); frame!();
  assert.equal(saved?.achievementId, "12"); assert.equal(description(), "Unpin");
  resolve = () => ({ ...game, accountId: "other" });
  press(); assert.ok(saved, "an account switch invalidates the previously shown action");
  resolve = () => game;
  press(); frame!();
  assert.equal(saved, undefined); assert.equal(description(), "Pin");
  saved = { achievementId: "12" };
  let panelAncestor = pinPanel;
  // Steam's pinned section adds virtualized row layers between the achievement and the native pin panel.
  for (let depth = 0; depth < 60; depth++) panelAncestor = { return: panelAncestor };
  achievementFiber.return = panelAncestor;
  documentEvents.get("vgp_onfocus")!(); frame!();
  assert.equal(description(), undefined, "Steam's integrated panel owns the pin action even in its nested pinned section");
  press();
  assert.equal(saved?.achievementId, "12", "Y cannot unpin when Steam owns the row");
  achievementFiber.return = undefined;
  saved = undefined;
  documentEvents.get("vgp_onfocus")!(); frame!();
  assert.equal(description(), "Pin", "other RA rows keep the fallback action");
  resolve = () => ({ ...game, providerId: "steam" });
  documentEvents.get("vgp_onfocus")!(); frame!();
  assert.equal(description(), undefined, "ordinary Steam rows use Steam's own action");
  cleanup();
  assert.equal(node.m_Properties, original);
  assert.equal(windowEvents.size + documentEvents.size, 0);
});
