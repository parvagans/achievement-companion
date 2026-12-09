import assert from "node:assert/strict";
import test from "node:test";
import { renderCompactProfileHeader } from "./helpers/compact-profile-header-render";

test("both providers render a fixed utility control and explicitly sized image independent of resolution", () => {
  for (const provider of ["Steam", "RetroAchievements"]) for (const focused of [false, true]) {
    const { html, control } = renderCompactProfileHeader({ provider, focused, avatar: "https://example.invalid/avatar-1024.png", currentGame: provider === "RetroAchievements" });
    assert.equal(control.style.height, 38);
    assert.equal(control.style.minHeight, 38);
    assert.equal(control.style.maxHeight, 38);
    assert.equal(control.style.width, 38);
    assert.equal(control.style.whiteSpace, "nowrap");
    assert.match(html, /grid-template-columns:minmax\(0, 1fr\) auto/u);
    assert.match(html, /<img[^>]*width="24" height="24"/u);
    assert.match(html, /data-ac-compact-profile-avatar[^>]*width:24px;min-width:24px;max-width:24px;height:24px;min-height:24px;max-height:24px;flex:0 0 24px/u);
    assert.match(html, /object-fit:cover/u);
    assert.doesNotMatch(html, />Profile<\//u);
    assert.match(html, /aria-label="Pinned Achievements"/u);
    assert.match(html, /<svg width="20" height="20"/u);
    assert.doesNotMatch(html, />Account name/u);
    assert.ok(control["aria-label"].includes(provider));
    assert.ok(html.includes(provider === "Steam" ? "CONTINUE PLAYING" : "CURRENT GAME"));
  }
});

test("missing avatar keeps the fixed frame and useful fallback", () => {
  const { html } = renderCompactProfileHeader();
  assert.doesNotMatch(html, /<img/u);
  assert.match(html, />AN<\/span>/u);
  assert.match(html, /flex:0 0 24px/u);
});

test("the RA panel header uses the inset focus ring with both existing shortcuts", () => {
  const { html, control, pinnedControl } = renderCompactProfileHeader({
    provider: "RetroAchievements", quietSection: true, focused: true,
  });
  assert.match(html, />Continue Playing<\//u);
  assert.match(html, /aria-label="Pinned Achievements"/u);
  assert.equal(control.style.outlineOffset, -2);
  assert.equal(pinnedControl.style.outlineOffset, -2);
  assert.equal(control.style.width, 38);
  assert.doesNotMatch(html, />Account name/u);
});

test("both QAM Home headers use the ACDS pin and profile icons on 44 pixel shortcuts", () => {
  for (const provider of ["RetroAchievements", "Steam"]) {
    const { html, control, pinnedControl } = renderCompactProfileHeader({ provider, homeTitle: "Home" });
    assert.ok(html.includes(`<span>${provider}</span><h2>Home</h2>`));
    assert.match(html, /data-ac-qam-design-icon="pin"/u);
    assert.match(html, /data-ac-qam-design-icon="user-round"/u);
    assert.equal(control.style.width, 44);
    assert.equal(pinnedControl.style.width, 44);
    assert.equal(control.onOKActionDescription, "Open Profile");
    assert.equal(pinnedControl.onOKActionDescription, "Pinned Achievements");
  }
});

test("shortcut retains activation, Back, focus checkpoint and preferred entry contracts", () => {
  const events: unknown[] = [];
  const rendered = renderCompactProfileHeader({ onActivate: () => events.push("open"), onCancel: () => events.push("back"), onActivated: (node) => events.push(node), onFocused: (node) => events.push(node) });
  const node = {} as HTMLDivElement;
  rendered.attach(node);
  rendered.control.onActivate();
  rendered.control.onCancel();
  rendered.control.onGamepadFocus();
  assert.deepEqual(events, [node, "open", "back", node]);
  assert.equal(rendered.control.preferredFocus, true);
  assert.equal(rendered.control.onOKActionDescription, "Open Profile");
});

test("header thumbtack opens the viewer with its own semantic checkpoint", () => {
  const events: unknown[] = [];
  const rendered = renderCompactProfileHeader({ onOpenPinned: (node) => events.push(node), onActivated: () => events.push("checkpoint") });
  const node = {} as HTMLDivElement;
  rendered.attachPinned(node);
  rendered.pinnedControl.onActivate();
  assert.deepEqual(events, ["checkpoint", node]);
  assert.equal(rendered.pinnedControl.onOKActionDescription, "Pinned Achievements");
  assert.equal(rendered.pinnedControl.style.width, 38);
  assert.equal(rendered.pinnedControl.style.height, 38);
  assert.equal(rendered.pinnedControl.style.background, "transparent");
});

test("Steam/Decky profile headers use the native section and labeled actions for both providers", () => {
  for (const provider of ["Steam", "RetroAchievements"]) {
    const currentGame = provider === "RetroAchievements";
    const { html, control, pinnedControl } = renderCompactProfileHeader({ provider, native: true, currentGame });
    assert.ok(html.includes(currentGame ? "<section><h2>Current Game</h2>" : "<section><h2>Continue Playing</h2>"));
    assert.match(html, /data-ac-native-compact-profile-header="true"/u);
    assert.equal((html.match(/<button /gu) ?? []).length, 2);
    assert.match(html, /<button aria-label="Pinned Achievements">.*Pinned Achievements.*<\/button>/u);
    assert.match(html, /<button aria-label="Open [^"]+ profile full-screen for [^"]+">.*Open Profile.*<\/button>/u);
    assert.equal(control["aria-label"], "Open " + provider + " profile full-screen for Account name must not appear visually");
    assert.equal(control.onOKActionDescription, "Open Profile");
    assert.equal(control.preferredFocus, true);
    assert.equal(pinnedControl.onOKActionDescription, "Pinned Achievements");
    assert.equal(pinnedControl.preferredFocus, false);
  }
});

test("Steam/Decky profile and pin buttons report their own focus and activation targets and keep Back", () => {
  for (const provider of ["Steam", "RetroAchievements"]) {
    const events: unknown[] = [];
    const rendered = renderCompactProfileHeader({
      provider, native: true,
      onActivated: (node) => events.push(["activate", node]),
      onFocused: (node) => events.push(["focus", node]),
      onActivate: () => events.push("open profile"),
      onOpenPinned: (node) => events.push(["open pins", node]),
      onCancel: () => events.push("back"),
    });
    const profile = rendered.nativeTarget("profile button");
    const pinned = rendered.nativeTarget("pinned achievements button");
    rendered.attach(profile);
    rendered.attachPinned(pinned);

    rendered.control.onGamepadFocus({ currentTarget: profile });
    rendered.control.onClick({ currentTarget: profile });
    rendered.nativeGroup.onCancel({ preventDefault() {}, stopPropagation() {} });
    rendered.pinnedControl.onGamepadFocus({ currentTarget: pinned });
    rendered.pinnedControl.onClick({ currentTarget: pinned });
    rendered.nativeGroup.onCancel({ preventDefault() {}, stopPropagation() {} });

    assert.deepEqual(events, [
      ["focus", profile], ["activate", profile], "open profile", "back",
      ["focus", pinned], ["activate", pinned], ["open pins", pinned], "back",
    ]);
  }
});
