import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import assert from "node:assert/strict";
import test from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { sprintLabels } from "../src/platform/decky/ac-sprint-labels";
import { MilestoneSymbol } from "../src/platform/decky/ac-milestone-symbol";
import { milestoneSymbols } from "../src/platform/decky/decky-milestone-labels";
import { nativeSteamText } from "../src/platform/decky/native-localization";

const id = "AC-12ABCDEF789012ABCDEF";
const start = Date.UTC(2026, 8, 25);
const event = { startsAt: start, endsAt: start + 3 * 86400000, now: start + 60000, items: [], unlocks: 5, target: 5, rank: 2, communityUnlocks: 99, goal: 100 };
const selfItem = { provider: "steam", at: start, hash: "a".repeat(64), game: "10", achievement: "FIRST" };
const peerItem = { provider: "steam", game: "10", achievement: "FIRST" };

test("Sprint requests only the selected standing and rejects private fields in the peer result", async () => {
  let payload: object;
  let self = true;
  let items: object[] = [selfItem];
  const { fetchDetail } = await components("ac-sprint-view.tsx", [
    "request", "fetchDetail", "validUnlock", "playerId", "integer",
  ], {
    readDeckySteamShortcutViewer: () => "viewer",
    callDeckyBackendMethod: async (_method: string, route: string, _viewer: string, body: object) => {
      assert.equal(route, "sprint");
      payload = body;
      return { ok: true, id, rank: 2, count: 5, name: "Pilot", level: 8, self, more: false, items };
    },
  });
  const own = await fetchDetail("viewer", event);
  assert.deepEqual(payload!, { action: "detail", offset: 0, start });
  assert.equal(own.items[0].at, start);
  self = false;
  await assert.rejects(() => fetchDetail("viewer", event, { id, self }), /Invalid Sprint detail/);
  items = [peerItem];
  const peer = await fetchDetail("viewer", event, { id, self }, 10);
  assert.deepEqual(payload!, { action: "detail", id, offset: 10, start });
  assert.deepEqual(peer.items, [peerItem]);
  assert.equal(peer.level, 8);
});

test("both Sprint award views pin the medal above scrollable unlocks", async () => {
  let self = false;
  let selectAward: (() => void) | undefined;
  let achievementDetails: string | undefined;
  const entry = { id, self, count: 5, rank: 2 };
  const hooks = await components("ac-sprint-view.tsx", [
    "SprintAwards", "SprintParticipantMedal", "SprintAwardMilestones", "SprintAwardArtwork", "sprintMedalTier", "noUnlocks", "platform", "platforms",
  ], {
    createElement, Fragment, styles: "", MilestoneSymbol, milestoneSymbols, DeckyQamDesignIcon: "span",
    DeckyModalScroll: ({ children }: { children: React.ReactNode }) => createElement("div", { "data-test-scroll": "" }, children),
    AcLevel: ({ level }: { level: number }) => createElement("strong", null, "Level ", level),
    WeekendSprintBadge: () => createElement("span", null, "Weekend Sprint finisher"),
    SprintCase: ({ id: target }: { id: string }) => createElement("div", { "data-sprint-case": target }, "Sprint Trophy Case"),
    CommunityButton: ({ children, onSelect }: { children: React.ReactNode; onSelect: () => void }) => {
      selectAward = onSelect;
      return createElement("button", null, children);
    },
    inspect: (_title: string, node: React.ReactNode) => { achievementDetails = renderToStaticMarkup(node); },
    Medal: () => null, useEffect: () => {}, useRef: () => ({ current: null }),
    labels: () => sprintLabels.en, readNativeSteamLocale: () => "en", t: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, "en"),
    useState: (initial: unknown) => [Array.isArray(initial)
      ? [{ name: "First Victory", game: "Sample Game", description: "Win the opening match.", icon: "https://example.test/award.png", rate: 0.6 }]
      : initial ?? { count: 5, rank: 2, level: 8, items: [self ? selfItem : peerItem], more: false }, () => {}],
  });
  const peer = renderToStaticMarkup(createElement(hooks.SprintAwards, { viewer: "pilot", event, entry }));
  assert.match(peer, /class="ac-sp-participant-header"[^>]*>.*Level 8.*Current Sprint medal.*Silver · Finisher.*Saved after the Sprint.*data-test-scroll="".*Weekend Sprint finisher.*award\.png.*First Victory.*Sample Game · Steam.*Ultra-rare achievement.*0\.6%.*Sprint Trophy Case/);
  assert.match(peer, /data-ac-sprint-milestone="ultra"[^>]*aria-label="Ultra-rare achievement"[^>]*><svg/);
  assert.match(peer, new RegExp('data-sprint-case="' + id + '"'));
  assert.doesNotMatch(peer, /Sep 25/);
  assert.ok(selectAward);
  selectAward();
  assert.match(achievementDetails!, /Sample Game · Steam.*Win the opening match\..*data-ac-sprint-milestone="ultra"/);
  self = true;
  const own = renderToStaticMarkup(createElement(hooks.SprintAwards, { viewer: "pilot", event }));
  assert.match(own, /class="ac-sp-participant-header"[^>]*>.*Your unlocks.*Current Sprint medal.*Silver · Finisher.*data-test-scroll="".*First Victory/);
  assert.match(own, /Steam · Sep 25|Steam · Sep 24/);
});

