import test from "node:test";
import assert from "node:assert/strict";
import { acAssignCollection, acCollectionIssue, acCollectionOptions, acConsoleNames } from "../src/platform/decky/ac-add-game-collections";

test("Add Game keeps existing collections intact and creates only unique collections", async () => {
  const app = { appid: 2147483651, BIsShortcut: () => true };
  const names = acConsoleNames;
  const make = (id: string, displayName: string, apps: number[] = []) => ({
    id, displayName, apps: new Set(apps), bIsEditable: true, bAllowsDragAndDrop: true,
    AddApps(items: typeof app[]) {
      assert.deepEqual(items, [app]);
      assert.ok(!this.apps.has(app.appid));
      this.apps.add(app.appid);
    },
  });
  const original = make("nes", names.nes, [17]);
  const all = [original, { ...make("all", "All"), bIsEditable: false }];
  const store = {
    userCollections: all,
    GetCollection: (id: string) => all.find(c => c.id === id),
    GetUserCollectionsByName: (name: string) => all.filter(c => c.displayName.toLowerCase() === name.toLowerCase()),
    BIsSystemCollectionName: (name: string) => name === "Hidden",
    NewUnsavedCollection: (name: string, filter: undefined, items: typeof app[]) => {
      assert.equal(filter, undefined);
      assert.deepEqual(items, [app]);
      const added = make("new", name, items.map(item => item.appid));
      return { ...added, Save: async () => { all.push(added); } };
    },
  };
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  Object.assign(globalThis, { collectionStore: store, appStore: { GetAppOverviewByAppID: () => app } });
  try {
    assert.deepEqual(acCollectionOptions(), [{ data: "id:nes", label: names.nes }]);
    const create = (name: string) => ({ option: "create", name });
    assert.equal(acCollectionIssue(create("  ")), "acCollectionEmpty");
    assert.equal(acCollectionIssue(create("Hidden")), "acCollectionTaken");
    await assert.rejects(acAssignCollection(app.appid, create("  " + names.nes.toUpperCase())));
    assert.deepEqual([...original.apps], [17]);
    const existing = { option: "id:nes", name: "" };
    assert.equal(await acAssignCollection(app.appid, existing), names.nes);
    assert.equal(await acAssignCollection(app.appid, existing), names.nes);
    assert.deepEqual([...original.apps], [17, app.appid]);
    await assert.rejects(acAssignCollection(app.appid, { option: "id:missing", name: "" }));
    await assert.rejects(acAssignCollection(101, create(names.snes)));
    assert.equal(await acAssignCollection(app.appid, create(" " + names.gba + " ")), names.gba);
    assert.equal(all.length, 3);
    assert.ok(all[2]?.apps.has(app.appid));
    const second = { ...app, appid: app.appid + 1 };
    const third = { ...app, appid: app.appid + 2 };
    Object.assign(globalThis, { appStore: {
      GetAppOverviewByAppID: (id: number) => [app, second, third].find(item => item.appid === id),
    } });
    original.AddApps = function (items) {
      assert.deepEqual(items, [second, third]);
      items.forEach(item => this.apps.add(item.appid));
    };
    await assert.rejects(acAssignCollection([second.appid, 101], existing));
    assert.deepEqual([...original.apps], [17, app.appid]);
    await acAssignCollection([app.appid, second.appid, third.appid, second.appid], existing);
    assert.deepEqual([...original.apps], [17, app.appid, second.appid, third.appid]);
  } finally {
    for (const key of ["collectionStore", "appStore"]) {
      if (previous[key]) Object.defineProperty(globalThis, key, previous[key]);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
