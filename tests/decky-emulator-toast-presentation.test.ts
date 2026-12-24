import assert from "node:assert/strict";
import test from "node:test";
import { createElement, Fragment } from "react";
import {
  EMULATOR_TOAST_POSITIONS,
  normalizeAchievementCompanionSettings,
  serializeAchievementCompanionSettings,
} from "../src/core/settings";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { nativeSteamText, type NativeSteamLocale } from "../src/platform/decky/native-localization";
import { components } from "./helpers/decky-component-declarations";
import { placeEmulatorToast } from "../src/platform/decky/providers/emulator-achievement-toast";
import {
  emulatorToastSoundOptions,
  getEmulatorToastLayout,
  resolveEmulatorToastSound,
} from "../src/platform/decky/providers/emulator-toast-presentation";

test("toast placement uses the original class or the verified notification browser view", () => {
  const marker = "data-ac-emulator-toast-anchor";
  const node = () => {
    const attributes = new Map<string, string>();
    return { getAttribute: (name: string) => attributes.get(name) ?? null,
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name) };
  };
  const legacy = node();
  const browser = { SetBounds() {} };
  const owner = () => ["notificationtoasts", "GetBrowserView", "GetRenderElement"];
  const modern = { ...node(), __reactFiber$fixture: { return: { memoizedProps: { browser }, return: { type: owner } } } };
  const unrelated = { ...node(), __reactFiber$fixture: { return: { memoizedProps: { browser }, return: { type: () => "menu" } } } };
  let useLegacy = true;
  let style: { textContent: string } | undefined;
  const document = { head: { append: (value: { textContent: string }) => { style = value; } },
    getElementsByClassName: () => [legacy], querySelectorAll: () => [unrelated, modern],
    createElement: () => ({ textContent: "", remove: () => { style = undefined; } }) };
  const properties = {
    DFL: { findModule: () => useLegacy ? { GamepadToastPlaceholder: "legacy" } : undefined },
    SteamUIStore: { m_WindowStore: { GamepadUIMainWindowInstance: { BrowserWindow: { document } } } },
  };
  const originals = Object.keys(properties).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const [name, value] of Object.entries(properties)) Object.defineProperty(globalThis, name, { value, configurable: true });
  try {
    for (const expected of [legacy, modern]) {
      const restore = placeEmulatorToast("left: 50%");
      assert.ok(restore);
      assert.ok(expected.getAttribute(marker));
      assert.equal(unrelated.getAttribute(marker), null);
      assert.match(style?.textContent ?? "", /left: 50%/u);
      restore();
      assert.equal(expected.getAttribute(marker), null);
      assert.equal(style, undefined);
      useLegacy = false;
    }
  } finally {
    for (const [name, descriptor] of originals) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
      else Object.defineProperty(globalThis, name, descriptor);
    }
  }
});

