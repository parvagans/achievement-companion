import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { cloneElement, createElement, forwardRef, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as coreSettings from "../src/core/settings";
import { DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS, type AchievementCompanionSettings } from "../src/core/settings";
import { resolveProviderDashboardPreferences } from "../src/core/provider-dashboard-preferences";
import type { openDeckyStandardModal } from "../src/platform/decky/decky-standard-modal";
import type { RetroAchievementsProviderConfig } from "../src/providers/retroachievements/config";
import type { SteamProviderConfig } from "../src/providers/steam/config";
import { loadLocalComponent } from "./helpers/render-decky-component";

type Provider = "steam" | "retroachievements";
type ModalOptions = Parameters<typeof openDeckyStandardModal>[0];
type Save = (config: Record<string, unknown>, draft: string) => Promise<{ saved: boolean; userMessage: string }>;

interface DropdownProps {
  readonly selectedOption: Provider;
  readonly rgOptions: ReadonlyArray<{ readonly data: Provider }>;
  readonly onChange: (option: { readonly data: Provider }) => void;
}

interface ConfirmProps {
  readonly strTitle: string;
  readonly onCancel: () => void;
  readonly onOK: () => void;
  readonly closeModal?: () => void;
  readonly children: ReactElement<{
    readonly initialProvider: Provider;
  }>;
}

interface FocusableProps {
  readonly children?: ReactNode;
  readonly hidden?: boolean;
  readonly focusable?: boolean;
  readonly childFocusDisabled?: boolean;
  readonly "data-ac-provider-advanced-settings"?: string;
  readonly "flow-children"?: string;
  readonly role?: string;
}

test("Steam and RetroAchievements save independent Home unlock and Recently Played counts", async () => {
  const settings = DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  const steamConfig: SteamProviderConfig = {
    steamId64: "76561198000000000",
    hasApiKey: true,
    language: "english",
    recentAchievementsCount: 3,
    recentlyPlayedCount: 7,
  };
  const retroConfig: RetroAchievementsProviderConfig = {
    username: "test-player",
    hasApiKey: true,
    recentAchievementsCount: 3,
    recentlyPlayedCount: 7,
  };
  const providers = [
    { folder: "steam", component: "DeckySteamProviderSettingsPage", config: steamConfig, props: { onOpenExternalUrl() {} } },
    { folder: "retroachievements", component: "DeckyRetroAchievementsProviderSettingsPage", config: retroConfig, props: { onRebuildSubsetIndex() {} } },
  ] as const;
  const Panel = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  for (const provider of providers) {
    const selections: {
      label: string; value: number; options: readonly number[]; onChange: (selection: number) => void;
    }[] = [];
    let config: SteamProviderConfig | RetroAchievementsProviderConfig = provider.config;
    const readConfig = () => config;
    const saveFields = (
      fields: Omit<SteamProviderConfig, "hasApiKey"> | Omit<RetroAchievementsProviderConfig, "hasApiKey">,
      apiKeyDraft: string,
    ) => {
      assert.equal(apiKeyDraft, "");
      config = { ...fields, hasApiKey: true };
    };
    const { exports } = loadLocalComponent(`src/platform/decky/providers/${provider.folder}/provider-settings-page.tsx`, {
      "@decky/ui": { ButtonItem: Panel, DialogControlsSection: Panel, DialogControlsSectionHeader: Panel, Field: Panel, ToggleField: Panel },
      "../../decky-app-services": {},
      "../../decky-dashboard-snapshot-cache": {},
      "../../decky-game-overview-preferences": { useDeckyGameOverviewPreferences: () => ({ globalRetroAchievementsGoal: "beat" }) },
      "../../decky-settings": { readDeckySettings: () => settings, useDeckySettings: () => settings },
      "../../decky-settings-dropdown": {
        DeckySettingsDropdown(props: (typeof selections)[number]) {
          selections.push(props);
          return null;
        },
      },
      "../../decky-steam-full-library-scan-state": { useSteamFullLibraryScanState: () => "idle" },
      "../../decky-steam-game-detail-cache": {},
      "../../native-localization": { nativeSteamText: (key: string) => key },
      "../../storage": {},
      "./config": {
        readDeckyProviderConfig: readConfig,
        useDeckyProviderConfig: readConfig,
        useDeckySteamLibraryAchievementScanSummary: () => undefined,
        async writeValidatedDeckySteamProviderConfig(fields: Omit<SteamProviderConfig, "hasApiKey">, apiKeyDraft: string) {
          saveFields(fields, apiKeyDraft);
          return { saved: true };
        },
        async writeDeckyProviderConfig(fields: Omit<RetroAchievementsProviderConfig, "hasApiKey">, apiKeyDraft: string) {
          saveFields(fields, apiKeyDraft);
          return true;
        },
      },
    });
    const renderActivityFields = () => {
      selections.length = 0;
      renderToStaticMarkup(createElement(exports[provider.component], provider.props));
      const recentActivityIndex = selections.findIndex(field => field.label === "qamRecentActivity");
      assert.ok(recentActivityIndex >= 0);
      const unlocked = selections[recentActivityIndex]!;
      const played = selections[recentActivityIndex + 1]!;
      assert.equal(played.label, "qamRecentlyPlayed");
      assert.deepEqual(played.options, [3, 5, 7, 10]);
      return { unlocked, played };
    };

    const initial = renderActivityFields();
    assert.equal(initial.unlocked.value, 3);
    assert.equal(initial.played.value, 7);
    initial.unlocked.onChange(10);
    await Promise.resolve();
    assert.deepEqual(resolveProviderDashboardPreferences(config, settings), { recentAchievementsCount: 10, recentlyPlayedCount: 7 });

    const updated = renderActivityFields();
    assert.equal(updated.unlocked.value, 10);
    updated.played.onChange(5);
    await Promise.resolve();
    assert.deepEqual(config, { ...provider.config, recentAchievementsCount: 10, recentlyPlayedCount: 5 });
    assert.deepEqual(resolveProviderDashboardPreferences(config, settings), { recentAchievementsCount: 10, recentlyPlayedCount: 5 });
  }
});

function settingsHarness({ showFails = false } = {}) {
  const calls: string[] = [];
  const dropdowns: DropdownProps[] = [];
  const forms: Array<{ provider: Provider; native: boolean }> = [];
  const formSavers = new Map<Provider, Save>();
  const saves: Array<{ provider: Provider; config: Record<string, unknown>; draft: string }> = [];
  const buttons: Array<{
    readonly label: ReactNode; readonly onClick: () => void; readonly selected?: boolean; readonly disabled?: boolean;
    readonly focusable?: boolean; readonly preferredFocus?: boolean;
  }> = [];
  const advancedPanels: Provider[] = [];
  const focusTarget = { id: "Settings button" } as HTMLDivElement;
  const advancedGroup = { id: "Advanced settings focus group" } as HTMLDivElement;
  const focusRequests: Array<HTMLElement | null | undefined> = [];
  const clearDeckyRetroAchievementsRelatedGameIndex = () => {};
  const refs: Array<{ current: unknown }> = [];
  const layoutEffects: Array<{ dependencies: readonly unknown[]; cleanup: void | (() => void) }> = [];
  const pendingEffects: Array<() => void> = [];
  const offered: ModalOptions[] = [];
  const state: unknown[] = [];
  let stateIndex = 0;
  let settings = { ...DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS, recentAchievementsCount: 10, recentlyPlayedCount: 15 };
  let refIndex = 0;
  let effectIndex = 0;
  let shown: ReactElement<ConfirmProps> | undefined;
  let nativeConfirm: ConfirmProps | undefined;
  let displayOptions: { readonly bNeverPopOut?: boolean } | undefined;
  function useState<T>(initial: T | (() => T)): [T, (next: T | ((previous: T) => T)) => void] {
    const index = stateIndex++;
    if (!(index in state)) state[index] = initial instanceof Function ? initial() : initial;
    return [state[index] as T, next => { state[index] = next instanceof Function ? next(state[index] as T) : next; }];
  }
  function useRef<T>(initial: T): { current: T } {
    const index = refIndex++;
    refs[index] ??= { current: initial };
    return refs[index] as { current: T };
  }
  function useLayoutEffect(effect: () => void | (() => void), dependencies: readonly unknown[]) {
    const index = effectIndex++;
    const previous = layoutEffects[index];
    if (previous?.dependencies.length === dependencies.length
      && dependencies.every((value, i) => Object.is(value, previous.dependencies[i]))) return;
    pendingEffects.push(() => {
      previous?.cleanup?.();
      layoutEffects[index] = { dependencies, cleanup: effect() };
    });
  }
  const ConfirmModal = (props: ConfirmProps) => {
    nativeConfirm = props;
    return createElement("div", null, props.children);
  };
  const standard = loadLocalComponent("src/platform/decky/decky-standard-modal.tsx", {
    "@decky/ui": {
      ConfirmModal,
      showModal(element: ReactElement<ConfirmProps>, _parent: unknown, options: typeof displayOptions) {
        if (showFails) throw Error("native dialog refused to open");
        shown = element;
        displayOptions = options;
        return { Close: () => { calls.push("close"); } };
      },
    },
    "./steam-theme": { steamTheme: {} },
    "./decky-steam-gamepad-focus": { takeDeckySteamGamepadFocus: () => false },
    "./decky-modal-close-scroll": { preserveModalAncestorScrollWhileFocused: () => undefined },
    "./decky-compact-popup-state": {
      beginDeckyCompactPopup() {
        calls.push("preserve");
        return () => { calls.push("release"); };
      },
    },
    "./decky-popup-cancel": {
      registerDeckyPopupCancel() {
        return () => { calls.push("unregister"); };
      },
    },
  }).exports;

  function form(provider: Provider) {
    return ({ native = false, onSave }: { readonly native?: boolean; readonly onSave: Save }) => {
      forms.push({ provider, native });
      formSavers.set(provider, onSave);
      return createElement("div", null, provider);
    };
  }

  const saveTo = (provider: Provider): Save => async (config, draft) => {
    saves.push({ provider, config, draft });
    return { saved: true, userMessage: "Provider settings saved." };
  };
  const ScrollPanel = (props: FocusableProps & { readonly style?: { readonly maxHeight?: string } }) =>
    createElement("div", {
      "data-native-scroll-height": props.style?.maxHeight,
      "data-native-scroll-flow": props["flow-children"],
    }, props.children);
  const DialogButton = forwardRef<HTMLDivElement, {
    readonly children: ReactNode;
    readonly onClick: () => void;
    readonly "aria-selected"?: boolean;
    readonly role?: string;
    readonly focusable?: boolean;
    readonly preferredFocus?: boolean;
    readonly disabled?: boolean;
    readonly "aria-label"?: string;
  }>((props, _ref) => {
    const label = props.children as ReactElement<{ children: ReactNode }> & {
      ref?: { current: { closest: () => HTMLElement } };
    };
    if (label.ref) label.ref.current = { closest: () => focusTarget };
    buttons.push({ label: props["aria-label"] ?? (typeof label === "string" ? label : label.props.children), onClick: props.onClick,
      ...(props.disabled === undefined ? {} : { disabled: props.disabled }),
      ...(props.focusable === undefined ? {} : { focusable: props.focusable }),
      ...(props.preferredFocus === undefined ? {} : { preferredFocus: props.preferredFocus }),
      ...(props["aria-selected"] === undefined ? {} : { selected: props["aria-selected"] }) });
    return createElement("button", { role: props.role }, props.children);
  });
  const modalScroll = loadLocalComponent("src/platform/decky/decky-modal-scroll.tsx", {
    // Keep the server renderer from replaying parent hooks to build a layout-effect warning stack.
    react: { ...React, useLayoutEffect: () => {} },
    "@decky/ui": {
      ScrollPanel,
      DialogButton,
      Focusable: (props: FocusableProps) => createElement("div", {
        role: props.role, "data-native-focus-flow": props["flow-children"],
      }, props.children),
    },
  }).exports;
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-provider-settings-modal.tsx", {
    "@decky/ui": {
      DialogButton,
      Focusable: forwardRef<HTMLDivElement, FocusableProps>((props, ref) => {
        if (props["data-ac-provider-advanced-settings"]) {
          if (typeof ref === "function") ref(advancedGroup);
          else if (ref) ref.current = advancedGroup;
        }
        return createElement("div", {
          hidden: props.hidden,
          "data-native-child-focus-disabled": props.childFocusDisabled ? "true" : undefined,
          "data-native-advanced-flow": props["data-ac-provider-advanced-settings"] ? props["flow-children"] : undefined,
          "data-native-advanced-focusable": props["data-ac-provider-advanced-settings"] ? props.focusable : undefined,
        }, props.children);
      }),
      DropdownItem(props: DropdownProps) {
        dropdowns.push(props);
        return createElement("div", null, props.selectedOption);
      },
    },
    react: { useLayoutEffect, useRef, useState },
    "@core/settings": coreSettings,
    "./decky-modal-scroll": modalScroll,
    "./decky-app-services": { clearDeckyRetroAchievementsRelatedGameIndex },
    "./providers/steam/provider-settings-page": {
      DeckySteamProviderSettingsPage() {
        advancedPanels.push("steam");
        return createElement("div", null, "Steam advanced");
      },
    },
    "./providers/retroachievements/provider-settings-page": {
      DeckyRetroAchievementsProviderSettingsPage({
        onRebuildSubsetIndex,
      }: {
        onRebuildSubsetIndex: () => void;
      }) {
        assert.equal(onRebuildSubsetIndex, clearDeckyRetroAchievementsRelatedGameIndex);
        advancedPanels.push("retroachievements");
        return createElement("div", null, "RetroAchievements advanced");
      },
    },
    "./decky-steam-gamepad-focus": {
      requestDeckySteamGamepadFocusAfterMount: (target: HTMLElement | null | undefined) => {
        focusRequests.push(target);
        return () => {};
      },
    },
    "./decky-standard-modal": {
      openDeckyStandardModal(options: ModalOptions) {
        offered.push(options);
        standard.openDeckyStandardModal(options);
      },
    },
    "./decky-navigation": { openDeckyProviderSettingsFromQam: (provider: Provider) => calls.push(`advanced:${provider}`) },
    "./providers/provider-config-store": { useDeckyProviderConfigs: () => ({}) },
    "./providers/retroachievements/config": { writeDeckyRetroAchievementsProviderConfig: saveTo("retroachievements") },
    "./providers/steam/config": { writeValidatedDeckySteamProviderConfig: saveTo("steam") },
    "./decky-settings": {
      readDeckySettings: () => settings,
      useDeckySettings: () => settings,
      async saveDeckySettings(value: AchievementCompanionSettings) {
        settings = value;
        return true;
      },
    },
    "./providers/retroachievements/credentials-form": { DeckyRetroAchievementsCredentialsForm: form("retroachievements") },
    "./providers/steam/credentials-form": { DeckySteamProviderCredentialsForm: form("steam") },
    "./providers/playstation/shortcut-controls": { PsnAccountControls: () => createElement("div", null, "PlayStation account controls") },
    "./providers/xbox-network/ui": { XboxNetworkAccountControls: () => createElement("div", null, "Xbox Network account controls") },
    "./providers/xenia/provider-views": {
      DeckyLocalEmulatorProviderSettings: ({ kind }: { kind: string }) => createElement("div", null, "Setup " + kind),
      localEmulatorProviderPresentation: {
        xenia: { label: "Xenia" }, rpcs3: { label: "RPCS3" }, shadps4: { label: "shadPS4" },
      },
    },
  });

  const Panel = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  const loadPlugin = () => loadLocalComponent("src/platform/decky/decky-plugin-settings-modal.tsx", {
    "./decky-library-settings": { NativeSystemFields: Panel },
    "./decky-library-systems": { librarySystems: [{ system: "steam", label: "Steam" }] },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => "76561198000000001" },
    "@decky/ui": {
      PanelSection: Panel, PanelSectionRow: Panel, ToggleField: Panel,
      DropdownItem: ({ label }: { label: ReactNode }) => createElement("div", null, label),
    },
    react: { useLayoutEffect, useRef, useState },
    "./decky-modal-scroll": modalScroll,
    "./decky-standard-modal": standard,
    "./decky-diagnostics-settings": { DeckyDiagnosticsSettings: () => createElement("div", null, "Diagnostics") },
    "./decky-steam-gamepad-focus": { requestDeckySteamGamepadFocusAfterMount: () => undefined },
    "./decky-compact-dropdown-popup-guard": { useDeckyCompactDropdownPopupGuard: () => undefined },
    "./decky-settings": { useDeckySettings: () => DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS },
    "./decky-emulator-toast-settings": { DeckyEmulatorToastSettings: () => createElement("div", null, "Toast options") },
    "./decky-milestone-settings": { DeckyMilestoneSettings: () => createElement("div", null, "Milestones") },
    "./decky-steam-achievement-toast-settings": { DeckySteamAchievementToastSettings: () => createElement("div", null, "Steam toast options") },
    "./decky-achievement-clips-menu": {},
    "./decky-appearance-settings-row": { DeckyAppearanceSettingsRow: Panel },
    "./decky-reset-appearance-button": { DeckyResetAppearanceButton: () => createElement("div", null, "Reset appearance") },
    "./decky-update-settings-panel": { DeckyUpdateSettingsPanel: () => createElement("div", null, "Update options") },
    "./decky-native-provider-menu-button": {},
    "./decky-game-page-achievement-badge-colors": {},
  }).exports;

  return {
    exports, modalScroll, loadPlugin, offered, calls, dropdowns, forms, buttons, formSavers, saves, advancedPanels,
    advancedGroup, focusTarget, focusRequests,
    shown: () => shown,
    nativeConfirm: () => nativeConfirm,
    displayOptions: () => displayOptions,
    render(content: ReactElement) {
      stateIndex = 0;
      refIndex = 0;
      effectIndex = 0;
      dropdowns.length = 0;
      forms.length = 0;
      buttons.length = 0;
      advancedPanels.length = 0;
      const markup = renderToStaticMarkup(content);
      for (const runEffect of pendingEffects.splice(0)) runEffect();
      return markup;
    },
  };
}

