import assert from "node:assert/strict";
import test from "node:test";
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