test("Quick Access shows toast and language settings in separate native popup tabs", async () => {
  const settings = normalizeAchievementCompanionSettings({ emulatorToastMode: "ac", nativeSteamLanguage: "pl" });
  let active: string | undefined;
  const { PluginSettingsModalContent } = await components("decky-plugin-settings-modal.tsx", ["pluginSettingsTabs", "PluginSettingsModalContent"], {
    createElement, Fragment, t: nativeSteamText, useDeckySettings: () => settings,
    useLayoutEffect: () => undefined, useRef: () => ({ current: null }),
    useState: (initial: string) => [active ?? initial, (id: string) => { active = id; }],
    DeckyModalTabs: "modal-tabs", DeckyModalScroll: "modal-scroll", PanelSection: "section",
    readDeckySteamShortcutViewer: () => "viewer", PanelSectionRow: "row", SteamMetadataField: "steam-metadata", SteamHuntersField: "steam-hunters", SteamHuntersProfileField: "hunters-profile", RaGameStatsField: "ra-game-stats",
    SystemSettings: "system-settings", StyleField: "style-field", gamePageStyles: "page", achievementStyles: "achievements", matchGamePage: "match",
    ThemeDropdown: "theme", NativeAchievementLayoutDropdown: "achievement-layout-dropdown", DeckyResetAppearanceButton: "reset",
    PresetPanel: "presets", PresetLibraryFields: "preset-fields", GamePageBadgeSettingsFields: "badge", DeckyNotificationSettings: "toast-settings", DeckyDiagnosticsSettings: "diagnostics-settings",
    NativeSteamLanguageDropdown: "language-dropdown", DeckyUpdateSettingsPanel: "updates",
    ACHIEVEMENT_CLIPS_AVAILABLE: false,
  });
  const [tabs, general, style] = PluginSettingsModalContent().props.children;
  assert.match(style.props.children, /\[data-ac-native-setting\].*combobox/u);
  assert.doesNotMatch(style.props.children, /\.Focusable/u);
  assert.match(style.props.children, /min\(42%, 13rem\)/u);
  assert.equal(tabs.props.active, "general");
  assert.equal(tabs.props.scrollable, undefined);
  assert.deepEqual(tabs.props.tabs.map(({ label }: { label: string }) => label), ["General", "Theme", "Game Badge", "Notifications", "Language", "Updates", "Diagnostics"]);
  assert.equal(general.key, "general");
  const [updatesTabs, updates] = PluginSettingsModalContent({ initialSection: "updates" }).props.children;
  assert.equal(updatesTabs.props.active, "updates");
  assert.equal(updates.key, "updates");

  const rows = () => PluginSettingsModalContent().props.children[1].props.children.props.children.filter(Boolean);
  assert.equal(rows()[0].type, "presets");
  tabs.props.onFocusTab("theme");
  const metadata = rows()[0].props.children[2].props.children;
  assert.equal(metadata.type, "steam-metadata");
  assert.equal(metadata.props.viewer, "viewer");
  const community = rows()[0].props.children[3].props.children;
  assert.equal(community.type, "steam-hunters");
  assert.equal(community.props.viewer, metadata.props.viewer);
  const personal = rows()[0].props.children[4].props.children;
  assert.equal(personal.type, "hunters-profile");
  assert.equal(personal.props.viewer, metadata.props.viewer);
  const retro = rows()[0].props.children[5].props.children;
  assert.equal(retro.type, "ra-game-stats");
  assert.equal(retro.props.viewer, metadata.props.viewer);
  tabs.props.onFocusTab("notifications");
  const toast = PluginSettingsModalContent().props.children[1];
  assert.equal(toast.type, "toast-settings");
  assert.equal(toast.props.settings, settings);
  tabs.props.onSelect("language");
  const [language] = rows();
  assert.equal(rows().length, 1);
  assert.equal(language.type, "language-dropdown");
  assert.equal(language.props.value, "pl");
  assert.equal(language.props.native, true);

  tabs.props.onFocusTab("diagnostics");
  const [diagnosticsTabs, diagnostics] = PluginSettingsModalContent().props.children;
  assert.equal(diagnosticsTabs.props.active, "diagnostics");
  assert.equal(diagnostics.key, "diagnostics");
  assert.deepEqual(rows().map((row: ReturnType<typeof createElement>) => row.type), ["diagnostics-settings"]);
});

test("Diagnostics keeps only the supported OS and Steam version fields", async () => {
  const { readSteamVersions } = await components("decky-diagnostics-settings.tsx", ["versionString", "readSteamVersions"], {});
  const runtime = {
    SteamClient: { System: { GetSystemInfo: async () => ({
      sOSName: "SteamOS Holo", sOSVersionId: "3.7.20", sOSBuildId: "20260301.1", nSteamVersion: 1770065420,
      deviceId: "private-device-id", hostname: "private-hostname",
    }) } },
  };
  assert.deepEqual(await readSteamVersions(runtime), { steamOS: "3.7.20 · 20260301.1", steam: "1770065420" });
  assert.deepEqual(await readSteamVersions({ SteamClient: { System: { GetSystemInfo: () => ({
    sOSName: "Other Linux", sOSVersionId: "281.5", nSteamVersion: "/private/path",
  }) } } }), {});
  assert.deepEqual(await readSteamVersions({ SteamClient: { System: {} } }), {});
});

