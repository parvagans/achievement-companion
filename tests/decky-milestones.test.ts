import { communityLabels } from "../src/platform/decky/ac-community-labels";
import { dayBounds } from "../src/platform/decky/ac-unlock-ledger";
import { milestoneWindow } from "../src/platform/decky/ac-milestone-window";
import test from "node:test";
import assert from "node:assert/strict";
import { applyMilestone, currentStreak, emptyMilestones, milestoneWeek, recordMilestone, readMilestones,
  markMilestonesRead, unreadMilestones, setMilestoneEnabled, type MilestoneUnlock } from "../src/platform/decky/decky-milestones";
import { shortcutMilestones } from "../src/platform/decky/decky-shortcut-milestones";
import { readSteamAchievementToastStats, createSteamAchievementToastListener } from "../src/platform/decky/decky-steam-achievement-toast-events";
import type { NativeSteamAchievement } from "../src/platform/decky/decky-native-steam-achievement-types";

const start = +new Date(2026, 11, 28, 12);
const base = { provider: "steam", appId: 620, game: "Portal 2", title: "Test", id: "1", at: start };
test("one celebration per unlock, all qualifying entries in history, no guessed rarity", () => {
  for (const [rate, kind] of [[undefined, undefined], [0, undefined], [-1, undefined], [10, undefined], [1, "rare"],
    [9.99, "rare"], [0.09, "ultra"]] as const) {
    assert.equal(applyMilestone(emptyMilestones(), { ...base, rate })[0]?.kind, kind);
  }
  const state = emptyMilestones();
  state.tracked = 99;
  const event = { ...base, first: true, completed: true, rate: 0.3 };
  assert.deepEqual(applyMilestone(state, event).map(row => row.kind), ["streak", "personal", "ultra", "first"]);
  assert.deepEqual(applyMilestone(state, event), []);
  assert.equal(state.tracked, 100);
  assert.equal(state.recent.length, 4);
  for (const count of [500, 1000, 2000]) {
    state.tracked = count - 1;
    assert.deepEqual(applyMilestone(state, { ...base, id: String(count) }), [{ kind: "personal", count }]);
  }
});

test("completion weeks use local Monday, survive year change and reject replay and same-week double credit", () => {
  const state = emptyMilestones();
  const finish = (appId: number, at: number) => applyMilestone(state, { ...base, id: String(at), appId, at, completed: true });
  finish(1, start);
  finish(2, +new Date(2027, 0, 3, 23, 59));
  assert.equal(state.run, 1);
  const next = +new Date(2027, 0, 4);
  assert.equal(milestoneWeek(next), milestoneWeek(start) + 1);
  finish(1, next);
  assert.equal(state.run, 1);
  finish(3, next);
  assert.equal(state.run, 2);
  assert.equal(currentStreak(state, +new Date(2027, 0, 17)), 2);
  assert.equal(currentStreak(state, +new Date(2027, 0, 18)), 0);
  finish(4, +new Date(2027, 0, 18));
  assert.equal(state.run, 1);
  assert.equal(state.record, 2);
});

