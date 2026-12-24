import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";
import assert from "node:assert/strict";
import test from "node:test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { APPEARANCE_SETTING_KEYS, ACHIEVEMENT_COMPANION_THEME_OPTIONS, ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY as KEY, DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS as defaults, parseAchievementCompanionSettings, withDefaultAppearanceSettings } from "../src/core/settings";
import { createDeckySettingsStore, loadDeckySettings, readDeckySettings, resetDeckyAppearanceSettings } from "../src/platform/decky/decky-settings";
import { subscribeDeckyRaNativeAchievementInvalidation } from "../src/platform/decky/decky-ra-native-achievement-invalidation";
import { getAppearanceSettingsRowStyle, getCompactAppearanceValueLabel, getNativeAppearanceSettingsRowsCss } from "../src/platform/decky/decky-appearance-settings-layout";
import { achievementCompanionQamTheme, getQamGroupedRowFocusCss, qamPanelFocusRing } from "../src/platform/decky/decky-qam-theme";
import { components } from "./helpers/decky-component-declarations";
import { nativeSteamText as t } from "../src/platform/decky/native-localization";

const changed = { ...defaults, theme: "ac-ember", nativeAchievementLayout: "expanded", showGamePageAchievementBadge: false, gamePageAchievementBadgeStyle: "minimal", gamePageAchievementBadgeSize: "large", gamePageAchievementBadgePosition: "bottom-right", gamePageUpNextPreview: "always", gamePageUpNextDescription: "hidden", gamePageAchievementBadgeColors: { perfected: "red", mastered: "blue", beaten: "gold", inProgress: "green", futureColor: "kept" }, retroAchievementsAchievementMode: "hardcore", recentAchievementsCount: 10, automaticUpdateChecks: false, futureSetting: { keep: [1, 2] } };

test("appearance defaults patch exactly its schema-owned fields and retains unrelated/unknown values", () => {
  const result = withDefaultAppearanceSettings(changed);
  for (const key of APPEARANCE_SETTING_KEYS) {
    if (key !== "gamePageAchievementBadgeColors") assert.deepEqual(result[key], defaults[key]);
  }
  assert.deepEqual(result.gamePageAchievementBadgeColors, { ...defaults.gamePageAchievementBadgeColors, futureColor: "kept" });
  for (const key of Object.keys(changed).filter((key) => !(APPEARANCE_SETTING_KEYS as readonly string[]).includes(key))) assert.deepEqual(result[key], changed[key as keyof typeof changed]);
  assert.deepEqual(withDefaultAppearanceSettings(result), result);
  assert.equal(withDefaultAppearanceSettings(undefined).gamePageAchievementBadgeSize, "small", "reset uses fresh defaults, not the old-record Large migration");
  assert.equal(changed.theme, "ac-ember", "does not mutate the current document");
});

test("confirmed reset persists through the actual store, preserves raw unknown fields after loading, and does not invalidate provider data", async () => {
  const previousLocal = globalThis.localStorage, previousSession = globalThis.sessionStorage;
  const records = new Map([[KEY, JSON.stringify(changed)], ["provider-credentials", "private sentinel"], ["achievement-companion:game-overview:v1", '{"pinnedAchievements":{"target":"kept"},"hiddenSuggestions":["kept"],"goals":"kept"}']]);
  const protectedBefore = [...records].filter(([key]) => key !== KEY);
  let writes = 0, invalidations = 0;
  const stop = subscribeDeckyRaNativeAchievementInvalidation(() => { invalidations++; });
  globalThis.localStorage = { getItem: (key: string) => records.get(key) ?? null, setItem: (key: string, text: string) => { writes++; records.set(key, text); } } as Storage;
  globalThis.sessionStorage = undefined as unknown as Storage;
  try {
    await loadDeckySettings(); // Its normalized in-memory cache omits futureSetting.
    records.set(KEY, JSON.stringify({ ...changed, recentAchievementsCount: 7 }));
    assert.equal(await resetDeckyAppearanceSettings(), true);
    const saved = JSON.parse(records.get(KEY)!);
    assert.deepEqual(saved, withDefaultAppearanceSettings({ ...changed, recentAchievementsCount: 7 }), "read latest raw data at confirmation time");
    assert.deepEqual(readDeckySettings(), parseAchievementCompanionSettings(records.get(KEY)));
    assert.equal((await loadDeckySettings()).gamePageUpNextDescription, "focus");
    assert.equal(await resetDeckyAppearanceSettings(), true);
    assert.equal(writes, 2); assert.equal(invalidations, 0);
    assert.deepEqual([...records].filter(([key]) => key !== KEY), protectedBefore, "credentials and game preferences are untouched");
  } finally { stop(); globalThis.localStorage = previousLocal; globalThis.sessionStorage = previousSession; }
});