test("notification settings open on Steam and switch to the existing native emulator controls", async () => {
  const settings = normalizeAchievementCompanionSettings({});
  let section = "steam";
  const { DeckyNotificationSettings } = await components("decky-plugin-settings-modal.tsx", ["DeckyNotificationSettings"], {
    createElement, Fragment, t: nativeSteamText, useState: () => [section, (value: string) => { section = value; }],
    DeckyModalScroll: "scroll", PanelSection: "section", ACHIEVEMENT_CLIPS_AVAILABLE: false,
    DeckyModalTabs: "modal-tabs", DeckyMilestoneSettings: "milestone-settings", DeckySteamAchievementToastSettings: "steam-settings", DeckyEmulatorToastSettings: "emulator-settings",
  });
  const [steamTab, steam] = DeckyNotificationSettings({ settings }).props.children;
  assert.deepEqual(steamTab.props.tabs.map(({ label }: { label: string }) => label), ["Steam", "Emulators", "Milestones"]);
  assert.equal(steam.key, "steam");
  assert.equal(steam.props.children.type, "steam-settings");
  steamTab.props.onFocusTab("emulators");
  const [emulatorTab, emulator] = DeckyNotificationSettings({ settings }).props.children;
  assert.equal(emulatorTab.props.active, "emulators");
  assert.equal(emulator.key, "emulators");
  assert.equal(emulator.props.children.props.children[0].type, "emulator-settings");
  assert.equal(emulator.props.children.props.children[0].props.native, true);
  emulatorTab.props.onFocusTab("milestones");
  const [milestoneTab, milestones] = DeckyNotificationSettings({ settings }).props.children;
  assert.equal(milestoneTab.props.active, "milestones");
  assert.equal(milestones.props.children.type, "milestone-settings");
});

test("toast dropdowns use the same wide inline control with full localized option names", async () => {
  let locale: NativeSteamLocale = "en";
  const { ToastDropdown } = await components("decky-emulator-toast-settings.tsx", ["ToastDropdown"], {
    createElement, DeckyAppearanceSettingsRow: "row", DropdownItem: "dropdown", NATIVE_QAM_FIELD_INDENT: 1,
    nativeSteamText: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, locale),
    useDeckyCompactDropdownPopupGuard: () => undefined,
  });
  const soundOptions = { default: "emulatorToastCompletionChime", chime: "emulatorToastBuiltInChime",
    custom: "emulatorToastCustomAudio", silent: "emulatorToastSilent" } as const;
  const render = (native: boolean, label: string, value: keyof typeof soundOptions) => ToastDropdown({ native, label, value,
    options: Object.keys(soundOptions), labels: soundOptions, select: () => undefined });
  for (const language of ["en", "de", "es", "pl", "ru"] as const) {
    locale = language;
    for (const native of [true, false]) {
      for (const option of Object.keys(soundOptions) as (keyof typeof soundOptions)[]) {
        const { props } = render(native, "emulatorToastCompletionSound", option);
        const dropdown = props.children.props;
        assert.equal(native ? dropdown.description : props.hint, nativeSteamText("toastCompletionHelp", undefined, locale));
        assert.equal(native ? props.hint : dropdown.description, undefined);
        const fullLabel = dropdown.rgOptions.find(({ data }: { data: string }) => data === option).label;
        const value = dropdown.renderButtonValue(fullLabel);
        assert.equal(props.wideControl, true);
        assert.equal(dropdown.layout, "inline");
        assert.equal(value.props.children, nativeSteamText(soundOptions[option], undefined, language));
        assert.equal(value.props.children, fullLabel);
        assert.equal(value.props.style.whiteSpace, "normal");
        assert.equal(value.props.style.wordBreak, "normal");
      }
      for (const label of ["emulatorToastMode", "emulatorToastConsole", "emulatorToastUseAnotherConsole",
        "emulatorToastSound", "emulatorToastPosition", "emulatorToastSize"]) {
        const { props } = render(native, label, "default");
        const dropdown = props.children.props;
        assert.equal(props.wideControl, true, label);
        assert.equal(dropdown.layout, "inline", label);
        assert.equal(dropdown.renderButtonValue(dropdown.rgOptions[0].label).props.children, dropdown.rgOptions[0].label, label);
      }
    }
  }
});

