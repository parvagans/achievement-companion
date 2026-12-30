import assert from "node:assert/strict";
import test from "node:test";

import { readNativeHiddenAchievementDetails } from "../src/platform/decky/decky-native-hidden-achievement-data";
import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import * as projectionModule from "../src/platform/decky/providers/xbox-network/projection";
import { getXboxNetworkProfileGamerscore, getXboxNetworkTitleSystems } from "../src/providers/xbox-network/profile";
import { parseXboxNetworkTitle } from "../src/providers/xbox-network/model";
import { compareNetworkProfileGames, defaultNetworkProfileGameSort, matchesNetworkProfileGameFilter } from "../src/providers/network-profile";
import { getDeckyCompactParentDestination } from "../src/platform/decky/decky-compact-navigation";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561198000000000";
const anotherViewer = "76561198000000001";
const account = { id: "18446744073709551615", gamertag: "A player", gamerscore: 23_015 };
const shortcut = { appId: 3_120_000_004, viewer, title: "A game" };
const title = { id: "41560817", title: "A game", platforms: ["Xbox360"], legacy: true };
const artworkUrl = "https://image-ssl.xboxlive.com/global/some-image";
const achievement = { id: "0", title: "An achievement", description: "Unlocked details", lockedDescription: "Locked details",
  unlocked: true, hidden: false, gamerscore: 15, artworkUrl, unlockedAt: 1_744_000_000 };
const data = { achievements: [achievement, { ...achievement, id: "1", title: "Spoiler", unlocked: false, hidden: true, gamerscore: 0 }] };

function setup() {
  const storage = new Map<string, string>();
  const calls: Record<string, unknown>[] = [];
  const context = {
    response: (payload: Record<string, unknown>): unknown => payload.action === "achievements" ? { status: "ok", data } : { status: "ok", account },
  };
  function load() {
    return loadLocalComponent("src/platform/decky/providers/xbox-network/library.ts", {
      "./projection": projectionModule,
      "../../decky-backend-bridge": {
        callDeckyBackendMethod: async (method: string, payload: Record<string, unknown>) => {
          assert.equal(method, "xbox_network");
          calls.push(payload);
          return context.response(payload);
        },
      },
      "../../storage": {
        readDeckyStorageText: (key: string) => storage.get(key),
        removeDeckyStorageTextPreservingExisting: (key: string) => { storage.delete(key); return true; },
        removeDeckyStorageTextsByPrefix: (prefix: string) => {
          for (const key of storage.keys()) if (key.startsWith(prefix)) storage.delete(key);
        },
        writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { storage.set(key, value); return true; },
      },
    }).exports as typeof import("../src/platform/decky/providers/xbox-network/library");
  }
  return { context, storage, calls, load, xbox: load() };
}

test("Xbox Network game-page badges use the current viewer's saved shortcut match and live updates", async () => {
  const { xbox, context } = setup();
  let activeViewer: string | undefined = viewer;
  let changed = 0;
  let unsubscribe: (() => void) | undefined;
  const { exports } = loadLocalComponent("src/platform/decky/providers/xbox-network/library-badge.ts", {
    react: {
      useCallback: <T>(callback: T) => callback,
      useSyncExternalStore: (subscribe: (listener: () => void) => () => void, read: () => unknown) => {
        unsubscribe?.();
        unsubscribe = subscribe(() => { changed += 1; });
        return read();
      },
    },
    "../../decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => activeViewer },
    "./library": xbox,
  });
  const badge = (appId = shortcut.appId) => exports.useDeckyXboxNetworkLibraryBadge(String(appId));
  await xbox.loadXboxNetworkAccountStatus(viewer);
  assert.equal(badge(), undefined);
  await xbox.linkXboxNetworkTitle(shortcut, title, () => true);
  assert.equal(changed, 1);
  assert.equal(badge().presentation.provider, "xbox-network");
  assert.equal(badge().presentation.countLabel, "1 / 2");
  assert.equal(badge().presentation.progress, 0.5);
  assert.equal(badge(shortcut.appId + 1), undefined);
  assert.equal(badge(1_011_000), undefined);
  activeViewer = anotherViewer;
  assert.equal(badge(), undefined);
  activeViewer = viewer;
  assert.equal(badge().ready, true);

  context.response = () => ({ status: "ok", data: { achievements: [achievement] } });
  await xbox.refreshXboxNetworkBinding(shortcut.appId, viewer, () => true);
  assert.equal(changed, 2);
  assert.equal(badge().presentation.variant, "perfected");
  assert.equal(badge().presentation.countLabel, "1 / 1");
  assert.equal(xbox.unlinkXboxNetworkTitle(shortcut), true);
  assert.equal(changed, 3);
  assert.equal(badge(), undefined);
  unsubscribe?.();
});