test("real account storage is separate and muted awards stay in Stats", () => {
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value),
  } });
  try {
    for (let i = 0; i < 4; i++) recordMilestone("weekly", { ...base, id: String(i) });
    assert.equal(recordMilestone("weekly", { ...base, id: "5", first: true })?.kind, "streak");
    const history = readMilestones("weekly");
    assert.equal(history.recent.length, 2);
    assert.equal(history.recent[0]?.targetId, "5");
    assert.equal(history.recent[0]?.ordinal, 5);
    assert.equal(unreadMilestones("weekly").length, 2);
    assert.equal(unreadMilestones("a").length, 0);
    markMilestonesRead("weekly", history.recent.slice(0, 1));
    assert.equal(unreadMilestones("weekly").length, 1);
    markMilestonesRead("weekly", history.recent);
    assert.equal(unreadMilestones("weekly").length, 0);
    assert.equal(readMilestones("weekly").tracked, 5);
    assert.equal(setMilestoneEnabled("rare", false), true);
    assert.equal(setMilestoneEnabled("streak", false), true);
    assert.equal(recordMilestone("a", { ...base, rate: 3 }), undefined);
    assert.equal(readMilestones("a").recent[0]?.kind, "rare");
    assert.equal(readMilestones("b").tracked, 0);
    assert.equal(recordMilestone("a", { ...base, first: true }), undefined);
    assert.equal(readMilestones("a").tracked, 1);
    assert.equal(setMilestoneEnabled("all", false), true);
    assert.equal(recordMilestone("a", { ...base, id: "paused", first: true }), undefined);
    assert.equal(setMilestoneEnabled("all", true), true);
    assert.equal(readMilestones("a").tracked, 1);
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("weekly shortcut toast survives a late refresh with another unlock and displays once", () => {
  let now = start;
  const shown: string[] = [];
  const source = shortcutMilestones(() => "a", () => "game", n => shown.push(n.milestone.kind),
    () => now, (_, event) => ({ kind: event.id === "5" ? "streak" : "rare", count: 1 }));
  source.running(9, true);
  now += 107000;
  source.running(9, false);
  const rows = [0, 1].map(i => ({ strID: "ra:" + (5 + i), rtUnlocked: start / 1000 + i * 30,
    bAchieved: true, strName: "Example", strImage: "" }) as NativeSteamAchievement);
  for (let i = 0; i < 2; i++) source.observe(9, "retroachievements", { nAchieved: 2, nTotal: 7,
    vecHighlight: rows, vecAchievedHidden: [], vecUnachieved: [] }, true);
  assert.deepEqual(shown, ["streak"]);
});

test("shortcut sources ignore old saves and repeated refreshes, allow delayed postgame results, reject account switches", () => {
  for (const provider of ["retroachievements", "psn", "xbox-network", "gog", "rpcs3", "shadps4", "xenia"]) {
    let now = start;
    let viewer = "A";
    const seen: MilestoneUnlock[] = [];
    let toasts = 0;
    const source = shortcutMilestones(() => viewer, () => "Game", () => { toasts++; }, () => now, (_, event) => {
      seen.push(event);
      return { kind: "rare", count: 1 };
    });
    const row = (strID: string, time: number) => ({ strID, rtUnlocked: time / 1000, bAchieved: true, flAchieved: 4.5,
      strName: "Name", strImage: "" }) as NativeSteamAchievement;
    const observe = (id: string) => source.observe(9, provider, { nAchieved: 2, nTotal: 2,
      vecHighlight: [row("old", start - 60_000), row(id, start + 1000)], vecAchievedHidden: [], vecUnachieved: [] }, true);
    observe("before");
    source.running(9, true);
    now += 2000;
    source.running(9, false);
    observe("new");
    observe("new");
    viewer = "B";
    observe("other");
    viewer = "A";
    now += 700_000;
    observe("stale");
    assert.equal(toasts, 1);
    assert.equal(seen.length, 1);
    assert.equal(seen[0]?.history?.origin, "refresh");
    assert.equal(seen[0]?.completed, true);
    assert.equal(seen[0]?.first, false);
    assert.equal(seen[0]?.rate, 4.5);
  }
});

test("PSN history follows the trophy set when the primary set changes and leaves tied unlock positions unknown", () => {
  const events: MilestoneUnlock[] = [];
  const source = shortcutMilestones(() => "a", () => "game", () => {}, () => start + 500, (_, event) => {
    events.push(event);
    return undefined;
  });
  const row = (strID: string) => ({ strID, rtUnlocked: start / 1000, bAchieved: true, strName: "Trophy", strImage: "" }) as NativeSteamAchievement;
  const observe = (release: string, extra: string) => source.observe(9, "psn", {
    nAchieved: 2, nTotal: 4, vecHighlight: [row("psn:0"), row("psn:trophy2:" + extra + ":0")],
    vecAchievedHidden: [], vecUnachieved: [
      { ...row("psn:1"), bAchieved:false }, { ...row("psn:trophy2:" + extra + ":1"), bAchieved:false },
    ],
  }, true, { account: "player", release, origin: "live", verifiedBy: "psn" });
  source.running(9, true);
  observe("NPWR00020_00", "NPWR00021_00");
  observe("NPWR00021_00", "NPWR00020_00");
  assert.deepEqual(events.map(event => [event.id, event.history?.release]),
    [["psn:0", "NPWR00020_00"], ["psn:0", "NPWR00021_00"]]);
  assert.ok(events.every(event => event.history?.origin === "live" && event.history.verifiedBy === "psn"
    && event.history.earned === undefined && !event.first && !event.completed));
});

test("PSN completion uses the finished set and prefers Platinum when unlock times tie", () => {
  const state = emptyMilestones();
  const shown: string[] = [];
  const source = shortcutMilestones(() => "a", () => "Game", notice => {
    if (notice.milestone.completed) shown.push(notice.id);
  }, () => start + 500, (_, event) => applyMilestone(state,event)[0]);
  const row = (strID: string, trophyGrade: NativeSteamAchievement["trophyGrade"], bAchieved: boolean) =>
    ({strID,trophyGrade,bAchieved,rtUnlocked:start/1000,strName:"Trophy",strImage:""}) as NativeSteamAchievement;
  const model = {nAchieved:2,nTotal:3,vecHighlight:[row("psn:0","platinum",true),row("psn:1","gold",true)],
    vecAchievedHidden:[],vecUnachieved:[row("psn:trophy2:NPWR00021_00:0","gold",false)]};
  source.running(9,true);
  source.observe(9,"psn",model,true,{account:"player",release:"NPWR00020_00",verifiedBy:"psn"});
  source.observe(9,"psn",model,true,{account:"player",release:"NPWR00020_00",verifiedBy:"psn"});
  assert.deepEqual(shown,["psn:0"]);
  assert.equal(state.finished.length,1);
  assert.equal(state.tracked,2);
  const saved = emptyMilestones();
  const event = {provider:"psn",appId:9,id:"psn:0",at:start,title:"Platinum",game:"Game"};
  applyMilestone(saved,event);
  applyMilestone(saved,{...event,completed:true,completionOnly:true});
  applyMilestone(saved,{...event,completed:true,completionOnly:true});
  assert.equal(saved.finished.length,1);
  assert.equal(saved.tracked,1);
});

test("Steam confirms a first unlock from its full list and tracks quietly with native notifications enabled", async () => {
  const achievement = { strID: "one", strName: "One", bAchieved: true, rtUnlocked: start / 1000 };
  const response = { result: 1, data: { rgAchievements: [achievement, { strID: "two", bAchieved: false }] } };
  const counted: string[] = [];
  const listener = createSteamAchievementToastListener({
    currentViewer: () => "A", now: () => start, canShow: () => false,
    getDetails: async unlock => ({ ...unlock, game: "Test", ...readSteamAchievementToastStats(response, unlock) }),
    show: async () => { counted.push("toast"); return undefined; },
    onSilent: unlock => counted.push(String(unlock.firstTotal)),
  });
  listener.onUnlock({ unAppID: 620, achievement });
  listener.onUnlock({ unAppID: 620, achievement });
  await Promise.resolve();
  listener.dispose();
  assert.deepEqual(counted, ["2"]);
});

import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { markKind, milestoneSymbols } from "../src/platform/decky/decky-milestone-labels";
import { components } from "./helpers/decky-component-declarations";
import { milestoneKinds } from "../src/platform/decky/decky-milestones";

test("all milestone previews use the selected source without saving, tracking or changing settings", async () => {
  for (const source of ["steam", "xenia", "pcsx2", "rpcs3", "shadps4"]) {
    const calls: string[] = [];
    const { DeckyMilestoneSettings } = await components("decky-milestone-settings.tsx",
      ["DeckyMilestoneSettings", "sample", "help"], {
        createElement, Fragment, t: (key: string) => key, NATIVE_QAM_FIELD_INDENT: 0,
        milestoneKinds, milestoneLabels: {}, consoleLabels: {}, milestoneEnabled: (kind?: string) => !kind,
        EMULATOR_TOAST_CONSOLES: [], ToastDropdown: "dropdown", Field: "field", PanelSection: "section",
        MilestoneTransferSettings: "transfer", ToggleField: "toggle", ButtonItem: "button", sampleHistory: () => {}, sampleArt: () => "",
        subscribeMilestones: () => {}, milestoneRevision: () => 0, useSyncExternalStore: () => {},
        useState: (initial: unknown) => [initial === "steam" ? source : initial, () => {}],
        useEffect: () => {}, useRef: (current: unknown) => ({ current }),
        showSteamAchievement: (event: any, current: () => boolean, preview: boolean) => {
          assert.ok(current() && preview);
          calls.push("steam:" + event.milestone.kind);
          return { dismiss() {} };
        },
        showEmulatorConsoleToast: (console: string, event: any) => {
          calls.push(console + ":" + event.milestone.kind);
          return { dismiss() {} };
        },
      });
    const children = DeckyMilestoneSettings().props.children[1].props.children.flat().filter(Boolean);
    const previews = children.filter((row: any) => row.type === "button" && row.key !== null);
    for (const button of previews) button.props.onClick();
    assert.deepEqual(calls, milestoneKinds.map(kind => source + ":" + kind));
  }
});

import { shortcutGameMilestones, steamCompletedGameIcons, steamGameMilestones, steamMilestoneArt } from "../src/platform/decky/decky-steam-game-milestones";

test("Steam milestone art follows each earned achievement and survives a history round trip", () => {
  const icon = "https://steamloopback.host/clientassets/achievements/2218750/144cb26baf755e3f174746e737eb479ccab70358.jpg";
  const rareIcon = "https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/2218750/aabbcc.jpg";
  const rows = [
    { strID: "rare", strName: "Rarest", bAchieved: true, strImage: rareIcon, rtUnlocked: 200, flAchieved: 4 },
    { strID: "first", strName: "First", bAchieved: true, strImage: icon, rtUnlocked: 100, flAchieved: 70 },
  ];
  const response = { result: 1, data: { rgAchievements: rows } };
  const page = steamGameMilestones(response);
  assert.equal(page?.first?.art, icon);
  assert.equal(page?.rarest?.art, rareIcon);
  assert.deepEqual(page?.recent.map(r => r.art), [icon, rareIcon, rareIcon]);
  const state = emptyMilestones();
  applyMilestone(state, { ...base, first: true, art: icon });
  assert.equal(JSON.parse(JSON.stringify(state)).recent[0].art, icon);
  assert.equal(steamMilestoneArt("https://example.com/achievements/1/abcd.jpg"), undefined);
  assert.equal(steamMilestoneArt(icon + "?token=private"), undefined);
  const named = "https://steamloopback.host/clientassets/achievements/400/portal_beat_game.jpg";
  assert.equal(steamMilestoneArt(named), named);
  assert.equal(steamMilestoneArt(named.replace("portal_", "../")), undefined);
});

test("Your Stuff requires a complete, unique Steam set, independent of dates and rarity", () => {
  const icon = "https://steamloopback.host/clientassets/achievements/2489010/aabbcc.jpg";
  const earned = { strID: "earned", bAchieved: true, strImage: icon };
  const icons = (...rgAchievements: unknown[]) => steamCompletedGameIcons({ result: 1, data: { rgAchievements } });
  assert.deepEqual(icons(earned), [icon]);
  assert.equal(icons(), undefined);
  assert.equal(icons(earned, earned), undefined);
  assert.equal(icons(earned, null), undefined);
  assert.equal(icons(earned, { strID: "locked", bAchieved: false }), undefined);
  assert.equal(steamCompletedGameIcons({ result: 2, data: { rgAchievements: [earned] } }), undefined);
});

test("the Steam game page builds a read-only timeline from earned rows only", () => {
  const row = (strID: string, rtUnlocked: number, flAchieved: number, bAchieved = true) => ({
    strID, strName: strID, bAchieved, rtUnlocked, flAchieved,
  });
  const result = (...rgAchievements: unknown[]) => steamGameMilestones({ result: 1, data: { rgAchievements } });
  const rows = [row("newest", 400, 10), row("rare", 200, 1), row("ultra", 300, 0.3), row("first", 100, 65)];
  const partial = result(...rows, row("hidden", 0, 0.1, false));
  assert.equal(partial?.first?.title, "first");
  assert.deepEqual(partial?.checkpoints.map(c => [c.percent, c.at]), [[25, 200000], [50, 300000], [75, 400000]]);
  assert.equal(partial?.best?.[1], 4);
  assert.deepEqual(result(...rows, row("undated", 0, 0))?.checkpoints, []);
  assert.equal(partial?.recent[1]?.order, 3);
  assert.equal(partial?.recent[1]?.total, 5);
  assert.equal(partial?.recent[1]?.targetId, "ultra");
  assert.equal(result(row("a", 100, 1), row("b", 100, 5))?.recent[0]?.order, undefined);
  assert.equal(partial?.rarest?.title, "ultra");
  assert.deepEqual(partial?.recent.map(r => r.kind), ["first", "ultra", "rare"]);
  assert.equal(result(...rows)?.recent.at(-1)?.title, "newest");
  assert.equal(result(...rows, row("undated", 0, 0))?.first, undefined);
  assert.equal(result(...rows, row("newest", 1, 0)), undefined);
  assert.equal(result(row("locked", 0, 0, false)), undefined);
  assert.equal(steamGameMilestones({ result: 2, data: { rgAchievements: rows } }), undefined);
});

test("milestones identify tied rarest unlocks only with complete dates and rates", () => {
  const earned = (id: string, time: number) => ({
    strID: id, strName: id, strDescription: "Complete " + id, bAchieved: true, rtUnlocked: time, flAchieved: 4,
  });
  const result = (...rgAchievements: unknown[]) => steamGameMilestones({ result: 1, data: { rgAchievements } });
  const rows = [earned("a", 100), earned("b", 100), earned("c", 3750)];
  const entries = result(...rows)?.recent;
  assert.equal(entries?.[0]?.description, "Complete a");
  assert.deepEqual(entries?.map(row => !!row.rarest), [false, true, true, true, false]);
  assert.equal(entries?.at(-1)?.elapsedMs, 3650000);
  assert.equal(entries?.at(-2)?.elapsedMs, undefined);
  const uncertain = result(...rows, earned("unknown", 0));
  assert.ok(uncertain?.recent.every(row => !row.rarest && !row.elapsedMs));
  assert.equal(uncertain?.completed, undefined);
  assert.ok(result(...rows, { ...earned("unknown", 300), flAchieved: 0 })?.recent.every(row => !row.rarest));
  const distinct = result(...rows, { ...earned("winner", 300), flAchieved: 0.8 });
  assert.deepEqual(distinct?.recent.filter(row => row.rarest).map(row => row.title), ["winner"]);
});

test("game milestone details preserve each platform’s reward and skip incomplete progress", () => {
  const row = { strID: "one", strName: "Start", bAchieved: true, rtUnlocked: 120 } as NativeSteamAchievement;
  const entry = (provider: string, reward: Partial<NativeSteamAchievement>) =>
    shortcutGameMilestones(provider, [{ nTotal: 1, nAchieved: 1, vecHighlight: [{ ...row, ...reward }],
      vecAchievedHidden: [], vecUnachieved: [] }], false, () => undefined)?.recent[0];
  const score = { gamerscore: 15, description: "Finish the tutorial." };
  for (const record of [entry("xenia", { xeniaScore: score }), entry("xbox-network", { xboxNetworkScore: score })]) {
    assert.equal(record?.description, score.description);
    assert.equal(record?.gamerscore, 15);
    assert.equal(record?.rarest, undefined);
  }
  for (const provider of ["rpcs3", "shadps4", "psn"]) {
    assert.equal(entry(provider, { trophyGrade: "silver" })?.grade, "silver");
  }
});

test("Your Stuff uses earned rows from every shortcut provider without guessing completion or rarity", () => {
  const unlock = { strID: "1", strName: "Start", bAchieved: true, strImage: "approved", rtUnlocked: 120 } as NativeSteamAchievement;
  const hidden = { ...unlock, strID: "2", strName: "Secret", rtUnlocked: 180, flAchieved: 4.5 };
  const full = { nTotal: 2, nAchieved: 2, vecHighlight: [unlock], vecAchievedHidden: [hidden], vecUnachieved: [] };
  const icon = (_id: string, image: string) => image === "approved" ? image : undefined;
  for (const provider of ["retroachievements", "rpcs3", "shadps4", "psn", "xenia", "xbox-network", "gog"]) {
    const summary = shortcutGameMilestones(provider, [full], true, icon);
    assert.equal(summary?.first?.title, "Start");
    assert.equal(summary?.rarest?.title, "Secret");
    assert.equal(summary?.completed?.unlockedAt, 180000);
    assert.deepEqual(summary?.recent.map(r => [r.provider, r.art]), Array(3).fill([provider, "approved"]));
    assert.equal(shortcutGameMilestones(provider, [full], false, icon)?.completed, undefined);
    assert.ok(shortcutGameMilestones(provider, [full], false, icon)?.recent.every(row => !row.rarest));
    const partial = { ...full, nAchieved: 1, vecAchievedHidden: [], vecUnachieved: [{ ...hidden, bAchieved: false }] };
    assert.deepEqual(shortcutGameMilestones(provider, [partial], true, icon)?.recent.map(r => r.kind), ["first"]);
    assert.equal(shortcutGameMilestones(provider, [{ ...full, nTotal: 3 }], true, icon), undefined);
  }
  const subset = { ...full, nTotal: 1, nAchieved: 1, vecHighlight: [{ ...unlock, rtUnlocked: 95 }], vecAchievedHidden: [] };
  const multi = shortcutGameMilestones("retroachievements", [full, subset], true, icon);
  assert.equal(multi?.first?.unlockedAt, 95000);
  assert.equal(multi?.completed?.unlockedAt, 180000);
  assert.equal(shortcutGameMilestones("psn", [{ ...full, vecAchievedHidden: [unlock] }], true, icon), undefined);
});

test("a weekly goal accepts five unique unlocks across providers, a rare unlock, or 100% once each week", () => {
  const state = emptyMilestones();
  for (let i = 1; i < 5; i++) {
    const row = { ...base, provider: i % 2 ? "steam" : "gog", id: String(i), rate: 10 };
    applyMilestone(state, row);
    applyMilestone(state, row);
    assert.equal(state.run, 0);
  }
  assert.equal(state.weekly?.unlocks, 4);
  assert.deepEqual(applyMilestone(state, { ...base, id: "5" }), [{ kind: "streak", count: 1 }]);
  applyMilestone(state, { ...base, id: "6", rate: 9.9 });
  assert.equal(state.run, 1);
  const next = start + 7 * 86400000;
  const rare = applyMilestone(state, { ...base, id: "7", at: next, rate: 0.3 });
  assert.deepEqual(rare.map(row => row.kind), ["ultra", "streak"]);
  assert.equal(state.weekly?.unlocks, 1);
  assert.equal(state.run, 2);
  applyMilestone(state, { ...base, id: "8", at: next + 7 * 86400000, completed: true });
  assert.equal(state.record, 3);
});

test("controller focus lands on the summary or the first game row and all history rows can scroll", async () => {
  const actions: string[] = [];
  let back!: () => void;
  const { MilestoneHistory } = await components("decky-milestone-stats.tsx", ["MilestoneHistory"], {
    readDeckySteamShortcutViewer: () => "account",
    loadPersonalProgress: async () => (id: string, close: () => void) => { actions.push(id); back = close; },
    requestDeckySteamGamepadFocusAfterMount: () => actions.push("restored"),
    createElement, t: (key: string) => key, useRef: (initial: unknown) => ({ current: initial ?? {} }), useLayoutEffect: () => {},
    useState: (initial: unknown) => [initial], dayBounds, useLocalMilestoneArt: () => new Map(), DeckyModalScroll: "scroll", Focusable: "focusable", MilestoneCard: "card", Mark: "mark", MilestoneDetail: "detail",
    historyCss: "", medalCss: "", markKind, milestoneSymbols, milestoneTitle: () => "", readNativeSteamLocale: () => "en",
  });
  const state = emptyMilestones();
  const personal = MilestoneHistory({ state, viewer: "account" });
  const hero = personal.props.children.flat().find((el: any) => el.type === "focusable");
  assert.equal(hero.props.role, "button");
  hero.props.onActivate();
  hero.props.onClick();
  await Promise.resolve();
  assert.deepEqual(actions, ["account"]);
  back();
  assert.deepEqual(actions, ["account", "restored"]);
  for (let i = 0; i < 8; i++) applyMilestone(state, { ...base, id: String(i), rate: 1 });
  for (const game of [true, false]) {
    const modal = MilestoneHistory({ state, game });
    const rows = modal.props.children.flat().filter((el: any) => el.type === "focusable");
    assert.equal(rows.length, state.recent.length + Number(!game));
    assert.equal(rows[0].props.preferredFocus, true);
    if (!game) {
      assert.equal(rows[0].props.children[0].props.compact, true);
      assert.equal(rows[0].props.onGamepadDirection, undefined);
    }
    assert.equal(rows.filter((el: any) => el.props.preferredFocus).length, 1);
    assert.ok(rows.every((el: any) => el.props.tabIndex === 0 && el.props.focusable));
  }
});

test("Stats focuses only the history button, activates with A and restores focus on close", async () => {
  const origin = {};
  const actions: unknown[] = [];
  const { DeckyMilestoneStats } = await components("decky-milestone-stats.tsx", ["DeckyMilestoneStats"], {
    useCommunityViewer: () => undefined,
    createElement, t: (key: string) => key, useSyncExternalStore: () => {}, subscribeMilestones: () => {},
    milestoneRevision: () => 0, milestoneEnabled: () => true, readMilestones: emptyMilestones, unreadMilestones: () => [],
    readDeckySteamShortcutViewer: () => "viewer", Focusable: "focusable", MilestoneCard: "card", DeckyQamDesignIcon: "icon",
    openMilestoneHistory: (_: unknown, close: () => void) => { actions.push("open"); close(); },
    requestDeckySteamGamepadFocusAfterMount: (node: unknown) => actions.push(node),
  });
  const [, card, button] = DeckyMilestoneStats({ targetProps: { onActivated: (node: unknown) => actions.push(node) } }).props.children;
  assert.equal(card.type, "card");
  assert.equal(button.type, "focusable");
  assert.equal(button.props["data-ac-mile-open"], "");
  assert.equal(button.props.role, "button");
  assert.equal(button.props.children[0], "mileHistory");
  button.props.onActivate({ currentTarget: origin });
  assert.deepEqual(actions, [origin, "open", origin]);
});

test("Stats summaries center on D-pad focus without offering a false Select action", async () => {
  const { DeckyQamStatsStop } = await components("decky-qam-home.tsx", ["DeckyQamStatsStop"], {
    createElement, Fragment, Focusable: "focusable",
  });
  const calls: unknown[] = [];
  const group = DeckyQamStatsStop({
    label: "Overview", children: "metrics", onCancel: () => calls.push("back"),
    targetProps: { onFocused: (e: unknown) => calls.push(e) },
  });
  assert.equal(group.props.role, "group");
  assert.equal(group.props.focusable, true);
  assert.equal(group.props.noFocusRing, true);
  assert.equal(group.props.onActivate, undefined);
  const target = { scrollIntoView: (options: unknown) => calls.push(options) };
  group.props.onGamepadFocus({ currentTarget: target });
  group.props.onCancel();
  assert.deepEqual(calls, [{ block: "center", inline: "nearest" }, target, "back"]);
  assert.equal(DeckyQamStatsStop({ children: "legacy" }).type, Fragment);
});

test("late unlocks bridge missed weeks without replaying the latest streak notification", () => {
  const state = emptyMilestones();
  const day = 86400000;
  for (const week of [0, 2]) {
    applyMilestone(state, { ...base, id: "rare" + week, at: start + week * 7 * day, rate: 3 });
  }
  assert.equal(state.run, 1);
  for (let i = 0; i < 5; i++) {
    assert.deepEqual(applyMilestone(state, { ...base, id: "late" + i, at: start + 7 * day + i }), []);
  }
  assert.equal(state.run, 3);
  assert.equal(state.record, 3);
  assert.equal(state.weekly?.unlocks, 1);
  assert.equal(state.week, milestoneWeek(start + 14 * day));
  assert.equal(state.recent.filter(row => row.kind === "streak").length, 2);
});

test("bad timestamps cannot break a weekly bucket and invalid rates never reach saved history", () => {
  const state = emptyMilestones();
  applyMilestone(state, { ...base, at: Number.MAX_SAFE_INTEGER });
  assert.equal(state.tracked, 0);
  applyMilestone(state, { ...base, rate: -1, first: true });
  assert.equal(state.recent[0]?.rate, undefined);
});

test("a completed streak keeps its saved identity and draws a separate completion seal", async () => {
  const state = emptyMilestones();
  const [finish] = applyMilestone(state, { ...base, completed: true });
  assert.equal(finish?.kind, "streak");
  assert.ok(finish);
  assert.equal(markKind(finish), "completed");
  assert.equal(markKind({ kind: "streak", count: 5 }), "streak");
  assert.equal(state.recent[0]?.kind, "streak");
  assert.doesNotMatch(JSON.stringify(state), /"kind":"completed"/u);
  const { MilestoneToastBadge } = await components("ac-milestone-symbol.tsx",
    ["MilestoneToastBadge", "MilestoneSymbol"], { createElement, milestoneSymbols });
  const symbol = renderToStaticMarkup(createElement(MilestoneToastBadge, { kind: markKind(finish) }));
  assert.ok(symbol.includes(milestoneSymbols.completed.path));
  assert.ok(symbol.includes(milestoneSymbols.completed.color));
  assert.ok(!symbol.includes(milestoneSymbols.streak.color));
  assert.match(symbol, /width:18px.*height:18px.*width="12"/u);
});

test("medals keep the kind visible with artwork and fall back to a symbol when loading fails", async () => {
  const { MilestoneSymbol } = await components("ac-milestone-symbol.tsx", ["MilestoneSymbol"], { createElement, milestoneSymbols });
  let failed: string | undefined;
  const { Mark } = await components("ac-milestone-mark.tsx", ["Mark", "medalPlate"], {
    createElement, milestoneSymbols, MilestoneSymbol, readNativeSteamLocale: () => "en",
    steamMilestoneArt: (url: string) => url === "allowed" ? url : undefined,
    useState: () => [failed, (url: string) => { failed = url; }],
  });
  const render = (kind: string, size: number, art?: string, rate?: number) =>
    renderToStaticMarkup(createElement(Mark, { kind, size, art, rate, count: 3 }));
  for (const kind of [...milestoneKinds, "completed"]) for (const size of [44, 64, 72]) {
    const plain = render(kind, size);
    const art = render(kind, size, "allowed");
    assert.ok(plain.includes(milestoneSymbols[kind].path));
    assert.ok(art.includes(milestoneSymbols[kind].path));
    assert.match(art, /ac-medal__badge/u);
    assert.doesNotMatch(plain, /<img|ac-medal__badge/u);
    if (size === 44) assert.doesNotMatch(art, /ac-medal__plate/u);
  }
  assert.doesNotMatch(render("rare", 64, "untrusted", 0), /<img|ac-medal__plate/u);
  assert.doesNotMatch(render("ultra", 64), /ac-medal__plate/u);
  assert.match(render("rare", 64, undefined, 7), />7\.0%/u);
  assert.match(render("ultra", 64, undefined, .12), />0\.12%/u);
  assert.equal(render("ultra", 44).match(/<line /gu)?.length, 6);
  assert.equal(render("ultra", 64, "allowed", .12).match(/<line /gu)?.length, 4);
  assert.match(render("completed", 64), />100%/u);
  const medal = Mark({ kind: "first", size: 44, art: "allowed" });
  medal.props.children[1].props.children.props.children.props.onError();
  assert.doesNotMatch(render("first", 44, "allowed"), /<img|ac-medal__badge/u);
  assert.match(render("first", 44, "allowed"), /<svg/u);
});

test("milestones wait for the newest unlock and a free overlay, then stop on teardown", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let busy = true;
  let shown = 0;
  const notices = milestoneWindow(() => busy);
  notices.unlock(() => shown++);
  t.mock.timers.tick(5000);
  notices.unlock();
  t.mock.timers.tick(5999);
  assert.equal(shown, 0);
  t.mock.timers.tick(1);
  assert.equal(shown, 0);
  busy = false;
  t.mock.timers.tick(500);
  assert.equal(shown, 1);
  notices.unlock(() => shown++);
  notices.dispose();
  t.mock.timers.tick(6000);
  assert.equal(shown, 1);
});

