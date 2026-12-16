import assert from "node:assert/strict";
import test from "node:test";
import { readNativeSteamSpoilerNames } from "../src/platform/decky/decky-native-steam-achievement-queries";

const achievement = (key: number, name: string, flags: { hidden?: boolean; archived?: boolean } = {}) => ({
  internal_key: key, api_name: name, hidden: true, archived: false, ...flags,
});

test("native Steam reports spoiler rows that are locked and available to reveal", () => {
  const schema = {
    appid: 42,
    groups: [
      { id: 0, achievements: [
        achievement(1, "BASE_SPOILER"),
        achievement(2, "ALREADY_UNLOCKED"),
        achievement(3, "ORDINARY_LOCKED", { hidden: false }),
        achievement(4, "ARCHIVED_SPOILER", { archived: true }),
      ] },
      { id: 1, achievements: [achievement(5, "OWNED_DLC_SPOILER")] },
      { id: 2, achievements: [achievement(6, "UNAVAILABLE_DLC_SPOILER")] },
      { id: 3, archived: true, achievements: [achievement(7, "ARCHIVED_GROUP_SPOILER")] },
    ],
  };
  const progress = {
    appid: 42,
    achievements: {
      1: { unlocked: false }, 2: { unlocked: true }, 3: { unlocked: false },
      4: { unlocked: false }, 5: { unlocked: false }, 6: { unlocked: false }, 7: { unlocked: false },
    },
    groups: {
      0: { is_achievable: true }, 1: { is_achievable: true }, 2: { is_achievable: false }, 3: { is_achievable: true },
    },
  };
  assert.deepEqual(readNativeSteamSpoilerNames(schema, progress), ["BASE_SPOILER", "OWNED_DLC_SPOILER"]);
  assert.deepEqual(readNativeSteamSpoilerNames({ ...schema, groups: [] }, progress), []);
  assert.deepEqual(readNativeSteamSpoilerNames(schema, undefined), []);
  assert.deepEqual(readNativeSteamSpoilerNames(undefined, progress), []);
});