test("Xbox Network separates reported systems and keeps backward compatible Xbox 360 games in their generation", () => {
  assert.deepEqual(getXboxNetworkTitleSystems({ ...title, platforms: ["Xbox360", "XboxOne", "XboxSeries"] }), ["xbox-360"]);
  assert.deepEqual(getXboxNetworkTitleSystems({ ...title, legacy: false, platforms: ["XboxOne", "XboxSeries", "PC", "Win32"] }),
    ["xbox-one", "xbox-series", "pc"]);
  assert.deepEqual(getXboxNetworkTitleSystems({ ...title, legacy: false, platforms: ["Other system", "constructor"] }), ["other"]);
  const scored = { ...title, earnedGamerscore: 10, totalGamerscore: 100 };
  assert.deepEqual(getXboxNetworkProfileGamerscore([scored, { ...scored, id: "2" }]), { earned: 20, total: 200 });
  assert.equal(getXboxNetworkProfileGamerscore([scored, title]), undefined);
  assert.deepEqual(getDeckyCompactParentDestination({ kind: "xbox-network-profile" }), { kind: "provider-chooser" });
});

test("Xbox Network game filters and sorting use known achievement counts, independently of Gamerscore", () => {
  const unknown = { ...title, title: "A", earnedGamerscore: 100, totalGamerscore: 100 };
  const noAchievements = { ...title, title: "B", earnedAchievements: 0, totalAchievements: 0 };
  const unstarted = { ...title, title: "C", earnedAchievements: 0, totalAchievements: 2 };
  const partial = { ...title, title: "D", earnedAchievements: 12, totalAchievements: 15 };
  const perfect = { ...title, title: "E", earnedAchievements: 9, totalAchievements: 9 };
  const games = [unknown, noAchievements, unstarted, partial, perfect];

  assert.deepEqual(games.filter(game => matchesNetworkProfileGameFilter(game, "remaining")), [unstarted, partial]);
  assert.deepEqual(games.filter(game => matchesNetworkProfileGameFilter(game, "unfinished")), [partial]);
  assert.deepEqual(games.filter(game => matchesNetworkProfileGameFilter(game, "perfected")), [perfect]);
  assert.deepEqual(games.filter(game => matchesNetworkProfileGameFilter(game, "no-achievements")), [noAchievements]);
  assert.deepEqual([...games].sort((a, b) => compareNetworkProfileGames(a, b, "completion")), [perfect, partial, unstarted, unknown, noAchievements]);
  assert.deepEqual([...games].sort((a, b) => compareNetworkProfileGames(a, b, "fewest-remaining")), [perfect, unstarted, partial, unknown, noAchievements]);
  const scored = [noAchievements, { ...unstarted, earnedGamerscore: 0 }, { ...partial, earnedGamerscore: 200 }, unknown];
  assert.deepEqual([...scored].sort((a, b) => compareNetworkProfileGames(a, b, "gamerscore")), [scored[2], scored[3], scored[1], scored[0]]);
});

test("Xbox Network keeps earned counts when a cached title has an invalid achievement total", () => {
  const incomplete = parseXboxNetworkTitle({ ...title, earnedAchievements: 43, totalAchievements: 0, totalGamerscore: 3000 });
  assert.equal(incomplete?.earnedAchievements, 43);
  assert.equal(incomplete?.totalAchievements, undefined);
  assert.equal(parseXboxNetworkTitle({ ...title, earnedAchievements: 0, totalAchievements: 0, totalGamerscore: 1000 })?.totalAchievements, undefined);
  assert.equal(parseXboxNetworkTitle({ ...title, earnedAchievements: 0, totalAchievements: 0, totalGamerscore: 0 })?.totalAchievements, 0);
});