test("milestone links need a local app and an exact target, including the shortcut prefix", async () => {
  const overview = { appid: 620, display_name: "Game", BIsShortcut: () => false, installed: true };
  const { milestoneTarget } = await components("decky-milestone-stats.tsx", ["milestoneTarget"], {
    globalThis: { appStore: { GetAppOverviewByAppID: () => overview } },
  });
  assert.equal(milestoneTarget(base), undefined);
  const old = { ...base, game: "Game", appId: undefined };
  assert.deepEqual(milestoneTarget(old, ["steam:620:a", "steam:620:b"]), { appId: 620, targetId: undefined });
  assert.equal(milestoneTarget(old, ["xenia:620:a"]), undefined);
  const steam = { ...base, targetId: "A" };
  assert.deepEqual(milestoneTarget(steam), { appId: 620, targetId: "A" });
  assert.equal(milestoneTarget({ ...steam, appId: 621 }), undefined);
  overview.installed = false;
  assert.equal(milestoneTarget(steam), undefined);
  overview.BIsShortcut = () => true;
  assert.deepEqual(milestoneTarget({ ...base, provider: "retroachievements", targetId: "ra:64" }),
    { appId: 620, targetId: "ra:64" });
  assert.equal(milestoneTarget({ ...base, provider: "xenia", targetId: "xenia:undefined:1" }), undefined);
});

