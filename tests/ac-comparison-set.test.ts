import assert from "node:assert/strict";
import test from "node:test";
import {
  comparisonRows, comparisonSet, consoleComparisonSet, projectionRows, retroComparisonSet, verifySteamSet, type ComparisonProjection, type LocalComparisonSet,
} from "../src/platform/decky/ac-comparison-set";
import { compareRows, raRows, steamRows } from "../src/platform/decky/decky-comparison-model";
import type { NativeRetroAchievementsProjection } from "../src/platform/decky/decky-native-retroachievements-projection";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";
import { components } from "./helpers/decky-component-declarations";

const viewer = "76561198000000000";
const signal = new AbortController().signal;

function row(strID: string, bAchieved = false, bHidden = false): NativeSteamAchievement {
  return {
    strID, strName: "Local title", strDescription: "Local description", strImage: "Local artwork",
    bAchieved, bHidden, rtUnlocked: bAchieved ? 1_760_000_000 : 0,
    flMinProgress: 0, flCurrentProgress: bAchieved ? 1 : 0, flMaxProgress: 1,
  };
}

function model(...rows: NativeSteamAchievement[]): NativeSteamAchievements {
  return {
    nTotal: rows.length, nAchieved: rows.filter(item => item.bAchieved).length,
    vecHighlight: rows.filter(item => item.bAchieved && !item.bHidden),
    vecAchievedHidden: rows.filter(item => item.bAchieved && item.bHidden),
    vecUnachieved: rows.filter(item => !item.bAchieved),
  };
}

type Overrides = {
  viewer?: string;
  appId?: number;
  selectedSet?: number;
  steamSchema?: unknown;
  sets?: readonly NativeRetroAchievementsProjection[];
  readSets?: () => readonly NativeRetroAchievementsProjection[];
  console?: { provider: string; read(): ComparisonProjection | undefined };
  network?: object;
};

async function loadReader(steamRowsForViewer: () => readonly NativeSteamAchievement[] = () => []) {
  const { comparisonSource } = await components("decky-friend-comparison.tsx", ["comparisonSource"], {
    comparisonSet, consoleComparisonSet, projectionRows, retroComparisonSet, verifySteamSet, raRows, steamRows,
    readDeckyProviderConfigs: () => ({ retroAchievements: { username: "Player" } }),
    globalThis: {
      friendStore: { currentUserSteamID: { ConvertTo64BitString: () => viewer } },
      appStore: { GetAppOverviewByAppID: () => ({ display_name: "Same display title" }) },
      SteamClient: { Apps: { GetMyAchievementsForApp: async () => ({ result: 1, data: { rgAchievements: steamRowsForViewer() } }) } },
    },
  });
  return (scope: Overrides, abort = signal): Promise<LocalComparisonSet> => comparisonSource({
    appId: 40, viewer, sets: [], selectedSet: undefined, current: () => true, ...scope,
  }).localSet(abort);
}

function consoleScope(provider: string, projection: ComparisonProjection) {
  return { console: { provider, read: () => projection } };
}

test("automatic comparison sync skips disabled, stale and incomplete reads, deduplicates and accepts resets", async () => {
  const writes: string[] = [];
  let enabled = false;
  let current = true;
  let reads = 0;
  const { syncComparison } = await components("ac-comparison-sync.ts",
    ["syncComparison", "publishOne", "publishing", "sent", "errors"], {
      comparisonSyncEnabled: async () => enabled,
      rememberSet: () => undefined,
      rememberRaceGame: () => undefined,
      requestComparison: async (_viewer: string, command: { bits: string }) => {
        writes.push(command.bits);
        return { updated: true };
      },
    }) as { syncComparison(viewer: string, game: string, valid: () => boolean, read: () => LocalComparisonSet): Promise<void> };
  const send = (earned: boolean) => syncComparison(viewer, "Game", () => current, () => {
    reads++;
    return consoleComparisonSet("gog", { titleId: "123", model: model(row("one", earned)) });
  });
  await send(false);
  assert.equal(reads, 0);
  enabled = true;
  const stale = send(true);
  current = false;
  await stale;
  current = true;
  await syncComparison(viewer, "Game", () => true, () => { throw Error("Incomplete"); });
  assert.deepEqual(writes, []);
  await Promise.all([send(false), send(false)]);
  await send(false);
  await send(true);
  await send(false);
  assert.deepEqual(writes, ["0", "1", "0"]);
});

