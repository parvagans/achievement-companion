import { createElement, useRef } from "react";
import { subscribeCloudScore, watchCloudScore } from "../../src/platform/decky/ac-cloud-score-refresh";
import { renderToStaticMarkup } from "react-dom/server";
import { communityLabels } from "../../src/platform/decky/ac-community-labels";
import * as messages from "../../src/platform/decky/native-localization";
import { loadLocalComponent } from "./render-decky-component";
import type { AccountCommand, AccountResult } from "../../src/platform/decky/ac-cloud-account";
import type { AcProfile } from "../../src/platform/decky/ac-cloud-profile";
import type { WeeklyBoard } from "../../src/platform/decky/ac-cloud-weekly";
import type { Leaderboard, LeaderboardCommand } from "../../src/platform/decky/ac-cloud-leaderboard";

type Options = {
  enabled?: boolean; importing?: boolean; recording?: boolean; viewer?: string | null;
  locale?: messages.NativeSteamLocale; synced?: number; pending?: number;
  profile?: AcProfile; steamName?: string; profileError?: boolean; reject?: "blocked" | "taken" | "stale";
  accountReject?: AccountCommand["action"];
  deletion?: AccountResult["deletion"];
  weekly?: () => Promise<WeeklyBoard>;
  leaderboard?: (command: LeaderboardCommand) => Promise<Leaderboard>;
};

export function boardFixture({ scope, offset, period }: LeaderboardCommand): Leaderboard {
  const { now, weeks } = weeklyFixture();
  const friends = scope === "friends";
  const total = friends ? 1 : 24;
  const position = friends ? 1 : 21;
  const rank = friends ? 1 : 3;
  const level = 3;
  const weeklyXp = 150;
  return { now, start: weeks[0].start, points: 2, total, position, rank, level, xp: 512, weeklyXp,
    unlocks: 5, milestones: 1, providers: 1,
    entries: Array.from({ length: Math.min(10, Math.max(0, total - offset)) }, (_, i) => {
      const place = offset + i + 1;
      const self = place === position;
      return { id: "AC-" + String(place).padStart(20, "0"), self, rank: self || place > 2 ? rank : 1, points: self || place > 2 ? 2 : 3,
        weeklyXp: self || place > 2 ? weeklyXp : 205,
        ...(period === "lifetime" && { xp: self || place > 2 ? 512 : 705 }),
        level: self || period === "lifetime" ? level : 2,
        name: self ? "WWWWWWWWWWWWWWWWWWWW" : "Runner" + place };
    }) };
}

export function weeklyFixture(): WeeklyBoard {
  const start = Date.UTC(2026, 11, 28);
  return { now: start + 2 * 86400000, weeks: [
    { start, goals: [
      { kind: "unlocks", target: 7, progress: 5 }, { kind: "days", target: 2, progress: 2 },
      { kind: "bestDay", target: 4, progress: 3 }, { kind: "sprint", minutes: 45, target: 2, progress: 2 },
      { kind: "providers", target: 2, progress: 1 },
    ] },
    { start: start - 7 * 86400000, goals: [
      { kind: "unlocks", target: 5, progress: 5 }, { kind: "days", target: 3, progress: 3 },
      { kind: "bestDay", target: 3, progress: 3 }, { kind: "sprint", minutes: 45, target: 2, progress: 2 },
      { kind: "providers", target: 2, progress: 2 },
    ] },
  ] };
}

