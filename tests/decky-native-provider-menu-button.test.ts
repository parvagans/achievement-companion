import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

test("Steam/Decky provider actions use the native DialogButton for focus and activation", () => {
  const button = () => null;
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-provider-menu-button.tsx", {
    "@decky/ui": { DialogButton: button },
  });
  const calls: string[] = [];
  const initialFocusTarget = () => {};
  const provider = exports.DeckyNativeProviderMenuButton({
    label: "RetroAchievements",
    ariaLabel: "RetroAchievements provider, configured",
    description: "Configured",
    preferredFocus: true,
    elementRef: initialFocusTarget,
    onFocused: () => calls.push("focus"),
    onSelect: () => calls.push("select"),
  });
  assert.equal(provider.type, button);
  assert.equal(provider.ref, initialFocusTarget);
  assert.equal(provider.props.preferredFocus, true);
  assert.equal(provider.props.focusable, true);
  assert.equal(provider.props["aria-label"], "RetroAchievements provider, configured");
  assert.equal(provider.props.children[1].props.children[1].props.children, "Configured");
  assert.equal(provider.props.style.textAlign, "start");
  assert.equal(provider.props.style.paddingInline, undefined, "the native button supplies its own inset");
  assert.equal(provider.props.style.background, undefined);
  assert.equal(typeof provider.props.onGamepadFocus, "function");
  assert.equal(provider.props.onActivate, undefined, "Steam handles controller activation through the native click path");
  provider.props.onClick({ currentTarget: {} });
  assert.deepEqual(calls, ["select"]);

  const support = exports.DeckyNativeProviderMenuButton({
    label: "Support on Ko-fi", link: true, onSelect: () => calls.push("support"),
  });
  assert.equal(support.props.role, "link");
  assert.equal(support.props["data-ac-qam-support-action"], "Support on Ko-fi");
  support.props.onClick({ currentTarget: {} });
  assert.deepEqual(calls, ["select", "support"]);
});