test("a comparison fingerprint identifies provider rows regardless of labels, order or unlock history", () => {
  const first = comparisonSet("steam", "40", "standard", [row("z", true), row("a", false, true)]);
  const second = comparisonSet("steam", "40", "standard", [
    { ...row("a", true, true), strName: "Translated title", strDescription: "Translated description", rtUnlocked: 1 },
    { ...row("z"), strImage: "Different artwork" },
  ]);
  assert.match(first.key, /^[a-f0-9]{64}$/u);
  assert.equal(first.key, second.key);
  assert.deepEqual([first.total, first.count, first.bits, second.bits], [2, 1, "01", "10"]);

  for (const different of [
    comparisonSet("gog", "40", "standard", [...first.rows]),
    comparisonSet("steam", "41", "standard", [...first.rows]),
    comparisonSet("steam", "40", "standard", [row("a"), row("y", true)]),
  ]) {
    assert.notEqual(first.key, different.key);
  }
});

test("detailed snapshots map hidden unlock states by ID and do not supply a peer unlock date", () => {
  const set = comparisonSet("steam", "40", "standard", [row("z", true), row("a", false, true)]);
  const peer = comparisonRows(set, "10");
  assert.deepEqual(peer.map(item => [item.strID, item.bAchieved, item.bHidden, item.rtUnlocked]), [
    ["a", true, true, 0],
    ["z", false, false, 0],
  ]);
  const theirs = compareRows(set.rows, peer, false).groups.theirs[0];
  assert.ok(theirs);
  assert.equal(theirs.mine.strName, "");
  assert.equal(theirs.mine.strDescription, "");
  assert.notEqual(theirs.mine.strImage, "Local artwork");
  assert.deepEqual(theirs.friend, { earned: true, time: 0 });
  assert.equal(set.rows[1]?.rtUnlocked, 1_760_000_000);
  assert.throws(() => comparisonRows(set, "1"), /Invalid achievement states/u);
  assert.throws(() => comparisonRows(set, "1x"), /Invalid achievement states/u);
});

test("missing and duplicate achievement states cannot become a comparison set", () => {
  const build = (rows: NativeSteamAchievement[]) => comparisonSet("steam", "40", "standard", rows);
  assert.throws(() => build([]), /Incomplete set/u);
  assert.throws(() => build([row(" ")]), /Unknown achievement/u);
  assert.throws(() => build([row("a"), row("a", true)]), /Duplicate achievement/u);
  assert.throws(() => comparisonSet("psn", "trophies", "standard", [
    row("psn:2"), row("psn:trophy2:NPWR01234_00:2"),
  ], () => "psn:trophy2:NPWR01234_00:2"), /Duplicate achievement/u);
  for (const inconsistent of [{ nTotal: 3 }, { nAchieved: 0 }]) {
    assert.throws(() => projectionRows({ model: { ...model(row("earned", true, true), row("locked")), ...inconsistent } }),
      /Incomplete progress/u);
  }
});

test("Steam requires full live schema membership and honors the selected group", async () => {
  const steamSchema = { groups: [
    { id: 0, achievements: [{ api_name: "base" }, { api_name: "old", archived: true }] },
    { id: 2, achievements: [{ api_name: "expansion" }] },
    { id: 3, developeronly: true, achievements: [{ api_name: "dev" }] },
    { id: 4, archived: true, achievements: [{ api_name: "archived" }] },
  ] };
  let own = [row("expansion", true, true), row("base")];
  const read = await loadReader(() => own);
  const all = await read({ steamSchema });
  const expansion = await read({ steamSchema, selectedSet: 2 });
  const base = await read({ steamSchema, selectedSet: 0 });
  assert.deepEqual([all.total, all.bits, base.bits, expansion.bits], [2, "01", "0", "1"]);
  assert.deepEqual(expansion.rows.map(item => item.strID), ["expansion"]);
  assert.notEqual(all.key, expansion.key);
  assert.notEqual((await read({ appId: 41, steamSchema })).key, all.key);
  await assert.rejects(read({ steamSchema, selectedSet: 3 }), /Steam set unavailable/u);

  own = [row("expansion", true), row("unrelated")];
  await assert.rejects(read({ steamSchema }), /Incomplete Steam set/u);
  own = [row("expansion", true)];
  await assert.rejects(read({ steamSchema }), /Incomplete Steam set/u);
  assert.equal((await read({ steamSchema, selectedSet: 2 })).key, expansion.key);
});

