import assert from "node:assert/strict";
import test from "node:test";
import { loadLocalComponent } from "./helpers/render-decky-component";

const viewer = "76561190000000001";
const id = "AC-0123456789ABCDEF1234";
const set = { key: "ab".repeat(32), total: 4 };
const read = { action: "read", id, ...set };
const publish = { action: "publish", ...set, bits: "1010" };

function bridge(reply: () => unknown) {
  let activeViewer = viewer;
  const calls: unknown[][] = [];
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-comparison.ts", {
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => activeViewer },
    "./decky-backend-bridge": {
      callDeckyBackendMethod: async (...args: unknown[]) => {
        calls.push(args);
        return reply();
      },
    },
  });
  return { requestComparison: exports.requestComparison, calls, switchViewer: () => { activeViewer = "76561190000000002"; } };
}

test("AC comparison publishes a set without a peer and reads a specific peer's set", async () => {
  const commands = [
    [read, { bits: "0000" }],
    [publish, { updated: true }],
    [{ ...publish, total: 8192, bits: "1".repeat(8192) }, { updated: true }],
  ];
  for (const [command, response] of commands) {
    const client = bridge(() => ({ ok: true, ...response }));
    assert.deepEqual(await client.requestComparison(viewer, command), response);
    assert.deepEqual(client.calls, [["ac_cloud_request", "comparison", viewer, command]]);
  }
});

test("invalid AC comparison commands stay local", async () => {
  const client = bridge(() => ({ ok: true, updated: true }));
  for (const command of [
    null,
    { ...read, name: "PlayerOne" },
    { ...read, id: id.toLowerCase() },
    { ...read, id: `${id}\n` },
    { ...read, key: set.key.toUpperCase() },
    { ...read, key: `${set.key}\n` },
    { ...read, bits: "1010" },
    { ...read, total: 0 },
    { ...read, total: 8193 },
    { ...read, total: 1.5 },
    { ...read, total: "4" },
    { ...read, action: "stopAll" },
    { action: "list", ...set, offset: 0 },
    { ...publish, action: "share" },
    { ...publish, id },
    { ...publish, count: 2 },
    { ...publish, scope: "details", version: 1 },
    { action: "publish", ...set },
    { ...publish, bits: "10100" },
    { ...publish, bits: "10\n1" },
    { ...publish, bits: null },
  ]) {
    await assert.rejects(client.requestComparison(viewer, command), { message: "Invalid AC comparison request" });
  }
  assert.deepEqual(client.calls, []);
});

test("AC comparison replies expose only completion bits or the command outcome", async () => {
  const privateFields = { name: "PlayerOne", steamId: viewer, token: "token", provider: "RA", achievementIds: [1, 2] };
  for (const [command, response, expected] of [
    [read, { bits: "0101", count: 2, expiresAt: 1780000000000 }, { bits: "0101" }],
    [publish, { updated: true, bits: "1010" }, { updated: true }],
    ...["unavailable", "limited", "missing", "disabled"].map(reason => [read, { reason, bits: "0101" }, { reason }]),
  ]) {
    const client = bridge(() => ({ ok: true, ...response, ...privateFields }));
    assert.deepEqual(await client.requestComparison(viewer, command), expected);
  }
});

test("AC comparison rejects malformed replies and mismatches with the command", async () => {
  for (const [command, response] of [
    [read, []],
    [read, { ok: "true", bits: "1010" }],
    [read, { ok: true, bits: "010" }],
    [read, { ok: true, bits: "010\n" }],
    [read, { ok: true, bits: [0, 1, 0, 1] }],
    [read, { ok: true, bits: null }],
    [read, { ok: true, reason: "full", bits: "1010" }],
    [read, { ok: true, updated: true }],
    [publish, { ok: true, updated: 1 }],
    [publish, { ok: true, bits: "1010" }],
  ]) {
    const client = bridge(() => response);
    await assert.rejects(client.requestComparison(viewer, command), /^Error: (Invalid AC comparison response|AC comparison unavailable)$/);
  }
});

