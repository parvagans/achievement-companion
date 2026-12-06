import assert from "node:assert/strict";
import test from "node:test";
import { createElement, forwardRef, useRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDeckyCompactParentDestination } from "../src/platform/decky/decky-compact-navigation";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { components } from "./helpers/decky-component-declarations";

type Destination =
  | { readonly kind: "provider-menu"; readonly page: "hub"; readonly returnFocus?: "appearance" | "updates" }
  | { readonly kind: "provider-menu"; readonly page: "appearance" | "updates" };

interface Action {
  readonly label: string;
  readonly onSelect: () => void;
  readonly elementRef?: (node: HTMLDivElement | null) => void;
  readonly preferredFocus?: boolean;
  readonly expanded?: boolean;
  readonly link?: boolean;
}

function renderProviderMenu(destination: Destination) {
  const actions: Action[] = [];
  const calls: string[] = [];
  const updates: Array<{ readonly compact?: boolean; readonly native?: boolean }> = [];
  const focusRequests: Array<HTMLElement | null> = [];
  const cancelActions: Array<() => void> = [];
  let closeProviderSettings: (() => void) | undefined;
  const PanelSection = ({ title, children }: { readonly title?: string; readonly children?: ReactNode }) =>
    createElement("section", null, title === undefined ? null : createElement("h2", null, title), children);
  const Focusable = forwardRef<HTMLDivElement, { readonly children?: ReactNode; readonly onCancel: () => void }>(
    ({ children, onCancel }, ref) => {
      cancelActions.push(onCancel);
      return createElement("div", { ref }, children);
    },
  );
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-provider-menu-page.tsx", {
    "@decky/ui": { PanelSection, Focusable },
    react: { useLayoutEffect: () => {}, useRef },
    "./decky-scroll-viewport": { TopAlignedScrollViewport: ({ children }: { readonly children?: ReactNode }) => children },
    "./decky-steam-gamepad-focus": {
      requestDeckySteamGamepadFocusAfterMount: (target: HTMLElement | null) => focusRequests.push(target),
    },
    "./decky-native-provider-menu-button": {
      DeckyNativeProviderMenuButton(action: Action) {
        actions.push(action);
        return createElement("button", null, action.label);
      },
    },
    "./decky-update-settings-panel": {
      DeckyUpdateSettingsPanel(props: { readonly compact?: boolean; readonly native?: boolean }) {
        updates.push({ compact: props.compact, native: props.native });
        return createElement("div", null, "Update controls");
      },
    },
  });

  const markup = renderToStaticMarkup(createElement(exports.DeckyNativeProviderMenuPage, {
    destination,
    appearance: createElement("div", null, "Appearance controls"),
    onBack: () => calls.push("back"),
    onOpenPage: (page: string) => calls.push(`open:${page}`),
    onProviderSettings: (onClose: () => void) => {
      calls.push("provider-settings");
      closeProviderSettings = onClose;
    },
    onOpenLatestRelease: () => calls.push("latest-release"),
    onOpenGitHub: () => calls.push("github"),
    onOpenKoFi: () => calls.push("kofi"),
  }));

  return { markup, actions, calls, updates, focusRequests, cancelActions, closeProviderSettings: () => closeProviderSettings?.() };
}

test("Steam/Decky settings hub keeps every action reachable without inline disclosures", () => {
  const { markup, actions, calls, updates, focusRequests, closeProviderSettings } = renderProviderMenu({ kind: "provider-menu", page: "hub" });
  assert.deepEqual(actions.map(({ label }) => label), [
    "Provider Settings",
    "Appearance",
    "Updates",
    "What's New",
    "Star on GitHub",
    "Support on Ko-fi",
    "Back to providers",
  ]);
  assert.ok(actions.every(({ expanded }) => expanded === undefined));
  assert.match(markup, /<h2>Settings<\/h2>.*<h2>About<\/h2>/u);
  assert.doesNotMatch(markup, /Appearance controls|Update controls/u);
  assert.deepEqual(updates, []);
  const settingsRow = {} as HTMLDivElement;
  actions.find(({ label }) => label === "Provider Settings")?.elementRef?.(settingsRow);
  assert.equal(actions.find(({ label }) => label === "What's New")?.link, true);
  for (const action of actions) action.onSelect();
  assert.deepEqual(calls, ["provider-settings", "open:appearance", "open:updates", "latest-release", "github", "kofi", "back"]);
  closeProviderSettings();
  assert.deepEqual(focusRequests, [settingsRow]);
});

test("the native settings hub uses the active language without changing destinations", (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { navigator: { language: "pl-PL" } },
  });
  t.after(() => {
    if (previous === undefined) Reflect.deleteProperty(globalThis, "window");
    else Object.defineProperty(globalThis, "window", previous);
  });

  const { markup, actions, calls } = renderProviderMenu({ kind: "provider-menu", page: "hub", returnFocus: "appearance" });
  assert.match(markup, /<h2>Ustawienia<\/h2>.*<h2>Informacje<\/h2>/u);
  assert.equal(actions[0]?.label, "Ustawienia dostawców");
  const focused = actions.find(({ preferredFocus }) => preferredFocus);
  assert.equal(focused?.label, "Wygląd");
  focused?.onSelect();
  assert.deepEqual(calls, ["open:appearance"]);
});

test("What's New opens the repository's latest GitHub release", async () => {
  const links: string[] = [];
  const { openDeckyLatestRelease } = await components("bootstrap.tsx", ["openDeckyLatestRelease"], {
    ACHIEVEMENT_COMPANION_GITHUB_URL: "https://github.com/parvagans/achievement-companion",
    DeckyNavigation: { NavigateToExternalWeb: (url: string) => links.push(url) },
  });
  openDeckyLatestRelease();
  assert.deepEqual(links, ["https://github.com/parvagans/achievement-companion/releases/latest"]);
});

test("Appearance and Updates each render only their own native controls", () => {
  const appearance = renderProviderMenu({ kind: "provider-menu", page: "appearance" });
  assert.deepEqual(appearance.actions.map(({ label }) => label), ["Back to settings"]);
  assert.match(appearance.markup, /Appearance controls/u);
  assert.doesNotMatch(appearance.markup, /Update controls/u);
  assert.deepEqual(appearance.updates, []);
  appearance.actions[0]?.onSelect();
  assert.deepEqual(appearance.calls, ["back"]);

  const updates = renderProviderMenu({ kind: "provider-menu", page: "updates" });
  assert.deepEqual(updates.actions.map(({ label }) => label), ["Back to settings"]);
  assert.match(updates.markup, /Update controls/u);
  assert.doesNotMatch(updates.markup, /Appearance controls/u);
  assert.deepEqual(updates.updates, [{ compact: true, native: true }]);
  updates.cancelActions[0]?.();
  assert.deepEqual(updates.calls, ["back"]);
});

test("Back from a native settings leaf restores the matching hub row", () => {
  for (const [page, label] of [["appearance", "Appearance"], ["updates", "Updates"]] as const) {
    const hub = getDeckyCompactParentDestination({ kind: "provider-menu", page });
    assert.deepEqual(hub, { kind: "provider-menu", page: "hub", returnFocus: page });
    const { actions } = renderProviderMenu({ kind: "provider-menu", page: "hub", returnFocus: page });
    assert.deepEqual(actions.filter(({ preferredFocus }) => preferredFocus).map(({ label }) => label), [label]);
    assert.deepEqual(getDeckyCompactParentDestination({ kind: "provider-menu", page: "hub", returnFocus: page }), {
      kind: "provider-chooser",
    });
  }
});