function retroSet(raGameId: string, mode: NativeRetroAchievementsProjection["mode"], achievementId: string):
  NativeRetroAchievementsProjection {
  return {
    status: "ready", appId: "40", raGameId, title: "Game", mode, earned: 1, total: 1,
    achievements: [{ providerId: "retroachievements", gameId: raGameId, achievementId, title: "Badge",
      isUnlocked: true, points: 5, metrics: [] }],
  };
}

test("Both derives exact RA mode matches only when every earned badge has a known mode", () => {
  const game = retroSet("112", "both", "1");
  assert.equal(retroComparisonSet([game], "both").alternatives, undefined);
  const badge = game.achievements[0]!;
  const full = { ...game, total: 3, earned: 2, achievements: [
    { ...badge, unlockMode: "hardcore" as const },
    { ...badge, achievementId: "2", softcoreUnlockedAt: 123 },
    { ...badge, achievementId: "3", isUnlocked: false },
  ] };
  const both = retroComparisonSet([full], "both");
  assert.equal(both.bits, "110");
  assert.deepEqual(both.alternatives?.map(set => [set.raMode, set.bits]), [["hardcore", "100"], ["softcore", "010"]]);
  const hard = retroComparisonSet([{ ...full, mode: "hardcore" }], "hardcore");
  assert.equal(both.alternatives?.[0]?.key, hard.key);
  assert.equal(hard.alternatives, undefined);
  assert.notEqual(both.key, hard.key);
});

test("RetroAchievements uses the current selected sets and separates hardcore and softcore", async () => {
  const main = retroSet("112", "hardcore", "123");
  const extra = retroSet("425", "hardcore", "456");
  const read = await loadReader();
  const hard = await read({ sets: [main, extra] });
  const reversed = await read({ sets: [extra, main] });
  const subset = await read({ sets: [main, extra], readSets: () => [extra] });
  const soft = await read({ sets: [{ ...main, mode: "softcore" }, { ...extra, mode: "softcore" }] });
  assert.equal(hard.key, reversed.key);
  assert.deepEqual([hard.total, hard.bits, subset.total, subset.rows[0]?.strID], [2, "11", 1, "ra:456"]);
  assert.notEqual(hard.key, subset.key);
  assert.notEqual(hard.key, soft.key);
  await assert.rejects(read({ sets: [main], readSets: () => [{ ...main, total: 2 }] }), /Incomplete RA set/u);
  await assert.rejects(read({ sets: [main], readSets: () => [{ ...main, mode: "both" }] }), /Incomplete RA set/u);
});

test("PlayStation normalizes primary and extra trophy IDs in a bundle and keeps the selected native IDs", async () => {
  const read = await loadReader();
  const first = { service: "trophy2", npwr: "NPWR01234_00" };
  const second = { service: "trophy", npwr: "NPWR04567_00" };
  const mainA = row("psn:2", true, true);
  const extraB = row("psn:trophy:NPWR04567_00:2");
  const extraA = row("psn:trophy2:NPWR01234_00:2", true, true);
  const mainB = row("psn:2");
  const projectionA = { model: model(mainA, extraB), queryBase: model(mainA), querySubsets: [{ id: 3, model: model(extraB) }] };
  const projectionB = { model: model(mainB, extraA), queryBase: model(mainB), querySubsets: [{ id: 7, model: model(extraA) }] };
  assert.throws(() => consoleComparisonSet("psn", { ...projectionA, titleId: first.npwr }, 0, second), /PSN identity/);
  const scopeA = { ...consoleScope("psn", projectionA), network: { provider: "psn", psnBase: first } };
  const scopeB = { ...consoleScope("psn", projectionB), network: { provider: "psn", psnBase: second } };

  const a = await read(scopeA);
  const b = await read(scopeB);
  assert.equal(a.key, b.key);
  assert.equal(a.bits, b.bits);
  assert.deepEqual([a.total, a.count], [2, 1]);
  const selectedBase = await read({ ...scopeA, selectedSet: 0 });
  const selectedExtra = await read({ ...scopeB, selectedSet: 7 });
  assert.equal(selectedBase.key, selectedExtra.key);
  assert.notEqual(selectedBase.key, (await read({ ...scopeB, selectedSet: 0 })).key);
  assert.equal(selectedBase.rows[0]?.strID, mainA.strID);
  assert.equal(selectedExtra.rows[0]?.strID, extraA.strID);
  await assert.rejects(read({ ...scopeA, selectedSet: 9 }), /Missing set/u);
  await assert.rejects(read({ ...scopeA, network: { provider: "psn" } }), /Missing PSN identity/u);
});