test("Sprint award badges use known rarity boundaries and recorded milestone flags", async () => {
  const { SprintAwardMilestones } = await components("ac-sprint-view.tsx", ["SprintAwardMilestones"], {
    createElement, MilestoneSymbol, milestoneSymbols,
    t: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, "en"),
  });
  const render = (award: { rate?: number; completed?: boolean; first?: boolean }) =>
    renderToStaticMarkup(createElement(SprintAwardMilestones, { award }));
  for (const award of [{}, { rate: 0 }, { rate: 10 }, { rate: 90 }]) assert.equal(render(award), "");
  assert.match(render({ rate: .99 }), /data-ac-sprint-milestone="ultra"/);
  assert.match(render({ first: true, rate: 1, completed: true }),
    /data-ac-sprint-milestone="first".*data-ac-sprint-milestone="rare".*data-ac-sprint-milestone="completed"/);
});

test("Sprint uses the earned Steam icon even when the viewer still has the achievement locked", async () => {
  const base = "https://cdn.cloudflare.steamstatic.com/steamcommunity/public/images/apps/10/";
  const locked = base + "locked.jpg";
  const publicIcon = base + "public.jpg";
  const schemaIcon = base + "schema.jpg";
  const fullIcon = base + "full.jpg";
  let earned = false;
  let gameKnown = true;
  let localizedDescription: string | undefined;
  let nativeSchema: object | undefined;
  let webSchema: { name: string; icon: string }[] | undefined;
  let normalized: { achievementId: string; title: string; isUnlocked: boolean; badgeImageUrl: string; fullBadgeImageUrl?: string; metrics: [] } | undefined;
  const { resolveSprintAwards } = await components("ac-sprint-awards.ts", [
    "resolveSprintAwards", "steamPublicArt", "steamNativeSchemaAward", "steamAwardArt", "descriptionText",
  ], {
    globalThis: { SteamClient: { Apps: { GetMyAchievementsForApp: async () => [
      { strID: "FIRST", strName: "Local title", bAchieved: earned, bHidden: false, strImage: locked, strDescription: localizedDescription, flAchieved: 3 },
    ] } } },
    readDeckySteamShortcutViewer: () => "viewer",
    trophyLibrary: () => gameKnown ? [{ id: 10, name: "Localized Game" }] : [],
    trophyRate: (rate: unknown) => typeof rate === "number" && rate > 0 && rate <= 100 ? rate : undefined,
    steamRows: (response: unknown) => response,
    readDeckyNativeSteamAchievementSchema: () => nativeSchema,
    readDeckySteamAchievementSchemaCache: () => webSchema,
    getNativeSteamAchievementArtworkSources: (_appId: number, icon: string) => [icon],
    normalizeSteamArtworkUrl: (icon?: string) => icon,
    readDeckyCompactGameState: () => normalized ? { data: { game: { title: "Game", metrics: [] }, achievements: [normalized] } } : undefined,
    readDeckySteamGameDetailState: () => undefined,
    loadDeckyGameDetailState: async () => ({}),
  });
  const result = async (item: object = peerItem, updates: string[] = []) => {
    let resolved: { icon?: string; name?: string } | undefined;
    await resolveSprintAwards("viewer", [item], false, () => true,
      (_index: number, award: { icon?: string; name?: string }) => { resolved = award; updates.push(award.name ?? ""); });
    return resolved;
  };
  assert.equal((await result())?.icon, undefined);
  const updates: string[] = [];
  assert.deepEqual(await result({ ...peerItem, steamArt: publicIcon, steamName: "Public title", steamGame: "Store Game", steamDescription: "Public description" }, updates), {
    game: "Localized Game", name: "Local title", icon: publicIcon, description: "Public description", rate: 3, completed: undefined,
  });
  assert.deepEqual(updates, ["Public title", "Local title"]);
  gameKnown = false;
  localizedDescription = "Localized goal";
  assert.deepEqual(await result({ ...peerItem, steamArt: publicIcon, steamGame: "Store Game", steamDescription: "Public description" }), {
    game: "Store Game", name: "Local title", icon: publicIcon, description: "Localized goal", rate: 3, completed: undefined,
  });
  gameKnown = true;
  localizedDescription = undefined;
  assert.equal((await result({ ...peerItem, steamArt: "https://steamstatic.com.example.org/steamcommunity/public/images/apps/10/icon.jpg" }))?.icon, undefined);
  assert.equal((await result({ ...peerItem, steamArt: publicIcon.replace("/10/", "/11/") }))?.icon, undefined);
  nativeSchema = { groups: [{ achievements: [{ api_name: "FIRST", name: "Schema title", icon_achieved: schemaIcon }] }] };
  assert.equal((await result())?.icon, schemaIcon);
  nativeSchema = undefined;
  webSchema = [{ name: "FIRST", icon: schemaIcon }];
  assert.equal((await result())?.icon, schemaIcon);
  webSchema = undefined;
  normalized = { achievementId: "FIRST", title: "Normalized", isUnlocked: false, badgeImageUrl: locked, metrics: [] };
  assert.equal((await result())?.icon, undefined);
  normalized.fullBadgeImageUrl = fullIcon;
  assert.equal((await result())?.icon, fullIcon);
  normalized = undefined;
  earned = true;
  assert.equal((await result())?.icon, locked);
});

