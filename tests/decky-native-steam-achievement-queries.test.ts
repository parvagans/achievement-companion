import assert from "node:assert/strict";
import test from "node:test";
import {
  isNativeSteamAchievementQueryKey,
  observeLateNativeSteamAchievementQueryClient,
  readNativeAchievementSchemaTarget,
  readNativeSteamAchievementProgress,
  readNativeSteamAchievementSchema,
  readNativeSteamSpoilerNames,
} from "../src/platform/decky/decky-native-steam-achievement-queries";

const appId = 620;
const viewer = "76561198000000000";
const friend = "76561198000000001";

test("a native achievements view finds a late Steam cache and stops checking once ready", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const cache = { getQueryData: () => undefined, getQueryCache: () => ({ subscribe: () => () => {} }) };
  let available = false;
  let checks = 0;
  let discoveries = 0;
  const stop = observeLateNativeSteamAchievementQueryClient(() => {
    checks++;
    return available ? cache : undefined;
  }, found => {
    discoveries++;
    assert.equal(found, cache);
  });
  context.mock.timers.tick(100);
  assert.equal(checks, 1);
  assert.equal(discoveries, 0);
  available = true;
  context.mock.timers.tick(200);
  assert.equal(checks, 2);
  assert.equal(discoveries, 1);
  context.mock.timers.runAll();
  assert.equal(checks, 2);
  stop();
});

test("late Steam cache discovery is bounded and closes with the native view", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let checks = 0;
  const neverAvailable = () => { checks++; return undefined; };
  const cancel = observeLateNativeSteamAchievementQueryClient(neverAvailable, () => assert.fail("cache unavailable"));
  context.mock.timers.tick(100);
  cancel();
  context.mock.timers.runAll();
  assert.equal(checks, 1);
  observeLateNativeSteamAchievementQueryClient(neverAvailable, () => assert.fail("cache unavailable"));
  for (const delay of [100, 200, 400, 800, 1_600, 2_000]) context.mock.timers.tick(delay);
  context.mock.timers.runAll();
  assert.equal(checks, 7);
});

test("Steam's active schema and local progress work with legacy and other viewers' cached progress", () => {
  const values = new Map<string, unknown>();
  const cache = {
    getQueryData: (key: readonly unknown[]) => values.get(JSON.stringify(key)),
    setQueryData: (key: readonly unknown[], value: unknown) => { values.set(JSON.stringify(key), value); return value; },
    cancelQueries: async () => {}, resetQueries: async () => {}, getQueryCache: () => ({ subscribe: () => () => {} }),
  };
  const target = { api_name: "TARGET", internal_key: 32, name: "Latest", description: "Find the target", hidden: true };
  const legacy = { appid: appId, schema_hash: 3, schema_version: 1, groups: [{ id: 0, achievements: [target] }] };
  const versioned = { ...legacy, language: "english", schema_version: 2,
    groups: [{ id: 14, achievements: [{ ...target, internal_key: 91 }] }] };
  const state = { appid: appId, steamid: viewer, schema_hash: 3,
    achievements: { 91: { internal_key: 91, unlocked: false, unlock_time: 0 } },
    groups: { 14: { groupid: 14, is_achievable: true, completed_achievements: 0, is_completed: false } } };
  const remote = { ...state, achievements: { 91: { internal_key: 91, unlocked: true, unlock_time: 1760000000 } } };
  const friendState = { ...remote, steamid: friend };
  const schemaKey = ["achievements", appId, "schema_v2"];
  const localKey = ["achievements", appId, "local_user_achievements", viewer];
  cache.setQueryData(["achievements", appId, "schema"], legacy);
  cache.setQueryData(["achievements", appId, "user_achievements", viewer], remote);
  cache.setQueryData(["achievements", appId, "user_achievements", friend], friendState);

  assert.equal(readNativeSteamAchievementSchema(cache, appId), legacy);
  assert.equal(readNativeAchievementSchemaTarget(cache, appId, "TARGET")?.group, 0);
  assert.equal(readNativeSteamAchievementProgress(cache, appId, viewer), remote);

  cache.setQueryData(schemaKey, versioned);
  cache.setQueryData(localKey, state);
  cache.setQueryData(["achievements", appId, "user_achievements", viewer], undefined);
  assert.equal(readNativeSteamAchievementSchema(cache, appId), versioned);
  assert.deepEqual(readNativeAchievementSchemaTarget(cache, appId, "TARGET"), {
    key: 91, group: 14, name: "Latest", description: "Find the target", hidden: true,
  });
  assert.equal(readNativeSteamAchievementProgress(cache, appId, viewer), state);
  assert.deepEqual(readNativeSteamSpoilerNames(
    readNativeSteamAchievementSchema(cache, appId), readNativeSteamAchievementProgress(cache, appId, viewer),
  ), ["TARGET"]);
  assert.equal(readNativeSteamAchievementProgress(cache, appId, friend), friendState);

  cache.setQueryData(["achievements", appId, "user_achievements", viewer], remote);
  for (const invalidLocal of [null, { ...state, appid: 621 }, { ...state, steamid: friend }]) {
    cache.setQueryData(localKey, invalidLocal);
    assert.equal(readNativeSteamAchievementProgress(cache, appId, viewer), remote);
  }
  for (const emptyOrWrongSchema of [
    { ...versioned, appid: 621 },
    { ...versioned, groups: [] },
    { ...versioned, groups: [{ id: 0, achievements: [] }] },
  ]) {
    cache.setQueryData(schemaKey, emptyOrWrongSchema);
    assert.equal(readNativeSteamAchievementSchema(cache, appId), legacy);
    assert.equal(readNativeAchievementSchemaTarget(cache, appId, "TARGET")?.group, 0);
  }
  assert.equal(readNativeAchievementSchemaTarget(cache, 621, "TARGET"), undefined);
});

