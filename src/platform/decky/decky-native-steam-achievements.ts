import { startAcCloudAutoSync, syncAcCloud } from "./ac-cloud-sync";
import { registerShowcaseLoader } from "./ac-matchup";
import { syncComparison } from "./ac-comparison-sync";
import { comparisonSet, consoleComparisonSet, retroComparisonSet, verifySteamSet } from "./ac-comparison-set";
import { steamRows } from "./decky-comparison-model";
import { networkComparison } from "./ac-network-comparison";
import { cloudGameDetailCatalog, cloudNativeCatalog, cloudSteamSchemaCatalog, contributeCloudCatalog } from "./ac-cloud-catalog-sets";
import { sessionChange, startHistory, tickSessions } from "./ac-history";
import { historySettings } from "./ac-history-settings";
import { GameMilestones } from "./decky-steam-game-milestones-view";
import { milestoneWindow } from "./ac-milestone-window";
import { milestoneEnabled } from "./decky-milestones";
import { toolEvent } from "./ac-tool-diagnostics";
import { canReadEmulatorRates, enrichLocalRates, resetEmulatorRates } from "./providers/emulator-rarity";
import { observeShortcutMedia } from "./decky-shortcut-media";
import { shortcutGameMilestones } from "./decky-steam-game-milestones";
import { providerAchievementIcon, NativeYourStuffArtwork, nativeAchievementArtworkCss, observeNativeAchievementArtwork } from "./decky-native-achievement-list-artwork";
import { readLibraryOption } from "./decky-native-achievement-global-stats";
import { openLibrarySettings, type LibrarySettings } from "./decky-library-settings";
import { createShortcutPlaytime, type ShortcutPlaytime } from "./decky-shortcut-playtime";
import { observeShortcutHome } from "./decky-shortcut-playtime-view";
import { NativeLibraryProviderTab } from "./decky-native-library-provider-tab";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { areNativeRaAchievementSetsMastered } from "./decky-native-ra-set-progress-hero";
import { tracePsnNativeDiagnostic } from "./decky-psn-native-diagnostics";
import { readPsnTrophyStyle } from "../../providers/playstation/model";
import { NativeSteamGameAchievementStyle, renderSteamAchievementStyleToggle } from "./decky-native-steam-achievement-theme";
import { getSteamAchievementHeroBackdropSources, watchSteamHero, type SteamAchievementHeroArtworkSource } from "./decky-steam-game-artwork";
import { matchDeckyNetworkShortcut } from "./decky-network-shortcut-match";
import { runDeckyCleanup } from "./decky-cleanup";
import { formatNativeSteamNumber, nativeSteamText } from "./native-localization";
import { getDeckyRetroAchievementsDataCoordinator } from "./providers/retroachievements/backend-transport";
import { shortcutMilestones } from "./decky-shortcut-milestones";
import { startDeckySteamAchievementToasts } from "./decky-steam-achievement-toast-runtime";
import { routerHook } from "@decky/api";
import { afterPatch, appDetailsClasses, beforePatch, callOriginal, createReactTreePatcher, findInReactTree, findModuleByExport, findModuleExport, MenuItem, Navigation, replacePatch, Tabs, type Patch } from "@decky/ui";
import { cloneElement, createElement, Fragment, isValidElement, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactElement, type ReactNode } from "react";
import { type EmulatorToastConsole, type RetroAchievementsAchievementMode } from "@core/settings";
import { DECKY_GAME_PAGE_ACHIEVEMENT_ROUTE_PATTERN } from "./decky-game-page-achievement-route";
import {
  disposeDeckyNativeRetroAchievementsProjection,
  findDeckyNativeRetroAchievementsAppId,
  invalidateDeckyNativeRetroAchievementsProjection,
  loadDeckyNativeRetroAchievementsProjection,
  readDeckyNativeRetroAchievementsProjection,
  verifyNativeProjectionLaunch,
  projectNativeRetroAchievementsDetail,
  type NativeRetroAchievementsProjection,
} from "./decky-native-retroachievements-projection";
import { toNativeSteamAchievements } from "./decky-native-steam-achievement-conversion";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import {
  clearDeckyRpcs3LibraryProjection,
  isDeckyRpcs3ShortcutCandidate,
  loadDeckyRpcs3LibraryProjection,
  readDeckyRpcs3LibraryProjection,
  subscribeDeckyRpcs3LibraryProjection,
} from "./providers/rpcs3/library-projection";
import { renderRpcs3SetupNotice } from "./providers/rpcs3/library-badge";
import { renderXeniaSetupNotice } from "./providers/xenia/library-badge";
import { loadDeckyRpcs3NativeProjection, rpcs3NativeAchievementQueryAdapter } from "./providers/rpcs3/native-projection";
import {
  clearDeckyShadPs4LibraryProjection,
  isDeckyShadPs4ShortcutCandidate,
  loadDeckyShadPs4LibraryProjection,
  readDeckyShadPs4LibraryProjection,
  subscribeDeckyShadPs4LibraryProjection,
  renderShadPs4SetupNotice,
} from "./providers/shadps4/library";
import { loadDeckyShadPs4NativeProjection, shadPs4NativeAchievementQueryAdapter } from "./providers/shadps4/native-projection";
import {
  clearDeckyXeniaLibraryProjection,
  isDeckyXeniaShortcutCandidate,
  loadDeckyXeniaLibraryProjection,
  readDeckyXeniaLibraryProjection,
  readDeckyXeniaLibrarySnapshot,
  subscribeDeckyXeniaLibraryProjection,
} from "./providers/xenia/library-projection";
import { loadDeckyXeniaNativeProjection, xeniaNativeAchievementQueryAdapter, type DeckyXeniaNativeProjection } from "./providers/xenia/native-projection";
import { startXeniaAchievementToasts } from "./providers/xenia/achievement-toast";
import { startRpcs3TrophyToasts } from "./providers/rpcs3/trophy-toast";
import { startShadPs4TrophyToasts } from "./providers/shadps4/trophy-toast";
import { startPcsx2AchievementToasts } from "./providers/pcsx2/achievement-toast";
import { installEmulatorToastLaunchConfig } from "./providers/emulator-toast-launch-config";
import {
  isNativeSteamShortcutOverview,
  toNativeSteamAchievementProgressPercentage,
  toNativeSteamGlobalAchievementResponse,
  toNativeSteamPersonalAchievementResponse,
  withNativeSteamAchievementsSection,
  withNativeSteamCommunitySection,
  withNativeSteamRecentActivitySection,
} from "./decky-native-steam-achievement-contract";
import { getNativeLocalActivityItems, getNativeRetroAchievementsActivityItems, hasNativeLocalActivityItems, shortcutSessionSummary, steamActivityActor } from "./decky-native-retroachievements-activity-model";
import { DeckyNativeRetroAchievementsActivity, type NativeSteamActivityStyles } from "./decky-native-retroachievements-activity";
import type { NativeSteamCommunitySectionPrimitives } from "./decky-native-retroachievements-community";
import { DeckyRetroAchievementsCommunityResource } from "./decky-retroachievements-community-resource";
import { NativeGameInfo, type NativeGameInfoModel } from "./decky-native-game-info";
import { subscribeDeckyRaNativeAchievementInvalidation } from "./decky-ra-native-achievement-invalidation";
import { invalidateDeckyRaShortcutHashMatch } from "./decky-ra-shortcut-hash-cache";
import { invalidateDeckyRetroAchievementsMasteredGameDetail } from "./decky-retroachievements-mastered-detail-cache";
import { invalidateDeckyRetroAchievementsGameProgress, loadDeckyGameDetailState, readDeckyRetroAchievementsVerifiedSubsets } from "./decky-app-services";
import { getDeckyAccountRevision } from "./decky-account-revision";
import { recordSupportDiagnostic } from "./decky-support-diagnostics";
import { deckyDiagnosticLogger } from "./decky-diagnostic-logger";
import { corroborateDeckyRaPresenceLaunch, deckyRaPresence, notifyDeckyRaPresenceLifecycle, stopDeckyRaPresence } from "./decky-retroachievements-presence";
import { readDeckySettings, subscribeDeckySettings } from "./decky-settings";
import { DeckyNativeUpNext, NATIVE_UP_NEXT_TAB_ID, withNativeUpNextTab } from "./decky-native-up-next";
import { cancelNativeAchievementJump, openNativeSteamAchievements, readNativeAchievementJumpReturn, registerNativeAchievementNavigation } from "./decky-native-achievement-jump";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { loadDeckySteamShortcutMetadata } from "./decky-steam-shortcut-metadata";
import { observeNativeAchievementClassifications } from "./decky-native-achievement-classifications";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { observeNativeTrophyGrades } from "./decky-native-trophy-grades";
import { PlayStationTrophyBanner, PlayStationYourStuffTrophySummary, renderPs5StyleToggle, renderRpcs3StyleToggle, renderShadPs4StyleToggle } from "./decky-native-playstation-trophy-banner";
import {
  liveXboxNetworkProgress, clearXboxNetworkLibrary, loadXboxNetworkLibrary, loadXboxNetworkRunningProjection, loadXboxNetworkAccountStatus,
  readSavedXboxNetworkProgress, readXboxNetworkAccount, readXboxNetworkBinding, readXboxNetworkLibrary, retryXboxNetworkOnReconnect,
  subscribeXboxNetworkAccount, subscribeXboxNetworkBinding, xboxNetworkQueryAdapter, xboxNetworkRefreshIntervalMs,
  type XboxNetworkShortcut,
} from "./providers/xbox-network/library";
import { getXboxNetworkTitleSystems } from "../../providers/xbox-network/profile";
import { hasNativeGlobalStats } from "./decky-native-achievement-global-stats";
import { renderXboxNetworkStyleToggle, XboxNetworkAchievementsStyle, XboxNetworkOverlayStyleToggle } from "./providers/xbox-network/achievements-style";
import { clearGogLibrary, gogQueryAdapter, gogReadIntervalMs, isDeckyGogShortcutCandidate,
  loadGogLibrary, loadGogShortcut, readGogLibrary } from "./providers/gog/library";