test("Sprint refreshes pending metadata once and replaces the current page", async () => {
  const preceding = Array.from({ length: 10 }, (_, index) => ({ provider: "steam", achievement: "EARLIER" + index }));
  const detail = { count: 11, rank: 2, level: 8, more: false, items: preceding, metadataPending: true };
  const state: unknown[] = [detail, 10, 0, false, false, []];
  const effects: (() => () => void)[] = [];
  let stateIndex = 0;
  let requests = 0;
  let timer: (() => void) | undefined;
  let cleared = false;
  const { SprintAwards } = await components("ac-sprint-view.tsx", ["SprintAwards", "noUnlocks", "platform", "platforms"], {
    createElement, Fragment, AcLevel: "span", WeekendSprintBadge: "span", SprintCase: "span",
    CommunityButton: "button", Medal: () => null, SprintParticipantMedal: "span", DeckyModalScroll: "div", styles: "",
    SprintAwardMilestones: "span", SprintAwardArtwork: "span",
    useRef: (initial: unknown) => ({ current: initial }),
    useEffect: (run: () => () => void) => effects.push(run),
    useState: () => {
      const index = stateIndex++;
      return [state[index], (next: unknown) => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
    },
    labels: () => sprintLabels.en, readNativeSteamLocale: () => "en", t: (key: string) => key,
    sprintMetadataRetry: 5000,
    detailCache: { read: (_viewer: string, fetch: () => Promise<unknown>) => fetch() },
    fetchDetail: async (_viewer: string, _event: object, _entry: object, offset: number) => {
      assert.equal(offset, 10);
      requests++;
      return { ...detail, items: [requests === 1 ? { provider: "steam" } : peerItem] };
    },
    setTimeout: (callback: () => void, delay: number) => { assert.equal(delay, 5000); timer = callback; return 42; },
    clearTimeout: (id: number) => { assert.equal(id, 42); cleared = true; },
  });
  SprintAwards({ viewer: "pilot", event, entry: { id, self: false } });
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const stop = effects[0]!();
  await flush();
  assert.equal(requests, 1);
  assert.deepEqual((state[0] as typeof detail).items, [...preceding, { provider: "steam" }]);
  assert.ok(timer);
  timer();
  await flush();
  assert.equal(requests, 2);
  assert.deepEqual((state[0] as typeof detail).items, [...preceding, peerItem]);
  stop();
  assert.ok(cleared);
  timer();
  await flush();
  assert.equal(requests, 2);
});

test("participant medals follow the player's standing and only saved winners receive Weekend Leader", async () => {
  let locale: keyof typeof sprintLabels = "en";
  const { SprintParticipantMedal } = await components("ac-sprint-view.tsx", ["SprintParticipantMedal", "sprintMedalTier", "Medal"], {
    createElement, labels: () => sprintLabels[locale],
  });
  const render = (count: number, total: number, saved?: { count: number; total: number; goal: number; rank: number }) =>
    renderToStaticMarkup(createElement(SprintParticipantMedal, { event: { target: 5, goal: 100, communityUnlocks: total }, count, saved }));
  assert.equal(render(0, 100), "");
  for (locale of Object.keys(sprintLabels) as (keyof typeof sprintLabels)[]) {
    const labels = sprintLabels[locale];
    for (const [count, total, metal, name] of [
      [1, 100, labels.bronzeMetal, labels.bronze],
      [5, 99, labels.silverMetal, labels.silver],
      [5, 100, labels.goldMetal, labels.gold],
    ] as const) {
      const current = render(count, total);
      assert.ok(current.includes(labels.currentMedal));
      assert.ok(current.includes(metal + " · " + name));
      assert.ok(current.includes(labels.saveMedal));
      assert.ok(!current.includes(labels.winner));
    }
    const saved = render(5, 100, { count: 5, total: 99, goal: 100, rank: 1 });
    assert.ok(saved.includes(labels.savedMedal));
    assert.ok(saved.includes(labels.silverMetal + " · " + labels.silver));
    assert.ok(saved.includes(labels.winner));
    assert.ok(!saved.includes(labels.saveMedal));
  }
});
