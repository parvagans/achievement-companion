import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import assert from "node:assert/strict";
import test from "node:test";
import { components } from "./helpers/decky-component-declarations";
import { sprintLabels } from "../src/platform/decky/ac-sprint-labels";
import { Mark } from "../src/platform/decky/ac-milestone-mark";
import { MilestoneSymbol } from "../src/platform/decky/ac-milestone-symbol";
import { milestoneSymbols } from "../src/platform/decky/decky-milestone-labels";
import { nativeSteamText } from "../src/platform/decky/native-localization";

const id = "AC-12ABCDEF789012ABCDEF";
const start = Date.UTC(2026, 8, 25);
const event = { startsAt: start, endsAt: start + 3 * 86400000, now: start + 60000, items: [], unlocks: 5, target: 5, rank: 2, communityUnlocks: 99, goal: 100 };
const selfItem = { provider: "steam", at: start, hash: "a".repeat(64), game: "10", achievement: "FIRST" };
const peerItem = { provider: "steam", game: "10", achievement: "FIRST" };

test("Artwork falls back to the next source once and stops as soon as one loads", async () => {
  const tried: string[] = [];
  const { fallbackAwardImages } = await components("ac-award-artwork.ts", ["fallbackAwardImages"], {
    fallbackAwardImage: async (provider: string, source: string) => {
      tried.push(source);
      assert.equal(provider, "retroachievements");
      return source === "backup" ? "data:image/png;base64,abc=" : undefined;
    },
  });
  const result = await fallbackAwardImages("retroachievements", ["first", "first", "backup", "unused"]);
  assert.equal(result, "data:image/png;base64,abc=");
  assert.deepEqual(tried, ["first", "backup"]);
});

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
  assert.deepEqual(payload!, { action: "detail", offset: 0, start, pageSize: 100 });
  assert.equal(own.items[0].at, start);
  self = false;
  await assert.rejects(() => fetchDetail("viewer", event, { id, self }), /Invalid Sprint detail/);
  items = [peerItem];
  const peer = await fetchDetail("viewer", event, { id, self }, 100);
  assert.deepEqual(payload!, { action: "detail", id, offset: 100, start, pageSize: 100 });
  assert.deepEqual(peer.items, [peerItem]);
  assert.equal(peer.level, 8);
});

test("participant deltas reuse known rows in the server's new order", async () => {
  const firstKey = "a".repeat(32);
  const addedKey = "b".repeat(32);
  const added = { provider: "psn", game: "NPWR57054_00", achievement: "psn:13" };
  let replyKeys = [addedKey, firstKey];
  const { fetchDetail } = await components("ac-sprint-view.tsx", [
    "fetchDetail", "validUnlock", "playerId", "integer",
  ], {
    request: async (_viewer: string, command: { known: string[] }) => {
      assert.deepEqual(command.known, [firstKey]);
      return { id, rank: 2, count: 2, name: "Pilot", level: 8, self: false,
        more: false, keys: replyKeys, items: [added, firstKey] };
    },
  });
  const retained = { keys: [firstKey], items: [peerItem] };
  const entry = { id, self: false };
  const result = await fetchDetail("viewer", event, entry, 0, true, undefined, retained);
  assert.deepEqual(result.items, [added, peerItem]);
  assert.equal(result.items[1], peerItem);
  replyKeys = [addedKey, addedKey];
  await assert.rejects(() => fetchDetail("viewer", event, entry, 0, true, undefined, retained), /Invalid Sprint detail/);
});

