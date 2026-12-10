import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  registerCompactProviderCancelCallback,
  removeDeckyCompactCancelBridges,
  setDeckyCompactCancelBridgesEnabled,
} from "../src/platform/decky/decky-compact-cancel-bridge";
import { components } from "./helpers/decky-component-declarations";
const bootstrapSource = readFileSync("src/platform/decky/bootstrap.tsx", "utf8");
const qamGameSource = readFileSync("src/platform/decky/decky-qam-game.tsx", "utf8");

test("QAM games use provider entry refresh and keep their return route", () => {
  const gameSource = qamGameSource.slice(0, qamGameSource.indexOf("export function DeckyQamGameAchievement"));
  assert.doesNotMatch(gameSource, /onRefresh|qamGameRefresh/u);
  assert.match(bootstrapSource, /<GameDetailScreen[\s\S]+onBackToDashboard=\{\(\) => \{\s*returnFromCompactDestination\(\)/u);
});

test("QAM achievement details open at the top and place distinct Up Next and pin actions in their header", () => {
  const detailSource = qamGameSource.slice(qamGameSource.indexOf("export function DeckyQamGameAchievement"));
  assert.match(detailSource, /if \(pane\) pane\.scrollTop = 0;/u);
  assert.match(bootstrapSource, /resetOnEntry=\{detail === undefined\}\s*>\s*\{detail !== undefined \? \(\s*<DeckyQamGameAchievement/u);
  assert.match(detailSource, /const moveFromDetail = \(event: GamepadEvent\)[\s\S]+if \(scrollGameContent\(event, facts\.current, true\)\) return;[\s\S]+DIR_UP\)[\s\S]+moveDeckyQamHomeFocus\(event, upNextAction\.current \?\? pinAction\.current\)/u);
  assert.match(detailSource, /const moveFromAction = \(event: GamepadEvent\)[\s\S]+DIR_DOWN\) moveDeckyQamHomeFocus\(event, content\.current\)/u);
  assert.match(detailSource, /role="region"[\s\S]+noFocusRing[\s\S]+onGamepadDirection=\{moveFromDetail\}/u);
  assert.doesNotMatch(detailSource, /onOptionsButton|qamGoToTop/u);
  assert.match(detailSource, /<DeckyQamBrowseHeader[^>]+>[\s\S]+setQamUpNext[\s\S]+name="target"[\s\S]+toggleQamPinnedAchievement[\s\S]+name="pin"[\s\S]+<\/DeckyQamBrowseHeader>/u);
});

test("QAM snap scrolling centers the focused row below Decky's title and above the preview", async () => {
  const pane = { clientTop: 0, clientHeight: 440, scrollTop: 160, getBoundingClientRect: () => ({ top: 14 }) };
  const { centerDeckyQamBrowseTarget } = await components("decky-qam-browse-ui.tsx", ["alignDeckyQamBrowseTarget", "centerDeckyQamBrowseTarget"], {
    findDeckyScrollContainerAncestor: () => pane,
    getDeckyPinnedHeaderBottom: () => 48,
  });
  let adjust: () => void = () => assert.fail("focus must request a frame");
  let focused = true;
  const surface = { querySelector: () => ({ getBoundingClientRect: () => ({ height: 96 }) }) };
  const row = {
    isConnected: true,
    matches: () => focused,
    ownerDocument: { defaultView: { requestAnimationFrame: (fn: () => void) => { adjust = fn; } } },
    getBoundingClientRect: () => ({ top: 280, bottom: 342 }),
    closest: () => surface,
  };
  centerDeckyQamBrowseTarget(row);
  adjust();
  assert.equal(pane.scrollTop, 268);
  centerDeckyQamBrowseTarget(row);
  focused = false;
  adjust();
  assert.equal(pane.scrollTop, 268);
});

test("one controller step exposes the complete facts board, while Up resets the top without moving focus", async () => {
  const pane = { clientTop: 0, clientHeight: 440, scrollTop: 0, scrollHeight: 530, getBoundingClientRect: () => ({ top: 14 }) };
  const directions = { DIR_DOWN: "down", DIR_UP: "up" };
  const document = {};
  const sounds: unknown[] = [];
  const { scrollGameContent } = await components("decky-qam-game.tsx", ["scrollGameContent"], {
    findDeckyScrollContainerAncestor: () => pane,
    GamepadButton: directions,
    playDeckySteamNavigationSound: (owner: unknown) => { sounds.push(owner); },
  });
  const facts = {
    ownerDocument: document,
    getBoundingClientRect: () => ({ top: (514 / 3) - pane.scrollTop, bottom: (1498 / 3) - pane.scrollTop }),
  };
  const press = (button: string, retainBottomFocus: boolean, repeat = false): boolean => {
    let consumed = false;
    scrollGameContent({ detail: { button, is_repeat: repeat }, preventDefault: () => { consumed = true; }, stopPropagation: () => {} }, facts, retainBottomFocus);
    return consumed;
  };
  assert.ok(facts.getBoundingClientRect().bottom > 454);
  assert.equal(press(directions.DIR_DOWN, true, true), true);
  assert.equal(pane.scrollTop, 0);
  assert.equal(press(directions.DIR_DOWN, true), true);
  assert.equal(pane.scrollTop, 46);
  assert.ok(facts.getBoundingClientRect().bottom < 454);
  assert.equal(press(directions.DIR_DOWN, true), true, "achievement details hold focus at the lower edge");
  assert.equal(press(directions.DIR_DOWN, false), false, "game overview hands off to related game controls at the lower edge");
  assert.equal(press(directions.DIR_UP, true), true);
  assert.equal(pane.scrollTop, 0);
  assert.equal(press(directions.DIR_UP, true), false, "from the top regular focus can reach header buttons");
  assert.deepEqual(sounds, [document, document], "only actual position changes play the navigation sound");
});

test("QAM browse rows play a Steam navigation cue only after taking focus", async () => {
  const ownerDocument = {};
  const sibling = { matches: () => true };
  const row = { ownerDocument, nextElementSibling: sibling, closest: () => null };
  let canTakeFocus = true;
  const steps: string[] = [];
  const { moveDeckyQamBrowseRowFocus } = await components("decky-qam-browse-ui.tsx", ["moveDeckyQamBrowseRowFocus"], {
    GamepadButton: { DIR_UP: "up", DIR_DOWN: "down", DIR_LEFT: "left" },
    takeDeckySteamGamepadFocus: (target: unknown) => {
      assert.equal(target, sibling);
      return canTakeFocus;
    },
    playDeckySteamNavigationSound: (document: unknown) => {
      assert.equal(document, ownerDocument);
      steps.push("sound");
    },
  });
  const event = { currentTarget: row, detail: { button: "down" },
    preventDefault: () => { steps.push("prevent"); }, stopPropagation: () => { steps.push("stop"); } };
  moveDeckyQamBrowseRowFocus(event);
  canTakeFocus = false;
  moveDeckyQamBrowseRowFocus(event);
  assert.deepEqual(steps, ["prevent", "stop", "sound"]);
});

test("Steam compact game B handler is scoped to the mounted view instead of requiring a visible Back action", () => {
  const ownerWindow = new EventTarget() as Window;
  const ownerDocument = { defaultView: ownerWindow, querySelectorAll: () => [] } as unknown as Document;
  const createVisibleElement = () => ({
    ownerDocument,
    isConnected: true,
    getClientRects: () => [{}],
  }) as unknown as Element;
  const calls: string[] = [];

  try {
    const removeOld = registerCompactProviderCancelCallback(createVisibleElement(), () => calls.push("old"));
    registerCompactProviderCancelCallback(createVisibleElement(), () => calls.push("latest"));
    removeOld();

    const firstEvent = new Event("vgp_oncancel", { cancelable: true });
    ownerWindow.dispatchEvent(firstEvent);
    assert.deepStrictEqual(calls, ["latest"]);
    assert.equal(firstEvent.defaultPrevented, true);

    setDeckyCompactCancelBridgesEnabled(false);
    ownerWindow.dispatchEvent(new Event("vgp_oncancel", { cancelable: true }));
    assert.deepStrictEqual(calls, ["latest"]);
  } finally {
    removeDeckyCompactCancelBridges();
    setDeckyCompactCancelBridgesEnabled(true);
  }
});
