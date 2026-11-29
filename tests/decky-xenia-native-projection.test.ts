import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { setDeckyBackendCallImplementationForTests } from "../src/platform/decky/decky-backend-bridge";
import { buildAchievementQueries } from "../src/platform/decky/decky-native-steam-achievement-queries";
import {
  loadDeckyXeniaNativeProjection, xeniaNativeAchievementQueryAdapter,
} from "../src/platform/decky/providers/xenia/native-projection";
import {
  clearDeckyXeniaLibraryProjection, isDeckyXeniaShortcutCandidate, loadDeckyXeniaLibraryProjection,
  readDeckyXeniaLibraryProjection, readDeckyXeniaLibrarySnapshot,
} from "../src/platform/decky/providers/xenia/library-projection";
import { loadLocalComponent } from "./helpers/render-decky-component";

const APP_ID = 3_400_000_042;
const VIEWER = "76561198000000000";
const TITLE_ID = "58410ABC";
const ICON = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO9R5XkAAAAASUVORK5CYII=";
const achievement = {
  id: 0, title: "Earned achievement", description: "Completed a challenge.", gamerscore: 10,
  hidden: false, unlocked: true, unlockedAt: 1_746_336_000, iconUrl: ICON,
};

function ready(achievements: readonly unknown[], titleId = TITLE_ID) {
  return { status: "ready", title: "Fixture Xbox 360 game", titleId, achievements };
}

function mockResponse(context: TestContext, reply: () => unknown) {
  const calls: unknown[][] = [];
  setDeckyBackendCallImplementationForTests(async <T>(method: string, ...args: unknown[]): Promise<T> => {
    calls.push([method, ...args]);
    return await reply() as T;
  });
  context.after(() => setDeckyBackendCallImplementationForTests(undefined));
  return calls;
}

function waitForProjection(): Promise<void> {
  return new Promise<void>((resolve) => setImmediate(resolve));
}

test("verified Xenia progress uses namespaced Steam rows and keeps locked secret details private", async (context) => {
  const calls = mockResponse(context, () => ready([
    achievement,
    { ...achievement, id: 1, title: "Secret title", description: "Secret task", hidden: true, unlocked: false },
    { ...achievement, id: 2, title: "Locked achievement", unlocked: false },
    { ...achievement, id: 0xffff_ffff, title: "Revealed title", hidden: true },
  ]));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.ok(projection);
  assert.deepEqual(calls, [["get_xenia_shortcut_achievements", { appid: String(APP_ID), steamId64: VIEWER }]]);
  const { model, titleId } = projection;
  assert.equal(titleId, TITLE_ID);
  assert.deepEqual(projection.gamerscore, { earned: 20, total: 40 });
  assert.equal(model.nTotal, 4);
  assert.equal(model.nAchieved, 2);
  const [earned, revealed] = model.vecHighlight;
  const [secret, locked] = model.vecUnachieved;
  assert.ok(earned && revealed && secret && locked);
  assert.equal(earned.strImage, ICON);
  assert.match(locked.strImage, /^data:image\/svg\+xml,/u);
  const lockedSvg = decodeURIComponent(locked.strImage.slice("data:image/svg+xml,".length));
  assert.ok(lockedSvg.includes(ICON));
  assert.match(lockedSvg, /<feColorMatrix type="saturate" values="0"\/>/u);
  assert.equal(earned.strDescription, "10 Gamerscore · Completed a challenge.");
  assert.equal(earned.rtUnlocked, 1_746_336_000);
  assert.equal(earned.strID, `xenia:${TITLE_ID}:0`);
  assert.equal(secret.strName, "Hidden Achievement");
  assert.equal(secret.strDescription, "");
  assert.equal(secret.strImage, "");
  assert.equal(secret.rtUnlocked, 0);
  assert.equal(xeniaNativeAchievementQueryAdapter.achievedIcon(revealed), ICON);
  assert.equal(xeniaNativeAchievementQueryAdapter.unachievedIcon(revealed), "");
  assert.equal(xeniaNativeAchievementQueryAdapter.key(revealed), 0x1_0000_0000);
  const queries = buildAchievementQueries(APP_ID, VIEWER, model, [], xeniaNativeAchievementQueryAdapter);
  assert.deepEqual(queries?.map((entry) => entry.queryKey[2]), ["schema", "user_achievements"]);
  const schema = queries?.[0]?.value as { groups: readonly { achievements: readonly {
    api_name: string; icon_achieved: string; icon_unachieved: string;
  }[] }[] };
  const icons = schema.groups[0]?.achievements;
  assert.equal(icons?.find((row) => row.api_name === locked.strID)?.icon_unachieved, locked.strImage);
  assert.equal(icons?.find((row) => row.api_name === earned.strID)?.icon_achieved, ICON);
  assert.equal(icons?.find((row) => row.api_name === secret.strID)?.icon_unachieved, "");
});

test("full local Gamerscore does not complete a game with a locked 0 G achievement", async (context) => {
  mockResponse(context, () => ready([
    { ...achievement, gamerscore: 620 },
    { ...achievement, id: 1, gamerscore: 680 },
    { ...achievement, id: 2, gamerscore: 0, unlocked: false },
  ]));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.ok(projection);
  assert.deepEqual(projection.gamerscore, { earned: 1300, total: 1300 });
  assert.equal(projection.model.nAchieved, 2);
  assert.equal(projection.model.nTotal, 3);
});