test("both Sprint award views pin the medal above scrollable unlocks", async () => {
  let self = false;
  let selectAward: (() => void) | undefined;
  let achievementDetails: string | undefined;
  let stateIndex = 0;
  const [ownRows, peerRows] = [[selfItem], [peerItem]];
  const entry = { id, self, count: 5, rank: 2 };
  const hooks = await components("ac-sprint-view.tsx", [
    "SprintAwards", "SprintParticipantMedal", "SprintAwardMilestones", "SprintAwardArtwork", "AchievementAwardDetails", "sprintAwardRarity", "sprintMedalTier", "noUnlocks", "platform", "platforms",
  ], {
    createElement, Fragment, styles: "", medalCss: "", qamStateStyles: "", DeckyQamStateSkeleton: "span",
    Mark, MilestoneSymbol, milestoneSymbols, DeckyQamDesignIcon: "span",
    awardImageSources: (_provider: string, _app: string, icon: string) => [icon],
    DeckyModalScroll: ({ children }: { children: React.ReactNode }) => createElement("div", { "data-test-scroll": "" }, children),
    AcLevel: ({ level }: { level: number }) => createElement("strong", null, "Level ", level),
    WeekendSprintBadge: () => createElement("span", null, "Weekend Sprint finisher"),
    SprintCase: ({ id: target }: { id: string }) => createElement("div", { "data-sprint-case": target }, "Sprint Trophy Case"),
    CommunityButton: ({ onSelect, ...props }: React.ComponentProps<"button"> & { onSelect: () => void }) => {
      selectAward = onSelect;
      return createElement("button", props);
    },
    inspect: (_title: string, node: React.ReactNode) => { achievementDetails = renderToStaticMarkup(node); },
    Medal: () => null, useEffect: () => {}, useRef: () => ({ current: null }),
    labels: () => sprintLabels.en, readNativeSteamLocale: () => "en", t: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, "en"),
    useState: (initial: unknown) => [initial ?? (stateIndex++ === 0
      ? { count: 5, rank: 2, level: 8, items: (self ? ownRows : peerRows), more: false }
      : { items: (self ? ownRows : peerRows), values: [{ name: "First Victory", game: "Sample Game",
        description: "Win the opening match.", icon: "https://example.test/award.png", rate: 0.6 }] }), () => {}],
  });
  const peer = renderToStaticMarkup(createElement(hooks.SprintAwards, { viewer: "pilot", event, entry }));
  assert.match(peer, /class="ac-sp-participant-header"[^>]*>.*Level 8.*Current Sprint medal.*Silver · Finisher.*Saved after the Sprint.*data-test-scroll="".*Weekend Sprint finisher.*award\.png.*First Victory.*Sample Game · Steam.*Ultra-rare achievement.*0\.6%.*Sprint Trophy Case/);
  assert.match(peer, /data-ac-sprint-milestone="ultra"[^>]*aria-label="Ultra-rare achievement"[^>]*><svg/);
  assert.match(peer, /data-ac-award-mark="ultra"[^>]*--mk:#67ffde/);
  assert.match(peer, /class="ac-medal"[^>]*data-kind="ultra"[^>]*>.*ac-medal__rays/);
  assert.match(peer, new RegExp('data-sprint-case="' + id + '"'));
  assert.doesNotMatch(peer, /Sep 25/);
  assert.ok(selectAward);
  selectAward();
  assert.match(achievementDetails!, /data-ac-award-mark="ultra".*data-kind="ultra".*Sample Game · Steam.*Win the opening match\..*data-ac-sprint-milestone="ultra"/);
  self = true;
  stateIndex = 0;
  const own = renderToStaticMarkup(createElement(hooks.SprintAwards, { viewer: "pilot", event }));
  assert.match(own, /class="ac-sp-participant-header"[^>]*>.*Your unlocks.*Current Sprint medal.*Silver · Finisher.*data-test-scroll="".*First Victory/);
  assert.ok(own.includes(new Date(start).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})));
});

test("profile pins use the event achievement details and return to the launching pin", async () => {
  let detail = "";
  const launcher = { isConnected: true };
  let editOptions: unknown;
  const { openPinnedAward } = await components("ac-sprint-view.tsx", [
    "openPinnedAward", "AchievementAwardDetails", "SprintAwardMilestones", "sprintAwardRarity", "platform", "platforms",
  ], {
    createElement, Fragment, milestoneSymbols, MilestoneSymbol, SprintAwardArtwork: "span",
    labels: () => sprintLabels.en, readNativeSteamLocale: () => "en",
    t: (key: Parameters<typeof nativeSteamText>[0]) => nativeSteamText(key, undefined, "en"),
    inspect: (title: string, node: React.ReactNode, button: unknown, options: unknown) => {
      assert.equal(title,"First Victory");
      assert.equal(button,launcher);
      detail = renderToStaticMarkup(node);
      editOptions = options;
    },
  });
  openPinnedAward("First Victory",{name:"First Victory",game:"Sample Game",description:"Win the opening match.",rate:.6,first:true},
    {provider:"psn",game:"NPWR00001_00",achievement:"psn:1"},launcher);
  assert.match(detail,/data-ac-award-mark="ultra".*Sample Game · PSN.*Win the opening match.*0\.6%/);
  assert.match(detail,/data-ac-sprint-milestone="first"/);
  assert.match(detail,/data-ac-sprint-milestone="ultra"/);
  assert.equal(editOptions,undefined);
  const action={label:"Pin achievement",run(){}};
  openPinnedAward("First Victory",{},undefined,launcher,action);
  assert.match(detail,/Achievement details are unavailable/);
  assert.deepEqual(editOptions,{action});
});

