import assert from "node:assert/strict";
import test from "node:test";
import { guardNativeLibraryScroll } from "../src/platform/decky/decky-native-library-scroll";

test("the handheld Library only suspends the inactive sale block until the last pane leaves", () => {
  const condition = "screen and (width <= 910px)";
  const selectorText = "html.responsive:not(.GamepadMode) .PaginationPillsPage .SaleSectionLabelCtn > :has(> .child)";
  const media = { mediaText: condition };
  const cssRules = Array.from({ length: 4 }, () => ({ selectorText }));
  const rule = { media, cssRules, type: 4 };
  let handheld = false;
  const doc = {
    defaultView: { matchMedia: () => ({ matches: handheld }) },
    querySelector: (selector: string) => selector === ".BasicUI.GamepadMode" ? {} : null,
    styleSheets: [{ href: "https://steamloopback.host/css/chunk.css", cssRules: [rule] }],
  } as unknown as Document;
  assert.equal(guardNativeLibraryScroll(doc), undefined);
  handheld = true;
  cssRules[0]!.selectorText += ", .other";
  assert.equal(guardNativeLibraryScroll(doc), undefined);
  cssRules[0]!.selectorText = selectorText;
  const game = guardNativeLibraryScroll(doc);
  const achievements = guardNativeLibraryScroll(doc);
  assert.equal(media.mediaText, "not all");
  game!();
  game!();
  assert.equal(media.mediaText, "not all");
  achievements!();
  assert.equal(media.mediaText, condition);
  const release = guardNativeLibraryScroll(doc);
  media.mediaText = "print";
  release!();
  assert.equal(media.mediaText, "print");
});
import { attachNativeConsoleAchievementPage } from "../src/platform/decky/decky-native-console-achievement-backdrop";

test("held vertical input follows virtual rows without moving tabs or intercepting taps", () => {
  for (const overlay of [true, false]) {
    const anchor = { ownerDocument: { defaultView: {} }, isConnected: true } as HTMLElement;
    let listener: ((e: unknown) => void) | undefined;
    let follows = 0;
    const row = { scrollIntoView(options: ScrollIntoViewOptions) {
      assert.equal(options.block, "center");
      assert.equal(options.behavior, "instant");
      follows++;
    } };
    const scope = {
      contains: () => true, setAttribute() {}, removeAttribute() {},
      addEventListener(_: string, fn: typeof listener) { listener = fn; },
      removeEventListener(_: string, fn: typeof listener) { if (fn === listener) listener = undefined; },
    } as unknown as HTMLElement;
    const release = attachNativeConsoleAchievementPage(anchor, "n64", overlay ? scope : undefined, scope);
    const target = { closest: () => ({ closest: () => row }) };
    listener!({ target, detail: { button: 10, is_repeat: false } });
    listener!({ target, detail: { button: 11, is_repeat: true } });
    assert.equal(follows, 0);
    for (const button of [9, 10]) listener!({ target, detail: { button, is_repeat: true } });
    assert.equal(follows, 2);
    release!();
    assert.equal(listener, undefined);
  }
});

test("the adjacent-row guard is scoped to the unused Steam selector, even on a wide display", () => {
  const local = ".item:hover .line > :first-child, .item:focus-within .line > :first-child";
  const original = local + ", [data-index]:has(+ [data-index] .item:hover, + [data-index] .item:focus-within) .line > :first-child";
  const rule = { type: 1, selectorText: original };
  let used = true;
  const doc = {
    defaultView: { matchMedia: () => ({ matches: false }) },
    querySelector: () => used ? {} : null,
    styleSheets: [{ href: "https://steamloopback.host/css/other.css", cssRules: [rule] }],
  } as unknown as Document;
  assert.equal(guardNativeLibraryScroll(doc), undefined);
  used = false;
  const first = guardNativeLibraryScroll(doc);
  const second = guardNativeLibraryScroll(doc);
  assert.equal(rule.selectorText, local);
  first!();
  first!();
  assert.equal(rule.selectorText, local);
  second!();
  assert.equal(rule.selectorText, original);
  const release = guardNativeLibraryScroll(doc);
  rule.selectorText = ".changed";
  release!();
  assert.equal(rule.selectorText, ".changed");
});
