import assert from "node:assert/strict";
import test from "node:test";
import * as React from "react";
import { createContext, createElement, useContext, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

const strip = loadLocalComponent("src/platform/decky/ac-steam-hunters-strip.tsx", {
  "./decky-modal-scroll": {}, "./decky-standard-modal": {}, "./decky-steam-gamepad-focus": {},
}).exports;

const MY_ROUTE = "/library/app/:appid/achievements/my";
const raSummary = loadLocalComponent("src/platform/decky/ac-ra-game-summary.tsx", { "./ac-steam-hunters-strip": strip, "./decky-app-services": {} }).exports;
const initialProjection = { raGameId: "31", mode: "both", achievements: [{ isUnlocked: true, points: 5, metrics: [] }] };

function fixture({ install = true, allowRouteDiscovery = true, overlay = false, withSubsets = false, consoleStats = false, hiddenControl = false,
  consoleProvider, showToolbarStats = true, globalStatsStorage = new Map<string, string>(), steamSpoilers, localizedStatsLabel,
  friends = false, raToolbar, steamQueryVersion = "legacy", modernStatsLabel = false, privateStatsLocalizer = false }: {
  friends?: boolean; install?: boolean; allowRouteDiscovery?: boolean; overlay?: boolean; withSubsets?: boolean; consoleStats?: boolean;
  hiddenControl?: boolean; consoleProvider?: string; showToolbarStats?: boolean; globalStatsStorage?: Map<string, string>;
  steamSpoilers?: boolean; localizedStatsLabel?: string; modernStatsLabel?: boolean; steamQueryVersion?: "legacy" | "versioned";
  raToolbar?: "n64" | "gamecube" | "wii" | "gb" | "psp" | "nds" | "genesis" | "dreamcast" | "gbc" | "gba" | "ps1" | "snes" | "nes" | "ps2"; privateStatsLocalizer?: boolean;
} = {}) {
  const calls: string[] = [];
  const rendered: Record<string, unknown>[] = [];
  const storedPins = new Map([["first:31", ["501"]]]);
  const consoleModel = { vecUnachieved: [{ strID: `${consoleProvider}:1` }, { strID: `${consoleProvider}:2` }] };
  const pinsFor = (providerId: string, accountId: string) => [...storedPins].flatMap(([key, ids]) => {
    const [owner, gameId] = key.split(":");
    return owner === accountId ? ids.map(achievementId => ({ accountId, gameId, achievementId, providerId })) : [];
  });
  let sets = withSubsets ? ["32", "33"].map(raGameId => ({ projection: { ...initialProjection, raGameId } })) : [];
  let projection: typeof initialProjection | undefined = initialProjection;
  let account = "first";
  let accountRevision = 0;
  let markup = "";
  const routeContext = createContext(null);
  const achievementContext = createContext({ showGlobalRate: false, setShowGlobalRate: (_enabled: boolean) => {}, revealedAchievements: new Set<string>() });
  let changeGlobalStats: ((enabled: boolean) => void) | undefined;
  let changeHidden: ((enabled: boolean) => void) | undefined;
  let steamSpoilerVisibility = { all: false, resetVersion: 0 };
  let individuallyRevealed = new Set<string>();
  let steamGroupsExpanded = false;
  let steamSpoilerListKey: React.Key | null | undefined;
  let raStyleEnabled = raToolbar !== undefined;
  let nativeSetSelection: { groupid?: number | undefined; id?: string } = { id: "locked" };
  let selectFromHero: ((id: number) => void) | undefined;
  let initializeFromHero: (() => void) | undefined;
  const { exports: raControls } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-controls.ts");
  function SetProgressHeader() {
    const filter = useContext(raControls.nativeRaAchievementSetFilter) as {
      selectedId?: number; initializeBase?: () => void; select(id: number): void;
    } | undefined;
    selectFromHero = filter?.select;
    initializeFromHero = filter?.initializeBase;
    return createElement("span", { "data-fixture-selected-set": filter?.selectedId ?? "all" });
  }
  const { exports: globalStats } = loadLocalComponent("src/platform/decky/decky-native-achievement-global-stats.ts", {
    "./storage": {
      readDeckyStorageText: (key: string) => globalStatsStorage.get(key),
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => globalStatsStorage.set(key, value),
    },
  });
  const nativeToggle = () => calls.push("steam-toggle");
  const nativeWrite = () => calls.push("steam-pins");
  let stylePreference = "steam";
  let changeToolbarToggle: ((value: boolean) => void) | undefined;
  const { exports: xeniaPreference } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: () => stylePreference,
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => {
        assert.equal(key, "ac-xenia-native-achievement-style");
        stylePreference = value;
        return true;
      },
    },
  });
  const { renderXeniaBladesToggle } = loadLocalComponent("src/platform/decky/providers/xenia/achievements-style.tsx", {
    "../../assets/achievement-badge/xbox-360-gamerscore-logo.png": "xbox-360-gamerscore-logo.png",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": {},
    "../../decky-native-achievement-jump": {},
    "../../decky-native-console-style-preference": xeniaPreference,
    "../../native-localization": { nativeSteamText: () => "Blades style" },
  }).exports;

  const { exports: preference } = loadLocalComponent("src/platform/decky/decky-native-console-style-preference.ts", {
    "./storage": {
      readDeckyStorageText: () => undefined,
      writeDeckyStorageTextPreservingExisting: (key: string, value: string) => {
        assert.match(key, /^ac-(?:rpcs3|shadps4|ps5)-native-achievement-style$/u);
        calls.push((key.includes("shadps4") ? "PS4 style:" : key.includes("ps5") ? "PS5 style:" : "PS3 style:") + value);
        return true;
      },
    },
  });
  const { renderRpcs3StyleToggle, renderShadPs4StyleToggle, renderPs5StyleToggle } = loadLocalComponent("src/platform/decky/decky-native-playstation-trophy-banner.tsx", {
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps3-controller.svg": "ps3-controller.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps4-controller.svg": "ps4-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": {},
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/ps5-controller.svg": "ps5-controller.svg",
    "./decky-native-console-style-preference": preference,
    "./decky-native-achievement-hero-sets": loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports,
  }).exports;

  function FilterOption({ value, onItemSelectionChange, ...props }: {
    value: string; onItemSelectionChange(value: string): void; "data-ac-ra-achievement-filter-option"?: string;
  }) {
    return createElement("button", { role: "option", ...props, onClick: () => onItemSelectionChange(value) }, value);
  }
  function SetAndStatusFilter({ setTypeFilter }: { setTypeFilter(update: (previous: typeof nativeSetSelection) => typeof nativeSetSelection): void }) {
    return createElement("div", { "data-fixture-filter": "#Achievements_Filter_AllAchievements" },
      createElement("button", { role: "combobox" }, "All Achievements"),
      createElement(FilterOption, { value: "Locked", onItemSelectionChange: id => setTypeFilter(previous => ({ ...previous, id })) }));
  }
  function SearchEntry(props: { onTextChange(value: string): void; refKeyboardHandle?: unknown; inputRef?: unknown }) {
    return createElement("input", { placeholder: "Search", "data-fixture-keyboard-handles":
      typeof props.refKeyboardHandle === "function" && typeof props.inputRef === "function" });
  }
  function Toolbar({ setShowGlobalRate, setTypeFilter }: {
    setTypeFilter(update: (previous: typeof nativeSetSelection) => typeof nativeSetSelection): void;
    typeFilter: typeof nativeSetSelection;
    setShowGlobalRate: () => void;
  }) {
    const localized = localizedStatsLabel ?? "#Achievements_Toolbar_ShowGlobalStats";
    const stats = useContext(achievementContext);
    changeGlobalStats = stats.setShowGlobalRate;
    function Group({ children, minWidth, wrap, ...props }: { children?: ReactNode; minWidth?: string; wrap?: string; direction?: "row" }) {
      const markers = Object.fromEntries(Object.entries(props).filter(([key]) => key.startsWith("data-ac-ra-") || key === "data-ac-console-toolbar"));
      return createElement("div", { ...markers, ...(minWidth === undefined ? {} : { "data-fixture-toolbar-left": "" }),
        ...(wrap === undefined ? {} : { "data-fixture-native-wrap": wrap }),
      }, children);
    }
    function StatsLabel({ label, icon }: { label: string; icon: string }) {
      return createElement("span", { "data-fixture-stats-icon": icon }, label);
    }
    function Toggle({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
      changeToolbarToggle = onChange;
      return createElement("button", { role: "switch", "aria-checked": value }, "Native switch");
    }
    return createElement(Group, null, [
      createElement(Group, { key: "left", minWidth: "max-content" }, [
        showToolbarStats && createElement(Group, { key: "stats" }, [
          modernStatsLabel ? createElement(StatsLabel, { key: "label", label: localized, icon: "graph" })
            : createElement("span", { key: "label" }, localized),
          createElement(Toggle, { key: "toggle", value: stats.showGlobalRate, onChange: stats.setShowGlobalRate ?? setShowGlobalRate }),
        ]),
        createElement(Group, { key: "pins" }, [
          createElement("span", { key: "pin-label" }, "Pin Achievements"),
          createElement(({ value }: { value: boolean }) => createElement("button", { "aria-pressed": value }, "Pin switch"),
            { key: "pin-toggle", value: false, onChange: () => {} }),
        ]),
      ]),
      ...(raToolbar !== undefined ? [
        createElement(Group, { key: "filters", direction: "row" }, createElement(SetAndStatusFilter, { setTypeFilter })),
        createElement(Group, { key: "search" }, createElement(SearchEntry, { onTextChange: () => {} })),
      ] : [createElement("input", { key: "search", placeholder: "Search" })]),
    ]);
  }

  function SteamSpoilerList() {
    const { revealedAchievements } = useContext(achievementContext);
    const revealedHiddenGroups = steamGroupsExpanded;
    const renderHiddenSummary = () => createElement(() => null, { key: "summary", onReveal: () => { steamGroupsExpanded = true; } });
    return createElement(({ renderItem }: { renderItem(index: number): ReactNode }) =>
      createElement("div", { "data-spoilers-revealed": revealedAchievements.has("SPOILER") }, renderItem(1)), {
      hintVirtualizeType: "element", nRows: 2, getItemKey: (index: number) => index === 1 ? "r0:2" : revealedHiddenGroups ? "r0:1" : "hs0",
      renderItem: (index: number) => createElement("div", null, index === 1
        ? [createElement(() => null, { key: "ordinary", onReveal: () => assert.fail("ordinary rows must keep their own reveal action") }),
          createElement(DatedRow, { key: "date", tableindex: index, progress: dateProgress })]
        : steamQueryVersion === "versioned"
          ? [renderHiddenSummary(), createElement("span", { key: "divider" })]
          : renderHiddenSummary()),
    });
  }

  const dateProgress = { unlocked: true, unlock_time: Date.parse("2026-08-31T12:06:00Z") / 1000 };
  function DateSlot({ progress }: { progress: typeof dateProgress }) {
    const message = progress.unlocked ? "#Achievements_Row_UnlockedOnDate" : "#Achievements_Row_ProgressCount";
    return createElement("span", { "data-fixture-native-timestamp": message }, "Native unlock date");
  }
  function DatedRow({ tableindex, progress }: { tableindex: number; progress: typeof dateProgress }) {
    return createElement("div", { "data-tableindex": tableindex }, createElement(DateSlot, { progress }));
  }
  function NativeDatedList() {
    const revealedHiddenGroups = steamGroupsExpanded;
    return createElement(({ renderItem }: { renderItem(index: number): ReactNode }) => createElement("div", null, renderItem(0)), {
      hintVirtualizeType: "element", nRows: 1, getItemKey: () => revealedHiddenGroups ? "hs0" : "r0:1",
      renderItem: index => createElement(DatedRow, { tableindex: index, progress: dateProgress }),
    });
  }

  function FriendPicker() {
    return createElement("button", null, "#Achievements_Compare_FriendPickerPlaceholder");
  }
  function FriendBanner(_props: Record<string, unknown>) {
    const refFriends = "friend count";
    const refRow = createElement("div", null, createElement(FriendPicker));
    return createElement("section", null, refFriends, refRow);
  }

  function Panel(props: Record<string, unknown>) {
    if (props === undefined) return null;
    rendered.push(props);
    return createElement(achievementContext.Provider, {
      value: {
        appid: props["appid"], targetsteamid: props["targetsteamid"],
        showGlobalRate: false, setShowGlobalRate: nativeToggle, revealedAchievements: individuallyRevealed,
        setRevealedAchievements(value: Set<string>) { individuallyRevealed = value; },
      } as React.ContextType<typeof achievementContext>,
    }, createElement("div", null, [
      props["headerContent"] === undefined ? null : createElement("header", { key: "header" }, props["headerContent"] as ReactNode),
      friends ? createElement(FriendBanner, { key: "friends", appid: props["appid"], selectedValue: [], onSelectionChange() {} }) : null,
      consoleStats ? createElement(Toolbar, { key: "toolbar",
        typeFilter: nativeSetSelection,
        setTypeFilter: (update: (previous: typeof nativeSetSelection) => typeof nativeSetSelection) => { nativeSetSelection = update(nativeSetSelection); },
        setShowGlobalRate: () => {},
      }) : null,
      steamSpoilers ? createElement(SteamSpoilerList, { key: "spoilers" }) : null,
      raToolbar !== undefined ? createElement(NativeDatedList, { key: "earned-date" }) : null,
    ]));
  }

  class Route {
    constructor(readonly props: { path: string; children: ReactElement; computedMatch: boolean }) {}
    render(): ReactElement {
      return createElement(routeContext.Consumer, null, (() => createElement(routeContext.Provider, {
        value: null,
        children: this.props.computedMatch ? this.props.children : null,
      })) as () => ReactNode);
    }
  }

  const layout = {
    $$typeof: Symbol.for("react.forward_ref"),
    render(props: { children: ReactNode; padForHeader: boolean; padForFooter: boolean; contentMaxWidth?: string }) {
      const { padForHeader, padForFooter, contentMaxWidth, children } = props;
      return createElement("div", { className: "GamepadPage", "data-pads": [padForHeader, padForFooter, contentMaxWidth].join() }, children);
    },
  };
  const nativeActions = loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx", {
    react: { ...React, createElement: (...args: Parameters<typeof createElement>) => {
      const element = createElement(...args);
      if (Object.hasOwn(element.props, "acRevealSpoilers")) {
        if (steamSpoilerListKey !== undefined && steamSpoilerListKey !== element.key) steamGroupsExpanded = false;
        steamSpoilerListKey = element.key;
      }
      return element;
    } },
  }).exports;
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-pinning.tsx", {
    "./ac-ra-game-summary": raSummary,
    ...(steamSpoilers === true ? { react: { ...React, useState: () => [steamSpoilerVisibility,
      (update: (previous: typeof steamSpoilerVisibility) => typeof steamSpoilerVisibility) => {
        steamSpoilerVisibility = update(steamSpoilerVisibility);
      }],
      useEffect: (effect: () => void) => effect() } } : {}),
    "@decky/ui": {
      Toggle: ({ value, onChange }: { value: boolean; onChange: (enabled: boolean) => void }) => {
        if (steamSpoilers !== undefined) changeHidden = onChange;
        return createElement("button", { role: "switch", "aria-checked": value });
      },
      findModuleExport: (predicate: (value: unknown) => boolean) => allowRouteDiscovery ? [Route, layout,
        ...(localizedStatsLabel === undefined || privateStatsLocalizer ? []
          : [{ HasKey: (key: string) => key === "#Achievements_Toolbar_ShowGlobalStats", Localize: () => localizedStatsLabel }]),
      ].find(predicate) : undefined,
      beforePatch: (component: typeof layout, property: "render", callback: (args: unknown[]) => void) => {
        const original = component[property];
        component[property] = function (...args: Parameters<typeof original>) {
          callback(args);
          return original.call(this, ...args);
        };
        return { unpatch: () => { component[property] = original; } };
      },
      afterPatch: (prototype: typeof Route.prototype, property: "render", patch: (args: unknown[], result: unknown) => ReactElement) => {
        const original = prototype[property];
        prototype[property] = function () { return patch.call(this, [], original.call(this)); };
        return { unpatch: () => { prototype[property] = original; } };
      },
    },
    "./decky-native-achievement-global-stats": globalStats,
    "./ac-network-comparison": { networkComparison: () => undefined },
    "./decky-friend-comparison": { FriendComparisonButton: () => createElement("button", null, "Compare friends") },
    "./decky-steam-hunters-summary": loadLocalComponent("src/platform/decky/decky-steam-hunters-summary.tsx", {
      "./ac-steam-hunters-strip": strip,
      "./decky-native-achievement-global-stats": globalStats,
      "./decky-settings": { useDeckySettings: () => ({ steamHuntersPersonalDataEnabled: true }) },
      react: { ...React, useState: (initial: unknown) => Array.isArray(initial)
        ? [[["Points", "21 / 51"]]]
        : [{ appId: 620, achievementCount: 10, medianCompletionTime: 230, tags: [] }] },
    }).exports,
    "./decky-native-achievement-actions": nativeActions,
    "./decky-native-ra-achievement-controls": raControls,
    "./decky-native-achievement-dates": loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
      "./decky-native-achievement-actions": nativeActions,
      "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
    }).exports,
    "./decky-native-ra-achievement-search": loadLocalComponent("src/platform/decky/decky-native-ra-achievement-search.tsx", {
      "./decky-scroll-viewport": {},
    }).exports,
    "./decky-game-overview-preferences": {
      useSavedPinnedAchievements: () => ({ pins: pinsFor("retroachievements", account) }),
      usePinnedAchievementsForAccounts: (accounts: Record<string, string>) => Object.entries(accounts).flatMap(([provider, owner]) => pinsFor(provider, owner)),
      isAchievementPinned: ({ accountId, gameId }: { accountId: string; gameId: string }, id: string) =>
        storedPins.get(accountId + ":" + gameId)?.includes(id) ?? false,
      pinAchievement: (scope: { accountId: string; gameId: string }, id: string, mode: string) => {
        calls.push([scope.accountId, id, mode].join(":"));
        const key = scope.accountId + ":" + scope.gameId;
        storedPins.set(key, [id, ...(storedPins.get(key) ?? []).filter(value => value !== id)]);
      },
      unpinAchievement: (scope: { accountId: string; gameId: string }, expected: string) => {
        const key = scope.accountId + ":" + scope.gameId;
        const ids = storedPins.get(key);
        if (ids?.includes(expected)) {
          calls.push(scope.accountId + ":unpin:" + expected);
          storedPins.set(key, ids.filter(id => id !== expected));
        }
      },
    },
  });
  const patch = install ? (overlay ? exports.installNativeRaOverlayAchievementPinning : exports.installNativeRaAchievementPinning)({
    isShortcut: (appId: number) => appId === 7 || appId === 8 && consoleProvider !== undefined,
    readAccountRevision: () => accountRevision,
    ...(raToolbar !== undefined ? { themedRaToolbar: {
      read: (appId: number, viewer: string) => appId === 7 && viewer === "current" ? raToolbar : undefined,
      readTheme: (theme: string) => theme === raToolbar && raStyleEnabled,
      subscribe: () => () => {},
    } } : {}),
    readSteamQueries: (appId: number, viewer: string) => appId === 620 && viewer === "current" && steamSpoilers !== undefined ? {
      getQueryData: (key: readonly unknown[]) => {
        if (key[0] !== "achievements" || key[1] !== 620) return undefined;
        if (key[2] === "globalpercentages") return { percentages: { 1: 20 } };
        if (key[2] === (steamQueryVersion === "versioned" ? "schema_v2" : "schema")) {
          return { appid: 620, language: "english", schema_hash: 108, schema_version: 2, groups: [{ id: 0, achievements: [
            { internal_key: 1, api_name: "SPOILER", hidden: steamSpoilers },
          ] }] };
        }
        if (key[2] === (steamQueryVersion === "versioned" ? "local_user_achievements" : "user_achievements") && key[3] === "current") {
          return { appid: 620, steamid: "current", schema_hash: 108,
            achievements: { 1: { internal_key: 1, unlocked: false, unlock_time: 0 } },
            groups: { 0: { groupid: 0, is_achievable: true, completed_achievements: 0, is_completed: false } } };
        }
        return undefined;
      },
      getQueryCache: () => ({ subscribe: () => () => {} }),
    } : undefined,
    readGlobalStatsSystem: (appId: number, viewer: string) => {
      if (!consoleStats || viewer !== "current") return undefined;
      if (appId === 620 && steamSpoilers !== undefined) return "steam";
      if (appId === 7) return "retroachievements:" + (raToolbar ?? "n64");
      if (appId === 17) return "retroachievements:snes";
      if (appId === 16) return "psn:PS5";
      if (appId === 18) return "xbox-network:xbox-one";
      if (overlay ? appId === 8 && consoleProvider === "gog" : [8, 9, 10, 11, 12, 13, 14, 15].includes(appId)) return null;
      return undefined;
    },
    consoleStyles: [
      { appliesTo: (appId: number, viewer: string) => viewer === "current" && [8, 11].includes(appId), render: renderXeniaBladesToggle },
      { appliesTo: (appId: number, viewer: string) => viewer === "current" && [12, 13].includes(appId), render: renderRpcs3StyleToggle },
      { appliesTo: (appId: number, viewer: string) => viewer === "current" && [14, 15].includes(appId), render: renderShadPs4StyleToggle },
      { appliesTo: (appId: number, viewer: string) => appId === 16 && viewer === "current", render: renderPs5StyleToggle },
    ],
    readProjection: (appId: number, viewer: string) => appId === 7 && viewer === "current" ? projection : undefined,
    readConsoleModel: (appId: number, viewer: string) => appId === 8 && viewer === "current" && consoleProvider !== undefined ? consoleModel : undefined,
    readConsoleScope: (appId: number, viewer: string) => appId === 8 && viewer === "current" && consoleProvider !== undefined
      ? { providerId: consoleProvider, accountId: "console-account", gameId: "8" } : undefined,
    readSubsets: () => sets,
    resolveTarget: (_appId: number, { strID }: { strID: string }) => {
      const gameId = /^ra:(501|502)$/u.test(strID) ? "31"
        : /^ra:(601|602)$/u.test(strID) ? "32"
        : strID === "ra:701" ? "33" : undefined;
      if (gameId === undefined || (gameId !== "31" && !sets.some(set => set.projection.raGameId === gameId))) return undefined;
      return { providerId: "retroachievements", accountId: account, gameId, achievementId: strID.slice(3), mode: "hardcore" };
    },
    subscribe: () => () => undefined,
  }, raToolbar !== undefined ? () => createElement(SetProgressHeader) : overlay && hiddenControl ? () => createElement("span", { key: "summary" }, "Console summary") : undefined,
  hiddenControl ? (appId: number, viewer: string) => appId === 8 && viewer === "current"
    ? createElement("button", { key: "hidden" }, consoleProvider === "gog" ? "GOG style and Hidden" : "Hidden trophies")
    : undefined : undefined) : undefined;

  function render({ appId = 7, viewer = "current", path = MY_ROUTE, hasNativePinning = true } = {}) {
    const panel = createElement(Panel, {
      appid: appId, targetsteamid: viewer, pinnedAchievements: [], showPinning: true,
      ...(overlay ? { asPanel: true, headerVariant: "compact" } : {}),
      ...(hasNativePinning ? { setPinnedAchievements: nativeWrite, setShowPinning: nativeToggle } : {}),
    });
    markup = renderToStaticMarkup(overlay
      ? layout.render({ children: createElement("section", null, panel), padForHeader: false, padForFooter: false, scrollable: false } as Parameters<typeof layout.render>[0])
      : new Route({ path, children: panel, computedMatch: true }).render());
    const props = rendered.at(-1)!;
    return { ...props, setPinnedAchievements: props["setPinnedAchievements"] as ((next: string[] | ((previous: string[]) => string[])) => void) | undefined };
  }

  return {
    calls, render, patch, nativeWrite, nativeToggle, markup: () => markup,
    changeGlobalStats: (value: boolean) => changeGlobalStats?.(value),
    changeHidden: (value: boolean) => changeHidden?.(value),
    steamGroupsExpanded: () => steamGroupsExpanded,
    setRaStyle: (enabled: boolean) => { raStyleEnabled = enabled; },
    selectNativeSet: (groupid: number | undefined) => { nativeSetSelection = { ...nativeSetSelection, groupid }; },
    selectSetFromHero: (groupid: number) => { selectFromHero?.(groupid); },
    initializeBaseFromHero: () => { initializeFromHero?.(); },
    readNativeSetSelection: () => nativeSetSelection,
    revealOneSteamSpoiler: () => { individuallyRevealed = new Set(["SPOILER"]); },
    changeToolbarToggle: (value: boolean) => changeToolbarToggle?.(value),
    stylePreference: () => stylePreference,
    externalPin: (id: string | undefined) => { if (id === undefined) storedPins.delete(account + ":31"); else storedPins.set(account + ":31", [id]); },
    readSavedPin: (gameId: string) => storedPins.get(account + ":" + gameId)?.[0],
    clearSubsets: () => { sets = []; },
    switchAccount: () => { account = "second"; accountRevision++; },
    clearProjection: () => { projection = undefined; },
  };
}