test("Network Home sorts dated games newest first and keeps undated games below them", () => {
  const firstPlayed = parseXboxNetworkTitle({ ...title, title: "First", lastPlayedAt: 1796774400000 })!;
  const lastPlayed = parseXboxNetworkTitle({ ...title, title: "Recently played", lastPlayedAt: 1796860800000 })!;
  const undated = parseXboxNetworkTitle({ ...title, title: "Alphabetically first", lastPlayedAt: "invalid" })!;
  assert.equal(undated.lastPlayedAt, undefined);
  assert.deepEqual([undated, firstPlayed, lastPlayed].sort((a, b) => compareNetworkProfileGames(a, b, defaultNetworkProfileGameSort)),
    [lastPlayed, firstPlayed, undated]);
});

test("Xbox Network caches title history by account and isolates hidden titles from other viewers", async () => {
  const { xbox, context, calls, load } = setup();
  await xbox.connectXboxNetworkAccount(viewer, "test-private-key");
  context.response = () => ({ status: "ok", titles: [title] });
  assert.deepEqual(await xbox.refreshXboxNetworkTitles(viewer, true), [title]);
  assert.deepEqual(calls.at(-1), { action: "library", viewer, language: "en", account: account.id, force: true });
  assert.equal(xbox.setXboxNetworkTitleHidden(viewer, title, true), true);

  const restarted = load();
  assert.deepEqual(restarted.readSavedXboxNetworkTitles(viewer), [title]);
  assert.deepEqual(restarted.readHiddenXboxNetworkTitles(viewer), [{ id: title.id, title: title.title }]);
  assert.equal(restarted.readSavedXboxNetworkTitles(anotherViewer), undefined);
  context.response = () => ({ status: "unavailable" });
  assert.equal(await restarted.refreshXboxNetworkTitles(viewer, true), "unavailable");
  assert.deepEqual(restarted.readSavedXboxNetworkTitles(viewer), [title]);
  assert.equal(restarted.setXboxNetworkTitleHidden(viewer, title, false), true);
  assert.deepEqual(restarted.readHiddenXboxNetworkTitles(viewer), []);
});

test("Xbox Network profile only offers native navigation for saved matches to active Steam shortcuts", async () => {
  const { xbox } = setup();
  await xbox.connectXboxNetworkAccount(viewer, "test-private-key");
  await xbox.linkXboxNetworkTitle(shortcut, title, () => true);
  const runtime = globalThis as { appStore?: { allApps: ReadonlyArray<{ appid: number; app_type: number }> } };
  const original = runtime.appStore;
  try {
    runtime.appStore = { allApps: [{ appid: shortcut.appId, app_type: 1 }] };
    assert.equal(xbox.readXboxNetworkLinkedShortcuts(viewer).size, 0);
    runtime.appStore = { allApps: [{ appid: shortcut.appId, app_type: 1073741824 }] };
    assert.equal(xbox.readXboxNetworkLinkedShortcuts(viewer).get(title.id), shortcut.appId);
    assert.equal(xbox.readXboxNetworkLinkedShortcuts(anotherViewer).size, 0);
    assert.equal(xbox.unlinkXboxNetworkTitle(shortcut), true);
    assert.equal(xbox.readXboxNetworkLinkedShortcuts(viewer).size, 0);
  } finally {
    if (original === undefined) delete runtime.appStore;
    else runtime.appStore = original;
  }
});

test("Xbox Network publishes known community unlock rates without assigning rates to unavailable data", () => {
  const result = projectionModule.projectXboxNetworkAchievements({ achievements: [
    { ...achievement, rarityPercent: 6.5 },
    { ...achievement, id: "1", unlocked: false, hidden: true, rarityPercent: 4 },
    { ...achievement, id: "2", rarityPercent: -1 },
  ] }, title);
  assert.ok(result);
  const queries = buildAchievementQueries(shortcut.appId, viewer, result.model, [], projectionModule.xboxNetworkQueryAdapter);
  const rates = queries?.find((entry) => entry.queryKey[2] === "globalpercentages");
  assert.deepEqual(rates?.value, { percentages: { 1: 6.5 } });
});