test("confirmation Cancel/B makes no writes; OK performs one reset even when activated twice", async () => {
  let calls = 0, closed = 0;
  let finish!: (value: boolean) => void;
  const { AppearanceResetConfirmation } = await components("decky-reset-appearance-button.tsx", ["AppearanceResetConfirmation"], {
    DECKY_VIEWPORT_DIAGNOSTICS: false, t,
    createElement, ConfirmModal: "native-confirm", useState: () => [false, () => {}], useRef: (current: unknown) => ({ current }),
    resetDeckyAppearanceSettings: () => { calls++; return new Promise<boolean>((resolve) => { finish = resolve; }); },
  });
  const cancel = AppearanceResetConfirmation({ closeModal: () => { closed++; } });
  assert.equal(cancel.type, "native-confirm"); assert.equal(cancel.props.strCancelButtonText, "Cancel");
  assert.equal(cancel.props.strOKButtonText, "Reset to Defaults");
  cancel.props.onCancel(); assert.equal(calls, 0); assert.equal(closed, 1);
  const confirm = AppearanceResetConfirmation({ closeModal: () => { closed++; } });
  const first = confirm.props.onOK(); const repeated = confirm.props.onOK();
  assert.equal(calls, 1); finish(true); await Promise.all([first, repeated]); assert.equal(closed, 2);
});

test("failed persistence leaves stored appearance intact and keeps confirmation open", async () => {
  const previousLocal = globalThis.localStorage, previousSession = globalThis.sessionStorage;
  const raw = JSON.stringify(changed);
  globalThis.localStorage = { getItem: () => raw, setItem: () => { throw new Error("quota"); } } as unknown as Storage;
  globalThis.sessionStorage = undefined as unknown as Storage;
  try {
    await loadDeckySettings();
    const before = readDeckySettings();
    assert.equal(await resetDeckyAppearanceSettings(), false);
    assert.deepEqual(readDeckySettings(), before); assert.equal(localStorage.getItem(KEY), raw);
  } finally { globalThis.localStorage = previousLocal; globalThis.sessionStorage = previousSession; }
  let closed = 0, handedOff = 0;
  const errors: unknown[] = [];
  const { AppearanceResetConfirmation } = await components("decky-reset-appearance-button.tsx", ["AppearanceResetConfirmation"], {
    DECKY_VIEWPORT_DIAGNOSTICS: false, t,
    createElement, ConfirmModal: "native-confirm", useState: () => [false, (value: unknown) => errors.push(value)], useRef: (current: unknown) => ({ current }), resetDeckyAppearanceSettings: async () => false,
  });
  await AppearanceResetConfirmation({ closeModal: () => { closed++; }, onReset: () => { handedOff++; } }).props.onOK();
  assert.equal(closed, 0); assert.equal(handedOff, 0); assert.ok(errors.includes(true));
});

test("the existing store notifies mounted settings subscribers after a reset without changing achievement mode", async () => {
  let raw = JSON.stringify(changed), notifications = 0, invalidations = 0;
  const store = await components("decky-settings.ts", ["deckySettingsRevision", "cachedDeckySettingsText", "deckySettingsListeners", "notifyDeckySettingsChanged", "subscribeDeckySettings", "readDeckySettingsText", "readDeckySettings", "createDeckySettingsStore", "resetDeckyAppearanceSettings"], {
    ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY: KEY, parseAchievementCompanionSettings, withDefaultAppearanceSettings,
    readDeckyStorageText: () => raw, writeDeckyStorageTextPreservingExisting: (_key: string, next: string) => { raw = next; return true; },
    publishDeckyRaNativeAchievementInvalidation: () => { invalidations++; },
  });
  const stop = store.subscribeDeckySettings(() => { notifications++; });
  await store.resetDeckyAppearanceSettings();
  assert.equal(notifications, 1); assert.equal(invalidations, 0);
  assert.equal(store.readDeckySettings().theme, defaults.theme);
  assert.equal(store.readDeckySettings().retroAchievementsAchievementMode, "hardcore");
  stop(); await store.resetDeckyAppearanceSettings(); assert.equal(notifications, 1);
});

