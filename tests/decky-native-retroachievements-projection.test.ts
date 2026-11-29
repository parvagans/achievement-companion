import assert from "node:assert/strict";
import test from "node:test";
import type { ResourceState } from "../src/core/cache";
import type { GameDetailSnapshot, NormalizedAchievement } from "../src/core/domain";
import {
  createNativeRetroAchievementsProjectionLoader,
  verifyNativeProjectionLaunch,
  type NativeRetroAchievementsProjectionDependencies,
} from "../src/platform/decky/decky-native-retroachievements-projection";
import type { GamePageAchievementSummary } from "../src/platform/decky/decky-game-page-achievement-summary";
import type { DeckySteamShortcutMetadata } from "../src/platform/decky/decky-steam-shortcut-metadata";

const appId = "2874315920";
const raGameId = "12345";
const shortcut: DeckySteamShortcutMetadata = {
  appId,
  title: "Example ROM",
  platformTag: "SNES",
  exe: '"/usr/bin/retroarch"',
  startDir: '"/roms/SNES"',
};

const mappedSummary: GamePageAchievementSummary = {
  status: "ready",
  appId,
  provider: "retroachievements",
  gameId: raGameId,
  title: "Example ROM",
  earned: 2,
  total: 3,
  source: "backend",
};

function achievement(
  achievementId: string,
  extra: Partial<NormalizedAchievement> = {},
): NormalizedAchievement {
  return {
    providerId: "retroachievements",
    achievementId,
    gameId: raGameId,
    title: `Achievement ${achievementId}`,
    description: `Description ${achievementId}`,
    badgeImageUrl: `https://example.test/${achievementId}.png`,
    isUnlocked: false,
    metrics: [],
    ...extra,
  };
}

function detail(
  achievements: readonly NormalizedAchievement[] = [
    achievement("101", {
      title: "Hardcore Clear",
      isUnlocked: true,
      unlockedAt: 1_730_000_000_000,
      hardcoreUnlockedAt: 1_730_000_000_000,
      unlockMode: "hardcore",
      metrics: [
        { key: "unlocked-count", label: "Unlocked", value: "25" },
        { key: "date-created", label: "Created", value: "2021-11-01 10:30:00" },
      ],
    }),
    achievement("102", {
      title: "Softcore Clear",
      isUnlocked: true,
      unlockedAt: 1_740_000_000_000,
      softcoreUnlockedAt: 1_740_000_000_000,
      unlockMode: "softcore",
    }),
    achievement("103", {
      title: "Locked",
      metrics: [{ key: "date-created", label: "Created", value: "2020-08-15 00:00:00" }],
    }),
  ],
): GameDetailSnapshot {
  return {
    game: {
      providerId: "retroachievements",
      gameId: raGameId,
      title: "Example ROM",
      boxArtImageUrl: "https://example.test/box-art.png",
      platformLabel: "Super Nintendo Entertainment System",
      releaseDateGranularity: "month",
      status: "in_progress",
      summary: { unlockedCount: 2, totalCount: achievements.length },
      metrics: [
        { key: "total-players", label: "Players", value: "100" },
        { key: "released", label: "Released", value: "1993-06-01" },
        { key: "developer", label: "Developer", value: "Example Studio" },
        { key: "publisher", label: "Publisher", value: "Example Publisher" },
        { key: "genre", label: "Genre", value: "Adventure" },
      ],
      communityStats: {
        totalPlayers: 100,
        masteredPlayers: 25,
        masteryPercent: 25,
        beatenHardcoreSamples: 42,
        medianBeatSeconds: 13_800,
        masteredSamples: 25,
        medianMasterySeconds: 24_360,
      },
    },
    achievements,
    refreshedAt: 1_750_000_000_000,
  };
}

function successState(snapshot = detail()): ResourceState<GameDetailSnapshot> {
  return {
    status: "success",
    data: snapshot,
    isStale: false,
    isRefreshing: false,
  };
}