test("Xbox Network publishes native rows, keeps secret metadata out of Steam queries, and separates count from Gamerscore", () => {
  const { projectXboxNetworkAchievements, xboxNetworkQueryAdapter } = projectionModule;
  const cover = "https://store-images.s-microsoft.com/image/game-cover";
  const projection = projectXboxNetworkAchievements(data, { ...title, artworkUrl: cover });
  assert.ok(projection);
  assert.equal(projection.artworkUrl, cover);
  assert.deepEqual(projection.gamerscore, { earned: 15, total: 15 });
  assert.equal(projection.model.nAchieved, 1);
  assert.equal(projection.model.nTotal, 2);
  assert.deepEqual(projection.querySubsets, []);
  const [unlocked] = projection.model.vecHighlight;
  const [hidden] = projection.model.vecUnachieved;
  assert.ok(unlocked && hidden);
  assert.equal(unlocked.strID, "xbox-network:41560817:0");
  assert.equal(unlocked.rtUnlocked, achievement.unlockedAt);
  assert.equal(hidden.rtUnlocked, 0);
  assert.equal(hidden.strDescription, "");
  assert.equal(hidden.xboxNetworkScore, undefined);
  assert.equal(unlocked.xboxNetworkScore?.gamerscore, 15);
  assert.equal(xboxNetworkQueryAdapter.key(unlocked), 1);
  assert.equal(readNativeHiddenAchievementDetails(hidden)?.title, "Spoiler");
  const queries = buildAchievementQueries(shortcut.appId, viewer, projection.queryBase, projection.querySubsets, xboxNetworkQueryAdapter);
  assert.deepEqual(queries?.map(row => row.queryKey[2]), ["schema", "schema_v2", "user_achievements"]);
  assert.doesNotMatch(JSON.stringify(queries), /Spoiler/u);
  assert.doesNotMatch(JSON.stringify(queries), /game-cover/u);

  const { gamerscore: _unknownScore, ...otherAchievement } = achievement;
  const modern = projectXboxNetworkAchievements({ achievements: [{ ...otherAchievement, unlocked: false,
    artworkUrl: "https://unrelated.example/image.png", progress: { current: 2.5, target: 10 } }] }, { ...title, legacy: false });
  assert.equal(modern?.gamerscore, undefined);
  assert.equal(modern?.model.vecUnachieved[0]?.strImage, "");
  assert.equal(modern?.model.vecUnachieved[0]?.flCurrentProgress, 2.5);
  assert.equal(modern?.model.vecUnachieved[0]?.flMaxProgress, 10);
  assert.equal(projectXboxNetworkAchievements({ achievements: [achievement, achievement] }, title), undefined);
});

test("OpenXBL validates the key and persists only public account metadata in the frontend", async () => {
  const { xbox, context, calls, storage } = setup();
  assert.equal(await xbox.connectXboxNetworkAccount(viewer, "bad key"), "invalid-key");
  assert.equal(calls.length, 0);
  context.response = () => ({ status: "invalid-key" });
  assert.equal(await xbox.connectXboxNetworkAccount(viewer, "test-rejected-key"), "invalid-key");
  assert.equal(storage.size, 0);
  context.response = () => ({ status: "ok", account, apiKey: "test-private-key" });
  assert.equal(await xbox.connectXboxNetworkAccount(viewer, " test-private-key "), "ok");
  assert.equal(calls.at(-1)?.action, "connect");
  assert.equal(calls.at(-1)?.apiKey, "test-private-key");
  assert.deepEqual(xbox.readXboxNetworkAccount(viewer), account);
  assert.doesNotMatch(JSON.stringify([...storage.values()]), /test-private-key/u);

  context.response = () => ({ status: "ok", account: { ...account, gamerscore: account.gamerscore + 10 } });
  assert.equal(await xbox.refreshXboxNetworkAccount(viewer), "ok");
  assert.equal(calls.at(-1)?.action, "refresh");
  assert.equal(calls.at(-1)?.account, account.id);
  assert.equal(xbox.readXboxNetworkAccount(viewer)?.gamerscore, account.gamerscore + 10);
});

