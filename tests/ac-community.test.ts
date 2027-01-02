import { createElement, Fragment, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { acDisplayName } from "../src/platform/decky/ac-player-name";
import assert from "node:assert/strict";
import test from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { sprintLabels } from "../src/platform/decky/ac-sprint-labels";
import { communityLabels } from "../src/platform/decky/ac-community-labels";
import { nativeSteamText } from "../src/platform/decky/native-localization";

const text = (key: Parameters<typeof nativeSteamText>[0], values?: Parameters<typeof nativeSteamText>[1]) =>
  nativeSteamText(key, values, "en");

test("Rivals uses period XP and absolute position for ties, first place, unranked and page boundaries", async () => {
  const { rivalTarget } = await components("ac-community-rivals.tsx", ["rivalTarget"], {});
  const data = { total: 25, position: 11, xp: 920, weeklyXp: 60 };
  assert.deepEqual(rivalTarget(data, true), {offset:0,index:9,score:920,behind:false});
  assert.deepEqual(rivalTarget({...data,position:1},false), {offset:0,index:1,score:60,behind:true});
  assert.deepEqual(rivalTarget({...data,position:0},false), {offset:20,index:4,score:60,behind:false});
  assert.equal(rivalTarget({...data,total:1,position:1},true),undefined);
  assert.equal(rivalTarget({...data,total:0,position:0},false),undefined);
});

test("the Community home uses bumpers for main sections and reserves triggers for sub-navigation", async () => {
  const button = { TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8, BUMPER_LEFT: 5, BUMPER_RIGHT: 6, DIR_DOWN: 10, DIR_LEFT: 11, DIR_RIGHT: 12 };
  let sounds = 0;
  let consumed = 0;
  const labels = communityLabels.en;
  let section: string | undefined;
  const first = { current: true };
  const { AcCommunity } = await components("ac-community.tsx", ["AcCommunity", "sections", "personalSections", "styles"], {
    createElement, Fragment, GamepadButton: button, communityLabels, sprintLabels, CommunityEventView: "sprint", readNativeSteamLocale: () => "en", t: text,
    useEffect: () => {}, useLayoutEffect: () => {}, useRef: (x: unknown) => typeof x === "boolean" ? first : { current: x ?? { ownerDocument: {} } },
    useState: (initial: string) => [section ?? initial, (value: string) => { section = value; }],
    Focusable: "focusable", DeckyModalTabs: "tabs", DeckyModalScroll: "scroll",
    CommunityRankings: "ranks", CommunityPlayers: "players", WeeklyChallenges: "weekly",
    playDeckySteamNavigationSound: () => { sounds++; },
  });
  const render = (show = true) => AcCommunity({ viewer: "pilot", history: show
    ? (initial: boolean) => createElement("history", { initial }) : undefined });
  const press = (key: number, repeat = false) => render().props.onButtonDown({
    detail: { button: key, is_repeat: repeat }, preventDefault() {}, stopPropagation() { consumed++; },
  });
  const strip = () => render().props.children[1].props.children[1].props;
  const tabs = () => strip().children;
  const active = () => tabs().find((tab: any) => tab.props["aria-selected"])?.key;
  assert.equal(strip()["aria-label"], labels.title);
  assert.equal(render().props.children[1].props.children[0].props.children, "L1");
  assert.equal(render().props.children[1].props.children[2].props.children, "R1");
  assert.equal(render().props.children[2].props.initial, true);
  assert.deepEqual(tabs().map((tab: any) => tab.key), ["overview", "rankings", "players", "challenges", "sprint"]);
  assert.equal(tabs()[1].props.children, "Rankings");
  assert.ok(tabs().every((tab: any) => tab.type === "button" && tab.props.tabIndex === -1));
  press(9);
  press(button.TRIGGER_LEFT);
  press(button.TRIGGER_RIGHT);
  press(12);
  press(11);
  assert.equal(consumed, 0);
  press(button.BUMPER_RIGHT);
  assert.equal(consumed, 1);
  assert.equal(render().props.children[2].props.children.type, "ranks");
  press(button.BUMPER_RIGHT, true);
  assert.equal(active(), "rankings");
  assert.equal(sounds, 1);
  press(12);
  assert.equal(active(), "rankings");
  press(button.BUMPER_RIGHT);
  assert.equal(render().props.children[2].props.children.type, "players");
  press(button.BUMPER_RIGHT);
  assert.equal(render().props.children[2].props.children.type, "weekly");
  press(button.BUMPER_RIGHT);
  assert.equal(render().props.children[2].props.children.type, "sprint");
  press(button.BUMPER_RIGHT);
  assert.equal(render().props.children[2].props.initial, false);
  press(button.BUMPER_LEFT);
  assert.equal(active(), "sprint");
  section = undefined;
  assert.equal(render(false).props.children[2].props.children.type, "ranks");
  const personal = (history: boolean) => AcCommunity({ viewer: "pilot",
    history: history ? () => "local history" : undefined, personal: (tab: string) => tab });
  const buttonEvent = (key: number) => ({ detail: { button: key, is_repeat: false }, preventDefault() {}, stopPropagation() {} });
  section = undefined;
  assert.equal(personal(true).props.children[2], "local history");
  personal(true).props.onButtonDown(buttonEvent(button.BUMPER_LEFT));
  assert.equal(personal(true).props.children[2], "mileCollections");
  personal(true).props.onButtonDown(buttonEvent(button.BUMPER_RIGHT));
  assert.equal(personal(true).props.children[2], "local history");
  section = undefined;
  assert.equal(personal(false).props.children[2], "mileRecap");
  personal(false).props.onButtonDown(buttonEvent(button.BUMPER_RIGHT));
  assert.equal(personal(false).props.children[2], "mileChallenges");
});

test("Community Event uses LT and RT without consuming the top-tab bumpers", async () => {
  const target = new EventTarget();
  const panel = {
    addEventListener: target.addEventListener.bind(target),
    // Node 24 requires an options object to remove a capturing listener.
    removeEventListener: (type: string, listener: EventListener, capture: boolean) =>
      target.removeEventListener(type, listener, { capture }),
  };
  const button = { BUMPER_LEFT: 5, BUMPER_RIGHT: 6, TRIGGER_LEFT: 7, TRIGGER_RIGHT: 8 };
  let section = "sprint";
  let cleanup: (() => void) | undefined;
  let sounds = 0;
  const { CommunityEventView } = await components("ac-sprint-view.tsx", ["CommunityEventView", "communityEvents"], {
    createElement, Fragment, GamepadButton: button, Focusable: "div", CommunityScopes: "div",
    SprintView: "div", EventActivityView: "div", styles: "", communityPlayerStyles: "",
    labels: () => sprintLabels.en, useState: () => [section, (next: (current: string) => string) => { section = next(section); }],
    useRef: (initial: unknown) => ({ current: initial === null ? { closest: () => panel } : initial }),
    useEffect: (run: () => (() => void) | void) => { cleanup ??= run() ?? undefined; },
    playDeckySteamNavigationSound: () => sounds++,
  });
  CommunityEventView({ viewer: "pilot", openPlayer: () => {} });
  const press = (key: number, repeat = false) => target.dispatchEvent(new CustomEvent("vgp_onbuttondown", {
    detail: { button: key, is_repeat: repeat }, cancelable: true,
  }));
  assert.equal(press(button.BUMPER_LEFT), true);
  assert.equal(press(button.BUMPER_RIGHT), true);
  assert.equal(section, "sprint");
  assert.equal(press(button.TRIGGER_RIGHT), false);
  assert.equal(section, "weekly");
  assert.equal(press(button.TRIGGER_RIGHT, true), false);
  assert.equal(section, "weekly");
  assert.equal(press(button.TRIGGER_RIGHT), false);
  assert.equal(section, "completionist");
  assert.equal(press(button.TRIGGER_LEFT), false);
  assert.equal(section, "weekly");
  assert.equal(sounds, 3);
  cleanup?.();
  assert.equal(press(button.TRIGGER_LEFT), true);
});

test("community access follows committed sync changes and discards stale account reads", async () => {
  let membership: string | undefined;
  let refresh!: (viewer: string) => void;
  let cleanup!: () => void;
  let reads = 0;
  let completeFirst!: (value: boolean) => void;
  const { useCommunityViewer } = await components("ac-community-access.ts", ["useCommunityViewer"], {
    useState: () => [membership, (next?: string) => { membership = next; }],
    useEffect: (run: () => () => void) => { cleanup = run(); },
    subscribeCloudAccess: (notify: typeof refresh) => { refresh = notify; return () => {}; },
    comparisonSyncEnabled: async () => {
      reads++;
      if (reads === 1) return new Promise<boolean>(resolve => { completeFirst = resolve; });
      return reads > 2;
    },
  });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  assert.equal(useCommunityViewer("one"), undefined);
  refresh("someone-else");
  assert.equal(reads, 1);
  refresh("one");
  await flush();
  completeFirst(true);
  await flush();
  assert.equal(membership, undefined);
  refresh("one");
  await flush();
  assert.equal(membership, "one");
  cleanup();
  assert.equal(useCommunityViewer("two"), undefined);
  cleanup();
  await flush();
  assert.equal(membership, "one");
});

test("Community rankings keep scope controls, weekly XP, levels and an on-demand scoring guide", async () => {
  let scopes!: { options: { value: string }[]; onChange: (scope: string) => void };
  let chosen: unknown;
  let showScoring = false;
  let toggleScoring!: () => void;
  let selectAllTime!: () => void;
  let selectSelf!: () => void;
  let selectedPlayer: string | undefined;
  const statsViewers: string[] = [];
  const { AcLevel } = await components("ac-level.tsx", ["AcLevel"], { createElement, t: text });
  const { LeaderboardScoring } = await components("ac-cloud-leaderboard-view.tsx", ["LeaderboardScoring"], {
    createElement, t: text,
  });
  const { CommunityRankings } = await components("ac-community-rankings.tsx", ["CommunityRankings", "rankingStyles"], {
    acDisplayName,
    createElement, Fragment, communityLabels, readNativeSteamLocale: () => "en", t: text,
    useState: (initial: unknown) => initial === false
      ? [showScoring, (update: (value: boolean) => boolean) => { showScoring = update(showScoring); }]
      : [selectedPlayer, (next?: string) => { selectedPlayer = next; }],
    useRef: () => ({ current: null }),
    useStandings: () => ({
      query: { scope: "following", offset: 0 },
      setQuery: (query: unknown) => { chosen = query; },
      result: {
        total: 2, position: 2, unlocks: 6, points: 2, milestones: 1, weeklyXp: 160, providers: 2,
        entries: [
          { id: "player", rank: 1, name: "Runner", level: 2, weeklyXp: 205 },
          { id: "self", rank: 2, name: "Pilot", level: 1, weeklyXp: 160, self: true },
        ],
      },
    }),
    useCommunityScopeTriggers: () => {},
    CommunityScopes: (props: typeof scopes) => { scopes = props; return null; },
    CommunityButton: ({ children, onSelect, "aria-expanded": expanded, "aria-selected": selected, "aria-label": label }: {
      children: ReactNode; onSelect: () => void; "aria-expanded"?: boolean; "aria-selected"?: boolean; "aria-label"?: string;
    }) => {
      if (label === "How XP works") toggleScoring = onSelect;
      if (children === "All-time") selectAllTime = onSelect;
      if (Array.isArray(children) && children.some(child => isValidElement<{ children: ReactNode }>(child)
        && child.type === "strong" && child.props.children === "Pilot")) {
        selectSelf = onSelect;
      }
      return createElement("button", { "aria-expanded": expanded, "aria-selected": selected, "aria-label": label }, children);
    },
    Rivals: () => null, openPlayer: (viewer: string, entry: {self:boolean}) => {
      assert.equal(entry.self,true);
      statsViewers.push(viewer);
      return { unlocks: 12, completions: 1, streak: 2 };
    },
    AcPlayerStatsStrip: ({ stats }: { stats: { unlocks: number } }) => createElement("div", { "data-own-unlocks": stats.unlocks }),
    DeckyQamDesignIcon: () => null, Focusable: "div",
    AcLevel, LeaderboardScore: () => null, LeaderboardScoring, boardScoreStyles: "", communityPlayerStyles: "",
    requestDeckySteamGamepadFocusAfterMount: () => {},
  });
  const render = () => renderToStaticMarkup(createElement(CommunityRankings, { viewer: "pilot" }));
  const html = render();
  assert.match(html, /Runner.*data-ac-level="2".*Level 2.*205 XP/);
  assert.doesNotMatch(html, /My place/);
  assert.deepEqual(statsViewers, []);
  selectSelf();
  assert.doesNotMatch(render(), /ac-community-player-details/);
  assert.deepEqual(statsViewers, ["pilot"]);
  selectSelf();
  assert.match(html, /aria-expanded="false" aria-label="How XP works">XP/);
  assert.match(html, /aria-selected="false">All-time.*aria-selected="true">Weekly/);
  selectAllTime();
  assert.deepEqual(chosen, { scope: "following", offset: 0, period: "lifetime" });
  assert.doesNotMatch(html, /per eligible unlock|Active providers this week/);
  toggleScoring();
  const expanded = render();
  assert.match(expanded, /aria-expanded="true" aria-label="How XP works">XP.*10 XP per eligible unlock/);
  assert.match(expanded, /Unlocks \(6 × 10\) \+ challenges \(2 × 25\) \+ milestones \(1 × 50\) = 160 XP/);
  assert.match(expanded, /Active providers this week · 2/);
  assert.deepEqual(scopes.options.map(option => option.value), ["community", "following", "friends"]);
  scopes.onChange("friends");
  assert.deepEqual(chosen, { scope: "friends", offset: 0 });
});