test("Provider Settings uses a native modal and preserves Quick Access until Back or Close", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ onClose: () => harness.calls.push("restore focus") });
  assert.deepEqual(harness.calls, ["preserve"]);
  const opened = harness.offered[0]!;
  assert.equal(opened.title, "Provider Settings");
  assert.equal(opened.viewportSafe, true);
  assert.equal(opened.fitSteamContent, true);
  assert.equal(opened.preserveCompactSession, true);
  const shown = harness.shown()!;
  assert.equal(shown.props.strTitle, "Provider Settings");
  assert.equal((opened.renderContent(() => {}, () => false) as ConfirmProps["children"]).props.initialProvider, "retroachievements");
  assert.match(harness.render(shown), /data-ac-steam-content-layout/u);
  assert.equal(harness.displayOptions()?.bNeverPopOut, true);
  shown.props.onCancel();
  shown.props.onOK();
  assert.deepEqual(harness.calls, ["preserve", "unregister", "close", "release", "restore focus"]);
});

test("Provider Settings releases popup ownership if the Steam host cannot open it", () => {
  const harness = settingsHarness({ showFails: true });
  assert.throws(() => harness.exports.openDeckyNativeProviderSettingsModal({
    initialProvider: "steam", onClose: () => harness.calls.push("restore focus"),
  }), /native dialog refused/);
  assert.deepEqual(harness.calls, ["preserve", "release"]);
});

