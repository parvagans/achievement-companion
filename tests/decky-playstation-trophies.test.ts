import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561198000000001";
const anotherViewer = "76561198000000002";
const shortcut = { appId: 2_580_000_000, viewer, title: "Game" };
const title = { npwr: "NPWR00012_00", service: "trophy2", title: "Game", platforms: ["PS5"] };
const account = { id: "12345", onlineId: "Player1" };
const image = "https://image.api.playstation.com/example.png";
const unlockDate = "2026-03-30T12:00:00Z";
const trophy = { trophyType: "gold", trophyHidden: false, trophyName: "Trophy", trophyDetail: "Description", trophyIconUrl: image };
const data = {
  trophies: [
    { ...trophy, trophyId: 0, trophyGroupId: "default" },
    { ...trophy, trophyId: 1, trophyGroupId: "default", trophyHidden: true },
    { ...trophy, trophyId: 2, trophyGroupId: "001" },
  ],
  groups: [{ trophyGroupId: "001", trophyGroupName: "Expansion" }],
  earned: [
    { trophyId: 0, earned: true, earnedDateTime: unlockDate, trophyEarnedRate: "8.5" },
    { trophyId: 1, earned: false }, { trophyId: 2, earned: false },
  ],
};

function setup() {
  const storage = new Map<string, string>();
  const exchange: { backend: (payload: Record<string, unknown>) => unknown } = {
    backend: payload => payload.action === "finish-sign-in" ? { status: "ok", account } : { status: "ok", data },
  };
  const diagnostics: unknown[] = [];
  function load() {
    return loadLocalComponent("src/platform/decky/providers/playstation/library.ts", {
      "../../decky-backend-bridge": {
        callDeckyBackendMethod: async (method: string, payload: Record<string, unknown>) => {
          assert.equal(method, "playstation_network");
          return exchange.backend(payload);
        },
      },
      "../../decky-diagnostic-logger": { deckyDiagnosticLogger: { record: (event: unknown) => diagnostics.push(event) } },
      "../../storage": {
        readDeckyStorageText: (key: string) => storage.get(key),
        removeDeckyStorageTextPreservingExisting: (key: string) => { storage.delete(key); return true; },
        removeDeckyStorageTextsByPrefix: (prefix: string) => {
          for (const key of storage.keys()) if (key.startsWith(prefix)) storage.delete(key);
        },
        writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { storage.set(key, value); return true; },
      },
    }).exports;
  }
  return { psn: load(), load, storage, exchange, diagnostics };
}

test("linked PSN shortcuts get game-page trophy badges on PS3, PS4, and PS5", () => {
  const { psn } = setup();
  const { exports: { resolvePsnLibraryBadge } } = loadLocalComponent("src/platform/decky/providers/playstation/library-badge.ts", {
    "./library": psn,
  });
  for (const platform of ["PS3", "PS4", "PS5"]) {
    const linkedTitle = { ...title, service: platform === "PS5" ? "trophy2" : "trophy", platforms: [platform] };
    const badge = resolvePsnLibraryBadge(psn.projectPsnTrophies(data, linkedTitle), "en");
    assert.equal(badge?.provider, platform.toLowerCase());
    assert.equal(badge?.countLabel, "1 / 3");
    assert.equal(badge?.progress, 1 / 3);
    assert.equal(badge?.variant, "in-progress");
  }
  const legacy = { ...title, service: "trophy", platforms: [] };
  assert.equal(resolvePsnLibraryBadge(psn.projectPsnTrophies(data, legacy), "en")?.provider, "psn");
  const legacyPs4 = { ...legacy, selectedPlatform: "PS4" };
  assert.equal(resolvePsnLibraryBadge(psn.projectPsnTrophies(data, legacyPs4), "en")?.provider, "ps4");
  assert.equal(resolvePsnLibraryBadge(undefined, "en"), undefined);
});

test("PSN projects ID zero, DLC, timestamps, rarity, and concealed trophies", () => {
  const { psn } = setup();
  const project = psn.projectPsnTrophies(data, title);
  assert.equal(project.isPs5, true);
  assert.equal(project.model.nTotal, 3);
  assert.equal(project.model.nAchieved, 1);
  assert.equal(project.queryBase.nTotal, 2);
  assert.equal(project.querySubsets[0].name, "Expansion");
  assert.equal(project.model.vecHighlight[0].rtUnlocked, Date.parse(unlockDate) / 1000);
  assert.equal(project.model.vecHighlight[0].flAchieved, 8.5);
  assert.equal(project.model.vecUnachieved[0].strDescription, "");
  assert.notEqual(project.model.vecUnachieved[0].strImage, image);
  assert.equal(psn.psnQueryAdapter.key(project.model.vecHighlight[0]), 1);
  assert.equal(psn.projectPsnTrophies({ ...data, earned: data.earned.slice(0, 2) }, title), undefined);
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PC"] }).isPs5, false);
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PS5"] }).isPs5, true);
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PC"], selectedPlatform: "PS5" }).isPs5, true);
});