test("achievement query cache subscriptions scope both client formats to the active app and viewer", () => {
  for (const key of ["schema", "schema_v2", "globalpercentages"]) {
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId, key], appId, viewer), true);
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId + 1, key], appId, viewer), false);
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId, key, viewer], appId, viewer), false);
  }
  for (const key of ["user_achievements", "local_user_achievements"]) {
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId, key, viewer], appId, viewer), true);
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId, key, friend], appId, viewer), false);
    assert.equal(isNativeSteamAchievementQueryKey(["achievements", appId, key], appId, viewer), false);
  }
  assert.equal(isNativeSteamAchievementQueryKey(undefined, appId, viewer), false);
  assert.equal(isNativeSteamAchievementQueryKey(["other", appId, "schema_v2"], appId, viewer), false);
});

test("valid local unlocks fill Steam's remote progress while retaining synced dates and completion", () => {
  const values = new Map<string, unknown>();
  const cache = {
    getQueryData: (key: readonly unknown[]) => values.get(JSON.stringify(key)),
    getQueryCache: () => ({ subscribe: () => () => {} }),
  };
  const earnedRemote = { internal_key: 10, unlocked: true, unlock_time: 1760000000 };
  const earnedLocal = { internal_key: 20, unlocked: true, unlock_time: 1760000020 };
  const remoteOnly = { internal_key: 40, unlocked: true, unlock_time: 1760000040 };
  const localOnly = { internal_key: 30, unlocked: false, unlock_time: 0 };
  const baseGroup = { groupid: 0, is_achievable: true, completed_achievements: 1, is_completed: true, time_completed: 1760000000 };
  const remoteGroup = { groupid: 40, is_achievable: true, completed_achievements: 1, is_completed: true };
  const localGroup = { groupid: 30, is_achievable: true, completed_achievements: 0, is_completed: false, time_completed: undefined };
  const remote = { appid: appId, steamid: viewer, schema_hash: 3,
    achievements: { 10: earnedRemote, 20: { internal_key: 20, unlocked: false, unlock_time: 0 }, 40: remoteOnly },
    groups: { 0: baseGroup, 40: remoteGroup } };
  const local = { appid: appId, steamid: viewer, schema_hash: 99,
    achievements: { 10: { ...earnedRemote, unlock_time: 1760000010 }, 20: earnedLocal, 30: localOnly },
    groups: { 0: { ...baseGroup, completed_achievements: 2, is_completed: false, time_completed: 1760000020 }, 30: localGroup } };
  values.set(JSON.stringify(["achievements", appId, "local_user_achievements", viewer]), local);
  values.set(JSON.stringify(["achievements", appId, "user_achievements", viewer]), remote);

  const first = readNativeSteamAchievementProgress(cache, appId, viewer);
  assert.deepEqual(first, { ...remote,
    achievements: { 10: earnedRemote, 20: earnedLocal, 30: localOnly, 40: remoteOnly },
    groups: { 0: { ...baseGroup, completed_achievements: 2 }, 30: localGroup, 40: remoteGroup },
  });
  assert.equal(readNativeSteamAchievementProgress(cache, appId, viewer), first);
});
