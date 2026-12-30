import assert from "node:assert/strict";
import test from "node:test";
import { createElement, forwardRef, useRef, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { getDeckyCompactParentDestination, type DeckyNativeProviderMenuDestination } from "../src/platform/decky/decky-compact-navigation";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { components } from "./helpers/decky-component-declarations";

interface Action {
  readonly label: string;
  readonly onSelect: () => void;
  readonly elementRef?: (node: HTMLDivElement | null) => void;
  readonly preferredFocus?: boolean;
  readonly expanded?: boolean;
  readonly link?: boolean;
}

function renderProviderMenu(destination: DeckyNativeProviderMenuDestination) {
  const actions: Action[] = [];
  const calls: string[] = [];
  const focusRequests: Array<HTMLElement | null> = [];
  const cancelActions: Array<() => void> = [];
  let closeProviderSettings: (() => void) | undefined;
  let closePluginSettings: (() => void) | undefined;
  const PanelSection = ({ title, children }: { readonly title?: string; readonly children?: ReactNode }) =>
    createElement("section", null, title === undefined ? null : createElement("h2", null, title), children);
  const Focusable = forwardRef<HTMLDivElement, { readonly children?: ReactNode; readonly onCancel: () => void }>(
    ({ children, onCancel }, ref) => {
      cancelActions.push(onCancel);
      return createElement("div", { ref }, children);
    },
  );
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-provider-menu-page.tsx", {
    "@decky/ui": { PanelSection, Focusable, Field: ({ description }: { description: string }) => createElement("p", null, description) },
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
  });

  const markup = renderToStaticMarkup(createElement(exports.DeckyNativeProviderMenuPage, {
    destination,
    tools: createElement("div", null, "Tool actions"),
    onBack: () => calls.push("back"),
    onProviderSettings: (onClose: () => void) => {
      calls.push("provider-settings");
      closeProviderSettings = onClose;
    },
    onPluginSettings: (onClose: () => void) => {
      calls.push("plugin-settings");
      closePluginSettings = onClose;
    },
    onOpenLatestRelease: () => calls.push("latest-release"),
    onOpenGitHub: () => calls.push("github"),
    onOpenKoFi: () => calls.push("kofi"),
    onOpenIssueTracker: () => calls.push("issues"),
  }));

  return { markup, actions, calls, focusRequests, cancelActions,
    closeProviderSettings: () => closeProviderSettings?.(), closePluginSettings: () => closePluginSettings?.() };
}

test("Steam/Decky settings hub keeps every action reachable without inline disclosures", () => {
  const { markup, actions, calls, focusRequests, closeProviderSettings, closePluginSettings } = renderProviderMenu({ kind: "provider-menu", page: "hub" });
  assert.deepEqual(actions.map(({ label }) => label), [
    "Provider Settings",
    "Plugin Settings",
    "What's New",
    "Star on GitHub",
    "Support on Ko-fi",
    "Report an issue",
    "Back to providers",
  ]);
  assert.ok(actions.every(({ expanded }) => expanded === undefined));
  assert.match(markup, /<h2>Settings<\/h2>.*<h2>Tools \(Experimental\)<\/h2>.*Tool actions.*<h2>About<\/h2>/u);
  assert.match(markup, /Contact: achievement-companion@proton\.me/u);
  assert.doesNotMatch(markup, /Appearance controls|Update controls/u);
  const settingsRow = {} as HTMLDivElement;
  const pluginRow = { id: "plugin-settings" } as HTMLDivElement;
  actions.find(({ label }) => label === "Provider Settings")?.elementRef?.(settingsRow);
  actions.find(({ label }) => label === "Plugin Settings")?.elementRef?.(pluginRow);
  assert.equal(actions.find(({ label }) => label === "What's New")?.link, true);
  for (const action of actions) action.onSelect();
  assert.deepEqual(calls, ["provider-settings", "plugin-settings", "latest-release", "github", "kofi", "issues", "back"]);
  closeProviderSettings();
  closePluginSettings();
  assert.deepEqual(focusRequests, [settingsRow, pluginRow]);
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

  const { markup, actions, calls } = renderProviderMenu({ kind: "provider-menu", page: "hub", returnFocus: "plugin-settings" });
  assert.match(markup, /<h2>Ustawienia<\/h2>.*<h2>Informacje<\/h2>/u);
  assert.equal(actions[0]?.label, "Ustawienia dostawców");
  const focused = actions.find(({ preferredFocus }) => preferredFocus);
  assert.equal(focused?.label, "Ustawienia wtyczki");
  focused?.onSelect();
  assert.deepEqual(calls, ["plugin-settings"]);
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

test("Back from the native settings hub returns to the provider chooser", () => {
  const destination = { kind: "provider-menu", page: "hub", returnFocus: "plugin-settings" } as const;
  const { calls, cancelActions } = renderProviderMenu(destination);
  cancelActions[0]?.();
  assert.deepEqual(calls, ["back"]);
  assert.deepEqual(getDeckyCompactParentDestination(destination), { kind: "provider-chooser" });
});