test("Add provider offers Xenia alongside account providers and Back returns one step before closing", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ chooseProvider: true, onClose: () => harness.calls.push("restore focus") });
  const popup = harness.shown()!;
  assert.equal(popup.props.strTitle, "Choose a provider");
  assert.match(harness.render(popup), /data-ac-add-provider-rows="true"[^>]*style="display:grid;gap:0.5rem;min-width:0"/u);
  assert.deepEqual(harness.buttons.map(button => button.label), ["RetroAchievements", "Steam", "PlayStation", "Xbox Network", "Xenia", "RPCS3", "shadPS4"]);
  assert.doesNotMatch(harness.render(popup), /<img\b/u);
  assert.deepEqual(harness.forms, []);
  for (const [index, provider] of [[4, "xenia"], [5, "rpcs3"], [6, "shadps4"]] as const) {
    harness.buttons[index]!.onClick();
    const setup = harness.render(popup);
    assert.ok(setup.includes(`data-ac-local-emulator-setup-heading="${provider}"`));
    assert.ok(setup.includes(`Setup ${provider}`));
    assert.match(setup, /data-ac-modal-scroll-cue="none" aria-hidden="true"/u);
    assert.deepEqual(harness.forms, []);
    popup.props.onCancel();
    harness.render(popup);
    assert.deepEqual(harness.calls, ["preserve"]);
  }
  harness.buttons[3]!.onClick();
  assert.match(harness.render(popup), /Xbox Network account controls/u);
  assert.deepEqual(harness.forms, []);
  popup.props.onCancel();
  harness.render(popup);
  assert.deepEqual(harness.calls, ["preserve"]);
  harness.buttons[2]!.onClick();
  const playStationSetup = harness.render(popup);
  assert.match(playStationSetup, /PlayStation account controls/u);
  assert.match(playStationSetup, /data-ac-modal-scroll-cue="none" aria-hidden="true"/u);
  assert.deepEqual(harness.forms, []);
  popup.props.onCancel();
  harness.render(popup);
  assert.deepEqual(harness.calls, ["preserve"]);
  harness.buttons[1]!.onClick();
  assert.match(harness.render(popup), /data-ac-modal-scroll-cue="none" aria-hidden="true"/u);
  assert.deepEqual(harness.forms, [{ provider: "steam", native: true }]);
  popup.props.onCancel();
  harness.render(popup);
  harness.buttons[0]!.onClick();
  harness.render(popup);
  assert.deepEqual(harness.forms, [{ provider: "retroachievements", native: true }]);
  popup.props.onCancel();
  harness.render(popup);
  popup.props.onCancel();
  assert.deepEqual(harness.calls, ["preserve", "unregister", "close", "release", "restore focus"]);
});

