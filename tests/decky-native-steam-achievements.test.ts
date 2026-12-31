import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("runtime adapter preserves Steam data, gives dialogs Back priority, and unpatches on teardown", () => {
  const script = String.raw`
    import assert from "node:assert/strict";
    import { mock } from "node:test";
    import { registerHooks } from "node:module";
    import { resolve } from "node:path";
    import { pathToFileURL } from "node:url";
    import { createContext, createElement } from "react";
    import { renderToStaticMarkup } from "react-dom/server";

    // This adapter runs in its own process. Supply session storage even when
    // Node has Web Storage disabled, and leave localStorage to the provider fixtures.
    const sessionEntries = new Map();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: undefined });
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
      get length() { return sessionEntries.size; },
      clear() { sessionEntries.clear(); },
      getItem(key) { return sessionEntries.get(key) ?? null; },
      key(index) { return [...sessionEntries.keys()][index] ?? null; },
      removeItem(key) { sessionEntries.delete(key); },
      setItem(key, value) { sessionEntries.set(key, String(value)); },
    } });

    const logoUrls = new Map(["gog.svg", "game-boy-advance.svg", "game-boy.svg", "psp.svg", "nintendo-ds.svg", "dreamcast.svg", "dreamcast-controller.svg", "genesis.svg", "genesis-controller.svg", "game-boy-color.svg", "nintendo-gamecube.svg", "wii.svg", "nintendo-64.svg", "n64-controller.svg", "nintendo-entertainment-system.svg", "nes-controller.svg", "playstation.svg", "ps1-controller.svg", "snes-controller.svg", "ps2.svg", "ps2-controller.svg", "ps3.svg", "ps3-controller.svg", "ps4.svg", "ps4-controller.svg", "ps5.svg", "ps5-controller.svg", "super-nintendo.svg", "xbox-network-controller.svg", "xbox-360.svg", "xbox-360-medallion.svg", "xbox-360-profile-sphere.png", "xbox-360-gamerscore-logo.png"].map(name => [
      pathToFileURL(resolve("src/platform/decky/assets/achievement-badge", name)).href, name,
    ]));
    logoUrls.set(pathToFileURL(resolve("src/platform/decky/assets/unlocked-lock.svg")).href, "unlocked-lock.svg");
    logoUrls.set(pathToFileURL(resolve("src/platform/decky/assets/steam.svg")).href, "steam.svg");
    logoUrls.set(pathToFileURL(resolve("src/platform/decky/assets/globe.svg")).href, "globe.svg");
    registerHooks({ load(url, context, next) {
      const logo = logoUrls.get(url);
      if (logo === undefined) return next(url, context);
      return { shortCircuit: true, format: "module", source: "export default " + JSON.stringify(logo) };
    } });

    const callOriginal = Symbol("callOriginal");
    const patchRecords = [];
    const routeRecords = [];
    let lifetimeUnregisters = 0;
    let lifetimeListener;

    const routerHook = {
      addPatch(route, callback) {
        const record = { route, callback, removed: false };
        routeRecords.push(record);
        return record;
      },
      removePatch(route, record) {
        assert.equal(record.route, route);
        assert.equal(record.removed, false);
        record.removed = true;
      },
    };

    function patch(target, name, handler, kind) {
      const original = target[name];
      target[name] = function (...args) {
        if (kind === "after") {
          return handler.call(this, args, original.apply(this, args));
        }
        if (kind === "before") {
          handler.call(this, args);
          return original.apply(this, args);
        }
        const replacement = handler.call(this, args);
        return replacement === callOriginal ? original.apply(this, args) : replacement;
      };
      const record = { target, name, original, unpatched: false };
      patchRecords.push(record);
      return {
        unpatch() {
          assert.equal(record.unpatched, false);
          assert.equal(target[name] !== original, true);
          target[name] = original;
          record.unpatched = true;
        },
      };
    }

    class LibraryPage {
      constructor() { this.forceUpdates = 0; }
      GetSections() { return new Set(["notes"]); }
      RegisterSection() {}
      SeekToSection() {}
      onGameInfoToggle() {}
      forceUpdate() { this.forceUpdates += 1; }
    }
    function SteamTabContainer({ children }) { return children; }
    function SteamActivityTab({ setSections }) { return setSections.has("activity") ? "Steam activity" : "Other native activity"; }
    const nativeActivity = createElement(SteamTabContainer, null, createElement(SteamActivityTab, { setSections: new Set(["activity", "friends"]) }));
    const nativeCommunity = createElement(SteamTabContainer, null, createElement("div", null, "Native community"));
    function tabContent(id) {
      return tabsPrimitive.type(consoleTabProps).tabs.find(tab => tab.id === id)?.content;
    }
    function activityItem() {
      return tabContent("WhatsNew").props.children[1];
    }
    function assertLocalActivity(appid, provider, nativeId) {
      const activity = activityItem();
      assert.equal(activity.props.appId, appid);
      assert.equal(activity.props.source, provider);
      assert.deepEqual(activity.props.items.map(item => item.nativeId), [nativeId]);
      assert.equal(activity.props.items[0].unlockedAt, 1760000000000);
      assert.equal(activity.props.items[0].achievement.unlockMode, undefined);
    }
    const tabsPrimitive = { type(props) { return props; } };
    const queries = new Map();
    const queryListeners = new Set();
    let queryCancellation;
    let followNativeNavigation = false;
    const queryClient = {
      getQueryData: (key) => queries.get(JSON.stringify(key)),
      setQueryData(key, value) { queries.set(JSON.stringify(key), value); return value; },
      async cancelQueries() { await queryCancellation; },
      async resetQueries({ queryKey }) { queries.delete(JSON.stringify(queryKey)); },
      getQueryCache() { return { subscribe(listener) {
        queryListeners.add(listener);
        return () => queryListeners.delete(listener);
      } }; },
    };
    function readVersionedSchema(appId) {
      return queryClient.getQueryData(["achievements", appId, "schema_v2"]);
    }
    function assertVersionedProjection(appId, viewer, firstId, total, earned = true) {
      const schema = readVersionedSchema(appId);
      assert.equal(schema?.appid, appId, "Steam's versioned schema belongs to the active shortcut");
      assert.equal(typeof schema.language, "string");
      const rows = schema.groups.flatMap(group => group.achievements);
      assert.equal(rows.length, total);
      assert.equal(rows[0]?.api_name, firstId);
      const progress = queryClient.getQueryData(["achievements", appId, "user_achievements", viewer]);
      assert.equal(progress.achievements[rows[0].internal_key]?.unlocked, earned);
    }

    let steamViewer = "76561198000000000";
    const rpcs3Requests = [];
    const localEmulatorDiagnostics = [];
    let rpcs3Response;
    const xeniaRequests = [];
    const xeniaToastRequests = [];
    let xeniaResponse;
    const ps4Requests = [];
    const ps4ToastRequests = [];
    let ps4Response;
    const personalStore = {
      m_mapMyAchievements: new Map(),
      m_mapGlobalAchievements: new Map(),
      GetMyAchievements(appId) { return "original-my-" + appId; },
      GetGlobalAchievements(appId) { return "original-global-" + appId; },
      GetMyAchievementsByID(appId) { return "original-by-id-" + appId; },
    };
    const appDetails = new Map();
    const appDataListeners = new Map();
    const steamDetailsListeners = new Map();
    const detailsStore = {
      GetAppDetails(appId) {
        if (!appDetails.has(appId)) appDetails.set(appId, { unAppID: appId, launchState: "original", achievements: { nTotal: appId === 620 ? 72 : 0 } });
        return appDetails.get(appId);
      },
      RegisterForAppData(appId, listener) {
        appDataListeners.set(appId, listener);
        return { unregister: () => { if (appDataListeners.get(appId) === listener) appDataListeners.delete(appId); } };
      },
      GetAchievements(appId) { return "original-details-" + appId; },
    };
    const progressCache = {
      GetAchievementProgress(appId) { return "original-progress-" + appId; },
      BGameHasAchievements(appId) { return appId === 620; },
    };
    const observableBoxes = [];
    function observable() {}
    observable.box = (initial) => {
      let value = initial;
      const box = {
        get() { box.reads += 1; return value; },
        set(next) { value = next; box.writes += 1; },
        reads: 0,
        writes: 0,
      };
      observableBoxes.push(box);
      return box;
    };
    observable.map = () => new Map();
    function NativeCommunityBody({ children }) { return createElement("div", null, children); }
    NativeCommunityBody.toString = () => "function I(){BodyGutter;spacing;children}";
    const NativeCommunitySection = {
      $$typeof: Symbol.for("react.memo"),
      type({ highlight, children }) { return createElement("section", null, highlight, children); },
    };
    const nativeCommunityModule = { body: NativeCommunityBody, section: NativeCommunitySection };
    const routeContext = createContext(null);
    class NativeAchievementRoute {
      constructor(path, panel) { this.props = { path, panel, computedMatch: true }; }
      render() {
        return createElement(routeContext.Consumer, null, () => createElement(routeContext.Provider, {
          value: null, children: this.props.computedMatch ? this.props.panel : null,
        }));
      }
    }
    function NativeOverlayToolbarGroup({ children }) { return createElement("div", null, children); }
    function NativeGlobalStatsToggle({ value, onChange }) { return createElement("button", { "aria-pressed": value, onClick: onChange }); }
    function NativeOverlayToolbar({ setShowGlobalRate }) {
      return createElement("div", null, [
        createElement(NativeOverlayToolbarGroup, { key: "left", minWidth: "max-content" }, [
          createElement("div", { key: "global" }, [
            createElement("span", { key: "label" }, "#Achievements_Toolbar_ShowGlobalStats"),
            createElement(NativeGlobalStatsToggle, { key: "toggle", value: false, onChange: setShowGlobalRate }),
          ]),
        ]),
        createElement("div", { key: "right" }, "Native search"),
      ]);
    }
    const globalStatsLabel = /#Achievements_Toolbar_ShowGlobalStats/u;
    let captureHiddenControl;
    function NativeAchievementList({ headerContent, title, asPanel }) {
      return createElement("section", null, headerContent, createElement("h2", null, title),
        (asPanel || captureHiddenControl !== undefined)
          && createElement(NativeOverlayToolbar, { setTypeFilter() {}, setShowGlobalRate() {} }));
    }
    function renderNativeMyAchievements(appId, viewer, path = "/library/app/:appid/achievements/my") {
      return renderToStaticMarkup(new NativeAchievementRoute(path, createElement(NativeAchievementList, {
        appid: appId, targetsteamid: viewer, title: "Steam achievement list",
        headerContent: createElement("div", null, "Steam’s existing header"),
      })).render());
    }
    const NativeOverlayLayout = {
      $$typeof: Symbol.for("react.forward_ref"),
      render({ padForHeader, padForFooter, contentMaxWidth, children }) {
        return createElement("div", { className: "GamepadPage", "data-pads": [padForHeader, padForFooter, contentMaxWidth].join() }, children);
      },
    };
    function renderOverlayAchievements(appId, viewer, headerVariant = "compact") {
      return renderToStaticMarkup(NativeOverlayLayout.render({
        padForHeader: false, padForFooter: false, scrollable: false,
        children: createElement(NativeAchievementList, {
          appid: appId, targetsteamid: viewer, asPanel: true, headerVariant, title: "Steam overlay achievements",
          headerContent: createElement("div", null, "Steam’s existing overlay content"),
        }),
      }));
    }
    const manageGroup = createElement("div", {key: "manage"}, "Manage");
    class GameMenu {
      constructor(props) { this.props = props; }
      GetTargetApps() {}
      GetCollectionManagementActions() {}
      BuildManageSubmenu() { return manageGroup; }
    }
    const originalManage = GameMenu.prototype.BuildManageSubmenu;
    const exportsToFind = [GameMenu, LibraryPage, personalStore, observable, queryClient, NativeAchievementRoute];
    const findModuleExport = (predicate) => exportsToFind.find(predicate);
    const findModuleByExport = (predicate) => predicate(NativeCommunityBody) ? nativeCommunityModule : undefined;
    function NativeQueryProgress() { return createElement("div", null, "Native query progress"); }
    function NativeAchievementRail() {
      return createElement("div", { "data-fixture-rail": true }, "Native achievement rail");
    }
    const achievementSection = {
      type: () => createElement("section", null,
        createElement("div", { "data-fixture-progress": true }, "Native achievement progress"),
        createElement(NativeAchievementRail, { key: "first", achievements: [], onRequestPriority() {} }),
        createElement(NativeAchievementRail, { key: "second", achievements: [], onRequestPriority() {} })),
    };
    const queryYourStuff = (appId, railAppId = appId) => renderToStaticMarkup(createElement(NativeCommunitySection, {
      highlight: createElement(NativeQueryProgress, { appid: appId, summary: { achievable: { total: 2 } } }),
      children: createElement(NativeCommunityBody, null,
        createElement(NativeAchievementRail, { key: "unlocked", appid: railAppId, achievements: [], onRequestPriority() {} }),
        createElement(NativeAchievementRail, { key: "locked", appid: railAppId, achievements: [], onRequestPriority() {} })),
    }));
    const legacyYourStuff = details => renderToStaticMarkup(achievementSection.type({ details }));
    const trophyCaption = "data-ac-native-playstation-trophies";
    function assertTrophyCaption(appId, details, earnedGrades, privateText) {
      for (const [markup, progress] of [
        [legacyYourStuff(details), "data-fixture-progress"],
        [queryYourStuff(appId), "Native query progress"],
      ]) {
        assert.equal(markup.split(trophyCaption).length - 1, 1);
        const start = markup.indexOf(trophyCaption);
        const end = markup.indexOf("data-fixture-rail");
        assert.ok(markup.indexOf(progress) < start && start < end, "trophies occupy the native Gamerscore slot");
        assert.equal(markup.match(/data-fixture-rail/gu)?.length, 2);
        const caption = markup.slice(start, end);
        for (const [grade, label] of [["platinum", "Platinum"], ["gold", "Gold"], ["silver", "Silver"], ["bronze", "Bronze"]]) {
          const marker = 'data-trophy-grade="' + grade + '"';
          const position = caption.indexOf(marker);
          assert.ok(position >= 0, "missing " + grade + " counter");
          const gradeMarkup = caption.slice(position).split(" data-trophy-grade=")[0];
          assert.ok(gradeMarkup.includes('alt="' + label + '"'));
          assert.match(gradeMarkup, new RegExp("<span(?:\\s[^>]*)?>" + (earnedGrades[grade] ?? 0) + "</span>", "u"));
        }
        if (privateText !== undefined) assert.doesNotMatch(caption, privateText, "unearned or hidden trophy details stay private");
      }
    }
    const remainder = Object.assign(() => {}, {
      toString: () => "function({nRemaining}){return css().RemainderContainer}",
    });
    const createModuleMapping = (predicate) => new Map([
      ["your-stuff", { achievementSection, remainder }],
    ].filter(([, module]) => predicate(module)));
    const originalMethods = [
      [LibraryPage.prototype, "GetSections"],
      [NativeCommunitySection, "type"],
      [NativeAchievementRoute.prototype, "render"],
      [personalStore, "GetMyAchievements"],
      [personalStore, "GetGlobalAchievements"],
      [detailsStore, "GetAchievements"],
      [detailsStore, "GetAppDetails"],
      [progressCache, "GetAchievementProgress"],
      [progressCache, "BGameHasAchievements"],
    ].map(([target, name]) => ({ target, name, original: target[name] }));

    const steam = { appid: 620, app_type: 1, display_name: "Steam Game" };
    const highSteamId = 2_590_000_000;
    const highSteam = { appid: highSteamId, app_type: 1, display_name: "High ID Steam Game" };
    const shortcutId = 2_580_000_000;
    const shortcut = { appid: shortcutId, app_type: 1073741824, display_name: "Shortcut" };
    const unmatched = { ...shortcut, appid: shortcutId + 1 };
    const overviews = new Map([[620, steam], [highSteamId, highSteam], [shortcutId, shortcut], [unmatched.appid, unmatched]]);
    const achievement = {
      achievementId: "123", providerId: "retroachievements", gameId: "456",
      title: "RA achievement", description: "Earned in RA", badgeImageUrl: "ra-image",
      isUnlocked: true, unlockedAt: 1_760_000_000_000, metrics: [{ key: "unlocked-count", value: "25" }],
    };
    const projections = new Map();
    const projectionFor = (appId) => {
      if (projections.has(appId)) return projections.get(appId);
      const projection = {
      status: "ready", appId: String(appId), raGameId: "456", title: "RA Game",
      mode: "both", achievements: [achievement, {
        ...achievement, achievementId: "124", title: "Locked RA achievement", isUnlocked: false, unlockedAt: undefined, metrics: [],
        badgeImageUrl: "https://i.retroachievements.org/Badge/201677.png",
      }, {
        ...achievement, achievementId: "125", title: "Another locked RA achievement", isUnlocked: false, unlockedAt: undefined, metrics: [],
      }], earned: 1, total: 3, totalPlayers: 100, detailSnapshot: { game: { status: "in-progress" } },
      communityStats: {
        totalPlayers: 100, masteredPlayers: 25, masteryPercent: 25,
        beatenHardcoreSamples: 40, medianBeatSeconds: 3600, medianMasterySeconds: 7200,
        latestMasters: [{ rank: 25, username: "TempoBlues", userUlid: "01ABC", masteredAt: "2026-10-14T12:00:00.000Z" }],
      },
      achievementsAvailableSince: "2020-01-01",
      };
      projections.set(appId, projection);
      return projection;
    };
    const projectionReads = [];
    const projectionLoads = [];
    const queuedProjectionLoads = [];
    const projectionInvalidations = [];
    let projectionDisposals = 0;
    const nativeEvents = new EventTarget();
    globalThis.window = {
      location: { pathname: "/library/app/620" },
      history: { state: { key: "library" } },
      navigation: new EventTarget(),
      addEventListener: nativeEvents.addEventListener.bind(nativeEvents),
      removeEventListener: nativeEvents.removeEventListener.bind(nativeEvents),
      appStore: { GetAppOverviewByAppID: (appId) => overviews.get(appId) ?? null },
      appDetailsStore: detailsStore,
      appAchievementProgressCache: progressCache,
      friendStore: { currentUserSteamID: { ConvertTo64BitString: () => steamViewer } },
      SteamClient: {
        Apps: {
          RegisterForAppDetails(appId, listener) {
            steamDetailsListeners.set(appId, listener);
            return { unregister: () => { if (steamDetailsListeners.get(appId) === listener) steamDetailsListeners.delete(appId); } };
          },
        },
        GameSessions: {
          RegisterForAppLifetimeNotifications(callback) {
            lifetimeListener = callback;
            return { unregister() { lifetimeUnregisters += 1; } };
          },
        },
      },
    };

    const ps2DiscId = shortcutId + 11;
    const ps2DiscHash = "0123456789abcdef0123456789abcdef";
    const discLaunchRequests = [];
    let discLaunchResponse;
    let psnBackend;
    let shortcutMetadataBackend;
    let xboxNetworkBackend;
    let gogBackend;
    let providerConfigsBackend;
    mock.module("@decky/api", {
      namedExports: { routerHook, useQuickAccessVisible: () => false, async call(route, payload) {
        if (route === "get_provider_configs") return providerConfigsBackend?.();
        if (route === "get_steam_shortcut_metadata") return shortcutMetadataBackend?.(payload);
        if (route === "playstation_network") return psnBackend?.(payload);
        if (route === "xbox_network") return xboxNetworkBackend?.(payload);
        if (route === "get_gog_shortcut_achievements") return gogBackend?.(payload);
        if (route === "record_diagnostic_event" && payload.resource === "local-emulator-achievements") {
          localEmulatorDiagnostics.push(payload);
          return true;
        }
        if (route === "optical_disc_match") {
          discLaunchRequests.push(payload);
          return typeof discLaunchResponse === "function" ? discLaunchResponse() : discLaunchResponse;
        }
        if (route === "get_shadps4_shortcut_trophies") {
          ps4Requests.push(payload);
          return typeof ps4Response === "function" ? ps4Response() : ps4Response;
        }
        if (route === "get_shadps4_achievement_toast_progress") {
          ps4ToastRequests.push(payload);
          return { status: "disabled" };
        }
        if (route === "get_xenia_shortcut_achievements") {
          xeniaRequests.push(payload);
          return xeniaResponse;
        }
        if (route === "get_xenia_achievement_toast_progress") {
          xeniaToastRequests.push(payload);
          return { status: "disabled" };
        }
        if (route !== "get_rpcs3_shortcut_trophies") return undefined;
        rpcs3Requests.push(payload);
        return typeof rpcs3Response === "function" ? rpcs3Response() : rpcs3Response;
      } },
    });
    mock.module("@decky/ui", {
      namedExports: {
        callOriginal,
        appDetailsClasses: { InnerContainer: "inner-container" },
        createModuleMapping,
        createReactTreePatcher: (_selectors, callback) => callback,
        findInReactTree: (node, predicate) => predicate(node) ? node : undefined,
        findModuleByExport,
        findModuleExport,
        applyHookStubs() {},
        removeHookStubs() {},
        Focusable: () => null,
        ScrollPanel: () => null,
        MenuItem: () => null,
        TextField: () => null,
        DialogButton: () => null,
        Toggle: () => null,
        ToggleField: () => null,
        DialogControlsSection: () => null,
        ConfirmModal: () => null,
        showModal: () => ({ Close() {} }),
        GamepadButton: { OK: 1, OPTIONS: 4 },
        Navigation: { Navigate(pathname) { if (followNativeNavigation) window.location.pathname = pathname; } },
        afterPatch: (target, name, handler) => patch(target, name, handler, "after"),
        beforePatch: (target, name, handler) => patch(target, name, handler, "before"),
        replacePatch: (target, name, handler) => patch(target, name, handler, "replace"),
        Tabs: tabsPrimitive,
      },
    });
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-native-retroachievements-projection.ts")).href, {
      namedExports: {
        findDeckyNativeRetroAchievementsAppId() { return undefined; },
        async verifyNativeProjectionLaunch() { return undefined; },
        projectNativeRetroAchievementsDetail(_appId, _gameId, _mode, detail) { return detail; },
        readDeckyNativeRetroAchievementsProjection(appId, mode) {
          projectionReads.push([appId, mode]);
          return projectionFor(appId);
        },
        async loadDeckyNativeRetroAchievementsProjection(appId, mode, options) {
          projectionLoads.push({ appId, mode, forceRefresh: options?.forceRefresh === true, revalidateOnEntry: options?.revalidateOnEntry === true });
          const next = queuedProjectionLoads.shift();
          if (next instanceof Error) throw next;
          return typeof next === "function" ? next(appId) : next ?? projectionFor(appId);
        },
        invalidateDeckyNativeRetroAchievementsProjection(appId) { projectionInvalidations.push(appId); },
        disposeDeckyNativeRetroAchievementsProjection() { projectionDisposals += 1; },
      },
    });
    let observedGame;
    let verifiedPs2Game;
    const runningListeners = new Set();
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-retroachievements-presence.ts")).href, {
      exports: {
        deckyRaPresence: {
          runningGameId: (appId) => appId === String(ps2DiscId) ? verifiedPs2Game : observedGame,
          subscribe(listener) { runningListeners.add(listener); return () => runningListeners.delete(listener); },
        },
        corroborateDeckyRaPresenceLaunch(appId, gameId) {
          if (appId === String(ps2DiscId)) verifiedPs2Game = gameId;
        },
        notifyDeckyRaPresenceLifecycle(appId, running) {
          if (appId === String(ps2DiscId) && !running) verifiedPs2Game = undefined;
        },
        stopDeckyRaPresence() {},
      },
    });
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-native-retroachievements-activity.tsx")).href, {
      namedExports: {
        DeckyNativeRetroAchievementsActivity() { return null; },
      },
    });
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-retroachievements-community-resource.tsx")).href, {
      namedExports: {
        DeckyRetroAchievementsCommunityResource() { return null; },
      },
    });
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-native-up-next.tsx")).href, {
      namedExports: {
        DeckyNativeUpNext() { return null; },
        NATIVE_UP_NEXT_TAB_ID: "AchievementCompanionUpNext",
        withNativeUpNextTab(tabs, content) {
          const activityIndex = tabs.findIndex((tab) => tab.id === "WhatsNew");
          return activityIndex < 0 || !tabs.some((tab) => tab.id === "YourStuff")
            ? tabs : [...tabs.slice(0, activityIndex + 1), { id: "AchievementCompanionUpNext", title: "Up Next", content }, ...tabs.slice(activityIndex + 1)];
        },
      },
    });

    const nativePlayBarRenderer = { render() {} };
    let playBarEligible;
    let readPlayBarDiscMatch;
    let readPlayBarPsnMatch;
    let readPlayBarXboxMatch;
    let playBarUnpatches = 0;
    mock.module(pathToFileURL(resolve("src/platform/decky/decky-native-ra-play-bar.tsx")).href, {
      exports: {
        isNativeRaPlayBarRenderer: (renderer) => renderer === nativePlayBarRenderer,
        installNativeRaPlayBarAchievementAction: (renderer, isEligible, discMatch, psnMatch, xboxMatch) => {
          if (renderer !== nativePlayBarRenderer) return undefined;
          playBarEligible = isEligible;
          readPlayBarDiscMatch = discMatch;
          readPlayBarPsnMatch = psnMatch;
          readPlayBarXboxMatch = xboxMatch;
          return { unpatch: () => { playBarUnpatches += 1; } };
        },
      },
    });

    const summaryUrl = pathToFileURL(resolve("src/platform/decky/decky-game-page-achievement-summary.ts")).href;
    const summaryModule = await import(summaryUrl);
    mock.module(summaryUrl, { exports: { ...summaryModule, async findDeckyPs2DiscMatch(hash) {
      assert.equal(hash, ps2DiscHash);
      return { gameId: "456", title: "Disc game" };
    } } });
    const serviceUrl = pathToFileURL(resolve("src/platform/decky/decky-app-services.ts")).href;
    const appServices = await import(serviceUrl);
    let overlayReads = 0;
    let overlayDetail;
    mock.module(serviceUrl, { exports: { ...appServices, async loadDeckyGameDetailState(providerId, gameId, options) {
      if (options?.entryPoint === "native-ra-overlay") {
        assert.equal(options.forceRefresh, true);
        assert.equal(gameId, "456");
        overlayReads++;
        return overlayDetail;
      }
      assert.equal(providerId, "retroachievements");
      assert.equal(gameId, "456");
      return { status: "success", data: projectionFor(String(ps2DiscId)) };
    } } });

    const hiddenControlUrl = pathToFileURL(resolve("src/platform/decky/decky-native-hidden-achievements.tsx")).href;
    const { NativeHiddenAchievementsToggle } = await import(hiddenControlUrl);
    const { nativeHiddenRowPresentation } = await import("./src/platform/decky/decky-native-hidden-achievement-data.ts");
    mock.module(hiddenControlUrl, { exports: { NativeHiddenAchievementsToggle(props) {
      captureHiddenControl?.(props);
      return createElement(NativeHiddenAchievementsToggle, props);
    } } });

    const { ensureDeckyNativeSteamAchievementsRegistered, openDeckyLocalEmulatorAchievements, registerDeckyNativeGamePageBackBoundary,
      readPsnShortcutContext } = await import("./src/platform/decky/decky-native-steam-achievements.ts");
    const { publishDeckyRaNativeAchievementInvalidation } = await import("./src/platform/decky/decky-ra-native-achievement-invalidation.ts");

    const dialog = {};
    function tabElement(dialogOwner) {
      return {
        closest(selector) {
          if (selector === '[role="tab"]') return this;
          return selector === '[role="dialog"]' ? dialogOwner : null;
        },
      };
    }
    const pageTab = tabElement(null);
    const providerTab = tabElement(dialog);
    let focused = providerTab;
    let activeDialogSelector;
    let cancelListener;
    let navigatedBack = 0;
    const ownerWindow = {
      document: {
        querySelector(selector) {
          if (selector === ".gpfocus") return focused;
          return activeDialogSelector && selector.includes(activeDialogSelector) ? dialog : null;
        },
      },
      addEventListener(name, listener, capture) {
        assert.equal(name, "vgp_oncancel");
        assert.equal(capture, true);
        assert.equal(cancelListener, undefined);
        cancelListener = listener;
      },
      removeEventListener(name, listener, capture) {
        assert.equal(name, "vgp_oncancel");
        assert.equal(capture, true);
        assert.equal(listener, cancelListener);
        cancelListener = undefined;
      },
    };
    ownerWindow.document.defaultView = ownerWindow;
    const removeBackBoundary = registerDeckyNativeGamePageBackBoundary({ ownerDocument: ownerWindow.document }, () => navigatedBack++);
    const pressBack = (defaultPrevented = false) => {
      const consumed = [];
      cancelListener({
        defaultPrevented,
        preventDefault: () => consumed.push("prevent"),
        stopPropagation: () => consumed.push("stop"),
        stopImmediatePropagation: () => consumed.push("stop immediately"),
      });
      return consumed;
    };
    assert.deepEqual(pressBack(), [], "a dialog provider tab retains native Cancel");
    focused = pageTab;
    for (activeDialogSelector of ["[data-ac-native-pinned-modal]", "[data-ac-native-pinned-details]"]) {
      assert.deepEqual(pressBack(), [], "a retained game-page focus cannot steal Cancel from the native dialog");
    }
    activeDialogSelector = undefined;
    assert.deepEqual(pressBack(true), [], "a canceled event cannot navigate a second time");
    assert.equal(navigatedBack, 0);
    assert.deepEqual(pressBack(), ["prevent", "stop", "stop immediately"]);
    assert.equal(navigatedBack, 1, "a genuine game-page tab still navigates back");
    removeBackBoundary();
    assert.equal(cancelListener, undefined);

    const cleanup = ensureDeckyNativeSteamAchievementsRegistered();
    assert.equal(routeRecords.length, 1);
    assert.equal(routeRecords[0].route, "/library/app/:appid");
    const initialPatchCount = patchRecords.length;
    assert.equal(initialPatchCount >= originalMethods.length, true);

    for (const overview of [steam, highSteam]) {
      const appId = overview.appid;
      const page = new LibraryPage();
      const sections = page.GetSections(overview, { unAppID: appId });
      assert.deepEqual([...sections], ["notes"]);
      assert.equal(detailsStore.GetAchievements(appId), "original-details-" + appId);
      assert.equal(personalStore.GetMyAchievements(appId), "original-my-" + appId);
      assert.equal(personalStore.GetGlobalAchievements(appId), "original-global-" + appId);
      assert.equal(progressCache.GetAchievementProgress(appId), "original-progress-" + appId);
      assert.equal(progressCache.BGameHasAchievements(appId), appId === 620);
      assert.equal(page.forceUpdates, 0);
      lifetimeListener({ unAppID: appId, bRunning: false });
      assert.equal(page.forceUpdates, 0);
    }
    assert.deepEqual(projectionReads, []);
    assert.equal(observableBoxes.length, 0);

    const shortcutPage = new LibraryPage();
    window.location.pathname = "/library/app/" + shortcutId;
    let shortcutSections = shortcutPage.GetSections(shortcut, { unAppID: shortcutId });
    assert.deepEqual(projectionLoads[0], { appId: String(shortcutId), mode: "both", forceRefresh: false, revalidateOnEntry: true });
    if (!shortcutSections.has("achievements")) {
      await new Promise((resolve) => setImmediate(resolve));
      shortcutSections = shortcutPage.GetSections(shortcut, { unAppID: shortcutId });
    }
    assert.deepEqual([...shortcutSections], ["notes", "achievements", "activity", "community"]);
    assert.equal(projectionLoads.length, 1);
    const originalTabs = [{ id: "WhatsNew", title: "Activity", content: nativeActivity },
      { id: "YourStuff", title: "Your Stuff", content: createElement("div", null, "Native Your Stuff") }];
    const nativeSelections = [];
    const nativeTabProps = { tabs: originalTabs, activeTab: "WhatsNew", onShowTab: (id) => nativeSelections.push(id) };
    const consoleTabs = Object.freeze([
      ...originalTabs, { id: "Community", title: "Community", content: nativeCommunity }, { id: "GameInfo", title: "Game Info" },
    ]);
    const consoleTabProps = { ...nativeTabProps, tabs: consoleTabs };
    const consoleTabIds = ["WhatsNew", "YourStuff", "acMilestones", "GameInfo"];
    const insertedTabs = tabsPrimitive.type(nativeTabProps);
    assert.deepEqual(insertedTabs.tabs.map((tab) => tab.id), ["WhatsNew", "AchievementCompanionUpNext", "YourStuff", "acMilestones"]);
    assert.equal(insertedTabs.tabs[1].content.type.name, "DeckyNativeUpNext");
    assert.deepEqual(tabsPrimitive.type(consoleTabProps).tabs.map(tab => tab.id),
      ["WhatsNew", "AchievementCompanionUpNext", "YourStuff", "acMilestones", "Community", "GameInfo"]);
    insertedTabs.onShowTab("acMilestones");
    assert.equal(tabsPrimitive.type(nativeTabProps).activeTab, "acMilestones");
    tabsPrimitive.type(nativeTabProps).onShowTab("AchievementCompanionUpNext");
    assert.deepEqual(nativeSelections, []);
    assert.equal(tabsPrimitive.type(nativeTabProps).activeTab, "AchievementCompanionUpNext");
    tabsPrimitive.type(nativeTabProps).onShowTab("YourStuff");
    assert.deepEqual(nativeSelections, ["YourStuff"]);
    assert.equal(tabsPrimitive.type({ ...nativeTabProps, activeTab: "YourStuff" }).activeTab, "YourStuff");
    const routeProps = {
      renderFunc() { return { props: { className: "inner-container", children: [] } }; },
    };
    const originalRouteRender = routeProps.renderFunc;
    routeRecords[0].callback(routeProps);
    const raRoute = routeProps.renderFunc();
    const raRouteChildren = raRoute.props.children;
    assert.equal(raRouteChildren.length, 3);
    assert.equal(raRouteChildren.find(child => child.type.name === "NativeLibraryProviderTab")?.props.appId, shortcutId);
    assert.equal(raRouteChildren[0].props["data-achievement-companion-native-achievement-spacing"], "true");
    assert.match(raRouteChildren[0].props.children, /padding-inline-start: 46px !important/u);
    assert.ok(raRouteChildren.some(child => child.type.name === "DeckyNativeGamePageBackBoundary"));
    window.location.pathname = "/library/app/620";
    const steamRouteChildren = routeProps.renderFunc().props.children;
    assert.equal(steamRouteChildren.length, 2);
    assert.equal(steamRouteChildren.find(child => child.type.name === "NativeLibraryProviderTab")?.props.appId, 620);
    window.location.pathname = "/library/app/620/tab/GameInfo";
    const menuApp = { appid: 620 };
    const gameMenu = new GameMenu({ overview: menuApp, bInGamepadUI: true, omitPrimaryAction: true,
      ownerWindow: { document: { querySelector: () => null } } });
    for (const siblings of [[], ["Artwork"], ["Plugin A", "Plugin B", "Plugin C"]]) {
      const decorated = gameMenu.BuildManageSubmenu([menuApp]);
      const rows = [...siblings, ...decorated.props.children, "Properties"];
      assert.deepEqual(rows.slice(0, siblings.length), siblings);
      assert.equal(rows[siblings.length], manageGroup);
      assert.equal(rows.at(-2).props.children, "Achievement Companion");
      assert.equal(rows.at(-1), "Properties");
      assert.equal(rows.filter(row => row?.key === "ac-system-settings").length, 1);
    }
    assert.equal(gameMenu.BuildManageSubmenu([menuApp, menuApp]), manageGroup);
    assert.equal(gameMenu.BuildManageSubmenu([{appid: 777}]), manageGroup);
    gameMenu.props.omitPrimaryAction = false;
    assert.equal(gameMenu.BuildManageSubmenu([menuApp]), manageGroup);
    const steamTabs = steamRouteChildren.find(child => child.type.name === "NativeLibraryProviderTab");
    assert.equal(steamTabs.props.readContent(620, "GameInfo").props.model.steam, true, "Steam includes AC metadata by default");
    const options = await import(pathToFileURL(resolve("src/platform/decky/decky-native-achievement-global-stats.ts")).href);
    const { librarySystems } = await import("./src/platform/decky/decky-library-systems.ts");
    const registry = await import("./src/platform/decky/ac-ra-themes.ts");
    assert.equal(registry.raThemes.length, 14);
    for (const theme of registry.raThemes) {
      assert.equal(registry.findNativeRaConsoleTheme({ platformId: theme.id }), theme);
      assert.equal(registry.readThemedRaPlatform({ platformId: theme.id }), theme.platform);
      assert.equal(registry.raPreferences[theme.platform], theme.preference);
      assert.equal(librarySystems.find(entry => entry.system === "retroachievements:" + theme.id)?.style, theme.render);
    }
    assert.equal(registry.findNativeRaConsoleTheme({ platformLabel: "Nintendo 64" })?.id, "2");
    assert.equal(registry.readThemedRaPlatform({ platformId: "999", platformLabel: "Nintendo 64" }), undefined);
    const renderers = new Set(librarySystems.map(entry => entry.style).filter(Boolean));
    const renderedLabels = Array.from(renderers, render => renderToStaticMarkup(render((label, checked, onChange) => {
      assert.equal(typeof checked, "boolean");
      assert.equal(typeof onChange, "function");
      return createElement("span", null, label);
    })));
    assert.equal(renderers.size, 21, "every native achievement style is listed once");
    assert.equal(new Set(renderedLabels).size, 21, "each style has a distinct label");
    const settings = steamTabs.props.readSettings(620);
    assert.equal(settings.system, "steam");
    assert.equal(options.readLibraryOption(settings.viewer, "steamHunters"), true);
    let updates = 0;
    const stop = options.subscribeNativeGlobalStatsPreference(() => { updates++; });
    assert.equal(options.writeLibraryOption(settings.viewer, "steamHunters", false), true, "the preference is saved");
    assert.equal(updates, 1, "an open Community tab can react immediately");
    stop();
    assert.equal(options.readLibraryOption(settings.viewer, "steamHunters"), false);
    assert.equal(options.readLibraryOption("other", "steamHunters"), true);
    assert.equal(options.readLibraryOption(settings.viewer, "metadata"), true);
    options.writeLibraryOption(settings.viewer, "steamHunters", true);
    assert.equal(options.readLibraryOption(settings.viewer, "steamHunters"), true);
    options.writeLibraryOption(settings.viewer, "metadata", true);
    assert.equal(steamTabs.props.readContent(620, "GameInfo").props.model.steam, true);
    assert.equal(options.readLibraryOption("other", "metadata"), true);
    options.writeLibraryOption(settings.viewer, "metadata", false);
    assert.equal(options.readLibraryOption("other", "metadata"), true);
    assert.equal(options.readLibraryOption("other", "hidden:steam"), false);
    assert.equal(steamTabs.props.readContent(620, "GameInfo"), undefined);
    window.location.pathname = "/library/app/" + shortcutId + "/tab/GameInfo";
    const raTabs = raRouteChildren.find(child => child.type.name === "NativeLibraryProviderTab");
    assert.ok(raTabs.props.readContent(shortcutId, "GameInfo"), "RA shortcuts retain AC Game Info");
    window.location.pathname = "/library/app/620";
    assert.equal(steamRouteChildren[0].props["data-achievement-companion-native-achievement-spacing"], "true");
    assert.equal(steamRouteChildren[0].props.children, raRouteChildren[0].props.children);
    window.location.pathname = "/library/app/" + shortcutId;
    const activityContent = activityItem();
    assert.equal(tabContent("WhatsNew").type, SteamTabContainer);
    assert.deepEqual([...tabContent("WhatsNew").props.children[0].props.setSections], ["friends"]);
    assert.deepEqual([...nativeActivity.props.children.props.setSections], ["activity", "friends"]);
    const raYourStuff = tabContent("YourStuff");
    assert.equal(raYourStuff.type.name, "NativeYourStuffArtwork");
    assert.equal(raYourStuff.props.appId, shortcutId);
    assert.equal(raYourStuff.props.children, originalTabs[1].content);
    assert.equal(activityContent.type.name, "DeckyNativeRetroAchievementsActivity");
    assert.equal(activityContent.props.appId, shortcutId);
    assert.equal(activityContent.props.items[0].achievement.achievementId, "123");
    const communityContent = tabContent("Community").props.children;
    assert.equal(communityContent.type.name, "DeckyRetroAchievementsCommunityResource");
    assert.deepEqual(communityContent.props.snapshot, projectionFor(shortcutId).detailSnapshot);
    assert.equal(communityContent.props.achievementsAvailableSince, "2020-01-01");
    assert.ok(communityContent.props.primitives.Section);
    window.location.pathname = "/library/app/620";
    assert.equal(tabContent("WhatsNew"), nativeActivity);
    assert.equal(tabContent("Community"), nativeCommunity);
    assert.equal(tabContent("YourStuff"), originalTabs[1].content);
    window.location.pathname = "/library/app/" + shortcutId;
    assert.equal(detailsStore.GetAchievements(shortcutId).vecHighlight[0].strID, "ra:123");
    assert.deepEqual(Object.keys(personalStore.GetMyAchievements(shortcutId).data.achieved), ["ra:123"]);
    const schemaKey = ["achievements", shortcutId, "schema"];
    const progressKey = ["achievements", shortcutId, "user_achievements", steamViewer];
    const readNativeRows = () => {
      const schema = queryClient.getQueryData(schemaKey);
      const progress = queryClient.getQueryData(progressKey);
      return (schema?.groups ?? []).flatMap(group => group.achievements.map(row => [
        row.api_name, progress?.achievements[row.internal_key]?.unlocked,
      ]));
    };
    assert.deepEqual(readNativeRows(), [["ra:123", true], ["ra:124", false], ["ra:125", false]],
      "Your Stuff can still read the older query schema and progress");
    assertVersionedProjection(shortcutId, steamViewer, "ra:123", 3);
    assert.equal(detailsStore.GetAchievements(shortcutId).nTotal, 3);
    const lockedArt = queryClient.getQueryData(schemaKey).groups[0].achievements.find(row => row.api_name === "ra:124");
    assert.equal(lockedArt.icon_achieved, "https://i.retroachievements.org/Badge/201677.png");
    assert.equal(lockedArt.icon_unachieved, "https://i.retroachievements.org/Badge/201677_lock.png");
    assert.deepEqual(personalStore.GetGlobalAchievements(shortcutId).data, { "ra:123": 25 });
    assert.equal(queryClient.getQueryData(["achievements", 620, "schema"]), undefined);
    assert.equal(readVersionedSchema(620), undefined, "shortcut projection must not write native Steam titles");
    const nativeGameSchemaKey = ["achievements", 620, "schema_v2"];
    const nativeGameProgressKey = ["achievements", 620, "local_user_achievements", steamViewer];
    const nativeGameSchema = {
      appid: 620, language: "english", schema_hash: 4182, schema_version: 2,
      groups: [{ id: 0, achievements: [
        { internal_key: 10, api_name: "FIRST", name: "First", description: "Earn one", hidden: false },
        { internal_key: 20, api_name: "SECRET", name: "Secret", description: "Keep it hidden", hidden: true },
      ] }],
    };
    const nativeGameProgress = {
      appid: 620, steamid: steamViewer, schema_hash: nativeGameSchema.schema_hash,
      achievements: { 10: { internal_key: 10, unlocked: true, unlock_time: 1760000000 } },
      groups: { 0: { groupid: 0, is_achievable: true, completed_achievements: 1, is_completed: false } },
    };
    queries.set(JSON.stringify(nativeGameSchemaKey), nativeGameSchema);
    queries.set(JSON.stringify(nativeGameProgressKey), nativeGameProgress);
    assert.match(renderNativeMyAchievements(620, steamViewer), /data-ac-native-achievement-hero-anchor="steam"/u);
    assert.doesNotMatch(renderNativeMyAchievements(620, "76561198000000001"), /data-ac-native-achievement-hero-anchor="steam"/u);
    assert.equal(queryClient.getQueryData(nativeGameSchemaKey), nativeGameSchema);
    assert.equal(queryClient.getQueryData(nativeGameProgressKey), nativeGameProgress);
    assert.equal(queryListeners.size, 1);
    queries.set(JSON.stringify(schemaKey), { groups: [] });
    for (const listener of queryListeners) listener({ type: "updated", query: { queryKey: schemaKey }, action: { type: "success" } });
    assert.equal(readNativeRows().length, 3, "a finished empty Steam request cannot overwrite a verified RA schema");
    const versionedSchemaKey = ["achievements", shortcutId, "schema_v2"];
    queries.set(JSON.stringify(versionedSchemaKey), { appid: shortcutId, language: "english", groups: [] });
    for (const listener of queryListeners) {
      listener({ type: "updated", query: { queryKey: versionedSchemaKey }, action: { type: "success" } });
    }
    assertVersionedProjection(shortcutId, steamViewer, "ra:123", 3);
    window.location.pathname = "/library/app/" + shortcutId + "/achievements/my/individual";
    assert.equal(readNativeRows().length, 3, "the native full list uses the same schema after navigating");
    assert.equal(queryClient.getQueryData(["achievements", shortcutId, "user_achievements", "76561198000000001"]), undefined);
    window.location.pathname = "/library/app/" + shortcutId;
    assert.equal(progressCache.BGameHasAchievements(shortcutId), true);
    assert.equal(observableBoxes.length, 1);
    assert.equal(observableBoxes[0].reads > 0, true);
    const revisionWritesBeforeRefresh = observableBoxes[0].writes;
    publishDeckyRaNativeAchievementInvalidation("provider-refreshed");
    assert.equal(observableBoxes[0].writes, revisionWritesBeforeRefresh);
    assert.equal(activityItem().type.name, "DeckyNativeRetroAchievementsActivity");
    publishDeckyRaNativeAchievementInvalidation("account-changed");
    assert.deepEqual(readNativeRows(), [], "account invalidation clears the native query projection");
    assert.equal(observableBoxes[0].writes > revisionWritesBeforeRefresh, true);
    assert.equal(tabContent("WhatsNew"), nativeActivity);

    for (const failure of [
      { status: "unavailable", appId: String(shortcutId), reason: "detail-unavailable" },
      new Error("temporary detail failure"),
    ]) {
      queuedProjectionLoads.push(failure);
      const loadsBeforeFailure = projectionLoads.length;
      assert.deepEqual([...shortcutPage.GetSections(shortcut, { unAppID: shortcutId })], ["notes"]);
      assert.equal(projectionLoads.length, loadsBeforeFailure + 1);
      await new Promise((resolve) => setImmediate(resolve));
      const loadsBeforeRetry = projectionLoads.length;
      assert.deepEqual([...shortcutPage.GetSections(shortcut, { unAppID: shortcutId })], ["notes"]);
      assert.equal(projectionLoads.length, loadsBeforeRetry + 1);
      assert.equal(projectionLoads.at(-1).forceRefresh, false);
      await new Promise((resolve) => setImmediate(resolve));
      assert.deepEqual([...shortcutPage.GetSections(shortcut, { unAppID: shortcutId })], ["notes", "achievements", "activity", "community"]);
      publishDeckyRaNativeAchievementInvalidation("account-changed");
    }

    let releaseNewPageLoad;
    queuedProjectionLoads.push(() => new Promise((resolve) => { releaseNewPageLoad = resolve; }));
    const newlyMountedPage = new LibraryPage();
    const loadsBeforeNewPage = projectionLoads.length;
    assert.deepEqual([...newlyMountedPage.GetSections(shortcut, { unAppID: shortcutId })], ["notes"]);
    assert.equal(projectionLoads.length, loadsBeforeNewPage + 1);
    assert.deepEqual(projectionLoads.at(-1), { appId: String(shortcutId), mode: "both", forceRefresh: false, revalidateOnEntry: true });
    assert.equal(typeof releaseNewPageLoad, "function");
    assert.notEqual(detailsStore.GetAchievements(shortcutId)?.vecHighlight?.[0]?.strID, "ra:123");
    releaseNewPageLoad(projectionFor(shortcutId));
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual([...newlyMountedPage.GetSections(shortcut, { unAppID: shortcutId })], ["notes", "achievements", "activity", "community"]);

    const updatesBeforeCleanup = newlyMountedPage.forceUpdates;
    cleanup();
    assert.equal(routeRecords[0].removed, true);
    assert.equal(lifetimeUnregisters, 1);
    assert.equal(newlyMountedPage.forceUpdates, updatesBeforeCleanup + 1);
    assert.equal(GameMenu.prototype.BuildManageSubmenu, originalManage);
    assert.equal(patchRecords.every((record) => record.unpatched), true);
    assert.equal(routeProps.renderFunc, originalRouteRender);
    assert.equal(projectionDisposals, 1);
    assert.deepEqual(readNativeRows(), [], "unload drops projected progress from the native queries");
    assert.equal(queryListeners.size, 0);
    assert.equal(projectionInvalidations.includes(undefined), true);
    for (const { target, name, original } of originalMethods) assert.equal(target[name], original);
    cleanup();
    assert.equal(lifetimeUnregisters, 1);
    const revisionWritesAfterCleanup = observableBoxes[0].writes;
    publishDeckyRaNativeAchievementInvalidation("provider-refreshed");
    assert.equal(newlyMountedPage.forceUpdates, updatesBeforeCleanup + 1);
    assert.equal(observableBoxes[0].writes, revisionWritesAfterCleanup);

    const cleanupReloaded = ensureDeckyNativeSteamAchievementsRegistered();
    const reloadedPatchCount = patchRecords.length;
    assert.equal(ensureDeckyNativeSteamAchievementsRegistered(), cleanupReloaded);
    assert.equal(routeRecords.length, 2);
    assert.equal(patchRecords.length, reloadedPatchCount);
    assert.equal(reloadedPatchCount, initialPatchCount * 2 + 1);
    exportsToFind.push(NativeOverlayLayout);
    window.location.pathname = "/library/app/" + unmatched.appid;
    const unmatchedPage = new LibraryPage();
    queuedProjectionLoads.push({ status: "unavailable", appId: String(unmatched.appid), reason: "unmatched" });
    assert.deepEqual([...unmatchedPage.GetSections(unmatched, { unAppID: unmatched.appid })], ["notes"]);
    assert.equal(tabsPrimitive.type(consoleTabProps), consoleTabProps, "unmatched shortcuts keep Community");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(queryClient.getQueryData(["achievements", unmatched.appid, "schema"]), undefined);
    window.location.pathname = "/library/app/" + shortcutId;
    const reloadedPage = new LibraryPage();
    reloadedPage.GetSections(shortcut, { unAppID: shortcutId });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(readNativeRows().length, 3, "reload can verify and project the same shortcut again");

    const { updateDeckyProviderConfigCache } = await import("./src/platform/decky/providers/provider-config-store.ts");
    updateDeckyProviderConfigCache("retroachievements", { username: "fixture", hasApiKey: true });
    window.location.pathname = "/routes/apprunning";
    const nativeShortcutDetails = detailsStore.GetAppDetails(shortcutId);
    const nativeSteamDetails = detailsStore.GetAppDetails(620);
    window.SteamUIStore = { GetFocusedWindowInstance: () => ({ RunningApps: [shortcut] }) };
    assert.equal(detailsStore.GetAppDetails(shortcutId), nativeShortcutDetails, "initial read waits on verification");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(shortcutId).achievements.nTotal, 3, "lazy startup recovers a running shortcut");
    window.SteamUIStore = undefined;
    lifetimeListener({ unAppID: shortcutId, bRunning: false });
    assert.equal(nativeShortcutDetails.achievements.nTotal, 0, "Steam's running menu starts with no shortcut achievements");
    const consoleProjection = projectionFor(String(shortcutId));
    const originalPlatformId = consoleProjection.platformId;
    consoleProjection.platformId = "3";
    const emptyLaunch = { ...consoleProjection, earned: 0,
      achievements: consoleProjection.achievements.map(a => ({ ...a, isUnlocked: false, unlockedAt: undefined })) };
    queuedProjectionLoads.push(emptyLaunch);
    const realInterval = globalThis.setInterval;
    let checkInGame;
    globalThis.setInterval = (callback, ms, ...args) => {
      if (ms === 15000) checkInGame = callback;
      return realInterval(callback, ms, ...args);
    };
    lifetimeListener({ unAppID: shortcutId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    globalThis.setInterval = realInterval;
    let resolveRefresh;
    overlayDetail = new Promise(resolve => { resolveRefresh = resolve; });
    checkInGame();
    assert.equal(overlayReads, 1, "a running game checks for unlocks before the first overlay render");
    assert.equal(detailsStore.GetAppDetails(shortcutId).achievements.nTotal, 3);
    assert.equal(detailsStore.GetAppDetails(shortcutId).launchState, "original");
    assert.equal(nativeShortcutDetails.achievements.nTotal, 0, "the host's stored record is never modified");
    assert.equal(detailsStore.GetAppDetails(620), nativeSteamDetails);
    assert.equal(readNativeRows().length, 3, "the native overlay renders the verified query data");
    assert.match(renderOverlayAchievements(shortcutId, steamViewer), /data-ac-native-achievement-hero-anchor="snes"/u);
    assert.match(renderOverlayAchievements(shortcutId, steamViewer), globalStatsLabel);
    assert.equal(detailsStore.GetAppDetails(shortcutId).achievements.nAchieved, 0);
    nativeEvents.dispatchEvent(new Event("focus"));
    nativeEvents.dispatchEvent(new Event("pageshow"));
    assert.equal(overlayReads, 1, "overlapping foreground events share one progress request");
    assert.equal(readNativeRows().length, 3, "launch rows stay visible while the network is pending");
    resolveRefresh({ status: "success", data: { ...consoleProjection, earned: 3,
      achievements: consoleProjection.achievements.map(a => ({ ...a, isUnlocked: true, unlockedAt: Date.now() })) } });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(shortcutId).achievements.nAchieved, 3);
    assert.deepEqual(readNativeRows(), [["ra:123", true], ["ra:124", true], ["ra:125", true]],
      "a running SNES game refreshes both the overlay summary and Steam's live achievement rows");
    assert.doesNotMatch(renderOverlayAchievements(shortcutId, "76561198000000003"), /data-ac-native-achievement-hero-anchor="snes"/u);
    lifetimeListener({ unAppID: shortcutId, bRunning: false });
    assert.equal(detailsStore.GetAppDetails(shortcutId), nativeShortcutDetails);
    assert.deepEqual(readNativeRows(), [], "exit clears the running game's native data");
    consoleProjection.platformId = "12";
    lifetimeListener({ unAppID: shortcutId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.match(renderOverlayAchievements(shortcutId, steamViewer), /data-ac-native-achievement-hero-anchor="ps1"/u);
    overlayDetail = { status: "stale", data: emptyLaunch };
    nativeEvents.dispatchEvent(new Event("focus"));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(overlayReads, 2);
    assert.equal(detailsStore.GetAppDetails(shortcutId).achievements.nAchieved, 1, "stale fallback cannot erase progress");
    assert.doesNotMatch(renderOverlayAchievements(shortcutId, steamViewer, "full"), /data-ac-native-achievement-hero-anchor="ps1"/u);
    assert.doesNotMatch(renderOverlayAchievements(shortcutId, "76561198000000003"), /data-ac-native-achievement-hero-anchor="ps1"/u);
    lifetimeListener({ unAppID: shortcutId, bRunning: false });
    consoleProjection.platformId = "7";
    lifetimeListener({ unAppID: shortcutId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.match(renderOverlayAchievements(shortcutId, steamViewer), /data-ac-native-achievement-hero-anchor="nes"/u);
    assert.doesNotMatch(renderOverlayAchievements(shortcutId, steamViewer, "full"), /data-ac-native-achievement-hero-anchor="nes"/u);
    assert.doesNotMatch(renderOverlayAchievements(shortcutId, "76561198000000003"), /data-ac-native-achievement-hero-anchor="nes"/u);
    overlayDetail = new Promise(resolve => { resolveRefresh = resolve; });
    nativeEvents.dispatchEvent(new Event("focus"));
    assert.equal(overlayReads, 3);
    lifetimeListener({ unAppID: shortcutId, bRunning: false });
    resolveRefresh({ status: "success", data: emptyLaunch });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(readNativeRows(), [], "exiting an NES game discards late overlay refreshes");
    consoleProjection.platformId = originalPlatformId;

    let finishLaunch;
    queuedProjectionLoads.push(() => new Promise(resolve => { finishLaunch = resolve; }));
    lifetimeListener({ unAppID: shortcutId, bRunning: true });
    lifetimeListener({ unAppID: shortcutId, bRunning: false });
    finishLaunch(projectionFor(shortcutId));
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(shortcutId), nativeShortcutDetails);
    assert.deepEqual(readNativeRows(), [], "an exited launch cannot publish late results");

    overviews.set(ps2DiscId, { ...shortcut, appid: ps2DiscId });
    const opticalDetailsPs2 = {
      unAppID: ps2DiscId, strShortcutExe: '"/home/deck/Applications/PCSX2-Qt.AppImage"',
      strShortcutLaunchOptions: '-batch -disc "/dev/cdrom"', achievements: { nTotal: 0 },
    };
    appDetails.set(ps2DiscId, opticalDetailsPs2);
    discLaunchResponse = { status: "unavailable", reason: "running-disc-unverified" };
    lifetimeListener({ unAppID: ps2DiscId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(ps2DiscId), opticalDetailsPs2);
    assert.deepEqual(discLaunchRequests, [{ appId: String(ps2DiscId), operation: "verify-ps2-launch", steamId64: steamViewer }]);
    assert.doesNotMatch(renderOverlayAchievements(ps2DiscId, steamViewer), /data-ac-native-achievement-hero-anchor="ps2"/u);

    discLaunchResponse = { status: "verified", romHash: ps2DiscHash };
    projectionFor(String(ps2DiscId)).platformId = "21";
    for (const listener of runningListeners) listener();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(discLaunchRequests.length, 1, "an insertion after a wrong-disc launch cannot replace that session");
    assert.equal(detailsStore.GetAppDetails(ps2DiscId), opticalDetailsPs2);
    lifetimeListener({ unAppID: ps2DiscId, bRunning: false });
    lifetimeListener({ unAppID: ps2DiscId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(discLaunchRequests.length, 2);
    assert.equal(detailsStore.GetAppDetails(ps2DiscId).achievements.nTotal, 3);
    assert.equal(queryClient.getQueryData(["achievements", ps2DiscId, "schema"]).groups[0].achievements.length, 3);
    assert.match(renderOverlayAchievements(ps2DiscId, steamViewer), /data-ac-native-achievement-hero-anchor="ps2"/u);
    assert.doesNotMatch(renderOverlayAchievements(ps2DiscId, steamViewer, "full"), /data-ac-native-achievement-hero-anchor="ps2"/u);
    assert.doesNotMatch(renderOverlayAchievements(ps2DiscId, "76561198000000003"), /data-ac-native-achievement-hero-anchor="ps2"/u);
    lifetimeListener({ unAppID: ps2DiscId, bRunning: false });
    assert.equal(queryClient.getQueryData(["achievements", ps2DiscId, "schema"]), undefined);
    assert.doesNotMatch(renderOverlayAchievements(ps2DiscId, steamViewer), /data-ac-native-achievement-hero-anchor="ps2"/u);

    let finishPs2Launch;
    discLaunchResponse = () => new Promise(resolve => { finishPs2Launch = resolve; });
    lifetimeListener({ unAppID: ps2DiscId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(discLaunchRequests.length, 3);
    assert.equal(typeof finishPs2Launch, "function");
    lifetimeListener({ unAppID: ps2DiscId, bRunning: false });
    finishPs2Launch({ status: "verified", romHash: ps2DiscHash });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(ps2DiscId), opticalDetailsPs2);
    assert.equal(verifiedPs2Game, undefined, "a late proof cannot bind an exited Steam session");

    queuedProjectionLoads.push({ status: "unavailable", appId: String(unmatched.appid), reason: "unmatched" });
    lifetimeListener({ unAppID: unmatched.appid, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(unmatched.appid).achievements.nTotal, 0);
    assert.equal(queryClient.getQueryData(["achievements", unmatched.appid, "schema"]), undefined);
    cleanupReloaded();
    assert.equal(routeRecords[1].removed, true);
    assert.equal(lifetimeUnregisters, 2);
    for (const { target, name, original } of originalMethods) assert.equal(target[name], original);

    const cleanupRpcs3 = ensureDeckyNativeSteamAchievementsRegistered();
    const ps3Id = shortcutId + 2;
    const ps3 = { ...shortcut, appid: ps3Id, display_name: "A PS3 game" };
    overviews.set(ps3Id, ps3);
    const ps3Page = new LibraryPage();
    ps3Page._reactInternals = { child: { type: nativePlayBarRenderer } };
    const ps3Details = { unAppID: ps3Id, strShortcutExe: '"/home/deck/Applications/rpcs3.AppImage"',
      strShortcutLaunchOptions: '"/games/A PS3 game/PS3_GAME/USRDIR/EBOOT.BIN"' };
    const fixture = {
      status: "ready", title: "A PS3 game", setId: "NPWR12345_00",
      trophies: [
        { id: 0, title: "Platinum", description: "Earned", grade: "platinum", hidden: false, unlocked: true, unlockedAt: 1760000000 },
        { id: 1, title: "Secret boss", description: "Spoiler", grade: "bronze", hidden: true, unlocked: false },
        { id: 2, title: "Find supplies", description: "Open every supply chest.", grade: "silver", hidden: false, unlocked: false },
      ],
    };
    rpcs3Response = fixture;
    window.location.pathname = "/library/app/" + ps3Id;
    const raLoadsBefore = projectionLoads.length;
    assert.deepEqual([...ps3Page.GetSections(ps3, ps3Details)], ["notes"], "wait for local identity verification");
    assert.ok(!queryYourStuff(ps3Id).includes(trophyCaption), "pending RPCS3 data cannot render a caption");
    const rpcs3Selections = [];
    const rpcs3TabProps = { ...consoleTabProps, onShowTab: (id) => rpcs3Selections.push(id) };
    const filteredRpcs3Tabs = tabsPrimitive.type(rpcs3TabProps);
    assert.deepEqual(filteredRpcs3Tabs.tabs.map(tab => tab.id), consoleTabIds);
    assert.equal(filteredRpcs3Tabs.activeTab, rpcs3TabProps.activeTab);
    filteredRpcs3Tabs.onShowTab("acMilestones");
    assert.deepEqual(rpcs3Selections, []);
    assert.equal(tabsPrimitive.type(rpcs3TabProps).activeTab, "acMilestones");
    assert.equal(filteredRpcs3Tabs.tabs[1], consoleTabs[1], "Steam owns the remaining tabs");
    assert.deepEqual(tabsPrimitive.type({ ...rpcs3TabProps, tabs: consoleTabs.filter(tab => tab.id !== "Community") })
      .tabs.map(tab => tab.id), consoleTabIds, "Game Info stays available when Steam already omits Community");
    const unrelatedTabs = { ...rpcs3TabProps, tabs: consoleTabs.slice(1) };
    assert.equal(tabsPrimitive.type(unrelatedTabs), unrelatedTabs, "unrelated Steam tabs are untouched");
    const communityTabProps = { ...rpcs3TabProps, activeTab: "Community" };
    window.location.pathname += "/tab/Community";
    assert.deepEqual(tabsPrimitive.type(communityTabProps).tabs.map(tab => tab.id), ["WhatsNew", "YourStuff", "acMilestones", "Community", "GameInfo"],
      "an already-open Community route stays valid alongside Game Info");
    communityTabProps.onShowTab("YourStuff");
    assert.deepEqual(rpcs3Selections, ["YourStuff"]);
    rpcs3Selections.length = 0;
    window.location.pathname = "/library/app/" + ps3Id + "/tab/GameInfo";
    const retainedGameInfo = tabsPrimitive.type({ ...rpcs3TabProps, activeTab: "GameInfo" });
    assert.deepEqual(retainedGameInfo.tabs.map(tab => tab.id), consoleTabIds,
      "an already-open Game Info route can still navigate out");
    retainedGameInfo.onShowTab("YourStuff");
    assert.deepEqual(rpcs3Selections, ["YourStuff"]);
    rpcs3Selections.length = 0;
    window.location.pathname = "/library/app/" + ps3Id;
    assert.deepEqual(tabsPrimitive.type(rpcs3TabProps).tabs.map(tab => tab.id), consoleTabIds, "pending trophy reads do not add Up Next");
    assert.equal(playBarEligible, undefined, "pending trophy reads do not install a Play bar shortcut");
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(rpcs3Requests, [{ appid: String(ps3Id), steamId64: steamViewer }]);
    assert.equal(projectionLoads.length, raLoadsBefore, "RPCS3 does not resolve through the RA provider");
    assert.deepEqual([...ps3Page.GetSections(ps3, ps3Details)], ["notes", "achievements", "activity"]);
    assertLocalActivity(ps3Id, "rpcs3", "rpcs3:NPWR12345_00:0");
    assert.deepEqual(tabsPrimitive.type(rpcs3TabProps).tabs.map(tab => tab.id), consoleTabIds, "verified RPCS3 trophies preserve the native library tabs");
    assert.equal(playBarEligible(ps3Id), true, "verified trophies enable the native Play bar action");
    assert.equal(playBarEligible(620), false, "ordinary Steam games keep their own actions");
    assert.deepEqual(rpcs3Selections, []);
    const model = detailsStore.GetAchievements(ps3Id);
    assert.equal(model.nTotal, 3);
    assert.equal(model.nAchieved, 1);
    assert.equal(model.vecHighlight[0].strID, "rpcs3:NPWR12345_00:0");
    assert.equal(model.vecHighlight[0].rtUnlocked, 1760000000);
    assert.equal(model.vecUnachieved[0].strName, "Hidden Trophy");
    assertTrophyCaption(ps3Id, ps3Details, { platinum: 1 }, /Secret boss|Spoiler|Find supplies/u);
    assert.ok(!queryYourStuff(620).includes(trophyCaption), "ordinary Steam games keep their own progress");
    assert.ok(!legacyYourStuff({ unAppID: 620 }).includes(trophyCaption));
    assert.ok(!queryYourStuff(ps3Id, 620).includes(trophyCaption), "the caption cannot attach to another game’s rail");
    assert.deepEqual(personalStore.GetGlobalAchievements(ps3Id), { data: {} });
    assert.equal(progressCache.BGameHasAchievements(ps3Id), true);
    assert.equal(progressCache.GetAchievementProgress(ps3Id), 1 / 3 * 100);
    const readRpcs3 = (kind, ...suffix) => queryClient.getQueryData(["achievements", ps3Id, kind, ...suffix]);
    assert.equal(readRpcs3("schema").groups[0].achievements[0].internal_key, 1, "trophy 0 is valid on the native Steam query path");
    assert.equal(readRpcs3("globalpercentages"), undefined);
    const ownerA = steamViewer;
    assert.equal(readRpcs3("user_achievements", ownerA).achievements[1].unlocked, true);
    window.location.pathname += "/achievements/my/individual";
    assert.ok(!queryYourStuff(ps3Id).includes(trophyCaption), "the caption belongs to Your Stuff");
    assert.ok(!legacyYourStuff(ps3Details).includes(trophyCaption));
    assert.equal(playBarEligible(ps3Id), false, "the shortcut belongs to the game page");
    const ps3FullList = renderNativeMyAchievements(ps3Id, ownerA);
    assert.match(ps3FullList, /data-ac-native-achievement-hero-anchor="ps3"/u);
    assert.match(ps3FullList, /Steam’s existing header/u);
    assert.match(ps3FullList, /Steam achievement list/u);
    assert.doesNotMatch(renderNativeMyAchievements(ps3Id, "76561198000000003"), /data-ac-native-achievement-hero-anchor="ps3"/u);
    assert.doesNotMatch(renderNativeMyAchievements(ps3Id, ownerA, "/library/app/:appid/achievements/global"), /data-ac-native-achievement-hero-anchor="ps3"/u);
    assert.equal(personalStore.GetMyAchievements(ps3Id).data.achieved["rpcs3:NPWR12345_00:0"].bAchieved, true);
    assert.equal(detailsStore.GetAppDetails(ps3Id).achievements.nTotal, 0, "a game that is not running keeps Steam’s original menu data");
    assert.equal(detailsStore.GetAchievements(620), "original-details-620");
    assert.equal(tabContent("WhatsNew"), nativeActivity);
    assert.equal(observedGame, undefined);

    let finishOldOwner;
    rpcs3Response = () => new Promise(resolve => { finishOldOwner = resolve; });
    window.location.pathname = "/library/app/" + ps3Id;
    steamViewer = "76561198000000001";
    assert.ok(!queryYourStuff(ps3Id).includes(trophyCaption), "a new viewer cannot see the previous viewer’s trophy counts");
    assert.ok(!legacyYourStuff(ps3Details).includes(trophyCaption));
    assert.deepEqual(tabsPrimitive.type(rpcs3TabProps).tabs.map(tab => tab.id), consoleTabIds, "a Steam account change preserves the native library tabs");
    assert.equal(playBarEligible(ps3Id), false, "the Play bar action is cleared for a Steam account change");
    assert.equal(detailsStore.GetAchievements(ps3Id), "original-details-" + ps3Id, "a new viewer cannot see cached owner progress");
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(readRpcs3("user_achievements", ownerA), undefined);
    assert.equal(readRpcs3("schema"), undefined);
    window.location.pathname = "/library/app/620";
    new LibraryPage().GetSections(steam, { unAppID: 620 });
    finishOldOwner(fixture);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(readRpcs3("schema"), undefined, "a late read cannot project onto another page");
    const steamMilestoneTabs = tabsPrimitive.type(rpcs3TabProps);
    assert.deepEqual(steamMilestoneTabs.tabs.map(tab => tab.id), ["WhatsNew", "YourStuff", "acMilestones", "Community", "GameInfo"]);
    assert.equal(steamMilestoneTabs.onShowTab, rpcs3TabProps.onShowTab, "Steam owns native game tab navigation");

    rpcs3Response = { status: "unavailable" };
    window.location.pathname = "/library/app/" + ps3Id;
    const reopened = new LibraryPage();
    reopened.GetSections(ps3, ps3Details);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual([...reopened.GetSections(ps3, ps3Details)], ["notes"]);
    assert.deepEqual(tabsPrimitive.type(rpcs3TabProps).tabs.map(tab => tab.id), consoleTabIds, "unavailable trophies do not add Up Next");
    assert.equal(playBarEligible(ps3Id), false, "unavailable trophies leave Steam’s Play bar unchanged");
    assert.equal(personalStore.GetMyAchievements(ps3Id), "original-my-" + ps3Id);
    assert.equal(readRpcs3("schema"), undefined);
    assert.equal(rpcs3Requests.at(-1).steamId64, steamViewer);
    const viewerAfterSwitch = steamViewer;
    const requestCountBeforeMissingViewer = rpcs3Requests.length;
    steamViewer = undefined;
    assert.equal(detailsStore.GetAchievements(ps3Id), "original-details-" + ps3Id);
    assert.equal(detailsStore.GetAchievements(ps3Id), "original-details-" + ps3Id);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(rpcs3Requests.length, requestCountBeforeMissingViewer);
    assert.deepEqual(localEmulatorDiagnostics.filter(log => log.errorKind === "live-steam-viewer-unavailable"), [{
      event: "resource_refresh_failed", providerId: "rpcs3", resource: "local-emulator-achievements",
      entryPoint: "native-game-page", appId: String(ps3Id), errorKind: "live-steam-viewer-unavailable",
    }]);
    steamViewer = viewerAfterSwitch;
    rpcs3Response = fixture;
    assert.equal(detailsStore.GetAchievements(ps3Id), "original-details-" + ps3Id);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAchievements(ps3Id).nTotal, 3);
    assert.deepEqual(localEmulatorDiagnostics.at(-1), {
      event: "resource_refresh_completed", providerId: "rpcs3", resource: "local-emulator-achievements",
      entryPoint: "native-game-page", appId: String(ps3Id), source: "live",
    });
    cleanupRpcs3();
    assert.equal(tabsPrimitive.type(rpcs3TabProps), rpcs3TabProps, "unload restores Steam's original tabs");
    assert.equal(playBarUnpatches, 1);
    assert.equal(lifetimeUnregisters, 3);

    const cleanupXenia = ensureDeckyNativeSteamAchievementsRegistered();
    const xeniaId = shortcutId + 3;
    const xbox = { ...shortcut, appid: xeniaId, display_name: "An Xbox 360 game" };
    overviews.set(xeniaId, xbox);
    window.location.pathname = "/library/app/" + xeniaId;
    const xeniaPage = new LibraryPage();
    xeniaPage._reactInternals = { child: { type: nativePlayBarRenderer } };
    const xeniaDetails = { unAppID: xeniaId, strShortcutExe: '"/home/deck/Emulation/tools/launchers/xenia.sh"',
      strShortcutLaunchOptions: '"Z:/home/deck/Emulation/roms/xbox360/roms/Test.iso"' };
    xeniaResponse = { status: "ready", titleId: "4D53085B", title: "An Xbox 360 game", achievements: [
      { id: 0, title: "Finished a level", description: "Complete a level.", gamerscore: 10, hidden: false, unlocked: true, unlockedAt: 1760000000 },
      { id: 1, title: "Secret achievement", description: "", gamerscore: 20, hidden: true, unlocked: false },
    ] };
    const oldRaRequests = projectionLoads.length;
    const oldRpcs3Requests = rpcs3Requests.length;
    assert.deepEqual([...xeniaPage.GetSections(xbox, xeniaDetails)], ["notes"]);
    assert.doesNotMatch(renderToStaticMarkup(achievementSection.type({ details: xeniaDetails })), /Gamerscore/u);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(xeniaRequests, [{ appid: String(xeniaId), steamId64: steamViewer }]);
    assert.equal(projectionLoads.length, oldRaRequests, "Xenia stays outside RetroAchievements");
    assert.equal(rpcs3Requests.length, oldRpcs3Requests, "Xenia stays outside RPCS3");
    assert.deepEqual([...xeniaPage.GetSections(xbox, xeniaDetails)], ["notes", "achievements", "activity"]);
    assertLocalActivity(xeniaId, "xenia", "xenia:4D53085B:0");
    assert.deepEqual(tabsPrimitive.type(consoleTabProps).tabs.map(tab => tab.id), consoleTabIds, "Xenia preserves Game Info");
    assert.equal(playBarEligible(xeniaId), true);
    assert.equal(playBarEligible(ps3Id), false);
    const xeniaModel = detailsStore.GetAchievements(xeniaId);
    assert.equal(xeniaModel.nTotal, 2);
    assert.equal(xeniaModel.vecHighlight[0].strID, "xenia:4D53085B:0");
    assert.equal(xeniaModel.vecUnachieved[0].strDescription, "");
    assert.equal(progressCache.GetAchievementProgress(xeniaId), 50);
    const currentYourStuff = queryYourStuff(xeniaId);
    assert.match(currentYourStuff, /10 \/ 30 G/u);
    assert.ok(!currentYourStuff.includes(trophyCaption));
    assert.equal(currentYourStuff.match(/data-ac-native-xenia-gamerscore/gu)?.length, 1);
    assert.ok(currentYourStuff.indexOf("Native query progress") < currentYourStuff.indexOf("data-ac-native-xenia-gamerscore"));
    assert.ok(currentYourStuff.indexOf("data-ac-native-xenia-gamerscore") < currentYourStuff.indexOf("data-fixture-rail"));
    assert.equal(currentYourStuff.match(/data-fixture-rail/gu)?.length, 2);
    assert.doesNotMatch(queryYourStuff(620), /Gamerscore/u);
    assert.doesNotMatch(queryYourStuff(xeniaId, 620), /Gamerscore/u);
    const yourStuff = renderToStaticMarkup(achievementSection.type({ details: xeniaDetails }));
    assert.match(yourStuff, /10 \/ 30 G/u);
    assert.equal(yourStuff.match(/data-ac-native-xenia-gamerscore/gu)?.length, 1);
    assert.ok(yourStuff.indexOf("data-fixture-progress") < yourStuff.indexOf("data-ac-native-xenia-gamerscore"));
    assert.ok(yourStuff.indexOf("data-ac-native-xenia-gamerscore") < yourStuff.indexOf("data-fixture-rail"));
    assert.equal(yourStuff.match(/data-fixture-rail/gu)?.length, 2);
    assert.doesNotMatch(renderToStaticMarkup(achievementSection.type({ details: { unAppID: 620 } })), /Gamerscore/u);
    assert.equal(queryClient.getQueryData(["achievements", xeniaId, "schema"]).groups[0].achievements[0].internal_key, 1);
    assert.equal(queryClient.getQueryData(["achievements", xeniaId, "globalpercentages"]), undefined);
    window.location.pathname += "/achievements/my/individual";
    assert.doesNotMatch(queryYourStuff(xeniaId), /Gamerscore/u);
    const fullList = renderNativeMyAchievements(xeniaId, steamViewer);
    assert.match(fullList, /Steam’s existing header/u);
    assert.match(fullList, /Steam achievement list/u);
    assert.equal(fullList.match(/<div data-ac-native-achievement-hero-anchor="blades"/gu)?.length, 1);
    assert.equal(queryClient.getQueryData(["achievements", xeniaId, "globalpercentages"]), undefined);
    assert.doesNotMatch(renderNativeMyAchievements(620, steamViewer), /Gamerscore/u);
    assert.doesNotMatch(renderNativeMyAchievements(xeniaId, "76561198000000003"), /Gamerscore/u);
    assert.doesNotMatch(renderNativeMyAchievements(xeniaId, steamViewer, "/library/app/:appid/achievements/global"), /Gamerscore/u);
    assert.equal(personalStore.GetMyAchievements(xeniaId).data.achieved["xenia:4D53085B:0"].bAchieved, true);
    lifetimeListener({ unAppID: xeniaId, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(xeniaToastRequests.length, 0, "Off leaves unlock notifications to Xenia");
    const { readDeckySettings, saveDeckySettings } = await import("./src/platform/decky/decky-settings.ts");
    const toastStorage = new Map();
    globalThis.localStorage = {
      getItem: key => toastStorage.get(key) ?? null,
      setItem: (key, value) => toastStorage.set(key, value),
    };
    assert.equal(await saveDeckySettings({ ...readDeckySettings(), emulatorToastMode: "ac" }), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(xeniaToastRequests.length, 1, "AC toast checks eligibility on a running shortcut");
    assert.equal(xeniaToastRequests[0].appid, String(xeniaId));
    assert.equal(xeniaToastRequests[0].steamId64, steamViewer);
    assert.equal(await saveDeckySettings({ ...readDeckySettings(), emulatorToastMode: "steam" }), true);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(xeniaToastRequests.length, 2, "Steam toast uses the same eligibility check");
    await saveDeckySettings({ ...readDeckySettings(), emulatorToastMode: "off" });
    delete globalThis.localStorage;
    lifetimeListener({ unAppID: xeniaId, bRunning: false });
    assert.doesNotMatch(renderToStaticMarkup(achievementSection.type({ details: xeniaDetails })), /Gamerscore/u);
    window.location.pathname = "/library/app/" + xeniaId;
    steamViewer = "76561198000000002";
    assert.doesNotMatch(queryYourStuff(xeniaId), /Gamerscore/u);
    assert.equal(tabContent("WhatsNew"), nativeActivity);
    assert.doesNotMatch(renderToStaticMarkup(achievementSection.type({ details: xeniaDetails })), /Gamerscore/u);
    assert.equal(playBarEligible(xeniaId), false);
    xeniaResponse = { status: "unavailable", reason: "needs-profile" };
    assert.equal(detailsStore.GetAchievements(xeniaId), "original-details-" + xeniaId);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(playBarEligible(xeniaId), false);
    cleanupXenia();
    assert.doesNotMatch(renderNativeMyAchievements(xeniaId, steamViewer), /Gamerscore/u);
    for (const { target, name, original } of originalMethods) assert.equal(target[name], original);
    assert.equal(lifetimeUnregisters, 4);

    const cleanupPs4 = ensureDeckyNativeSteamAchievementsRegistered();
    const ps4Id = shortcutId + 4;
    const playStation = { ...shortcut, appid: ps4Id, display_name: "A PlayStation 4 game" };
    overviews.set(ps4Id, playStation);
    window.location.pathname = "/library/app/" + ps4Id;
    const ps4Page = new LibraryPage();
    ps4Page._reactInternals = { child: { type: nativePlayBarRenderer } };
    const ps4Details = { unAppID: ps4Id, strShortcutExe: '"/home/deck/Emulation/tools/launchers/shadps4.sh"',
      strShortcutLaunchOptions: '"/home/deck/Emulation/roms/ps4/shortcuts/Verified title.desktop"' };
    const ps4Fixture = { status: "matched", appId: ps4Id, titleId: "CUSA00900", title: "A PlayStation 4 game", trophies: [
      { id: "NPWR00111_00:0", title: "The trophy", description: "Complete the game.", grade: "platinum", hidden: false, unlocked: true, unlockedAt: 1760000000 },
      { id: "NPWR00111_00:1", title: "Hidden Trophy", description: "", grade: "bronze", hidden: true, unlocked: false,
        hiddenDetails: { title: "A spoiler", description: "Keep this hidden." } },
      { id: "NPWR00111_00:2", title: "Another trophy", description: "Play the expansion.", grade: "silver", hidden: false, unlocked: false, groupId: 1, groupTitle: "Expansion" },
      { id: "NPWR00222_00:0", title: "Another set", description: "Play the add-on.", grade: "gold", hidden: false, unlocked: false, setTitle: "Add-on" },
    ] };
    ps4Response = ps4Fixture;
    const existingProviders = [projectionLoads.length, xeniaRequests.length, rpcs3Requests.length];
    assert.deepEqual([...ps4Page.GetSections(playStation, ps4Details)], ["notes"]);
    assert.equal(playBarEligible(ps4Id), false);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ps4Requests, [{ appid: String(ps4Id), steamId64: steamViewer }]);
    assert.deepEqual([projectionLoads.length, xeniaRequests.length, rpcs3Requests.length], existingProviders);
    assert.deepEqual([...ps4Page.GetSections(playStation, ps4Details)], ["notes", "achievements", "activity"]);
    assertLocalActivity(ps4Id, "shadps4", "shadps4:NPWR00111_00:0");
    assert.deepEqual(tabsPrimitive.type(consoleTabProps).tabs.map(tab => tab.id), consoleTabIds, "shadPS4 preserves Game Info");
    assert.equal(playBarEligible(ps4Id), true);
    assert.equal(playBarEligible(xeniaId), false);
    const ps4Model = detailsStore.GetAchievements(ps4Id);
    assert.equal(ps4Model.nTotal, 4);
    assert.equal(ps4Model.vecHighlight[0].strID, "shadps4:NPWR00111_00:0");
    assert.equal(ps4Model.vecUnachieved[0].strName, "Hidden Trophy");
    assert.equal(ps4Model.vecUnachieved[0].strDescription, "");
    assertTrophyCaption(ps4Id, ps4Details, { platinum: 1 }, /A spoiler|Keep this hidden|Another trophy|Another set/u);
    assert.equal(progressCache.GetAchievementProgress(ps4Id), 25);
    const ps4Schema = queryClient.getQueryData(["achievements", ps4Id, "schema"]);
    assert.deepEqual(ps4Schema.groups.map(group => [group.id, group.name, group.achievements.length]),
      [[0, undefined, 2], [1, "Expansion", 1], [2, "Add-on", 1]]);
    assert.equal(new Set(ps4Schema.groups.flatMap(group => group.achievements.map(row => row.internal_key))).size, 4);
    assert.equal(queryClient.getQueryData(["achievements", ps4Id, "globalpercentages"]), undefined);
    const ps4Owner = steamViewer;
    window.location.pathname += "/achievements/my/individual";
    assert.equal(personalStore.GetMyAchievements(ps4Id).data.achieved["shadps4:NPWR00111_00:0"].bAchieved, true);
    const ps4FullList = renderNativeMyAchievements(ps4Id, ps4Owner);
    assert.match(ps4FullList, /data-ac-native-achievement-hero-anchor="ps4"/u);
    assert.match(ps4FullList, /Steam’s existing header/u);
    assert.match(ps4FullList, /Steam achievement list/u);
    assert.doesNotMatch(renderNativeMyAchievements(ps4Id, "76561198000000003"), /data-ac-native-achievement-hero-anchor="ps4"/u);

    window.location.pathname = "/routes/apprunning";
    rpcs3Response = fixture;
    xeniaResponse = { status: "ready", titleId: "4D53085B", title: "An Xbox 360 game", achievements: [
      { id: 0, title: "Finished a level", description: "Complete a level.", gamerscore: 10, hidden: false, unlocked: true },
    ] };
    const overlayRaRequests = projectionLoads.length;
    for (const [appid, detail, expectedTotal, firstRow] of [
      [ps3Id, ps3Details, 3, "rpcs3:NPWR12345_00:0"],
      [xeniaId, xeniaDetails, 1, "xenia:4D53085B:0"],
      [ps4Id, ps4Details, 4, "shadps4:NPWR00111_00:0"],
    ]) {
      const native = { ...detail, launchState: "original", achievements: { nTotal: 0 } };
      appDetails.set(appid, native);
      lifetimeListener({ unAppID: appid, bRunning: true });
      await new Promise(resolve => setImmediate(resolve));
      const runningDetails = detailsStore.GetAppDetails(appid);
      assert.equal(runningDetails.achievements.nTotal, expectedTotal, "the running menu receives verified console progress");
      assert.equal(runningDetails.launchState, "original");
      assert.equal(native.achievements.nTotal, 0);
      const schema = queryClient.getQueryData(["achievements", appid, "schema"]);
      const rows = schema.groups.flatMap(group => group.achievements);
      assert.equal(rows.length, expectedTotal);
      assert.equal(rows[0].api_name, firstRow);
      const progress = queryClient.getQueryData(["achievements", appid, "user_achievements", steamViewer]);
      assert.equal(progress.achievements[rows[0].internal_key].unlocked, true);
      assertVersionedProjection(appid, steamViewer, firstRow, expectedTotal);
      const overlay = renderOverlayAchievements(appid, steamViewer);
      assert.match(overlay, /Steam’s existing overlay content/u);
      assert.match(overlay, /Steam overlay achievements/u);
      assert.doesNotMatch(overlay, globalStatsLabel);
      assert.match(overlay, /Native search/u);
      const theme = appid === ps3Id ? "ps3" : appid === ps4Id ? "ps4" : "blades";
      assert.ok(overlay.includes('data-ac-native-achievement-hero-anchor="' + theme + '"'));
      if (appid === xeniaId) {
        assert.equal(queryClient.getQueryData(["achievements", appid, "globalpercentages"]), undefined);
        assert.doesNotMatch(overlay, /data-ac-native-achievement-hero-anchor="xbox-network"/u);
      }
      if (appid === ps4Id) {
        let overlayControl, libraryControl;
        captureHiddenControl = props => { overlayControl = props; };
        renderOverlayAchievements(appid, steamViewer);
        window.location.pathname = "/library/app/" + appid + "/achievements/my/individual";
        captureHiddenControl = props => { libraryControl = props; };
        renderNativeMyAchievements(appid, steamViewer);
        captureHiddenControl = undefined;
        assert.ok(overlayControl?.overlay);
        assert.equal(libraryControl?.overlay, false);

        const reveal = control => nativeHiddenRowPresentation(control.readModel(), true, new Set(), "Reveal");
        const hiddenRow = () => readVersionedSchema(appid).groups[0].achievements.find(row => row.api_name === "shadps4:NPWR00111_00:1");
        const libraryRows = reveal(libraryControl);
        assert.equal(libraryRows.size, 1);
        libraryControl.projection.presentHiddenRows(appid, steamViewer, libraryRows);
        assert.equal(hiddenRow().name, "A spoiler", "library Hidden writes to the running shortcut's schema");

        overlayControl.projection.presentHiddenRows(appid, steamViewer, reveal(overlayControl));
        libraryControl.projection.presentHiddenRows(appid, steamViewer);
        assert.equal(hiddenRow().name, "A spoiler", "library unmount preserves the overlay's presentation");
        window.location.pathname = "/routes/apprunning";
        overlayControl.projection.presentHiddenRows(appid, steamViewer);
        libraryControl.projection.presentHiddenRows(appid, steamViewer, libraryRows);
        assert.equal(hiddenRow().hidden, true, "a stale library control cannot reveal achievements after navigation");
      }
      assert.doesNotMatch(renderOverlayAchievements(appid, "76561198000000003"), /data-ac-native-achievement-hero-anchor/u);
      assert.doesNotMatch(renderOverlayAchievements(appid, steamViewer, "full"), /data-ac-native-achievement-hero-anchor/u);
      lifetimeListener({ unAppID: appid, bRunning: false });
      assert.doesNotMatch(renderOverlayAchievements(appid, steamViewer), /data-ac-native-achievement-hero-anchor/u);
      assert.equal(detailsStore.GetAppDetails(appid), native);
      assert.equal(queryClient.getQueryData(["achievements", appid, "schema"]), undefined);
      assert.equal(readVersionedSchema(appid), undefined);
    }
    assert.equal(projectionLoads.length, overlayRaRequests, "local running games never call RetroAchievements");
    assert.doesNotMatch(renderOverlayAchievements(620, steamViewer), /data-ac-native-achievement-hero-anchor/u);
    assert.match(renderOverlayAchievements(620, steamViewer), globalStatsLabel);
    const overlaySteamProgress = { ...nativeGameProgress, steamid: steamViewer };
    queries.set(JSON.stringify(["achievements", 620, "local_user_achievements", steamViewer]), overlaySteamProgress);
    assert.match(renderOverlayAchievements(620, steamViewer), /data-ac-native-achievement-hero-anchor="steam"/u);

    const opticalDetails = {
      ...ps3Details,
      strShortcutExe: '"/home/deck/Desktop/rpcs3.AppImage" /dev/sr0',
      strShortcutLaunchOptions: "--no-gui",
      achievements: { nTotal: 0 },
    };
    appDetails.set(ps3Id, opticalDetails);
    window.location.pathname = "/library/app/" + ps3Id;
    ps3Page.GetSections(ps3, opticalDetails);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(rpcs3Requests.at(-1), {
      appid: String(ps3Id), steamId64: steamViewer, useSavedDiscMatch: true,
    });
    assert.equal(detailsStore.GetAchievements(ps3Id).nTotal, 3);
    window.location.pathname = "/routes/apprunning";
    lifetimeListener({ unAppID: ps3Id, bRunning: true });
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(rpcs3Requests.at(-1), {
      appid: String(ps3Id), steamId64: steamViewer, useSavedDiscMatch: true, verifyRunningDisc: true,
    });
    assert.equal(detailsStore.GetAppDetails(ps3Id).achievements.nTotal, 3);
    const opticalRequestCount = rpcs3Requests.length;
    detailsStore.GetAppDetails(ps3Id);
    assert.equal(rpcs3Requests.length, opticalRequestCount, "the optical drive is not re-read on each native render");

    const realNow = Date.now;
    Date.now = () => realNow() + 31_000;
    try {
      rpcs3Response = { status: "unavailable", reason: "running-disc-unverified" };
      detailsStore.GetAppDetails(ps3Id);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(rpcs3Requests.length, opticalRequestCount + 1);
      assert.equal(detailsStore.GetAppDetails(ps3Id), opticalDetails);
      assert.equal(queryClient.getQueryData(["achievements", ps3Id, "schema"]), undefined);
    } finally {
      Date.now = realNow;
      lifetimeListener({ unAppID: ps3Id, bRunning: false });
      appDetails.set(ps3Id, ps3Details);
      rpcs3Response = fixture;
    }

    // A reload may miss the launch event. Discover a verified console game
    // directly from the live Steam running-app list.
    const alreadyRunningId = ps4Id + 1;
    const alreadyRunning = { ...xbox, appid: alreadyRunningId };
    overviews.set(alreadyRunningId, alreadyRunning);
    appDetails.set(alreadyRunningId, { ...xeniaDetails, unAppID: alreadyRunningId, achievements: { nTotal: 0 } });
    window.SteamUIStore = { GetFocusedWindowInstance: () => ({ RunningApps: [alreadyRunning] }) };
    assert.equal(detailsStore.GetAppDetails(alreadyRunningId).achievements.nTotal, 0);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(detailsStore.GetAppDetails(alreadyRunningId).achievements.nTotal, 1);
    lifetimeListener({ unAppID: alreadyRunningId, bRunning: false });
    window.SteamUIStore = undefined;


    let finishPreviousPs4;
    ps4Response = () => new Promise(resolve => { finishPreviousPs4 = resolve; });
    lifetimeListener({ unAppID: ps4Id, bRunning: true });
    assert.equal(detailsStore.GetAchievements(ps4Id), "original-details-" + ps4Id);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(ps4ToastRequests.length, 0, "Off leaves trophy notifications to shadPS4");
    globalThis.localStorage = { getItem: key => toastStorage.get(key) ?? null, setItem: (key, value) => toastStorage.set(key, value) };
    for (const emulatorToastMode of ["ac", "steam"]) {
      assert.equal(await saveDeckySettings({ ...readDeckySettings(), emulatorToastMode }), true);
      await new Promise(resolve => setImmediate(resolve));
      assert.deepEqual(ps4ToastRequests.at(-1), { appid: String(ps4Id), steamId64: ps4Owner, revision: "" });
    }
    assert.equal(ps4ToastRequests.length, 2, "AC and Steam each check whether shadPS4 popups are disabled");
    await saveDeckySettings({ ...readDeckySettings(), emulatorToastMode: "off" });
    delete globalThis.localStorage;
    steamViewer = "76561198000000003";
    ps4Response = { status: "unavailable" };
    assert.equal(detailsStore.GetAchievements(ps4Id), "original-details-" + ps4Id);
    finishPreviousPs4(ps4Fixture);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(ps4Requests.slice(-2).map(request => request.steamId64), [ps4Owner, steamViewer]);
    assert.equal(queryClient.getQueryData(["achievements", ps4Id, "user_achievements", ps4Owner]), undefined);
    assert.equal(queryClient.getQueryData(["achievements", ps4Id, "schema"]), undefined);
    assert.equal(playBarEligible(ps4Id), false);
    assert.equal(detailsStore.GetAchievements(620), "original-details-620");
    cleanupPs4();
    assert.equal(lifetimeUnregisters, 5);

    const cloudId = shortcutId + 30;
    const cloud = { ...shortcut, appid: cloudId, display_name: "Remote Play Shortcut" };
    const cloudDetails = { unAppID: cloudId, strShortcutExe: '"/usr/bin/remote-play"', achievements: { nTotal: 0 } };
    overviews.set(cloudId, cloud);
    appDetails.set(cloudId, cloudDetails);
    window.location.pathname = "/library/app/" + cloudId;
    const cloudViewer = steamViewer;
    assert.deepEqual(readPsnShortcutContext(), { appId: cloudId, viewer: cloudViewer, title: cloud.display_name });
    const priorStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const savedBindings = new Map();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: {
        getItem: key => savedBindings.get(key) ?? null,
        setItem: (key, value) => savedBindings.set(key, value),
        removeItem: key => savedBindings.delete(key),
      },
    });
    const cloudTitle = { service: "trophy2", npwr: "NPWR00321_00", title: "Cloud Game", platforms: ["PS5"] };
    const { finishPsnBrowserSignIn, readPsnBinding, savePsnBinding, setPsnBindingPlatform, reloadPsnProgress, removePsnBinding } = await import("./src/platform/decky/providers/playstation/library.ts");
    const cleanupCloud = ensureDeckyNativeSteamAchievementsRegistered();
    const now = Date.now;
    try {
      let cloudFetchCount = 0;
      let cloudEarned = true;
      let cloudOffline = false;
      psnBackend = payload => {
        assert.equal(payload.viewer, cloudViewer);
        if (payload.action === "finish-sign-in") return { status: "ok", account: { id: "12345", onlineId: "Player1" } };
        assert.equal(payload.action, "trophies");
        assert.equal(payload.account, "12345");
        assert.equal(payload.npwr, cloudTitle.npwr);
        cloudFetchCount += 1;
        if (cloudOffline) throw new Error("offline after wake");
        const trophy = { trophyId: 0, trophyName: "First trophy", trophyDetail: "Trophy text", trophyType: "bronze",
          trophyHidden: false, trophyGroupId: "default", trophyIconUrl: "https://image.api.playstation.com/example.png" };
        const tracked = payload.service === "trophy2";
        return { status: "ok", data: {
          trophies: [trophy, ...(tracked ? [{ ...trophy, trophyId: 1, trophyName: "Tracked trophy", trophyProgressTargetValue: "50" }] : [])],
          groups: [],
          earned: [{ trophyId: 0, earned: cloudEarned, earnedDateTime: "2026-03-30T12:00:00Z", trophyEarnedRate: "52.4" },
            ...(tracked ? [{ trophyId: 1, earned: false, progressRate: 40, progress: "20", trophyEarnedRate: "12.4" }] : [])],
        } };
      };
      const signedOutAsobiId = shortcutId + 85;
      const signedOutAsobi = { ...shortcut, appid: signedOutAsobiId, display_name: "Unlinked Asobi title" };
      const signedOutDetails = { unAppID: signedOutAsobiId, strShortcutExe: '"/home/deck/Steam/steamapps/common/Asobi/asobideck"' };
      overviews.set(signedOutAsobiId, signedOutAsobi);
      appDetails.set(signedOutAsobiId, signedOutDetails);
      const signedOutPage = new LibraryPage();
      signedOutPage._reactInternals = { child: { type: nativePlayBarRenderer } };
      window.location.pathname = "/library/app/" + signedOutAsobiId;
      queuedProjectionLoads.push(() => ({ status: "unmatched" }));
      signedOutPage.GetSections(signedOutAsobi, undefined);
      await new Promise(resolve => setTimeout(resolve, 110));
      assert.equal(readPlayBarPsnMatch(signedOutAsobiId)?.appId, signedOutAsobiId,
        "recognized Asobi shortcuts can open PSN linking before sign-in and before their details render");
      assert.equal(readPlayBarXboxMatch(signedOutAsobiId), undefined);
      const lateAsobiId = shortcutId + 86;
      const lateAsobi = { ...shortcut, appid: lateAsobiId, display_name: "Asobi game with late launch options" };
      const latePage = new LibraryPage();
      latePage._reactInternals = { child: { type: nativePlayBarRenderer } };
      overviews.set(lateAsobiId, lateAsobi);
      appDetails.set(lateAsobiId, { unAppID: signedOutAsobiId, strShortcutExe: "asobi" });
      window.location.pathname = "/library/app/" + lateAsobiId;
      projections.set(String(lateAsobiId), undefined);
      latePage.GetSections(lateAsobi, { unAppID: signedOutAsobiId, strShortcutExe: "asobi" });
      assert.equal(readPlayBarPsnMatch(lateAsobiId), undefined, "another shortcut's details cannot enable PSN");
      await new Promise(resolve => setTimeout(resolve, 110));
      const beforeLateUpdate = latePage.forceUpdates;
      const lateRender = { unAppID: lateAsobiId, strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "", strShortcutStartDir: "" };
      latePage.GetSections(lateAsobi, lateRender);
      assert.equal(readPlayBarPsnMatch(lateAsobiId), undefined, "blank render details cannot verify the launch on their own");
      appDetails.set(lateAsobiId, { ...lateRender, strShortcutLaunchOptions: "-applaunch 4505440" });
      assert.ok(appDataListeners.get(lateAsobiId), "the shortcut observes Steam even before details are available");
      appDataListeners.get(lateAsobiId)();
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(readPlayBarPsnMatch(lateAsobiId)?.appId, lateAsobiId);
      assert.ok(latePage.forceUpdates > beforeLateUpdate, "Steam finishing the details refreshes the Play bar");

      const fallbackAsobiId = shortcutId + 87;
      const fallbackAsobi = { ...shortcut, appid: fallbackAsobiId, display_name: "Asobi game with incomplete Steam details" };
      const blankDetails = { unAppID: fallbackAsobiId, strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "" };
      const fallbackPage = new LibraryPage();
      fallbackPage._reactInternals = { child: { type: nativePlayBarRenderer } };
      overviews.set(fallbackAsobiId, fallbackAsobi);
      appDetails.set(fallbackAsobiId, blankDetails);
      shortcutMetadataBackend = payload => payload.appId === String(fallbackAsobiId) ? {
        appId: payload.appId, exe: blankDetails.strShortcutExe, launchOptions: "-applaunch 4505440",
      } : undefined;
      window.location.pathname = "/library/app/" + fallbackAsobiId;
      queuedProjectionLoads.push(() => ({ status: "unmatched" }));
      fallbackPage.GetSections(fallbackAsobi, blankDetails);
      assert.equal(readPlayBarPsnMatch(fallbackAsobiId), undefined);
      await new Promise(resolve => setTimeout(resolve, 110));
      assert.equal(readPlayBarPsnMatch(fallbackAsobiId)?.appId, fallbackAsobiId, "the current shortcut record can verify omitted PSN launch options");
      fallbackPage.GetSections(fallbackAsobi, { ...blankDetails, strShortcutExe: "/usr/bin/editor" });
      assert.equal(readPlayBarPsnMatch(fallbackAsobiId), undefined, "a changed target cannot use the old shortcut record");
      shortcutMetadataBackend = undefined;

      const liveAsobiId = shortcutId + 88;
      const liveAsobi = { ...shortcut, appid: liveAsobiId, display_name: "New Asobi shortcut" };
      const livePage = new LibraryPage();
      livePage._reactInternals = { child: { type: nativePlayBarRenderer } };
      const partialDetails = { unAppID: liveAsobiId, strShortcutExe: "/usr/bin/steam", strShortcutLaunchOptions: "--silent" };
      overviews.set(liveAsobiId, liveAsobi);
      projections.set(String(liveAsobiId), undefined);
      appDetails.set(liveAsobiId, partialDetails);
      window.location.pathname = "/library/app/" + liveAsobiId;
      queuedProjectionLoads.push(() => ({ status: "unmatched" }));
      livePage.GetSections(liveAsobi, partialDetails);
      await new Promise(resolve => setTimeout(resolve, 110));
      const onSteamDetails = steamDetailsListeners.get(liveAsobiId);
      assert.ok(onSteamDetails, "unknown shortcuts get their live Steam app-details request");
      assert.equal(readPlayBarPsnMatch(liveAsobiId), undefined);
      onSteamDetails({ unAppID: fallbackAsobiId, strShortcutExe: "asobideck" });
      assert.equal(readPlayBarPsnMatch(liveAsobiId), undefined, "a different shortcut's reply is ignored");
      onSteamDetails({ unAppID: liveAsobiId, strShortcutExe: "/usr/bin/steam", strLaunchOptions: "-applaunch 4505440" });
      assert.equal(readPlayBarPsnMatch(liveAsobiId)?.appId, liveAsobiId,
        "Steam's direct app-details reply can supply launch options the library store missed");
      assert.equal(readPlayBarXboxMatch(liveAsobiId), undefined);
      onSteamDetails({ unAppID: liveAsobiId, strShortcutExe: "/usr/bin/editor" });
      assert.equal(readPlayBarPsnMatch(liveAsobiId), undefined, "a new non-Asobi target removes the action");

      window.location.pathname = "/library/app/" + cloudId;
      assert.equal(await finishPsnBrowserSignIn(cloudViewer, "state", "one-time-code"), "ok");
      const currentShortcut = readPsnShortcutContext();
      const linked = await savePsnBinding(currentShortcut, cloudTitle, () => true);
      assert.equal(linked.model.nAchieved, 1);
      const cloudPage = new LibraryPage();
      cloudPage._reactInternals = { child: { type: nativePlayBarRenderer } };
      cloudPage.GetSections(cloud, cloudDetails);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAchievements(cloudId).nAchieved, 1);
      assert.equal(cloudPage.GetSections(cloud, cloudDetails).has("achievements"), true);
      assert.equal(readPlayBarPsnMatch(cloudId)?.appId, cloudId, "existing PSN links retain their match action");
      assert.deepEqual(tabsPrimitive.type(consoleTabProps).tabs.map(tab => tab.id), consoleTabIds, "PSN keeps Game Info with Activity and Your Stuff");
      assert.equal(readPlayBarXboxMatch(cloudId), undefined, "a PSN shortcut never offers to link Xbox");
      assertTrophyCaption(cloudId, cloudDetails, { bronze: 1 });
      assert.equal(queryClient.getQueryData(["achievements", cloudId, "schema"]).groups[0].achievements[0].api_name, "psn:0");
      assertVersionedProjection(cloudId, cloudViewer, "psn:0", 2);
      const qamOrigin = window.location.pathname;
      followNativeNavigation = true;
      globalThis.location = window.location;
      let psnReturns = 0;
      const psnLaunch = { provider: "psn", appId: cloudId, titleId: "trophy2:" + cloudTitle.npwr,
        isCurrent: () => true, onReturn: () => { psnReturns++; } };
      try {
        assert.equal(await openDeckyLocalEmulatorAchievements({ ...psnLaunch, titleId: "trophy:" + cloudTitle.npwr }), false);
        assert.equal(await openDeckyLocalEmulatorAchievements(psnLaunch), true);
        assert.equal(window.location.pathname, qamOrigin + "/achievements/my/individual");
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(detailsStore.GetAchievements(cloudId).nAchieved, 1);
        window.location.pathname = qamOrigin;
        nativeEvents.dispatchEvent(new Event("popstate"));
        await Promise.resolve();
        assert.equal(psnReturns, 1, "Steam Back restores the PSN Quick Access launch point");
        cloudPage.GetSections(cloud, cloudDetails);
        await new Promise(resolve => setImmediate(resolve));
      } finally {
        followNativeNavigation = false;
        delete globalThis.location;
      }
      const verifiedCloudSchema = queryClient.getQueryData(["achievements", cloudId, "schema"]);
      const readTrackedTrophyProgress = model => {
        const row = model.vecUnachieved.find(trophy => trophy.strID === "psn:1");
        return [row.psnProgress, row.flCurrentProgress, row.flMaxProgress, row.flAchieved];
      };
      window.location.pathname += "/achievements/my/individual";
      const remountedCloudPage = new LibraryPage();
      assert.equal(remountedCloudPage.GetSections(cloud, cloudDetails).has("achievements"), true,
        "navigation into My Achievements reuses verified progress even if Steam remounts the library host");
      assert.equal(queryClient.getQueryData(["achievements", cloudId, "schema"]), verifiedCloudSchema);
      assert.equal(personalStore.GetMyAchievements(cloudId).data.achieved["psn:0"].bAchieved, true);
      assert.match(renderNativeMyAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="ps5"/u);
      assert.deepEqual(readTrackedTrophyProgress(detailsStore.GetAchievements(cloudId)), [0.4, 20, 50, 12.4]);
      assert.doesNotMatch(renderNativeMyAchievements(cloudId, "76561198000000004"), /data-ac-native-achievement-hero-anchor="ps5"/u);
      assert.equal(detailsStore.GetAchievements(620), "original-details-620");

      window.location.pathname = "/routes/apprunning";
      const cloudRaRequestCount = projectionLoads.length;
      lifetimeListener({ unAppID: cloudId, bRunning: true });
      await new Promise(resolve => setImmediate(resolve));
      const cloudSchema = ["achievements", cloudId, "schema"];
      const cloudProgress = ["achievements", cloudId, "user_achievements", cloudViewer];
      assert.equal(detailsStore.GetAppDetails(cloudId).achievements.nTotal, 2, "the running shortcut exposes Steam's overlay achievement action");
      assert.equal(cloudDetails.achievements.nTotal, 0, "projected progress never mutates Steam's shortcut metadata");
      assert.equal(queryClient.getQueryData(cloudSchema).groups[0].achievements[0].api_name, "psn:0");
      assert.equal(queryClient.getQueryData(cloudProgress).achievements[1].unlocked, true);
      assertVersionedProjection(cloudId, cloudViewer, "psn:0", 2);
      assert.match(renderOverlayAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="ps5"/u);
      assert.deepEqual(readTrackedTrophyProgress(detailsStore.GetAppDetails(cloudId).achievements), [0.4, 20, 50, 12.4]);
      assert.match(renderOverlayAchievements(cloudId, cloudViewer), globalStatsLabel);
      assert.doesNotMatch(renderOverlayAchievements(cloudId, "76561198000000004"), /data-ac-native-achievement-hero-anchor="ps5"/u);
      savedBindings.set("ac-ps5-native-achievement-style", "steam");
      assert.doesNotMatch(renderOverlayAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="ps5"/u);
      assert.equal(queryClient.getQueryData(cloudProgress).achievements[1].unlocked, true, "turning off the style keeps trophies");
      assert.deepEqual(readTrackedTrophyProgress(detailsStore.GetAppDetails(cloudId).achievements), [0.4, 20, 50, 12.4]);
      savedBindings.delete("ac-ps5-native-achievement-style");
      assert.equal(queryClient.getQueryData(["achievements", cloudId, "globalpercentages"]).percentages[1], 52.4);
      assert.equal(cloudFetchCount, 1, "opening the overlay reuses the fresh trophy response");
      assert.equal(projectionLoads.length, cloudRaRequestCount, "a linked cloud shortcut bypasses RetroAchievements launch matching");

      // Leaving clears Steam's projection, and a later offline launch restores the saved progress.
      lifetimeListener({ unAppID: cloudId, bRunning: false });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAppDetails(cloudId), cloudDetails);
      assert.equal(queryClient.getQueryData(cloudSchema), undefined);
      Date.now = () => now() + 16 * 60_000;
      cloudOffline = true;
      lifetimeListener({ unAppID: cloudId, bRunning: true });
      assert.equal(detailsStore.GetAppDetails(cloudId).achievements.nAchieved, 1, "saved progress is available before the network response");
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(queryClient.getQueryData(cloudProgress).achievements[1].unlocked, true, "an offline refresh keeps the saved list in the overlay");
      cloudOffline = false;
      cloudEarned = false;
      Date.now = () => now() + 16 * 60_000 + 5_000;
      await reloadPsnProgress(cloudId, cloudViewer, () => true);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(queryClient.getQueryData(cloudProgress).achievements[1].unlocked, false, "refresh replaces the running projection");
      assert.equal(removePsnBinding(currentShortcut), true);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAppDetails(cloudId), cloudDetails);
      assert.equal(queryClient.getQueryData(cloudSchema), undefined, "unlinking during play removes the overlay trophy list");
      assert.equal(readVersionedSchema(cloudId), undefined);

      lifetimeListener({ unAppID: cloudId, bRunning: false });

      const asobiCases = [
        { platforms: ["PS3"], style: "ps3" },
        { platforms: ["PS4"], style: "ps4" },
        { platforms: ["PS5"], service: "trophy2", style: "ps5" },
        { platforms: [], style: undefined, recoveryPlatform: "PS3" },
        { platforms: ["PS3", "PS4", "PSVITA"], style: undefined, recoveryPlatform: "PS4" },
        { platforms: ["PS3", "PS4", "PSVITA"], selectedPlatform: "PS3", style: "ps3" },
        { platforms: ["PS3", "PS4", "PSVITA"], selectedPlatform: "PS4", style: "ps4" },
      ];
      for (const [index, { style, recoveryPlatform, service = "trophy", ...platform }] of asobiCases.entries()) {
        const appId = shortcutId + 70 + index;
        const overview = { ...shortcut, appid: appId, display_name: "Asobi trophy shortcut " + index };
        const details = { unAppID: appId, strShortcutExe: '"/home/deck/Steam/steamapps/common/Asobi/asobideck"', achievements: { nTotal: 0 } };
        overviews.set(appId, overview);
        appDetails.set(appId, details);
        window.location.pathname = "/library/app/" + appId;
        const page = new LibraryPage();
        page.GetSections(overview, details);
        const asobiShortcut = readPlayBarPsnMatch(appId);
        assert.equal(asobiShortcut?.appId, appId, "the Asobi game exposes the PSN link action");
        const title = { ...cloudTitle, ...platform, service };
        const trophyCount = service === "trophy2" ? 2 : 1;
        assert.equal((await savePsnBinding(asobiShortcut, title, () => true)).model.nTotal, trophyCount);
        page.GetSections(overview, details);
        const psnRoute = { renderFunc: originalRouteRender };
        routeRecords.at(-1).callback(psnRoute);
        const psnTabs = psnRoute.renderFunc().props.children.find(child => child.type.name === "NativeLibraryProviderTab");
        const psnSettings = psnTabs.props.readSettings(appId);
        assert.equal(psnSettings?.system, "psn:" + (style?.toUpperCase() ?? "shared"));
        assert.equal(psnSettings.hidden, true);
        assert.equal(typeof psnSettings.style, style ? "function" : "undefined");
        window.location.pathname += "/achievements/my/individual";
        page.GetSections(overview, details);
        const consoleHero = /data-ac-native-achievement-hero-anchor="(ps[345])"/u;
        assert.equal(consoleHero.exec(renderNativeMyAchievements(appId, cloudViewer))?.[1], style,
          "the library style uses the saved or unambiguous platform");

        window.location.pathname = "/routes/apprunning";
        lifetimeListener({ unAppID: appId, bRunning: true });
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(detailsStore.GetAppDetails(appId).achievements.nTotal, trophyCount, "the Asobi shortcut exposes the overlay trophy page");
        if (style === "ps5") {
          assert.deepEqual(readTrackedTrophyProgress(detailsStore.GetAchievements(appId)), [0.4, 20, 50, 12.4]);
          assert.deepEqual(readTrackedTrophyProgress(detailsStore.GetAppDetails(appId).achievements), [0.4, 20, 50, 12.4]);
        }
        assert.equal(consoleHero.exec(renderOverlayAchievements(appId, cloudViewer))?.[1], style,
          "the overlay style uses the same platform as the library");
        if (recoveryPlatform !== undefined) {
          const previousBinding = readPsnBinding(appId, cloudViewer);
          assert.ok(previousBinding);
          assert.equal(setPsnBindingPlatform(asobiShortcut, previousBinding, recoveryPlatform, () => true)?.selectedPlatform, recoveryPlatform);
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(consoleHero.exec(renderOverlayAchievements(appId, cloudViewer))?.[1], recoveryPlatform.toLowerCase(),
            "setting the console on an existing link enables its style in the running overlay");
          window.location.pathname = "/library/app/" + appId + "/achievements/my/individual";
          page.GetSections(overview, details);
          assert.equal(consoleHero.exec(renderNativeMyAchievements(appId, cloudViewer))?.[1], recoveryPlatform.toLowerCase(),
            "the same link enables the matching library style");
        }
        lifetimeListener({ unAppID: appId, bRunning: false });
      }

      window.location.pathname = "/library/app/" + cloudId;
      const { loadXboxNetworkAccountStatus, linkXboxNetworkTitle, disconnectXboxNetworkAccount } =
        await import("./src/platform/decky/providers/xbox-network/library.ts");
      const xboxAccount = { id: "2533274794000123", gamertag: "XboxPlayer", gamerscore: 5000 };
      const xboxTitle = { id: "1297287341", title: "Xbox Cloud Game", platforms: ["XboxSeries"], legacy: false };
      let xboxOffline = false;
      xboxNetworkBackend = payload => {
        assert.equal(payload.viewer, cloudViewer);
        if (payload.action === "status") return { status: "ok", account: xboxAccount };
        if (payload.action === "disconnect") return { status: "disconnected" };
        assert.equal(payload.action, "achievements");
        assert.equal(payload.account, xboxAccount.id);
        assert.equal(payload.titleId, xboxTitle.id);
        if (xboxOffline) return { status: "unavailable" };
        return { status: "ok", data: { achievements: [
          { id: "1", title: "First Xbox achievement", description: "Earn it.", lockedDescription: "Earn it.", unlocked: true, hidden: false, gamerscore: 15 },
          { id: "2", title: "Second Xbox achievement", description: "Finish it.", lockedDescription: "Finish it.", unlocked: false, hidden: false,
            gamerscore: 25, progress: { current: 13, target: 20 } },
        ] } };
      };
      assert.equal(await loadXboxNetworkAccountStatus(cloudViewer), "ok");
      for (const [discId, discDetails] of [[ps2DiscId, opticalDetailsPs2], [ps3Id, opticalDetails]]) {
        const disc = overviews.get(discId);
        appDetails.set(discId, discDetails);
        window.location.pathname = "/library/app/" + discId;
        new LibraryPage().GetSections(disc, discDetails);
        assert.equal(readPlayBarDiscMatch(discId), true);
        assert.equal(readPlayBarPsnMatch(discId), undefined);
        assert.equal(readPlayBarXboxMatch(discId), undefined);
      }
      for (const [emulatorId, details] of [[xeniaId, xeniaDetails], [ps3Id, ps3Details], [ps4Id, ps4Details]]) {
        const emulator = overviews.get(emulatorId);
        appDetails.set(emulatorId, details);
        window.location.pathname = "/library/app/" + emulatorId;
        new LibraryPage().GetSections(emulator, details);
        assert.equal(readPlayBarPsnMatch(emulatorId), undefined);
        assert.equal(readPlayBarXboxMatch(emulatorId), undefined);
      }
      const unrelatedId = shortcutId + 32;
      const unrelated = { ...shortcut, appid: unrelatedId, display_name: "Unmatched game" };
      overviews.set(unrelatedId, unrelated);
      const unrelatedPage = new LibraryPage();
      window.location.pathname = "/library/app/" + unrelatedId;
      for (const [exe, launchOptions] of [
        ['"/usr/bin/flatpak"', 'run org.libretro.RetroArch -L /cores/mupen64plus_next_libretro.so "/roms/Game.z64"'],
        ['"/home/deck/Desktop/Heroic-2.22.4-linux-x86_64.AppImage"', '--no-gui "heroic://launch?appName=1132748633&runner=gog"'],
        ['"/usr/bin/game-launcher"', 'some-game'],
        ['"/usr/bin/flatpak"', "run com.microsoft.Edge --app=https://play.xbox.com.example.org/products/test"],
        ['"/usr/bin/flatpak"', "run com.microsoft.Edge --app=https://www.xbox.com/en-US/games/store/test"],
      ]) {
        const details = { unAppID: unrelatedId, strShortcutExe: exe, strShortcutLaunchOptions: launchOptions };
        appDetails.set(unrelatedId, details);
        unrelatedPage.GetSections(unrelated, details);
        assert.equal(readPlayBarXboxMatch(unrelatedId), undefined, "unrelated shortcuts never offer an Xbox match");
        assert.equal(readPlayBarPsnMatch(unrelatedId), undefined, "unrelated shortcuts never offer a PSN match");
      }
      unrelated.display_name = "Recently added Asobi game";
      const asobiDetails = { unAppID: unrelatedId, strShortcutExe: '"/home/deck/Steam/steamapps/common/Asobi/asobideck"' };
      appDetails.delete(unrelatedId);
      unrelatedPage.GetSections(unrelated, asobiDetails);
      assert.equal(readPlayBarPsnMatch(unrelatedId)?.title, unrelated.display_name, "new Asobi shortcuts work before the store has details");
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined);
      unrelated.display_name = "Recently added Xbox game";
      const xboxDetails = { unAppID: unrelatedId, strShortcutExe: '"/usr/bin/steam"',
        strShortcutLaunchOptions: "-applaunch 2693120" };
      unrelatedPage.GetSections(unrelated, xboxDetails);
      assert.equal(readPlayBarXboxMatch(unrelatedId)?.title, unrelated.display_name, "new XBPlay shortcuts work before the store has details");
      assert.equal(readPlayBarPsnMatch(unrelatedId), undefined);

      const loadingDetails = { unAppID: unrelatedId, strShortcutExe: '/usr/bin/steam' };
      unrelatedPage.GetSections(unrelated, loadingDetails);
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined, "a generic launcher is unclassified before its options load");
      appDetails.set(unrelatedId, { ...loadingDetails, strShortcutLaunchOptions: '-applaunch 2693120' });
      unrelatedPage.GetSections(unrelated, loadingDetails);
      assert.equal(readPlayBarXboxMatch(unrelatedId)?.appId, unrelatedId, "store hydration supplies missing launch options");
      unrelatedPage.GetSections(unrelated, { ...loadingDetails, strShortcutExe: '/usr/bin/editor' });
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined, "a changed target never borrows launch options from the old target");
      unrelatedPage.GetSections(unrelated, { ...loadingDetails, strShortcutLaunchOptions: '' });
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined, "cleared options take precedence over a stale store entry");

      const psnRemote = { unAppID: unrelatedId, strShortcutExe: '"flatpak"',
        strShortcutLaunchOptions: "run io.github.streetpea.Chiaki4deck" };
      appDetails.set(unrelatedId, psnRemote);
      unrelatedPage.GetSections(unrelated, psnRemote);
      assert.equal(readPlayBarPsnMatch(unrelatedId)?.appId, unrelatedId);
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined);
      appDetails.set(unrelatedId, { unAppID: unrelatedId, strShortcutExe: '"/usr/bin/game-launcher"' });
      unrelated.display_name = "PS5 - Custom remote game";
      unrelatedPage.GetSections(unrelated, appDetails.get(unrelatedId));
      assert.equal(readPlayBarPsnMatch(unrelatedId)?.title, "Custom remote game");
      assert.equal(readPlayBarXboxMatch(unrelatedId), undefined);
      unrelated.display_name = "Xbox - Custom cloud game";
      unrelatedPage.GetSections(unrelated, appDetails.get(unrelatedId));
      assert.equal(readPlayBarXboxMatch(unrelatedId)?.title, "Custom cloud game");
      unrelated.display_name = "No Xbox name needed for xCloud";
      const cloudBrowser = { unAppID: unrelatedId, strShortcutExe: '"/usr/bin/flatpak"',
        strShortcutLaunchOptions: 'run com.microsoft.Edge --kiosk "https://www.xbox.com/en-US/play/games/test"' };
      appDetails.set(unrelatedId, cloudBrowser);
      unrelatedPage.GetSections(unrelated, cloudBrowser);
      assert.equal(readPlayBarXboxMatch(unrelatedId)?.appId, unrelatedId);
      unrelated.display_name = "Call of Duty®: Modern Warfare® II";
      for (const launchOptions of [
        'run com.microsoft.Edge --kiosk "https://play.xbox.com/products/9N872NBW5XG5/call-of-duty-modern-warfare-ii"',
        "run com.microsoft.Edge --app=https://play.xbox.com/products/9N872NBW5XG5/call-of-duty-modern-warfare-ii",
      ]) {
        const cloudTitleDetails = { ...cloudBrowser, strShortcutLaunchOptions: launchOptions };
        appDetails.set(unrelatedId, cloudTitleDetails);
        unrelatedPage.GetSections(unrelated, cloudTitleDetails);
        assert.equal(readPlayBarXboxMatch(unrelatedId)?.title, unrelated.display_name);
        assert.equal(readPlayBarPsnMatch(unrelatedId), undefined);
      }
      window.location.pathname = "/library/app/" + cloudId;
      const xboxLink = await linkXboxNetworkTitle(currentShortcut, xboxTitle, () => true);
      assert.equal(xboxLink.model.nAchieved, 1);
      cloudPage.GetSections(cloud, cloudDetails);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAchievements(cloudId).nTotal, 2);
      assert.equal(cloudPage.GetSections(cloud, cloudDetails).has("achievements"), true);
      assert.equal(readPlayBarXboxMatch(cloudId)?.appId, cloudId, "existing Xbox links retain their match action");
      assert.deepEqual(tabsPrimitive.type(consoleTabProps).tabs.map(tab => tab.id), consoleTabIds, "Xbox Network keeps Game Info with Activity and Your Stuff");
      assert.match(queryYourStuff(cloudId), /data-ac-native-xbox-network-gamerscore="true"[^>]*>Gamerscore 15 \/ 40 G/u);
      assert.equal(queryClient.getQueryData(cloudSchema).groups[0].achievements[0].api_name, "xbox-network:1297287341:1");
      assertVersionedProjection(cloudId, cloudViewer, "xbox-network:1297287341:1", 2);
      const readXboxPersonalProgress = model => {
        const row = model.vecUnachieved[0];
        return [row.flCurrentProgress, row.flMaxProgress, row.flAchieved];
      };
      assert.deepEqual(readXboxPersonalProgress(detailsStore.GetAchievements(cloudId)), [13, 20, undefined]);
      window.location.pathname += "/achievements/my/individual";
      assert.match(renderNativeMyAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
      window.location.pathname = "/routes/apprunning";
      Date.now = () => now() + 30 * 60_000;
      xboxOffline = true;
      lifetimeListener({ unAppID: cloudId, bRunning: true });
      assert.equal(detailsStore.GetAppDetails(cloudId).achievements.nAchieved, 1);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(queryClient.getQueryData(cloudProgress).achievements[2].unlocked, true);
      assertVersionedProjection(cloudId, cloudViewer, "xbox-network:1297287341:1", 2);
      assert.deepEqual(readXboxPersonalProgress(detailsStore.GetAppDetails(cloudId).achievements), [13, 20, undefined]);
      assert.match(renderOverlayAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
      assert.doesNotMatch(renderOverlayAchievements(cloudId, cloudViewer), globalStatsLabel);
      assert.match(renderOverlayAchievements(cloudId, cloudViewer, "full"), globalStatsLabel);
      assert.doesNotMatch(renderOverlayAchievements(cloudId, cloudViewer), /data-ac-native-achievement-hero-anchor="blades"/u);
      assert.doesNotMatch(renderOverlayAchievements(cloudId, "76561198000000004"), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
      assert.doesNotMatch(renderOverlayAchievements(cloudId, cloudViewer, "full"), /data-ac-native-achievement-hero-anchor="xbox-network"/u);
      assert.equal(await disconnectXboxNetworkAccount(cloudViewer), true);
      assert.equal(detailsStore.GetAppDetails(cloudId), cloudDetails);
      assert.equal(queryClient.getQueryData(cloudSchema), undefined);
    } finally {
      Date.now = now;
      cleanupCloud();
      psnBackend = undefined;
      xboxNetworkBackend = undefined;
      if (priorStorage) Object.defineProperty(globalThis, "localStorage", priorStorage);
      else delete globalThis.localStorage;
    }

    const gogId = shortcutId + 31;
    const gog = { ...shortcut, appid: gogId, display_name: "GOG test game" };
    const gogDetails = { unAppID: gogId, strShortcutExe: '"/home/deck/Desktop/Heroic-2.22.4-linux-x86_64.AppImage"',
      strShortcutLaunchOptions: '--no-gui --no-sandbox "heroic://launch?appName=1506577399&runner=gog"',
      achievements: { nTotal: 0 } };
    const { isDeckyGogShortcutCandidate } = await import("./src/platform/decky/providers/gog/library.ts");
    const BrowserURL = globalThis.URL;
    globalThis.URL = class extends BrowserURL {
      constructor(input, base) {
        // Steam's URL implementation exposes Heroic's authority as //launch in the path.
        super(typeof input === "string" && input.startsWith("heroic://") ? input.replace("heroic:", "heroic:/") : input, base);
      }
    };
    try {
      assert.equal(new URL("heroic://launch").host, "");
      assert.equal(isDeckyGogShortcutCandidate(gogDetails), true);
      assert.equal(isDeckyGogShortcutCandidate({ ...gogDetails,
        strShortcutLaunchOptions: gogDetails.strShortcutLaunchOptions.replace("runner=gog", "runner=legendary") }), false);
    } finally {
      globalThis.URL = BrowserURL;
    }
    overviews.set(gogId, gog);
    appDetails.set(gogId, gogDetails);
    const gogViewer = steamViewer;
    let gogTime = 0;
    let gogAvailable = true;
    gogBackend = payload => {
      assert.equal(payload.appid, String(gogId));
      assert.equal(payload.steamId64, gogViewer);
      if (!gogAvailable || (payload.expectedTitleId !== undefined && payload.expectedTitleId !== "1506577399")) {
        return { status: "unavailable" };
      }
      return { status: "ok", titleId: "1506577399", accountId: "13602", achievements: [
        { id: "125783268952609054", title: "Test collectible", description: "Find the collectible.", hidden: false, unlockedAt: gogTime },
        { id: "125783268952609055", title: "Secret achievement", description: "Secret.", hidden: true, unlockedAt: 0 },
      ] };
    };
    const cleanupGog = ensureDeckyNativeSteamAchievementsRegistered();
    try {
      window.location.pathname = "/routes/library/app/" + gogId + "/tab/YourStuff";
      const gogPage = new LibraryPage();
      gogPage.GetSections(gog, gogDetails);
      const gogTabs = tabsPrimitive.type(consoleTabProps);
      assert.deepEqual(gogTabs.tabs.map(tab => tab.id), consoleTabIds, "GOG keeps Game Info with Activity and Your Stuff");
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAchievements(gogId).nTotal, 2);
      for (const markup of [legacyYourStuff(gogDetails), queryYourStuff(gogId)]) {
        assert.doesNotMatch(markup, /data-ac-native-playstation-trophies/u, "GOG has achievements without PlayStation trophy grades");
        assert.equal(markup.match(/data-fixture-rail/gu)?.length, 2, "GOG keeps the native achievement rails");
      }
      window.location.pathname = "/library/app/" + gogId + "/achievements/my/individual";
      renderNativeMyAchievements(gogId, gogViewer);
      await new Promise(resolve => setImmediate(resolve));
      const schemaKey = ["achievements", gogId, "schema"];
      const userKey = ["achievements", gogId, "user_achievements", gogViewer];
      assert.equal(detailsStore.GetAchievements(gogId).nTotal, 2);
      assert.equal(detailsStore.GetAchievements(gogId).nAchieved, 0);
      assert.match(renderNativeMyAchievements(gogId, gogViewer), /data-ac-native-achievement-hero-anchor="gog"/u);
      assert.doesNotMatch(JSON.stringify(queryClient.getQueryData(schemaKey)), /Secret achievement/u);
      assert.equal(queryClient.getQueryData(schemaKey).groups[0].achievements[0].api_name, "gog:1506577399:125783268952609054");
      assertVersionedProjection(gogId, gogViewer, "gog:1506577399:125783268952609054", 2, false);
      window.location.pathname = "/routes/apprunning";
      gogTime = 1797062400;
      lifetimeListener({ unAppID: gogId, bRunning: true });
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(detailsStore.GetAppDetails(gogId).achievements.nAchieved, 1);
      const row = queryClient.getQueryData(schemaKey).groups[0].achievements[0];
      assert.equal(queryClient.getQueryData(userKey).achievements[row.internal_key].unlocked, true);
      assertVersionedProjection(gogId, gogViewer, "gog:1506577399:125783268952609054", 2);
      assert.match(renderOverlayAchievements(gogId, gogViewer), /Steam overlay achievements/u);
      assert.match(renderOverlayAchievements(gogId, gogViewer), /data-ac-native-achievement-hero-anchor="gog"/u);
      assert.doesNotMatch(renderOverlayAchievements(gogId, gogViewer), globalStatsLabel);
      Date.now = () => now() + 10_000;
      detailsStore.GetAppDetails(gogId);
      await new Promise(resolve => setImmediate(resolve));
      queryClient.setQueryData(schemaKey, { appid: gogId, groups: [] });
      for (const listener of queryListeners) {
        listener({ type: "updated", query: { queryKey: schemaKey }, action: { type: "success" } });
      }
      assert.equal(queryClient.getQueryData(schemaKey).groups[0].achievements.length, 2,
        "an unchanged GOG refresh preserves the running projection when the native request returns an empty schema");
      gogAvailable = false;
      Date.now = () => now() + 20_000;
      detailsStore.GetAppDetails(gogId);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(queryClient.getQueryData(schemaKey), undefined);
      assert.match(renderOverlayAchievements(gogId, gogViewer), /data-ac-native-gog-sync-hint/u);
      assert.doesNotMatch(renderOverlayAchievements(gogId, "76561198000000004"), /data-ac-native-gog-sync-hint/u);
      lifetimeListener({ unAppID: gogId, bRunning: false });
    } finally {
      Date.now = now;
      cleanupGog();
    }

    xeniaResponse = { status: "ready", titleId: "4D53085B", title: xbox.display_name, achievements: [
      { id: 0, title: "Finished a level", description: "Complete a level.", gamerscore: 10, hidden: false, unlocked: true },
      { id: 1, title: "Find the collectibles", description: "", gamerscore: 20, hidden: false, unlocked: false },
    ] };
    rpcs3Response = fixture;
    ps4Response = ps4Fixture;
    const coldLibraries = [
      [xeniaId, xeniaDetails, xeniaRequests, "xenia", "xenia:4D53085B:0", 2],
      [ps3Id, ps3Details, rpcs3Requests, "rpcs3", "rpcs3:NPWR12345_00:0", 3],
      [ps4Id, ps4Details, ps4Requests, "shadps4", "shadps4:NPWR00111_00:0", 4],
    ];
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, value: {
        getItem: key => coldLibraries.some(([, , , provider]) => key === "ac-" + provider + "-native-achievement-style")
          ? "steam" : null,
      },
    });
    const libraryExport = exportsToFind.indexOf(LibraryPage);
    const libraryBindings = exportsToFind.splice(libraryExport, 2);
    assert.deepEqual(libraryBindings, [LibraryPage, personalStore]);
    const priorDfl = Object.getOwnPropertyDescriptor(globalThis, "DFL");
    Object.defineProperty(globalThis, "DFL", {
      configurable: true, value: { findVar: predicate => libraryBindings.find(predicate) },
    });
    const cleanupColdLibraries = ensureDeckyNativeSteamAchievementsRegistered();
    try {
      assert.notEqual(LibraryPage.prototype.GetSections, originalMethods[0].original,
        "Decky's Vite scope can find and patch the Steam library class without a legacy export");
      assert.notEqual(personalStore.GetMyAchievements, originalMethods[3].original, "the private Steam personal achievements store is patched");
      const raRequestsBeforeCold = projectionLoads.length;
      for (const [appId, launchDetails, requests, provider, achievementKey, count] of coldLibraries) {
        appDetails.set(appId, launchDetails);
        window.location.pathname = "/routes/library/app/" + appId + "/achievements/my/individual";
        const schemaKey = ["achievements", appId, "schema"];
        const progressKey = ["achievements", appId, "user_achievements", steamViewer];
        const requestCount = requests.length;
        assert.equal(queryClient.getQueryData(schemaKey), undefined);
        renderNativeMyAchievements(appId, "76561198000000003");
        renderNativeMyAchievements(appId, steamViewer, "/library/app/:appid/achievements/global");
        assert.equal(requests.length, requestCount, provider + " does not load through a different viewer or route renderer");
        renderNativeMyAchievements(appId, steamViewer);
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(requests.slice(requestCount), [{ appid: String(appId), steamId64: steamViewer }]);
        const schema = queryClient.getQueryData(schemaKey);
        assert.equal(schema.groups.flatMap(group => group.achievements).length, count);
        assert.equal(schema.groups[0].achievements[0].api_name, achievementKey);
        const achievement = schema.groups[0].achievements[0];
        assert.equal(queryClient.getQueryData(progressKey).achievements[achievement.internal_key].unlocked, true);
        assertVersionedProjection(appId, steamViewer, achievementKey, count);
        assert.equal(detailsStore.GetAchievements(appId).nAchieved, 1);
        assert.equal(detailsStore.GetAchievements(appId).nTotal, count);
        const markup = renderNativeMyAchievements(appId, steamViewer);
        assert.doesNotMatch(markup, /data-ac-native-achievement-hero-anchor/u,
          provider + " publishes native achievements with the console style disabled");
        assert.equal(markup.includes("data-ac-local-trophy-grade-anchor"), provider !== "xenia",
          "PS3 and PS4 direct routes mount the grade decorator with console styles disabled");
      }
      assert.equal(projectionLoads.length, raRequestsBeforeCold);

      const raList = "/routes/library/app/" + shortcutId + "/achievements/my/individual";
      window.location.pathname = raList;
      assert.equal(readVersionedSchema(shortcutId), undefined);
      renderNativeMyAchievements(shortcutId, "76561198000000099");
      renderNativeMyAchievements(shortcutId, steamViewer, "/library/app/:appid/achievements/global");
      assert.equal(projectionLoads.length, raRequestsBeforeCold, "other viewers and routes cannot initiate an RA load");
      renderNativeMyAchievements(shortcutId, steamViewer);
      renderNativeMyAchievements(shortcutId, steamViewer);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(projectionLoads.length, raRequestsBeforeCold + 1, "opening the list directly verifies the shortcut once");
      assert.deepEqual(projectionLoads.at(-1), { appId: String(shortcutId), mode: "both", forceRefresh: false, revalidateOnEntry: true });
      assertVersionedProjection(shortcutId, steamViewer, "ra:123", 3);
      assert.equal(queryClient.getQueryData(["achievements", shortcutId, "schema"]).groups[0].achievements.length, 3);
      window.location.pathname = "/routes/library/home";
      nativeEvents.dispatchEvent(new Event("popstate"));
      assert.equal(readVersionedSchema(shortcutId), undefined, "leaving the directly opened list releases its query projection");

      followNativeNavigation = true;
      globalThis.location = window.location;
      window.location.pathname = "/routes/library/home";
      const navigateHistory = (path, key, type) => {
        window.location.pathname = path;
        window.history.state = { key };
        window.navigation.dispatchEvent(Object.assign(new Event("currententrychange"), { navigationType: type }));
        if (type === "traverse") nativeEvents.dispatchEvent(new Event("popstate"));
      };
      let restoredVisits = 0;
      const requestCount = xeniaRequests.length;
      const request = {
        provider: "xenia", appId: xeniaId, titleId: "4D53085B", isCurrent: () => true,
        onReturn: () => { restoredVisits += 1; },
      };
      assert.equal(await openDeckyLocalEmulatorAchievements({ ...request, titleId: "11111111" }), false);
      assert.equal(window.location.pathname, "/routes/library/home", "a stale game match cannot open a native page");
      let releaseQueries;
      queryCancellation = new Promise(resolve => { releaseQueries = resolve; });
      appDetails.delete(xeniaId);
      assert.equal(await openDeckyLocalEmulatorAchievements(request), true);
      assert.equal(window.location.pathname, "/library/app/" + xeniaId + "/achievements/my/individual");
      renderNativeMyAchievements(xeniaId, steamViewer);
      appDetails.set(xeniaId, xeniaDetails);
      assert.match(renderNativeMyAchievements(xeniaId, steamViewer), /data-ac-native-local-list-loading/u,
        "the prepared result survives a cold app-details read and uses the shared loading mark while Steam prepares");
      releaseQueries();
      queryCancellation = undefined;
      await new Promise(resolve => setImmediate(resolve));
      assert.doesNotMatch(renderNativeMyAchievements(xeniaId, steamViewer), /data-ac-native-local-list-loading/u);
      assert.equal(detailsStore.GetAchievements(xeniaId).nAchieved, 1);
      assert.equal(queryClient.getQueryData(["achievements", xeniaId, "schema"]).groups[0].achievements.length, 2);
      assert.deepEqual(xeniaRequests.slice(requestCount), [
        { appid: String(xeniaId), steamId64: steamViewer, expectedTitleId: "11111111" },
        { appid: String(xeniaId), steamId64: steamViewer, expectedTitleId: request.titleId },
      ], "the verified result is used without a second successful request");
      assert.equal(restoredVisits, 0, "the native launch does not reopen Quick Access");
      navigateHistory("/routes/library/home", "library", "traverse");
      await Promise.resolve();
      assert.equal(restoredVisits, 1, "Back to the originating history entry restores Quick Access once");
      nativeEvents.dispatchEvent(new Event("popstate"));
      await Promise.resolve();
      assert.equal(restoredVisits, 1, "the consumed return does not reopen Quick Access again");

      const psRequestCount = ps4Requests.length;
      assert.equal(await openDeckyLocalEmulatorAchievements({
        ...request, provider: "shadps4", appId: ps4Id, titleId: ps4Fixture.titleId,
      }), true);
      await new Promise(resolve => setImmediate(resolve));
      const psPayload = { appid: String(ps4Id), steamId64: steamViewer, expectedTitleId: ps4Fixture.titleId };
      assert.deepEqual(ps4Requests.slice(psRequestCount), [{ ...psPayload, includeArtwork: false }, psPayload],
        "the verified PS4 row query is followed by one artwork request");
      assert.equal(detailsStore.GetAchievements(ps4Id).nTotal, 4);
      navigateHistory("/routes/library/app/620", "unrelated", "push");
      navigateHistory("/routes/library/home", "library", "traverse");
      await Promise.resolve();
      assert.equal(restoredVisits, 1, "leaving the native list for another Steam page cancels its Quick Access return");
    } finally {
      followNativeNavigation = false;
      delete globalThis.location;
      queryCancellation = undefined;
      cleanupColdLibraries();
      exportsToFind.splice(libraryExport, 0, ...libraryBindings);
      if (priorDfl) Object.defineProperty(globalThis, "DFL", priorDfl);
      else delete globalThis.DFL;
      if (priorStorage) Object.defineProperty(globalThis, "localStorage", priorStorage);
      else delete globalThis.localStorage;
    }

    const { clearDeckyProviderConfigCache } = await import("./src/platform/decky/providers/provider-config-store.ts");
    const activeRaPath = "/routes/library/app/" + shortcutId + "/achievements/my/individual";
    for (const ending of ["active", "no-key", "changed-viewer", "changed-route"]) {
      clearDeckyProviderConfigCache("retroachievements");
      window.location.pathname = activeRaPath;
      const owner = steamViewer;
      const loadsBefore = projectionLoads.length;
      let configCalls = 0;
      let resolveConfig;
      providerConfigsBackend = () => {
        configCalls += 1;
        return new Promise(resolve => { resolveConfig = resolve; });
      };
      const cleanupHydrating = ensureDeckyNativeSteamAchievementsRegistered();
      try {
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(configCalls, 1, "registration hydrates the list already open beneath Decky");
        if (ending === "no-key") {
          renderNativeMyAchievements(shortcutId, steamViewer);
          renderNativeMyAchievements(shortcutId, steamViewer);
          assert.equal(configCalls, 1, "the already opened list does not start duplicate hydration requests");
        }
        assert.equal(projectionLoads.length, loadsBefore, "inactive provider config cannot start a projection");
        if (ending === "changed-viewer") steamViewer = "76561198000000099";
        if (ending === "changed-route") {
          window.location.pathname = "/routes/library/home";
          window.navigation.dispatchEvent(new Event("currententrychange"));
        }
        const configured = { username: "fixture", hasApiKey: true };
        resolveConfig(ending === "no-key" ? {} : { retroAchievements: configured });
        await new Promise(resolve => setImmediate(resolve));
        if (ending === "active") {
          assert.equal(projectionLoads.length, loadsBefore + 1);
          assertVersionedProjection(shortcutId, owner, "ra:123", 3);
        } else {
          assert.equal(projectionLoads.length, loadsBefore, "a stale or unconfigured visit cannot publish");
          assert.equal(readVersionedSchema(shortcutId), undefined);
          if (ending === "no-key") {
            updateDeckyProviderConfigCache("retroachievements", configured);
            publishDeckyRaNativeAchievementInvalidation("account-changed");
            await new Promise(resolve => setImmediate(resolve));
            assert.equal(projectionLoads.length, loadsBefore + 1, "the same open list recovers when RA is configured");
            assertVersionedProjection(shortcutId, owner, "ra:123", 3);
          }
        }
      } finally {
        cleanupHydrating();
        steamViewer = owner;
        providerConfigsBackend = undefined;
      }
    }

    updateDeckyProviderConfigCache("retroachievements", { username: "fixture", hasApiKey: true });
    const queryExport = exportsToFind.indexOf(queryClient);
    exportsToFind.splice(queryExport, 1);
    const dflBeforeLateQuery = Object.getOwnPropertyDescriptor(globalThis, "DFL");
    let exposeQueryClient = false;
    Object.defineProperty(globalThis, "DFL", { configurable: true, value: {
      findVar: predicate => exposeQueryClient && predicate(queryClient) ? queryClient : undefined,
    } });
    const loadsBeforeLateQuery = projectionLoads.length;
    window.location.pathname = activeRaPath;
    const cleanupLateQuery = ensureDeckyNativeSteamAchievementsRegistered();
    try {
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(projectionLoads.length, loadsBeforeLateQuery + 1, "provider projection verifies while the query client is unavailable");
      assert.equal(readVersionedSchema(shortcutId), undefined);
      exposeQueryClient = true;
      renderNativeMyAchievements(shortcutId, "76561198000000099");
      renderNativeMyAchievements(shortcutId, steamViewer, "/library/app/:appid/achievements/global");
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(readVersionedSchema(shortcutId), undefined, "another viewer or route cannot take ownership");
      renderNativeMyAchievements(shortcutId, steamViewer);
      renderNativeMyAchievements(shortcutId, steamViewer);
      await new Promise(resolve => setImmediate(resolve));
      assertVersionedProjection(shortcutId, steamViewer, "ra:123", 3);
      assert.equal(queryClient.getQueryData(["achievements", shortcutId, "schema"]).groups[0].achievements.length, 3);
      assert.equal(projectionLoads.length, loadsBeforeLateQuery + 1, "the native list republishes without a new provider request");
      window.location.pathname = "/routes/library/home";
      nativeEvents.dispatchEvent(new Event("popstate"));
      assert.equal(readVersionedSchema(shortcutId), undefined, "the restored query is released on leaving the visit");
      cleanupLateQuery();

      exposeQueryClient = false;
      window.location.pathname = activeRaPath;
      const ownerBeforeSwitch = steamViewer;
      const replacementViewer = "76561198000000098";
      const loadsBeforeViewerSwitch = projectionLoads.length;
      const cleanupViewerSwitch = ensureDeckyNativeSteamAchievementsRegistered();
      try {
        await new Promise(resolve => setImmediate(resolve));
        assert.equal(projectionLoads.length, loadsBeforeViewerSwitch + 1);
        assert.equal(detailsStore.GetAchievements(shortcutId).nTotal, 3);
        assert.equal(readVersionedSchema(shortcutId), undefined);

        steamViewer = undefined;
        assert.equal(detailsStore.GetAchievements(shortcutId), "original-details-" + shortcutId);
        steamViewer = ownerBeforeSwitch;
        assert.equal(detailsStore.GetAchievements(shortcutId).nTotal, 3);
        assert.equal(projectionLoads.length, loadsBeforeViewerSwitch + 1, "a temporarily unavailable viewer does not reverify");

        steamViewer = replacementViewer;
        exposeQueryClient = true;
        assert.equal(detailsStore.GetAchievements(shortcutId), "original-details-" + shortcutId,
          "the new viewer cannot read the previous viewer’s verified achievement model");
        let finishReplacement;
        queuedProjectionLoads.push(() => new Promise(resolve => { finishReplacement = resolve; }));
        renderNativeMyAchievements(shortcutId, ownerBeforeSwitch);
        renderNativeMyAchievements(shortcutId, replacementViewer);
        renderNativeMyAchievements(shortcutId, replacementViewer);
        assert.equal(projectionLoads.length, loadsBeforeViewerSwitch + 2, "the new viewer verifies just once");
        assert.equal(projectionLoads.at(-1).revalidateOnEntry, true);
        assert.equal(readVersionedSchema(shortcutId), undefined, "a late query client cannot transfer an earlier verification");
        finishReplacement(projectionFor(shortcutId));
        await new Promise(resolve => setImmediate(resolve));
        assertVersionedProjection(shortcutId, replacementViewer, "ra:123", 3);
        assert.equal(queryClient.getQueryData(["achievements", shortcutId, "user_achievements", ownerBeforeSwitch]), undefined);
      } finally {
        cleanupViewerSwitch();
        steamViewer = ownerBeforeSwitch;
      }

      for (const ending of ["published", "stopped", "stopped-during-publication", "unloaded"]) {
        exposeQueryClient = false;
        const previousObservedGame = observedGame;
        observedGame = undefined;
        window.location.pathname = "/routes/apprunning";
        const loadsBeforeLaunch = projectionLoads.length;
        const cleanupRunningLateQuery = ensureDeckyNativeSteamAchievementsRegistered();
        try {
          lifetimeListener({ unAppID: shortcutId, bRunning: true });
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(projectionLoads.length, loadsBeforeLaunch + 1, "the game verifies before the query client is available");
          assert.equal(readVersionedSchema(shortcutId), undefined);
          if (ending === "stopped") lifetimeListener({ unAppID: shortcutId, bRunning: false });
          if (ending === "unloaded") cleanupRunningLateQuery();
          exposeQueryClient = true;
          renderOverlayAchievements(shortcutId, "76561198000000099");
          await new Promise(resolve => setImmediate(resolve));
          assert.equal(readVersionedSchema(shortcutId), undefined, "another viewer cannot resume the running publication");
          let allowPublication;
          if (ending === "stopped-during-publication") queryCancellation = new Promise(resolve => { allowPublication = resolve; });
          try {
            renderOverlayAchievements(shortcutId, steamViewer);
            renderOverlayAchievements(shortcutId, steamViewer);
            if (allowPublication !== undefined) lifetimeListener({ unAppID: shortcutId, bRunning: false });
          } finally {
            allowPublication?.();
            queryCancellation = undefined;
          }
          await new Promise(resolve => setImmediate(resolve));
          if (ending === "published") {
            assertVersionedProjection(shortcutId, steamViewer, "ra:123", 3);
            assert.equal(queryClient.getQueryData(["achievements", shortcutId, "schema"]).groups[0].achievements.length, 3);
            lifetimeListener({ unAppID: shortcutId, bRunning: false });
            assert.equal(readVersionedSchema(shortcutId), undefined);
          } else {
            assert.equal(readVersionedSchema(shortcutId), undefined, "stopped and unloaded sessions cannot publish late");
          }
          assert.equal(projectionLoads.length, loadsBeforeLaunch + 1, "the native overlay never re-queries the provider");
        } finally {
          cleanupRunningLateQuery();
          observedGame = previousObservedGame;
        }
      }
    } finally {
      cleanupLateQuery();
      exportsToFind.splice(queryExport, 0, queryClient);
      if (dflBeforeLateQuery) Object.defineProperty(globalThis, "DFL", dflBeforeLateQuery);
      else delete globalThis.DFL;
    }
  `;

  const result = spawnSync(
    process.execPath,
    ["--experimental-test-module-mocks", "--import", "tsx", "--input-type=module"],
    { cwd: process.cwd(), input: script, encoding: "utf8", timeout: 30_000 },
  );
  assert.equal(result.status, 0, [result.stdout, result.stderr].filter(Boolean).join("\n"));
});
