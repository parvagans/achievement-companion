import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const storage = new Map<string, string>();
const { exports: psray } = loadLocalComponent("src/platform/decky/providers/psray/library.ts", {
  "../../decky-diagnostic-logger": { deckyDiagnosticLogger: { record: () => undefined } },
  "../../storage": {
    readDeckyStorageText: (key: string) => storage.get(key),
    removeDeckyStorageTextPreservingExisting: (key: string) => storage.delete(key),
    writeDeckyStorageTextPreservingExisting: (key: string, value: string) => { storage.set(key, value); return true; },
  },
});
const { exports: badge } = loadLocalComponent("src/platform/decky/providers/psray/library-badge.ts", { "./library": psray });

const set = { id: 12, name: "Example", np_communication_id: "NPWR00012_00", platform: ["PS5"] };
const title = { setId: 12, npwr: set.np_communication_id, title: set.name, platforms: set.platform };
const row = { name: "First trophy", detail: "Some text", type: "gold", is_hidden: false,
  icon_url: "https://image.api.playstation.com/example.png", psn_earned_rate: "8.5" };
const payload = {
  trophy_set: set,
  groups: [
    { psn_group_id: "default", trophies: [{ ...row, id: 411 }, { ...row, id: 412, is_hidden: true }] },
    { psn_group_id: "001", name: "Expansion", trophies: [{ ...row, id: 413 }] },
  ],
  viewer_progress: { psnid: "Player1", earned_trophies: [411], earned_trophies_at: { 411: "2026-03-30T12:00:00Z" } },
};

test("PSRay projects earned IDs, unlock times, PSN rarity, groups and hidden rows", () => {
  const projection = psray.projectPsRayTrophies(payload, title, "player1");
  assert.equal(projection.isPs5, true);
  assert.equal(projection.model.nTotal, 3);
  assert.equal(projection.model.nAchieved, 1);
  assert.equal(projection.queryBase.nTotal, 2);
  assert.equal(projection.querySubsets[0].name, "Expansion");
  assert.equal(projection.model.vecHighlight[0].rtUnlocked, Date.parse(payload.viewer_progress.earned_trophies_at[411]) / 1000);
  assert.equal(projection.model.vecHighlight[0].flAchieved, 8.5);
  assert.equal(projection.model.vecUnachieved[0].strDescription, "");
  assert.notEqual(projection.model.vecUnachieved[0].strImage, row.icon_url);
  assert.equal(psray.psRayQueryAdapter.key(projection.model.vecHighlight[0]), 411);
});

test("PS5 style uses the verified platform or an explicit choice on a shared set", () => {
  const shared = { ...payload, trophy_set: { ...set, platform: ["PS4", "PS5"] } };
  assert.equal(psray.projectPsRayTrophies(shared, title, "Player1").isPs5, false);
  assert.equal(psray.projectPsRayTrophies(shared, { ...title, selectedPlatform: "PS5" }, "Player1").isPs5, true);
  assert.equal(psray.projectPsRayTrophies(shared, { ...title, selectedPlatform: "PS4" }, "Player1").isPs5, false);
  const otherPlatform = { ...payload, trophy_set: { ...set, platform: ["PS4"] } };
  assert.equal(psray.projectPsRayTrophies(otherPlatform, { ...title, selectedPlatform: "PS5" }, "Player1").isPs5, false);
});

test("PS5 library badge uses all verified trophy sets and shows partial progress after platinum", () => {
  const projection = psray.projectPsRayTrophies(payload, title, "Player1");
  const partial = badge.resolvePsRayPs5LibraryBadge(projection, "en");
  assert.equal(partial.provider, "ps5");
  assert.equal(partial.variant, "in-progress");
  assert.equal(partial.countLabel, "1 / 3");
  assert.equal(partial.progress, 1 / 3);
  assert.equal(badge.resolvePsRayPs5LibraryBadge({ ...projection, isPs5: false }, "en"), undefined);

  const platinum = { ...projection, model: { ...projection.model,
    vecHighlight: [{ ...projection.model.vecHighlight[0], trophyGrade: "platinum" }] } };
  const completed = badge.resolvePsRayPs5LibraryBadge(platinum, "en");
  assert.equal(completed.statusLabel, "PLATINUM");
  assert.equal(completed.variant, "perfected");
  assert.equal(completed.progress, 1 / 3);
});