test("SteamHunters is on by default and respects the same choice in the library and overlay", () => {
  for (const overlay of [false, true]) {
    const globalStatsStorage = new Map<string, string>();
    const f = fixture({ overlay, consoleStats: true, steamSpoilers: false, globalStatsStorage });
    f.render({ appId: 620 });
    assert.match(f.markup(), /Median 100%/u);
    assert.equal(f.markup().match(/data-ac-hunters-strip=/gu)?.length, 1);
    assert.match(f.markup(), /Points.*21 \/ 51/u);
    globalStatsStorage.set("ac-native-library:current:steamHunters", "off");
    f.render({ appId: 620 });
    assert.doesNotMatch(f.markup(), /Median 100%/u);
    assert.match(f.markup(), /Points.*21 \/ 51/u);
    globalStatsStorage.set("ac-native-library:current:steamHuntersProfile", "off");
    f.render({ appId: 620 });
    assert.doesNotMatch(f.markup(), /SteamHunters|steamhunters.com/u);
    assert.match(f.markup(), /Pin Achievements/u);
    globalStatsStorage.set("ac-native-library:current:steamHunters", "on");
    f.render({ appId: 620 });
    assert.match(f.markup(), /Median 100%/u);
    assert.doesNotMatch(f.markup(), /Points.*21 \/ 51/u);
  }
});