test("a PSN collection persists independent trophy sets with overlapping trophy IDs", async () => {
  const { psn, load, exchange } = setup();
  const collection = { ...shortcut, title: "Uncharted: The Nathan Drake Collection" };
  const games = ["Drake’s Fortune Remastered", "Among Thieves Remastered", "Drake’s Deception Remastered"].map((name, index) => ({
    ...title, service: "trophy", platforms: ["PS4"], npwr: `NPWR0002${index}_00`, title: name,
  }));
  await psn.finishPsnBrowserSignIn(viewer, "state", "code");
  assert.equal((await psn.savePsnBinding(collection, games[0], () => true)).model.nTotal, 3);
  assert.equal((await psn.savePsnBinding(collection, games[1], () => true, true)).model.nTotal, 6);
  const linked = await psn.savePsnBinding(collection, games[2], () => true, true);
  assert.equal(linked.title, collection.title);
  assert.equal(linked.model.nTotal, 9);
  assert.equal(linked.model.nAchieved, 3);
  const { exports: { resolvePsnLibraryBadge } } = loadLocalComponent("src/platform/decky/providers/playstation/library-badge.ts", {
    "./library": psn,
  });
  assert.equal(resolvePsnLibraryBadge(linked, "en")?.countLabel, "3 / 9");
  assert.equal(resolvePsnLibraryBadge(linked, "en")?.provider, "ps4");
  assert.deepEqual(linked.querySubsets.map((group: { name: string }) => group.name), ["Expansion", games[1]?.title, games[2]?.title]);
  const rows = [linked.queryBase, ...linked.querySubsets.map((group: {model: unknown}) => group.model)]
    .flatMap((model, group) => [...model.vecHighlight, ...model.vecUnachieved].map(row => [row, group]));
  assert.equal(new Set(rows.map(([row]) => row.strID)).size, 9);
  assert.equal(new Set(rows.map(([row, group]) => psn.psnQueryAdapter.key(row, group))).size, 9);
  assert.equal(await psn.savePsnBinding(collection, games[2], () => true, true), "save-failed");
  assert.equal(await psn.savePsnBinding(collection, title, () => true, true), "save-failed");
  const restarted = load();
  assert.deepEqual(restarted.readPsnBoundTitles(collection.appId, viewer).map((set: { npwr: string }) => set.npwr), games.map(game => game.npwr));
  assert.equal(restarted.readSavedPsnProgress(collection.appId, anotherViewer), undefined);
  const refreshed: string[] = [];
  exchange.backend = payload => {
    refreshed.push(String(payload.npwr));
    if (payload.npwr === games[1]?.npwr) return { status: "unavailable" };
    return { status: "ok", data: { ...data, earned: data.earned.map(row => ({ ...row, earned: false })) } };
  };
  const latest = await restarted.reloadPsnProgress(collection.appId, viewer, () => true);
  assert.deepEqual(refreshed, games.map(game => game.npwr));
  assert.equal(latest.model.nTotal, 9);
  assert.equal(latest.model.nAchieved, 1, "The set that could not refresh retains its saved unlock");
  assert.equal(restarted.removePsnTrophySet(collection, restarted.psnTitleKey(games[0])), true);
  assert.equal(restarted.readSavedPsnProgress(collection.appId, viewer).model.nTotal, 6);
  assert.equal(restarted.readPsnBinding(collection.appId, viewer).npwr, games[1]?.npwr);
});

test("PSN reports personal progress for tracked visible locked trophies without using global rarity", () => {
  const { psn } = setup();
  const definitions = data.trophies.map(row => ({ ...row, trophyProgressTargetValue: "250" }));
  const earned = [
    { ...data.earned[0], progressRate: 100 },
    { ...data.earned[1], progressRate: 5 },
    { ...data.earned[2], progressRate: 39, progress: "99", trophyEarnedRate: "12.4" },
  ];
  const project = (personal: Record<string, unknown>, trophyDefinitions = definitions, platform = title) =>
    psn.projectPsnTrophies({ ...data, trophies: trophyDefinitions, earned: [...earned.slice(0, 2), personal] }, platform);
  const personal = earned[2]!;
  const projected = project(personal);
  assert.equal(projected.model.vecHighlight[0].psnProgress, undefined);
  assert.equal(projected.model.vecUnachieved[0].psnProgress, undefined);
  const row = projected.querySubsets[0].model.vecUnachieved[0];
  assert.equal(row.psnProgress, .39);
  assert.equal(row.flAchieved, 12.4);
  assert.equal(row.flCurrentProgress, 99);
  assert.equal(project(data.earned[2]!).querySubsets[0].model.vecUnachieved[0].psnProgress, undefined);
  assert.equal(project({ ...personal, progressRate: 200 }).querySubsets[0].model.vecUnachieved[0].psnProgress, .396);
  assert.equal(project({ trophyId: 2, earned: false, progressRate: 0 }, data.trophies.map(row => ({
    ...row, trophyProgressTargetValue: "",
  }))).querySubsets[0].model.vecUnachieved[0].psnProgress, 0);
  assert.equal(project(personal, definitions, { ...title, service: "trophy", platforms: ["PS4"] })
    .querySubsets[0].model.vecUnachieved[0].psnProgress, undefined);
});