test("Community reuses the original history, header and unread cards only for a matching synced viewer", async () => {
  let modal: any;
  const state = emptyMilestones();
  const { openMilestoneHistory } = await components("decky-milestone-stats.tsx", ["openMilestoneHistory", "MilestoneHeading"], {
    createElement, MilestoneHistory: "history", LifetimeTotals: "totals", AcCommunity: "community", milestoneDialogStyles: "",
    readNativeSteamLocale: () => "en", communityLabels,
    t: (key: string) => key, readDeckySteamShortcutViewer: () => "me", readMilestones: () => state,
    milestoneEnabled: () => true, unreadMilestones: () => ["unread"], openDeckyStandardModal: (opts: any) => { modal = opts; },
  });
  for (const grant of [undefined, "different-account", "me"]) {
    openMilestoneHistory(undefined, undefined, undefined, grant);
    const synced = grant === "me";
    assert.equal(modal.title, synced ? "AC Community (Preview)" : "mileHistory");
    assert.equal(modal.closeInHeader, true);
    let closed = 0;
    const header = modal.renderTitle(() => { closed++; });
    const [, summary, close] = header.type(header.props).props.children;
    const totals = summary.props.children[1];
    assert.equal(summary.props.children[0].props.children, modal.title);
    assert.equal(close.props.type, "button");
    assert.equal(close.props["aria-label"], "close");
    close.props.onClick();
    assert.equal(closed, 1);
    assert.equal(totals.type, "totals");
    assert.equal(totals.props.state, state);
    const body = modal.renderContent(() => {});
    assert.equal(body.type, "community");
    assert.equal(typeof body.props.personal, synced ? "undefined" : "function");
    const history = body.props.history(true);
    assert.equal(history.type, "history");
    assert.equal(history.props.state, state);
    assert.equal(history.props.autoFocus, true);
    assert.deepEqual(history.props.unread, ["unread"]);
  }
  for (const title of [undefined, "Game milestones"]) {
    openMilestoneHistory(state, undefined, title, "me");
    assert.equal(modal.renderContent(() => {}).type, "history");
    assert.equal(modal.renderTitle, undefined);
    assert.equal(modal.closeInHeader, undefined);
  }
});

test("opening an achievement from history skips QAM focus restoration, Back retains it", async () => {
  let dialog: any;
  let restores = 0;
  const { openMilestoneHistory } = await components("decky-milestone-stats.tsx", ["openMilestoneHistory"], {
    createElement, MilestoneHistory: "history", AcCommunity: "community", t: (key: string) => key,
    readDeckySteamShortcutViewer: () => "viewer", readMilestones: emptyMilestones,
    unreadMilestones: () => [], openDeckyStandardModal: (options: unknown) => { dialog = options; },
  });
  openMilestoneHistory(undefined, () => restores++);
  dialog.renderContent(dialog.onClose).props.history(true).props.close();
  assert.equal(restores, 0);
  openMilestoneHistory(undefined, () => restores++);
  dialog.onClose();
  assert.equal(restores, 1);
});
