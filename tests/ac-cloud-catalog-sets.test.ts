import assert from "node:assert/strict";
import test from "node:test";
import type { GameDetailSnapshot } from "../src/core/domain";
import { cloudGameDetailCatalog, cloudNativeCatalog, cloudSteamSchemaCatalog } from "../src/platform/decky/ac-cloud-catalog-sets";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";

function nativeRow(strID: string, bAchieved: boolean, extra?: Partial<NativeSteamAchievement>): NativeSteamAchievement {
  return { strID, bAchieved, bHidden: false, strName: "Private label", strDescription: "Private description",
    strImage: "/home/player/private.png", rtUnlocked: 1234, flMinProgress: 0, flCurrentProgress: 1, flMaxProgress: 1, ...extra };
}

function model(earned: NativeSteamAchievement, ...locked: NativeSteamAchievement[]): NativeSteamAchievements {
  return { nTotal: 1 + locked.length, nAchieved: 1, vecHighlight: [], vecAchievedHidden: [earned], vecUnachieved: locked };
}

test("console catalogs use the same release and achievement IDs as history", () => {
  const display = {name: "Private label", description: "Private description"};
  const cases = [
    { provider: "gog", game: "1000000000", native: ["gog:1000000000:9", "gog:1000000000:10"], ids: ["gog:1000000000:9", "gog:1000000000:10"] },
    { provider: "xbox-network", game: "400", native: ["xbox-network:400:0", "xbox-network:400:1"], ids: ["xbox-network:400:0", "xbox-network:400:1"] },
    { provider: "xenia", game: "4D530911", native: ["xenia:4D530911:0", "xenia:4D530911:1"], ids: ["0", "1"] },
    { provider: "rpcs3", game: "NPWR12345_00", native: ["rpcs3:NPWR12345_00:0", "rpcs3:NPWR12346_00:0"], ids: ["NPWR12345_00:0", "NPWR12346_00:0"] },
    { provider: "shadps4", game: "CUSA00109", native: ["shadps4:NPWR12345_00:0", "shadps4:NPWR12345_00:1"], ids: ["NPWR12345_00:0", "NPWR12345_00:1"] },
  ] as const;
  for (const { provider, game, native, ids } of cases) {
    const earned = nativeRow(native[0], true, { bHidden: true,
      ...(provider === "xbox-network" ? { xboxNetworkScore: { gamerscore: 0, description: "Private description" } } : {}),
      ...(provider === "xenia" ? { xeniaScore: { gamerscore: 20, description: "Private description" } } : {}),
      ...(provider === "rpcs3" || provider === "shadps4" ? { trophyGrade: "platinum" } : {}),
    });
    const locked = nativeRow(native[1], false);
    assert.deepEqual(cloudNativeCatalog(provider, game, model(earned, locked)), [{ provider, game, group: "base",
      ...(provider === "rpcs3" || provider === "shadps4" ? {completion:{id:ids[0],at:1234000,platinum:true}} : {}), rows: [
      { id: ids[0], hidden: true, display, ...(provider === "xbox-network" ? { points: 0 } : {}), ...(provider === "xenia" ? { points: 20 } : {}),
        ...(provider === "rpcs3" || provider === "shadps4" ? { grade: "platinum" } : {}) },
      { id: ids[1], hidden: false },
    ] }]);
    assert.deepEqual(cloudNativeCatalog(provider, game, { ...model(earned), nTotal: 2 }), []);
    assert.deepEqual(cloudNativeCatalog(provider, game, model(earned, { ...locked, strID: earned.strID })), []);
    assert.deepEqual(cloudNativeCatalog(provider, game, model(earned, { ...locked, strID: "/home/player/private" })), []);
  }
});

test("PSN collection sets use their own NPWR release and preserve locked trophy grades", () => {
  const primary = nativeRow("psn:0", true, { trophyGrade: "platinum" });
  const secondary = nativeRow("psn:trophy2:NPWR00002_00:0", false, { trophyGrade: "gold", bHidden: true, flMaxProgress: 20 });
  const next = nativeRow("psn:trophy2:NPWR00002_00:1", false, { trophyGrade: "silver", flMaxProgress: 2.5 });
  assert.deepEqual(cloudNativeCatalog("psn", "NPWR00001_00", model(primary, secondary, next)), [
    { provider: "psn", game: "NPWR00001_00", group: "base", completion: {id:"psn:0",at:1234000,platinum:true},
      rows: [{ id: "psn:0", grade: "platinum", hidden: false, psnDisplay: { name: "Private label", description: "Private description" } }] },
    { provider: "psn", game: "NPWR00002_00", group: "base", rows: [{ id: "psn:0", grade: "gold", hidden: true, requirement: 20 },
      { id: "psn:1", grade: "silver", hidden: false, psnDisplay: { name: "Private label", description: "Private description" } }] },
  ]);
  assert.deepEqual(cloudNativeCatalog("psn", "NPWR00001_00", model(primary, { ...secondary, strID: "psn:000" })), []);
});

test("Steam publishes live API names across groups and rejects malformed schemas", () => {
  const active = { achievements: [{ api_name: "_EXACT.Name", hidden: false }, { api_name: "LOCKED (DLC)", hidden: true },
    { api_name: "OLD", archived: true }] };
  const schema = { appid: 620, groups: [active, { developeronly: true }, { archived: true }] };
  assert.deepEqual(cloudSteamSchemaCatalog(620, schema), { provider: "steam", game: "620", group: "base", rows: [
    { id: "_EXACT.Name", hidden: false }, { id: "LOCKED (DLC)", hidden: true },
  ] });
  assert.equal(cloudSteamSchemaCatalog(621, schema), undefined);
  assert.equal(cloudSteamSchemaCatalog(620, { ...schema, groups: [...schema.groups, {}] }), undefined);
  assert.equal(cloudSteamSchemaCatalog(620, { ...schema, groups: [active, active] }), undefined);
});

function detail(providerId: string, gameId: string, ids: string[]): GameDetailSnapshot {
  return { game: { providerId, gameId, title: "Private title", status: "in_progress",
    summary: { unlockedCount: 1, totalCount: ids.length }, metrics: [] },
  achievements: ids.map((achievementId, index) => ({ achievementId, gameId, providerId, title: "Private title",
    isUnlocked: index === 0, unlockedAt: 123, metrics: [], points: index === 0 ? 5 : -1 })) };
}

test("canonical game details require an independent completeness signal", () => {
  const ra = detail("retroachievements", "12", ["345", "678"]);
  assert.equal(cloudGameDetailCatalog(ra), undefined);
  assert.equal(cloudGameDetailCatalog({ ...ra, reportedAchievementCount: 3 }), undefined);
  assert.deepEqual(cloudGameDetailCatalog({ ...ra, reportedAchievementCount: 2 }), {
    provider: "retroachievements", game: "12", group: "base", rows: [{ id: "345", points: 5, display: { name: "Private title", game: "Private title" } }, { id: "678" }],
  });
  const steam = detail("steam", "620", ["AK_UNLOCKED", "AK_LOCKED"]);
  assert.equal(cloudGameDetailCatalog(steam), undefined);
  assert.deepEqual(cloudGameDetailCatalog({ ...steam, achievementStateIsComplete: true })?.rows.map(row => row.id), ["AK_UNLOCKED", "AK_LOCKED"]);
});