function masteredDetail(): GameDetailSnapshot {
  const snapshot = detail(detail().achievements.map((item) => ({
    ...item,
    isUnlocked: true,
    hardcoreUnlockedAt: item.hardcoreUnlockedAt ?? 1_750_000_000_000,
    unlockMode: "hardcore" as const,
  })));
  return {
    ...snapshot,
    refreshedAt: Date.now(),
    game: {
      ...snapshot.game,
      status: "mastered",
      summary: { unlockedCount: snapshot.achievements.length, totalCount: snapshot.achievements.length },
      metrics: [...snapshot.game.metrics, { key: "highest-award-kind", label: "Award", value: "mastered" }],
    },
  };
}

function createHarness(overrides: Partial<NativeRetroAchievementsProjectionDependencies> = {}) {
  const calls = {
    metadata: [] as string[],
    summary: [] as string[],
    detail: [] as { gameId: string; forceRefresh: boolean }[],
    invalidated: [] as string[],
    invalidationOptions: [] as (boolean | undefined)[],
  };
  const dependencies: NativeRetroAchievementsProjectionDependencies = {
    async loadShortcutMetadata(id) {
      calls.metadata.push(id);
      return id === appId ? shortcut : undefined;
    },
    async loadSummary(id) {
      calls.summary.push(id);
      return mappedSummary;
    },
    async loadDetail(gameId, options) {
      calls.detail.push({ gameId, forceRefresh: options.forceRefresh });
      return successState();
    },
    invalidateSummary(id, options) {
      calls.invalidated.push(id);
      calls.invalidationOptions.push(options?.preserveVisible);
    },
    ...overrides,
  };
  return { loader: createNativeRetroAchievementsProjectionLoader(dependencies), calls };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

test("explicit shortcut metadata gates native RA projection before the shared resolver", async () => {
  const { loader, calls } = createHarness();
  const result = await loader.load("570", "both");
  assert.deepEqual(result, { status: "unavailable", appId: "570", reason: "not-shortcut" });
  assert.deepEqual(calls.summary, []);
  assert.deepEqual(calls.detail, []);
  assert.equal(loader.read("570", "both"), undefined);
});

test("mapped detail preserves RA identities and mode-projected row state", async () => {
  const { loader, calls } = createHarness();
  const both = await loader.load(appId, "both");
  assert.equal(both.status, "ready");
  if (both.status !== "ready") return;
  assert.equal(both.raGameId, raGameId);
  assert.equal(both.boxArtImageUrl, "https://example.test/box-art.png");
  assert.equal(both.platformLabel, "Super Nintendo Entertainment System");
  assert.equal(both.releaseDate, "1993-06-01");
  assert.equal(both.releaseDateGranularity, "month");
  assert.equal(both.developer, "Example Studio");
  assert.equal(both.publisher, "Example Publisher");
  assert.equal(both.genre, "Adventure");
  assert.equal(both.earned, 2);
  assert.equal(both.total, 3);
  assert.equal(both.totalPlayers, 100);
  assert.deepEqual(both.communityStats, detail().game.communityStats);
  assert.equal(both.achievementsAvailableSince, "2020-08-15");
  assert.deepEqual(both.achievements.map((row) => row.achievementId), ["101", "102", "103"]);
  assert.equal(both.achievements[0]?.title, "Hardcore Clear");
  assert.equal(both.achievements[0]?.description, "Description 101");
  assert.equal(both.achievements[0]?.badgeImageUrl, "https://example.test/101.png");
  assert.equal(both.achievements[0]?.unlockedAt, 1_730_000_000_000);
  assert.equal(loader.read(appId, "both"), both);

  const hardcore = await loader.load(appId, "hardcore");
  assert.equal(hardcore.status, "ready");
  if (hardcore.status !== "ready") return;
  assert.equal(hardcore.earned, 1);
  assert.deepEqual(hardcore.achievements.map((row) => row.isUnlocked), [true, false, false]);
  assert.equal(hardcore.achievements[1]?.unlockedAt, undefined);
  assert.equal(loader.read(appId, "both"), undefined);

  const softcore = await loader.load(appId, "softcore");
  assert.equal(softcore.status, "ready");
  if (softcore.status !== "ready") return;
  assert.equal(softcore.earned, 1);
  assert.deepEqual(softcore.achievements.map((row) => row.isUnlocked), [false, true, false]);
  assert.equal(softcore.achievements[0]?.unlockedAt, undefined);
  assert.deepEqual(calls.summary, [appId, appId, appId]);
});

test("loading, ambiguous, unavailable, error, and Steam summaries never publish rows", async () => {
  const summaries: GamePageAchievementSummary[] = [
    { status: "loading", appId },
    { status: "unavailable", appId, reason: "ambiguous-retroachievements-shortcut-mapping" },
    { status: "unavailable", appId, reason: "rom-path-unavailable" },
    { status: "error", appId, message: "network failure" },
    { status: "ready", appId, provider: "steam", earned: 4, total: 10, source: "backend" },
  ];
  for (const summary of summaries) {
    const { loader, calls } = createHarness({ async loadSummary() { return summary; } });
    const result = await loader.load(appId, "both");
    assert.equal(result.status, "unavailable");
    assert.equal(loader.read(appId, "both"), undefined);
    assert.deepEqual(calls.detail, []);
  }
});

test("failed, empty, and invalid detail never create a false zero-achievement game", async () => {
  const states: ResourceState<GameDetailSnapshot>[] = [
    { status: "error", isStale: false, isRefreshing: false },
    successState(detail([])),
    successState(detail([achievement("101"), achievement("101")])),
    successState({ ...detail(), game: { ...detail().game, gameId: "other" } }),
  ];
  for (const state of states) {
    const { loader } = createHarness({ async loadDetail() { return state; } });
    const result = await loader.load(appId, "both");
    assert.equal(result.status, "unavailable");
    assert.equal(loader.read(appId, "both"), undefined);
  }
});

test("verified stale detail remains usable during a provider failure", async () => {
  const { loader } = createHarness({ async loadDetail() {
    return { status: "stale", data: detail(), isStale: true, isRefreshing: false };
  } });
  const result = await loader.load(appId, "both");
  assert.equal(result.status, "ready");
  if (result.status === "ready") assert.equal(result.earned, 2);
});

test("per-app cache prevents late game A data from appearing under game B", async () => {
  const firstSummary = deferred<GamePageAchievementSummary>();
  const secondAppId = "2874315921";
  const { loader } = createHarness({
    async loadShortcutMetadata(id) { return { ...shortcut, appId: id, title: id }; },
    async loadSummary(id) { return id === appId ? firstSummary.promise : { ...mappedSummary, appId: id }; },
  });
  const a = loader.load(appId, "both");
  const b = loader.load(secondAppId, "both");
  const bResult = await b;
  assert.equal(bResult.status, "ready");
  assert.equal(loader.read(appId, "both"), undefined);
  firstSummary.resolve(mappedSummary);
  const aResult = await a;
  assert.equal(aResult.status, "ready");
  assert.equal(loader.read(appId, "both")?.appId, appId);
  assert.equal(loader.read(secondAppId, "both")?.appId, secondAppId);
});

test("invalidation and mode changes discard late detail responses", async () => {
  for (const invalidate of ["refresh", "mode", "dispose"] as const) {
    const pendingDetail = deferred<ResourceState<GameDetailSnapshot>>();
    const { loader } = createHarness({ async loadDetail() { return pendingDetail.promise; } });
    const oldRequest = loader.load(appId, "both");
    await Promise.resolve();
    await Promise.resolve();
    if (invalidate === "refresh") loader.invalidate(appId);
    if (invalidate === "mode") void loader.load(appId, "hardcore");
    if (invalidate === "dispose") loader.dispose();
    pendingDetail.resolve(successState());
    const oldResult = await oldRequest;
    assert.deepEqual(oldResult, { status: "unavailable", appId, reason: "stale-request" });
    assert.equal(loader.read(appId, "both"), undefined);
  }
});

test("force refresh clears shared summary mapping cache and reloads detail", async () => {
  const { loader, calls } = createHarness();
  assert.equal((await loader.load(appId, "both")).status, "ready");
  assert.equal((await loader.load(appId, "both")).status, "ready");
  assert.equal(calls.summary.length, 1);
  assert.equal((await loader.load(appId, "both", { forceRefresh: true })).status, "ready");
  assert.deepEqual(calls.invalidated, [appId, appId]);
  assert.deepEqual(calls.invalidationOptions, [true, true]);
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, true]);
  loader.invalidate(appId);
  assert.equal((await loader.load(appId, "both")).status, "ready");
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, true, false]);
});