test("PS5 hero presents linked PSN grades, collapsed DLC sets, and a localized latest trophy in both layouts", () => {
  const { psn } = setup();
  const latestDate = "2026-08-31T12:06:00Z";
  const projection = psn.projectPsnTrophies({ ...data,
    trophies: [...data.trophies.slice(0, 2), { ...data.trophies[2], trophyName: "Latest expansion trophy", trophyType: "silver" }],
    earned: [...data.earned.slice(0, 2), { trophyId: 2, earned: true, earnedDateTime: latestDate }],
  }, title);
  assert.ok(projection?.isPs5);
  const { exports: dates } = loadLocalComponent("src/platform/decky/decky-native-achievement-dates.tsx", {
    "./decky-native-achievement-actions": loadLocalComponent("src/platform/decky/decky-native-achievement-actions.tsx").exports,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: "de" }) },
  });
  const { exports } = loadLocalComponent("src/platform/decky/decky-native-playstation-trophy-banner.tsx", {
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps3-controller.svg": "ps3-controller.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps4-controller.svg": "ps4-controller.svg",
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/ps5-controller.svg": "ps5-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": dates,
    "./decky-native-achievement-hero-sets": loadLocalComponent("src/platform/decky/decky-native-achievement-hero-sets.tsx").exports,
  });
  for (const surface of ["library", "overlay"]) {
    assert.match(renderToStaticMarkup(createElement(exports.PlayStationTrophyBanner, { platform: "ps5", projection, surface })),
      /data-ac-native-achievement-hero-anchor="ps5"/u);
  }
  const renderHero = (layout: string, model = projection.model) => renderToStaticMarkup(
    createElement(exports.PlayStationHeroContent, { platform: "ps5", layout, projection: { ...projection, model },
      host: { title: "Linked game", portrait: false } }));
  for (const layout of ["compact", "expanded"]) {
    const hero = renderHero(layout);
    assert.match(hero, /src="ps5\.svg" alt="PlayStation 5"/u);
    assert.match(hero, /<progress[^>]*value="2" max="3"/u);
    assert.equal((hero.match(/<progress/gu) ?? []).length, 1);
    assert.match(hero, /alt="Gold"[^>]*\/><span>1<\/span>/u);
    assert.match(hero, /alt="Silver"[^>]*\/><span>1<\/span>/u);
    assert.match(hero, /1 \/ 2 complete/u);
    assert.match(hero, /aria-expanded="false"/u);
    assert.match(hero, /Latest expansion trophy/u);
    assert.match(hero, /<aside class="ac-native-hero-latest">.*<\/aside><\/div><\/section>$/u);
    assert.match(hero, /<time[^>]*class="ac-native-achievement-unlock-time"[^>]*dateTime="2026-08-31T12:06:00\.000Z"[^>]*>.*31\.08\.26,/u);
  }
  const withoutDatedTrophy = { ...projection.model,
    vecHighlight: projection.model.vecHighlight.map((row: Record<string, unknown>) => ({ ...row, rtUnlocked: 0 })), vecAchievedHidden: [] };
  assert.doesNotMatch(renderHero("compact", withoutDatedTrophy), /ac-native-hero-latest/u);
});

test("PSN account linking accepts only Sony's authorization page and sends the one-time callback to Decky", async () => {
  const { psn, exchange, storage } = setup();
  const state = "a".repeat(32);
  const code = "one-time";
  exchange.backend = () => ({ status: "ok", authorizationUrl: `https://example.com/api/authz/v3/oauth/authorize?state=${state}`, state });
  assert.equal(await psn.beginPsnBrowserSignIn(viewer), undefined);
  const authorizationUrl = `https://ca.account.sony.com/api/authz/v3/oauth/authorize?state=${state}`;
  exchange.backend = payload => payload.action === "begin-sign-in" ? { status: "ok", authorizationUrl, state } : {
    status: payload.state === state && payload.authorizationCode === code ? "ok" : "invalid-authorization",
    account,
  };
  assert.deepEqual(await psn.beginPsnBrowserSignIn(viewer), { authorizationUrl, state });
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, state, code), "ok");
  assert.deepEqual(psn.readPsnAccount(viewer), account);
  assert.equal(Array.from(storage.values()).some(value => value.includes(code)), false);
});

