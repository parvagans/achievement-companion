import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { components } from "./helpers/decky-component-declarations";

test("LT and RT cycle community scopes from the modal header and skip Safety", async () => {
  const root = new EventTarget();
  const panel = { closest: () => root };
  const GamepadButton = { TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8, BUMPER_RIGHT: 6 };
  let cleanup: () => void = () => {};
  let selection: string | undefined;
  let sounds = 0;
  let handler: { current: unknown } | undefined;
  const { onCommunityScopeTrigger, useCommunityScopeTriggers } = await components(
    "ac-community-player-controls.tsx",
    ["communityScopes", "onCommunityScopeTrigger", "useCommunityScopeTriggers"],
    {
      GamepadButton,
      useRef: (initial: unknown) => handler ??= { current: initial },
      useEffect: (run: () => () => void) => { cleanup = run(); },
      playDeckySteamNavigationSound: () => sounds++,
    },
  );
  const event = (button: number, is_repeat = false) => new CustomEvent("vgp_onbuttondown", {
    detail: { button, is_repeat }, cancelable: true,
  });
  const choose = (scope: string) => { selection = scope; };

  onCommunityScopeTrigger(event(GamepadButton.TRIGGER_LEFT), "community", choose);
  assert.equal(selection, "friends");
  onCommunityScopeTrigger(event(GamepadButton.TRIGGER_RIGHT), "hidden", choose);
  assert.equal(selection, "community");

  useCommunityScopeTriggers({ current: panel }, "following", choose);
  assert.equal(root.dispatchEvent(event(GamepadButton.TRIGGER_RIGHT)), false);
  assert.equal(selection, "friends");
  assert.equal(root.dispatchEvent(event(GamepadButton.TRIGGER_RIGHT, true)), false);
  assert.equal(root.dispatchEvent(event(GamepadButton.BUMPER_RIGHT)), true);
  assert.equal(sounds, 1);
  cleanup();
  assert.equal(root.dispatchEvent(event(GamepadButton.TRIGGER_LEFT)), true);
  assert.equal(selection, "friends");
});

test("scope controls show LT and RT hints and keep the Safety button accessible", async () => {
  const { CommunityScopes } = await components("ac-community-player-controls.tsx", ["CommunityScopes"], {
    createElement, Fragment, Focusable: "div", CommunityButton: "button", DeckyQamDesignIcon: () => null,
  });
  const options = [
    { value: "community", label: "Global" },
    { value: "following", label: "Following" },
    { value: "friends", label: "Friends" },
    { value: "hidden", label: "Safety", icon: "settings" },
  ];
  const render = (items: typeof options) => renderToStaticMarkup(createElement(CommunityScopes, {
    value: "following", label: "Players", options: items, onChange: () => {},
  }));
  assert.match(render(options), /<kbd[^>]*>LT<\/kbd>.*<button[^>]*tabindex="-1"[^>]*>Global<\/button>.*Following.*Friends.*<kbd[^>]*>RT<\/kbd>.*aria-label="Safety"/);
  assert.match(render(options.slice(0, -1)), /<kbd[^>]*>LT<\/kbd>.*Global.*Following.*Friends.*<kbd[^>]*>RT<\/kbd>/);
});