test("Provider Settings opens configured providers' settings directly in one native popup", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({
    settingsProviders: ["steam", "playstation"], onClose: () => harness.calls.push("restore focus"),
  });
  const popup = harness.shown()!;
  assert.equal(popup.props.strTitle, "Provider Settings");
  const steamSettings = harness.render(popup);
  assert.match(steamSettings, /Steam advanced/u);
  assert.match(steamSettings, /role="tablist" data-native-focus-flow="left-right"/u);
  assert.match(steamSettings, /data-native-scroll-flow="column"/u);
  assert.match(steamSettings, /data-native-scroll-height="var\(--ac-modal-scroll-max-height, clamp\(72px, calc\(100dvh - 340px\), 344px\)\)"/u);
  assert.match(steamSettings, /data-ac-modal-scroll-cue="none" aria-hidden="true" style="height:0;[^"]*pointer-events:none/u);
  assert.deepEqual(harness.forms, []);
  assert.deepEqual(harness.dropdowns, []);
  assert.deepEqual(harness.buttons.map(({ label, selected }) => [label, selected]), [["Steam", true], ["PlayStation", false]]);
  assert.deepEqual(harness.buttons.map(({ focusable, preferredFocus }) => [focusable, preferredFocus]), [[true, true], [true, false]]);

  harness.buttons[1]!.onClick();
  assert.match(harness.render(popup), /PlayStation account controls/u);
  assert.equal(harness.buttons[1]?.selected, true);
  assert.equal(harness.buttons[1]?.preferredFocus, true);
  harness.buttons[0]!.onClick();
  assert.match(harness.render(popup), /Steam advanced/u);
  assert.equal(harness.offered.length, 1);
  harness.nativeConfirm()!.onCancel();
  assert.deepEqual(harness.calls, ["preserve", "unregister", "close", "release", "restore focus"]);
});