test("explicitly refreshing a native RA page publishes fresh progress to its badge", async () => {
  let latestDetail = detail();
  const { loader, calls } = createHarness({
    async loadDetail(gameId, options) {
      calls.detail.push({ gameId, forceRefresh: options.forceRefresh });
      return successState(latestDetail);
    },
  });
  const first = await loader.load(appId, "both");
  assert.equal(first.status, "ready");
  if (first.status === "ready") assert.equal(first.earned, 2);

  latestDetail = detail([...detail().achievements, achievement("104", { isUnlocked: true })]);
  const reopened = await loader.load(appId, "both", { forceRefresh: true });
  assert.equal(reopened.status, "ready");
  if (reopened.status === "ready") assert.equal(reopened.earned, 3);
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, true]);
  assert.deepEqual(calls.invalidated, [appId, appId]);
});

test("verified mastery survives native page re-entry and game exit, but explicit refresh reconciles it", async () => {
  const { loader, calls } = createHarness({
    isDetailFresh: () => true,
    async loadDetail(gameId, options) {
      calls.detail.push({ gameId, forceRefresh: options.forceRefresh });
      return successState(masteredDetail());
    },
  });
  assert.equal((await loader.load(appId, "both")).status, "ready");
  assert.equal((await loader.load(appId, "both", { revalidateOnEntry: true })).status, "ready");
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false]);
  assert.ok(calls.metadata.length > 2, "the shortcut identity is still checked on re-entry");

  loader.invalidate(appId, { refreshIncompleteOnly: true });
  assert.equal((await loader.load(appId, "both", { revalidateOnEntry: true })).status, "ready");
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, false]);

  assert.equal((await loader.load(appId, "both", { forceRefresh: true })).status, "ready");
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, false, true]);
});

