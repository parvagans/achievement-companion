import assert from "node:assert/strict";
import test from "node:test";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "../src/platform/decky/decky-viewport-diagnostics-build";
import { readDeckyViewportDiagnostic } from "../src/platform/decky/decky-viewport-diagnostics";

class FixtureElement {
  constructor(readonly clientWidth: number, readonly clientHeight: number) {}
}

function fixture(windowWidth: number, windowHeight: number, scale: number) {
  const document = { body: {}, defaultView: {
    innerWidth: windowWidth, innerHeight: windowHeight, devicePixelRatio: scale, HTMLElement: FixtureElement,
    getComputedStyle: (element: { overflowY?: string }) => ({ overflowY: element.overflowY ?? "visible" }),
  } };
  const pane = Object.assign(new FixtureElement(1196, 614), {
    parentElement: document.body, overflowY: "auto",
    querySelector: () => ({ getAttribute: () => "expanded" }),
  });
  const anchor = (parentElement: unknown, themed = false) => ({
    ownerDocument: document, parentElement, closest: () => themed ? pane : null,
  }) as unknown as HTMLElement;
  return { pane, anchor };
}

test("viewport diagnostics default to disabled and measure the supplied Steam window and actual pane", () => {
  assert.equal(DECKY_VIEWPORT_DIAGNOSTICS, false);
  const { anchor, pane } = fixture(1280, 720, 1.50000004);
  const report = readDeckyViewportDiagnostic(anchor(pane, true), "my-achievements");
  assert.equal(report?.area, pane);
  assert.equal(report?.text, "Viewport 1280 × 720 CSS px · Scale 1.5×\nPane 1196 × 614 · Layout expanded");
  assert.equal(readDeckyViewportDiagnostic(anchor(pane), "quick-access")?.text.endsWith("· Layout compact"), true);
});

test("an in-game overlay measures the sibling scroll pane, and other surfaces report their content fallback", () => {
  const { anchor, pane } = fixture(854, 534, 1.5);
  const overlayScope = { childElementCount: 2, parentElement: null, querySelector: () => null };
  const header = { parentElement: overlayScope, nextElementSibling: pane };
  const content = Object.assign(new FixtureElement(600, 450), { parentElement: header });
  const overlay = readDeckyViewportDiagnostic(anchor(content), "in-game-overlay");
  assert.equal(overlay?.area, pane);
  assert.equal(overlay?.text, "Viewport 854 × 534 CSS px · Scale 1.5×\nPane 1196 × 614 · Layout compact");
  const fullScreen = readDeckyViewportDiagnostic(anchor(content), "full-screen");
  assert.equal(fullScreen?.area, content);
  assert.equal(fullScreen?.text, "Viewport 854 × 534 CSS px · Scale 1.5×\nContent 600 × 450");
});