test("Provider order moves visible providers and Back restores the selected settings tab", async () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({
    settingsProviders: ["steam", "retroachievements"],
    orderedProviders: [
      { id: "retroachievements", label: "RetroAchievements" },
      { id: "steam", label: "Steam" },
      { id: "gog", label: "GOG" },
    ],
  });
  const popup = harness.shown()!;
  harness.render(popup);
  harness.buttons.find(button => button.label === "Steam")!.onClick();
  harness.render(popup);
  harness.buttons.find(button => button.label === "Provider order")!.onClick();
  assert.doesNotMatch(harness.render(popup), /Steam advanced/u);
  assert.equal(harness.buttons.find(button => button.label === "Move RetroAchievements up")?.disabled, true);
  assert.equal(harness.buttons.find(button => button.label === "Move GOG down")?.disabled, true);

  harness.buttons.find(button => button.label === "Move GOG up")!.onClick();
  await Promise.resolve();
  harness.render(popup);
  assert.deepEqual(harness.buttons.map(button => button.label).filter(label => String(label).startsWith("Move")), [
    "Move RetroAchievements up", "Move RetroAchievements down", "Move GOG up", "Move GOG down", "Move Steam up", "Move Steam down",
  ]);
  assert.equal(harness.offered[0]!.onBack?.(), true);
  assert.match(harness.render(popup), /Steam advanced/u);
  assert.equal(harness.offered[0]!.onBack?.(), false);
});

