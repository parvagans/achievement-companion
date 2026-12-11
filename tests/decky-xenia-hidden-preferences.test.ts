import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const firstViewer = "76561198000000000";
const secondViewer = "76561198000000001";
const firstProfile = "a".repeat(64);
const secondProfile = "b".repeat(64);
const game = { titleId: "584108A0", title: "Geometry Wars", earned: 120, total: 200, unlocked: 7, totalAchievements: 12 };
const hiddenGame = { titleId: game.titleId, title: game.title };
const originalPreference = JSON.stringify({ enabled: true });

function harness(storage = new Map([
  [`ac-xenia-provider-v1:${firstViewer}`, originalPreference],
  [`ac-xenia-provider-v1:${secondViewer}`, originalPreference],
])) {
  let viewer = firstViewer;
  let rejectWrites = false;
  const pending: Array<(result: unknown) => void> = [];
  const { exports: provider } = loadLocalComponent("src/platform/decky/providers/xenia/provider-state.ts", {
    react: {
      useEffect() {},
      useSyncExternalStore(_subscribe: unknown, snapshot: () => unknown) { return snapshot(); },
    },
    "../../decky-backend-bridge": {
      callDeckyBackendMethod() { return new Promise(resolve => pending.push(resolve)); },
    },
    "../../decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
    "../../storage": {
      readDeckyStorageText: (key: string) => storage.get(key),
      writeDeckyStorageTextPreservingExisting(key: string, value: string) {
        if (rejectWrites) return false;
        storage.set(key, value);
        return true;
      },
    },
  });
  const complete = (profileId: string, games = [game]) => {
    pending.shift()!({ status: "ready", profileId, profiles: [{ id: firstProfile }, { id: secondProfile }], games });
  };
  const refresh = () => provider.refreshDeckyXeniaProvider(viewer, true);
  return {
    state: () => provider.useDeckyXeniaProvider(false),
    storage,
    refresh,
    complete,
    setViewer: (active: string) => { viewer = active; },
    rejectWrites: (value: boolean) => { rejectWrites = value; },
    async load(profileId: string, games = [game]) {
      const request = refresh();
      complete(profileId, games);
      await request;
    },
  };
}

test("hiding a Xenia title survives a refresh and it can be restored after disappearing", async () => {
  const h = harness();
  await h.load(firstProfile);
  const request = h.refresh();
  assert.equal(h.state().loading, true);
  assert.equal(h.state().onHideGame(game.titleId), true);
  assert.equal(h.state().onHideGame(game.titleId), false);
  assert.equal(h.state().onHideGame("BAD"), false);
  assert.equal(h.state().onHideGame("11223344"), false);
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);
  assert.equal(h.storage.get(`ac-xenia-provider-v1:${firstViewer}`), originalPreference);
  h.complete(firstProfile, []);
  await request;

  assert.equal(h.state().loading, false);
  assert.deepEqual(h.state().result.games, []);
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);
  assert.equal(h.state().onRestoreGame(game.titleId), true);
  assert.equal(h.state().onRestoreGame(game.titleId), false);
  assert.deepEqual(h.state().hiddenGames, []);
});

test("hidden Xenia titles survive relaunch and disable while remaining isolated by profile and viewer", async () => {
  const previous = harness();
  await previous.load(firstProfile);
  assert.equal(previous.state().onHideGame(game.titleId), true);
  assert.equal(previous.storage.get(`ac-xenia-provider-v1:${firstViewer}:hidden:${firstProfile}`), JSON.stringify([hiddenGame]));

  const h = harness(previous.storage);
  await h.load(firstProfile);
  assert.equal(h.state().result?.status, "ready");
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);
  const fromFirstProfile = h.state();
  fromFirstProfile.onSelectProfile(secondProfile);
  h.complete(secondProfile);
  await Promise.resolve();
  assert.deepEqual(h.state().hiddenGames, []);
  assert.equal(fromFirstProfile.onRestoreGame(game.titleId), false);
  h.state().onSelectProfile(firstProfile);
  h.complete(firstProfile);
  await Promise.resolve();
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);

  h.state().onEnableChange(false);
  assert.deepEqual(h.state().hiddenGames, []);
  assert.equal(fromFirstProfile.onRestoreGame(game.titleId), false);
  h.state().onEnableChange(true);
  h.complete(firstProfile);
  await Promise.resolve();
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);

  h.setViewer(secondViewer);
  await h.load(firstProfile);
  assert.deepEqual(h.state().hiddenGames, []);
  assert.equal(fromFirstProfile.onRestoreGame(game.titleId), false);
  h.setViewer(firstViewer);
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);
});

test("failing a local save leaves the Xenia hidden list unchanged and reports failure", async () => {
  const h = harness();
  await h.load(firstProfile);
  h.rejectWrites(true);
  assert.equal(h.state().onHideGame(game.titleId), false);
  assert.deepEqual(h.state().hiddenGames, []);
  h.rejectWrites(false);
  assert.equal(h.state().onHideGame(game.titleId), true);
  h.rejectWrites(true);
  assert.equal(h.state().onRestoreGame(game.titleId), false);
  assert.deepEqual(h.state().hiddenGames, [hiddenGame]);
});