test("a completed softcore award still refreshes native progress on re-entry", async () => {
  const completed = detail();
  const oldDetail: GameDetailSnapshot = {
    ...completed,
    game: {
      ...completed.game,
      status: "completed",
      metrics: [...completed.game.metrics, { key: "highest-award-kind", label: "Award", value: "completed" }],
    },
  };
  const newDetail = detail([...completed.achievements, achievement("104", { isUnlocked: true })]);
  let cached = oldDetail;
  const { loader, calls } = createHarness({
    async loadDetail(gameId, options) {
      calls.detail.push({ gameId, forceRefresh: options.forceRefresh });
      if (calls.detail.length > 1) cached = newDetail;
      return successState(cached);
    },
  });
  assert.equal((await loader.load(appId, "both")).status, "ready");
  const reopened = await loader.load(appId, "both", { revalidateOnEntry: true });
  assert.equal(reopened.status, "ready");
  if (reopened.status === "ready") assert.equal(reopened.earned, 3);
  assert.deepEqual(calls.detail.map((call) => call.forceRefresh), [false, false]);
});

test("shortcut path changes invalidate mapping and a mid-request edit blocks publication", async () => {
  let currentShortcut = shortcut;
  const { loader, calls } = createHarness({ async loadShortcutMetadata() { return currentShortcut; } });
  assert.equal((await loader.load(appId, "both")).status, "ready");
  currentShortcut = { ...shortcut, exe: '"/different/rom"' };
  assert.equal((await loader.load(appId, "both")).status, "ready");
  assert.deepEqual(calls.invalidated, [appId]);

  const pendingDetail = deferred<ResourceState<GameDetailSnapshot>>();
  const race = createHarness({
    async loadShortcutMetadata() { return currentShortcut; },
    async loadDetail() { return pendingDetail.promise; },
  });
  const request = race.loader.load(appId, "both");
  await Promise.resolve();
  await Promise.resolve();
  currentShortcut = { ...shortcut, exe: '"/another/rom"' };
  pendingDetail.resolve(successState());
  assert.deepEqual(await request, { status: "unavailable", appId, reason: "stale-request" });
  assert.equal(race.loader.read(appId, "both"), undefined);
});