test("Plugin Settings uses the same native horizontal tabs and vertical scroll group", () => {
  const harness = settingsHarness();
  harness.loadPlugin().openDeckyPluginSettingsModal({ initialSection: "updates", onClose: () => harness.calls.push("restore focus") });
  const popup = harness.shown()!;
  const updates = harness.render(popup);
  assert.equal(popup.props.strTitle, "Plugin Settings");
  assert.match(updates, /role="tablist" data-native-focus-flow="left-right"/u);
  assert.match(updates, /data-native-scroll-flow="column"/u);
  assert.match(updates, /data-ac-steam-content-layout="wide"/u);
  assert.match(updates, /Update options/u);
  assert.deepEqual(harness.buttons.filter(({ selected }) => selected).map(({ label }) => label), ["Updates"]);
  assert.deepEqual(harness.buttons.filter(({ preferredFocus }) => preferredFocus).map(({ label }) => label), ["Updates"]);
  assert.equal(harness.buttons.length, 6);
  assert.doesNotMatch(updates, /Local data|History on this device/u);
  assert.ok(harness.buttons.every(({ focusable }) => focusable));

  harness.buttons.find(({ label }) => label === "Notifications")!.onClick();
  const notifications = harness.render(popup);
  assert.match(notifications, /Steam toast options/u);
  assert.doesNotMatch(notifications, /Update options/u);
  assert.ok(harness.buttons.some(({ preferredFocus, label }) => preferredFocus && label === "Notifications"));
  harness.buttons.find(({ label }) => label === "Emulators")!.onClick();
  assert.match(harness.render(popup), /Toast options/u);
  harness.nativeConfirm()!.onCancel();
  assert.deepEqual(harness.calls, ["preserve", "unregister", "close", "release", "restore focus"]);
});