test("PSN keeps cached progress across restart, expiry and offline startup", async () => {
  const { psn, load, exchange, storage, diagnostics } = setup();
  const code = "one-use-authorization-code";
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "state", code), "ok");
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, anotherViewer), undefined);
  exchange.backend = () => ({ status: "reconnect" });
  const restarted = load();
  assert.equal(restarted.readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 1);
  assert.equal((await restarted.loadPsnRunningProjection(shortcut.appId, viewer)).model.nAchieved, 1);
  assert.equal(restarted.psnNeedsReconnect(viewer), true);
  assert.equal(Array.from(storage.values()).some(value => value.includes(code)), false);
  assert.equal(JSON.stringify(diagnostics).includes(code), false);

  exchange.backend = payload => payload.action === "finish-sign-in" ? { status: "ok", account } : { status: "unavailable" };
  assert.equal(await restarted.finishPsnBrowserSignIn(viewer, "state", code), "ok");
  assert.equal(restarted.psnNeedsReconnect(viewer), false);
  assert.equal((await restarted.loadPsnRunningProjection(shortcut.appId, viewer)).model.nAchieved, 1);
  restarted.retryPsnOnReconnect();
  let recovered = 0;
  const updated = { ...data, earned: data.earned.map(row => row.trophyId === 2 ? { ...row, earned: true } : row) };
  assert.equal(restarted.projectPsnTrophies(updated, title).model.nAchieved, 2);
  exchange.backend = () => { recovered++; return { status: "ok", data: updated }; };
  const projection = await restarted.loadPsnRunningProjection(shortcut.appId, viewer);
  assert.equal(recovered, 1, "an unavailable result must not throttle reconnect");
  assert.equal(projection.model.nAchieved, 2);
  assert.equal(restarted.livePsnProgress.get(projection.model)?.account, account.id);
  const cached = await restarted.loadPsnRunningProjection(shortcut.appId, viewer);
  assert.equal(restarted.livePsnProgress.has(cached.model), false);
  assert.equal(restarted.livePsnProgress.has(restarted.readSavedPsnProgress(shortcut.appId, viewer).model), false);
  assert.equal(load().readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 2);
});

test("PSN corrects a shared or unidentified legacy console locally and retains saved trophies", async () => {
  const { psn, load, exchange } = setup();
  await psn.finishPsnBrowserSignIn(viewer, "state", "one-time");
  const shared = { ...title, service: "trophy", platforms: ["PS3", "PS4", "PSVITA"] };
  const unidentified = { ...title, npwr: "NPWR00013_00", service: "trophy", platforms: [] };
  const otherShortcut = { ...shortcut, appId: shortcut.appId + 1 };
  await psn.savePsnBinding(shortcut, shared, () => true);
  await psn.savePsnBinding(otherShortcut, unidentified, () => true);
  let requests = 0;
  exchange.backend = () => { requests++; return { status: "unavailable" }; };
  const seen: [number, boolean][] = [];
  const unsubscribe = psn.subscribePsnBinding((appId: number, progressOnly: boolean) => seen.push([appId, progressOnly]));
  const original = psn.readPsnBinding(shortcut.appId, viewer);
  const noPlatform = psn.readPsnBinding(otherShortcut.appId, viewer);
  assert.equal(psn.setPsnBindingPlatform(shortcut, original, "PS5", () => true), undefined);
  assert.equal(psn.setPsnBindingPlatform(shortcut, original, "PS4", () => false), undefined);
  assert.equal(psn.setPsnBindingPlatform({ ...shortcut, viewer: anotherViewer }, original, "PS4", () => true), undefined);
  assert.equal(psn.setPsnBindingPlatform(shortcut, original, "PS4", () => true).selectedPlatform, "PS4");
  assert.equal(psn.setPsnBindingPlatform(shortcut, original, "PS3", () => true), undefined, "a stale modal cannot replace a newer choice");
  assert.equal(psn.setPsnBindingPlatform(otherShortcut, noPlatform, "PS3", () => true).selectedPlatform, "PS3");
  assert.equal(requests, 0);
  assert.deepEqual(seen, [[shortcut.appId, false], [otherShortcut.appId, false]]);
  unsubscribe();
  const restarted = load();
  assert.deepEqual(restarted.readPsnBinding(shortcut.appId, viewer).platforms, shared.platforms);
  assert.deepEqual(restarted.readPsnBinding(otherShortcut.appId, viewer).platforms, []);
  assert.equal(restarted.readPsnBinding(otherShortcut.appId, viewer).selectedPlatform, "PS3");
  assert.equal(restarted.readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 1);
  assert.equal(restarted.readSavedPsnProgress(otherShortcut.appId, viewer).model.nAchieved, 1);
});

