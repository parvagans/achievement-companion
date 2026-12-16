import assert from "node:assert/strict";
import test from "node:test";
import { nativeHiddenRowPresentation, withNativeHiddenAchievementDetails } from "../src/platform/decky/decky-native-hidden-achievement-data";
import { createSteamAchievementQueryProjection } from "../src/platform/decky/decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";

const appId = 4187403559;
const viewer = "76561198000000000";
const row = (strID: string) => ({
  strID, strName: "Hidden Trophy", strDescription: "", strImage: "lock.png", bHidden: true, bAchieved: false,
  rtUnlocked: 0, flCurrentProgress: 0, flMinProgress: 0, flMaxProgress: 1,
});

test("native reveal keeps the same locked rows and replaces only opted-in hidden presentation", async () => {
  const first = withNativeHiddenAchievementDetails(row("ra:1"), { title: "First trophy", description: "First spoiler" }, "first-art.png", "gold");
  const second = withNativeHiddenAchievementDetails(row("ra:2"), { title: "Second trophy", description: "Second spoiler" });
  const model: NativeSteamAchievements = { nTotal: 3, nAchieved: 0, vecHighlight: [], vecAchievedHidden: [],
    vecUnachieved: [first, second, row("ra:3")] };
  const cache = new Map<string, unknown>();
  const client = {
    getQueryData: (key: readonly unknown[]) => cache.get(JSON.stringify(key)),
    setQueryData: (key: readonly unknown[], value: unknown) => { cache.set(JSON.stringify(key), value); return value; },
    cancelQueries: async () => {}, resetQueries: async () => {}, getQueryCache: () => ({ subscribe: () => () => {} }),
  };
  const projection = createSteamAchievementQueryProjection();
  const schema = (key = "schema") => client.getQueryData(["achievements", appId, key]) as { groups: { achievements: Record<string, unknown>[] }[] };
  const rows = () => {
    const achievements = schema().groups[0]!.achievements;
    assert.deepEqual(schema("schema_v2").groups[0]!.achievements, achievements);
    return achievements;
  };
  const progress = () => client.getQueryData(["achievements", appId, "user_achievements", viewer]);
  const publish = () => projection.publish(client, appId, viewer, model, () => true);
  const present = (all: boolean, selected: string[] = []) => projection.presentHiddenRows(appId, viewer,
    nativeHiddenRowPresentation(model, all, new Set(selected), "Reveal achievement"));

  present(false);
  assert.equal(nativeHiddenRowPresentation(model, false, new Set(), "Reveal").get(first.strID)?.details.grade, undefined);
  assert.equal(nativeHiddenRowPresentation(model, true, new Set(), "Reveal").get(first.strID)?.details.grade, "gold");
  assert.equal(await publish(), true);
  const originalProgress = progress();
  assert.deepEqual(rows().map(item => item["hidden"]), [false, false, true]);
  assert.deepEqual(rows().map(item => item["name"]), ["Hidden Trophy", "Hidden Trophy", "Hidden Trophy"]);
  assert.equal(rows()[0]?.["icon_unachieved"], "lock.png");
  present(false, [first.strID]);
  assert.match(JSON.stringify(schema()), /First spoiler/);
  assert.equal(rows()[0]?.["icon_unachieved"], "first-art.png");
  assert.doesNotMatch(JSON.stringify(schema()), /Second spoiler/);
  present(true);
  assert.deepEqual(rows().map(item => item["name"]), ["First trophy", "Second trophy", "Hidden Trophy"]);

  const differentModel = { ...model, vecUnachieved: model.vecUnachieved.map(item => ({ ...item })) };
  assert.equal(await projection.publish(client, appId, viewer, differentModel, () => true, []), true);
  assert.doesNotMatch(JSON.stringify(rows()), /spoiler/);
  assert.equal(await publish(), true);
  assert.equal(rows()[1]?.["name"], "Second trophy");
  present(false);
  assert.doesNotMatch(JSON.stringify(schema()), /spoiler/);
  assert.equal(rows()[0]?.["icon_unachieved"], "lock.png");
  assert.deepEqual(progress(), originalProgress);
  projection.presentHiddenRows(appId, viewer);
  assert.deepEqual(rows().map(item => item["hidden"]), [true, true, true]);
});