test("Provider Settings points down while more content remains and up at the end", () => {
  const cue = settingsHarness().modalScroll.getDeckyModalScrollCue;
  assert.equal(cue({ clientHeight: 180, scrollHeight: 180, scrollTop: 0 }), undefined);
  assert.equal(cue({ clientHeight: 0, scrollHeight: 420, scrollTop: 0 }), undefined);
  assert.equal(cue({ clientHeight: 180, scrollHeight: 420, scrollTop: 0 }), "down");
  assert.equal(cue({ clientHeight: 180, scrollHeight: 420, scrollTop: 120 }), "down");
  assert.equal(cue({ clientHeight: 180, scrollHeight: 420, scrollTop: 239.5 }), "up");
  assert.equal(cue({ clientHeight: 180, scrollHeight: 420, scrollTop: 240 }), "up");
});

test("Provider Settings offers account setup when no provider is configured", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ settingsProviders: [], onClose: () => {} });
  const popup = harness.shown()!;
  assert.equal(popup.props.strTitle, "Choose a provider");
  assert.match(harness.render(popup), /data-ac-add-provider-rows/u);
  assert.deepEqual(harness.buttons.map(button => button.label), ["RetroAchievements", "Steam", "PlayStation", "Xbox Network", "Xenia", "RPCS3", "shadPS4"]);
});

test("Account setup embeds each provider's settings in the same native popup", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ initialProvider: "steam", onClose: () => harness.calls.push("restore focus") });
  const popup = harness.shown()!;
  assert.equal((harness.offered[0]!.renderContent(() => {}, () => false) as ConfirmProps["children"]).props.initialProvider, "steam");
  const dialog = harness.render(popup);
  assert.match(dialog, /data-native-scroll-height="var\(--ac-modal-scroll-max-height, clamp\(72px, calc\(100dvh - 340px\), 344px\)\)"/u);
  assert.match(dialog, /data-native-scroll-flow="column"/u);
  assert.match(dialog, /data-ac-modal-scroll-cue="none" aria-hidden="true"/u);
  assert.deepEqual(harness.focusRequests, []);
  assert.deepEqual(harness.forms, [{ provider: "steam", native: true }]);
  const selector = harness.dropdowns[0]!;
  assert.equal(selector.selectedOption, "steam");
  assert.deepEqual(selector.rgOptions.map(option => option.data).sort(), ["playstation", "retroachievements", "rpcs3", "shadps4", "steam", "xbox-network", "xenia"]);

  assert.equal(harness.buttons[0]?.label, "Settings");
  harness.buttons[0]!.onClick();
  const steamAdvanced = harness.render(popup);
  assert.match(steamAdvanced, /<div hidden="" data-native-child-focus-disabled="true"><div>steam<\/div><\/div>/u);
  assert.match(steamAdvanced, /data-native-advanced-flow="column"/u);
  assert.match(steamAdvanced, /data-native-advanced-focusable="false"/u);
  assert.deepEqual(harness.advancedPanels, ["steam"]);
  assert.deepEqual(harness.focusRequests, [harness.advancedGroup]);

  harness.dropdowns[0]!.onChange({ data: "retroachievements" });
  harness.render(popup);
  assert.equal(harness.dropdowns[0]?.selectedOption, "retroachievements");
  assert.deepEqual(harness.forms, [{ provider: "retroachievements", native: true }]);
  assert.deepEqual(harness.advancedPanels, ["retroachievements"]);
  assert.deepEqual(harness.focusRequests, [harness.advancedGroup, harness.advancedGroup]);
  assert.equal(harness.buttons[0]?.label, "Back to Account");
  assert.equal(harness.shown(), popup);
  assert.equal(harness.offered.length, 1);
  assert.deepEqual(harness.calls, ["preserve"]);
});