test("PSN Home refreshes and restores its own cached library and hidden games", async () => {
  const { psn, load, exchange } = setup();
  await psn.finishPsnBrowserSignIn(viewer, "state", "one-time");
  const earnedTrophies = { bronze: 3, silver: 1, gold: 0, platinum: 0 };
  const definedTrophies = { bronze: 8, silver: 2, gold: 1, platinum: 1 };
  exchange.backend = payload => {
    assert.equal(payload.action, "library");
    assert.equal(payload.account, account.id);
    assert.equal(payload.force, true);
    return { status: "ok", titles: [
      { ...title, platforms: ["PS5", "PSPC"], artworkUrl: image, earnedTrophies, definedTrophies },
      { ...title, service: "trophy", platforms: ["PS3", "PSVITA"], artworkUrl: "https://example.com/image.png", earnedTrophies, definedTrophies: { ...definedTrophies, bronze: 0 } },
    ] };
  };
  const [modern, legacy] = await psn.refreshPsnProfileTitles(viewer, true);
  assert.equal(modern.id, "trophy2:NPWR00012_00");
  assert.equal(modern.artworkUrl, image);
  assert.equal(modern.earnedAchievements, 4);
  assert.equal(modern.totalAchievements, 12);
  assert.deepEqual(modern.trophyCounts, earnedTrophies);
  assert.equal(legacy.earnedAchievements, 4);
  assert.equal(legacy.totalAchievements, undefined);
  assert.equal(legacy.artworkUrl, undefined);
  assert.equal(psn.setPsnTitleHidden(viewer, modern, true), true);

  exchange.backend = () => ({ status: "unavailable" });
  const restored = load();
  assert.equal(await restored.refreshPsnProfileTitles(viewer, false), "unavailable");
  assert.deepEqual(restored.readSavedPsnProfileTitles(viewer), [modern, legacy]);
  assert.deepEqual(restored.readHiddenPsnTitles(viewer), [{ id: modern.id, title: modern.title }]);
  assert.equal(restored.readSavedPsnProfileTitles(anotherViewer), undefined);
  assert.equal(restored.setPsnTitleHidden(viewer, modern, false), true);
  assert.deepEqual(load().readHiddenPsnTitles(viewer), []);
});

test("PSN Home keeps last-played dates by trophy set across offline restarts", async () => {
  const { psn, load, exchange } = setup();
  await psn.finishPsnBrowserSignIn(viewer, "state", "one-time");
  exchange.backend = payload => {
    assert.equal(payload.action, "play-history");
    assert.equal(payload.account, account.id);
    return { status: "ok", data: { "trophy2:NPWR00012_00": 1796860800000, "trophy:NPWR00012_00": 1796774400000, junk: 1 } };
  };
  const expected = new Map([["trophy2:NPWR00012_00", 1796860800000], ["trophy:NPWR00012_00", 1796774400000]]);
  assert.deepEqual(await psn.refreshPsnPlayHistory(viewer), expected);

  const restored = load();
  exchange.backend = payload => ({ status: payload.action === "disconnect" ? "disconnected" : "unavailable" });
  assert.equal(await restored.refreshPsnPlayHistory(viewer), undefined);
  assert.deepEqual(restored.readPsnPlayHistory(viewer), expected);
  assert.equal(restored.readPsnPlayHistory(anotherViewer).size, 0);
  assert.equal(await restored.disconnectPsnAccount(viewer), true);
  assert.equal(load().readPsnPlayHistory(viewer).size, 0);
});

test("PSN Home offers native achievements for active shortcuts linked to the exact trophy set", async () => {
  const { psn } = setup();
  await psn.finishPsnBrowserSignIn(viewer, "state", "one-time");
  await psn.savePsnBinding(shortcut, title, () => true);
  const runtime = globalThis as { appStore?: { allApps: ReadonlyArray<{ appid: number; app_type: number }> } };
  const previous = runtime.appStore;
  try {
    runtime.appStore = { allApps: [{ appid: shortcut.appId, app_type: 1 }] };
    assert.equal(psn.readPsnLinkedShortcuts(viewer).size, 0);
    runtime.appStore = { allApps: [{ appid: shortcut.appId, app_type: 1073741824 }] };
    assert.equal(psn.readPsnLinkedShortcuts(viewer).get(psn.psnTitleKey(title)), shortcut.appId);
    assert.equal(psn.readPsnLinkedShortcuts(viewer).has(psn.psnTitleKey({ ...title, service: "trophy" })), false);
    assert.equal(psn.readPsnLinkedShortcuts(anotherViewer).size, 0);
    assert.equal(psn.removePsnBinding(shortcut), true);
    assert.equal(psn.readPsnLinkedShortcuts(viewer).size, 0);
  } finally {
    if (previous === undefined) delete runtime.appStore;
    else runtime.appStore = previous;
  }
});

test("switching PSN accounts or unlinking discards in-flight responses from a previous scope", async () => {
  const { psn, exchange } = setup();
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "first", "old-code"), "ok");
  let finish: (value: unknown) => void = () => undefined;
  exchange.backend = payload => payload.action === "finish-sign-in"
    ? { status: "ok", account: { id: "4567", onlineId: "Player2" } }
    : new Promise(resolve => { finish = resolve; });
  const pending = psn.savePsnBinding(shortcut, title, () => true);
  assert.equal(await psn.finishPsnBrowserSignIn(viewer, "second", "new-code"), "ok");
  finish({ status: "ok", data });
  assert.equal(await pending, "save-failed");
  assert.equal(psn.readPsnBinding(shortcut.appId, viewer), undefined);
  exchange.backend = () => ({ status: "ok", data });
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.removePsnBinding(shortcut), true);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, viewer), undefined);
});