test("Steam's pinned section keeps existing RA pins and allows a second pin for the same game", () => {
  const before = fixture({ install: false });
  assert.deepEqual(before.render()["pinnedAchievements"], []);

  const f = fixture();
  const first = f.render();
  assert.deepEqual(first["pinnedAchievements"], ["ra:501"]);
  assert.equal(first["setShowPinning"], f.nativeToggle);
  first.setPinnedAchievements?.(previous => [...previous, "ra:502"]);
  assert.deepEqual(f.calls, ["first:502:hardcore"]);
  const second = f.render();
  assert.deepEqual(second["pinnedAchievements"], ["ra:502", "ra:501"]);
  second.setPinnedAchievements?.(["ra:501"]);
  assert.deepEqual(f.calls, ["first:502:hardcore", "first:unpin:502"]);
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501"]);
  f.externalPin("501");
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501"]);
});

test("Steam and friend routes, unverified shortcuts, and unsupported host components keep their native props", () => {
  const f = fixture();
  for (const props of [{ appId: 4 }, { viewer: "friend" }, { path: "/library/app/:appid/achievements/friend" }]) {
    assert.equal(f.render(props).setPinnedAchievements, f.nativeWrite);
  }
  assert.equal(f.render({ hasNativePinning: false }).setPinnedAchievements, undefined);
  f.clearProjection();
  assert.equal(f.render().setPinnedAchievements, f.nativeWrite);
  assert.equal(fixture({ allowRouteDiscovery: false }).patch, undefined);
});