test("Account setup handles Back inside Settings before closing and restores account focus", () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ initialProvider: "steam", onClose: () => harness.calls.push("restore focus") });
  const popup = cloneElement(harness.shown()!, {
    closeModal: () => { harness.calls.push("host close"); },
  });
  harness.render(popup);
  harness.dropdowns[0]!.onChange({ data: "retroachievements" });
  harness.render(popup);
  harness.buttons[0]!.onClick();
  harness.render(popup);
  assert.equal(harness.buttons[0]?.label, "Back to Account");
  const nativeDialog = harness.nativeConfirm()!;
  // Steam calls its injected close handler after onCancel when the inner dialog receives one.
  const hostClose = nativeDialog.closeModal;
  nativeDialog.onCancel();
  hostClose?.();
  assert.equal(hostClose, undefined);
  const account = harness.render(popup);
  assert.doesNotMatch(account, /<div hidden/u);
  assert.deepEqual(harness.advancedPanels, []);
  assert.equal(harness.dropdowns[0]?.selectedOption, "retroachievements");
  assert.equal(harness.buttons[0]?.label, "Settings");
  assert.deepEqual(harness.focusRequests, [harness.advancedGroup, harness.focusTarget]);
  assert.deepEqual(harness.calls, ["preserve"]);

  harness.nativeConfirm()!.onCancel();
  assert.deepEqual(harness.calls, ["preserve", "unregister", "close", "release", "restore focus"]);
});

test("Provider Settings delegates each account save to its existing provider handler", async () => {
  const harness = settingsHarness();
  harness.exports.openDeckyNativeProviderSettingsModal({ initialProvider: "steam", onClose: () => {} });
  const content = harness.shown()!.props.children;
  const steam = { steamId64: "76561198000000000", language: "english", recentlyPlayedCount: 5, recentAchievementsCount: 5 };
  const retro = { username: "test-player", recentAchievementsCount: 5 };
  harness.render(content);
  assert.equal((await harness.formSavers.get("steam")!(steam, "steam test input")).saved, true);
  harness.dropdowns[0]!.onChange({ data: "retroachievements" });
  harness.render(content);
  assert.equal((await harness.formSavers.get("retroachievements")!(retro, "retro test input")).saved, true);
  assert.deepEqual(harness.saves, [
    { provider: "steam", config: steam, draft: "steam test input" },
    { provider: "retroachievements", config: { ...retro, recentlyPlayedCount: 15 }, draft: "retro test input" },
  ]);
});

test("native account fields keep the API key masked and disable Save while saving", () => {
  const input = () => null;
  const button = () => null;
  const mask = { WebkitTextSecurity: "disc" };
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-provider-account-fields.tsx", {
    "@decky/ui": { ButtonItem: button, Field: () => null },
    "./decky-credential-text-field": {
      DeckyCredentialTextField: input,
      getDeckyCredentialTextFieldMaskStyle: () => mask,
    },
  });
  const account = exports.DeckyNativeProviderAccountFields({
    accountField: { label: "Username", value: "fixture-user" },
    apiKeyField: { label: "API key", value: "", bIsPassword: true },
    statusLabel: "Account status",
    status: "Configured",
    saveLabel: "Save account settings",
    saving: true,
    onSave: () => {},
  });
  const [, apiKey, , save] = account.props.children;
  assert.equal(apiKey.type, input);
  assert.equal(apiKey.props.name, undefined);
  assert.equal(apiKey.props.value, "");
  assert.equal(apiKey.props.bIsPassword, true);
  assert.deepEqual(apiKey.props.style, mask);
  assert.equal(save.type, button);
  assert.equal(save.props.disabled, true);
});

test("the game-page cog keeps system fields in the shared scrolling body with its cue", () => {
  let modal: { renderContent(): import("react").ReactElement } | undefined;
  const { exports } = loadLocalComponent("src/platform/decky/decky-library-settings.tsx", {
    "./decky-standard-modal": { openDeckyStandardModal: (options: typeof modal) => { modal = options; } },
    "./decky-modal-scroll": { DeckyModalScroll: "scroll-panel" },
    "./providers/emulator-rarity": {},
    "./decky-library-focus": {},
    "./decky-qam-design-icon": {},
    "./decky-steam-gamepad-focus": {},
    "./decky-settings": {},
    "./decky-native-achievement-global-stats": {},
  });
  for (const system of ["steam", "n64", "psn"]) {
    exports.openLibrarySettings({ viewer: "current", system }, { isConnected: true });
    const panel = modal?.renderContent();
    assert.equal(panel?.type, "scroll-panel");
    assert.equal(panel?.props.kind, "achievement-settings");
    assert.notEqual(panel?.props.showCue, false);
    assert.equal(panel?.props.children.type, exports.NativeSystemFields);
    assert.equal(panel?.props.children.props.system, system);
  }
});