test("An explicit OpenXBL refresh bypasses the cached response and saves the new unlock for offline startup", async () => {
  const { xbox, context, calls, load } = setup();
  assert.equal(await xbox.connectXboxNetworkAccount(viewer, "test-private-key"), "ok");
  const linked = await xbox.linkXboxNetworkTitle(shortcut, title, () => true);
  assert.equal(typeof linked === "object" && linked.model.nAchieved, 1);
  const updated = { achievements: [data.achievements[0], { ...data.achievements[1], unlocked: true, unlockedAt: 1_755_000_000 }] };
  context.response = () => ({ status: "ok", data: updated });
  const result = await xbox.refreshXboxNetworkBinding(shortcut.appId, viewer, () => true);
  assert.equal(typeof result === "object" && result.model.vecHighlight.some(row => row.rtUnlocked === 1_755_000_000), true);
  assert.equal(calls.filter(call => call.action === "achievements").length, 2);
  assert.equal(typeof result === "object" && xbox.liveXboxNetworkProgress.get(result.model)?.account, account.id);
  const cached = await xbox.loadXboxNetworkRunningProjection(shortcut.appId, viewer);
  assert.equal(xbox.liveXboxNetworkProgress.has(cached?.model), false);
  const restarted = load();
  context.response = () => ({ status: "unavailable" });
  assert.equal(await restarted.loadXboxNetworkAccountStatus(viewer), "unavailable");
  assert.equal((await restarted.loadXboxNetworkRunningProjection(shortcut.appId, viewer))?.model.nAchieved, 2);
  assert.equal(restarted.readSavedXboxNetworkProgress(shortcut.appId, viewer)?.model.nAchieved, 2);
  context.response = () => ({ status: "ok", account: { ...account, id: "2533274792093122" } });
  assert.equal(await restarted.connectXboxNetworkAccount(viewer, "test-other-key"), "ok");
  assert.equal(restarted.readSavedXboxNetworkProgress(shortcut.appId, viewer), undefined);
});

test("Xbox Network preserves saved progress across offline restart and discards late writes after disconnect", async () => {
  const { xbox, context, calls, load, storage } = setup();
  assert.equal(await xbox.loadXboxNetworkAccountStatus(viewer), "ok");
  assert.equal(calls.at(-1)?.action, "status");
  const linked = await xbox.linkXboxNetworkTitle(shortcut, title, () => true);
  assert.equal(typeof linked === "object" && linked.model.nAchieved, 1);
  assert.equal(calls.at(-1)?.titleId, title.id);
  assert.equal(calls.at(-1)?.legacy, true);

  const restarted = load();
  context.response = () => ({ status: "reconnect" });
  assert.equal((await restarted.loadXboxNetworkRunningProjection(shortcut.appId, viewer))?.model.nAchieved, 1);
  assert.ok(restarted.xboxNetworkNeedsReconnect(viewer));
  assert.equal(restarted.readSavedXboxNetworkProgress(shortcut.appId, anotherViewer), undefined);
  let cached: projectionModule.XboxNetworkProjection | undefined;
  restarted.loadXboxNetworkLibrary({ ...shortcut, identity: title.id, isCurrent: () => true }, value => { cached = value; });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.ok(cached);
  assert.deepEqual(cached, restarted.readSavedXboxNetworkProgress(shortcut.appId, viewer));

  context.response = () => ({ status: "ok", account });
  const accountChanges: Array<[boolean, boolean]> = [];
  const unsubscribe = restarted.subscribeXboxNetworkAccount((_, changed, reauthenticated) => accountChanges.push([changed, reauthenticated]));
  assert.equal(await restarted.connectXboxNetworkAccount(viewer, "test-private-key"), "ok");
  assert.equal(restarted.xboxNetworkNeedsReconnect(viewer), false);
  assert.equal(restarted.readXboxNetworkLibrary(shortcut.appId), cached);
  assert.deepEqual(accountChanges, [[false, true]]);
  unsubscribe();

  let release: ((value: unknown) => void) | undefined;
  context.response = payload => payload.action === "disconnect" ? { status: "disconnected" } : new Promise(resolve => {
    release = resolve;
  });
  const pending = restarted.refreshXboxNetworkBinding(shortcut.appId, viewer, () => true);
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.ok(release, `Expected a fresh request after reconnect: ${JSON.stringify(calls)}`);
  assert.equal(await restarted.disconnectXboxNetworkAccount(viewer), true);
  release({ status: "ok", data });
  assert.equal(await pending, "save-failed");
  assert.equal(restarted.readSavedXboxNetworkProgress(shortcut.appId, viewer), undefined);
  assert.equal(restarted.readXboxNetworkLibrary(shortcut.appId), undefined);
  assert.equal(storage.size, 0);
});
