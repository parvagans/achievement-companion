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

test("QAM achievement details center on the facts without a focus ring and expose native Y", () => {
  const detailSource = qamGameSource.slice(qamGameSource.indexOf("export function DeckyQamGameAchievement"));
  assert.match(detailSource, /centerDeckyQamBrowseTarget\(facts\.current, content\.current\)/u);
  assert.match(detailSource, /alignDeckyQamBrowseTarget\(metrics\);\s+const stopFocusRequest/u);
  assert.match(bootstrapSource, /resetOnEntry=\{detail === undefined\}\s*>\s*\{detail !== undefined \? \(\s*<DeckyQamGameAchievement/u);
  assert.match(detailSource, /role="region"[\s\S]+noFocusRing[\s\S]+onGamepadFocus=\{centerDetail\}/u);
  assert.match(detailSource, /onOptionsActionDescription=\{t\("qamGoToTop"\)\} onOptionsButton=\{goToTop\}/u);
  assert.match(detailSource, /scrollDeckyFocusTargetToTop\(target/u);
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

test("QAM detail entry centers late-loaded facts before controller focus is assigned", async () => {
  const pane = { clientTop: 0, clientHeight: 440, scrollTop: 0, getBoundingClientRect: () => ({ top: 14 }) };
  const { alignDeckyQamBrowseTarget } = await components("decky-qam-browse-ui.tsx", ["alignDeckyQamBrowseTarget"], {
    findDeckyScrollContainerAncestor: () => pane,
    getDeckyPinnedHeaderBottom: () => 48,
  });
  const facts = {
    isConnected: true,
    closest: () => null,
    getBoundingClientRect: () => ({ top: (514 / 3) - pane.scrollTop, bottom: (1498 / 3) - pane.scrollTop }),
  };
  assert.ok(facts.getBoundingClientRect().bottom > 454);
  alignDeckyQamBrowseTarget(facts);
  assert.ok(Math.abs(pane.scrollTop - (253 / 3)) < 0.001);
  assert.ok(facts.getBoundingClientRect().bottom < 454);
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