import { GogAchievementsStyle, GogOverlayStyleToggle, renderGogStyleToggle } from "./providers/gog/achievements-style";
import type { NativeAchievementHeroSteamDetails } from "./decky-native-achievement-hero";
import { NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR, readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import {
  raThemes, findNativeRaConsoleTheme, readThemedRaPlatform, readThemedRaToolbarPreference, subscribeThemedRaToolbarPreferences,
} from "./ac-ra-themes";
import { isNativePs2AchievementPlatform } from "./decky-native-ps2-achievements";
import { renderXeniaBladesToggle, XeniaAchievementsStyle } from "./providers/xenia/achievements-style";
import { createNativeMyAchievementsEnhancer, installNativeQueryYourStuffSummary, installNativeYourStuffAchievementActions, observeNativeQueryAchievementActions, type NativeAchievementPinTarget, type NativeAchievementRow } from "./decky-native-achievement-actions";
import { isAchievementCompleteForPin } from "./decky-game-overview-recommendations";
import { loadDeckyProviderConfigs, readDeckyProviderConfigs } from "./providers/provider-config-store";
import {
  createSteamAchievementQueryProjection,
  isSteamAchievementQueryClient,
  observeLateNativeSteamAchievementQueryClient,
  readNativeAchievementSchemaTarget,
  readNativeSteamAchievementSchema,
  type NativeSteamAchievementProgressSource,
  type NativeSteamAchievementSet,
} from "./decky-native-steam-achievement-queries";
import { installNativeRaAchievementPinning, installNativeRaOverlayAchievementPinning, renderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import { NativeHiddenAchievementsToggle } from "./decky-native-hidden-achievements";
import { installNativeRaPlayBarAchievementAction, isNativeRaPlayBarRenderer } from "./decky-native-ra-play-bar";
import { getDeckyOpticalDiscShortcutProvider, isDeckyOpticalDiscShortcut, isDeckyPcsx2Shortcut, subscribeDeckyOpticalDiscMatch, verifyDeckyPs2DiscLaunch } from "./decky-optical-disc-match";
import { refreshDeckyRpcs3ProviderAfterDiscMatch } from "./providers/xenia/provider-state";
import { buildNativeRaAchievementSets, type NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import { installNativeRaOverlayGuides } from "./decky-native-ra-overlay-guides";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import {
  livePsnProgress, clearPsnLibrary, loadPsnLibrary, loadPsnRunningProjection, psnQueryAdapter, psnRefreshIntervalMs,
  psnTitleKey, readPsnBinding, readPsnBoundTitles, readPsnLibrary, readSavedPsnProgress, retryPsnOnReconnect, subscribePsnAccount, subscribePsnBinding,
  type PsnShortcut,
} from "./providers/playstation/library";

interface SteamAppOverview {
  readonly appid?: number;
  readonly app_type?: number;
  readonly display_name?: string;
  readonly minutes_playtime_forever?: number;
  readonly minutes_playtime_last_two_weeks?: number;
  readonly library_capsule_filename?: string | null;
  readonly m_setStoreTags?: Iterable<unknown>;
  readonly m_setStoreCategories?: Iterable<unknown>;
}

interface SteamAppDetailsStore {
  GetAppDetails?(appId: number): unknown;
  GetHeroImage?(overview: SteamAppOverview): { readonly strHeroURL?: string };
  GetHeroImages?(overview: SteamAppOverview): { readonly rgHeroImages?: readonly string[] };
  RegisterForAppData?(appId: number, listener: () => void): { unregister(): void };
  GetAchievements(appId: number): unknown;
}

interface SteamAchievementProgressCache {
  BGameHasAchievements(appId: number): boolean;
  GetAchievementProgress(appId: number): unknown;
}

interface SteamPersonalAchievementsStore {
  GetMyAchievements(appId: number): unknown;
  GetGlobalAchievements(appId: number): unknown;
}

interface SteamLibraryPageInstance {
  readonly _reactInternals?: SteamReactFiber;
  forceUpdate?: () => void;
}

interface SteamLibraryPageClass {
  readonly prototype: SteamLibraryPageInstance & {
    GetSections(overview: SteamAppOverview, details: unknown): Set<string>;
  };
}

interface SteamReactFiber {
  readonly type?: unknown;
  readonly stateNode?: HTMLElement;
  readonly child?: SteamReactFiber | null;
  readonly sibling?: SteamReactFiber | null;
}

function findSteamFiber(
  start: SteamReactFiber | null | undefined,
  predicate: (fiber: SteamReactFiber) => boolean,
): SteamReactFiber | undefined {
  const visited = new Set<SteamReactFiber>();
  const visit = (fiber: SteamReactFiber | null | undefined, depth: number): SteamReactFiber | undefined => {
    if (fiber === undefined || fiber === null || depth > 100 || visited.has(fiber)) return undefined;
    visited.add(fiber);
    if (predicate(fiber)) return fiber;
    return visit(fiber.child, depth + 1) ?? visit(fiber.sibling, depth);
  };
  return visit(start, 0);
}

interface SteamObservableBox {
  get(): number;
  set(value: number): void;
}

interface SteamObservableFactory {
  box(value: number): SteamObservableBox;
  map: (...args: unknown[]) => unknown;
}

interface NativeSteamRuntimeWindow {
  appStore?: {
    GetAppOverviewByAppID(appId: number): SteamAppOverview | null;
    GetCustomHeroImageURLs?(overview: SteamAppOverview): readonly string[];
    GetCustomVerticalCapsuleURLs?(overview: SteamAppOverview): readonly string[];
    GetVerticalCapsuleURLForApp?(overview: SteamAppOverview): string | undefined;
  };
  appDetailsStore?: SteamAppDetailsStore;
  SteamUIStore?: {
    GetFocusedWindowInstance?(): { readonly RunningApps?: readonly SteamAppOverview[] } | undefined;
  };
  appAchievementProgressCache?: SteamAchievementProgressCache;
  friendStore?: { readonly currentUserSteamID?: { GetAccountID?(): number; ConvertTo64BitString?(): string } };
  SteamClient?: {
    User?: {
      RegisterForPrepareForSystemSuspendProgress?(listener: () => void): { unregister(): void };
      RegisterForResumeSuspendedGamesProgress?(listener: () => void): { unregister(): void };
    };
    Apps?: {
      GetPlaytime?(id: number): Promise<{ nPlaytimeForever?: number }>;
      RunGame?(appId: string, launchOptions: string, flags: number, launchSource: number): void;
      RegisterForAppDetails?(appId: number, listener: (details: NativeShortcutDetails & {
        readonly strLaunchOptions?: string;
      }) => void): { unregister(): void };
    };
    GameSessions?: {
      RegisterForAppLifetimeNotifications?(callback: (event: { unAppID?: number; bRunning?: boolean }) => void): { unregister?(): void };
    };
  };
}

function readNativeAchievementHeroSteamDetails(runtime: NativeSteamRuntimeWindow, appId: number, tracker: ShortcutPlaytime): NativeAchievementHeroSteamDetails {
  const store = runtime.appStore;
  const overview = store?.GetAppOverviewByAppID(appId);
  if (overview?.appid !== appId) return {};
  const { minutes_playtime_forever: total, minutes_playtime_last_two_weeks: recent } = overview;
  let portraitArtwork: string | undefined;
  try {
    portraitArtwork = store?.GetCustomVerticalCapsuleURLs?.(overview)?.[0]
      || (overview.library_capsule_filename ? store?.GetVerticalCapsuleURLForApp?.(overview) : undefined);
  } catch {
    // Keep the native header capsule when Steam's optional portrait resolver is unavailable.
  }
  return {
    ...(isNativeSteamShortcutOverview(overview, appId) ? { shortcutClock: { tracker, appId } } : {}),
    totalMinutes: typeof total === "number" && Number.isFinite(total) && total > 0 ? total : undefined,
    recentMinutes: typeof recent === "number" && Number.isFinite(recent) && recent >= 0 ? recent : undefined,
    portraitArtwork: typeof portraitArtwork === "string" && portraitArtwork.length > 0 ? portraitArtwork : undefined,
  };
}

function toAppId(value: unknown): number | undefined {
  const appId = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isSafeInteger(appId) && appId > 0 ? appId : undefined;
}

function isShortcutAppId(runtime: NativeSteamRuntimeWindow, appId: number): boolean {
  const overview = runtime.appStore?.GetAppOverviewByAppID(appId);
  return isNativeSteamShortcutOverview(overview, appId);
}

export function readPsnShortcutContext(shortcutDetails?: NativeShortcutDetails): PsnShortcut | undefined {
  const runtime = window as unknown as NativeSteamRuntimeWindow;
  const match = window.location.pathname.match(/^\/(?:routes\/)?library\/app\/(\d+)(?:\/tab\/[^/]+)?\/?$/u);
  const appId = toAppId(match?.[1]);
  const viewer = runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.();
  if (appId === undefined || typeof viewer !== "string" || !/^[1-9]\d{16}$/u.test(viewer)) return undefined;
  const app = runtime.appStore?.GetAppOverviewByAppID(appId);
  if (!isNativeSteamShortcutOverview(app, appId) || !app?.display_name?.trim()) return undefined;
  const details = shortcutDetails ?? runtime.appDetailsStore?.GetAppDetails?.(appId);
  return matchLocalTrophyProvider(details) === undefined ? { appId, viewer, title: app.display_name } : undefined;
}

function currentMode(): RetroAchievementsAchievementMode {
  return readDeckySettings().retroAchievementsAchievementMode;
}

function findNativeLibraryBinding(match: (candidate: unknown) => boolean): unknown {
  const runtime = globalThis as { DFL?: { findVar?: (match: (candidate: unknown) => boolean) => unknown } };
  // The current client keeps some library bindings private to their Vite modules.
  return findModuleExport(match) ?? runtime.DFL?.findVar?.(match);
}

export function readDeckyNativeSteamAchievementSchema(appId: number): unknown {
  try {
    const candidate = findNativeLibraryBinding(isSteamAchievementQueryClient);
    if (isSteamAchievementQueryClient(candidate)) return readNativeSteamAchievementSchema(candidate, appId);
  } catch { /* The Steam query cache may not be ready. */ }
}

function findSteamLibraryPageClass(): SteamLibraryPageClass | undefined {
  return findNativeLibraryBinding((value) => {
    if (typeof value !== "function") return false;
    const prototype = (value as SteamLibraryPageClass).prototype as unknown as Record<string, unknown>;
    return typeof prototype?.["GetSections"] === "function"
      && typeof prototype["RegisterSection"] === "function"
      && typeof prototype["SeekToSection"] === "function"
      && typeof prototype["onGameInfoToggle"] === "function";
  }) as SteamLibraryPageClass | undefined;
}

function findSteamCommunitySectionPrimitives(): NativeSteamCommunitySectionPrimitives | undefined {
  const module = findModuleByExport((value: unknown) => {
    if (typeof value !== "function") return false;
    const source = String(value);
    return source.includes("BodyGutter") && source.includes("spacing") && source.includes("children");
  }) as Record<string, unknown> | undefined;
  if (module === undefined) return undefined;
  const exports = Object.values(module);
  const Body = exports.find((value) => {
    if (typeof value !== "function") return false;
    const source = String(value);
    return source.includes("BodyGutter") && source.includes("spacing") && source.includes("children");
  });
  const Section = exports.find((value) => {
    if (typeof value !== "object" || value === null) return false;
    const candidate = value as { readonly $$typeof?: unknown; readonly type?: unknown };
    return candidate.$$typeof !== undefined && typeof candidate.type === "function";
  });
  return Body !== undefined && Section !== undefined
    ? { Body, Section } as NativeSteamCommunitySectionPrimitives
    : undefined;
}

// Keep Steam's native tab container and the other items in its Activity tab.
function replaceLibraryTabFeed(content: ReactNode, feed: ReactElement, keepOtherActivity: boolean): ReactElement {
  if (!isValidElement<{ children?: ReactNode }>(content)) return feed;
  const child = content.props.children;
  if (!keepOtherActivity) {
    return isValidElement(child) ? cloneElement(content, undefined, feed) : feed;
  }
  if (isValidElement<{ setSections?: Set<string> }>(child) && child.props.setSections instanceof Set) {
    const sections = new Set(child.props.setSections);
    sections.delete("activity");
    return cloneElement(content, undefined, cloneElement(child, { setSections: sections }), feed);
  }
  return createElement(Fragment, null, content, feed);
}

const fallbackCommunitySections: NativeSteamCommunitySectionPrimitives = {
  Section: ({ children, label, showRule, availableOffline: _availableOffline, ...props }) => createElement("section", {
    ...props, style: { marginBlock: 12, minWidth: 0 },
  }, label === undefined ? undefined : createElement("h2", {
    style: { margin: "0 0 12px", paddingBottom: 8, fontSize: 16,
      borderBottom: showRule ? "1px solid rgba(255,255,255,.16)" : undefined },
  }, label), children),
  Body: ({ children, className }) => createElement("div", { className }, children),
};

function findNativeActivityStyles(): NativeSteamActivityStyles {
  const activityStyles = findModuleExport((value: unknown) => {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return typeof record["AppActivityDay"] === "string"
      && typeof record["EventHeadline"] === "string"
      && typeof record["ActivityAchievementUnlocked"] === "string"
      && typeof record["PrimaryAchievement"] === "string";
  }) as NativeSteamActivityStyles | undefined;
  const tileStyles = findModuleExport((value: unknown) => {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return typeof record["Featured"] === "string"
      && typeof record["AchievementHoverContainer"] === "string"
      && typeof record["TextSection"] === "string"
      && typeof record["Achieved"] === "string";
  }) as NativeSteamActivityStyles | undefined;
  return { ...activityStyles, ...tileStyles };
}

function findSteamPersonalAchievementsStore(): SteamPersonalAchievementsStore | undefined {
  return findNativeLibraryBinding((value) => {
    if (typeof value !== "object" || value === null) return false;
    const record = value as Record<string, unknown>;
    return typeof record["GetMyAchievements"] === "function"
      && typeof record["GetGlobalAchievements"] === "function"
      && typeof record["GetMyAchievementsByID"] === "function"
      && typeof (record["m_mapMyAchievements"] as { get?: unknown } | undefined)?.get === "function"
      && typeof (record["m_mapGlobalAchievements"] as { get?: unknown } | undefined)?.get === "function";
  }) as SteamPersonalAchievementsStore | undefined;
}

function isCurrentLibraryRootPage(appId: number): boolean {
  const match = window.location.pathname.match(/^\/(?:routes\/)?library\/app\/(\d+)(?:\/tab\/[^/]+)?\/?$/u);
  return match?.[1] === String(appId);
}

function currentLibraryAchievementListAppId(): number | undefined {
  const match = window.location.pathname.match(/^\/(?:routes\/)?library\/app\/(\d+)\/achievements\/my\/individual\/?$/u);
  return toAppId(match?.[1]);
}

function isCurrentLibraryAchievementListPage(appId: number): boolean {
  return currentLibraryAchievementListAppId() === appId;
}

function identityValues(value: unknown): readonly string[] {
  if (typeof value !== "object" || value === null || typeof (value as Iterable<unknown>)[Symbol.iterator] !== "function") {
    return [];
  }
  try {
    return Array.from(value as Iterable<unknown>, String).sort();
  } catch {
    return [];
  }
}

interface NativeShortcutDetails {
  readonly unAppID?: number;
  readonly strShortcutExe?: string;
  readonly strShortcutStartDir?: string;
  readonly strShortcutLaunchOptions?: string;
  readonly tags?: readonly string[];
}

function nativeShortcutIdentity(overview: SteamAppOverview, details: NativeShortcutDetails): string {
  return JSON.stringify([
    overview.display_name, details.strShortcutExe, details.strShortcutStartDir, details.strShortcutLaunchOptions,
    identityValues(overview.m_setStoreTags), identityValues(overview.m_setStoreCategories),
  ]);
}

function nativeShortcutLaunchIdentity(details: NativeShortcutDetails): string {
  return JSON.stringify([details.strShortcutExe, details.strShortcutStartDir, details.strShortcutLaunchOptions]);
}

const psnStyleToggles = { ps3: renderRpcs3StyleToggle, ps4: renderShadPs4StyleToggle, ps5: renderPs5StyleToggle } as const;

const localTrophyProviders = {
  xenia: {
    matches: isDeckyXeniaShortcutCandidate,
    read: readDeckyXeniaLibraryProjection,
    load: loadDeckyXeniaLibraryProjection,
    loadRunning: loadDeckyXeniaNativeProjection,
    adapter: xeniaNativeAchievementQueryAdapter,
  },
  shadps4: {
    matches: isDeckyShadPs4ShortcutCandidate,
    read: readDeckyShadPs4LibraryProjection,
    load: loadDeckyShadPs4LibraryProjection,
    loadRunning: loadDeckyShadPs4NativeProjection,
    adapter: shadPs4NativeAchievementQueryAdapter,
  },
  rpcs3: {
    matches: isDeckyRpcs3ShortcutCandidate,
    read: readDeckyRpcs3LibraryProjection,
    load: loadDeckyRpcs3LibraryProjection,
    loadRunning: loadDeckyRpcs3NativeProjection,
    adapter: rpcs3NativeAchievementQueryAdapter,
  },
  psn: {
    read: readPsnLibrary,
    load: loadPsnLibrary,
    loadRunning: loadPsnRunningProjection,
    adapter: psnQueryAdapter,
  },
  "xbox-network": {
    read: readXboxNetworkLibrary,
    load: loadXboxNetworkLibrary,
    loadRunning: loadXboxNetworkRunningProjection,
    adapter: xboxNetworkQueryAdapter,
  },
  gog: {
    matches: isDeckyGogShortcutCandidate, read: readGogLibrary, load: loadGogLibrary, loadRunning: loadGogShortcut,
    adapter: gogQueryAdapter,
  },
} as const;

const localTrophyProviderOrder = ["xenia", "shadps4", "rpcs3", "gog"] as const;

type LocalTrophyProvider = keyof typeof localTrophyProviders;

const emulatorSetupNotices = {
  shadps4: renderShadPs4SetupNotice,
  rpcs3: renderRpcs3SetupNotice,
  xenia: renderXeniaSetupNotice,
} as const;
function hasEmulatorSetupNotice(source: string): source is keyof typeof emulatorSetupNotices {
  return Object.hasOwn(emulatorSetupNotices, source);
}

type VerifiedShortcutProvider = typeof localTrophyProviderOrder[number] | "xbox-network" | "psn";

function shortcutHasPsnTitle(appId: number, viewer: string, titleId: string): boolean {
  return readPsnBoundTitles(appId, viewer).some(binding => psnTitleKey(binding) === titleId);
}

function isNetworkAchievementProvider(provider: LocalTrophyProvider): provider is "psn" | "xbox-network" {
  return provider === "psn" || provider === "xbox-network";
}

function networkAchievementRefreshInterval(provider: "psn" | "xbox-network"): number {
  return provider === "psn" ? psnRefreshIntervalMs : xboxNetworkRefreshIntervalMs;
}
type PreparedLocalLoad = (
  scope: Parameters<(typeof localTrophyProviders)[VerifiedShortcutProvider]["load"]>[0],
  onReady: (projection: LocalLibraryProjection) => void,
) => void;
interface LocalLibraryProjection {
  readonly model: NativeSteamAchievements;
  readonly titleId?: string;
  readonly setId?: string;
  readonly reportedTotal?: number;
  readonly title?: string;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly NativeSteamAchievementSet[];
}

function contributeLocalCatalog(provider: string, projection: LocalLibraryProjection): void {
  const game = projection.titleId ?? projection.setId;
  if (game && (projection.reportedTotal === undefined || projection.reportedTotal === projection.model.nTotal)) {
    cloudNativeCatalog(provider, game, projection.model, projection.title).forEach(contributeCloudCatalog);
  }
}

async function prepareLocalEmulatorLoad(
  provider: VerifiedShortcutProvider, appId: number, viewer: string, titleId: string, opticalDisc: boolean,
): Promise<PreparedLocalLoad | undefined> {
  switch (provider) {
    case "psn": {
      if (!shortcutHasPsnTitle(appId, viewer, titleId)) return undefined;
      const projection = readSavedPsnProgress(appId, viewer) ?? await loadPsnRunningProjection(appId, viewer);
      return projection === undefined ? undefined : (scope, ready) => loadPsnLibrary(scope, ready);
    }
    case "xbox-network": {
      if (readXboxNetworkBinding(appId, viewer)?.id !== titleId) return undefined;
      const projection = readSavedXboxNetworkProgress(appId, viewer) ?? await loadXboxNetworkRunningProjection(appId, viewer);
      return projection?.titleId === titleId ? (scope, ready) => loadXboxNetworkLibrary(scope, ready) : undefined;
    }
    case "gog": {
      const projection = await loadGogShortcut(appId, viewer, titleId);
      return projection === undefined ? undefined : (scope, ready) => loadGogLibrary(scope, ready, projection);
    }
    case "xenia": {
      const projection = await loadDeckyXeniaNativeProjection(appId, viewer, undefined, titleId);
      return projection === undefined ? undefined : (scope, ready) => loadDeckyXeniaLibraryProjection(scope, ready, projection);
    }
    case "shadps4": {
      const projection = await loadDeckyShadPs4NativeProjection(appId, viewer, undefined, titleId, false);
      return projection === undefined ? undefined : (scope, ready) => loadDeckyShadPs4LibraryProjection(scope, ready, projection,
        () => loadDeckyShadPs4NativeProjection(appId, viewer, undefined, titleId));
    }
    case "rpcs3": {
      const projection = await loadDeckyRpcs3NativeProjection(appId, viewer, opticalDisc, false, titleId, false);
      return typeof projection === "object" && "model" in projection
        ? (scope, ready) => loadDeckyRpcs3LibraryProjection(scope, ready, projection, async () => {
            const full = await loadDeckyRpcs3NativeProjection(appId, viewer, opticalDisc, false, titleId);
            return typeof full === "object" && "model" in full ? full : undefined;
          }) : undefined;
    }
  }
}

type RunningLocalProjection = Extract<Awaited<ReturnType<(typeof localTrophyProviders)[LocalTrophyProvider]["loadRunning"]>>,
  { readonly model: NativeSteamAchievements }>;

function matchLocalTrophyProvider(details: unknown): typeof localTrophyProviderOrder[number] | undefined {
  if (typeof details !== "object" || details === null) return undefined;
  const shortcut = details as { strShortcutExe?: string; strShortcutLaunchOptions?: string };
  return localTrophyProviderOrder.find(provider => localTrophyProviders[provider].matches(shortcut));
}

interface ActivePage {
  readonly appId: number;
  instance?: SteamLibraryPageInstance;
  readonly identity: string;
  readonly shortcutDetails: NativeShortcutDetails;
  readonly trophySource: "retroachievements" | keyof typeof localTrophyProviders;
  readonly mode: RetroAchievementsAchievementMode;
  readonly opticalDisc: boolean;
  verified: boolean;
  raSteamViewer?: string;
  preparedQueries?: "pending" | "ready";
  loggedMissingSteamViewer?: boolean;
  upNextSelected?: boolean;
  nativeTabOnUpNextSelect?: string | undefined;
}

const unavailableAchievementsResponse = { error: 2 };
const nativeAchievementSpacingStyleKey = "achievement-companion-native-achievement-spacing";
const nativeLibraryProviderTabKey = "achievement-companion-library-provider-tab";
const nativeGamePageBackBoundaryKey = "achievement-companion-native-game-page-back-boundary";
const nativeViewportReadoutKey = "ac-viewport-native-game-page";
const nativeAchievementSpacingCss = [
  // Steam's AllAchieved row needs medal clearance even if Activity CSS loads later.
  "._2YS0EBJmY2Rvs07zZ90UIJ { padding-inline-start: 46px !important; }",
  // Keep local artwork square when Steam expands a tile for its description.
  '._3KGi6ig3JCLHZP-dOsO-Wx > ._1DmdUWkRKPlUYGtbBrrRtx:has(> img[src^="data:image/"]) { flex-shrink: 0; }',
].join("\n");

export function registerDeckyNativeGamePageBackBoundary(anchor: HTMLElement | null, onBack: () => void): (() => void) | undefined {
  const document = anchor?.ownerDocument;
  const ownerWindow = document?.defaultView;
  if (document === undefined || ownerWindow == null) return undefined;

  const onCancel = (event: Event): void => {
    if (event.defaultPrevented) return;
    const tab = document.querySelector<HTMLElement>(".gpfocus")?.closest('[role="tab"]');
    if (tab == null || tab.closest('[role="dialog"]') !== null) return;
    // A pinned dialog owns Back even if GamepadUI still reports the library tab
    // as focused while the portal opens or hands off to Achievement Details.
    if (document.querySelector("[data-ac-native-pinned-modal], [data-ac-native-pinned-details]") !== null) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    onBack();
  };

  ownerWindow.addEventListener("vgp_oncancel", onCancel, true);
  return () => { ownerWindow.removeEventListener("vgp_oncancel", onCancel, true); };
}

function DeckyNativeGamePageBackBoundary(): ReactElement {
  const anchorRef = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => registerDeckyNativeGamePageBackBoundary(anchorRef.current, () => Navigation.NavigateBack()), []);

  return createElement("span", { ref: anchorRef, hidden: true, "aria-hidden": "true" });
}

let registeredCleanup: (() => void) | undefined;

interface LocalEmulatorAchievementOpen {
  readonly provider: VerifiedShortcutProvider;
  readonly appId: number;
  readonly titleId: string;
  readonly isCurrent: () => boolean;
  readonly onReturn?: () => void;
}

let openLocalEmulatorList: ((request: LocalEmulatorAchievementOpen) => Promise<boolean>) | undefined;

export async function openDeckyLocalEmulatorAchievements(request: LocalEmulatorAchievementOpen): Promise<boolean> {
  return await openLocalEmulatorList?.(request) ?? false;
}

export function ensureDeckyNativeSteamAchievementsRegistered(): () => void {
  if (registeredCleanup !== undefined) return registeredCleanup;
  const runtime = window as unknown as NativeSteamRuntimeWindow;
  const celebrations = milestoneWindow();
  function consoleHistory(provider: string, appId: number, projection: LocalLibraryProjection, observe = false) {
    const viewer = currentSteamViewer();
    const local = projection as LocalLibraryProjection & { titleId?: string; setId?: string; accountId?: string };
    if (provider === "psn" && viewer) {
      const binding = readPsnBinding(appId, viewer);
      const response = observe && livePsnProgress.get(projection.model);
      if (response) livePsnProgress.delete(projection.model);
      const verifiedBy = response && binding && response.account === binding.account && response.npwr === binding.npwr
        && response.service === binding.service ? provider : undefined;
      return { account: binding?.account, release: binding?.npwr, verifiedBy, origin: verifiedBy ? "live" as const : "refresh" as const };
    }
    if (provider === "xbox-network" && viewer) {
      const binding = readXboxNetworkBinding(appId, viewer);
      const response = observe && liveXboxNetworkProgress.get(projection.model);
      if (response) liveXboxNetworkProgress.delete(projection.model);
      const verifiedBy = response && binding && response.account === binding.account && response.id === binding.id
        && response.legacy === binding.legacy ? provider : undefined;
      return { account: binding?.account, release: binding?.id, verifiedBy, origin: verifiedBy ? "live" as const : "refresh" as const };
    }
    return { account: local.accountId, release: local.titleId ?? local.setId };
  }
  function raHistory(projection: NativeRetroAchievementsProjection) {
    return { account: readDeckyProviderConfigs().retroAchievements?.username.toLowerCase(),
      release: projection.raGameId, mode: projection.mode, platform: projection.platformId,
      developer: projection.developer, genre: projection.genre, publisher: projection.publisher,
      achievements: projection.achievements };
  }
  const milestones = shortcutMilestones(currentSteamViewer, id => runtime.appStore?.GetAppOverviewByAppID(id)?.display_name ?? "",
    (notice, current) => celebrations.unlock(() => {
      if (!current() || !milestoneEnabled(notice.milestone.kind)) return;
      void import("./decky-steam-achievement-toast").then(({ showSteamAchievement }) =>
        showSteamAchievement({
          appId: notice.appId, id: notice.id, title: notice.title, game: notice.game, art: notice.art,
          unlockedAt: notice.at, globalRate: notice.rate, milestone: notice.milestone,
          firstTotal: notice.first ? notice.total : undefined, total: notice.completed ? notice.total : undefined,
        }, current, false, true)).then(result => toolEvent("milestone", result ? "display-accepted" : "display-unavailable"))
        .catch(() => toolEvent("milestone", "failed"));
    }), Date.now, undefined, () => celebrations.unlock());
  const shortcutTime = createShortcutPlaytime({
    viewer: currentSteamViewer,
    isShortcut: id => isShortcutAppId(runtime, id),
    getPlaytime: id => runtime.SteamClient?.Apps?.GetPlaytime?.(id),
  });
  const patches: Patch[] = [];
  const attempts = new Map<number, { readonly mode: RetroAchievementsAchievementMode }>();
  const shortcutIdentities = new Map<number, string>();
  const models = new WeakMap<NativeRetroAchievementsProjection, NativeSteamAchievements>();
  const achievementQueries = createSteamAchievementQueryProjection();
  const localAchievementQueries = createSteamAchievementQueryProjection();
  const hiddenQueryOwners = new WeakMap<typeof localAchievementQueries, object>();
  let localViewer: string | undefined;
  let libraryQueryVisit: { readonly appId: number; published: boolean } | undefined;
  interface VerifiedRaSets {
    readonly sets: readonly NativeRaAchievementSet[];
    readonly complete: boolean;
  }
  let librarySets: {
    readonly base: NativeRetroAchievementsProjection;
    readonly viewer: string;
    readonly accountRevision: number;
    result?: VerifiedRaSets;
    publishedTo?: NonNullable<typeof libraryQueryVisit>;
  } | undefined;
  interface RunningLocalShortcut {
    readonly provider: LocalTrophyProvider;
    readonly opticalDisc: boolean;
  }
  interface RunningToastShortcut {
    readonly provider: EmulatorToastConsole;
    readonly opticalDisc: boolean;
  }
  interface RunningAchievements {
    readonly queries: ReturnType<typeof createSteamAchievementQueryProjection>;
    readonly ps2Optical?: boolean;
    milestoneTimer?: ReturnType<typeof setInterval>;
    request?: {
      readonly gameId: string | undefined;
      verifiedGameId?: string;
      refresh?: () => void;
      checkMilestones?: () => void;
      loading?: boolean;
      retryQueryPublication?: () => void;
    };
    local?: RunningLocalShortcut & {
      request?: { readonly viewer: string; readonly startedAt: number; pending: boolean };
      projection?: RunningLocalProjection;
    };
    projection?: NativeRetroAchievementsProjection;
    subsets?: VerifiedRaSets;
    viewer?: string;
    accountRevision?: number;
  }
  const runningAchievements = new Map<number, RunningAchievements>();
  const emulatorToasts = new Map<number, { shortcut: RunningToastShortcut; stop?: () => void }>();
  let toastMode = readDeckySettings().emulatorToastMode;
  const gameLifetimeStates = new Map<number, boolean>();
  const pendingRunningStarts = new Set<number>();
  let overlayDetailsPatched = false;
  let queryClient: ReturnType<typeof findAchievementQueryClient>;
  const releaseNativeNavigation = registerNativeAchievementNavigation({
    navigate: (route) => Navigation.Navigate(route),
    focus: (element) => requestDeckySteamGamepadFocusAfterMount(element, 6),
    readSchema: (appId, id) => {
      queryClient ??= findAchievementQueryClient();
      return queryClient === undefined ? undefined : readNativeAchievementSchemaTarget(queryClient, appId, id);
    },
  });
  const managedAppIds = new Set<number>();
  const unavailableAppIds = new Set<number>();
  const revisions = new Map<number, SteamObservableBox>();
  let activePage: ActivePage | undefined;
  let shortcutPlayBar: {
    appId: number;
    instance: SteamLibraryPageInstance;
    rendered?: NativeShortcutDetails | undefined;
    viewer?: string | undefined;
    fallback?: NativeShortcutDetails | undefined;
    steamDetails?: NativeShortcutDetails | undefined;
    observing?: boolean;
    unregister?: () => void;
    actionKey?: string;
    storeRevision?: string | undefined;
  } | undefined;
  let raLibraryConfigVisit: { appId: number; viewer: string; identity: string } | undefined;
  let preparedLocalList: {
    readonly appId: number;
    readonly viewer: string;
    readonly launchIdentity: string | undefined;
    readonly provider: VerifiedShortcutProvider;
    readonly load: PreparedLocalLoad;
  } | undefined;
  let localListReturn: {
    readonly appId: number;
    readonly viewer: string;
    readonly origin: string;
    readonly historyKey: string | undefined;
    readonly alreadyOnList: boolean;
    readonly restore: () => void;
    visited: boolean;
  } | undefined;
  const nativeHistory = (window as Window & { navigation?: EventTarget }).navigation;
  let observableFactory: SteamObservableFactory | undefined;
  let pagePatched = false;
  let detailsPatched = false;
  let personalPatched = false;
  let progressPatched = false;
  let libraryTabsPatched = false;
  let yourStuffActionsPatched = false;
  let queryYourStuffSummaryPatched = false;
  let nativeRaPinningPatched = false;
  const patchedAchievementPlayBars = new WeakSet<object>();
  let nativeSteamPlayBarPage: {
    readonly appId: number;
    readonly instance: SteamLibraryPageInstance;
    readonly hasAchievementSection: boolean;
  } | undefined;
  let steamCatalogVisit: { appId: number; viewer: string; stop: () => void } | undefined;
  let overlayPinningPatched = false;
  let overlayGuidesPatched = false;
  const nativeRaPinningListeners = new Set<() => void>();
  const subscribeNativeRaPinning = (listener: () => void) => {
    nativeRaPinningListeners.add(listener);
    return () => { nativeRaPinningListeners.delete(listener); };
  };
  let gameInfoSyncTimer: ReturnType<typeof setTimeout> | undefined;
  let gameInfoObservedDocument: Document | undefined;
  let gameInfoObserver: MutationObserver | undefined;
  let stopNativeAchievementClassifications: (() => void) | undefined;
  let stopNativeTrophyGrades: (() => void) | undefined;
  let stopNativeQueryAchievementActions: (() => void) | undefined;
  let routeRenderPatch: Patch | undefined;
  let routeRenderOwner: object | undefined;
  let disposed = false;

  function revisionFor(appId: number): SteamObservableBox | undefined {
    let revision = revisions.get(appId);
    if (revision !== undefined) return revision;
    observableFactory ??= findModuleExport((value: unknown) =>
      typeof value === "function"
      && typeof (value as unknown as SteamObservableFactory).box === "function"
      && typeof (value as unknown as SteamObservableFactory).map === "function",
    ) as SteamObservableFactory | undefined;
    revision = observableFactory?.box(0);
    if (revision !== undefined) revisions.set(appId, revision);
    return revision;
  }

  function notifyNativeAchievementRevision(appId: number): void {
    const revision = revisions.get(appId);
    if (revision !== undefined) revision.set(revision.get() + 1);
  }

  function notifyRevision(appId: number): void {
    notifyNativeAchievementRevision(appId);
    for (const listener of nativeRaPinningListeners) listener();
  }

  function notifyAllRevisions(): void {
    for (const revision of revisions.values()) revision.set(revision.get() + 1);
    for (const listener of nativeRaPinningListeners) listener();
  }

  function getProjection(appId: number): NativeRetroAchievementsProjection | undefined {
    if (disposed || !isShortcutAppId(runtime, appId)) return undefined;
    if (activePage?.appId === appId && (!activePage.verified || activePage.trophySource !== "retroachievements"
      || (activePage.raSteamViewer !== undefined && activePage.raSteamViewer !== currentSteamViewer()))) return undefined;
    const projection = readDeckyNativeRetroAchievementsProjection(String(appId), currentMode());
    return projection?.opticalDiscOwner !== undefined && projection.opticalDiscOwner !== currentSteamViewer()
      ? undefined : projection;
  }

  function resolveNativePinTarget(appId: number, row: NativeAchievementRow, running?: NativeRetroAchievementsProjection): NativeAchievementPinTarget | undefined {
    if (disposed || row.bAchieved) return undefined;
    const overview = runtime.appStore?.GetAppOverviewByAppID(appId);
    if (overview?.appid !== appId) return undefined;
    const configs = readDeckyProviderConfigs();
    if (isNativeSteamShortcutOverview(overview, appId)) {
      const account = configs.retroAchievements;
      const projection = running ?? getProjection(appId);
      if (!account?.hasApiKey || projection === undefined || !row.strID.startsWith("ra:")) return undefined;
      const achievementId = row.strID.slice(3);
      const sets = running !== undefined ? readRunningAchievementSets(projection)
        : isCurrentLibraryAchievementListPage(appId) ? readLibraryAchievementSets(projection) : undefined;
      for (const owner of [projection, ...(sets?.map(set => set.projection) ?? [])]) {
        const achievement = owner.achievements.find(candidate => candidate.achievementId === achievementId);
        if (achievement !== undefined && !isAchievementCompleteForPin(achievement, owner.mode)) {
          return { providerId: "retroachievements", accountId: account.username.toLowerCase(), gameId: owner.raGameId, achievementId, mode: owner.mode };
        }
      }
      return undefined;
    }
    const account = configs.steam;
    if (row.strID.startsWith("ra:") || !account?.hasApiKey || !/^\d{17}$/u.test(account.steamId64)) return undefined;
    // Native Steam rows describe the signed-in Steam user, while AC can be configured for another account.
    const accountId = runtime.friendStore?.currentUserSteamID?.GetAccountID?.();
    if (accountId !== Number(BigInt(account.steamId64) & 0xffffffffn)) return undefined;
    return { providerId: "steam", accountId: account.steamId64, gameId: String(appId), achievementId: row.strID, mode: "both" };
  }

  function readConsolePinScope(appId: number, viewer: string, source: LocalTrophyProvider | undefined,
    projection: { readonly titleId?: string; readonly setId?: string; readonly accountId?: string } | undefined): Omit<NativeAchievementPinTarget, "achievementId" | "mode"> | undefined {
    if (source === undefined || viewer !== currentSteamViewer()) return undefined;
    if (source === "gog") return projection?.accountId === undefined ? undefined : {
      providerId: source, accountId: `${viewer}:${projection.accountId}:${projection.titleId}`, gameId: String(appId),
    };
    if (source === "xbox-network") {
      const binding = readXboxNetworkBinding(appId, viewer);
      return binding === undefined ? undefined : {
        providerId: source, accountId: `${viewer}:${binding.account}:${binding.id}`, gameId: String(appId),
      };
    }
    const binding = source === "psn" ? readPsnBinding(appId, viewer) : undefined;
    if (source === "psn" && binding === undefined) return undefined;
    const identity = binding === undefined ? projection?.titleId ?? projection?.setId : `${binding.account}:${binding.npwr}:${binding.service}`;
    return identity === undefined ? undefined : { providerId: source, accountId: `${viewer}:${identity}`, gameId: String(appId) };
  }

  function localGlobalStatsSystem(
    appId: number, viewer: string, provider: LocalTrophyProvider, model: NativeSteamAchievements | undefined, forPins = false,
  ): string | null {
    if (!forPins && (!canReadEmulatorRates(viewer, provider) || model === undefined || !hasNativeGlobalStats(model))) return null;
    if (provider !== "psn" && provider !== "xbox-network") return provider;
    if (provider === "psn") {
      const binding = readPsnBinding(appId, viewer);
      if (binding === undefined) return null;
      const first = binding.platforms[0];
      const platform = binding.selectedPlatform ?? (binding.platforms.every(candidate => candidate === first) ? first : undefined);
      return "psn:" + (platform ?? "shared");
    }
    const binding = readXboxNetworkBinding(appId, viewer);
    if (binding === undefined) return null;
    const systems = getXboxNetworkTitleSystems(binding);
    return "xbox-network:" + (systems.length === 1 ? systems[0] : systems.slice().sort().join("+"));
  }

  function raGlobalStatsSystem(projection: NativeRetroAchievementsProjection | undefined,
    readSets: (base: NativeRetroAchievementsProjection) => readonly NativeRaAchievementSet[] | undefined, forPins = false): string | null | undefined {
    if (projection === undefined) return undefined;
    const available = forPins || hasNativeGlobalStats(modelForProjection(projection))
      || readSets(projection)?.some(set => hasNativeGlobalStats(set.model));
    if (!available) return null;
    const systemId = projection.platformId ?? findNativeRaConsoleTheme(projection)?.id;
    return "retroachievements:" + (systemId ?? projection.platformLabel ?? "other");
  }

  function isOwnNativeSteamGame(appId: number, viewer: string): boolean {
    if (disposed || currentSteamViewer() !== viewer) return false;
    const overview = runtime.appStore?.GetAppOverviewByAppID(appId);
    return overview?.appid === appId && overview.app_type === 1;
  }

  function subscribeSteamAchievementHeroArtwork(appId: number, onChange: (sources: readonly SteamAchievementHeroArtworkSource[]) => void): () => void {
    return watchSteamHero(runtime, appId, sources => {
      if (!disposed) onChange(sources);
    });
  }

  function discoverAchievementQueryClient() {
    if (disposed) return undefined;
    try {
      return queryClient ??= findAchievementQueryClient();
    } catch {
      return undefined;
    }
  }

  function readSteamAchievementHero(appId: number, viewer: string, surface: "library" | "overlay"): ReactElement {
    const client = discoverAchievementQueryClient();
    return createElement(NativeSteamGameAchievementStyle, {
      key: appId + ":" + viewer, appId, viewer, client, discoverClient: discoverAchievementQueryClient,
      subscribeArtwork: subscribeSteamAchievementHeroArtwork,
      surface, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function readOwnSteamAchievementQueries(appId: number, viewer: string) {
    return isOwnNativeSteamGame(appId, viewer) ? discoverAchievementQueryClient() : undefined;
  }

  function syncConsole(appId: number, viewer: string, provider: string, projection: LocalLibraryProjection, current: () => boolean) {
    const network = networkComparison(provider, appId, viewer, projection.model);
    if ((provider === "psn" || provider === "xbox-network") && !network) return;
    const valid = () => current() && currentSteamViewer() === viewer && (!network || network.sameTitle());
    const game = runtime.appStore?.GetAppOverviewByAppID(appId)?.display_name;
    if (network?.provider === "xbox-network") {
      syncComparison(viewer, game, valid, async () => {
        const { title, rows } = await network.completeXbox(new AbortController().signal, valid);
        return comparisonSet(provider, title, "standard", rows);
      });
      return;
    }
    if (projection.reportedTotal !== undefined && projection.reportedTotal !== projection.model.nTotal) return;
    const selection = projection.querySubsets?.length ? [undefined, 0, ...projection.querySubsets.map(s => s.id)] : [undefined];
    for (const id of selection) {
      syncComparison(viewer, game, valid, () => consoleComparisonSet(provider, projection, id, network?.psnBase));
    }
  }

  const steamReads = new Map<number, object>();
  function syncSteam(appId: number, viewer: string) {
    const request = {};
    steamReads.set(appId, request);
    const valid = () => !disposed && steamReads.get(appId) === request && isOwnNativeSteamGame(appId, viewer);
    const game = runtime.appStore?.GetAppOverviewByAppID(appId)?.display_name;
    syncComparison(viewer,game,valid,()=>readSteamComparisonSet(appId,valid));
  }

  async function readSteamComparisonSet(appId:number, valid:()=>boolean) {
    const apps = (globalThis as { SteamClient?: { Apps?: {
      GetMyAchievementsForApp?(id: string): Promise<Parameters<typeof steamRows>[0]>;
    } } }).SteamClient?.Apps;
    const own = await apps?.GetMyAchievementsForApp?.(String(appId));
    if (!own || !valid()) throw Error("Steam progress unavailable");
    const client = discoverAchievementQueryClient();
    const schema = client && readNativeSteamAchievementSchema(client, appId);
    const rows = steamRows(own, schema);
    verifySteamSet(schema, undefined, rows);
    const set = comparisonSet("steam", String(appId), "standard", rows);
    const groups = (schema as { groups?: { id: number; archived?: boolean; developeronly?: boolean }[] } | undefined)?.groups;
    if (groups?.length && groups.length > 1) {
      set.alternatives = groups.flatMap(group => {
        if (group.archived || group.developeronly) return [];
        try {
          const subset = steamRows(own, schema, group.id);
          verifySteamSet(schema, group.id, subset);
          return [comparisonSet("steam", String(appId), "standard", subset)];
        } catch { return []; }
      });
    }
    return set;
  }

  const stopShowcaseLoader = registerShowcaseLoader(async (viewer,appId,sourceHint,key,total) => {
    const provider = sourceHint !== "auto" ? sourceHint :
      isOwnNativeSteamGame(appId,viewer) ? "steam" : readLocalLibraryShortcut(appId)?.trophySource ?? "retroachievements";
    const current = () => !disposed && currentSteamViewer() === viewer;
    if (!current()) return;
    if (provider === "steam" && isOwnNativeSteamGame(appId,viewer)) {
      const set = await readSteamComparisonSet(appId, () => current() && isOwnNativeSteamGame(appId,viewer));
      if (key === undefined) return set;
      return [set,...set.alternatives ?? []].find(item => item.key === key && item.total === total);
    }
    if (provider === "retroachievements") {
      const mode=currentMode();
      const projection=await loadDeckyNativeRetroAchievementsProjection(String(appId),mode);
      if (projection?.status!=="ready" || !current() || currentMode()!==mode) return;
      const match = (set:ReturnType<typeof retroComparisonSet>) =>
        [set,...set.alternatives ?? []].find(item=>item.key===key && item.total===total);
      const primary = retroComparisonSet([projection],mode);
      if (key === undefined) return primary;
      const base = match(primary);
      if (base) return base;
      const verified = await loadVerifiedRaAchievementSets(projection, () => current() && currentMode()===mode);
      if (verified?.complete && verified.sets.length && current()) {
        return match(retroComparisonSet([projection,...verified.sets.map(item=>item.projection)],mode));
      }
      return;
    }
    if (!Object.hasOwn(localTrophyProviders,provider)) return;
    const source = provider as LocalTrophyProvider;
    const shortcut = readLocalLibraryShortcut(appId);
    if (!isShortcutAppId(runtime,appId) || (shortcut?.trophySource && shortcut.trophySource!==source)) return;
    const projection = await (source==="rpcs3" && shortcut?.opticalDisc
      ? loadDeckyRpcs3NativeProjection(appId,viewer,true,true)
      : localTrophyProviders[source].loadRunning(appId,viewer));
    if (!current() || !projection || typeof projection !== "object" || !("model" in projection)) return;
    const data:LocalLibraryProjection = projection;
    const network=networkComparison(source,appId,viewer,data.model);
    if (source==="xbox-network") {
      if (network?.provider!=="xbox-network") return;
      const {title, rows}=await network.completeXbox(new AbortController().signal,current);
      const set=comparisonSet(source,title,"standard",rows);
      return current() && (key === undefined || (set.key===key && set.total===total)) ? set : undefined;
    }
    if (source==="psn" && (!network || !network.sameTitle())) return;
    for (const selection of [undefined,0,...(data.querySubsets?.map(item=>item.id) ?? [])]) {
      try {
        const set=consoleComparisonSet(source,data,selection,network?.psnBase);
        if (key === undefined || (set.key===key && set.total===total)) return set;
      } catch { /* Older and partial provider sets can be skipped. */ }
    }
  });

  function syncSteamCatalogVisit(): void {
    const root = nativeSteamPlayBarPage?.appId;
    const appId = root !== undefined && isCurrentLibraryRootPage(root) ? root : currentLibraryAchievementListAppId();
    const viewer = currentSteamViewer();
    const previous = steamCatalogVisit;
    if (previous?.appId === appId && previous?.viewer === viewer) return;
    previous?.stop();
    steamCatalogVisit = undefined;
    if (appId === undefined || viewer === undefined || !isOwnNativeSteamGame(appId, viewer)) return;

    syncSteam(appId, viewer);
    const current = () => isOwnNativeSteamGame(appId, viewer)
      && (isCurrentLibraryRootPage(appId) || isCurrentLibraryAchievementListPage(appId));
    let stopDiscovery: (() => void) | undefined;
    let unsubscribe: (() => void) | undefined;
    steamCatalogVisit = { appId, viewer, stop: () => { stopDiscovery?.(); unsubscribe?.(); } };
    const observe = (client: NativeSteamAchievementProgressSource) => {
      if (!current()) return;
      const read = () => {
        if (current()) contributeCloudCatalog(cloudSteamSchemaCatalog(appId, readNativeSteamAchievementSchema(client, appId)));
      };
      unsubscribe = client.getQueryCache().subscribe(({ query, type }) => {
        const key = query?.queryKey;
        if (type === "updated" && key?.[0] === "achievements" && key[1] === appId && key.length === 3
          && (key[2] === "schema" || key[2] === "schema_v2")) read();
      });
      read();
    };
    const client = discoverAchievementQueryClient();
    if (client) observe(client);
    else stopDiscovery = observeLateNativeSteamAchievementQueryClient(discoverAchievementQueryClient, observe);
  }

  function installNativeRaPinning(): void {
    if (nativeRaPinningPatched) return;
    try {
      const patch = installNativeRaAchievementPinning({
        isShortcut: (appId) => !disposed && isShortcutAppId(runtime, appId),
        shortcutTime,
        themedRaToolbar: {
          read: (appId, viewer) => readThemedRaPlatform(readOwnRaProjection(appId, viewer)),
          readTheme: readThemedRaToolbarPreference,
          subscribe: subscribeThemedRaToolbarPreferences,
        },
        readSteamQueries: readOwnSteamAchievementQueries,
        readAccountRevision: () => getDeckyAccountRevision("retroachievements"),
        readPreparedLocalList: (appId, viewer) => isCurrentLocalAchievementList(appId, viewer)
          ? activePage?.preparedQueries : undefined,
        readGlobalStatsSystem: (appId, viewer, forPins) => {
          if (isOwnNativeSteamGame(appId, viewer)) return "steam";
          if (isCurrentLocalAchievementList(appId, viewer) && activePage !== undefined && activePage.trophySource !== "retroachievements") {
            return localGlobalStatsSystem(appId, viewer, activePage.trophySource, readLocalLibraryModel(activePage), forPins);
          }
          return raGlobalStatsSystem(readOwnRaProjection(appId, viewer), readLibraryAchievementSets, forPins);
        },
        watchConsoleToolbar: (appId, viewer) => isCurrentOwnShortcutAchievementList(appId, viewer)
          && (activePage?.appId !== appId || activePage.trophySource === "retroachievements" || activePage.trophySource === "psn" || activePage.trophySource === "xbox-network"),
        consoleStyles: [
          { appliesTo: canShowXeniaListScore, render: renderXeniaBladesToggle },
          { appliesTo: canShowXboxNetworkStyle, render: renderXboxNetworkStyleToggle },
          { appliesTo: (appId, viewer) => activePage?.trophySource === "gog" && isCurrentLocalAchievementList(appId, viewer),
            render: renderGogStyleToggle },
          { appliesTo: canShowRpcs3TrophyBanner, render: renderRpcs3StyleToggle },
          { appliesTo: canShowShadPs4TrophyBanner, render: renderShadPs4StyleToggle },
          ...Object.entries(psnStyleToggles).map(([platform, render]) => ({
            appliesTo: (appId: number, viewer: string) => activePage?.trophySource === "psn"
              && isCurrentLocalAchievementList(appId, viewer) && readPsnLibrary(appId) !== undefined
              && readPsnTrophyStyle(readPsnBinding(appId, viewer)) === platform,
            render,
          })),
          ...raThemes.map(({ matches, render }) => ({
            appliesTo: (appId: number, viewer: string) => {
              const projection = readOwnRaProjection(appId, viewer);
              return projection !== undefined && matches(projection);
            },
            render,
          })),
        ],
        readProjection: (appId, viewer) => activePage?.appId === appId && activePage.verified
          && isCurrentLibraryAchievementListPage(appId)
          && runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.() === viewer
          ? getProjection(appId) : undefined,
        readConsoleModel: (appId, viewer) => isCurrentLocalAchievementList(appId, viewer) && activePage !== undefined
          ? readLocalLibraryModel(activePage) : undefined,
        readComparisonProjection: (appId, viewer) => isCurrentLocalAchievementList(appId, viewer) && activePage !== undefined
          ? readLocalLibraryProjection(activePage) : undefined,
        readConsoleScope: (appId, viewer) => {
          const source = activePage?.trophySource;
          return source !== undefined && source !== "retroachievements" && isCurrentLocalAchievementList(appId, viewer)
            ? readConsolePinScope(appId, viewer, source, source === "psn" ? undefined : localTrophyProviders[source].read(appId)) : undefined;
        },
        resolveTarget: resolveNativePinTarget,
        readSubsets: readLibraryAchievementSets,
        onOpen: loadLibraryAchievementSets,
        subscribe: subscribeNativeRaPinning,
      }, readLibraryHero, (appId, viewer) => isCurrentOwnShortcutAchievementList(appId, viewer)
        ? createElement(LocalHiddenAchievements, {
            key: `ac-hidden:${appId}:${viewer}`,
            appId, viewer,
          }) : isOwnNativeSteamGame(appId, viewer) ? renderSteamAchievementStyleToggle(renderNativeAchievementToggle) : undefined);
      function readLibraryHero(appId: number, viewer: string): ReactElement | undefined {
        if (isOwnNativeSteamGame(appId, viewer)) return readSteamAchievementHero(appId, viewer, "library");
        const page = findOrInitializeLocalLibraryList(appId, viewer);
        if (page !== undefined) syncLocalLibrary(page);
        else initializeRaLibraryList(appId, viewer);
        if (canShowXeniaListScore(appId, viewer)) return createElement(XeniaMyAchievementsGamerscore, { appId, viewer });
        const summary = canShowRpcs3TrophyBanner(appId, viewer) ? Rpcs3MyAchievementsSummary
          : canShowShadPs4TrophyBanner(appId, viewer) ? ShadPs4MyAchievementsSummary : undefined;
        if (summary !== undefined) return createElement(Fragment, null,
          createElement(LocalListTrophyGradeAnchor, { appId, viewer }),
          createElement(summary, { appId, viewer }));
        if (activePage?.trophySource === "psn" && isCurrentLocalAchievementList(appId, viewer)) {
          return createElement(PsnMyAchievementsSummary, { appId, viewer });
        }
        if (canShowXboxNetworkStyle(appId, viewer)) {
          return createElement(XboxNetworkMyAchievementsSummary, { appId, viewer });
        }
        if (activePage?.trophySource === "gog" && isCurrentLocalAchievementList(appId, viewer)) {
          return createElement(GogMyAchievementsStatus, { appId, viewer });
        }
        if (isCurrentOwnShortcutAchievementList(appId, viewer)) return createElement(RaConsoleMyAchievementsSummary, { appId, viewer });
        return undefined;
      }
      if (patch !== undefined) {
        patches.push(patch);
        nativeRaPinningPatched = true;
      }
    } catch {
      // Leave Steam's original panel intact if the optional route integration is unavailable.
    }
  }

  function canShowPlayBarAchievements(appId: number): boolean {
    if (disposed || !isCurrentLibraryRootPage(appId)) return false;
    if (nativeSteamPlayBarPage?.appId === appId) {
      return nativeSteamPlayBarPage.hasAchievementSection
        || runtime.appAchievementProgressCache?.BGameHasAchievements?.(appId) === true;
    }
    const page = activePage;
    if (page?.appId !== appId) return false;
    if (page.trophySource !== "retroachievements") return (readLocalLibraryModel(page)?.nTotal ?? 0) > 0;
    return page.verified && (getModel(appId)?.nTotal ?? 0) > 0;
  }

  function canShowPlayBarDiscMatch(appId: number): boolean {
    return !disposed && activePage?.appId === appId && activePage.opticalDisc && isCurrentLibraryRootPage(appId);
  }

  function readPlayBarPsnMatch(appId: number): PsnShortcut | undefined {
    return readPlayBarNetworkMatch(appId, "psn");
  }

  function readPlayBarXboxMatch(appId: number): XboxNetworkShortcut | undefined {
    return readPlayBarNetworkMatch(appId, "xbox-network");
  }

  function readPlayBarNetworkMatch(appId: number, provider: "psn" | "xbox-network"): PsnShortcut | undefined {
    const page = activePage?.appId === appId ? activePage : undefined;
    const visit = shortcutPlayBar?.appId === appId ? shortcutPlayBar : undefined;
    if (disposed || !isCurrentLibraryRootPage(appId)) return undefined;
    const psn = provider === "psn";
    const trace = (outcome: string, details?: NativeShortcutDetails) => {
      if (!psn) return;
      if (page === undefined && visit === undefined && !isShortcutAppId(runtime, appId)) return;
      const flags = (details?.strShortcutExe ? 1 : 0) | (details?.strShortcutLaunchOptions ? 2 : 0)
        | (details?.strShortcutStartDir ? 4 : 0);
      tracePsnNativeDiagnostic("shortcut", outcome, { appId, surface: "play-bar", flags }, true);
    };
    if (page === undefined && visit === undefined) { trace("no-page"); return undefined; }
    if (page?.opticalDisc) { trace("optical-disc"); return undefined; }
    if ((page !== undefined && page.trophySource !== provider && page.trophySource !== "retroachievements")
      || getProjection(appId) !== undefined) { trace("excluded-source"); return undefined; }
    const details = readPlayBarShortcutDetails(appId, visit?.rendered ?? page?.shortcutDetails, psn ? visit?.storeRevision : undefined) ?? {};
    if (isDeckyOpticalDiscShortcut(details)) { trace("optical-disc", details); return undefined; }
    const shortcut = readPsnShortcutContext(details);
    if (shortcut?.appId !== appId) { trace("no-shortcut-context", details); return undefined; }
    const psnBinding = readPsnBinding(appId, shortcut.viewer);
    const xboxBinding = readXboxNetworkBinding(appId, shortcut.viewer);
    if (psn ? psnBinding !== undefined : xboxBinding !== undefined) { trace("existing-link", details); return shortcut; }
    if (psnBinding !== undefined || xboxBinding !== undefined
      || (!psn && readXboxNetworkAccount(shortcut.viewer) === undefined)) { trace("conflicting-link", details); return undefined; }

    const match = matchDeckyNetworkShortcut(details, shortcut.title);
    if (match !== undefined) {
      trace(match.provider === provider ? "recognized-launch" : "other-provider", details);
      return match.provider === provider ? { ...shortcut, title: match.title } : undefined;
    }
    const steamDetails = visit?.viewer === shortcut.viewer ? visit?.steamDetails : undefined;
    if (steamDetails !== undefined) {
      if (isDeckyOpticalDiscShortcut(steamDetails) || matchLocalTrophyProvider(steamDetails) !== undefined) {
        trace("excluded-source", steamDetails);
        return undefined;
      }
      const steamMatch = matchDeckyNetworkShortcut(steamDetails, shortcut.title);
      if (steamMatch !== undefined) {
        trace(steamMatch.provider === provider ? "recognized-steam-details" : "other-provider", steamDetails);
        return steamMatch.provider === provider ? { ...shortcut, title: steamMatch.title } : undefined;
      }
    }
    // The local shortcut record can contain launch options omitted by Steam's app-details reply.
    // Trust it only for this visit, viewer, and target.
    const fallback = provider === "psn" && visit?.viewer === shortcut.viewer ? visit?.fallback : undefined;
    if (fallback === undefined) {
      trace(details.strShortcutExe && details.strShortcutLaunchOptions && details.strShortcutStartDir
        ? "unrecognized-launch" : "needs-launch-metadata", details);
      return undefined;
    }
    if (!compatibleShortcutTarget(details, fallback)
      || (details.strShortcutLaunchOptions && details.strShortcutLaunchOptions !== fallback.strShortcutLaunchOptions)
      || (details.strShortcutStartDir && details.strShortcutStartDir !== fallback.strShortcutStartDir)
      || isDeckyOpticalDiscShortcut(fallback) || matchLocalTrophyProvider(fallback) !== undefined) {
      trace("local-record-mismatch", details);
      return undefined;
    }
    const verified = matchDeckyNetworkShortcut(fallback, shortcut.title);
    trace(verified?.provider === provider ? "recognized-local-record" : "unrecognized-launch", fallback);
    return verified?.provider === provider ? { ...shortcut, title: verified.title } : undefined;
  }

  function compatibleShortcutTarget(details: NativeShortcutDetails | undefined, stored: NativeShortcutDetails): boolean {
    const target = (value: string | undefined) => value?.trim().replace(/^["']|["']$/gu, "");
    const renderedTarget = target(details?.strShortcutExe);
    const storedTarget = target(stored.strShortcutExe);
    return !renderedTarget || !storedTarget || renderedTarget === storedTarget;
  }

  function readPlayBarShortcutDetails(appId: number, rendered?: NativeShortcutDetails, storeRevision?: string): NativeShortcutDetails | undefined {
    const current = rendered?.unAppID === appId || rendered?.unAppID === undefined ? rendered : undefined;
    const stored = runtime.appDetailsStore?.GetAppDetails?.(appId) as NativeShortcutDetails | undefined;
    if (stored?.unAppID !== appId || !compatibleShortcutTarget(current, stored)) return current;
    const exe = current?.strShortcutExe || stored.strShortcutExe;
    // A verified PSN visit may use newer Steam data that arrived after a blank rendering.
    // An ordinary blank edit continues to take precedence over a stale store entry.
    const storeUpdated = storeRevision !== undefined && nativeShortcutLaunchIdentity(stored) === storeRevision;
    const options = (storeUpdated ? current?.strShortcutLaunchOptions?.trim() || undefined
      : current?.strShortcutLaunchOptions) ?? stored.strShortcutLaunchOptions;
    const startDir = (storeUpdated ? current?.strShortcutStartDir?.trim() || undefined
      : current?.strShortcutStartDir) ?? stored.strShortcutStartDir;
    return {
      unAppID: appId,
      ...(exe !== undefined ? { strShortcutExe: exe } : {}),
      ...(options !== undefined ? { strShortcutLaunchOptions: options } : {}),
      ...(startDir !== undefined ? { strShortcutStartDir: startDir } : {}),
    };
  }

  function observeShortcutPlayBar(visit: NonNullable<typeof shortcutPlayBar>): void {
    const appId = visit.appId;
    const viewer = currentSteamViewer();
    if (visit.observing && visit.viewer === viewer) return;
    visit.unregister?.();
    visit.fallback = undefined;
    visit.steamDetails = undefined;
    visit.observing = true;
    visit.viewer = viewer;
    const actionKey = () => JSON.stringify([readPlayBarPsnMatch(appId)?.title, readPlayBarXboxMatch(appId)?.title]);
    visit.actionKey = actionKey();
    const isCurrent = () => !disposed && shortcutPlayBar === visit && currentSteamViewer() === viewer
      && isCurrentLibraryRootPage(appId);
    const update = () => {
      if (!isCurrent()) return;
      const key = actionKey();
      if (key === visit.actionKey) return;
      visit.actionKey = key;
      scheduleGameInfoSync();
      queueMicrotask(() => { if (isCurrent()) visit.instance.forceUpdate?.(); });
    };
    const storeIdentity = () => {
      const stored = runtime.appDetailsStore?.GetAppDetails?.(appId) as NativeShortcutDetails | undefined;
      return stored?.unAppID === appId ? nativeShortcutLaunchIdentity(stored) : undefined;
    };
    visit.storeRevision = undefined;
    let lastStoreIdentity = storeIdentity();
    const unsubscribers: (() => void)[] = [];
    visit.unregister = () => { for (const unsubscribe of unsubscribers) unsubscribe(); };
    try {
      const subscription = runtime.appDetailsStore?.RegisterForAppData?.(appId, () => {
        if (!isCurrent()) return;
        const revision = storeIdentity();
        if (revision !== lastStoreIdentity) visit.storeRevision = revision;
        lastStoreIdentity = revision;
        update();
      });
      if (subscription !== undefined) unsubscribers.push(() => subscription.unregister());
    } catch { /* Older clients may omit the app-data subscription. */ }
    if (viewer === undefined || readPlayBarPsnMatch(appId) !== undefined || readPlayBarXboxMatch(appId) !== undefined) return;
    const details = readPlayBarShortcutDetails(appId, visit.rendered);
    if (isDeckyOpticalDiscShortcut(details ?? {}) || matchLocalTrophyProvider(details) !== undefined) return;
    try {
      // Asobi uses Steam shortcuts. Steam can deliver their launch data directly
      // before its library-page store catches up, including edits made in Gaming Mode.
      const subscription = runtime.SteamClient?.Apps?.RegisterForAppDetails?.(appId, live => {
        if (!isCurrent() || live?.unAppID !== appId) return;
        const launchOptions = live.strShortcutLaunchOptions || live.strLaunchOptions;
        if (!live.strShortcutExe && !launchOptions && !live.strShortcutStartDir) return;
        visit.steamDetails = {
          unAppID: appId,
          ...(live.strShortcutExe ? { strShortcutExe: live.strShortcutExe } : {}),
          ...(launchOptions ? { strShortcutLaunchOptions: launchOptions } : {}),
          ...(live.strShortcutStartDir ? { strShortcutStartDir: live.strShortcutStartDir } : {}),
        };
        const flags = (live.strShortcutExe ? 1 : 0) | (launchOptions ? 2 : 0) | (live.strShortcutStartDir ? 4 : 0);
        tracePsnNativeDiagnostic("shortcut", "steam-details-loaded", { appId, surface: "play-bar", flags }, true);
        update();
      });
      if (subscription !== undefined) unsubscribers.push(() => subscription.unregister());
    } catch { /* The local shortcut record can still provide launch data. */ }
    if (readPlayBarPsnMatch(appId) !== undefined || readPlayBarXboxMatch(appId) !== undefined) return;
    void loadDeckySteamShortcutMetadata(String(appId)).then(metadata => {
      if (!isCurrent()) return;
      if (metadata?.appId !== String(appId) || metadata.opticalDisc !== undefined) {
        tracePsnNativeDiagnostic("shortcut", "metadata-unavailable", { appId, surface: "play-bar" }, true);
        return;
      }
      visit.fallback = { unAppID: appId, strShortcutExe: metadata.exe ?? "",
        strShortcutStartDir: metadata.startDir ?? "", strShortcutLaunchOptions: metadata.launchOptions ?? "",
        ...(metadata.tags === undefined ? {} : { tags: metadata.tags }) };
      const flags = (metadata.exe ? 1 : 0) | (metadata.launchOptions ? 2 : 0) | (metadata.startDir ? 4 : 0);
      tracePsnNativeDiagnostic("shortcut", "metadata-loaded", { appId, surface: "play-bar", flags }, true);
      update();
    }).catch(() => {
      if (isCurrent()) tracePsnNativeDiagnostic("shortcut", "metadata-unavailable", { appId, surface: "play-bar" }, true);
    });
  }

  function clearShortcutPlayBar(): void {
    const visit = shortcutPlayBar;
    shortcutPlayBar = undefined;
    visit?.unregister?.();
  }

  function installAchievementPlayBar(page: { appId: number; instance?: SteamLibraryPageInstance }): boolean {
    if (!isCurrentLibraryRootPage(page.appId)) return false;
    try {
      const alreadyPatched = (candidate: unknown) => typeof candidate === "object" && candidate !== null
        && patchedAchievementPlayBars.has(candidate);
      const mounted = findSteamFiber(page.instance?._reactInternals?.child, fiber =>
        alreadyPatched(fiber.type) || isNativeRaPlayBarRenderer(fiber.type))?.type;
      const renderer = mounted ?? findNativeLibraryBinding(isNativeRaPlayBarRenderer);
      if (alreadyPatched(renderer) || !isNativeRaPlayBarRenderer(renderer)) return false;
      const patch = installNativeRaPlayBarAchievementAction(renderer, canShowPlayBarAchievements, canShowPlayBarDiscMatch,
        readPlayBarPsnMatch, readPlayBarXboxMatch,
        appId => {
          if (disposed || activePage?.appId !== appId || !isCurrentLibraryRootPage(appId)) return undefined;
          const source = activePage.trophySource;
          return hasEmulatorSetupNotice(source) ? emulatorSetupNotices[source](appId) : undefined;
        });
      if (patch !== undefined) {
        patches.push(patch);
        patchedAchievementPlayBars.add(renderer);
        return true;
      }
    } catch {
      // Keep Steam's own play bar if its internal renderer is unavailable.
    }
    return false;
  }

  function installNativeOverlayPinning(): void {
    if (overlayPinningPatched) return;
    try {
      const patch = installNativeRaOverlayAchievementPinning({
        isShortcut: (appId) => !disposed && runningAchievements.has(appId),
        shortcutTime,
        themedRaToolbar: {
          read: (appId, viewer) => viewer === currentSteamViewer() ? readThemedRaPlatform(readRunningProjection(appId)) : undefined,
          readTheme: readThemedRaToolbarPreference,
          subscribe: subscribeThemedRaToolbarPreferences,
        },
        readSteamQueries: readOwnSteamAchievementQueries,
        readAccountRevision: () => getDeckyAccountRevision("retroachievements"),
        readGlobalStatsSystem: (appId, viewer, forPins) => {
          if (isOwnNativeSteamGame(appId, viewer)) return "steam";
          if (disposed || viewer !== currentSteamViewer()) return undefined;
          const session = runningAchievements.get(appId);
          if (session === undefined) return undefined;
          return session.local === undefined
            ? raGlobalStatsSystem(readRunningProjection(appId), readRunningAchievementSets, forPins)
            : localGlobalStatsSystem(appId, viewer, session.local.provider, readRunningLocalModel(session), forPins);
        },
        onOpen: (base, viewer) => {
          const appId = toAppId(base.appId);
          if (appId === undefined || viewer !== currentSteamViewer() || disposed) return;
          const session = runningAchievements.get(appId);
          if (session?.projection === base) refreshRunningAchievements(appId, session, true);
        },
        readProjection: (appId, viewer) => viewer === runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.()
          ? readRunningProjection(appId) : undefined,
        readConsoleModel: (appId, viewer) => {
          const session = runningAchievements.get(appId);
          return session !== undefined && viewer === currentSteamViewer() ? readRunningLocalModel(session) : undefined;
        },
        readComparisonProjection: (appId, viewer) => {
          const session = runningAchievements.get(appId);
          return session !== undefined && viewer === currentSteamViewer() ? readRunningLocalProjection(session) : undefined;
        },
        readConsoleScope: (appId, viewer) => {
          const session = runningAchievements.get(appId);
          const projection = session === undefined ? undefined : readRunningLocalProjection(session);
          const identity = projection !== undefined && ("titleId" in projection || "setId" in projection) ? projection : undefined;
          return readConsolePinScope(appId, viewer, session?.local?.provider, identity);
        },
        resolveTarget: (appId, row) => {
          const projection = readRunningProjection(appId);
          return resolveNativePinTarget(appId, row, projection);
        },
        readSubsets: readRunningAchievementSets,
        subscribe: subscribeNativeRaPinning,
      }, (appId, viewer) => {
        const title = runtime.appStore?.GetAppOverviewByAppID(appId)?.display_name?.trim() ?? "";
        const anchor = createElement("span", { [NATIVE_OVERLAY_ACHIEVEMENT_ANCHOR]: title, hidden: true });
        if (isOwnNativeSteamGame(appId, viewer)) {
          return createElement(Fragment, { key: `${appId}:${viewer}` }, anchor, readSteamAchievementHero(appId, viewer, "overlay"));
        }
        const session = runningAchievements.get(appId);
        if (disposed || currentSteamViewer() !== viewer || session === undefined) return undefined;
        session.request?.retryQueryPublication?.();
        return createElement(Fragment, { key: `${appId}:${viewer}` }, anchor,
          createElement(RunningOverlayAchievementSummary, { appId, viewer }));
      }, (appId, viewer) => {
        if (isOwnNativeSteamGame(appId, viewer)) return renderSteamAchievementStyleToggle(renderNativeAchievementToggle);
        const session = runningAchievements.get(appId);
        if (disposed || currentSteamViewer() !== viewer || session === undefined) return undefined;
        const style = createElement(RunningOverlayConsoleStyleControl, { appId, viewer });
        if (session.local === undefined) return style;
        const hidden = createElement(LocalHiddenAchievements, {
          key: `ac-hidden:${appId}:${viewer}`,
          appId, viewer, overlay: true,
        });
        if (session.local.provider === "gog") {
          return createElement(Fragment, { key: `ac-gog-toolbar:${appId}:${viewer}` }, createElement(GogOverlayStyleToggle), hidden);
        }
        return createElement(Fragment, { key: `ac-overlay-toolbar:${appId}:${viewer}` }, style, hidden);
      });
      if (patch !== undefined) {
        patches.push(patch);
        overlayPinningPatched = true;
      }
    } catch {
      // Steam can still show its native achievement list if this layout is unavailable.
    }
  }

  function installNativeOverlayGuides(): void {
    if (overlayGuidesPatched) return;
    try {
      const patch = installNativeRaOverlayGuides({
        readProjection: (appId) => disposed ? undefined : readRunningProjection(appId),
        subscribe: subscribeNativeRaPinning,
      });
      if (patch !== undefined) {
        patches.push(patch);
        overlayGuidesPatched = true;
      }
    } catch {
      // A changed menu must never stop Steam's original running-game controls.
    }
  }

  const enhanceMyAchievements = createNativeMyAchievementsEnhancer(resolveNativePinTarget);

  function RunningOverlayConsoleStyleControl({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const read = () => {
      const session = runningAchievements.get(appId);
      if (disposed || currentSteamViewer() !== viewer || session === undefined) return undefined;
      if (session.local === undefined) {
        const projection = readRunningProjection(appId);
        return projection === undefined ? undefined : findNativeRaConsoleTheme(projection)?.render;
      }
      if (session.local.provider === "xbox-network") {
        return readXboxNetworkBinding(appId, viewer) === undefined ? undefined : renderXboxNetworkStyleToggle;
      }
      const projection = readRunningLocalProjection(session);
      if (projection === undefined) return undefined;
      if (session.local.provider === "xenia") return renderXeniaBladesToggle;
      if (session.local.provider === "rpcs3") return renderRpcs3StyleToggle;
      if (session.local.provider === "shadps4") return renderShadPs4StyleToggle;
      if (session.local.provider === "psn") {
        const platform = readPsnTrophyStyle(readPsnBinding(appId, viewer));
        return platform === undefined ? undefined : psnStyleToggles[platform];
      }
      return undefined;
    };
    const render = useSyncExternalStore(subscribeNativeRaPinning, read, read);
    if (render === renderXboxNetworkStyleToggle) return createElement(XboxNetworkOverlayStyleToggle);
    return render?.(renderNativeAchievementToggle) ?? null;
  }

  function RunningOverlayAchievementSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const provider = runningAchievements.get(appId)?.local?.provider;
    const isPsn = provider === "psn";
    useEffect(() => {
      if (provider === undefined || (!isNetworkAchievementProvider(provider) && provider !== "gog")) return;
      const refresh = () => {
        const session = runningAchievements.get(appId);
        if (disposed || currentSteamViewer() !== viewer || session?.local?.provider !== provider
          || (provider === "gog" && window.document?.visibilityState === "hidden")) return;
        if (session.local.request?.pending === false) delete session.local.request;
        refreshRunningLocal(appId, session, true);
      };
      refresh();
      const timer = setInterval(refresh, provider === "gog" ? gogReadIntervalMs : networkAchievementRefreshInterval(provider));
      return () => clearInterval(timer);
    }, [appId, viewer, provider]);
    const readProjection = () => {
      if (disposed || currentSteamViewer() !== viewer) return undefined;
      const session = runningAchievements.get(appId);
      if (session === undefined) return undefined;
      return session.local === undefined ? readRunningProjection(appId) : readRunningLocalProjection(session);
    };
    const projection = useSyncExternalStore(subscribeNativeRaPinning, readProjection, readProjection);
    const raGameId = projection && !("model" in projection) ? projection.raGameId : undefined;
    useEffect(() => {
      if (provider !== undefined) return;
      const refresh = () => {
        if (disposed || currentSteamViewer() !== viewer || window.document?.visibilityState === "hidden") return;
        const session = runningAchievements.get(appId);
        if (session && !session.local) refreshRunningAchievements(appId, session, true);
      };
      refresh();
      const timer = setInterval(refresh, 30_000);
      return () => clearInterval(timer);
    }, [appId, viewer, provider, raGameId]);
    const readSets = () => projection === undefined || "model" in projection ? undefined : readRunningAchievementSetResult(projection);
    const subsetResult = useSyncExternalStore(subscribeNativeRaPinning, readSets, readSets);
    const psnRowsAnchor = useRef<HTMLSpanElement>(null);
    const psnSurface = useRef<{ model: NativeSteamAchievements; isList: true; isPs5: boolean }>();
    psnSurface.current = isPsn && projection !== undefined && "model" in projection
      ? { model: projection.model, isList: true, isPs5: "isPs5" in projection && projection.isPs5 } : undefined;
    const showPsnRows = psnSurface.current !== undefined;
    useLayoutEffect(() => {
      const anchor = psnRowsAnchor.current;
      if (!showPsnRows || anchor === null) return;
      const layout = readNativeOverlayAchievementLayout(anchor);
      if (layout === undefined) return;
      return observeNativeTrophyGrades(anchor.ownerDocument, () => psnSurface.current, layout.pane, subscribeNativeRaPinning);
    }, [showPsnRows]);
    const steamDetails = projection === undefined ? undefined : readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime);
    if (showPsnRows && projection !== undefined && "model" in projection) {
      const platform = readPsnTrophyStyle(readPsnBinding(appId, viewer));
      return createElement(Fragment, null,
        createElement("span", { ref: psnRowsAnchor, hidden: true }),
        platform === undefined ? null : createElement(PlayStationTrophyBanner, {
          platform, projection, surface: "overlay", decorateOverlayTrophies: false, preserveHeaderActions: true,
          ...(steamDetails === undefined ? {} : { steamDetails }),
        }));
    }
    if (provider === "gog") return projection !== undefined && "model" in projection
      ? createElement(GogAchievementsStyle, { model: projection.model, surface: "overlay", steamDetails }) : renderGogSyncHint();
    if (projection === undefined) return null;
    if ("provider" in projection) {
      return createElement(XboxNetworkAchievementsStyle, {
        projection, surface: "overlay", steamDetails,
        standardSummary: projection.gamerscore === undefined ? undefined : renderXboxNetworkScore(projection.gamerscore),
      });
    }
    if ("gamerscore" in projection) {
      return createElement(XeniaAchievementsStyle, {
        projection, surface: "overlay", ...(steamDetails === undefined ? {} : { steamDetails }),
        readProjection: () => {
          const current = readProjection();
          return current !== undefined && "gamerscore" in current && !("provider" in current) ? current : undefined;
        },
      });
    }
    if ("model" in projection) {
      const provider = runningAchievements.get(appId)?.local?.provider;
      const platform = provider === "rpcs3" ? "ps3" : provider === "shadps4" ? "ps4" : undefined;
      return platform === undefined ? null : createElement(PlayStationTrophyBanner, { platform, projection, surface: "overlay", ...(steamDetails === undefined ? {} : { steamDetails }) });
    }
    const theme = findNativeRaConsoleTheme(projection);
    return theme === undefined ? null : createElement(theme.Summary, {
      projection, model: modelForProjection(projection), surface: "overlay", steamDetails, subsets: subsetResult?.sets,
      ...theme !== undefined && { setsPending: subsetResult?.complete !== true },
    });
  }

  function isCurrentOwnShortcutAchievementList(appId: number, viewer: string): boolean {
    return !disposed && isShortcutAppId(runtime, appId) && isCurrentLibraryAchievementListPage(appId) && currentSteamViewer() === viewer;
  }

  function readOwnRaProjection(appId: number, viewer: string): NativeRetroAchievementsProjection | undefined {
    return isCurrentOwnShortcutAchievementList(appId, viewer) ? getProjection(appId) : undefined;
  }

  function RaConsoleMyAchievementsSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const readProjection = () => readOwnRaProjection(appId, viewer);
    const current = useSyncExternalStore(subscribeNativeRaPinning, readProjection, readProjection);
    const theme = current === undefined ? undefined : findNativeRaConsoleTheme(current);
    const readSets = () => current === undefined || theme === undefined ? undefined : readLibraryAchievementSetResult(current);
    const subsetResult = useSyncExternalStore(subscribeNativeRaPinning, readSets, readSets);
    useEffect(() => {
      if (current !== undefined && theme !== undefined) loadLibraryAchievementSets(current, viewer);
    }, [current, theme, viewer]);
    if (current === undefined || theme === undefined) return null;
    return createElement(theme.Summary, {
      projection: current, model: modelForProjection(current), subsets: subsetResult?.sets,
      ...theme !== undefined && { setsPending: subsetResult?.complete !== true },
      steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function isCurrentLocalAchievementList(appId: number, viewer: string): boolean {
    return !disposed && activePage?.appId === appId && activePage.trophySource !== "retroachievements"
      && isCurrentLibraryAchievementListPage(appId) && currentSteamViewer() === viewer;
  }

  function readLocalHiddenQueryOwner(appId: number, viewer: string, overlay: boolean) {
    if (disposed || currentSteamViewer() !== viewer) return undefined;
    const running = runningAchievements.get(appId);
    if (overlay) return running?.local === undefined ? undefined : running.queries;
    if (!isCurrentLocalAchievementList(appId, viewer)) return undefined;
    if (running === undefined) return localAchievementQueries;
    return running.local?.provider === activePage?.trophySource ? running.queries : undefined;
  }

  function LocalHiddenAchievements({ appId, viewer, overlay = false }: { appId: number; viewer: string; overlay?: boolean }): ReactElement | null {
    const readOwner = () => readLocalHiddenQueryOwner(appId, viewer, overlay);
    const owner = useSyncExternalStore(subscribeNativeRaPinning, readOwner, readOwner);
    const projection = useMemo(() => {
      if (owner === undefined) return undefined;
      // Library and overlay can share a running shortcut's published achievements.
      // Only the control that last presented rows should clear them on unmount.
      const scoped = {
        ...owner,
        presentHiddenRows(...args: Parameters<typeof owner.presentHiddenRows>) {
          const [currentApp, currentViewer, rows] = args;
          if (currentApp !== appId || currentViewer !== viewer) return;
          if (rows === undefined) {
            if (hiddenQueryOwners.get(owner) !== scoped) return;
            hiddenQueryOwners.delete(owner);
          } else {
            if (readLocalHiddenQueryOwner(appId, viewer, overlay) !== owner) return;
            hiddenQueryOwners.set(owner, scoped);
          }
          owner.presentHiddenRows(...args);
        },
      };
      return scoped;
    }, [appId, owner, overlay, viewer]);
    if (owner === undefined || projection === undefined) return null;
    const provider = owner === localAchievementQueries ? activePage?.trophySource : runningAchievements.get(appId)?.local?.provider;
    const system = provider && provider !== "retroachievements" ? localGlobalStatsSystem(appId, viewer, provider, undefined, true) : undefined;
    return createElement(NativeHiddenAchievementsToggle, { appId, viewer, system: system ?? undefined, overlay, projection, subscribe: subscribeNativeRaPinning,
      readModel: () => {
        if (readOwner() !== owner) return undefined;
        if (owner === localAchievementQueries) return activePage === undefined ? undefined : readLocalLibraryModel(activePage);
        const running = runningAchievements.get(appId);
        return running?.queries === owner ? readRunningLocalModel(running) : undefined;
      },
    });
  }

  function renderGogSyncHint(): ReactElement {
    return createElement("p", { "data-ac-native-gog-sync-hint": "", role: "status", style: { margin: ".5em 1em" } },
      nativeSteamText("gogHeroicSyncHint"));
  }

  function GogMyAchievementsStatus({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const read = () => activePage?.trophySource === "gog" && isCurrentLocalAchievementList(appId, viewer)
      ? readGogLibrary(appId) : undefined;
    const projection = useSyncExternalStore(subscribeNativeRaPinning, read, read);
    useEffect(() => {
      const refresh = () => {
        const page = activePage;
        if (page?.trophySource === "gog" && isCurrentLocalAchievementList(appId, viewer)
          && window.document?.visibilityState !== "hidden") syncLocalLibrary(page, true);
      };
      refresh();
      const timer = setInterval(refresh, gogReadIntervalMs);
      return () => clearInterval(timer);
    }, [appId, viewer]);
    return projection === undefined ? renderGogSyncHint() : createElement(GogAchievementsStyle, {
      model: projection.model, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function PsnMyAchievementsSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    useEffect(() => {
      const refresh = () => {
        const page = activePage;
        if (page?.trophySource === "psn" && isCurrentLocalAchievementList(appId, viewer)
          && window.document?.visibilityState !== "hidden") syncLocalLibrary(page, true);
      };
      refresh();
      const timer = setInterval(refresh, psnRefreshIntervalMs);
      return () => clearInterval(timer);
    }, [appId, viewer]);
    const read = () => activePage?.trophySource === "psn" && isCurrentLocalAchievementList(appId, viewer)
      ? readPsnLibrary(appId) : undefined;
    const readPlatform = () => activePage?.trophySource === "psn" && isCurrentLocalAchievementList(appId, viewer)
      ? readPsnTrophyStyle(readPsnBinding(appId, viewer)) : undefined;
    const projection = useSyncExternalStore(subscribeNativeRaPinning, read, read);
    const platform = useSyncExternalStore(subscribeNativeRaPinning, readPlatform, readPlatform);
    return projection === undefined || platform === undefined ? null : createElement(PlayStationTrophyBanner, {
      platform, projection, preserveHeaderActions: true, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function XboxNetworkMyAchievementsSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    useEffect(() => {
      const refresh = () => {
        const page = activePage;
        if (page?.trophySource === "xbox-network" && isCurrentLocalAchievementList(appId, viewer)
          && window.document?.visibilityState !== "hidden") syncLocalLibrary(page, true);
      };
      refresh();
      const timer = setInterval(refresh, xboxNetworkRefreshIntervalMs);
      return () => clearInterval(timer);
    }, [appId, viewer]);
    const read = () => canShowXboxNetworkStyle(appId, viewer) ? readXboxNetworkLibrary(appId) : undefined;
    const projection = useSyncExternalStore(subscribeNativeRaPinning, read, read);
    return projection === undefined ? null : createElement(XboxNetworkAchievementsStyle, {
      projection, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
      standardSummary: projection.gamerscore === undefined ? undefined : renderXboxNetworkScore(projection.gamerscore),
    });
  }

  function canShowXboxNetworkStyle(appId: number, viewer: string): boolean {
    return activePage?.trophySource === "xbox-network" && isCurrentLocalAchievementList(appId, viewer)
      && readXboxNetworkBinding(appId, viewer) !== undefined;
  }

  function canShowXeniaListScore(appId: number, viewer: string): boolean {
    return activePage?.trophySource === "xenia" && isCurrentLocalAchievementList(appId, viewer);
  }

  function canShowRpcs3TrophyBanner(appId: number, viewer: string): boolean {
    return activePage?.trophySource === "rpcs3" && isCurrentLocalAchievementList(appId, viewer);
  }

  function Rpcs3MyAchievementsSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const readProjection = () => canShowRpcs3TrophyBanner(appId, viewer)
      ? readDeckyRpcs3LibraryProjection(appId) : undefined;
    const projection = useSyncExternalStore(subscribeDeckyRpcs3LibraryProjection, readProjection, readProjection);
    return projection === undefined ? null : createElement(PlayStationTrophyBanner, {
      platform: "ps3", projection, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function canShowShadPs4TrophyBanner(appId: number, viewer: string): boolean {
    return activePage?.trophySource === "shadps4" && isCurrentLocalAchievementList(appId, viewer);
  }

  function LocalListTrophyGradeAnchor({ appId, viewer }: { appId: number; viewer: string }): ReactElement {
    const anchor = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
      const element = anchor.current;
      const pane = element === null ? undefined : findNativeConsoleAchievementPane(element);
      if (pane === undefined) return;
      return observeNativeTrophyGrades(pane.ownerDocument, () => {
        const page = activePage;
        if (page === undefined || !isCurrentLocalAchievementList(appId, viewer)
          || (page.trophySource !== "rpcs3" && page.trophySource !== "shadps4")) return undefined;
        const model = readLocalLibraryModel(page);
        return model === undefined ? undefined : { model, isList: true };
      }, pane, subscribeNativeRaPinning);
    }, [appId, viewer]);
    return createElement("span", { ref: anchor, hidden: true, "data-ac-local-trophy-grade-anchor": "" });
  }

  function ShadPs4MyAchievementsSummary({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const readProjection = () => canShowShadPs4TrophyBanner(appId, viewer)
      ? readDeckyShadPs4LibraryProjection(appId) : undefined;
    const projection = useSyncExternalStore(subscribeDeckyShadPs4LibraryProjection, readProjection, readProjection);
    return projection === undefined ? null : createElement(PlayStationTrophyBanner, {
      platform: "ps4", projection, steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function XeniaMyAchievementsGamerscore({ appId, viewer }: { appId: number; viewer: string }): ReactElement | null {
    const readSnapshot = () => canShowXeniaListScore(appId, viewer)
      ? readDeckyXeniaLibrarySnapshot(appId) : undefined;
    const readProjection = () => canShowXeniaListScore(appId, viewer)
      ? readDeckyXeniaLibraryProjection(appId) : undefined;
    const snapshot = useSyncExternalStore(subscribeDeckyXeniaLibraryProjection, readSnapshot, readSnapshot);
    if (snapshot !== "pending" && typeof snapshot !== "object") return null;
    const projection = snapshot === "pending" ? undefined : snapshot;
    return createElement(XeniaAchievementsStyle, {
      projection, readProjection, standardSummary: projection && renderXeniaScore(projection.gamerscore),
      steamDetails: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime),
    });
  }

  function renderYourStuffSummary(appId: number): ReactElement | undefined {
    const page = activePage;
    if (disposed || page?.appId !== appId || !isCurrentLibraryRootPage(appId)) return undefined;
    const viewer = currentSteamViewer();
    if (viewer === undefined || viewer !== localViewer) return undefined;

    const source = page.trophySource;
    if (source === "xenia") {
      const score = readDeckyXeniaLibraryProjection(appId)?.gamerscore;
      return score === undefined ? undefined : renderXeniaScore(score);
    }
    if (source === "xbox-network") {
      const score = readXboxNetworkLibrary(appId)?.gamerscore;
      return score === undefined ? undefined : renderXboxNetworkScore(score);
    }
    if (source !== "rpcs3" && source !== "shadps4" && source !== "psn") return undefined;
    if (source === "psn") {
      const binding = readPsnBinding(appId, viewer);
      const platforms = binding?.selectedPlatform === undefined ? binding?.platforms : [binding.selectedPlatform];
      if (!platforms?.some(platform => platform === "PS3" || platform === "PS4" || platform === "PS5")) {
        return undefined;
      }
    }
    const model = readLocalLibraryModel(page);
    return model !== undefined && model.nTotal > 0
      ? createElement(PlayStationYourStuffTrophySummary, { model }) : undefined;
  }

  function renderXeniaScore(score: DeckyXeniaNativeProjection["gamerscore"]): ReactElement {
    const earned = formatNativeSteamNumber(score.earned);
    const total = formatNativeSteamNumber(score.total);
    return createElement("div", {
      "data-ac-native-xenia-gamerscore": true,
      style: { marginBlock: "0.375em", marginInline: "1em", textAlign: "end" },
    }, "Gamerscore ", score.total === 0 ? "0 G" : `${earned} / ${total} G`);
  }

  function renderXboxNetworkScore(score: DeckyXeniaNativeProjection["gamerscore"]): ReactElement {
    return createElement("div", {
      "data-ac-native-xbox-network-gamerscore": true,
      style: { marginBlock: "0.375em", marginInline: "1em", textAlign: "end" },
    }, nativeSteamText("xeniaGamerscore"), " ", formatNativeSteamNumber(score.earned), " / ", formatNativeSteamNumber(score.total), " G");
  }

  function installYourStuffActions(): void {
    if (!yourStuffActionsPatched) {
      try {
        const installed = installNativeYourStuffAchievementActions(resolveNativePinTarget, renderYourStuffSummary);
        patches.push(...installed);
        yourStuffActionsPatched = installed.length > 0;
      } catch {
        // Optional Steam renderer discovery must never stop native data registration.
      }
    }
    if (queryYourStuffSummaryPatched) return;
    try {
      const patch = installNativeQueryYourStuffSummary(findSteamCommunitySectionPrimitives()?.Section, renderYourStuffSummary, resolveNativePinTarget);
      if (patch === undefined) return;
      patches.push(patch);
      queryYourStuffSummaryPatched = true;
    } catch {
      // Unknown native section layouts can still render Steam's achievement data.
    }
  }

  function currentSteamViewer(): string | undefined {
    try {
      const viewer = runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.();
      return viewer !== undefined && /^\d{17}$/u.test(viewer) ? viewer : undefined;
    } catch {
      return undefined;
    }
  }

  function readLocalLibraryProjection(page: ActivePage): LocalLibraryProjection | undefined {
    return page.trophySource === "retroachievements" ? undefined : localTrophyProviders[page.trophySource].read(page.appId);
  }

  function readLocalLibraryModel(page: ActivePage): NativeSteamAchievements | undefined {
    return readLocalLibraryProjection(page)?.model;
  }

  function isLocalLibraryPage(page: ActivePage): boolean {
    return !disposed && activePage === page && page.trophySource !== "retroachievements"
      && (isCurrentLibraryRootPage(page.appId) || isCurrentLibraryAchievementListPage(page.appId));
  }

  function clearLocalLibrary(): void {
    localViewer = undefined;
    localAchievementQueries.clear();
    clearDeckyRpcs3LibraryProjection();
    clearDeckyXeniaLibraryProjection();
    clearDeckyShadPs4LibraryProjection();
    clearPsnLibrary();
    clearXboxNetworkLibrary();
    clearGogLibrary();
  }

  function readLibraryShortcut(appId: number) {
    const overview = runtime.appStore?.GetAppOverviewByAppID(appId);
    if (overview == null || !isNativeSteamShortcutOverview(overview, appId)) return undefined;
    const details = runtime.appDetailsStore?.GetAppDetails?.(appId) as NativeShortcutDetails | undefined;
    if (details?.unAppID !== appId) return undefined;
    const viewer = currentSteamViewer();
    const trophySource: ActivePage["trophySource"] = matchLocalTrophyProvider(details)
      ?? (viewer !== undefined && readPsnBinding(appId, viewer) !== undefined ? "psn"
        : viewer !== undefined && readXboxNetworkBinding(appId, viewer) !== undefined ? "xbox-network" : "retroachievements");
    return {
      trophySource, shortcutDetails: details, identity: nativeShortcutIdentity(overview, details), opticalDisc: isDeckyOpticalDiscShortcut(details),
      launchIdentity: nativeShortcutLaunchIdentity(details),
    };
  }

  function readLocalLibraryShortcut(appId: number) {
    const shortcut = readLibraryShortcut(appId);
    return shortcut?.trophySource === "retroachievements" ? undefined : shortcut;
  }

  function initializeRaLibraryList(appId: number, viewer: string): void {
    if (!isCurrentOwnShortcutAchievementList(appId, viewer) || runningAchievements.has(appId)) return;
    const shortcut = readLibraryShortcut(appId);
    if (shortcut?.trophySource !== "retroachievements") return;
    const page = activePage?.appId === appId && activePage.identity === shortcut.identity ? activePage : undefined;
    const viewerChanged = page?.trophySource === "retroachievements" && bindRaLibraryViewer(page, viewer);
    if (readDeckyProviderConfigs().retroAchievements?.hasApiKey !== true) {
      const previous = raLibraryConfigVisit;
      if (previous?.appId === appId && previous.viewer === viewer && previous.identity === shortcut.identity) return;
      const visit = { appId, viewer, identity: shortcut.identity };
      raLibraryConfigVisit = visit;
      // The list can render before the signed-in provider config has loaded.
      void loadDeckyProviderConfigs().then(configs => {
        if (raLibraryConfigVisit === visit && configs.retroAchievements?.hasApiKey === true
          && isCurrentOwnShortcutAchievementList(appId, viewer) && readLibraryShortcut(appId)?.identity === visit.identity) {
          initializeRaLibraryList(appId, viewer);
        }
      }).catch(() => undefined);
      return;
    }
    if (page !== undefined) {
      if (page.trophySource !== "retroachievements") return;
      if (page.verified && libraryQueryVisit?.appId !== appId) {
        const projection = getProjection(appId);
        if (projection !== undefined) publishAchievementQueries(page, projection);
      } else if (!page.verified && !unavailableAppIds.has(appId)) {
        loadForPage(appId, viewerChanged);
      }
      return;
    }

    // Steam can mount My Achievements directly without mounting the library game page.
    clearLibraryAchievementQueries();
    clearLocalLibrary();
    attempts.delete(appId);
    unavailableAppIds.delete(appId);
    activePage = { appId, ...shortcut, mode: currentMode(), verified: false };
    loadForPage(appId, true);
  }

  function initializeCurrentRaLibraryList(): void {
    const appId = currentLibraryAchievementListAppId();
    const viewer = currentSteamViewer();
    if (appId !== undefined && viewer !== undefined) initializeRaLibraryList(appId, viewer);
  }

  function retireRaLibraryConfigVisit(): void {
    const visit = raLibraryConfigVisit;
    if (visit !== undefined && !isCurrentOwnShortcutAchievementList(visit.appId, visit.viewer)) raLibraryConfigVisit = undefined;
  }

  async function openVerifiedLocalList(request: LocalEmulatorAchievementOpen): Promise<boolean> {
    const { appId, provider, titleId, isCurrent } = request;
    const viewer = currentSteamViewer();
    const shortcut = readLocalLibraryShortcut(appId);
    if (disposed || viewer === undefined || !isShortcutAppId(runtime, appId) || !isCurrent()
      || (shortcut !== undefined && shortcut.trophySource !== provider)) return false;
    const origin = window.location.pathname;
    const load = await prepareLocalEmulatorLoad(provider, appId, viewer, titleId, shortcut?.opticalDisc ?? false);
    const verifiedShortcut = readLocalLibraryShortcut(appId);
    if (disposed || load === undefined || viewer !== currentSteamViewer() || !isCurrent()
      || window.location.pathname !== origin || !isShortcutAppId(runtime, appId)
      || (provider === "xbox-network" && readXboxNetworkBinding(appId, viewer)?.id !== titleId)
      || (provider === "psn" && !shortcutHasPsnTitle(appId, viewer, titleId))
      || (shortcut !== undefined && verifiedShortcut?.launchIdentity !== shortcut.launchIdentity)
      || (verifiedShortcut !== undefined && verifiedShortcut.trophySource !== provider)) return false;

    const prepared = { appId, viewer, launchIdentity: verifiedShortcut?.launchIdentity, provider, load };
    preparedLocalList = prepared;
    const alreadyOnList = isCurrentLibraryAchievementListPage(appId);
    const returnVisit = request.onReturn === undefined ? undefined : {
      appId, viewer, origin, historyKey: nativeHistoryKey(), alreadyOnList, restore: request.onReturn, visited: alreadyOnList,
    };
    localListReturn = returnVisit;
    try {
      if (openNativeSteamAchievements({ appId }) === undefined) {
        preparedLocalList = undefined;
        if (localListReturn === returnVisit) localListReturn = undefined;
        return false;
      }
      // Navigation to the page underneath QAM can be a no-op.
      if (isCurrentLibraryAchievementListPage(appId)) findOrInitializeLocalLibraryList(appId, viewer);
    } catch (error) {
      if (preparedLocalList === prepared) preparedLocalList = undefined;
      if (localListReturn === returnVisit) localListReturn = undefined;
      throw error;
    }
    // Steam may mount the new route asynchronously. The pending visit is one-shot and short-lived.
    if (preparedLocalList === prepared) setTimeout(() => { if (preparedLocalList === prepared) preparedLocalList = undefined; }, 2000);
    return true;
  }

  /** My Achievements can open directly with no mounted library game page. */
  function findOrInitializeLocalLibraryList(appId: number, viewer: string | undefined): ActivePage | undefined {
    if (disposed || viewer === undefined || viewer !== currentSteamViewer() || !isCurrentLibraryAchievementListPage(appId)) {
      return undefined;
    }
    if (localListReturn?.appId === appId && localListReturn.viewer === viewer) localListReturn.visited = true;
    const prepared = preparedLocalList?.appId === appId && preparedLocalList.viewer === viewer ? preparedLocalList : undefined;
    if (prepared === undefined && activePage?.appId === appId && activePage.trophySource !== "retroachievements") return activePage;
    const shortcut = readLocalLibraryShortcut(appId);
    if (shortcut === undefined) return undefined;
    if (prepared !== undefined) preparedLocalList = undefined;

    clearLibraryAchievementQueries();
    clearLocalLibrary();
    activePage = { appId, ...shortcut, mode: currentMode(), verified: false };
    if (prepared?.provider === shortcut.trophySource
      && (prepared.launchIdentity === undefined || prepared.launchIdentity === shortcut.launchIdentity)) {
      activePage.preparedQueries = "pending";
      syncLocalLibrary(activePage, false, prepared.load);
    }
    return activePage;
  }

  function syncLocalLibrary(page: ActivePage, reloadNetwork = false, preparedLoad?: PreparedLocalLoad): void {
    if (!isLocalLibraryPage(page)) {
      clearLocalLibrary();
      return;
    }
    const viewer = currentSteamViewer();
    if (viewer !== localViewer) clearLocalLibrary();
    if (viewer === undefined) {
      if (!page.loggedMissingSteamViewer) {
        page.loggedMissingSteamViewer = true;
        void deckyDiagnosticLogger.record({
          event: "resource_refresh_failed", providerId: page.trophySource, resource: "local-emulator-achievements",
          entryPoint: "native-game-page", appId: String(page.appId), errorKind: "live-steam-viewer-unavailable",
        });
      }
      return;
    }
    delete page.loggedMissingSteamViewer;
    localViewer = viewer;
    const isCurrent = () => isLocalLibraryPage(page) && currentSteamViewer() === viewer;
    if (page.trophySource === "retroachievements") return;
    const { load, adapter } = localTrophyProviders[page.trophySource];
    const scope = {
      appId: page.appId,
      identity: page.identity,
      viewer,
      ...(page.opticalDisc ? { opticalDisc: true } : {}),
      isCurrent,
      ...(isNetworkAchievementProvider(page.trophySource) || page.trophySource === "gog" ? { reload: reloadNetwork } : {}),
      ...(page.trophySource === "gog" ? { onUnavailable: () => {
        if (!isCurrent()) return;
        localAchievementQueries.clear();
        notifyRevision(page.appId);
        rerenderActivePage(page.appId);
      } } : {}),
    };
    (preparedLoad ?? load)(scope, (projection: LocalLibraryProjection) => {
      if (isCurrent()) {
        contributeLocalCatalog(page.trophySource, projection);
        if (!runningAchievements.has(page.appId)) syncConsole(page.appId, viewer, page.trophySource, projection, isCurrent);
      }
      if (isCurrent() && !runningAchievements.has(page.appId)) {
        milestones.observe(page.appId, page.trophySource, projection.model,
          ["psn", "xbox-network", "gog"].includes(page.trophySource), consoleHistory(page.trophySource, page.appId, projection, true));
      }
      enrichLocalRates(viewer, projection.model, () => {
        if (!isCurrent() || readLocalLibraryProjection(page)?.model !== projection.model || runningAchievements.has(page.appId)) return;
        milestones.observe(page.appId, page.trophySource, projection.model, false, consoleHistory(page.trophySource, page.appId, projection));
        if (queryClient) void localAchievementQueries.publish(queryClient, page.appId, viewer,
          projection.queryBase ?? projection.model, isCurrent, projection.querySubsets, adapter, true).catch(() => undefined);
        notifyRevision(page.appId);
        rerenderActivePage(page.appId);
      });
      let publication: Promise<boolean> | undefined;
      try {
        queryClient ??= findAchievementQueryClient();
        if (queryClient !== undefined && !runningAchievements.has(page.appId)) {
          publication = localAchievementQueries.publish(queryClient, page.appId, viewer,
            projection.queryBase ?? projection.model, () => isCurrent() && !runningAchievements.has(page.appId),
            projection.querySubsets, adapter, preparedLoad !== undefined);
          void publication.then(published => {
            if (isCurrent()) recordSupportDiagnostic({ provider: page.trophySource, operation: "native-publication", surface: "library",
              outcome: published ? "succeeded" : "not-observed", detail: published ? "query-published" : "query-not-published",
              count: projection.model.nTotal });
          }).catch(() => undefined);
        } else if (queryClient === undefined) {
          recordSupportDiagnostic({ provider: page.trophySource, operation: "native-publication", surface: "library",
            outcome: "not-observed", detail: "query-cache-unavailable" });
        }
      } catch {
        // The app-details store patches remain usable without the query transport.
      }
      void deckyDiagnosticLogger.record({
        event: "resource_refresh_completed", providerId: page.trophySource, resource: "local-emulator-achievements",
        entryPoint: "native-game-page", appId: String(page.appId), source: "live",
      });
      notifyRevision(page.appId);
      if (page.preparedQueries === "pending") {
        void Promise.resolve(publication).finally(() => {
          page.preparedQueries = "ready";
          if (isCurrent()) notifyRevision(page.appId);
        });
      }
      if (!installAchievementPlayBar(page)) scheduleGameInfoSync();
      rerenderActivePage(page.appId);
    });
  }

  function nativeHistoryKey(): string | undefined {
    const key = window.history?.state?.key;
    return typeof key === "string" ? key : undefined;
  }

  function onNativeHistoryEntryChanged(event: Event): void {
    syncSteamCatalogVisit();
    retireRaLibraryConfigVisit();
    const visit = localListReturn;
    if (visit === undefined) return;
    if (isCurrentLibraryAchievementListPage(visit.appId)) {
      visit.visited = true;
      return;
    }
    // Steam also changes history when it opens an unrelated page. Only a
    // traversal can return to the Quick Access launch point.
    const change = event as Event & { navigationType?: string };
    if (change.navigationType !== "traverse" || (!visit.alreadyOnList && window.location.pathname !== visit.origin)) {
      localListReturn = undefined;
    }
  }

  function onNativeLibraryLocationChange(): void {
    if (shortcutPlayBar !== undefined && !isCurrentLibraryRootPage(shortcutPlayBar.appId)) clearShortcutPlayBar();
    retireRaLibraryConfigVisit();
    const visit = localListReturn;
    if (visit !== undefined && !isCurrentLibraryAchievementListPage(visit.appId)) {
      localListReturn = undefined;
      const path = window.location.pathname;
      const key = nativeHistoryKey();
      const returned = visit.alreadyOnList
        || (path === visit.origin && (visit.historyKey === undefined || key === visit.historyKey));
      if (visit.visited && returned && currentSteamViewer() === visit.viewer) {
        queueMicrotask(() => {
          if (!disposed && window.location.pathname === path && currentSteamViewer() === visit.viewer) visit.restore();
        });
      }
    }
    scheduleGameInfoSync();
    const prepared = preparedLocalList;
    if (prepared !== undefined && isCurrentLibraryAchievementListPage(prepared.appId)) {
      findOrInitializeLocalLibraryList(prepared.appId, prepared.viewer);
    }
    const page = activePage;
    if (page === undefined) return;
    if (page.trophySource === "retroachievements") {
      if (page.instance === undefined && !isCurrentLibraryRootPage(page.appId) && !isCurrentLibraryAchievementListPage(page.appId)) {
        clearLibraryAchievementQueries();
        activePage = undefined;
      }
      return;
    }
    if (isLocalLibraryPage(page)) syncLocalLibrary(page);
    else clearLocalLibrary();
  }

  function refreshForegroundNetworkAchievements(event: Pick<Event, "type">): void {
    if (disposed || window.document?.visibilityState === "hidden") return;
    const reconnected = event.type === "online";
    if (reconnected) {
      retryPsnOnReconnect();
      retryXboxNetworkOnReconnect();
    }
    const page = activePage;
    if (page !== undefined && page.trophySource !== "retroachievements" && isNetworkAchievementProvider(page.trophySource)
      && isLocalLibraryPage(page)) syncLocalLibrary(page, true);
    for (const [appId, session] of runningAchievements) {
      if (!session.local) {
        refreshRunningAchievements(appId, session, true);
        continue;
      }
      if (!isNetworkAchievementProvider(session.local.provider)) continue;
      if (session.local.request?.pending === false) delete session.local.request;
      refreshRunningLocal(appId, session, true);
    }
  }

  function getModel(appId: number): NativeSteamAchievements | undefined {
    const running = runningAchievements.get(appId);
    if (running?.local !== undefined) {
      refreshRunningLocal(appId, running);
      return readRunningLocalModel(running);
    }
    const page = preparedLocalList?.appId !== appId && activePage?.appId === appId && activePage.trophySource !== "retroachievements"
      ? activePage : findOrInitializeLocalLibraryList(appId, currentSteamViewer());
    if (page !== undefined) {
      syncLocalLibrary(page);
      return readLocalLibraryModel(page);
    }
    const projection = readRunningProjection(appId) ?? getProjection(appId);
    return projection === undefined ? undefined : modelForProjection(projection);
  }

  function modelForProjection(projection: NativeRetroAchievementsProjection): NativeSteamAchievements {
    let model = models.get(projection);
    if (model === undefined) {
      model = toNativeSteamAchievements(
        projection.achievements,
        projection.mode,
        projection.totalPlayers,
      );
      models.set(projection, model);
    }
    return model;
  }

  function findAchievementQueryClient() {
    const candidate = findNativeLibraryBinding(isSteamAchievementQueryClient);
    return isSteamAchievementQueryClient(candidate) ? candidate : undefined;
  }

  function clearLibraryAchievementQueries(): void {
    libraryQueryVisit = undefined;
    librarySets = undefined;
    achievementQueries.clear();
  }

  function bindRaLibraryViewer(page: ActivePage, viewer: string | undefined): boolean {
    const previous = page.raSteamViewer;
    if (viewer === undefined || viewer === previous) return false;
    page.raSteamViewer = viewer;
    if (previous === undefined) return false;
    clearLibraryAchievementQueries();
    attempts.delete(page.appId);
    unavailableAppIds.delete(page.appId);
    page.verified = false;
    return true;
  }

  function publishAchievementQueries(page: ActivePage, projection: NativeRetroAchievementsProjection): void {
    const { appId } = page;
    if (libraryQueryVisit?.appId === appId || runningAchievements.has(appId)) return;
    try {
      const viewer = currentSteamViewer();
      if (viewer === undefined || page.raSteamViewer !== viewer) return;
      const accountRevision = getDeckyAccountRevision("retroachievements");
      const isCurrent = () => !disposed && activePage === page && page.verified && currentMode() === page.mode
        && !runningAchievements.has(appId) && (isCurrentLibraryRootPage(appId) || isCurrentLibraryAchievementListPage(appId))
        && accountRevision === getDeckyAccountRevision("retroachievements") && page.raSteamViewer === viewer && currentSteamViewer() === viewer
        && getProjection(appId) === projection;
      if (!isCurrent()) return;
      const detail = projection.detailSnapshot;
      if (detail?.canonicalSourceRevision !== undefined) {
        contributeCloudCatalog(cloudGameDetailCatalog(detail));
        syncComparison(viewer, detail.game.title, isCurrent, () => retroComparisonSet([projection], projection.mode));
      }
      const model = modelForProjection(projection);
      milestones.observe(appId, "retroachievements", model, !isNativePs2AchievementPlatform(projection), raHistory(projection));
      if (model.nTotal === 0) return;
      queryClient ??= findAchievementQueryClient();
      if (queryClient === undefined) return;
      const visit = { appId, published: false };
      libraryQueryVisit = visit;
      void achievementQueries.publish(queryClient, appId, viewer, model, isCurrent).then(published => {
        if (libraryQueryVisit !== visit) return;
        recordSupportDiagnostic({ provider: "retroachievements", operation: "native-publication", surface: "library",
          outcome: published ? "succeeded" : "not-observed", detail: published ? "query-published" : "query-not-published", count: model.nTotal });
        if (!published) libraryQueryVisit = undefined;
        else {
          visit.published = true;
          if (findNativeRaConsoleTheme(projection) !== undefined) loadLibraryAchievementSets(projection, viewer);
        }
      });
    } catch {
      // Older clients still use the patched achievement stores.
    }
  }

  async function loadVerifiedRaAchievementSets(base: NativeRetroAchievementsProjection,
    isCurrent: () => boolean, forceRefresh = false): Promise<VerifiedRaSets | undefined> {
    const game = base.detailSnapshot?.game;
    if (game === undefined || !isCurrent()) return undefined;
    // Load only relationships that the RetroAchievements provider has verified.
    const relationships = await readDeckyRetroAchievementsVerifiedSubsets(game);
    const verifiedDetails = [];
    const batchSize = 3;
    for (let offset = 0; offset < relationships.length; offset += batchSize) {
      if (!isCurrent()) return undefined;
      const batch = await Promise.allSettled(relationships.slice(offset, offset + batchSize).map(async relationship => ({
        relationship,
        state: await loadDeckyGameDetailState("retroachievements", relationship.gameId, { entryPoint: "native-achievement-sets", forceRefresh }),
      })));
      for (const result of batch) {
        if (result.status === "fulfilled" && result.value.state.data !== undefined
          && (!forceRefresh || (result.value.state.status === "success" && !result.value.state.isStale))) {
          verifiedDetails.push({ relationship: result.value.relationship, snapshot: result.value.state.data });
        }
      }
    }
    if (!isCurrent()) return undefined;
    const sets = buildNativeRaAchievementSets(base, verifiedDetails);
    const viewer = currentSteamViewer();
    if (viewer && sets.length && sets.length === relationships.length) {
      syncComparison(viewer, game.title, isCurrent, () => retroComparisonSet([base, ...sets.map(s => s.projection)], base.mode));
    }
    return { sets, complete: sets.length === relationships.length };
  }

  function readLibraryAchievementSetResult(base: NativeRetroAchievementsProjection): VerifiedRaSets | undefined {
    const appId = toAppId(base.appId);
    const running = appId === undefined ? undefined : readRunningProjection(appId);
    if (appId !== undefined && running?.raGameId === base.raGameId && running.mode === base.mode) {
      const result = runningAchievements.get(appId)?.subsets;
      if (result?.complete === true) return result;
    }
    return librarySets?.base === base
      && librarySets.accountRevision === getDeckyAccountRevision("retroachievements")
      && librarySets.viewer === currentSteamViewer()
      ? librarySets.result : undefined;
  }

  function readLibraryAchievementSets(base: NativeRetroAchievementsProjection): readonly NativeRaAchievementSet[] | undefined {
    return readLibraryAchievementSetResult(base)?.sets;
  }

  function publishLibraryAchievementSets(request: NonNullable<typeof librarySets>, appId: number, isCurrent: () => boolean): void {
    const visit = libraryQueryVisit;
    const client = queryClient;
    const sets = request.result?.sets;
    // The running session owns Steam's queries while the title is running. Set
    // verification still supplies the library hero on both Steam schemas.
    if (client === undefined || visit?.appId !== appId || !visit.published || request.publishedTo === visit
      || !sets?.length || runningAchievements.has(appId)) return;
    request.publishedTo = visit;
    const canPublish = () => isCurrent() && libraryQueryVisit === visit && !runningAchievements.has(appId);
    void achievementQueries.publish(client, appId, request.viewer, modelForProjection(request.base), canPublish, sets).then(published => {
      if (!published && request.publishedTo === visit) delete request.publishedTo;
    }).catch(() => {
      if (request.publishedTo === visit) delete request.publishedTo;
    });
  }

  function loadLibraryAchievementSets(base: NativeRetroAchievementsProjection, viewer: string): void {
    const appId = toAppId(base.appId);
    if (base.detailSnapshot?.game === undefined || appId === undefined
      || !(isCurrentLibraryRootPage(appId) || isCurrentLibraryAchievementListPage(appId))
      || activePage?.appId !== appId || getProjection(appId) !== base || currentSteamViewer() !== viewer) return;

    const accountRevision = getDeckyAccountRevision("retroachievements");
    const previous = librarySets;
    const request: NonNullable<typeof librarySets> = previous?.base === base && previous.viewer === viewer && previous.accountRevision === accountRevision
      ? previous : { base, viewer, accountRevision };
    const isCurrent = () => !disposed && librarySets === request
      && activePage?.appId === appId && getProjection(appId) === base
      && getDeckyAccountRevision("retroachievements") === accountRevision && currentSteamViewer() === viewer
      && (isCurrentLibraryRootPage(appId) || isCurrentLibraryAchievementListPage(appId));
    if (request === previous) {
      publishLibraryAchievementSets(request, appId, isCurrent);
      return;
    }
    librarySets = request;

    void loadVerifiedRaAchievementSets(base, isCurrent).then(result => {
      if (result === undefined || !isCurrent()) return;
      request.result = result;
      publishLibraryAchievementSets(request, appId, isCurrent);
      notifyRevision(appId);
    }).catch(() => undefined).finally(() => {
      if (librarySets === request && request.result === undefined) librarySets = undefined;
    });
  }

  function readRunningProjection(appId: number): NativeRetroAchievementsProjection | undefined {
    const session = runningAchievements.get(appId);
    return session?.accountRevision === getDeckyAccountRevision("retroachievements")
      && session.viewer === runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.()
      ? session.projection : undefined;
  }

  function readRunningAchievementSetResult(base: NativeRetroAchievementsProjection): VerifiedRaSets | undefined {
    const appId = toAppId(base.appId);
    return appId !== undefined && readRunningProjection(appId) === base ? runningAchievements.get(appId)?.subsets : undefined;
  }

  function readRunningAchievementSets(base: NativeRetroAchievementsProjection): readonly NativeRaAchievementSet[] | undefined {
    return readRunningAchievementSetResult(base)?.sets;
  }

  function clearRunningProjection(appId: number, session: RunningAchievements): void {
    const wasVisible = session.projection !== undefined || session.local?.projection !== undefined;
    if (session.local !== undefined) {
      delete session.local.request;
      delete session.local.projection;
    }
    delete session.request;
    delete session.projection;
    delete session.subsets;
    delete session.viewer;
    delete session.accountRevision;
    session.queries.clear();
    if (wasVisible) notifyRevision(appId);
  }

  function readRunningLocalModel(session: RunningAchievements): NativeSteamAchievements | undefined {
    return readRunningLocalProjection(session)?.model;
  }

  function readRunningLocalProjection(session: RunningAchievements): RunningLocalProjection | undefined {
    return session.viewer !== undefined && session.viewer === currentSteamViewer()
      ? session.local?.projection : undefined;
  }

  function refreshRunningLocal(appId: number, session: RunningAchievements, opened = false): void {
    const local = session.local;
    if (local === undefined) return;
    const viewer = currentSteamViewer();
    if ((session.viewer !== undefined && session.viewer !== viewer)
      || (local.request !== undefined && local.request.viewer !== viewer)) {
      clearRunningProjection(appId, session);
    }
    if (viewer === undefined) return;

    // Steam reads app details repeatedly while drawing the menu. Refresh on
    // demand, once at a time, without polling a running emulator in the background.
    const now = Date.now();
    // Optical verification reads the drive. Throttle it separately from file-based trophies.
    const network = isNetworkAchievementProvider(local.provider);
    // GOG can refresh the same cache while Steam is still fetching its own empty schema.
    // Keep ownership with the running session so unchanged data still replaces that schema.
    const keepQueriesDuringRefresh = network || local.provider === "gog";
    const refreshInterval = isNetworkAchievementProvider(local.provider)
      ? networkAchievementRefreshInterval(local.provider) : local.opticalDisc ? 30_000 : 5_000;
    if (local.request !== undefined && (local.request.pending || now - local.request.startedAt < refreshInterval)) return;
    const request = { viewer, startedAt: now, pending: true };
    local.request = request;
    const isSessionCurrent = () => !disposed && runningAchievements.get(appId) === session
      && session.local === local && currentSteamViewer() === viewer;
    const isCurrent = () => isSessionCurrent() && local.request === request;
    const provider = localTrophyProviders[local.provider];
    const publish = (projection: RunningLocalProjection) => {
      queryClient ??= findAchievementQueryClient();
      if (queryClient === undefined) return Promise.resolve(false);
      const grouped: {
        readonly querySubsets?: readonly NativeSteamAchievementSet[];
        readonly queryBase?: NativeSteamAchievements;
        readonly model: NativeSteamAchievements;
      } = projection;
      return session.queries.publish(queryClient, appId, viewer, grouped.queryBase ?? grouped.model,
        keepQueriesDuringRefresh ? isSessionCurrent : isCurrent, grouped.querySubsets ?? [], provider.adapter).then(published => {
        if (isSessionCurrent()) recordSupportDiagnostic({ provider: local.provider, operation: "native-publication", surface: "overlay",
          outcome: published ? "succeeded" : "not-observed", detail: published ? "query-published" : "query-not-published",
          count: grouped.model.nTotal });
        return published;
      });
    };
    const saved = network && local.projection === undefined
      ? local.provider === "psn" ? readSavedPsnProgress(appId, viewer) : readSavedXboxNetworkProgress(appId, viewer)
      : undefined;
    if (saved !== undefined) {
      contributeLocalCatalog(local.provider, saved);
      local.projection = saved;
      session.viewer = viewer;
    }
    const publishingSaved = saved === undefined ? undefined : publish(saved).then(published => {
      if (published && isCurrent()) notifyRevision(appId);
    });
    const result = local.opticalDisc
      ? loadDeckyRpcs3NativeProjection(appId, viewer, true, true)
      : local.provider === "psn" ? loadPsnRunningProjection(appId, viewer, opened)
        : local.provider === "xbox-network" ? loadXboxNetworkRunningProjection(appId, viewer, opened)
          : provider.loadRunning(appId, viewer);
    void result.then(async projection => {
      await publishingSaved;
      if (!isCurrent()) return;
      if (typeof projection !== "object" || !("model" in projection)) {
        if ((local.opticalDisc || network || local.provider === "gog") && local.projection !== undefined) {
          delete local.projection;
          session.queries.clear();
          notifyRevision(appId);
        }
        return;
      }
      contributeLocalCatalog(local.provider, projection);
      syncConsole(appId, viewer, local.provider, projection, isCurrent);
      if ((network && local.projection === projection) || ("cacheRevision" in projection && local.projection !== undefined
        && "cacheRevision" in local.projection && projection.cacheRevision === local.projection.cacheRevision)) return;
      enrichLocalRates(viewer, projection.model, () => {
        if (!isSessionCurrent() || local.projection !== projection) return;
        milestones.observe(appId, local.provider, projection.model, false, consoleHistory(local.provider, appId, projection));
        void publish(projection).then(updated => {
          if (updated && isSessionCurrent()) notifyRevision(appId);
        }).catch(() => undefined);
      });
      milestones.observe(appId, local.provider, projection.model, keepQueriesDuringRefresh, consoleHistory(local.provider, appId, projection, true));
      const published = await publish(projection);
      if (!published || !isCurrent()) return;
      local.projection = projection;
      session.viewer = viewer;
      notifyRevision(appId);
    }).catch(() => undefined).finally(() => { request.pending = false; });
  }

  function refreshRunningAchievements(appId: number, session: RunningAchievements, revalidate = false): void {
    if (session.local !== undefined) return;
    const gameId = deckyRaPresence.runningGameId(String(appId));
    if (session.ps2Optical && gameId === undefined) {
      if (session.projection !== undefined) clearRunningProjection(appId, session);
      return;
    }
    if (session.projection !== undefined && (gameId === undefined || gameId === session.projection.raGameId)) {
      if (revalidate) session.request?.refresh?.();
      return;
    }
    const pending = session.request;
    if (pending !== undefined && (pending.gameId === gameId
      || (pending.verifiedGameId !== undefined && pending.verifiedGameId === gameId))) {
      if (pending.retryQueryPublication || pending.loading || !revalidate) {
        pending.retryQueryPublication?.();
        return;
      }
    }

    clearRunningProjection(appId, session);
    if (readDeckyProviderConfigs().retroAchievements?.hasApiKey !== true) return;
    const viewer = runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.();
    if (viewer === undefined || !/^\d{17}$/u.test(viewer)) return;
    const mode = currentMode();
    const account = getDeckyAccountRevision("retroachievements");
    const request: NonNullable<RunningAchievements["request"]> = { gameId, loading: true };
    session.request = request;
    const isCurrent = () => !disposed && runningAchievements.get(appId) === session && session.request === request
      && currentMode() === mode && getDeckyAccountRevision("retroachievements") === account
      && runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString?.() === viewer;
    void (async () => {
      let projection;
      if (gameId === undefined) {
        projection = await loadDeckyNativeRetroAchievementsProjection(String(appId), mode);
      } else {
        const detail = await loadDeckyGameDetailState("retroachievements", gameId);
        if ((detail.status === "success" || detail.status === "stale") && detail.data !== undefined) {
          projection = projectNativeRetroAchievementsDetail(String(appId), gameId, mode, detail.data);
        }
      }
      if (projection?.status !== "ready" || projection.opticalDiscOwner !== undefined || !isCurrent()) return;
      const publishedGameId = projection.raGameId;
      const observed = deckyRaPresence.runningGameId(String(appId));
      if (observed !== undefined && observed !== publishedGameId) return;
      const verified = projection;
      syncComparison(viewer, verified.detailSnapshot?.game.title, isCurrent, () => retroComparisonSet([verified], mode));
      milestones.observe(appId, "retroachievements", modelForProjection(verified), !isNativePs2AchievementPlatform(verified), raHistory(verified));
      request.verifiedGameId = publishedGameId;
      const stillPlaying = () => {
        if (!isCurrent() || session.local) return false;
        const id = deckyRaPresence.runningGameId(String(appId));
        return id === publishedGameId || (id === undefined && !session.ps2Optical);
      };
      // Keep the launch identity and live Steam queries while fetching new unlocks.
      // Opening the overlay and restoring focus can fire in the same frame.
      let nextRefresh = 0;
      const refresh = async (client: typeof queryClient, background = false) => {
        const previous = session.projection ?? verified;
        if (!previous || !stillPlaying() || Date.now() < nextRefresh) return;
        nextRefresh = Infinity;
        try {
          const requested = Date.now();
          const state = await loadDeckyGameDetailState("retroachievements", publishedGameId,
            { forceRefresh: true, entryPoint: "native-ra-overlay" });
          if (!stillPlaying() || state.status !== "success" || state.isStale || !state.data) return;
          const fresh = projectNativeRetroAchievementsDetail(String(appId), publishedGameId, mode, state.data);
          if (fresh.status !== "ready" || fresh.raGameId !== publishedGameId
            || (fresh.refreshedAt !== undefined && previous.refreshedAt !== undefined && fresh.refreshedAt < previous.refreshedAt)) return;
          const changed = (a: NativeRetroAchievementsProjection, b: NativeRetroAchievementsProjection) =>
            a.earned !== b.earned || a.total !== b.total || a.achievements.some((row, i) => {
              const next = b.achievements[i];
              return !next || row.achievementId !== next.achievementId || row.isUnlocked !== next.isUnlocked
                || row.unlockedAt !== next.unlockedAt;
            });
          const updated = changed(previous, fresh);
          const resource = historySettings(viewer).enabled && state.data.canonicalSourceRevision
            ? getDeckyRetroAchievementsDataCoordinator().getResource({
              path: "API_GetGameInfoAndUserProgress.php", query: { g: publishedGameId, a: 1 },
            }) : undefined;
          const confirmed = resource?.cacheState === "live" && resource.fetchedAt >= requested
            && resource.sourceRevision === state.data.canonicalSourceRevision;
          if (updated || confirmed) {
            const model = modelForProjection(fresh);
            milestones.observe(appId, "retroachievements", model, !isNativePs2AchievementPlatform(fresh),
              { ...raHistory(fresh), origin: confirmed ? "live" : "refresh", verifiedBy: confirmed ? "retroachievements" : undefined });
            if (!updated) return;
            if (!client || !session.projection) return;
            if (!await session.queries.publish(client, appId, viewer, model, stillPlaying, session.subsets?.sets, undefined, true)
              || !stillPlaying()) return;
            session.projection = fresh;
            notifyRevision(appId);
          }
          if (background || !client) return;
          const prior = session.subsets;
          if (!prior || (prior.complete && !prior.sets.length)) return;
          const result = await loadVerifiedRaAchievementSets(fresh, stillPlaying, true);
          if (!result?.complete || !stillPlaying() || (prior.complete && prior.sets.length === result.sets.length &&
            prior.sets.every(({ projection: a }, i) => {
              const b = result.sets[i]?.projection;
              return b && a.raGameId === b.raGameId && !changed(a, b);
            }))) return;
          if (!await session.queries.publish(client, appId, viewer, modelForProjection(session.projection ?? fresh),
            stillPlaying, result.sets) || !stillPlaying()) return;
          session.subsets = result;
          notifyRevision(appId);
        } finally {
          nextRefresh = Date.now() + 5_000;
        }
      };
      request.checkMilestones = () => { void refresh(queryClient, true).catch(() => undefined); };
      const publish = async () => {
        const observedGame = deckyRaPresence.runningGameId(String(appId));
        if (!isCurrent() || (observedGame !== undefined && observedGame !== publishedGameId)) return;
        queryClient ??= findAchievementQueryClient();
        const client = queryClient;
        if (client === undefined) return;
        delete request.retryQueryPublication;
        const model = modelForProjection(verified);
        const published = await session.queries.publish(client, appId, viewer, model, isCurrent);
        if (!published || !isCurrent()) return;
        const firstMatch = session.projection === undefined && gameId === undefined;
        session.projection = verified;
        session.viewer = viewer;
        session.accountRevision = account;
        notifyRevision(appId);
        if (firstMatch) corroborateDeckyRaPresenceLaunch(String(appId), publishedGameId);

        let queued = false;
        request.refresh = () => { queued = true; };
        try {
          if (readThemedRaPlatform(verified) === undefined) return;
          const result = await loadVerifiedRaAchievementSets(verified, stillPlaying);
          if (result === undefined) return;
          const setsPublished = result.sets.length > 0
            ? await session.queries.publish(client, appId, viewer, model, stillPlaying, result.sets) : result.complete;
          if (!setsPublished || !stillPlaying()) return;
          session.subsets = result;
          notifyRevision(appId);
        } finally {
          request.refresh = () => { void refresh(client).catch(() => undefined); };
          if (queued) request.refresh();
        }
      };
      // The overlay can mount after verification but before Decky exposes Steam's query client.
      request.retryQueryPublication = () => { void publish().catch(() => undefined); };
      await publish();
    })().catch(() => undefined).finally(() => { request.loading = false; });
  }

  function matchRunningLocalShortcut(appId: number, details: unknown): RunningLocalShortcut | undefined {
    const provider = matchLocalTrophyProvider(details);
    if (provider === undefined) {
      const viewer = currentSteamViewer();
      if (viewer === undefined) return undefined;
      if (readPsnBinding(appId, viewer) !== undefined) return { provider: "psn", opticalDisc: false };
      return readXboxNetworkBinding(appId, viewer) !== undefined ? { provider: "xbox-network", opticalDisc: false } : undefined;
    }
    return {
      provider,
      opticalDisc: provider === "rpcs3"
        && isDeckyOpticalDiscShortcut(details as Parameters<typeof isDeckyOpticalDiscShortcut>[0]),
    };
  }

  function runningLocalShortcut(appId: number): RunningLocalShortcut | undefined {
    const page = activePage;
    if (page?.appId === appId && page.trophySource !== "retroachievements" && !isNetworkAchievementProvider(page.trophySource)) {
      return { provider: page.trophySource, opticalDisc: page.trophySource === "rpcs3" && page.opticalDisc };
    }
    try {
      return matchRunningLocalShortcut(appId, runtime.appDetailsStore?.GetAppDetails?.(appId));
    } catch {
      // An explicitly linked title can be resolved before Steam provides the shortcut details.
      return matchRunningLocalShortcut(appId, undefined);
    }
  }

  function isPs2OpticalLaunch(appId: number): boolean {
    const page = activePage;
    if (page?.appId === appId && page.trophySource === "retroachievements" && page.opticalDisc) return true;
    try {
      const details = runtime.appDetailsStore?.GetAppDetails?.(appId) as Parameters<typeof getDeckyOpticalDiscShortcutProvider>[0];
      return getDeckyOpticalDiscShortcutProvider(details) === "retroachievements";
    } catch {
      return false;
    }
  }

  function runningToastShortcut(appId: number, local = runningLocalShortcut(appId)): RunningToastShortcut | undefined {
    if (local !== undefined) return isNetworkAchievementProvider(local.provider) || local.provider === "gog" ? undefined
      : { provider: local.provider, opticalDisc: local.opticalDisc };
    try {
      const details = runtime.appDetailsStore?.GetAppDetails?.(appId) as Parameters<typeof isDeckyPcsx2Shortcut>[0];
      if (isDeckyPcsx2Shortcut(details) && getDeckyOpticalDiscShortcutProvider(details) === undefined
        && readDeckyProviderConfigs().retroAchievements?.hasApiKey === true) {
        return { provider: "pcsx2", opticalDisc: false };
      }
    } catch {
      // Steam can discard shortcut details between views.
    }
    return undefined;
  }

  function startEmulatorToasts(appId: number, shortcut: RunningToastShortcut, allowFirstSnapshot: boolean) {
    if (toastMode === "off") return undefined;
    if (shortcut.provider === "xenia") {
      return startXeniaAchievementToasts(appId, currentSteamViewer, allowFirstSnapshot, toastMode);
    }
    if (shortcut.provider === "rpcs3") {
      return startRpcs3TrophyToasts(appId, currentSteamViewer, allowFirstSnapshot, toastMode, shortcut.opticalDisc);
    }
    if (shortcut.provider === "shadps4") {
      return startShadPs4TrophyToasts(appId, currentSteamViewer, allowFirstSnapshot, toastMode);
    }
    return startPcsx2AchievementToasts(appId, currentSteamViewer, allowFirstSnapshot, toastMode, () => {
      const projection = readRunningProjection(appId) ?? getProjection(appId);
      return projection !== undefined && isNativePs2AchievementPlatform(projection) ? projection : undefined;
    });
  }

  const toastLaunchConfig = installEmulatorToastLaunchConfig(runtime.SteamClient?.Apps, readDeckySettings, appId => {
    if (disposed || !isShortcutAppId(runtime, appId)) return undefined;
    const viewer = currentSteamViewer();
    const shortcut = runningToastShortcut(appId);
    if (viewer === undefined || shortcut === undefined || shortcut.opticalDisc) return undefined;
    return { viewer, provider: shortcut.provider };
  }, () => emulatorToasts.size > 0);

  const steamStarts = new Map<number, { viewer: string; at: number }>();
  const stopSteamAchievementToasts = startDeckySteamAchievementToasts(currentSteamViewer, unlock => {
    const launch = steamStarts.get(unlock.appId);
    const live = !!launch && launch.viewer === currentSteamViewer() && unlock.unlockedAt >= launch.at;
    if (live) syncSteam(unlock.appId, launch.viewer);
    return live;
  });
  const unsubscribeToastMode = subscribeDeckySettings(() => {
    toastLaunchConfig.settingsChanged();
    const settings = readDeckySettings();
    const nextMode = settings.emulatorToastMode;
    if (nextMode === toastMode) return;
    toastMode = nextMode;
    for (const [appId, entry] of emulatorToasts) {
      entry.stop?.();
      const stop = startEmulatorToasts(appId, entry.shortcut, false);
      if (stop === undefined) delete entry.stop;
      else entry.stop = stop;
    }
  });

  function startRunningAchievements(appId: number, shortcut?: RunningLocalShortcut, ps2Optical?: boolean): void {
    if (!isShortcutAppId(runtime, appId)) return;
    shortcut ??= runningLocalShortcut(appId);
    const toast = runningToastShortcut(appId, shortcut);
    if (toast !== undefined && !emulatorToasts.has(appId)) {
      const stop = startEmulatorToasts(appId, toast, gameLifetimeStates.get(appId) === true);
      emulatorToasts.set(appId, { shortcut: toast, ...(stop === undefined ? {} : { stop }) });
    }
    if (!overlayDetailsPatched || runningAchievements.has(appId)) return;
    const session: RunningAchievements = {
      queries: createSteamAchievementQueryProjection(),
      ps2Optical: shortcut === undefined && (ps2Optical ?? isPs2OpticalLaunch(appId)),
    };
    runningAchievements.set(appId, session);
    // Local console listeners already watch save changes. Network providers
    // retain their own cooldown and in-flight guard, shared with the overlay.
    if (!shortcut || isNetworkAchievementProvider(shortcut.provider) || shortcut.provider === "gog") {
      const owner = currentSteamViewer();
      session.milestoneTimer = setInterval(() => {
        if (disposed || runningAchievements.get(appId) !== session || !owner
          || currentSteamViewer() !== owner || (!milestoneEnabled() && !historySettings(owner).enabled)) return;
        if (session.local) {
          if (isNetworkAchievementProvider(session.local.provider) || session.local.provider === "gog")
            refreshRunningLocal(appId, session, true);
        } else if (session.request?.checkMilestones) {
          session.request.checkMilestones();
        } else if (session.request?.gameId && !session.request.loading) {
          refreshRunningAchievements(appId, session, true);
        }
      }, shortcut?.provider === "gog" ? 5000 : 15000);
    }
    if (libraryQueryVisit?.appId === appId) clearLibraryAchievementQueries();
    installNativeOverlayPinning();
    if (shortcut !== undefined) {
      session.local ??= { ...shortcut };
      localAchievementQueries.clear();
      refreshRunningLocal(appId, session);
      return;
    }
    installNativeOverlayGuides();
    if (readDeckyProviderConfigs().retroAchievements?.hasApiKey === true) {
      refreshRunningAchievements(appId, session);
    } else {
      void loadDeckyProviderConfigs().then(() => {
        if (!disposed && runningAchievements.get(appId) === session) refreshRunningAchievements(appId, session);
      }).catch(() => undefined);
    }
  }

  function findRunningShortcut(appId: number): boolean {
    if (disposed || gameLifetimeStates.get(appId) === false || !isShortcutAppId(runtime, appId)) return false;
    try {
      return runtime.SteamUIStore?.GetFocusedWindowInstance?.()?.RunningApps?.some((app) => app.appid === appId) === true;
    } catch {
      return false;
    }
  }

  function restoreRunningAchievements(appId: number): void {
    if (pendingRunningStarts.has(appId) || !findRunningShortcut(appId)) return;
    pendingRunningStarts.add(appId);
    queueMicrotask(() => {
      pendingRunningStarts.delete(appId);
      if (findRunningShortcut(appId)) startRunningAchievements(appId);
    });
  }

  function rerenderActivePage(appId: number): void {
    if (!disposed && activePage?.appId === appId && isCurrentLibraryRootPage(appId)) {
      activePage.instance?.forceUpdate?.();
      scheduleGameInfoSync();
    }
  }

  function syncGameInfo(): void {
    if (disposed) return;
    syncSteamCatalogVisit();
    const page = activePage;
    const pageFiber = page?.instance;
    const pageHost = findSteamFiber(pageFiber?._reactInternals, (fiber) => fiber.stateNode?.nodeType === 1)?.stateNode;
    const ownerDocument = pageHost?.ownerDocument;
    if (shortcutPlayBar !== undefined) {
      if (isCurrentLibraryRootPage(shortcutPlayBar.appId)) observeShortcutPlayBar(shortcutPlayBar);
      else clearShortcutPlayBar();
    }
    const playBarPage = nativeSteamPlayBarPage && isCurrentLibraryRootPage(nativeSteamPlayBarPage.appId)
      ? nativeSteamPlayBarPage : shortcutPlayBar ?? page;
    if (playBarPage !== undefined && installAchievementPlayBar(playBarPage)) {
      playBarPage.instance?.forceUpdate?.();
    }
    if (ownerDocument !== undefined && ownerDocument !== gameInfoObservedDocument && ownerDocument.body !== null) {
      gameInfoObserver?.disconnect();
      stopNativeAchievementClassifications?.();
      stopNativeTrophyGrades?.();
      stopNativeQueryAchievementActions?.();
      gameInfoObservedDocument = ownerDocument;
      gameInfoObserver = new MutationObserver(() => {
        if (/\/tab\/GameInfo\/?$/u.test(window.location.pathname)) scheduleGameInfoSync();
      });
      gameInfoObserver.observe(ownerDocument.body, { childList: true, subtree: true });
      stopNativeAchievementClassifications = observeNativeAchievementClassifications(ownerDocument, () => {
        const currentPage = activePage;
        return currentPage?.verified === true && isCurrentLibraryAchievementListPage(currentPage.appId)
          ? getProjection(currentPage.appId)?.achievements : undefined;
      });
      stopNativeTrophyGrades = observeNativeTrophyGrades(ownerDocument, () => {
        const currentPage = activePage;
        const viewer = currentSteamViewer();
        if (currentPage === undefined || viewer === undefined || viewer !== localViewer
          || (currentPage.trophySource !== "rpcs3" && currentPage.trophySource !== "shadps4"
            && currentPage.trophySource !== "psn")) return undefined;
        const isList = isCurrentLibraryAchievementListPage(currentPage.appId);
        // Local emulator lists have their own observer on the native list, even when opened directly.
        if (isList && currentPage.trophySource !== "psn") return undefined;
        const path = window.location.pathname;
        const isYourStuff = isCurrentLibraryRootPage(currentPage.appId)
          && (path.endsWith("/tab/YourStuff") || path.endsWith("/tab/YourStuff/"));
        if (!isList && !isYourStuff) return undefined;
        const psn = currentPage.trophySource === "psn" ? readPsnLibrary(currentPage.appId) : undefined;
        const model = psn?.model ?? readLocalLibraryModel(currentPage);
        return model === undefined ? undefined : { model, isList, isPs5: psn?.isPs5 === true };
      }, ownerDocument.body, subscribeNativeRaPinning);
      stopNativeQueryAchievementActions = observeNativeQueryAchievementActions(ownerDocument, () => {
        const currentPage = activePage;
        if (!currentPage?.verified) return undefined;
        const appId = currentPage.appId;
        return isCurrentLibraryAchievementListPage(appId)
          || window.location.pathname.endsWith(`/app/${appId}/tab/YourStuff`) ? appId : undefined;
      }, resolveNativePinTarget);
    }
    if (page?.verified && page.trophySource === "retroachievements" && isCurrentLibraryRootPage(page.appId)
      && /\/tab\/YourStuff\/?$/u.test(window.location.pathname)) {
      const projection = getProjection(page.appId);
      const viewer = currentSteamViewer();
      if (projection !== undefined && viewer !== undefined
        && areNativeRaAchievementSetsMastered([{ projection, model: modelForProjection(projection) }])) {
        loadLibraryAchievementSets(projection, viewer);
      }
    }
  }

  function isCurrentGameInfoPage(page: ActivePage): boolean {
    return isCurrentLibraryRootPage(page.appId) && /\/tab\/GameInfo\/?$/u.test(window.location.pathname);
  }

  function scheduleGameInfoSync(): void {
    if (disposed || gameInfoSyncTimer !== undefined) return;
    gameInfoSyncTimer = setTimeout(() => {
      gameInfoSyncTimer = undefined;
      syncGameInfo();
    }, 80);
  }

  function loadForPage(appId: number, revalidateOnEntry = false): void {
    if (activePage?.appId === appId && activePage.trophySource !== "retroachievements") return;
    const page = activePage?.appId === appId ? activePage : undefined;
    const viewerChanged = page !== undefined && bindRaLibraryViewer(page, currentSteamViewer());
    const mode = currentMode();
    if (attempts.get(appId)?.mode === mode) return;
    const attempt = { mode };
    attempts.set(appId, attempt);
    unavailableAppIds.delete(appId);
    void loadDeckyNativeRetroAchievementsProjection(
      String(appId),
      mode,
      revalidateOnEntry || viewerChanged ? { revalidateOnEntry: true } : undefined,
    ).then((result) => {
      if (disposed || currentMode() !== mode || attempts.get(appId) !== attempt) return;
      if (result.status === "ready" && result.appId === String(appId)) {
        managedAppIds.add(appId);
        if (page !== undefined && activePage === page) {
          page.verified = true;
          const projection = getProjection(appId);
          if (projection !== undefined) publishAchievementQueries(page, projection);
        }
        notifyRevision(appId);
        rerenderActivePage(appId);
      } else {
        attempts.delete(appId);
        unavailableAppIds.add(appId);
        notifyRevision(appId);
      }
    }).catch(() => {
      if (disposed || attempts.get(appId) !== attempt) return;
      attempts.delete(appId);
      unavailableAppIds.add(appId);
      notifyRevision(appId);
    });
  }

  function installStorePatches(): void {
    const detailsStore = runtime.appDetailsStore;
    if (!overlayDetailsPatched && detailsStore !== undefined && typeof detailsStore.GetAppDetails === "function") {
      try {
        patches.push(afterPatch(detailsStore, "GetAppDetails", ([rawAppId], nativeDetails: unknown) => {
          const appId = toAppId(rawAppId);
          if (appId === undefined || typeof nativeDetails !== "object" || nativeDetails === null) return nativeDetails;
          if (!overlayPinningPatched) installNativeOverlayPinning();
          if (!runningAchievements.has(appId)) {
            restoreRunningAchievements(appId);
            if (!pendingRunningStarts.has(appId)) return nativeDetails;
          }
          revisionFor(appId)?.get();
          const session = runningAchievements.get(appId);
          if (session === undefined) return nativeDetails;
          // The launch notification may arrive before Steam has the details.
          if (session.local === undefined) {
            const shortcut = matchRunningLocalShortcut(appId, nativeDetails);
            if (shortcut !== undefined) {
              clearRunningProjection(appId, session);
              localAchievementQueries.clear();
              session.local = { ...shortcut };
            }
          }
          if (session.local !== undefined) {
            refreshRunningLocal(appId, session);
            const achievements = readRunningLocalModel(session);
            return achievements === undefined ? nativeDetails : { ...nativeDetails, achievements };
          }
          const projection = readRunningProjection(appId);
          return projection === undefined ? nativeDetails : { ...nativeDetails, achievements: modelForProjection(projection) };
        }));
        overlayDetailsPatched = true;
      } catch {
        // An unsupported Steam overlay must leave the library integrations usable.
      }
    }
    if (detailsPatched && personalPatched && progressPatched) return;
    const progressCache = runtime.appAchievementProgressCache;
    const personalStore = personalPatched ? undefined : findSteamPersonalAchievementsStore();
    if (!detailsPatched && detailsStore !== undefined && typeof detailsStore.GetAchievements === "function") {
      patches.push(replacePatch(detailsStore, "GetAchievements", ([rawAppId]) => {
        const appId = toAppId(rawAppId);
        if (appId === undefined || !isShortcutAppId(runtime, appId)) return callOriginal;
        return getModel(appId) ?? callOriginal;
      }));
      detailsPatched = true;
    }
    if (!personalPatched && personalStore !== undefined) {
      patches.push(replacePatch(personalStore, "GetMyAchievements", ([rawAppId]) => {
        const appId = toAppId(rawAppId);
        if (appId === undefined || !isShortcutAppId(runtime, appId)) return callOriginal;
        revisionFor(appId)?.get();
        const model = getModel(appId);
        if (model === undefined) {
          if ((activePage?.appId === appId && activePage.trophySource !== "retroachievements") || !managedAppIds.has(appId)) return callOriginal;
          if (!unavailableAppIds.has(appId)) {
            loadForPage(appId);
            return { loading: true };
          }
          return unavailableAchievementsResponse;
        }
        return toNativeSteamPersonalAchievementResponse(model);
      }));
      patches.push(replacePatch(personalStore, "GetGlobalAchievements", ([rawAppId]) => {
        const appId = toAppId(rawAppId);
        if (appId === undefined || !isShortcutAppId(runtime, appId)) return callOriginal;
        revisionFor(appId)?.get();
        const model = getModel(appId);
        if (model === undefined) {
          if ((activePage?.appId === appId && activePage.trophySource !== "retroachievements") || !managedAppIds.has(appId)) return callOriginal;
          if (!unavailableAppIds.has(appId)) {
            loadForPage(appId);
            return { loading: true };
          }
          return unavailableAchievementsResponse;
        }
        return toNativeSteamGlobalAchievementResponse(model);
      }));
      personalPatched = true;
    }
    if (!progressPatched && progressCache !== undefined && typeof progressCache.GetAchievementProgress === "function") {
      patches.push(replacePatch(progressCache, "GetAchievementProgress", ([rawAppId]) => {
        const appId = toAppId(rawAppId);
        if (appId === undefined || !isShortcutAppId(runtime, appId)) return callOriginal;
        const model = getModel(appId);
        if (model !== undefined) return toNativeSteamAchievementProgressPercentage(model);
        return callOriginal;
      }));
      if (typeof progressCache.BGameHasAchievements === "function") {
        patches.push(replacePatch(progressCache, "BGameHasAchievements", ([rawAppId]) => {
          const appId = toAppId(rawAppId);
          if (appId === undefined || !isShortcutAppId(runtime, appId)) return callOriginal;
          const model = getModel(appId);
          if (model !== undefined) return model.nTotal > 0;
          return managedAppIds.has(appId) ? false : callOriginal;
        }));
      }
      progressPatched = true;
    }
  }

  function installPagePatch(): void {
    if (pagePatched) return;
    const pageClass = findSteamLibraryPageClass();
    if (pageClass === undefined) return;
    patches.push(afterPatch(pageClass.prototype, "GetSections", function (this: SteamLibraryPageInstance, [rawOverview, rawDetails], originalSections) {
      installStorePatches();
      const overview = rawOverview as SteamAppOverview;
      const appId = toAppId(overview?.appid);
      if (appId === undefined || !isNativeSteamShortcutOverview(overview, appId)) {
        if (appId !== undefined && isCurrentLibraryRootPage(appId)) {
          nativeSteamPlayBarPage = overview.app_type === 1 ? {
            appId,
            instance: this,
            hasAchievementSection: originalSections instanceof Set && originalSections.has("achievements"),
          } : undefined;
          if (nativeSteamPlayBarPage !== undefined) scheduleGameInfoSync();
        }
        if (activePage !== undefined && (activePage.instance === this || (appId !== undefined && isCurrentLibraryRootPage(appId)))) {
          clearLibraryAchievementQueries();
          clearLocalLibrary();
          activePage = undefined;
        }
        return originalSections;
      }
      const renderedDetails = rawDetails as NativeShortcutDetails | undefined;
      const isRoot = isCurrentLibraryRootPage(appId);
      if (isRoot) {
        nativeSteamPlayBarPage = undefined;
        if (shortcutPlayBar?.appId !== appId || shortcutPlayBar.instance !== this) {
          clearShortcutPlayBar();
          shortcutPlayBar = { appId, instance: this };
          scheduleGameInfoSync();
        }
        const previous = shortcutPlayBar.rendered;
        if (previous !== undefined && renderedDetails !== undefined
          && nativeShortcutLaunchIdentity(previous) !== nativeShortcutLaunchIdentity(renderedDetails)) {
          shortcutPlayBar.storeRevision = undefined;
          shortcutPlayBar.steamDetails = undefined;
        }
        shortcutPlayBar.rendered = renderedDetails;
      }
      const shortcutDetails = isRoot && renderedDetails?.unAppID !== appId
        ? readPlayBarShortcutDetails(appId, renderedDetails) : renderedDetails;
      if (shortcutDetails === undefined || (shortcutDetails.unAppID !== appId
        && !(isRoot && shortcutDetails.unAppID === undefined && shortcutDetails.strShortcutExe))) return originalSections;
      const viewer = currentSteamViewer();
      const trophySource = matchLocalTrophyProvider(shortcutDetails)
        ?? (viewer !== undefined && readPsnBinding(appId, viewer) !== undefined ? "psn"
          : viewer !== undefined && readXboxNetworkBinding(appId, viewer) !== undefined ? "xbox-network" : "retroachievements");
      const identity = nativeShortcutIdentity(overview, shortcutDetails);
      const previousIdentity = shortcutIdentities.get(appId);
      if (trophySource === "retroachievements" && previousIdentity !== undefined && previousIdentity !== identity) {
        invalidateDeckyRaShortcutHashMatch(String(appId));
        const previousGameId = readDeckyNativeRetroAchievementsProjection(String(appId), currentMode())?.raGameId;
        if (previousGameId !== undefined) invalidateDeckyRetroAchievementsMasteredGameDetail(previousGameId);
        invalidateDeckyNativeRetroAchievementsProjection(String(appId));
        attempts.delete(appId);
        unavailableAppIds.delete(appId);
        notifyRevision(appId);
      }
      shortcutIdentities.set(appId, identity);
      const mode = currentMode();
      const newPageVisit = activePage?.appId !== appId || activePage.instance !== this;
      if (activePage?.appId !== appId || activePage.identity !== identity
        || (newPageVisit && !isCurrentLibraryAchievementListPage(appId))
        || activePage.trophySource !== trophySource || (trophySource === "retroachievements" && activePage.mode !== mode)) {
        clearLibraryAchievementQueries();
        clearLocalLibrary();
        attempts.delete(appId);
        unavailableAppIds.delete(appId);
        activePage = {
          appId, instance: this, identity, shortcutDetails, trophySource, mode, verified: false,
          opticalDisc: isDeckyOpticalDiscShortcut(shortcutDetails),
        };
      }
      if (hasEmulatorSetupNotice(trophySource) || activePage.opticalDisc || canShowPlayBarAchievements(appId)
        || readPlayBarPsnMatch(appId) !== undefined || readPlayBarXboxMatch(appId) !== undefined) {
        scheduleGameInfoSync();
      }
      // Steam can remount its library host on the way into My Achievements.
      // Keep the same game's verified projection and grouped queries on that transition.
      activePage.instance = this;
      if (trophySource !== "retroachievements") {
        if (isCurrentGameInfoPage(activePage)) scheduleGameInfoSync();
        const model = getModel(appId);
        if (!detailsPatched || !personalPatched) return originalSections;
        const sections = withNativeSteamAchievementsSection(originalSections, overview, appId, model);
        return withNativeSteamRecentActivitySection(sections, overview, appId,
          hasNativeLocalActivityItems(readLocalLibraryModel(activePage)));
      }
      const viewerChanged = bindRaLibraryViewer(activePage, viewer);
      if (!activePage.verified) {
        // The backend shortcut identity includes platform tags that are absent from app details.
        // Recheck it on each page mount before showing any previously committed projection.
        loadForPage(appId, newPageVisit || viewerChanged);
        return originalSections;
      }
      const projection = getProjection(appId);
      if (projection === undefined) {
        loadForPage(appId);
        return originalSections;
      }
      // The route can repaint after Decky's client bindings become available.
      publishAchievementQueries(activePage, projection);
      const model = getModel(appId);
      if (!detailsPatched || !personalPatched || model === undefined) {
        return originalSections;
      }
      const achievementSections = withNativeSteamAchievementsSection(originalSections, overview, appId, model);
      const activitySections = withNativeSteamRecentActivitySection(
        achievementSections,
        overview,
        appId,
        getNativeRetroAchievementsActivityItems(projection.achievements).length > 0,
      );
      return withNativeSteamCommunitySection(
        activitySections,
        overview,
        appId,
        projection.detailSnapshot !== undefined,
      );
    }));
    pagePatched = true;
  }

  const activityStyles = findNativeActivityStyles();
  let communityPrimitives = findSteamCommunitySectionPrimitives();

  function renderShortcutActivity(page: ActivePage, projection: NativeRetroAchievementsProjection | undefined): ReactElement | undefined {
    const source = page.trophySource;
    const local = source === "retroachievements" ? undefined : readLocalLibraryProjection(page);
    const items = source === "retroachievements"
      ? getNativeRetroAchievementsActivityItems(projection?.achievements ?? [])
      : local === undefined ? []
        : getNativeLocalActivityItems(local.queryBase ?? local.model, local.querySubsets ?? [], localTrophyProviders[source].adapter);
    const model = projection ? modelForProjection(projection) : local?.model;
    const viewer = currentSteamViewer();
    const summary = model && viewer && readLibraryOption(viewer, "summaries")
      ? shortcutSessionSummary(items, shortcutTime.lastSession(page.appId), model, source === "retroachievements") : undefined;
    if (items.length === 0 && !summary) return undefined;
    return createElement(DeckyNativeRetroAchievementsActivity, {
      appId: page.appId, items, source, styles: activityStyles, summary,
      ...steamActivityActor(runtime.friendStore, currentSteamViewer()),
    });
  }

  function renderShortcutCommunity(projection: NativeRetroAchievementsProjection | undefined): ReactElement | undefined {
    if (projection?.detailSnapshot === undefined) return undefined;
    communityPrimitives ??= findSteamCommunitySectionPrimitives();
    return createElement(DeckyRetroAchievementsCommunityResource, {
      key: projection.raGameId, projection, viewer: currentSteamViewer(), snapshot: projection.detailSnapshot,
      primitives: communityPrimitives ?? fallbackCommunitySections,
      ...(projection.achievementsAvailableSince === undefined ? {} : { achievementsAvailableSince: projection.achievementsAvailableSince }),
    });
  }

  function readLibrarySettings(appId: number): LibrarySettings | undefined {
    const viewer = currentSteamViewer();
    if (!viewer || disposed || !isCurrentLibraryRootPage(appId)) return;
    if (isOwnNativeSteamGame(appId, viewer)) {
      return { viewer, system: "steam", stats: true, hidden: true, style: renderSteamAchievementStyleToggle };
    }
    const page = activePage;
    if (page?.appId !== appId) return;
    const source = page.trophySource;
    if (source === "retroachievements") {
      const base = page.verified ? getProjection(appId) : undefined;
      if (!base) return;
      const system = raGlobalStatsSystem(base, readLibraryAchievementSets, true);
      if (!system) return;
      return { viewer, system, stats: !!raGlobalStatsSystem(base, readLibraryAchievementSets),
        hidden: false, style: findNativeRaConsoleTheme(base)?.render };
    }
    const model = readLocalLibraryModel(page);
    const system = localGlobalStatsSystem(appId, viewer, source, model, true);
    if (!system) return;
    const ps = source === "psn" ? readPsnLibrary(appId)?.platform ?? readPsnTrophyStyle(readPsnBinding(appId, viewer)) : undefined;
    const style = source === "psn" ? ps && psnStyleToggles[ps] : ({
      rpcs3: renderRpcs3StyleToggle, shadps4: renderShadPs4StyleToggle,
      xenia: renderXeniaBladesToggle, gog: renderGogStyleToggle, "xbox-network": renderXboxNetworkStyleToggle,
    })[source];
    return { viewer, system, style, ...(ps ? { psnPlatform: ps } : {}), hidden: true, stats: !!localGlobalStatsSystem(appId, viewer, source, model) };
  }

  // Anchor to Steam's own Manage group. Other plugins can add, remove or
  // reorder siblings without changing which menu we decorate.
  let gearPatched = false;
  function installLibraryGear() {
    if (gearPatched || !MenuItem) return;
    const menu = findNativeLibraryBinding(value => typeof value === "function"
      && typeof value.prototype?.BuildManageSubmenu === "function"
      && typeof value.prototype?.GetTargetApps === "function"
      && typeof value.prototype?.GetCollectionManagementActions === "function") as { prototype: object } | undefined;
    if (!menu) return;
    interface AppMenu {
      props: { overview?: { appid?: number }; bInGamepadUI?: boolean; omitPrimaryAction?: boolean; ownerWindow?: Window };
    }
    patches.push(afterPatch(menu.prototype, "BuildManageSubmenu", function (this: AppMenu, [apps], group) {
      const props = this.props;
      const appId = props.overview?.appid;
      if (!group || group.key === "ac-system-menu" || !appId || !props.bInGamepadUI || !props.omitPrimaryAction || !Array.isArray(apps)
          || apps.length !== 1 || apps[0]?.appid !== appId || !isCurrentLibraryRootPage(appId)) return group;
      const owner = props.ownerWindow ?? window;
      const viewer = currentSteamViewer();
      if (!viewer || !readLibrarySettings(appId)) return group;
      const origin = owner.document.querySelector<HTMLElement>(".gpfocus:not(.contextMenuItem)");
      const select = () => {
        // Steam dismisses the menu and restores its opener after onSelected.
        owner.requestAnimationFrame(() => {
          if (disposed || currentSteamViewer() !== viewer || !isCurrentLibraryRootPage(appId)) return;
          const settings = readLibrarySettings(appId);
          const target = origin?.isConnected ? origin : owner.document.querySelector<HTMLElement>(".gpfocus:not(.contextMenuItem), [data-ac-library-gear]");
          if (settings) openLibrarySettings(settings, target);
        });
      };
      return createElement(Fragment, { key: "ac-system-menu" }, group,
        createElement(MenuItem, { key: "ac-system-settings", onSelected: select }, "Achievement Companion"));
    }));
    gearPatched = true;
  }

  function readGameInfoModel(appId: number): NativeGameInfoModel | undefined {
    const overview = runtime.appStore?.GetAppOverviewByAppID(appId);
    if (overview?.appid !== appId || !overview.display_name || !isCurrentLibraryRootPage(appId)) return undefined;
    const page = activePage?.appId === appId ? activePage : undefined;
    const shortcut = isNativeSteamShortcutOverview(overview, appId);
    const viewer = currentSteamViewer();
    if (shortcut ? page === undefined : overview.app_type !== 1 || !viewer || !readLibraryOption(viewer, "metadata")) return undefined;
    const source = page?.trophySource;
    const ra = source === "retroachievements" && page?.verified ? getProjection(appId) : undefined;
    if (shortcut && source === "retroachievements" && ra === undefined) return undefined;
    const psn = source === "psn" && viewer !== undefined ? readPsnLibrary(appId) ?? readSavedPsnProgress(appId, viewer) : undefined;
    const xbox = source === "xbox-network" ? readXboxNetworkLibrary(appId) : undefined;
    const xboxBinding = source === "xbox-network" && viewer !== undefined ? readXboxNetworkBinding(appId, viewer) : undefined;
    const psnBinding = source === "psn" && viewer !== undefined ? readPsnBinding(appId, viewer) : undefined;
    const psnStyle = psn?.platform ?? readPsnTrophyStyle(psnBinding);
    const names = { retroachievements: "RetroAchievements", psn: "PlayStation Network", "xbox-network": "Xbox Network",
      rpcs3: "RPCS3", shadps4: "shadPS4", xenia: "Xenia Canary", gog: "GOG · Heroic" } as const;
    const playstation = { ps3: "PlayStation 3", ps4: "PlayStation 4", ps5: "PlayStation 5" } as const;
    const xboxPlatforms = { Xbox360: "Xbox 360", XboxOne: "Xbox One", XboxSeries: "Xbox Series X|S", PC: "PC" } as Readonly<Record<string, string>>;
    const xboxEditions = xboxBinding?.legacy ? ["Xbox 360"] : [...new Set((xboxBinding?.platforms ?? [])
      .map(value => xboxPlatforms[value]).filter((value): value is string => !!value))];
    const xboxPlatform = xboxEditions.length === 1 ? xboxEditions[0] : undefined;
    const psnEditions = [...new Set(psnBinding?.platforms.map(code =>
      ({ PS3: "PlayStation 3", PS4: "PlayStation 4", PS5: "PlayStation 5", PSVITA: "PlayStation Vita" } as Record<string, string>)[code])
      .filter((name): name is string => !!name))];
    const platform = ra?.platformLabel?.trim() || (source === "psn" ? (psnStyle === undefined ? undefined : playstation[psnStyle]) : source === "xbox-network" ? xboxPlatform
      : source === "rpcs3" ? playstation.ps3 : source === "shadps4" ? playstation.ps4 : source === "xenia" ? "Xbox 360"
      : source === "gog" || !shortcut ? "PC" : undefined);
    const provider = source === undefined ? "Steam" : names[source];
    const native = source === "xenia" ? readDeckyXeniaLibraryProjection(appId)
      : source === "rpcs3" ? readDeckyRpcs3LibraryProjection(appId) : source === "shadps4" ? readDeckyShadPs4LibraryProjection(appId) : undefined;
    const model = psn?.model ?? (page === undefined ? undefined : readLocalLibraryModel(page));
    const local = viewer !== undefined && page !== undefined && (source === "rpcs3" || source === "shadps4" || source === "xenia")
      ? { appId, viewer, provider: source, identity: page.identity,
        isCurrent: () => !disposed && activePage === page && isCurrentGameInfoPage(page) && currentSteamViewer() === viewer } : undefined;
    const customHero = runtime.appStore?.GetCustomHeroImageURLs?.(overview) ?? [];
    const steamHero = shortcut ? [] : getSteamAchievementHeroBackdropSources(appId, [], [runtime.appDetailsStore?.GetHeroImage?.(overview)?.strHeroURL]).map(item => item.url);
    const earned = model?.nAchieved ?? ra?.earned;
    const total = model?.nTotal ?? ra?.total;
    const achievements = earned !== undefined && total !== undefined && total > 0
      ? nativeSteamText(source === "psn" || source === "rpcs3" || source === "shadps4" ? "playStationTrophiesEarned" : "achievementProgress", {
        earned: formatNativeSteamNumber(earned), total: formatNativeSteamNumber(total),
      }) : undefined;
    const date = ra?.releaseDate;
    const releaseDate = ra?.releaseDateGranularity === "year" ? date?.slice(0, 4)
      : ra?.releaseDateGranularity === "month" ? date?.slice(0, 7) : date;
    const rawProgress = !shortcut ? runtime.appDetailsStore?.GetAchievements(appId) as NativeSteamAchievements | undefined : undefined;
    if (viewer !== undefined && isOwnNativeSteamGame(appId, viewer)) {
      cloudNativeCatalog("steam", String(appId), rawProgress).forEach(contributeCloudCatalog);
    }
    const steamAchievements = rawProgress && typeof rawProgress.nAchieved === "number" && typeof rawProgress.nTotal === "number" && rawProgress.nTotal > 0
      ? nativeSteamText("achievementProgress", { earned: formatNativeSteamNumber(rawProgress.nAchieved), total: formatNativeSteamNumber(rawProgress.nTotal) }) : undefined;
    return { appId, steam: !shortcut, platform, provider, local,
      title: psn?.title ?? xbox?.title ?? xboxBinding?.title ?? native?.title ?? ra?.title ?? overview.display_name,
      cover: readNativeAchievementHeroSteamDetails(runtime, appId, shortcutTime).portraitArtwork ?? ra?.boxArtImageUrl ?? xbox?.artworkUrl,
      hero: [...customHero, ...steamHero], releaseDate, developer: ra?.developer, publisher: ra?.publisher, genre: ra?.genre,
      since: ra?.achievementsAvailableSince, achievements: achievements ?? steamAchievements,
      titleId: psn?.collection ? undefined : psnBinding?.npwr ?? xboxBinding?.id ?? (source === "gog" ? readGogLibrary(appId)?.titleId : undefined),
      gamerscore: xbox?.gamerscore ?? (source === "xenia" ? readDeckyXeniaLibraryProjection(appId)?.gamerscore : undefined),
      platforms: source === "xbox-network" ? xboxEditions : source === "psn" && !platform ? psnEditions : undefined, raId: ra?.raGameId,
      sets: psn?.collection, gogId: source === "gog" ? readGogLibrary(appId)?.titleId : undefined };
  }

  function readProviderLibraryTab(appId: number, tab: "WhatsNew" | "YourStuff" | "Community" | "GameInfo"): ReactElement | undefined {
    if (tab === "GameInfo") {
      if (disposed || !window.location.pathname.replace(/\/$/u, "").endsWith(`/app/${appId}/tab/GameInfo`)) return undefined;
      const model = readGameInfoModel(appId);
      return model === undefined ? undefined : createElement(NativeGameInfo, {
        key: `${appId}:${currentSteamViewer() ?? ""}:${model.local?.identity ?? model.provider}`, model,
      });
    }
    const page = activePage;
    if (disposed || page?.appId !== appId || !isCurrentLibraryRootPage(appId)) return undefined;
    const projection = page.trophySource === "retroachievements" && page.verified ? getProjection(appId) : undefined;
    if (tab === "YourStuff") return renderYourStuffSummary(appId);
    return tab === "Community" ? renderShortcutCommunity(projection) : renderShortcutActivity(page, projection);
  }

  function readShortcutMilestones(appId: number, viewer: string) {
    const page = activePage;
    if (disposed || page?.appId !== appId || viewer !== currentSteamViewer() || !isCurrentLibraryRootPage(appId)) return;
    if (page.trophySource === "retroachievements") {
      const base = page.verified && getProjection(appId);
      if (!base) return;
      const verified = readLibraryAchievementSetResult(base);
      const models = [modelForProjection(base), ...(verified?.sets.map(set => set.model) ?? [])];
      return shortcutGameMilestones(page.trophySource, models, verified?.complete === true, providerAchievementIcon);
    }
    const model = viewer === localViewer && readLocalLibraryModel(page);
    if (model) return shortcutGameMilestones(page.trophySource, [model], true, providerAchievementIcon);
  }

  function renderYourStuffMastery(appId: number): ReactElement | undefined {
    const projection = activePage?.appId === appId && activePage.verified ? getProjection(appId) : undefined;
    const viewer = currentSteamViewer();
    if (projection === undefined || viewer === undefined || !isCurrentLibraryRootPage(appId)) return undefined;
    const verified = readLibraryAchievementSetResult(projection);
    if (verified?.complete !== true) return undefined;
    const groups = [{ projection, model: modelForProjection(projection) }, ...verified.sets];
    if (!areNativeRaAchievementSetsMastered(groups)) return undefined;
    return createElement(Fragment, null,
      createElement("style", null, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS),
      createElement(NativeAchievementMasteryFoil, { identity: { appid: appId, steamid: viewer }, models: groups.map(group => group.model) }));
  }

  function observeMedia(appId: number, notify: (id?: string) => void) {
    if (!isShortcutAppId(runtime, appId)) return;
    return observeShortcutMedia(appId, discoverAchievementQueryClient(),
      id => runtime.appStore?.GetAppOverviewByAppID(id), notify);
  }

  function observeYourStuffLibraryArtwork(pane: HTMLElement, appId: number): () => void {
    return observeNativeAchievementArtwork(pane, appId, id => isShortcutAppId(runtime, id), subscribeNativeRaPinning, "your-stuff");
  }

  interface LibraryTab {
    readonly id: string;
    readonly title: string;
    readonly content?: ReactElement;
  }

  function enhanceShortcutLibraryTabs(tabs: readonly LibraryTab[], page: ActivePage): readonly LibraryTab[] {
    if (!["WhatsNew", "YourStuff"].every(id => tabs.some(tab => tab.id === id))) return tabs;
    const projection = page.trophySource === "retroachievements" && page.verified ? getProjection(page.appId) : undefined;
    if (projection === undefined && (page.trophySource === "retroachievements" || readLocalLibraryModel(page) === undefined)) return tabs;
    return tabs.map(tab => {
      if (tab.id === "YourStuff" && tab.content != null) {
        return { ...tab, content: createElement(NativeYourStuffArtwork, {
          key: page.appId, appId: page.appId, subscribe: subscribeNativeRaPinning, children: tab.content,
        }) };
      }
      if (tab.id === "WhatsNew") {
        const activity = renderShortcutActivity(page, projection);
        if (activity !== undefined) return { ...tab, content: replaceLibraryTabFeed(tab.content, activity, true) };
      }
      if (tab.id === "Community") {
        const community = renderShortcutCommunity(projection);
        if (community !== undefined) return { ...tab, content: replaceLibraryTabFeed(tab.content, community, false) };
      }
      return tab;
    });
  }

  interface LibraryTabProps {
    readonly tabs?: readonly LibraryTab[];
    readonly activeTab?: string;
    readonly onShowTab?: (tabId: string) => void;
  }

  // On Vite clients Decky can resolve the inner function instead of the
  // memo component Steam actually renders. Resolve the component referenced
  // by the library tab host without depending on its minified export name.
  function libraryTabsTarget() {
    if (typeof Tabs?.type === "function") return Tabs;
    const runtime = globalThis as { DFL?: {
      findModuleScopeByVar?: (match: (value: unknown) => boolean) => Record<string, unknown> | undefined;
    } };
    let key: string | undefined;
    const scope = runtime.DFL?.findModuleScopeByVar?.(value => {
      if (typeof value !== "function") return false;
      const source = Function.prototype.toString.call(value);
      if (!source.includes("fnOnCancelFromTabHeader") || !source.includes("autoFocusContents")
          || !source.includes("GamepadUI.App.Tab")) return false;
      key = /\(([\w$]+),\{canBeHeaderBackground:/u.exec(source)?.[1];
      return !!key;
    });
    const target = key ? scope?.[key] as { $$typeof?: symbol; type?: unknown } | undefined : undefined;
    return target?.$$typeof === Symbol.for("react.memo") && typeof target.type === "function" ? target : undefined;
  }

  // Like Up Next, this tab belongs to the library page, not Steam's route table.
  let selectedMilestones: { appId: number; viewer: string; native: string | undefined } | undefined;
  function withMilestones(props: LibraryTabProps): LibraryTabProps {
    const tabs = props.tabs;
    const index = tabs?.findIndex(tab => tab.id === "YourStuff") ?? -1;
    if (!tabs || index < 0 || !tabs.some(tab => tab.id === "WhatsNew") || tabs.some(tab => tab.id === "acMilestones")) return props;
    const steam = nativeSteamPlayBarPage;
    const page = steam ?? activePage;
    if (!page || !isCurrentLibraryRootPage(page.appId) || !milestoneEnabled()) {
      selectedMilestones = undefined;
      return props;
    }
    const { appId } = page;
    const viewer = currentSteamViewer();
    if (!viewer || (steam ? !canShowPlayBarAchievements(appId) : !readLibrarySettings(appId))) return props;
    if (selectedMilestones && (selectedMilestones.appId !== appId || selectedMilestones.viewer !== viewer ||
      selectedMilestones.native !== props.activeTab)) selectedMilestones = undefined;
    const tab = { id: "acMilestones", title: nativeSteamText("milestones"),
      content: createElement(GameMilestones, { key: viewer + ":" + appId, appId, viewer,
        readShortcut: steam ? undefined : readShortcutMilestones, subscribe: subscribeNativeRaPinning }) };
    const augmented = [...tabs.slice(0, index + 1), tab, ...tabs.slice(index + 1)];
    // Native games memoize the tab panel. Updating only the page instance
    // moves the highlight but leaves the previous content mounted.
    if (steam) return { ...props, tabs: augmented };
    return { ...props, tabs: augmented,
      ...(selectedMilestones ? { activeTab: tab.id } : {}),
      onShowTab: id => {
        if (id === tab.id) {
          selectedMilestones = { appId, viewer, native: props.activeTab };
          page.instance?.forceUpdate?.();
        } else {
          const leaving = !!selectedMilestones;
          selectedMilestones = undefined;
          props.onShowTab?.(id);
          if (leaving) page.instance?.forceUpdate?.();
        }
      } };
  }

  function installLibraryTabsPatch(): void {
    if (libraryTabsPatched) return;
    const target = libraryTabsTarget();
    if (!target) return;
    patches.push(beforePatch(target, "type", (args: unknown[]) => {
      const props = args[0] as LibraryTabProps | undefined;
      if (props === undefined) return;
      if (Array.isArray(props.tabs) && props.tabs.some((tab) => tab.id === "achievements")) {
        args[0] = { ...props, tabs: enhanceMyAchievements(props.tabs) };
        return;
      }
      args[0] = withMilestones(enhanceLibraryTabsProps(props));
    }));
    libraryTabsPatched = true;
  }

  function shouldHideLibraryTab(appId: number, tab: "Community" | "GameInfo"): boolean {
    const page = activePage;
    return !disposed && page?.appId === appId && isCurrentLibraryRootPage(appId)
      && page.trophySource !== "retroachievements"
      && tab === "Community";
  }

  function enhanceLibraryTabsProps(props: LibraryTabProps): LibraryTabProps {
    const page = activePage;
    if (page === undefined || !isCurrentLibraryRootPage(page.appId) || !Array.isArray(props.tabs)) return props;
    // Current Steam renders the feeds through NativeLibraryProviderTab.
    const providerTabs = typeof Tabs?.type === "function" ? enhanceShortcutLibraryTabs(props.tabs, page) : props.tabs;
    if (page.trophySource !== "retroachievements") {
      const tabs = providerTabs;
      const isLibraryTabBar = ["WhatsNew", "YourStuff"].every(id => tabs.some(tab => tab.id === id));
      if (isLibraryTabBar) {
        // Leave an already-open native tab usable until the user leaves it.
        const isOpen = (tabId: string) => props.activeTab === tabId
          || window.location.pathname.replace(/\/$/u, "").endsWith("/tab/" + tabId);
        const visible = tabs.filter(tab => tab.id !== "Community" && tab.id !== "GameInfo"
          || !shouldHideLibraryTab(page.appId, tab.id) || isOpen(tab.id));
        if (visible.length !== props.tabs.length || tabs !== props.tabs) return { ...props, tabs: visible };
      }
      return props;
    }
    const projection = page.verified ? getProjection(page.appId) : undefined;
    if (projection?.detailSnapshot === undefined) {
      return providerTabs === props.tabs ? props : { ...props, tabs: providerTabs };
    }
    const tabs = withNativeUpNextTab(
      providerTabs,
      createElement(DeckyNativeUpNext, { projection, resolvePinAppId: (gameId) => {
        if (readLibraryAchievementSets(projection)?.some(set => set.projection.raGameId === gameId)) return page.appId;
        const viewer = currentSteamViewer();
        return viewer === undefined ? undefined : findDeckyNativeRetroAchievementsAppId(gameId, projection.mode, viewer);
      } }),
    );
    if (tabs !== providerTabs) {
      if (page.upNextSelected && page.nativeTabOnUpNextSelect !== props.activeTab) {
        page.upNextSelected = false;
      }
      if (readNativeAchievementJumpReturn(page.appId, "up-next") !== undefined) {
        page.upNextSelected = true;
        page.nativeTabOnUpNextSelect = props.activeTab;
      }
      // Steam's route hook has no registered destination for this injected
      // tab. Keep the underlying route on its current valid native tab,
      // while the native Tabs control selects Up Next locally. Sending its ID
      // into Steam's route hook leaves selection and route out of sync.
      return {
        ...props,
        tabs,
        ...(page.upNextSelected ? { activeTab: NATIVE_UP_NEXT_TAB_ID } : {}),
        onShowTab: (tabId: string) => {
          if (tabId === NATIVE_UP_NEXT_TAB_ID) {
            page.upNextSelected = true;
            page.nativeTabOnUpNextSelect = props.activeTab;
          } else {
            page.upNextSelected = false;
            page.nativeTabOnUpNextSelect = undefined;
            props.onShowTab?.(tabId);
          }
          rerenderActivePage(page.appId);
        },
      };
    }
    return providerTabs === props.tabs ? props : { ...props, tabs: providerTabs };
  }

  let routePatch: ReturnType<typeof routerHook.addPatch> | undefined;
  let unsubscribeInvalidation: (() => void) | undefined;
  let unsubscribeDiscMatch: (() => void) | undefined;
  let unsubscribePsn: (() => void) | undefined;
  let unsubscribePsnAccount: (() => void) | undefined;
  let unsubscribeXbox: (() => void) | undefined;
  let unsubscribeXboxAccount: (() => void) | undefined;
  let unsubscribeRunningPresence: (() => void) | undefined;
  let historyTimer: ReturnType<typeof setInterval> | undefined;
  let stopCloudAutoSync: (() => void) | undefined;
  let stopShortcutHome: (() => void) | undefined;
  let suspendTime: { unregister(): void } | undefined;
  let resumeTime: { unregister(): void } | undefined;
  let gameLifetimeHandle: { unregister?(): void } | undefined;
  const launchTokens = new Map<number, object>();
  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (registeredCleanup === cleanup) registeredCleanup = undefined;
    if (openLocalEmulatorList === openVerifiedLocalList) openLocalEmulatorList = undefined;
    preparedLocalList = undefined;
    localListReturn = undefined;
    const lastPage = activePage;
    activePage = undefined;
    runDeckyCleanup([
      clearShortcutPlayBar,
      () => unsubscribeInvalidation?.(),
      () => unsubscribeDiscMatch?.(),
      () => unsubscribePsn?.(),
      () => unsubscribePsnAccount?.(),
      () => unsubscribeXbox?.(),
      () => unsubscribeXboxAccount?.(),
      unsubscribeToastMode,
      stopSteamAchievementToasts,
      () => toastLaunchConfig.dispose(),
      ...Array.from(emulatorToasts.values(), entry => () => entry.stop?.()),
      () => nativeHistory?.removeEventListener("currententrychange", onNativeHistoryEntryChanged),
      () => window.removeEventListener?.("popstate", onNativeLibraryLocationChange),
      () => window.removeEventListener?.("focus", refreshForegroundNetworkAchievements),
      () => window.removeEventListener?.("online", refreshForegroundNetworkAchievements),
      () => window.removeEventListener?.("pageshow", refreshForegroundNetworkAchievements),
      () => window.document?.removeEventListener?.("visibilitychange", refreshForegroundNetworkAchievements),
      clearLocalLibrary,
      () => unsubscribeRunningPresence?.(),
      () => { if (typeof gameLifetimeHandle?.unregister === "function") gameLifetimeHandle.unregister(); },
      () => suspendTime?.unregister(),
      () => resumeTime?.unregister(),
      () => stopShortcutHome?.(),
      () => celebrations.dispose(),
      () => clearInterval(historyTimer),
      () => stopCloudAutoSync?.(),
      stopShowcaseLoader,
      () => steamCatalogVisit?.stop(),
      () => tickSessions("stop"),
      () => milestones.dispose(),
      () => shortcutTime.dispose(),
      clearLibraryAchievementQueries,
      ...Array.from(runningAchievements, ([appId, session]) => () => { clearInterval(session.milestoneTimer); clearRunningProjection(appId, session); }),
      stopDeckyRaPresence,
      () => { if (routePatch !== undefined) routerHook.removePatch(DECKY_GAME_PAGE_ACHIEVEMENT_ROUTE_PATTERN, routePatch); },
      () => routeRenderPatch?.unpatch(),
      cancelNativeAchievementJump,
      releaseNativeNavigation,
      () => stopNativeAchievementClassifications?.(),
      () => stopNativeTrophyGrades?.(),
      () => stopNativeQueryAchievementActions?.(),
      invalidateDeckyNativeRetroAchievementsProjection,
      () => gameInfoObserver?.disconnect(),
      () => { if (gameInfoSyncTimer !== undefined) clearTimeout(gameInfoSyncTimer); },
      ...patches.splice(0).reverse().map(patch => () => patch.unpatch()),
      notifyAllRevisions,
      () => lastPage?.instance?.forceUpdate?.(),
      disposeDeckyNativeRetroAchievementsProjection,
    ]);
    routeRenderPatch = undefined;
    routeRenderOwner = undefined;
    attempts.clear(); shortcutIdentities.clear(); unavailableAppIds.clear();
    managedAppIds.clear(); revisions.clear(); launchTokens.clear(); gameLifetimeStates.clear();
    nativeRaPinningListeners.clear();
    runningAchievements.clear();
    pendingRunningStarts.clear();
    emulatorToasts.clear();
  }

  try {
  routePatch = routerHook.addPatch(DECKY_GAME_PAGE_ACHIEVEMENT_ROUTE_PATTERN, (tree) => {
    installStorePatches();
    installPagePatch();
    installLibraryTabsPatch();
    installLibraryGear();
    installYourStuffActions();
    installNativeRaPinning();
    scheduleGameInfoSync();
    const routeProps = findInReactTree(tree, (node) => !!node?.renderFunc);
    if (routeProps !== routeRenderOwner) {
      routeRenderPatch?.unpatch();
      routeRenderPatch = undefined;
      routeRenderOwner = undefined;
      if (typeof routeProps === "object" && routeProps !== null && typeof routeProps.renderFunc === "function") {
        routeRenderPatch = afterPatch(routeProps, "renderFunc", createReactTreePatcher(
          [(node) => findInReactTree(node, (entry) => !!entry?.props?.children?.props?.overview)?.props?.children],
          (_args, ret) => {
            const appId = toAppId(window.location.pathname.match(/^\/(?:routes\/)?library\/app\/(\d+)/u)?.[1]);
            const container = findInReactTree(ret, (entry) =>
              Array.isArray(entry?.props?.children)
              && entry?.props?.className?.includes(appDetailsClasses.InnerContainer),
            ) as { props?: { children?: unknown[] } } | undefined;
            const children = container?.props?.children;
            if (container?.props === undefined || !Array.isArray(children)) return ret;
            const withoutSpacing = children.filter((child) =>
              ![nativeAchievementSpacingStyleKey, nativeGamePageBackBoundaryKey, nativeViewportReadoutKey, nativeLibraryProviderTabKey].includes(
                String((child as { key?: unknown } | null)?.key),
              ),
            );
            if (appId !== undefined) {
              withoutSpacing.push(createElement("style", {
                key: nativeAchievementSpacingStyleKey,
                "data-achievement-companion-native-achievement-spacing": "true",
                children: nativeAchievementSpacingCss,
              }));
              if (isCurrentLibraryRootPage(appId)) {
                withoutSpacing.push(createElement(NativeLibraryProviderTab, {
                  key: nativeLibraryProviderTabKey, appId,
                  ...(isShortcutAppId(runtime, appId) ? { shortcutTime } : {}),
                  subscribe: subscribeNativeRaPinning, readContent: readProviderLibraryTab, readSettings: readLibrarySettings,
                  readBaseGame: (id: number) => activePage?.appId === id && activePage.verified ? getProjection(id) : undefined,
                  observeMedia, observeArtwork: observeYourStuffLibraryArtwork, readMastery: renderYourStuffMastery,
                  shouldHideTab: shouldHideLibraryTab, artworkCss: nativeAchievementArtworkCss,
                }));
              }
              if (activePage?.appId === appId && (activePage.verified || readLocalLibraryModel(activePage) !== undefined)) {
                withoutSpacing.push(createElement(DeckyNativeGamePageBackBoundary, {
                  key: nativeGamePageBackBoundaryKey,
                }));
              }
              if (DECKY_VIEWPORT_DIAGNOSTICS && isCurrentLibraryRootPage(appId)) {
                withoutSpacing.push(createElement(DeckyViewportReadout, { key: nativeViewportReadoutKey, surface: "library-game" }));
              }
            }
            container.props.children = withoutSpacing;
            return ret;
          },
          nativeAchievementSpacingStyleKey,
        ));
        routeRenderOwner = routeProps;
      }
    }
    return tree as never;
  });
  installStorePatches();
  installPagePatch();
  installLibraryTabsPatch();
  installLibraryGear();
  installYourStuffActions();
  installNativeRaPinning();
  installNativeOverlayPinning();
  initializeCurrentRaLibraryList();
  scheduleGameInfoSync();
  nativeHistory?.addEventListener("currententrychange", onNativeHistoryEntryChanged);
  window.addEventListener?.("popstate", onNativeLibraryLocationChange);
  window.addEventListener?.("focus", refreshForegroundNetworkAchievements);
  window.addEventListener?.("online", refreshForegroundNetworkAchievements);
  window.addEventListener?.("pageshow", refreshForegroundNetworkAchievements);
  window.document?.addEventListener?.("visibilitychange", refreshForegroundNetworkAchievements);
  const syncRunningAchievements = (): void => {
    for (const [appId, session] of runningAchievements) refreshRunningAchievements(appId, session);
  };
  unsubscribeRunningPresence = deckyRaPresence.subscribe(syncRunningAchievements);
  unsubscribeDiscMatch = subscribeDeckyOpticalDiscMatch(appId => {
    if (disposed) return;
    const details = runtime.appDetailsStore?.GetAppDetails?.(appId) as NativeShortcutDetails | undefined;
    if (getDeckyOpticalDiscShortcutProvider(details) === "rpcs3") refreshDeckyRpcs3ProviderAfterDiscMatch(currentSteamViewer());
    launchTokens.delete(appId);
    const session = runningAchievements.get(appId);
    if (session?.local?.opticalDisc === true) clearRunningProjection(appId, session);
    if (activePage?.appId !== appId) return;
    clearLibraryAchievementQueries();
    clearLocalLibrary();
    attempts.delete(appId);
    unavailableAppIds.delete(appId);
    activePage.verified = false;
    invalidateDeckyNativeRetroAchievementsProjection(String(appId));
    if (activePage.trophySource !== "retroachievements") syncLocalLibrary(activePage);
    notifyNativeAchievementRevision(appId);
    rerenderActivePage(appId);
  });
  unsubscribeInvalidation = subscribeDeckyRaNativeAchievementInvalidation((event) => {
    if (event.reason === "provider-refreshed") return;
    cancelNativeAchievementJump();
    clearLibraryAchievementQueries();
    invalidateDeckyNativeRetroAchievementsProjection();
    attempts.clear();
    shortcutIdentities.clear();
    unavailableAppIds.clear();
    if (activePage !== undefined) activePage.verified = false;
    notifyAllRevisions();
    if (activePage !== undefined) {
      rerenderActivePage(activePage.appId);
    }
    for (const [appId, session] of runningAchievements) {
      if (session.local === undefined) clearRunningProjection(appId, session);
    }
    if (event.reason === "account-changed") {
      unsubscribeRunningPresence?.();
      unsubscribeRunningPresence = deckyRaPresence.subscribe(syncRunningAchievements);
      raLibraryConfigVisit = undefined;
      initializeCurrentRaLibraryList();
    }
    syncRunningAchievements();
  });
  function onNetworkBindingChanged(provider: "psn" | "xbox-network", appId: number, progressOnly: boolean): void {
    if (disposed) return;
    const session = runningAchievements.get(appId);
    if (progressOnly) {
      if (session?.local?.provider === provider) {
        delete session.local.request;
        refreshRunningLocal(appId, session);
      }
      if (activePage?.appId === appId && activePage.trophySource === provider && isLocalLibraryPage(activePage)) {
        syncLocalLibrary(activePage, true);
      }
      return;
    }
    if (session?.local?.provider === provider || (session !== undefined && session.local === undefined
      && runningLocalShortcut(appId)?.provider === provider)) {
      clearRunningProjection(appId, session);
      const local = runningLocalShortcut(appId);
      if (local === undefined) delete session.local;
      else {
        session.local = local;
        refreshRunningLocal(appId, session);
      }
    }
    if (activePage?.appId !== appId) return;
    clearLibraryAchievementQueries();
    clearLocalLibrary();
    attempts.delete(appId);
    unavailableAppIds.delete(appId);
    notifyNativeAchievementRevision(appId);
    rerenderActivePage(appId);
  }
  unsubscribePsn = subscribePsnBinding((appId, progressOnly) => onNetworkBindingChanged("psn", appId, progressOnly));
  unsubscribeXbox = subscribeXboxNetworkBinding((appId, progressOnly) => onNetworkBindingChanged("xbox-network", appId, progressOnly));
  function onNetworkAccountChanged(provider: "psn" | "xbox-network", viewer: string, identityChanged: boolean, reauthenticated: boolean): void {
    if (disposed || viewer !== currentSteamViewer()) return;
    const affected = (source?: string) => provider === "psn"
      ? source === "rpcs3" || source === "shadps4" : source === "xenia";
    resetEmulatorRates();
    for (const [appId, session] of runningAchievements) {
      if (!affected(session.local?.provider)) continue;
      clearRunningProjection(appId, session);
      refreshRunningLocal(appId, session);
    }
    if (activePage && affected(activePage.trophySource)) {
      clearLocalLibrary();
      syncLocalLibrary(activePage);
      notifyRevision(activePage.appId);
    }
    if (identityChanged) {
      for (const [appId, session] of runningAchievements) {
        if (session.local?.provider !== provider) continue;
        clearRunningProjection(appId, session);
        const local = runningLocalShortcut(appId);
        if (local === undefined) delete session.local;
        else session.local = local;
        notifyRevision(appId);
      }
      if (activePage?.trophySource === provider) clearLocalLibrary();
    }
    if (reauthenticated) refreshForegroundNetworkAchievements({ type: "online" });
    if (activePage !== undefined) {
      scheduleGameInfoSync();
      rerenderActivePage(activePage.appId);
    }
  }
  unsubscribePsnAccount = subscribePsnAccount((viewer, identityChanged, reauthenticated) =>
    onNetworkAccountChanged("psn", viewer, identityChanged, reauthenticated));
  unsubscribeXboxAccount = subscribeXboxNetworkAccount((viewer, identityChanged, reauthenticated) =>
    onNetworkAccountChanged("xbox-network", viewer, identityChanged, reauthenticated));
  const initialViewer = currentSteamViewer();
  if (initialViewer) void startHistory(initialViewer);
  stopCloudAutoSync = startAcCloudAutoSync(currentSteamViewer);
  historyTimer = setInterval(() => {
    tickSessions("tick");
    const viewer = currentSteamViewer();
    if (viewer) void syncAcCloud(viewer, undefined, true).catch(() => undefined);
  }, 60_000);
  if (initialViewer !== undefined) void loadXboxNetworkAccountStatus(initialViewer);

  stopShortcutHome = observeShortcutHome(shortcutTime);
  suspendTime = runtime.SteamClient?.User?.RegisterForPrepareForSystemSuspendProgress?.(() => { shortcutTime.suspend(true); tickSessions("pause"); });
  resumeTime = runtime.SteamClient?.User?.RegisterForResumeSuspendedGamesProgress?.(() => { shortcutTime.suspend(false); tickSessions("resume"); });

  try {
    const sessions = runtime.SteamClient?.GameSessions;
    gameLifetimeHandle = typeof sessions?.RegisterForAppLifetimeNotifications === "function"
      ? sessions.RegisterForAppLifetimeNotifications((event) => {
    const appId = toAppId(event.unAppID);
    if (appId === undefined || typeof event.bRunning !== "boolean") return;
    shortcutTime.running(appId, event.bRunning);
    const owner = currentSteamViewer();
    sessionChange(owner, appId, event.bRunning);
    if (!event.bRunning) {
      if (owner && steamStarts.get(appId)?.viewer === owner) syncSteam(appId, owner);
      steamStarts.delete(appId);
    }
    else if (owner && appId < 0x80000000 && steamStarts.get(appId)?.viewer !== owner) {
      steamStarts.set(appId, { viewer: owner, at: Math.floor(Date.now() / 1000) * 1000 });
      syncSteam(appId, owner);
    }
    const emulator = /\b(?:retroarch|emulationstation|pcsx2|duckstation|dolphin|rpcs3|ppsspp|melonDS|mupen|ares|mednafen)\b/iu
      .test(runtime.appStore?.GetAppOverviewByAppID(appId)?.display_name ?? "");
    if (!isShortcutAppId(runtime, appId) && !emulator) return;
    if (gameLifetimeStates.get(appId) === event.bRunning) return;
    gameLifetimeStates.set(appId, event.bRunning);
    milestones.running(appId, event.bRunning);
    if (!event.bRunning) {
      emulatorToasts.get(appId)?.stop?.();
      emulatorToasts.delete(appId);
      toastLaunchConfig.gameExited();
      const session = runningAchievements.get(appId);
      if (session !== undefined) {
        clearInterval(session.milestoneTimer);
        runningAchievements.delete(appId);
        clearRunningProjection(appId, session);
        if (session.local !== undefined && activePage?.appId !== appId) return;
      }
    }
    const shortcut = event.bRunning ? runningLocalShortcut(appId) : undefined;
    if (shortcut !== undefined || (activePage?.appId === appId && activePage.trophySource !== "retroachievements")) {
      if (event.bRunning) startRunningAchievements(appId, shortcut);
      if (activePage?.appId === appId) clearLocalLibrary();
      notifyNativeAchievementRevision(appId);
      rerenderActivePage(appId);
      return;
    }
    const projection = readDeckyNativeRetroAchievementsProjection(String(appId), currentMode());
    const token = {}; launchTokens.set(appId, token);
    const account = getDeckyAccountRevision("retroachievements");
    const ps2Optical = event.bRunning && isPs2OpticalLaunch(appId);
    const viewer = currentSteamViewer();
    notifyDeckyRaPresenceLifecycle(String(appId), event.bRunning, undefined, emulator || ps2Optical ? "emulator" : "unknown");
    if (event.bRunning) {
      // Never re-probe a drive for this fallback after launch. A later insertion
      // can belong to a different game. Live RA presence can still identify it.
      const verified = ps2Optical
        ? viewer === undefined ? Promise.resolve(undefined) : verifyDeckyPs2DiscLaunch(appId, viewer)
        : verifyNativeProjectionLaunch(projection);
      void verified.then(gameId => {
        if (gameId === undefined || disposed || launchTokens.get(appId) !== token
          || account !== getDeckyAccountRevision("retroachievements") || (ps2Optical && currentSteamViewer() !== viewer)) return;
        corroborateDeckyRaPresenceLaunch(String(appId), gameId);
        const session = runningAchievements.get(appId);
        if (ps2Optical && session !== undefined) refreshRunningAchievements(appId, session);
      }).catch(() => undefined);
    }
    if (projection?.raGameId !== undefined) invalidateDeckyRetroAchievementsGameProgress(projection.raGameId);
    if (projection?.detailSnapshot?.game.status !== "mastered" && projection?.raGameId !== undefined) {
      invalidateDeckyRetroAchievementsMasteredGameDetail(projection.raGameId);
    }
    invalidateDeckyNativeRetroAchievementsProjection(String(appId), { refreshIncompleteOnly: true });
    attempts.delete(appId);
    unavailableAppIds.delete(appId);
    if (activePage?.appId === appId) {
      clearLibraryAchievementQueries();
      activePage.verified = false;
    }
    if (event.bRunning) startRunningAchievements(appId, undefined, ps2Optical);
    notifyRevision(appId);
    rerenderActivePage(appId);
  }) : undefined;
  } catch {
    console.warn("[Achievement Companion] Steam lifecycle notifications are unavailable.");
  }

  // Decky may reload while an already-running game remains open.
  try {
    for (const app of runtime.SteamUIStore?.GetFocusedWindowInstance?.()?.RunningApps ?? []) {
      const appId = toAppId(app.appid);
      if (appId === undefined) continue;
      sessionChange(currentSteamViewer(), appId, true);
      if (!isShortcutAppId(runtime, appId) || gameLifetimeStates.get(appId) === true) continue;
      shortcutTime.running(appId, true);
      milestones.running(appId, true);
      restoreRunningAchievements(appId);
    }
  } catch {
    // A Steam build without a readable running-game list still uses lifetime notifications.
  }
  toastLaunchConfig.settingsChanged();
  } catch (cause) {
    cleanup();
    throw cause;
  }
  openLocalEmulatorList = openVerifiedLocalList;
  registeredCleanup = cleanup;
  return cleanup;
}