test("shortcut display-name changes preserve cached RA identity", async () => {
  let currentShortcut = shortcut;
  const { loader, calls } = createHarness({ async loadShortcutMetadata() { return currentShortcut; } });
  const first = await loader.load(appId, "both");
  assert.equal(first.status, "ready");
  for (const title of ["Wrong Name", "abcdef", "Completely Unrelated Title", ""]) {
    currentShortcut = { ...shortcut, title };
    assert.strictEqual(await loader.load(appId, "both"), first);
  }
  assert.equal(calls.summary.length, 1);
  assert.equal(calls.detail.length, 1);
  assert.deepEqual(calls.invalidated, []);
});

test("native re-entry rebuilds an old projection from the newer canonical revision without changing the opened object", async () => {
  let revision="one", loads=0;
  const h=createHarness({isDetailFresh:()=>true,detailRevision:()=>revision,async loadDetail(){loads++;const value=detail();return successState({...value,game:{...value.game,summary:{...value.game.summary,unlockedCount:loads}},canonicalSourceRevision:revision})}});
  const a=await h.loader.load(appId,"both"); revision="two";
  const b=await h.loader.load(appId,"both",{revalidateOnEntry:true});
  assert.notEqual(a,b); assert.equal(loads,2);
  assert.equal(a.status==="ready"?a.detailSnapshot?.game.summary.unlockedCount:0,1);
  assert.equal(b.status==="ready"?b.detailSnapshot?.game.summary.unlockedCount:0,2);
  assert.equal(await h.loader.load(appId,"both"),b); assert.equal(loads,2);
});

test("a saved optical shortcut projects library progress without attesting a launch or crossing Steam owners", async () => {
  const owner = "76561198000000001";
  const other = "76561198000000002";
  let metadata: DeckySteamShortcutMetadata = {
    appId, exe: "/usr/bin/pcsx2", launchOptions: "/dev/sr0",
    opticalDisc: { owner, savedHash: "0123456789abcdef0123456789abcdef" },
  };
  const { loader } = createHarness({
    loadShortcutMetadata: async () => metadata,
    loadSummary: async () => metadata.opticalDisc?.savedHash !== undefined
      ? mappedSummary : { status: "unavailable", appId, reason: "disc-match-required" },
  });

  const saved = await loader.load(appId, "both");
  assert.equal(saved.status, "ready");
  if (saved.status !== "ready") return;
  assert.equal(saved.opticalDiscOwner, owner);
  assert.equal(saved.raGameId, raGameId);
  assert.equal(await verifyNativeProjectionLaunch(saved), undefined);

  metadata = { ...metadata, opticalDisc: { owner: other } };
  const switched = await loader.load(appId, "both", { revalidateOnEntry: true });
  assert.equal(switched.status, "unavailable");
  assert.equal(loader.read(appId, "both"), undefined);
});