test("Only verified achievements are writable and stale callbacks cannot change another pin or account", () => {
  const f = fixture();
  const first = f.render();
  first.setPinnedAchievements?.(["ra:999"]);
  first.setPinnedAchievements?.(["steam-id"]);
  f.externalPin("502");
  first.setPinnedAchievements?.([]);
  assert.deepEqual(f.calls, []);
  first.setPinnedAchievements?.(["ra:502"]);
  assert.deepEqual(f.calls, []);
  const active = f.render();
  f.switchAccount();
  active.setPinnedAchievements?.(["ra:501"]);
  active.setPinnedAchievements?.([]);
  assert.deepEqual(f.calls, []);
  f.patch?.unpatch();
  assert.equal(f.render().setPinnedAchievements, f.nativeWrite);
});

test("the in-game Steam panel shows and edits the existing RetroAchievements pin", () => {
  const f = fixture({ overlay: true });
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501"]);
  assert.equal(f.render({ appId: 4 }).setPinnedAchievements, f.nativeWrite);
  f.render().setPinnedAchievements?.(["ra:501", "ra:502"]);
  assert.deepEqual(f.calls, ["first:502:hardcore"]);
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:502", "ra:501"]);
});

test("the updated Steam client can find its private overlay layout through Decky", () => {
  const layout = {
    $$typeof: Symbol.for("react.forward_ref"),
    render({ children, padForHeader, padForFooter, contentMaxWidth, scrollable, headerVisibility }: Record<string, unknown>) {
      return { children, padForHeader, padForFooter, contentMaxWidth, scrollable, headerVisibility };
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "DFL");
  Object.defineProperty(globalThis, "DFL", { configurable: true, value: {
    findVar: (match: (candidate: unknown) => boolean) => match(layout) ? layout : undefined,
  } });
  try {
    let patched: unknown;
    const { exports } = loadLocalComponent("src/platform/decky/decky-native-ra-achievement-pinning.tsx", {
      "./ac-ra-game-summary": raSummary,
      "@decky/ui": { findModuleExport: () => undefined, beforePatch: (candidate: unknown, key: string) => {
        assert.equal(key, "render");
        patched = candidate;
        return { unpatch: () => {} };
      } },
      "./ac-network-comparison": { networkComparison: () => undefined },
      "./decky-friend-comparison": { FriendComparisonButton: () => createElement("button", null, "Compare friends") },
    "./decky-steam-hunters-summary": loadLocalComponent("src/platform/decky/decky-steam-hunters-summary.tsx", { "./ac-steam-hunters-strip": strip }).exports,
      "./decky-game-overview-preferences": {},
      "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
      "./decky-native-achievement-dates": { createNativeAchievementDateDecorator: () => undefined },
      "./decky-native-ra-achievement-search": {},
    });
    assert.ok(exports.installNativeRaOverlayAchievementPinning({ subscribe: () => () => {} }));
    assert.equal(patched, layout);
  } finally {
    if (original === undefined) Reflect.deleteProperty(globalThis, "DFL");
    else Object.defineProperty(globalThis, "DFL", original);
  }
});

test("emulator and PSN lists keep native pin controls and save independent pins", () => {
  for (const consoleProvider of ["rpcs3", "shadps4", "xenia", "psn"]) {
    const f = fixture({ consoleProvider });
    const first = f.render({ appId: 8 });
    assert.equal(first["showPinning"], false);
    assert.equal(typeof first["setShowPinning"], "function");
    assert.deepEqual(f.calls, []);
    first.setPinnedAchievements?.([`${consoleProvider}:1`, `${consoleProvider}:2`]);
    const second = f.render({ appId: 8 });
    assert.deepEqual(second["pinnedAchievements"], [`${consoleProvider}:1`, `${consoleProvider}:2`]);
    second.setPinnedAchievements?.([`${consoleProvider}:2`]);
    assert.deepEqual(f.render({ appId: 8 })["pinnedAchievements"], [`${consoleProvider}:2`]);
    assert.equal(f.render({ appId: 8 })["setShowPinning"], f.nativeToggle);
    assert.equal(f.render({ appId: 8, viewer: "friend" }).setPinnedAchievements, f.nativeWrite);
  }
});

test("the library and overlay open empty RA pin editors closed without changing Steam's setting", () => {
  const f = fixture();
  f.externalPin(undefined);
  assert.equal(f.render()["showPinning"], false);
  assert.deepEqual(f.calls, []);
  const inGame = fixture({ overlay: true });
  inGame.externalPin(undefined);
  assert.equal(inGame.render()["showPinning"], false);
});

test("native subset pins use the child game's scope and preserve the base and sibling pins", () => {
  const f = fixture({ withSubsets: true });
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501"]);
  f.render().setPinnedAchievements?.(["ra:501", "ra:601"]);
  assert.equal(f.readSavedPin("31"), "501");
  assert.equal(f.readSavedPin("32"), "601");
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501", "ra:601"]);

  f.render().setPinnedAchievements?.(["ra:501", "ra:601", "ra:701"]);
  f.render().setPinnedAchievements?.(["ra:501", "ra:601", "ra:701", "ra:602"]);
  assert.equal(f.readSavedPin("32"), "602");
  assert.equal(f.readSavedPin("33"), "701");
  f.render().setPinnedAchievements?.(["ra:501", "ra:701"]);
  assert.equal(f.readSavedPin("31"), "501");
  assert.equal(f.readSavedPin("32"), undefined);
  assert.equal(f.readSavedPin("33"), "701");
});

test("a native callback retained after leaving a verified subset cannot change its pins", () => {
  const f = fixture({ withSubsets: true });
  const first = f.render();
  first.setPinnedAchievements?.(["ra:501", "ra:601"]);
  const withPin = f.render();
  f.clearSubsets();
  withPin.setPinnedAchievements?.(["ra:501"]);
  withPin.setPinnedAchievements?.(["ra:501", "ra:601", "ra:602"]);
  assert.equal(f.readSavedPin("32"), "601");
  assert.deepEqual(f.render()["pinnedAchievements"], ["ra:501"]);
});

test("console My Achievements removes only Steam's native global stats control", () => {
  const f = fixture({ consoleStats: true });
  for (const appId of [9, 10]) {
    f.render({ appId });
    assert.doesNotMatch(f.markup(), /ShowGlobalStats|Native switch|Blades style/u);
    assert.match(f.markup(), /Pin Achievements/u);
    assert.match(f.markup(), /placeholder="Search"/u);
  }
  for (const appId of [7, 620]) {
    f.render({ appId });
    assert.match(f.markup(), /ShowGlobalStats/u);
    assert.match(f.markup(), /Native switch/u);
  }
  f.render({ appId: 8, viewer: "other" });
  assert.match(f.markup(), /ShowGlobalStats/u);
  assert.doesNotMatch(f.markup(), /Blades style/u);
  f.render({ appId: 8, path: "/library/app/:appid/achievements/global" });
  assert.match(f.markup(), /ShowGlobalStats/u);
  assert.doesNotMatch(f.markup(), /Blades style/u);
});

test("Xbox 360 titles share the saved Blades style through the native stats switch slot", () => {
  const f = fixture({ consoleStats: true });
  f.render({ appId: 8 });
  assert.doesNotMatch(f.markup(), /ShowGlobalStats/u);
  assert.match(f.markup(), /Blades style<\/span><button role="switch" aria-checked="false">Native switch<\/button>/u);
  assert.match(f.markup(), /Native switch.*Pin Achievements.*placeholder="Search"/u);
  f.changeToolbarToggle(true);
  assert.equal(f.stylePreference(), "blades");
  f.render({ appId: 11 });
  assert.match(f.markup(), /role="switch" aria-checked="true"/u);
  f.changeToolbarToggle(false);
  assert.equal(f.stylePreference(), "steam");
  f.render({ appId: 8 });
  assert.match(f.markup(), /role="switch" aria-checked="false"/u);
});

test("the hidden achievement switch stays in the native toolbar beside pinning and search", () => {
  const f = fixture({ consoleStats: true, hiddenControl: true });
  f.render({ appId: 8 });
  assert.match(f.markup(), /Pin Achievements.*Hidden trophies.*placeholder="Search"/u);
  f.render({ appId: 8, viewer: "friend" });
  assert.doesNotMatch(f.markup(), /Hidden trophies/u);
});

test("Steam-native spoiler games show Hidden in both toolbars and ordinary games omit it", () => {
  for (const [overlay, steamQueryVersion] of [[false, "legacy"], [true, "legacy"], [false, "versioned"], [true, "versioned"]] as const) {
    const spoilers = fixture({ overlay, steamQueryVersion, consoleStats: true, steamSpoilers: true });
    assert.equal(spoilers.render({ appId: 620 }).setPinnedAchievements, spoilers.nativeWrite);
    assert.match(spoilers.markup(), /aria-label="Show hidden achievements".*aria-checked="false"/u);
    assert.match(spoilers.markup(), /data-tableindex="1".*<time.*31\.08\.26,/u);
    spoilers.revealOneSteamSpoiler();
    spoilers.render({ appId: 620 });
    assert.match(spoilers.markup(), /aria-label="Show hidden achievements".*aria-checked="false"/u);
    assert.match(spoilers.markup(), /data-spoilers-revealed="true"/u);
    spoilers.changeHidden(false);
    spoilers.render({ appId: 620 });
    assert.match(spoilers.markup(), /data-spoilers-revealed="true"/u, "an already-off switch preserves a single native reveal");
    spoilers.changeHidden(true);
    spoilers.render({ appId: 620 });
    assert.match(spoilers.markup(), /aria-label="Show hidden achievements".*aria-checked="true"/u);
    assert.match(spoilers.markup(), /data-spoilers-revealed="true"/u);
    assert.equal(spoilers.steamGroupsExpanded(), true);
    spoilers.changeHidden(false);
    spoilers.render({ appId: 620 });
    assert.match(spoilers.markup(), /data-spoilers-revealed="false"/u);
    assert.equal(spoilers.steamGroupsExpanded(), false, "turning off bulk Hidden remounts only the list and restores the group summary");
    spoilers.render({ appId: 620, viewer: "friend" });
    assert.doesNotMatch(spoilers.markup(), /aria-label="Show hidden achievements"/u);
    const ordinary = fixture({ overlay, steamQueryVersion, consoleStats: true, steamSpoilers: false });
    ordinary.render({ appId: 620 });
    assert.doesNotMatch(ordinary.markup(), /aria-label="Show hidden achievements"/u);
  }
});

test("the matching Steam translation lets the toolbar remove stats without removing pinning", () => {
  const f = fixture({ consoleStats: true, localizedStatsLabel: "Pokaż statystyki globalne" });
  f.render({ appId: 9 });
  assert.doesNotMatch(f.markup(), /Pokaż statystyki globalne/u);
  assert.match(f.markup(), /Pin Achievements.*Pin switch/u);
});

for (const raToolbar of ["n64", "gamecube", "wii", "gb", "psp", "nds", "genesis", "dreamcast", "gbc", "gba", "ps1", "snes", "nes", "ps2"] as const) {
  test(`${raToolbar} keeps native filtering, search, and date parity across library and overlay`, () => {
    for (const overlay of [false, true]) {
      const f = fixture({ overlay, consoleStats: true, withSubsets: true, raToolbar });
      f.render();
      assert.match(f.markup(), /data-ac-ra-achievement-toolbar="[^"]*" data-fixture-native-wrap="wrap"/u);
      assert.equal(f.markup().match(/data-ac-ra-strip=/gu)?.length, 1);
      assert.match(f.markup(), /data-ac-ra-achievement-switches=/u);
      assert.match(f.markup(), /data-ac-ra-achievement-filters="[^"]*".*<button role="combobox">All Achievements/u);
      assert.match(f.markup(), new RegExp(`role="option" data-ac-ra-achievement-filter-option="${raToolbar}"`, "u"));
      assert.match(f.markup(), /data-ac-ra-achievement-search="[^"]*"[^>]*><input placeholder="Search" data-fixture-keyboard-handles="true"/u);
      assert.match(f.markup(), /data-fixture-selected-set="all"/u);
      assert.match(f.markup(), /<time[^>]*dateTime="2026-08-31T12:06:00\.000Z"/u);
      assert.match(f.markup(), /display:var\(--ac-native-row-date-original, inline\)">Native unlock date/u);
      f.initializeBaseFromHero();
      assert.deepEqual(f.readNativeSetSelection(), { id: "locked", groupid: 0 });
      f.render();
      assert.match(f.markup(), /data-fixture-selected-set="0"/u);
      f.selectSetFromHero(32);
      assert.deepEqual(f.readNativeSetSelection(), { id: "locked", groupid: 32 });
      f.render();
      assert.match(f.markup(), /data-fixture-selected-set="32"/u);
      f.changeGlobalStats(false);
      f.render();
      assert.match(f.markup(), /ShowGlobalStats<\/span><button role="switch" aria-checked="false"/u);
      f.setRaStyle(false);
      f.render();
      assert.equal(f.markup().match(/data-ac-ra-strip=/gu)?.length, 1);
      assert.deepEqual(f.readNativeSetSelection(), { id: "locked", groupid: 32 });
      assert.match(f.markup(), /data-ac-ra-achievement-search=/u);
      assert.doesNotMatch(f.markup(), /data-fixture-native-wrap/u);
      assert.match(f.markup(), /display:var\(--ac-native-row-date-themed, none\)"><time/u);
      assert.match(f.markup(), /role="option" data-ac-ra-achievement-filter-option="native"/u);
      assert.match(f.markup(), /role="combobox">All Achievements.*<input placeholder="Search"/u);
      assert.match(f.markup(), /Native unlock date/u);
      f.selectNativeSet(undefined);
      f.setRaStyle(true);
      f.render();
      f.initializeBaseFromHero();
      assert.deepEqual(f.readNativeSetSelection(), { id: "locked", groupid: undefined });
      assert.match(f.markup(), /data-fixture-selected-set="all"/u);
      f.render({ viewer: "other" });
      assert.doesNotMatch(f.markup(), /data-ac-ra-achievement-toolbar|<time/u);
    }
  });
}

test("styles and available provider stats remain adjustable without Steam's stats slot", () => {
  const library = fixture({ consoleStats: true, showToolbarStats: false });
  library.render({ appId: 8 });
  assert.match(library.markup(), /data-ac-console-toolbar="".*Pin Achievements.*Blades style/u);
  assert.doesNotMatch(library.markup(), /Show Global Stats/u);
  for (const overlay of [false, true]) {
    const f = fixture({ overlay, consoleStats: true, showToolbarStats: false });
    f.render({ appId: 7 });
    assert.match(f.markup(), /Pin Achievements.*Show Global Stats.*aria-checked="true"/u);
    f.changeGlobalStats(false);
    f.render({ appId: 7 });
    assert.match(f.markup(), /Show Global Stats.*aria-checked="false"/u);
  }
});

test("the overlay keeps Hidden inside the native toolbar with or without the global stats switch", () => {
  for (const showToolbarStats of [true, false]) {
    const f = fixture({ overlay: true, consoleStats: true, hiddenControl: true, consoleProvider: "rpcs3", showToolbarStats });
    f.render({ appId: 8 });
    assert.match(f.markup(), /<header><span data-ac-native-list-artwork-anchor="" hidden=""><\/span><style>[\s\S]*?<\/style><span>Console summary<\/span><\/header>/u);
    assert.match(f.markup(), /data-ac-console-toolbar="".*data-fixture-toolbar-left="">.*Pin Achievements.*Hidden trophies<\/button><\/div><input placeholder="Search"/u);
    assert.equal(f.markup().includes("#Achievements_Toolbar_ShowGlobalStats"), showToolbarStats);
    f.render({ appId: 8, viewer: "friend" });
    assert.doesNotMatch(f.markup(), /Hidden trophies/u);
    f.render({ appId: 620 });
    assert.doesNotMatch(f.markup(), /Hidden trophies/u);
    f.patch?.unpatch();
    f.render({ appId: 8 });
    assert.doesNotMatch(f.markup(), /Hidden trophies/u);
  }
});

test("Steam's current stats label keeps one native switch and leaves Hidden, Pin and Search available", () => {
  for (const overlay of [false, true]) {
    const f = fixture({ overlay, consoleStats: true, steamSpoilers: true, steamQueryVersion: "versioned",
      modernStatsLabel: true, localizedStatsLabel: "Show Global Stats" });
    f.render({ appId: 620 });
    assert.equal((f.markup().match(/Show Global Stats/gu) ?? []).length, 1);
    assert.match(f.markup(), /data-fixture-stats-icon="graph">Show Global Stats<\/span><button role="switch" aria-checked="true"/u);
    assert.match(f.markup(), /Pin Achievements.*aria-label="Show hidden achievements".*placeholder="Search"/u);
    assert.doesNotMatch(f.markup(), /data-ac-native-global-stats-disabled/u);
    f.changeGlobalStats(false);
    f.render({ appId: 620 });
    assert.match(f.markup(), /Show Global Stats<\/span><button role="switch" aria-checked="false"/u);
    assert.match(f.markup(), /data-ac-native-global-stats-disabled=""/u);
  }

  const f = fixture({ modernStatsLabel: true, consoleStats: true, localizedStatsLabel: "Pokaż statystyki globalne" });
  f.render({ appId: 16 });
  assert.match(f.markup(), /data-fixture-stats-icon="graph">PS5 style<\/span>/u);
  assert.equal((f.markup().match(/Pokaż statystyki globalne/gu) ?? []).length, 1);
});

test("the current client's private localizer keeps one localized stats switch in each native view", (context) => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "DFL");
  const label = "Pokaż statystyki globalne";
  const localizer = { HasKey: (key: string) => key === "#Achievements_Toolbar_ShowGlobalStats", Localize: () => label };
  Object.defineProperty(globalThis, "DFL", { configurable: true, value: {
    findVar: (predicate: (value: unknown) => boolean) => predicate(localizer) ? localizer : undefined,
  } });
  context.after(() => {
    if (descriptor === undefined) Reflect.deleteProperty(globalThis, "DFL");
    else Object.defineProperty(globalThis, "DFL", descriptor);
  });
  for (const overlay of [false, true]) {
    const f = fixture({ overlay, consoleStats: true, steamSpoilers: true, steamQueryVersion: "versioned",
      privateStatsLocalizer: true, localizedStatsLabel: label, modernStatsLabel: true });
    f.render({ appId: 620 });
    assert.equal(f.markup().split(label).length - 1, 1);
    assert.doesNotMatch(f.markup(), /aria-label="Show Global Stats"/u);
    assert.match(f.markup(), /Pin Achievements.*aria-label="Show hidden achievements".*placeholder="Search"/u);
    f.patch?.unpatch();
  }
});

test("the GOG overlay removes only its Global Stats control", () => {
  for (const [showToolbarStats, modernStatsLabel] of [[true, false], [true, true], [false, false]] as const) {
    const f = fixture({ overlay: true, consoleStats: true, hiddenControl: true, consoleProvider: "gog", showToolbarStats, modernStatsLabel });
    f.render({ appId: 8 });
    assert.doesNotMatch(f.markup(), /ShowGlobalStats|Native switch/u);
    assert.match(f.markup(), /Pin Achievements.*GOG style and Hidden.*placeholder="Search"/u);
    for (const props of [{ appId: 8, viewer: "friend" }, { appId: 4 }]) {
      f.render(props);
      assert.equal(f.markup().includes("#Achievements_Toolbar_ShowGlobalStats"), showToolbarStats);
    }
  }
});

test("global stats default on per system and persist between the library and overlay", () => {
  const globalStatsStorage = new Map<string, string>();
  const library = fixture({ consoleStats: true, globalStatsStorage });
  for (const appId of [7, 16, 17, 18]) {
    library.render({ appId });
    assert.match(library.markup(), /#Achievements_Toolbar_ShowGlobalStats<\/span><button role="switch" aria-checked="true"/u);
  }
  library.render({ appId: 7 });
  library.changeGlobalStats(false);
  assert.deepEqual(library.calls, []);
  const overlay = fixture({ overlay: true, consoleStats: true, globalStatsStorage });
  overlay.render({ appId: 7 });
  assert.match(overlay.markup(), /ShowGlobalStats<\/span><button role="switch" aria-checked="false"/u);
  for (const appId of [16, 17, 18]) {
    overlay.render({ appId });
    assert.match(overlay.markup(), /ShowGlobalStats<\/span><button role="switch" aria-checked="true"/u);
  }
  overlay.render({ appId: 7 });
  overlay.changeGlobalStats(true);
  assert.equal(globalStatsStorage.get("ac-native-achievement-global-stats:current:retroachievements:n64"), "on");
  library.render({ appId: 7, viewer: "other" });
  assert.match(library.markup(), /ShowGlobalStats<\/span><button role="switch" aria-checked="false"/u);
});

test("PS5 style sits alongside the original stats and pin controls", () => {
  const f = fixture({ consoleStats: true });
  f.render({ appId: 16 });
  assert.match(f.markup(), /PS5 style/u);
  assert.match(f.markup(), /#Achievements_Toolbar_ShowGlobalStats/u);
  assert.match(f.markup(), /Pin Achievements/u);
  assert.match(f.markup(), /placeholder="Search"/u);
  f.changeToolbarToggle(false);
  assert.deepEqual(f.calls, ["PS5 style:steam"]);
  f.render({ appId: 16, viewer: "friend" });
  assert.doesNotMatch(f.markup(), /PS5 style/u);
  f.patch?.unpatch();
});

test("PlayStation styles default on and share the native switch within each console", () => {
  const f = fixture({ consoleStats: true });
  f.render({ appId: 12 });
  assert.match(f.markup(), /PS3 style<\/span><button role="switch" aria-checked="true"/u);
  assert.doesNotMatch(f.markup(), /Blades style|ShowGlobalStats/u);
  assert.match(f.markup(), /Native switch.*Pin Achievements.*placeholder="Search"/u);
  f.changeToolbarToggle(false);
  assert.deepEqual(f.calls, ["PS3 style:steam"]);
  f.render({ appId: 13 });
  assert.match(f.markup(), /PS3 style<\/span><button role="switch" aria-checked="false"/u);
  f.render({ appId: 8 });
  f.changeToolbarToggle(true);
  f.render({ appId: 14 });
  assert.match(f.markup(), /PS4 style<\/span><button role="switch" aria-checked="true"/u);
  assert.doesNotMatch(f.markup(), /PS3 style|ShowGlobalStats/u);
  f.changeToolbarToggle(false);
  assert.deepEqual(f.calls, ["PS3 style:steam", "PS4 style:steam"]);
  f.render({ appId: 15 });
  assert.match(f.markup(), /PS4 style<\/span><button role="switch" aria-checked="false"/u);
  f.changeToolbarToggle(true);
  f.render({ appId: 12 });
  assert.match(f.markup(), /PS3 style<\/span><button role="switch" aria-checked="false"/u);
});

test("pin editor survives an empty list and keeps independent system choices", () => {
  for (const overlay of [false, true]) {
    const f = fixture({ overlay, consoleStats: true });
    f.externalPin(undefined);
    const set = (value: boolean) => (f.render()["setShowPinning"] as (next: boolean) => void)(value);
    (f.render({ appId: 17 })["setShowPinning"] as (next: boolean) => void)(false);
    set(true);
    assert.equal(f.render()["showPinning"], true);
    assert.equal(f.render({ appId: 17 })["showPinning"], false);
    set(false);
    assert.equal(f.render()["showPinning"], false);
  }
});

test("comparison belongs to the viewer's Steam and RA toolbars in both surfaces", () => {
  for (const overlay of [true, false]) {
    const f = fixture({ overlay, consoleStats: true, steamSpoilers: false, raToolbar: "n64" });
    for (const appId of [7, 620]) {
      f.render({ appId });
      assert.match(f.markup(), /Compare friends/u);
      f.render({ appId, viewer: "friend" });
      assert.doesNotMatch(f.markup(), /Compare friends/u);
    }
    f.render({ appId: 8 });
    assert.doesNotMatch(f.markup(), /Compare friends/u);
  }
});

test("Steam banner keeps its native picker next to the head-to-head action", () => {
  for (const overlay of [true, false]) {
    const f = fixture({ overlay, friends: true, consoleStats: true, steamSpoilers: false });
    f.render({ appId: 620 });
    assert.match(f.markup(), /data-ac-friend-banner.*friend count.*Compare friends.*#Achievements_Compare_FriendPickerPlaceholder.*<\/section>/u);
    f.render({ appId: 7 });
    assert.doesNotMatch(f.markup(), /data-ac-friend-banner/u);
  }
});
