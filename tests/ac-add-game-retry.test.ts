import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

function setup(context: import("node:test").TestContext) {
  const id = 0x80000042;
  const apps = new Map<number, unknown>();
  const root = globalThis as any;
  const before = [root.appStore, root.SteamClient];
  const library = { GetAllApps: () => Array.from(apps.values()), GetAppOverviewByAppID: (key: number) => apps.get(key) };
  let adds = 0, writes = 0, closed = 0, viewer = "A";
  let fail = true;
  const register = (_id: number, callback: (detail: unknown) => void) => {
    callback({ unAppID: id, strShortcutExe: "loader", strShortcutStartDir: "/dir", strLaunchOptions: "rom" });
    return { unregister: () => closed++ };
  };
  const publish = () => apps.set(id, { appid: id, BIsShortcut: () => true, display_name: "Game" });
  const api = {
    AddShortcut: async () => {
      adds++;
      if (fail) throw Error("Steam unavailable");
      publish();
      return id;
    },
    SetShortcutName: () => writes++, SetShortcutStartDir: () => writes++, SetAppLaunchOptions: () => writes++,
    RegisterForAppDetails: register,
  };
  root.appStore = library;
  root.SteamClient = { Apps: api };
  context.after(() => { [root.appStore, root.SteamClient] = before; });
  const { createRomShortcut } = loadLocalComponent("src/platform/decky/ac-add-game-shortcuts.ts", {
    "./ac-add-game-collections": {}, "./decky-backend-bridge": {},
    "./decky-game-page-achievement-summary": { acRememberRomSystem() {} },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => viewer },
  }).exports;
  const plan = { path: "rom", system: "nes", revision: "1", directory: "/dir", cores: [{ id: "c", exe: "loader", options: "rom" }] };
  return { api, publish, register, get stats() { return [adds, writes, closed]; }, change: () => { viewer = "B"; },
    recover: () => { fail = false; }, run: () => createRomShortcut("A", { prepared: plan, title: "Game" }, "c", plan, () => true) };
}

test("a rejected shortcut can be retried after Steam shows no write", async context => {
  const steam = setup(context);
  assert.equal((await steam.run()).status, "unconfirmed");
  steam.recover();
  assert.equal((await steam.run()).status, "created");
  assert.equal((await steam.run()).status, "duplicate");
  assert.deepEqual(steam.stats, [2, 3, 1]);
});

test("reconcile a rejected shortcut without replaying setters or creating a duplicate", async context => {
  const steam = setup(context);
  const first = steam.run();
  steam.publish();
  assert.equal((await first).status, "unconfirmed");
  assert.equal((await steam.run()).status, "duplicate");
  assert.deepEqual(steam.stats, [1, 0, 1]);
});

test("account changes never apply launch options to a different Steam user", async context => {
  const steam = setup(context);
  steam.recover();
  const first = steam.run();
  steam.change();
  assert.equal((await first).status, "unconfirmed");
  assert.deepEqual(steam.stats, [1, 0, 0]);
});

test("an unresolved write times out, prevents another add and never replays launch setters", async ctx => {
  const steam = setup(ctx);
  ctx.mock.timers.enable({ apis: ["setTimeout"] });
  let publish!: (id: number) => void;
  let calls = 0;
  steam.api.AddShortcut = () => new Promise<number>(resolve => { calls++; publish = resolve; });
  const first = steam.run();
  ctx.mock.timers.tick(5001);
  assert.equal((await first).status, "unconfirmed");
  assert.equal((await steam.run()).status, "unconfirmed");
  assert.equal(calls, 1);
  steam.publish();
  publish(0x80000042);
  await new Promise(resolve => setImmediate(resolve));
  ctx.mock.timers.reset();
  assert.equal((await steam.run()).status, "duplicate");
  assert.deepEqual(steam.stats, [0, 0, 1]);
});