test("Sprint award badges use known rarity boundaries and recorded milestone flags", async () => {
  const { SprintAwardMilestones } = await components("ac-sprint-view.tsx", ["SprintAwardMilestones", "sprintAwardRarity"], {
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
    SprintAwardMilestones: "span", SprintAwardArtwork: "span", medalCss: "", qamStateStyles: "", DeckyQamStateSkeleton: "span",
    useRef: (initial: unknown) => ({ current: initial }),
    useEffect: (run: () => () => void) => effects.push(run),
    useState: () => {
      const index = stateIndex++;
      return [state[index], (next: unknown) => { state[index] = typeof next === "function" ? next(state[index]) : next; }];
    },
    labels: () => sprintLabels.en, readNativeSteamLocale: () => "en", t: (key: string) => key,
    sprintMetadataRetry: 5000,
    detailCache: { retained: () => undefined, read: (_viewer: string, fetch: () => Promise<unknown>) => fetch() },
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

test("Sprint can render shared PSN trophy details without a local copy", async () => {
  const { resolveSprintAwards } = await components("ac-sprint-awards.ts", [
    "resolveSprintAwards", "providerRow", "localProjection", "descriptionText", "needsPsnAwardMetadata",
  ], {
    trophyLibrary: () => [{ id: 5 }],
    trophyRate: (rate: unknown) => typeof rate === "number" && rate > 0 && rate <= 100 ? rate : undefined,
    readDeckySteamShortcutViewer: () => "viewer",
    readPsnLibrary: () => undefined, readSavedPsnProgress: () => undefined,
    catalogDisplayIcon: (_provider: string, url: string) => url.startsWith("https://image.playstation.com/") ? url : undefined,
  });
  const result: unknown[] = [];
  await resolveSprintAwards("viewer", [{
    provider: "psn", game: "NPWR00432_00", achievement: "psn:2",
    psnDisplay: { name: "Pilot Trophy", game: "Pilot Game", description: "Finish the event.",
      icon: "https://image.playstation.com/trophy.png", rate: 7.25 },
  }], false, () => true, (_index: number, award: unknown) => result.push(award));
  assert.deepEqual(result, [{ name: "Pilot Trophy", game: "Pilot Game", description: "Finish the event.",
    icon: "https://image.playstation.com/trophy.png", rate: 7.25, completed: undefined }]);
});

test("PSN award references fill missing fields in a local projection", async () => {
  const icon = "https://image.playstation.com/trophy.png";
  const { resolveSprintAwards } = await components("ac-sprint-awards.ts", [
    "resolveSprintAwards", "descriptionText", "needsPsnAwardMetadata",
  ], {
    trophyLibrary: () => [{ id: 5 }],
    trophyRate: (rate: unknown) => rate,
    readDeckySteamShortcutViewer: () => "viewer",
    providerRow: () => ({ name: "Local title", icon, rate: 8 }),
    catalogDisplayIcon: (_provider: string, value: string) => value,
  });
  const result: unknown[] = [];
  await resolveSprintAwards("viewer", [{
    provider: "psn", game: "NPWR00432_00", achievement: "psn:2",
    display: { name: "Pilot Trophy", game: "Pilot Game", description: "Finish the event.", rate: 7.25 },
  }], false, () => true, (_index: number, award: unknown) => result.push(award));
  assert.deepEqual(result, [{ name: "Pilot Trophy", game: "Pilot Game", description: "Finish the event.",
    icon, rate: 8, completed: undefined }]);
});

test("PSN events look up one exact set for missing details and preserve cached values", async () => {
  const calls: unknown[][] = [];
  const game = "NPWR11556_00";
  const icon = "https://image.playstation.com/example.png";
  const { resolveSprintAwards } = await components("ac-sprint-awards.ts", [
    "resolveSprintAwards", "psnAwardMetadata", "descriptionText", "needsPsnAwardMetadata",
  ], {
    trophyLibrary: () => [], readDeckySteamShortcutViewer: () => "viewer",
    trophyRate: (rate: unknown) => rate, catalogDisplayIcon: (_provider: string, value: string) => value,
    isPsnTitleId: (npwr: unknown) => npwr === game, readNativeSteamLocale: () => "de",
    callDeckyBackendMethod: async (...args: unknown[]) => {
      calls.push(args);
      return {
        "psn:2": { game: "Public Game", name: "Public Trophy", description: "Win the round.", icon, rate: 21.3 },
        "psn:3": { game: "Public Game", name: "Other Trophy", description: "Win twice.", icon, rate: 40 },
      };
    },
  });
  const result = new Map<number, unknown>();
  const complete = { game: "Cached Game", name: "Cached name", description: "Complete.", icon, rate: 1.2 };
  await resolveSprintAwards("viewer", [
    { provider: "psn", game, achievement: "psn:2", display: { name: "Cached name", rate: 7.5 } },
    { provider: "psn", game, achievement: "psn:3" },
    { provider: "psn", game, achievement: "psn:4", display: complete },
    { provider: "psn", game: "not-an-npwr", achievement: "psn:2" },
  ], false, () => true, (index: number, award: unknown) => result.set(index, award));

  assert.deepEqual(calls, [["ac_psn_catalog", game, "de"]]);
  assert.deepEqual(result.get(0), { game: "Public Game", name: "Cached name", description: "Win the round.",
    icon, rate: 7.5, completed: undefined });
  assert.deepEqual(result.get(1), { game: "Public Game", name: "Other Trophy", description: "Win twice.",
    icon, rate: 40, completed: undefined });
  assert.deepEqual(result.get(2), { ...complete, completed: undefined });
  assert.equal((result.get(3) as { name?: string }).name, undefined);
});

test("Sprint renders shared RA and local emulator awards without the viewer's library", async () => {
  const { catalogDisplayIcon } = await components("ac-cloud-catalog.ts", ["catalogDisplayIcon", "isCatalogThumbnail"], {
    providers: new Set(["retroachievements", "xenia"]),
    trophyDomains: ["image.playstation.com"], xboxDomains: ["xboxlive.com"],
  });
  const { resolveSprintAwards } = await components("ac-sprint-awards.ts", [
    "resolveSprintAwards", "providerRow", "localProjection", "descriptionText",
  ], {
    trophyLibrary: () => [], trophyRate: (rate: unknown) => rate,
    readDeckySteamShortcutViewer: () => "viewer", catalogDisplayIcon,
  });
  const result: unknown[] = [];
  await resolveSprintAwards("viewer", [{
    provider: "retroachievements", game: "23", achievement: "456",
    display: { name: "First clear", game: "Example", description: "Finish the stage.",
      icon: "https://i.retroachievements.org/Badge/000123_lock.png", rate: 3 },
  }, {
    provider: "xenia",
    display: { name: "Second clear", game: "Example II", description: "Finish the second stage.",
      icon: "https://images.xboxlive.com/achievement.png" },
  }], false, () => true, (_index: number, award: unknown) => result.push(award));
  assert.deepEqual(result, [{ name: "First clear", game: "Example", description: "Finish the stage.",
    icon: "https://i.retroachievements.org/Badge/000123.png", rate: 3, completed: undefined },
  { name: "Second clear", game: "Example II", description: "Finish the second stage.",
    icon: "https://images.xboxlive.com/achievement.png", rate: undefined, completed: undefined }]);
  assert.equal(catalogDisplayIcon("xenia", "https://images.xboxlive.com.example.org/pixel.png"), undefined);
});