function setupPsnBrowserView(t: TestContext, matchOwner = true) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const events: string[] = [];
  const diagnostics: unknown[] = [];
  const loaded: Array<[string, string]> = [];
  const exchanged: Array<[string, string, string]> = [];
  const cancelled: Array<[string, string]> = [];
  function createBrowser(kind: "managed" | "direct") {
    const listeners = new Map<string, (...args: any[]) => void>();
    return {
      listeners,
      on: (event: string, callback: (...args: any[]) => void) => listeners.set(event, callback),
      off: (event: string) => listeners.delete(event),
      SetBounds: () => { events.push(kind + ":bounds"); },
      LoadURL: (url: string) => {
        events.push(kind + ":navigation");
        loaded.push([kind, url]);
      },
      SetBlockedProtocols: (protocol: string) => assert.equal(protocol, "com.scee.psxandroid.scecompcall"),
      SetWindowStackingOrder() {},
      SetVisible: (visible: boolean) => { if (visible) events.push(kind + ":visible"); },
      EnableSteamInput() {},
      SetFocus: (focused: boolean) => { if (focused) events.push(kind + ":focus"); },
    };
  }
  const managed = createBrowser("managed");
  const direct = createBrowser("direct");
  const SteamClient = {
    Browser: { GetBrowserID: async () => 53 },
    BrowserView: {
      Create: (options: unknown) => {
        assert.deepEqual(options, { parentPopupBrowserID: 53, bOnlyAllowTrustedPopups: true });
        events.push("direct:create");
        return direct;
      },
      Destroy: (browser: unknown) => {
        assert.equal(browser, direct);
        events.push("direct:destroy");
      },
    },
  };
  const owner = { SteamClient, addEventListener() {}, removeEventListener() {} };
  const otherWindow = { BrowserWindow: {}, CreateBrowserView: () => assert.fail("a different Steam window must not open sign-in") };
  const ownerInstance = {
    BrowserWindow: owner,
    CreateBrowserView: (name: string, options: { ownerWindow: unknown; bOnlyAllowTrustedPopups: boolean }) => {
      assert.equal(typeof name, "string");
      assert.equal(options.ownerWindow, owner);
      assert.equal(options.bOnlyAllowTrustedPopups, true);
      events.push("managed:create");
      return {
        GetBrowser: () => managed,
        LoadURL: managed.LoadURL,
        Destroy: () => { events.push("managed:destroy"); },
      };
    },
  };
  const globals = {
    SteamClient,
    g_PopupManager: {
      GetPopupForWindow: (window: unknown) => {
        assert.equal(window, owner);
        return {
          RegisterChildBrowserView: (browser: unknown) => {
            const kind = browser === managed ? "managed" : "direct";
            return { Unregister: () => { events.push(kind + ":unregister"); } };
          },
        };
      },
    },
    SteamUIStore: {
      GetFocusedWindowInstance: () => otherWindow,
      WindowStore: { GamepadUIMainWindowInstance: matchOwner ? ownerInstance : otherWindow },
    },
    ResizeObserver: class {
      constructor(callback: () => void) { resize = callback; }
      observe() {}
      disconnect() {}
    },
  };
  let resize: (() => void) | undefined;
  let cleanup: (() => void) | undefined;
  const previous = Object.entries(globals).map(([name, value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    return [name, descriptor] as const;
  });
  t.after(() => {
    cleanup?.();
    for (const [name, descriptor] of previous) {
      if (descriptor === undefined) Reflect.deleteProperty(globalThis, name);
      else Object.defineProperty(globalThis, name, descriptor);
    }
  });
  const state = "a".repeat(32);
  const authorizationUrl = "https://ca.account.sony.com/api/authz/v3/oauth/authorize?state=" + state;
  const callback = (code: string) => "com.scee.psxandroid.scecompcall://redirect?code=" + code + "&state=" + state;
  let width = 0;
  const ownerDocument = { defaultView: owner };
  const { exports } = loadLocalComponent("src/platform/decky/providers/playstation/browser-sign-in.tsx", {
    react: {
      useRef: () => ({ current: { ownerDocument, getBoundingClientRect: () => ({ x: 0, y: 0, width, height: 300 }) } }),
      useEffect: (effect: () => () => void) => { cleanup = effect(); },
      useState: () => [true, () => undefined],
    },
    "../../decky-compact-popup-state": { beginDeckyCompactPopup: () => () => { events.push("qam:released"); } },
    "../../decky-standard-modal": { openDeckyStandardModal: (options: any) => {
      const component = options.renderContent(() => {
        cleanup?.();
        cleanup = undefined;
        options.onClose();
      }).props.children;
      component.type(component.props);
    } },
    "../../native-localization": { nativeSteamText: (key: string) => key },
    "../../decky-psn-native-diagnostics-build": { DECKY_PSN_NATIVE_DIAGNOSTICS: true },
    "../../decky-psn-native-diagnostics": {
      tracePsnNativeDiagnostic: (stage: string, outcome: string, details: unknown) => {
        diagnostics.push({ stage, outcome, details });
        events.push(outcome);
      },
      probeDeckyPsnBrowserNetwork: () => { events.push("probe"); },
    },
    "./library": {
      beginPsnBrowserSignIn: async () => ({ authorizationUrl, state }),
      cancelPsnBrowserSignIn: async (account: string, authState: string) => { cancelled.push([account, authState]); },
      finishPsnBrowserSignIn: async (account: string, authState: string, code: string) => {
        exchanged.push([account, authState, code]);
        return "ok";
      },
    },
  });
  return {
    events, diagnostics, loaded, managed, direct, exchanged, cancelled, state, authorizationUrl, callback,
    open: () => exports.signInToPlayStation(viewer, () => true, () => { events.push("qam:restored"); }) as Promise<string>,
    mount: () => new Promise<void>(resolve => setImmediate(resolve)),
    show: () => { width = 420; resize?.(); resize?.(); },
    cancel: () => exports.cancelDeckyPsnSignIn(),
  };
}

