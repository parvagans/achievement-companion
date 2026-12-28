import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const route = "/library/app/2147483651";

test("View in Library resumes Steam's own selection only on the requested page", () => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "location");
  const location = { pathname: "/routes/library/home" };
  const calls: string[] = [];
  let now = 0;
  let next: (() => void) | undefined;
  const owner = {
    document: { hidden: false, hasFocus: () => false },
    focus: () => { calls.push("window"); },
    performance: { now: () => now },
    requestAnimationFrame: (fn: () => void) => { next = fn; },
  };
  const frame = () => {
    const run = next;
    next = undefined;
    assert.ok(run);
    run();
  };
  let active = false;
  const element = { isConnected: true, getAttribute: () => "button" };
  const tree = {
    m_window: owner,
    GetLastFocusedNode: () => ({ Element: element, BTakeFocus: () => calls.push("play") }),
    m_context: {
      m_LastActiveFocusNavTree: undefined as unknown,
      BIsActive: () => active,
      SetActive: (value: boolean, window: unknown) => {
        assert.equal(window, owner);
        assert.equal(value, true);
        calls.push("context");
      },
    },
  };
  const { acResumeLibraryFocus } = loadLocalComponent("src/platform/decky/ac-add-game-focus.ts", {
    "./decky-gamepad-navigation": { readDeckyGamepadNavigationTrees: () => [tree] },
  }).exports;
  try {
    Object.defineProperty(globalThis, "location", { configurable: true, value: location });
    acResumeLibraryFocus(owner, route);
    frame();
    location.pathname = "/routes" + route;
    frame();
    assert.deepEqual(calls, []);
    tree.m_context.m_LastActiveFocusNavTree = tree;
    frame();
    assert.deepEqual(calls, ["window", "context", "play"]);
    assert.equal(next, undefined);

    active = true;
    acResumeLibraryFocus(owner, route);
    frame();
    assert.deepEqual(calls, ["window", "context", "play"]);

    active = false;
    element.isConnected = false;
    acResumeLibraryFocus(owner, route);
    frame();
    location.pathname = "/routes/library/home";
    frame();
    assert.equal(next, undefined);
    acResumeLibraryFocus(owner, route);
    now = 5000;
    frame();
    assert.equal(next, undefined);
    assert.deepEqual(calls, ["window", "context", "play"]);
  } finally {
    if (prior) Object.defineProperty(globalThis, "location", prior);
    else Reflect.deleteProperty(globalThis, "location");
  }
});