test("Xenia publishes large artwork sets up to its bounded response budget", async (context) => {
  const pngHeader = Buffer.from(ICON.split(",")[1] ?? "", "base64");
  const payload = Buffer.alloc(11_262);
  pngHeader.copy(payload);
  const iconUrl = `data:image/png;base64,${payload.toString("base64")}`;
  let count = 49;
  mockResponse(context, () => ready(Array.from({ length: count }, (_, id) => ({ ...achievement, id, iconUrl }))));
  const projection = await loadDeckyXeniaNativeProjection(APP_ID, VIEWER);
  assert.equal(projection?.model.vecHighlight.length, 49);
  assert.ok(projection?.model.vecHighlight.every(row => row.strImage === iconUrl));

  count = 100;
  assert.equal((await loadDeckyXeniaNativeProjection(APP_ID, VIEWER))?.model.vecHighlight.length, 100);

  count = 187;
  assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, VIEWER), undefined);
});

test("Xenia rejects unverified or malformed snapshots before native publication", async (context) => {
  let response: unknown = { status: "unmatched" };
  const calls = mockResponse(context, () => response);
  assert.equal(await loadDeckyXeniaNativeProjection(620, VIEWER), undefined);
  assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, "0"), undefined);
  assert.deepEqual(calls, []);
  for (const invalid of [response, ready([], TITLE_ID), ready([achievement], "58410abc"),
    ready([achievement, achievement]), ready([{ ...achievement, id: 0x1_0000_0000 }]),
    ready([{ ...achievement, gamerscore: -1 }]), ready([{ ...achievement, hidden: "false" }]),
    ready([{ ...achievement, iconUrl: "https://example.invalid/icon.png" }])]) {
    response = invalid;
    assert.equal(await loadDeckyXeniaNativeProjection(APP_ID, VIEWER), undefined);
  }
});

test("the Xenia badge opens the matching native list only while its verified library visit is current", async (context) => {
  const script = '"/run/media/deck/SD Card/Emulation/tools/launchers/xenia.sh"';
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: script }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/bash", strShortcutLaunchOptions: `${script} game.iso` }), true);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/usr/bin/bash", strShortcutLaunchOptions: `-c ${script}` }), false);
  assert.equal(isDeckyXeniaShortcutCandidate({ strShortcutExe: "/home/deck/apps/xenia-custom.sh" }), false);

  let settleOld: (value: unknown) => void = () => assert.fail("old request did not start");
  let response: unknown = new Promise((resolve) => { settleOld = resolve; });
  mockResponse(context, () => response);
  context.after(clearDeckyXeniaLibraryProjection);
  let previousCurrent = true;
  const visits = { appId: APP_ID, identity: "shortcut signature", viewer: VIEWER };
  loadDeckyXeniaLibraryProjection({ ...visits, isCurrent: () => previousCurrent }, () => assert.fail("old owner published"));
  assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), "pending");
  previousCurrent = false;
  assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), undefined);
  response = ready([achievement]);
  const current = { ...visits, viewer: "76561198000000001", isCurrent: () => true };
  loadDeckyXeniaLibraryProjection(current, () => undefined);
  settleOld(ready([achievement], "58410DED"));
  await waitForProjection();
  const projection = readDeckyXeniaLibraryProjection(APP_ID);
  assert.ok(projection);
  assert.equal(projection.titleId, TITLE_ID);

  const routes: string[] = [];
  const { exports } = loadLocalComponent("src/platform/decky/providers/xenia/library-badge.ts", {
    "@decky/ui": { Navigation: { Navigate: (route: string) => routes.push(route) } },
    "./library-projection": { readDeckyXeniaLibraryProjection },
    "../../decky-steam-gamepad-focus": {},
  });
  const completed = exports.resolveDeckyXeniaLibraryBadgePresentation(projection);
  assert.equal(completed.provider, "xenia");
  assert.equal(completed.statusLabel, "COMPLETE");
  const inProgress = exports.resolveDeckyXeniaLibraryBadgePresentation({ ...projection, model: { ...projection.model, nAchieved: 0 } });
  assert.equal(inProgress.statusLabel, "IN PROGRESS");
  assert.equal(inProgress.countLabel, "0 / 1");

  const route = `/library/app/${APP_ID}/achievements/my/individual`;
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID + 1)), undefined);
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID)), route);
  clearDeckyXeniaLibraryProjection();
  assert.equal(exports.openDeckyXeniaLibraryAchievements(String(APP_ID)), undefined);
  assert.deepEqual(routes, [route]);
});

test("Xenia’s library state keeps actionable setup reasons without publishing progress", async (context) => {
  let response: unknown;
  mockResponse(context, () => response);
  context.after(clearDeckyXeniaLibraryProjection);
  for (const reason of ["needs-profile", "needs-initialization", "unmatched-media"]) {
    response = { status: "unavailable", reason };
    loadDeckyXeniaLibraryProjection({ appId: APP_ID, identity: reason, viewer: VIEWER, isCurrent: () => true },
      () => assert.fail("setup status published achievements"));
    await waitForProjection();
    assert.equal(readDeckyXeniaLibrarySnapshot(APP_ID), reason === "unmatched-media" ? "unavailable" : reason);
  }
});