test("a stalled Steam-managed PSN view falls back to one direct view without exposing callback data", async t => {
  const view = setupPsnBrowserView(t);
  const result = view.open();
  await view.mount();
  assert.ok(view.events.includes("browser-managed"));
  assert.ok(view.events.includes("waiting-for-bounds"));
  assert.deepEqual(view.loaded, []);
  view.show();
  assert.deepEqual(view.loaded, [["managed", view.authorizationUrl]]);
  assert.ok(view.events.indexOf("managed:bounds") < view.events.indexOf("managed:navigation"));
  assert.ok(view.events.indexOf("managed:navigation") < view.events.indexOf("managed:visible"));
  assert.ok(view.events.indexOf("managed:visible") < view.events.indexOf("managed:focus"));
  const staleCallback = view.managed.listeners.get("blocked-request");
  assert.ok(staleCallback);
  view.managed.listeners.get("start-request")?.("https://my.account.sony.com/signin");
  view.managed.listeners.get("page-security")?.("https://my.account.sony.com/signin", { bIsSecure: true, bHasCertError: true });
  view.managed.listeners.get("set-title")?.("private-page-title");
  t.mock.timers.tick(9_999);
  assert.equal(view.loaded.length, 1);
  t.mock.timers.tick(1);
  await view.mount();
  assert.deepEqual(view.loaded, [["managed", view.authorizationUrl], ["direct", view.authorizationUrl]]);
  assert.ok(view.events.includes("browser-direct"));
  assert.ok(view.events.indexOf("managed:unregister") < view.events.indexOf("managed:destroy"));
  assert.ok(view.events.indexOf("managed:destroy") < view.events.indexOf("direct:create"));
  assert.ok(view.events.indexOf("direct:navigation") < view.events.indexOf("direct:visible"));
  assert.ok(view.events.indexOf("direct:visible") < view.events.indexOf("direct:focus"));
  assert.equal(view.events.filter(event => event === "probe").length, 1);
  assert.equal(view.events.filter(event => event === "browser-retry").length, 1);
  assert.equal(view.managed.listeners.size, 0);
  staleCallback(view.callback("stale-secret-code"));
  assert.deepEqual(view.exchanged, []);
  view.direct.listeners.get("finished-request")?.("https://my.account.sony.com/signin?private=sign-in-cookie-detail");
  view.direct.listeners.get("blocked-request")?.(view.callback("example-secret-code"));
  assert.equal(await result, "ok");
  assert.deepEqual(view.exchanged, [[viewer, view.state, "example-secret-code"]]);
  assert.deepEqual(view.cancelled, []);
  assert.ok(view.events.includes("page-loaded"));
  assert.ok(view.events.includes("callback-received"));
  for (const event of ["managed:unregister", "managed:destroy", "direct:unregister", "direct:destroy", "qam:restored", "qam:released"]) {
    assert.equal(view.events.filter(item => item === event).length, 1, event);
  }
  assert.equal(view.direct.listeners.size, 0);
  assert.doesNotMatch(JSON.stringify(view.diagnostics), /https:|code=|state=|secret-code|sign-in-cookie-detail|private-page-title|aaaaaaaa/u);
});

test("a Steam-managed PSN view reaching Sony sign-in stays open without creating a fallback", async t => {
  const view = setupPsnBrowserView(t);
  const result = view.open();
  await view.mount();
  view.show();
  view.managed.listeners.get("page-security")?.("https://my.account.sony.com/signin", { bIsSecure: true, bHasCertError: false });
  t.mock.timers.tick(10_000);
  assert.deepEqual(view.loaded, [["managed", view.authorizationUrl]]);
  view.managed.listeners.get("finished-request")?.("https://my.account.sony.com/signin");
  t.mock.timers.tick(30_000);
  assert.deepEqual(view.loaded, [["managed", view.authorizationUrl]]);
  assert.ok(!view.events.includes("browser-retry"));
  assert.ok(!view.events.includes("page-timeout"));
  view.cancel();
  assert.equal(await result, "cancelled");
  assert.deepEqual(view.cancelled, [[viewer, view.state]]);
  assert.equal(view.events.filter(event => event === "managed:destroy").length, 1);
});