// Keep local mutations and navigation observable without touching a real account.
export function panel(connection: string, options: Options = {}) {
  const calls: string[] = [];
  const locale = options.locale ?? "en";
  const localization = { ...messages, readNativeSteamLocale: () => locale,
    nativeSteamText: (key: messages.NativeSteamMessage, values = {}) => messages.nativeSteamText(key, values, locale) };
  const page = loadLocalComponent("src/platform/decky/ac-cloud-page.tsx", {
    react: { useLayoutEffect: () => {}, useRef },
    "./native-localization": localization,
    "./decky-scroll-viewport": { TopAlignedScrollViewport: ({ children }: any) => children },
    "./decky-responsive-surface": { useDeckyResponsiveSurface: () => undefined },
    "./decky-steam-gamepad-focus": {}, "./decky-compact-cancel-bridge": {}, "./decky-focus-scroll": {},
  });
  const slots: any[] = [];
  const accountRequests: AccountCommand[] = [];
  const cleanups = new Map<number, () => void>();
  const effects: (() => void)[] = [];
  const dependenciesChanged = (previous: unknown[] | undefined, next: unknown[]) =>
    !previous || next.some((value, index) => !Object.is(value, previous[index]));
  const openBrowser = (callback: () => void) => callback();
  let cursor = 0;
  let visible = true;
  let deletion = options.deletion ?? "none";
  let devices: NonNullable<AccountResult["devices"]> = [
    { id: "1111111111111111", current: true, expiresAt: 1893456000000, access: "sync" },
    { id: "2222222222222222", current: false, expiresAt: 1893456000000, access: "off" },
  ];
  let prefs = { start: 1700000000000, enabled: options.recording ?? true, sessions: false };
  const shared = {
    react: { useRef, useState(initial: any) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
      return [slots[i], (value: any) => {
        if (i === 0) { // Switching subpages unmounts the previous view.
          for (const cleanup of cleanups.values()) cleanup();
          cleanups.clear();
          slots.length = 1;
        }
        slots[i] = typeof value === "function" ? value(slots[i]) : value;
      }];
    } },
    "./ac-cloud-page": page.exports,
    "./native-localization": localization,
    "./ac-history-settings": {
      historySettings: () => prefs,
      storeHistorySettings: (_: string, next: typeof prefs) => { prefs = next; calls.push("save"); },
    },
  };
  const history = loadLocalComponent("src/platform/decky/ac-history-view.tsx", {
    ...shared, "./decky-qam-provider-menu-row": {}, "./decky-native-provider-menu-button": {},
    "./ac-history-review": { reviewHistory: async () => ({ checked: 1, flagged: 1 }) },
    "./ac-history": { tickSessions: () => {}, startHistory: () => {} },
    "./ac-cloud-sync": { stopAcCloudImport: async () => calls.push("stopImport"),
      setAcCloudEnabled: async (_: string, enabled: boolean) => calls.push(enabled ? "enable" : "pause") },
    "./ac-history-transfer": { transferHistory: async (_: string, action: string) => {
      calls.push(action);
      return { bytes: 5120, count: 15 };
    } },
  });
  let profile = options.profile;
  let textInput: any;
  const profileView = loadLocalComponent("src/platform/decky/ac-cloud-profile-view.tsx", {
    ...shared,
    "./ac-profile-stats": { useOwnPlayerStats: (_viewer: string, stats: AcProfile["stats"]) => stats },
    "./ac-player-stats-strip": loadLocalComponent("src/platform/decky/ac-player-stats-strip.tsx", { "./native-localization": localization }).exports,
    "./decky-text-field": { DeckyTextField: (props: any) => {
      textInput = props;
      return createElement("input", { value: props.value, placeholder: props.label, readOnly: true });
    } },
    "./ac-cloud-profile": {
      steamDisplayName: () => options.steamName,
      validAcName: (name: string) => /^[a-zA-Z0-9_]{2,20}$/.test(name) && /[a-zA-Z]/.test(name),
      requestAcProfile: async (_viewer: string, request: any) => {
        calls.push(request.action);
        if (options.reject) return { reason: options.reject, profile };
        if (profile) profile = { ...profile, name: request.name ?? profile.name, prompted: true,
          revision: profile.revision + (request.action === "rename" ? 1 : 0) };
        return { profile };
      },
    },
  });
  const liveView = {
    "./ac-cloud-score-refresh": { watchCloudScore, subscribeCloudScore },
    ...shared,
    react: {
      ...shared.react,
      useRef(initial: unknown) {
        return shared.react.useState(() => ({ current: initial }))[0];
      },
      useCallback(callback: (...args: any[]) => unknown, dependencies: unknown[]) {
        const i = cursor++;
        if (dependenciesChanged(slots[i]?.dependencies, dependencies)) slots[i] = { callback, dependencies };
        return slots[i].callback;
      },
      useEffect(effect: () => (() => void) | void, dependencies: unknown[]) {
        const i = cursor++;
        const previous = slots[i] as unknown[] | undefined;
        if (dependenciesChanged(previous, dependencies)) {
          slots[i] = dependencies;
          effects.push(() => {
            cleanups.get(i)?.();
            const cleanup = effect();
            if (cleanup) cleanups.set(i, cleanup);
          });
        }
      },
    },
    "@decky/api": { useQuickAccessVisible: () => visible },
  };
  const weeklyView = loadLocalComponent("src/platform/decky/ac-cloud-weekly-view.tsx", {
    ...liveView,
    "./ac-cloud-sync": { comparisonSyncEnabled: async () => options.enabled ?? true },
    "./ac-cloud-weekly": { requestWeekly: async () => {
      calls.push("weekly");
      return options.weekly ? options.weekly() : weeklyFixture();
    } },
  });
  const accessListeners = new Set<(viewer: string) => void>();
  const relationListeners = new Set<(viewer: string) => void>();
  function subscribe(listeners: Set<(viewer: string) => void>, listener: (viewer: string) => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }
  const leaderboardView = loadLocalComponent("src/platform/decky/ac-cloud-leaderboard-view.tsx", {
    "./ac-player-dialog": { openPlayer: (_viewer:string, player:{id:string}) => calls.push("profile-"+player.id) },
    ...liveView,
    "./ac-cloud-sync": { comparisonSyncEnabled: async () => options.enabled ?? true,
      subscribeCloudAccess: (listener: (viewer: string) => void) => subscribe(accessListeners, listener) },
    "./ac-cloud-players": { subscribeAcPlayerRelations: (listener: (viewer: string) => void) => subscribe(relationListeners, listener) },
    "./ac-cloud-weekly-view": weeklyView.exports,
    "./ac-community-labels": { communityLabels },
    "./ac-community-player-controls": loadLocalComponent("src/platform/decky/ac-community-player-controls.tsx", {
      "./decky-steam-navigation-sound": {},
    }).exports,
    "./ac-cloud-leaderboard": { requestLeaderboard: async (_viewer: string, command: LeaderboardCommand) => {
      calls.push(`${command.action}-${command.scope}-${command.offset}`);
      return options.leaderboard ? options.leaderboard(command) : boardFixture(command);
    } },
  });
  const accountView = loadLocalComponent("src/platform/decky/ac-cloud-account-view.tsx", {
    ...liveView,
    "@decky/ui": { Navigation: {
      CloseSideMenus: () => { calls.push("close"); },
      NavigateToExternalWeb: (url: string) => calls.push(url),
    } },
    "./decky-compact-dropdown-popup-guard": { useDeckyCompactDropdownPopupGuard: () => openBrowser },
    "./ac-cloud-account": { accountRequest: async (_viewer: string, command: AccountCommand): Promise<AccountResult> => {
      accountRequests.push(command);
      if (command.action === options.accountReject) throw new Error("Account unavailable");
      switch (command.action) {
        case "read": return { devices, deletion, moreDevices: false };
        case "revoke":
          devices = devices.filter(device => device.id !== command.device);
          return { revoked: true };
        case "beginDelete":
          if (deletion === "verified") return { deletion };
          deletion = "pending";
          return { signInUrl: "https://steamcommunity.com/openid/login" };
        case "cancelDelete":
          deletion = "none";
          return { deletion };
        case "export": return { path: "/home/deck/ac-cloud.json", count: 15 };
        case "delete":
          if (deletion !== "verified") throw new Error("Steam verification required");
          connection = "disconnected";
          return { revoked: true };
        case "stopAll":
          connection = "disconnected";
          return { revoked: true };
      }
    } },
  });
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-controls.tsx", {
    ...shared,
    "./ac-cloud-account-view": accountView.exports,
    "./ac-cloud-leaderboard-view": leaderboardView.exports,
    "./ac-cloud-weekly-view": weeklyView.exports,
    "./ac-cloud-profile-view": profileView.exports,
    "./ac-cloud-players-view": { AcCloudPlayersView: ({ profile, onBack }: { profile: AcProfile; onBack: () => void }) =>
      createElement(page.exports.AcCloudPage, { page: "ac-cloud-players", theme: "ac-steam-decky",
        busy: false, pending: undefined, rows: [], onBack }, profile.id) },
    "./ac-history-view": history.exports,
    "./ac-cloud-panel": { useAcCloudPanel: () => ({
      connection, profile: profile ?? null, profileError: options.profileError, retryProfile: () => calls.push("retry"),
      state: { enabled: options.enabled ?? true, synced: options.synced ?? 5,
        pending: options.pending ?? 2, lastSync: 1700000000000, importing: { complete: !options.importing, eligible: 5 } },
      importing: options.importing, problem: connection === "unavailable",
      apply: (action: string) => calls.push(action),
    }) },
  });
  let section: "weekly" | "leaderboard" | undefined;
  const switchSection = (next?: typeof section) => {
    if (section === next) return;
    // QAM unmounts the active page when we return to the dashboard.
    for (const cleanup of cleanups.values()) cleanup();
    cleanups.clear();
    slots.length = 0;
    section = next;
  };
  const render = () => {
    cursor = 0;
    page.controls.length = 0;
    const markup = renderToStaticMarkup(createElement(exports.AcCloudControls, {
      section, viewer: options.viewer === null ? undefined : "viewer", theme: "ac-steam-decky", onBack: () => { switchSection(); calls.push("back"); },
    }));
    for (const effect of effects.splice(0)) effect();
    return markup;
  };
  const button = (action: string) => page.controls.find(control => control["data-ac-cloud-action"] === action);
  return {
    calls, render, button, accountRequests,
    scopeTrigger: (side: "left" | "right") => page.controls[0].onButtonDown({
      detail: { button: side === "left" ? 5 : 6 }, preventDefault() {}, stopPropagation() {},
    }),
    changeRelations: () => { for (const listener of relationListeners) listener("viewer"); },
    openSection: switchSection,
    setVisible: (next: boolean) => { visible = next; },
    setDeletion: (next: NonNullable<AccountResult["deletion"]>) => { deletion = next; },
    input: () => textInput, back: () => page.controls[0].onCancel(),
  };
}