test("RPCS3 identifies a selected trophy set by its rows when installed as primary or extra", async () => {
  const read = await loadReader();
  const firstId = "NPWR01234_00";
  const secondId = "NPWR04567_00";
  const first = row("rpcs3:NPWR01234_00:0", true);
  const second = row("rpcs3:NPWR04567_00:0", false, true);
  const primary = consoleScope("rpcs3", { setId: firstId, model: model(first) });
  const bundle = consoleScope("rpcs3", { setId: secondId, model: model(second, first),
    queryBase: model(second), querySubsets: [{ id: 8, model: model(first) }] });
  const reversed = consoleScope("rpcs3", { setId: firstId, model: model(first, second),
    queryBase: model(first), querySubsets: [{ id: 1, model: model(second) }] });
  const selected = await read({ ...bundle, selectedSet: 8 });
  assert.equal(selected.key, (await read(primary)).key);
  assert.equal((await read(bundle)).key, (await read(reversed)).key);
  assert.notEqual(selected.key, (await read({ ...bundle, selectedSet: 0 })).key);
  assert.equal(selected.rows[0]?.strID, first.strID);
});

test("Xbox Network waits for complete progress and uses the verified title and rows", async () => {
  const read = await loadReader();
  const unlocked = row("xbox-network:123:1", true);
  const locked = row("xbox-network:123:2");
  const scope = consoleScope("xbox-network", { titleId: "123", model: model(unlocked) });
  const network = {
    provider: "xbox-network",
    async completeXbox(requestSignal: AbortSignal, valid: () => boolean) {
      assert.equal(requestSignal, signal);
      assert.equal(valid(), true);
      return { title: "123", rows: [locked, unlocked] };
    },
  };
  const set = await read({ ...scope, network });
  assert.deepEqual([set.total, set.count, set.bits], [2, 1, "10"]);
  assert.equal(set.key, comparisonSet("xbox-network", "123", "standard", [unlocked, locked]).key);
  await assert.rejects(read({ ...scope, network: { ...network, async completeXbox() {
    throw Error("Incomplete Xbox progress");
  } } }), /Incomplete Xbox progress/u);
});

for (const [provider, titleId, achievementId] of [
  ["shadps4", "CUSA98765", "shadps4:NPWR01234_00:0"],
  ["xenia", "4D5307E6", "xenia:4D5307E6:1"],
  ["gog", "1234567890", "gog:1234567890:first"],
] as const) {
  test(provider + " uses its provider title and complete rows, independent of the account and Steam shortcut", async () => {
    const read = await loadReader();
    const progress = model(row(achievementId, true, true));
    const set = await read(consoleScope(provider, { titleId, model: progress, accountId: "account-a" }));
    const other = await read({
      ...consoleScope(provider, { titleId, model: progress, accountId: "account-b" }), appId: 99,
    });
    assert.equal(set.key, other.key);
    assert.deepEqual([set.total, set.count, set.bits], [1, 1, "1"]);
    assert.notEqual(set.key, (await read(consoleScope(provider, { titleId: "other", model: progress }))).key);
    await assert.rejects(read(consoleScope(provider, { titleId, model: { ...progress, nTotal: 2 } })), /Incomplete progress/u);
  });
}

test("comparison source rejects a canceled request or a stale Steam viewer", async () => {
  const read = await loadReader(() => [row("a")]);
  await assert.rejects(read({}, AbortSignal.abort()), { name: "AbortError" });
  await assert.rejects(read({ viewer: "76561198000000001" }), /Session changed/u);
});