test("toast settings retain defaults for older installs and round-trip custom values", () => {
  const defaults = normalizeAchievementCompanionSettings({});
  assert.equal(defaults.emulatorToastMode, "off");
  const defaultToast = { sound: "default", position: "default", size: "medium" };
  assert.deepEqual(defaults.emulatorToastByConsole, { pcsx2: defaultToast, xenia: defaultToast, rpcs3: defaultToast, shadps4: defaultToast });
  const previousRelease = normalizeAchievementCompanionSettings({ emulatorToastByConsole: {
    xenia: { ...defaultToast, position: "bottom-center" }, rpcs3: { ...defaultToast, position: "top-right" },
  } });
  assert.equal(previousRelease.emulatorToastByConsole.xenia.position, "bottom-center");
  assert.equal(previousRelease.emulatorToastByConsole.rpcs3.position, "top-right");
  assert.deepEqual(previousRelease.emulatorToastByConsole.shadps4, defaultToast);
  const legacy = normalizeAchievementCompanionSettings({
    emulatorToastMode: "ac", emulatorToastSound: "custom", emulatorToastCustomSoundName: "clip.wav",
    emulatorToastPosition: "top-center", emulatorToastSize: "large",
  });
  const migrated = { sound: "custom", customSoundName: "clip.wav", position: "top-center", size: "large" };
  assert.deepEqual(legacy.emulatorToastByConsole, { pcsx2: defaultToast, xenia: migrated, rpcs3: migrated, shadps4: defaultToast });
  const preferences = normalizeAchievementCompanionSettings({ ...legacy, emulatorToastByConsole: {
    xenia: { sound: "silent", position: "bottom-center", size: "small" }, rpcs3: migrated,
    pcsx2: { sound: "chime", position: "bottom-left", size: "large", style: "invalid" },
    shadps4: { ...defaultToast, style: "xenia" },
  } });
  assert.equal(preferences.emulatorToastByConsole.pcsx2.style, undefined);
  assert.equal(preferences.emulatorToastByConsole.shadps4.style, "xenia");
  assert.notDeepEqual(preferences.emulatorToastByConsole.xenia, preferences.emulatorToastByConsole.rpcs3);
  assert.deepEqual(normalizeAchievementCompanionSettings(JSON.parse(serializeAchievementCompanionSettings(preferences))), preferences);
  const completion = normalizeAchievementCompanionSettings({ emulatorToastByConsole: {
    xenia: { sound: "silent", completionSound: "custom", completionSoundName: "complete.wav" },
  } });
  const saved = normalizeAchievementCompanionSettings(JSON.parse(serializeAchievementCompanionSettings(completion)));
  assert.equal(saved.emulatorToastByConsole.xenia.sound, "silent");
  assert.equal(saved.emulatorToastByConsole.xenia.completionSound, "custom");
  assert.equal(saved.emulatorToastByConsole.xenia.completionSoundName, "complete.wav");
  assert.equal(saved.emulatorToastByConsole.pcsx2.completionSound, undefined);
  assert.deepEqual(normalizeAchievementCompanionSettings({
    emulatorToastMode: "other", emulatorToastSound: "other", emulatorToastPosition: "other", emulatorToastSize: "other",
  }), defaults);
});