test("PSN uses a direct browser only when no Steam WindowInstance owns the modal", async t => {
  const view = setupPsnBrowserView(t, false);
  const result = view.open();
  await view.mount();
  view.show();
  assert.deepEqual(view.loaded, [["direct", view.authorizationUrl]]);
  t.mock.timers.tick(30_000);
  assert.equal(await result, "unavailable");
  assert.ok(view.events.includes("page-timeout"));
  assert.ok(!view.events.includes("browser-retry"));
  assert.deepEqual(view.loaded, [["direct", view.authorizationUrl]]);
  assert.deepEqual(view.cancelled, [[viewer, view.state]]);
  assert.equal(view.events.filter(event => event === "direct:destroy").length, 1);
});

test("PSN diagnostic probe calls Decky without an argument and records a rejected dispatch", async () => {
  const calls: unknown[][] = [];
  const { exports } = loadLocalComponent("src/platform/decky/decky-psn-native-diagnostics.ts", {
    "./decky-psn-native-diagnostics-build": { DECKY_PSN_NATIVE_DIAGNOSTICS: true },
    "./decky-backend-bridge": { callDeckyBackendMethod: async (...args: unknown[]) => {
      calls.push(args);
      if (args[0] === "run_psn_browser_network_diagnostic") throw new Error("unavailable");
    } },
  });
  exports.probeDeckyPsnBrowserNetwork();
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.deepEqual(calls, [
    ["run_psn_browser_network_diagnostic"],
    ["record_psn_native_diagnostic", { stage: "psn-network-probe", outcome: "dispatched", surface: "qam" }],
    ["record_psn_native_diagnostic", { stage: "psn-network-probe", outcome: "dispatch-failed", surface: "qam" }],
  ]);
});

test("both token links close the provider dialog before opening Steam's browser and resume token entry", t => {
  const handlers = new Map<string, () => void>();
  const frames: FrameRequestCallback[] = [];
  const opened: string[] = [];
  let closed = false;
  let hook = 0;
  let state: unknown[] = [];
  let currentViewer = viewer;
  const oldFrame = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
  Object.defineProperty(globalThis, "requestAnimationFrame", { configurable: true, value: (callback: FrameRequestCallback) => frames.push(callback) });
  t.after(() => {
    if (oldFrame === undefined) Reflect.deleteProperty(globalThis, "requestAnimationFrame");
    else Object.defineProperty(globalThis, "requestAnimationFrame", oldFrame);
  });
  const Container = ({ children }: { children: React.ReactNode }) => createElement("div", null, children);
  const { exports } = loadLocalComponent("src/platform/decky/providers/playstation/shortcut-controls.tsx", {
    react: {
      useState: (initial: unknown) => {
        const index = hook++;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (next: unknown) => { state[index] = next; }];
      },
      useEffect: () => undefined,
    },
    "@decky/api": { toaster: { toast: () => undefined } },
    "@decky/ui": { PanelSectionRow: Container,
      ButtonItem({ children, onClick }: { children: string; onClick: () => void }) {
        handlers.set(children, onClick);
        return createElement("button", null, children);
      },
      Navigation: { NavigateToExternalWeb: (url: string) => {
        assert.equal(closed, true);
        opened.push(url);
      } },
    },
    "../../decky-native-achievement-jump": {},
    "../../decky-standard-modal": {},
    "../../decky-settings-dropdown": {},
    "../../assets/achievement-badge/playstation.svg": "playstation.svg",
    "../../decky-text-field": { DeckyTextField: () => createElement("input", { type: "password" }) },
    "../../decky-credential-text-field": { getDeckyCredentialTextFieldMaskStyle: () => ({}) },
    "../../decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => currentViewer },
    "../../native-localization": { nativeSteamText: (key: string) => key },
    "./library": { readPsnAccount: (id: string) => id === anotherViewer ? account : undefined, readHiddenPsnTitles: () => [], psnNeedsReconnect: () => false },
  });
  const render = (reopened = false) => {
    if (reopened) { state = []; closed = false; }
    hook = 0;
    handlers.clear();
    return renderToStaticMarkup(createElement(exports.PsnAccountControls, { closeAccountDialog: () => { closed = true; } }));
  };
  assert.match(render(), /type="password"/u);
  assert.equal(handlers.has("psnSignIn"), false);
  assert.equal(handlers.has("psnReconnect"), false);
  handlers.get("psnManualOpenSony")!();
  assert.equal(closed, true);
  assert.deepEqual(opened, []);
  frames.shift()!(0);
  assert.deepEqual(opened, ["https://store.playstation.com/"]);
  assert.match(render(true), /type="password"/u);
  handlers.get("psnManualOpenToken")!();
  assert.equal(closed, true);
  frames.shift()!(0);
  assert.deepEqual(opened, ["https://store.playstation.com/", "https://ca.account.sony.com/api/v1/ssocookie"]);
  currentViewer = anotherViewer;
  assert.doesNotMatch(render(true), /type="password"/u, "another signed-in account does not inherit the open form");
  assert.ok(handlers.has("psnManualSignIn"));
  handlers.get("psnManualSignIn")!();
  assert.match(render(), /type="password"/u);
});
