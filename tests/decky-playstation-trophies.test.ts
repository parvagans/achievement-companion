import assert from "node:assert/strict";
import test from "node:test";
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
    backend: payload => payload.action === "connect" ? { status: "ok", account } : { status: "ok", data },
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
  assert.equal(psn.projectPsnTrophies(data, { ...title, platforms: ["PS5", "PC"], selectedPlatform: "PS5" }).isPs5, true);
});

test("PSN keeps cached progress across restart, expiry and offline startup", async () => {
  const { psn, load, exchange, storage, diagnostics } = setup();
  const token = "z".repeat(64);
  assert.equal(await psn.connectPsnAccount(viewer, token), "ok");
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, anotherViewer), undefined);
  exchange.backend = () => ({ status: "reconnect" });
  const restarted = load();
  assert.equal(restarted.readSavedPsnProgress(shortcut.appId, viewer).model.nAchieved, 1);
  assert.equal((await restarted.loadPsnRunningProjection(shortcut.appId, viewer)).model.nAchieved, 1);
  assert.equal(restarted.psnNeedsReconnect(viewer), true);
  assert.equal(Array.from(storage.values()).some(value => value.includes(token)), false);
  assert.equal(JSON.stringify(diagnostics).includes(token), false);

  exchange.backend = payload => payload.action === "connect" ? { status: "ok", account } : { status: "unavailable" };
  assert.equal(await restarted.connectPsnAccount(viewer, token), "ok");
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

test("switching PSN accounts or unlinking discards in-flight responses from a previous scope", async () => {
  const { psn, exchange } = setup();
  assert.equal(await psn.connectPsnAccount(viewer, "x".repeat(64)), "ok");
  let finish: (value: unknown) => void = () => undefined;
  exchange.backend = payload => payload.action === "connect"
    ? { status: "ok", account: { id: "4567", onlineId: "Player2" } }
    : new Promise(resolve => { finish = resolve; });
  const pending = psn.savePsnBinding(shortcut, title, () => true);
  assert.equal(await psn.connectPsnAccount(viewer, "y".repeat(64)), "ok");
  finish({ status: "ok", data });
  assert.equal(await pending, "save-failed");
  assert.equal(psn.readPsnBinding(shortcut.appId, viewer), undefined);
  exchange.backend = () => ({ status: "ok", data });
  assert.equal((await psn.savePsnBinding(shortcut, title, () => true)).model.nAchieved, 1);
  assert.equal(psn.removePsnBinding(shortcut), true);
  assert.equal(psn.readSavedPsnProgress(shortcut.appId, viewer), undefined);
});