test("PSRay requires authoritative public progress for the selected player and set", () => {
  assert.equal(psray.projectPsRayTrophies({ ...payload, viewer_progress: null }, title, "Player1"), undefined);
  assert.equal(psray.projectPsRayTrophies(payload, title, "SomeoneElse"), undefined);
  assert.equal(psray.projectPsRayTrophies(payload, { ...title, npwr: "NPWR00013_00" }, "Player1"), undefined);
  assert.equal(psray.projectPsRayTrophies({ ...payload, viewer_progress: { ...payload.viewer_progress, earned_trophies: [420] } },
    title, "Player1"), undefined);
  const zero = psray.projectPsRayTrophies({ ...payload, viewer_progress: { ...payload.viewer_progress, earned_trophies: [] } }, title, "Player1");
  assert.equal(zero.model.nAchieved, 0);
});

test("PSN Online ID is saved once per Steam account and can be cleared", () => {
  const viewer = "76561198000000001";
  const viewers: string[] = [];
  const unsubscribe = psray.subscribePsRayDefaultOnlineId((changedViewer: string) => viewers.push(changedViewer));
  assert.equal(psray.savePsRayDefaultOnlineId(viewer, "invalid id"), false);
  assert.equal(psray.savePsRayDefaultOnlineId("invalid-viewer", "PublicPlayer"), false);
  assert.equal(psray.savePsRayDefaultOnlineId(viewer, " PublicPlayer "), true);
  assert.equal(psray.readPsRayDefaultOnlineId(viewer), "PublicPlayer");
  assert.equal(psray.readPsRayDefaultOnlineId("76561198000000002"), undefined);
  assert.equal(psray.savePsRayDefaultOnlineId(viewer, ""), true);
  assert.deepEqual(viewers, [viewer, viewer]);
  assert.equal(psray.readPsRayDefaultOnlineId(viewer), undefined);
  unsubscribe();
});

test("PSRay links only after a real response and keeps bindings scoped to the current Steam user and shortcut", async (t) => {
  const request = t.mock.method(globalThis, "fetch", async () => ({ ok: true, json: async () => ({ data: payload }) }));
  const shortcut = { appId: 2_580_000_000, viewer: "76561198000000001", title: "Shortcut" };
  await psray.savePsRayBinding(shortcut, title, "Player1", () => false);
  assert.equal(psray.readPsRayBinding(shortcut.appId, shortcut.viewer), undefined);
  await psray.savePsRayBinding(shortcut, title, "Player1", () => true);
  const call = request.mock.calls[0];
  assert.match(String(call?.arguments[0]), /https:\/\/api\.psray\.net\/trophies\/12\?psnid=Player1/u);
  assert.equal(psray.readPsRayBinding(shortcut.appId, shortcut.viewer).setId, 12);
  assert.equal(psray.readPsRayBinding(shortcut.appId, "76561198000000002"), undefined);
  assert.equal(psray.readPsRayBinding(shortcut.appId + 1, shortcut.viewer), undefined);
  const notifications = [];
  const unsubscribe = psray.subscribePsRayLibrary(() => notifications.push(psray.readPsRayLibrary(shortcut.appId)));
  const onReady = new Promise(resolve => psray.loadPsRayLibrary({ ...shortcut, identity: "shortcut", isCurrent: () => true }, resolve));
  const ready = await onReady;
  assert.equal(ready.isPs5, true);
  assert.equal(psray.readPsRayLibrary(shortcut.appId), ready);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(notifications.map(projection => projection?.model.nAchieved), [undefined, 1]);
  psray.clearPsRayLibrary();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(notifications.at(-1), undefined);
  unsubscribe();
  assert.equal(psray.removePsRayBinding(shortcut), true);
  assert.equal(psray.readPsRayBinding(shortcut.appId, shortcut.viewer), undefined);
});