test("AC comparison discards a late reply if the Steam account changes", async () => {
  const client = bridge(() => {
    client.switchViewer();
    return { ok: true, bits: "0101" };
  });
  await assert.rejects(client.requestComparison(viewer, read), { message: "AC account changed" });
  await assert.rejects(client.requestComparison(viewer, read), { message: "AC account changed" });
  assert.equal(client.calls.length, 1);
});

test("trophy picker includes unvisited titles, shortcuts and same-name games, loading only the selected app", async t => {
  const saved = Object.getOwnPropertyDescriptor(globalThis,"appStore");
  t.after(() => {
    if (saved) Object.defineProperty(globalThis,"appStore",saved);
    else Reflect.deleteProperty(globalThis,"appStore");
  });
  const apps = Array.from({length:300},(_,i)=>({appid:i+1,display_name:"Game "+i,app_type:1,minutes_playtime_forever:0}));
  apps.push({appid:301,display_name:"Game 0",app_type:1073741824,minutes_playtime_forever:90},
    {appid:302,display_name:"DLC",app_type:32,minutes_playtime_forever:0});
  Object.defineProperty(globalThis,"appStore",{configurable:true,value:{allApps:new Map(apps.map(a=>[a.appid,a]))}});
  let enabled = true;
  const {exports: model} = loadLocalComponent("src/platform/decky/ac-matchup.ts",{
    "./ac-cloud-comparison": {}, "./decky-backend-bridge": {}, "./decky-steam-shortcut-metadata": {},
    "./ac-cloud-players": {subscribeAcPlayerRelations:()=>{}}, "./ac-cloud-score-refresh": {subscribeCloudScore:()=>{}}, "./ac-cloud-sync": {subscribeCloudAccess:()=>{},comparisonSyncEnabled:async()=>enabled},
    "./ac-unlock-ledger": {}, "./ac-history-db": {},
  });
  const calls:number[]=[];
  const release = model.registerShowcaseLoader(async (_:string,app:number)=>{
    calls.push(app);
    return set;
  });
  const list = model.trophyLibrary("en");
  assert.equal(list.length,301);
  assert.equal(list[0].id,301);
  assert.equal(list.filter((a:{name:string})=>a.name==="Game 0").length,2);
  assert.equal(calls.length,0);
  assert.equal(await model.loadTrophyGame(viewer,287,()=>true),set);
  enabled=false;
  assert.equal(await model.loadTrophyGame(viewer,14,()=>true),undefined);
  enabled=true;
  assert.equal(await model.loadTrophyGame(viewer,28,()=>false),undefined);
  release();
  assert.equal(await model.loadTrophyGame(viewer,31,()=>true),undefined);
  assert.deepEqual(calls,[287]);
});

test("repeat Community actions share pending work without queuing live sync",async()=>{
  const {setDeckyBackendCallImplementationForTests,callDeckyBackendMethod}=
    await import("../src/platform/decky/decky-backend-bridge");
  const calls:unknown[][]=[];
  let release!: () => void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  setDeckyBackendCallImplementationForTests(async <T,>(...args:unknown[])=>{
    calls.push(args);
    await gate;
    return undefined as T;
  });
  const call=(action:string,data:object)=>callDeckyBackendMethod("ac_cloud_request",action,viewer,data);
  try{
    const presses=Array.from({length:25},()=>call("players",{action:"favorite",id}));
    const pins=Array.from({length:25},()=>call("comparison",{action:"pin",...set,award:1,slot:0}));
    const sync=call("sync",{cursor:0,unlocks:[]});
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(calls.map(args=>args[1]),["players","comparison","sync"]);
    release();
    await Promise.all([...presses,...pins,sync]);
    await call("players",{action:"favorite",id});
    assert.equal(calls.length,4);
  }finally{
    release();
    setDeckyBackendCallImplementationForTests(undefined);
  }
});