test("native appearance dropdowns and toggles retain their primitives and guard inside the settings tabs", async () => {
  const modal = await readFile(new URL("../src/platform/decky/decky-plugin-settings-modal.tsx", import.meta.url), "utf8");
  assert.match(modal, /<DeckyModalTabs label=\{t\("qamPluginSettings"\)\}/u);
  assert.match(modal, /<DeckyAppearanceSettingsRow native=\{native\} hint=\{[^\n]+><ToggleField/);
  assert.match(modal, /section === "theme" && <>\s*<ThemeDropdown[^>]* native \/>\s*<NativeAchievementLayoutDropdown value=\{settings\.nativeAchievementLayout\} \/>\s*\{viewer && <PanelSectionRow><SteamMetadataField viewer=\{viewer\} \/><\/PanelSectionRow>\}\s*\{viewer && <PanelSectionRow><SteamHuntersField viewer=\{viewer\} \/><\/PanelSectionRow>\}\s*\{viewer && <PanelSectionRow><SteamHuntersProfileField viewer=\{viewer\} \/><\/PanelSectionRow>\}\s*\{viewer && <PanelSectionRow><RaGameStatsField viewer=\{viewer\} \/><\/PanelSectionRow>\}\s*\{viewer && <PresetLibraryFields viewer=\{viewer\} \/>\}\s*<StyleField label=\{t\("qamGamePageStyles"\)\} description=\{t\("settingsGameStylesHelp"\)\} preference=\{gamePageStyles\} \/>\s*<StyleField label=\{t\("qamAchievementStyles"\)\} description=\{t\("settingsAchievementStylesHelp"\)\} preference=\{achievementStyles\} \/>\s*<StyleField label=\{t\("qamMatchGamePage"\)\} description=\{t\("settingsMatchHelp"\)\} preference=\{matchGamePage\} \/>\s*<DeckyResetAppearanceButton compact native onReset=/u);
  assert.match(modal, /for \(const pref of \[gamePageStyles, achievementStyles, matchGamePage\]\) pref\.set\(true\)/u);
  assert.doesNotMatch(modal, /width: 124px|<select/);
  let guardCalls = 0;
  const guard = () => { guardCalls++; };
  const { GamePageUpNextDisplayDropdown } = await components("decky-plugin-settings-modal.tsx", ["GamePageUpNextDisplayDropdown", "getGamePageBadgeLabelStyle"], {
    createElement, t, DeckyAppearanceSettingsRow: "appearance-row", DropdownItem: "native-dropdown-item", renderAppearanceDropdownValue: (value: unknown) => value,
    useDeckyCompactDropdownPopupGuard: () => guard, NATIVE_QAM_FIELD_INDENT: 0.5, steamTheme: { color: {} }, GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS: ["focus", "always", "hidden"],
  });
  const appearanceRow = GamePageUpNextDisplayDropdown({ mode: "always", disabled: false, setting: "gamePageUpNextPreview", label: "Up Next Preview" });
  assert.equal(typeof appearanceRow.props.hint, "string", "QAM shows help across the row instead of squeezing it beside the control");
  const control = appearanceRow.props.children;
  assert.equal(control.type, "native-dropdown-item"); assert.equal(control.props.selectedOption, "always");
  assert.equal(control.props.childrenContainerWidth, "max", "native grow avoids QAM's 270px fixed preset and 50% narrow cap");
  assert.equal(control.props.indentLevel, undefined);
  assert.equal(control.props.description, undefined);
  assert.equal(control.props.rgOptions[1].label, "Always Show"); control.props.onMenuWillOpen(); assert.equal(guardCalls, 1);
  const native = GamePageUpNextDisplayDropdown({ mode: "always", disabled: false, native: true, setting: "gamePageUpNextPreview", label: "Up Next Preview" }).props.children;
  assert.equal(native.type, "native-dropdown-item");
  assert.equal(native.props.label, "Up Next Preview");
  assert.equal(native.props.renderButtonValue, undefined);
  assert.equal(native.props.bottomSeparator, "standard");
  assert.equal(native.props.description, appearanceRow.props.hint);
  assert.equal(native.props.indentLevel, 0.5);
  native.props.onMenuWillOpen(); assert.equal(guardCalls, 2);
  assert.equal(getCompactAppearanceValueLabel("Always Show"), "Always");
  assert.equal(getCompactAppearanceValueLabel("Blue (Default)"), "Blue");
});

test("the native theme picker hands off only after the new theme is saved", async () => {
  const events: string[] = [];
  const savedTheme = "ac-steam-decky";
  let confirmWrite: (saved: boolean) => void = () => assert.fail("a write was not started");
  const { ThemeDropdown } = await components("decky-plugin-settings-modal.tsx", ["ThemeDropdown"], {
    createElement, t,
    DeckyAppearanceSettingsRow: "appearance-row",
    DropdownItem: "native-dropdown-item",
    useDeckyCompactDropdownPopupGuard: () => () => {},
    ACHIEVEMENT_COMPANION_THEME_OPTIONS,
    ACHIEVEMENT_COMPANION_THEME_DROPDOWN_OPTIONS: [],
    NATIVE_QAM_FIELD_INDENT: 0.5,
    readDeckySettings: () => ({ ...defaults, theme: savedTheme }),
    saveDeckySettings: (settings: { theme: string }) => {
      events.push(`save:${settings.theme}`);
      return new Promise<boolean>((resolve) => { confirmWrite = resolve; });
    },
  });
  const dropdown = ThemeDropdown({
    selectedTheme: savedTheme, native: true,
    onThemeSaved: (theme: string) => { events.push(`handoff:${theme}`); },
  }).props.children;

  const completing = dropdown.props.onChange({ data: "ac-ember" });
  assert.deepEqual(events, ["save:ac-ember"]);
  confirmWrite(true);
  await completing;
  assert.deepEqual(events, ["save:ac-ember", "handoff:ac-ember"]);

  const failing = dropdown.props.onChange({ data: "ac-paper" });
  confirmWrite(false);
  await failing;
  await dropdown.props.onChange({ data: "made-up-theme" });
  await dropdown.props.onChange({ data: "ac-steam-decky" });
  assert.deepEqual(events, ["save:ac-ember", "handoff:ac-ember", "save:ac-paper"]);
});

test("native appearance Reset hands off only after successful close and popup release", async () => {
  const events: string[] = [];
  let shown: any;
  const { AppearanceResetConfirmation, openAppearanceResetConfirmation } = await components(
    "decky-reset-appearance-button.tsx",
    ["AppearanceResetConfirmation", "openAppearanceResetConfirmation"],
    {
      DECKY_VIEWPORT_DIAGNOSTICS: false, t,
      createElement, ConfirmModal: "native-confirm",
      useState: () => [false, () => {}], useRef: (current: unknown) => ({ current }),
      resetDeckyAppearanceSettings: async () => { events.push("save"); return true; },
      beginDeckyCompactPopup: () => () => { events.push("release"); },
      registerDeckyPopupCancel: () => () => {},
      showModal: (element: unknown) => {
        shown = element;
        return { Close: () => { events.push("close"); } };
      },
    },
  );
  const onReset = () => { events.push("handoff"); };
  openAppearanceResetConfirmation(true, onReset);
  AppearanceResetConfirmation(shown.props).props.onCancel();
  assert.deepEqual(events, ["close", "release"]);

  openAppearanceResetConfirmation(true, onReset);
  await AppearanceResetConfirmation(shown.props).props.onOK();
  assert.deepEqual(events, ["close", "release", "save", "close", "release", "handoff"]);
});

test("native reset modal uses compact-session protection and releases ownership once on Cancel", async () => {
  let releases = 0, closes = 0, unregisters = 0;
  let shown: any, registered: (() => void) | undefined;
  const { openAppearanceResetConfirmation } = await components("decky-reset-appearance-button.tsx", ["openAppearanceResetConfirmation"], {
    createElement, t, AppearanceResetConfirmation: "native-confirm-wrapper", beginDeckyCompactPopup: () => () => { releases++; },
    registerDeckyPopupCancel: (callback: () => void) => { registered = callback; return () => { unregisters++; }; },
    showModal: (element: unknown, parent: unknown, options: any) => {
      assert.equal(parent, undefined, "let Steam resolve its native modal window; never pass a button element");
      assert.equal(options.bHideMainWindowForPopouts, false);
      shown = element; return { Close: () => { closes++; } };
    },
  });
  openAppearanceResetConfirmation(true);
  shown.props.closeModal(); registered?.();
  assert.equal(releases, 1); assert.equal(closes, 1); assert.equal(unregisters, 1);
});

test("reset remains a native button and joins the settings modal's control traversal", async () => {
  const direction = () => {};
  let opened = 0;
  const { DeckyResetAppearanceButton } = await components("decky-reset-appearance-button.tsx", ["DeckyResetAppearanceButton"], {
    createElement, t, DialogButton: "native-dialog-button", useRef: () => ({ current: null }), steamTheme: { color: {} },
    openAppearanceResetConfirmation: () => { opened++; },
  });
  const button = DeckyResetAppearanceButton({ onGamepadDirection: direction });
  assert.equal(button.type, "native-dialog-button"); assert.equal(button.props.className, "ac-settings-action");
  assert.equal(button.props.style.color, undefined, "native focus foreground must not be overridden by a light inline color");
  assert.equal(button.props.tabIndex, undefined, "native DialogButton owns its tab stop"); assert.equal(button.props.onGamepadDirection, direction);
  assert.equal(button.props.onActivate, undefined, "one native activation path"); button.props.onClick(); assert.equal(opened, 1);
});

test("responsive native appearance rows align controls and show full selected values without overflow", { skip: !process.env.AC_LAYOUT_BROWSER }, async () => {
  const output = resolve(".tmp/up-next-pins/appearance-layout"); await mkdir(output, { recursive: true });
  const { DeckyQamProviderMenuStyles } = await components("decky-qam-provider-menu-row.tsx", ["DeckyQamProviderMenuStyles"], {
    createElement, theme: achievementCompanionQamTheme, qamPanelFocusRing, getQamGroupedRowFocusCss, qamProviderFontFaces: "",
    gamepadDialogClasses: { Field: "native-field", FieldLabel: "native-label", FieldDescription: "native-description" },
  });
  const menuStyles = DeckyQamProviderMenuStyles().props.children;
  const rows = [
    ["Theme", "", "Blue (Default)"], ["Show game page badge", "Show achievement progress on game pages.", "toggle"],
    ["Up Next Preview", "When to display your next achievement.", "Always Show"], ["Achievement Description", "When to show the achievement requirement.", "Always Show"],
    ["Badge style", "", "Minimal"], ["Badge size", "", "Large"], ["Badge position", "", "Bottom Center"],
    ["Beschreibung der nächsten Errungenschaft", "Längere übersetzte Beschreibung der Einstellung.", "Immer anzeigen"],
    ["Użyj stylu powiadomień innej konsoli", "", "Dźwięk niestandardowy"],
  ];
  const field = (label: string, description: string, value: string) => `<div data-ac-appearance-row><div class="native-field${value === "toggle" ? "" : " native-grow"}"><div><div>${label}</div>${description ? `<small>${description}</small>` : ""}</div><div><div class="native-inner"><div>${value === "toggle" ? '<span class="toggle" data-control></span>' : `<button data-control role="combobox"><span class="DialogDropDown_CurrentDisplay"><span class="ac-appearance-value">${getCompactAppearanceValueLabel(value)}</span></span><span>▾</span></button>`}</div></div></div></div></div>`;
  const sections = [220, 246.67, 300, 700].map((width) => `<section data-width="${width}" style="width:${width}px"><div data-ac-qam-settings-group>${rows.map((row) => field(...row as [string, string, string])).join("")}</div></section>`).join("");
  const html = `<!doctype html><style>body{font:16px Arial}section{margin-bottom:20px}button{font:inherit;padding:10px 16px;display:flex;gap:8px;align-items:center;justify-content:space-between}.DialogDropDown_CurrentDisplay{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}small{display:block;line-height:1.25}.toggle{display:block;width:40px;height:24px;background:gray}
    .native-field:not(.native-grow).native-field:not(.below) > :last-child {max-width:50%}
    #QuickAccess-Menu .native-field.native-fixed .native-inner {min-width:270px}
    ${menuStyles}
    ${getNativeAppearanceSettingsRowsCss("native-field")}</style><div id="QuickAccess-Menu" data-ac-qam-provider-settings>${sections}</div>
    <div id="outside-qam">${field("Search", "", "Find games")}</div><pre id="measurements"></pre><script>
    const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width,height:r.height}};
    document.getElementById('measurements').dataset.outsideDisplay=getComputedStyle(document.querySelector('#outside-qam .native-field')).display;
    document.getElementById('measurements').textContent=JSON.stringify([...document.querySelectorAll('section')].map(s=>({width:Number(s.dataset.width),overflow:s.scrollWidth-s.clientWidth,rows:[...s.querySelectorAll('[data-ac-appearance-row]')].map(r=>({label:rect(r.firstElementChild.firstElementChild),field:rect(r.firstElementChild),control:rect(r.querySelector('[data-control]')),value:r.querySelector('.DialogDropDown_CurrentDisplay')?{scroll:r.querySelector('.DialogDropDown_CurrentDisplay').scrollWidth,client:r.querySelector('.DialogDropDown_CurrentDisplay').clientWidth}:null}))})));
  </script>`;
  const file = resolve(output, "rows.html"); await writeFile(file, html);
  const result = spawnSync(process.env.AC_LAYOUT_BROWSER!, ["--headless", "--disable-gpu", "--disable-extensions", "--disable-background-networking", "--no-first-run", `--user-data-dir=${resolve(output, "browser-profile")}`, "--virtual-time-budget=1000", "--dump-dom", pathToFileURL(file).href], { encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr.slice(-500));
  const reports = JSON.parse(/<pre id="measurements" data-outside-display="block">([^<]+)<\/pre>/.exec(result.stdout)![1]!);
  await writeFile(resolve(output, "measurements.json"), JSON.stringify(reports, null, 2));
  for (const report of reports) {
    assert.ok(report.overflow <= 1);
    for (const row of report.rows) {
      assert.ok(Math.abs(row.label.left - report.rows[0].label.left) < 1);
      assert.ok(Math.abs(row.control.right - report.rows[0].control.right) < 1);
      if (row.value) assert.ok(row.value.scroll <= row.value.client + 1, "selected values wrap rather than truncate");
    }
    if (report.width <= 300) assert.ok(report.rows[3].field.height > report.rows[4].field.height, "wrapped supporting text may increase row height");
  }
  assert.equal(getAppearanceSettingsRowStyle().display, "grid");
});

test("settings tabs keep whole labels and SteamHunters stays one selectable row across languages", {
  skip: !process.env.AC_LAYOUT_BROWSER,
}, async () => {
  const { exports: tabs } = loadLocalComponent("src/platform/decky/decky-modal-scroll.tsx", {
    "./decky-qam-design-icon": {}, "./decky-scroll-viewport": {},
  });
  const { exports: strip } = loadLocalComponent("src/platform/decky/ac-steam-hunters-strip.tsx", {
    "./decky-modal-scroll": {}, "./decky-standard-modal": {}, "./decky-steam-gamepad-focus": {},
  });
  // Steam gives its last PanelSection a 24 px margin, including inside the toast wrapper.
  let frame = "";
  const { exports: modal } = loadLocalComponent("src/platform/decky/decky-standard-modal.tsx", {
    "@decky/ui": { ConfirmModal: "section", showModal(element: { props: { children: unknown[] } }) {
      // Read the style text directly. Server rendering escapes CSS selectors.
      const content = element.props.children[0] as { props: { children: { props: { children: string } }[] } };
      frame = content.props.children[0].props.children;
    } },
    "./steam-theme": {}, "./decky-compact-popup-state": {}, "./decky-steam-gamepad-focus": {},
    "./decky-modal-close-scroll": {}, "./decky-popup-cancel": { registerDeckyPopupCancel() {} },
    "./decky-viewport-diagnostics": { DeckyViewportReadout: () => null },
  });
  modal.openDeckyStandardModal({ title: "Settings", fitSteamContent: true, renderContent: () => null });
  const cases: string[] = [];
  for (const locale of ["en", "de", "es", "pl", "ru"] as const) {
    const labels = (["presetGeneral", "qamTheme", "qamBadgeTab", "qamNotificationsTab", "qamLanguage", "qamUpdates", "qamDiagnosticsTab"] as const)
      .map(key => t(key, undefined, locale));
    for (const width of [540, 608, 722, 822, 1050]) {
      const row = renderToStaticMarkup(createElement(strip.SteamHuntersStrip, {
        game: [[t("shMedian100", undefined, locale), "261h 56m"], [t("shTimeLeft", undefined, locale), "≈ 216h"],
          [t("shFastest100", undefined, locale), "3h 17m"], [t("shPlayersPerfected", undefined, locale), "12,564 / 75,925"]],
        personal: [[t("points", undefined, locale), "909 / 9,846"]], sync: () => null,
      }));
      const raMetrics = [["points", "1,245 / 3,500"], ["progression", "14 / 20"], ["raRareEarned", "8"],
        ["activityRarest", "0.5%"], ["winCondition", "1 / 2"], ["missable", "3 / 5"]].map(([key, value]) =>
          [t(key as Parameters<typeof t>[0], undefined, locale), value]);
      const raRow = renderToStaticMarkup(createElement(strip.GameStatsStrip, {
        title: "RetroAchievements", section: "RA", game: raMetrics, metrics: raMetrics, personal: [], personalTitle: "",
      }));
      const nav = [labels, ["RetroAchievements", "Steam", "PlayStation", t("xboxNetworkProvider", undefined, locale), "Xenia", "RPCS3", "shadPS4"]]
        .map(items => renderToStaticMarkup(createElement(tabs.DeckyModalTabs, {
          label: "Settings", tabs: items.map(label => ({ id: label, label })), active: items[0], onFocusTab() {}, onSelect() {},
        }))).join("");
      cases.push(`<main data-case="${locale}/${width}" style="width:${width}px">${nav}${row}</main><main data-case="ra/${locale}/${width}" style="width:${width}px">${raRow}</main>`);
    }
  }
  const output = resolve(".tmp/ac-settings-layout");
  await mkdir(output, { recursive: true });
  const file = resolve(output, "ac-layout.html");
  await writeFile(file, `<!doctype html><meta charset="utf-8"><style>button{width:100%;font:16px Arial;box-sizing:border-box;border:0}</style>
    <style>${frame}</style><div data-ac-modal-scroll="plugin-settings" style="height:180px;overflow:auto">
      <div data-ac-scroll-content><div data-ac-steam-achievement-toast-settings>
        <div style="height:300px;margin-bottom:24px">Preview completion toast</div>
      </div></div>
    </div>
    ${cases.join("")}<pre id="result"></pre><script>
    const failures=[];
    const viewport = document.querySelector("[data-ac-modal-scroll]");
    if (viewport.scrollHeight !== 300) failures.push("trailing space after final notification control");
    for (const root of document.querySelectorAll("main")) {
      const check=(ok,name)=>{if(!ok)failures.push(root.dataset.case+" "+name)};
      for(const tabs of root.querySelectorAll("[data-ac-modal-tablist]")) {
        check(tabs.scrollWidth<=tabs.clientWidth+1,"tab overflow");
        if(root.clientWidth>=722) check(tabs.clientHeight<=46,"unnecessary second tab row");
        for (const b of tabs.children) {
          const r=document.createRange();r.selectNodeContents(b);
          check(r.getClientRects().length===1 && b.scrollWidth<=b.clientWidth+1,"split tab "+b.innerText);
        }
      }
      const buttons=root.querySelectorAll("[data-ac-hunters-strip], [data-ac-ra-strip]");
      check(buttons.length===1,"one action");
      const button=buttons[0]; button.classList.add("DialogButton");
      const metrics=button.querySelector(".ac-hunters-metrics"), box=metrics.getBoundingClientRect();
      const shown=[...metrics.children].filter(c=>c.getBoundingClientRect().top<box.bottom);
      check(button.clientHeight<=44 && button.scrollWidth<=button.clientWidth+1,"single line");
      check(shown.length>=2 && shown.every(c=>c.getBoundingClientRect().right<=box.right+1 && c.getBoundingClientRect().bottom<=box.bottom+1),"complete stats");
    }
    document.querySelector("#result").textContent=JSON.stringify(failures);
    </script>`);
  const result = spawnSync(process.env.AC_LAYOUT_BROWSER!, ["--headless", "--no-first-run", "--disable-gpu",
    `--user-data-dir=${resolve(output, "ac-profile")}`, "--dump-dom", pathToFileURL(file).href],
    { encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(/<pre id="result">([^<]+)<\/pre>/.exec(result.stdout)![1]!), []);
});