test("console default placement is preserved and all six placements support each size", () => {
  const defaults = normalizeAchievementCompanionSettings({}).emulatorToastByConsole;
  assert.match(getEmulatorToastLayout("xenia", defaults.xenia).rules, /left: 50%[\s\S]*bottom: 28px[\s\S]*width: min\(420px/);
  assert.match(getEmulatorToastLayout("rpcs3", defaults.rpcs3).rules, /right: 5vw[\s\S]*top: 16px[\s\S]*width: min\(328px/);
  assert.match(getEmulatorToastLayout("shadps4", defaults.shadps4).rules, /left: -20px[\s\S]*top: 16px[\s\S]*width: min\(350px/);
  assert.match(getEmulatorToastLayout("pcsx2", defaults.pcsx2).rules, /right: 16px[\s\S]*top: 16px[\s\S]*width: min\(360px/);
  assert.match(getEmulatorToastLayout("xenia", defaults.shadps4, "shadps4").rules, /left: 16px[\s\S]*top: 16px[\s\S]*width: min\(420px/);
  const leftRule = { pcsx2: "left: 8px", xenia: "left: 16px", rpcs3: "left: calc(5vw - 20px)", shadps4: "left: -20px" };
  const rightRule = { pcsx2: "right: 16px", xenia: "right: 16px", rpcs3: "right: 5vw", shadps4: "right: 0px" };
  for (const platform of ["pcsx2", "xenia", "rpcs3", "shadps4"] as const) {
    for (const position of EMULATOR_TOAST_POSITIONS) {
      if (position === "default") continue;
      const [edge, horizontal] = position.split("-");
      const positions = { left: leftRule[platform], center: "left: 50%", right: rightRule[platform] };
      for (const size of ["small", "medium", "large"] as const) {
        const layout = getEmulatorToastLayout(platform, { position, size });
        assert.ok(layout.rules.includes(edge === "top" ? "top: 16px" : "bottom: 28px"));
        assert.ok(layout.rules.includes(positions[horizontal as keyof typeof positions]));
        assert.equal(layout.scale, { small: .82, medium: 1, large: 1.18 }[size]);
      }
    }
  }
});

test("custom audio plays alone and missing clips follow each console fallback", async () => {
  const clip = "data:audio/wav;base64,UklGRg==";
  const xenia = "data:audio/mpeg;base64,SUQz";
  const requests: unknown[][] = [];
  let custom: string | undefined = clip;
  let legacy: string | undefined = xenia;
  let ps3Default: string | undefined;
  const ps4Default = "data:audio/mpeg;base64,SUQzBQ==";
  setDeckyBackendCallImplementationForTests(async (route, ...args) => {
    requests.push([route, ...args]);
    if (route === "get_emulator_toast_sound") return custom;
    if (route === "get_shadps4_unlock_chime") return ps4Default;
    return route === "get_rpcs3_unlock_chime" ? ps3Default : legacy;
  });
  try {
    assert.equal(await resolveEmulatorToastSound("rpcs3", "chime"), "chime");
    const silent = await resolveEmulatorToastSound("xenia", "silent");
    assert.equal(silent, "silent");
    assert.deepEqual(emulatorToastSoundOptions(silent), { playSound: false, sound: 0, eType: 14 });
    assert.deepEqual(requests, []);
    assert.deepEqual(await resolveEmulatorToastSound("rpcs3", "custom"), { audio: clip });
    assert.deepEqual(await resolveEmulatorToastSound("xenia", "custom"), { audio: clip });
    assert.deepEqual(await resolveEmulatorToastSound("shadps4", "custom"), { audio: clip });
    assert.deepEqual(await resolveEmulatorToastSound("pcsx2", "custom"), { audio: clip });
    assert.deepEqual(requests, [
      ["get_emulator_toast_sound", "rpcs3"], ["get_emulator_toast_sound", "xenia"], ["get_emulator_toast_sound", "shadps4"],
      ["get_emulator_toast_sound", "pcsx2"],
    ]);
    assert.deepEqual(emulatorToastSoundOptions({ audio: clip }), { playSound: false, sound: 0, eType: 14 });
    assert.deepEqual(await resolveEmulatorToastSound("shadps4", "custom", true), { audio: clip });
    assert.deepEqual(requests.at(-1), ["get_emulator_toast_sound", "shadps4", true]);
    assert.equal(await resolveEmulatorToastSound("xenia", "default", true), "completion-chime");
    custom = "data:text/html;base64,AA==";
    assert.equal(await resolveEmulatorToastSound("rpcs3", "custom", true), "completion-chime");
    assert.equal(await resolveEmulatorToastSound("rpcs3", "custom"), "chime");
    ps3Default = "data:audio/mpeg;base64,SUQzBA==";
    assert.deepEqual(await resolveEmulatorToastSound("rpcs3", "default"), { audio: ps3Default });
    assert.deepEqual(await resolveEmulatorToastSound("shadps4", "default"), { audio: ps4Default });
    assert.equal(await resolveEmulatorToastSound("pcsx2", "default"), "chime");
    assert.deepEqual(await resolveEmulatorToastSound("xenia", "custom"), { audio: xenia });
    legacy = undefined;
    assert.deepEqual(emulatorToastSoundOptions(await resolveEmulatorToastSound("xenia", "default")), { playSound: true });
  } finally {
    setDeckyBackendCallImplementationForTests(undefined);
  }
});
