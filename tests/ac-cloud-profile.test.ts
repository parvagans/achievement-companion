import assert from "node:assert/strict";
import test from "node:test";
import { panel } from "./helpers/ac-cloud-qam";
import { loadLocalComponent } from "./helpers/render-decky-component";
import { acDisplayName } from "../src/platform/decky/ac-player-name";

const profile = { id: "AC-0123456789ABCDEF1234", name: null, prompted: false, revision: 0 };
const wait = () => new Promise(resolve => setImmediate(resolve));

test("unnamed players share a stable display name across rankings, events and player lists", () => {
  const { id } = profile;
  const generated = acDisplayName(profile);
  assert.match(generated, /^[A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+$/);
  assert.ok(generated.length <= 20);
  assert.equal(acDisplayName({ id, name: id }), generated);
  assert.equal(acDisplayName({ id, name: "AC-" + id.slice(-6) }), generated);
  assert.equal(acDisplayName({ id: id.toLowerCase(), name: null }), generated);
  assert.notEqual(acDisplayName({ id: "AC-FFFFFFFFFFFFFF" + id.slice(-6), name: null }), generated);
  assert.equal(acDisplayName({ id, name: "d_" }), "d_");
  assert.equal(acDisplayName({ id: "", name: "You" }), "You");
});

test("Players requires a synced profile and restores focus on Back", () => {
  for (const guest of [panel("disconnected", { profile }), panel("connected"), panel("connected", { profile, enabled: false })]) {
    guest.render();
    assert.equal(guest.button("players"), undefined);
  }
  const view = panel("connected", { profile });
  view.render();
  view.button("players").onActivate();
  assert.match(view.render(), /data-ac-cloud-controls="ac-cloud-players"/);
  view.back();
  view.render();
  assert.ok(view.button("players").preferredFocus);
  assert.deepEqual(view.calls, []);
});

test("AC profile offers an optional Steam display name without sending it before Save", async () => {
  const view = panel("connected", { profile, steamName: "SteamFan3" });
  const alias = acDisplayName(profile);
  assert.ok(view.render().includes(alias));
  assert.doesNotMatch(view.render(), /SteamFan3/);
  assert.ok(view.button("profile").preferredFocus);
  view.button("profile").onActivate();
  assert.match(view.render(), /AC-0123456789ABCDEF1234/);
  assert.ok(view.render().includes(alias));
  assert.equal(view.input().value, "");
  view.button("steam").onActivate();
  view.render();
  assert.equal(view.input().value, "SteamFan3");
  assert.deepEqual(view.calls, []);
  view.button("save").onActivate();
  await wait();
  assert.match(view.render(), /SteamFan3/);
  assert.ok(!view.render().includes(alias));
  assert.deepEqual(view.calls, ["rename"]);
  assert.equal(view.button("later"), undefined);
  view.back();
  assert.match(view.render(), /SteamFan3/);
  assert.ok(view.button("profile").preferredFocus);
});

test("players can defer, enter their own username later and change it with the same player ID", async () => {
  const view = panel("connected", { profile });
  view.render();
  view.button("profile").onActivate();
  view.render();
  view.button("later").onClick();
  await wait();
  view.render();
  assert.deepEqual(view.calls, ["later"]);
  view.button("profile").onClick();
  view.render();
  assert.equal(view.button("later"), undefined);
  for (const value of ["FirstName", "NextName3"]) {
    view.input().onChange({currentTarget: {value}});
    view.render();
    view.button("save").onActivate();
    await wait();
    const html = view.render();
    assert.ok(html.includes(profile.id) && html.includes(value));
  }
  assert.deepEqual(view.calls, ["later", "rename", "rename"]);
});

test("invalid Steam names remain editable and failed saves never replace the accepted name", async () => {
  for (const reject of ["blocked", "taken", "stale"] as const) {
    const view = panel("connected", { profile: {...profile, name: "Original"}, steamName: "Bad Format", reject });
    view.render();
    view.button("profile").onClick();
    view.render();
    view.button("steam").onActivate();
    view.render();
    view.button("save").onActivate();
    assert.deepEqual(view.calls, []);
    view.input().onChange({currentTarget: {value:"Edited"}});
    view.render();
    view.button("save").onActivate();
    await wait();
    assert.match(view.render(), /Original/);
    assert.deepEqual(view.calls, ["rename"]);
    assert.equal(view.input().value, "Edited");
  }
});

test("profile request envelopes carry no chosen owner and reject responses after a Steam account switch", async () => {
  let viewer = "active";
  const calls: unknown[] = [];
  const named = { ...profile, name: "d_", revision: 1 };
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-profile.ts", {
    "./decky-steam-shortcut-metadata": {readDeckySteamShortcutViewer: () => viewer},
    "./decky-backend-bridge": {callDeckyBackendMethod: async (...args: unknown[]) => {
      calls.push(args);
      if (calls.length > 1) viewer = "switched";
      return {ok:true, profile: named};
    }},
  });
  const request = {action:"rename", name:"d_", revision:0};
  assert.deepEqual(await exports.requestAcProfile(viewer, request), {profile: named});
  assert.deepEqual(calls, [["ac_cloud_request", "profile", "active", request]]);
  await assert.rejects(exports.requestAcProfile("active", {action:"read"}));
  await assert.rejects(exports.requestAcProfile("active", request));
  assert.equal(calls.length, 2);
});

test("AC usernames accept two characters and retain the format guards", () => {
  const { exports } = loadLocalComponent("src/platform/decky/ac-cloud-profile.ts", {});
  for (const name of ["d_", "A7", "a".repeat(20)]) assert.ok(exports.validAcName(name), name);
  for (const name of ["d", "__", "12", "é_", "d-", "d_\n", "a".repeat(21)]) {
    assert.ok(!exports.validAcName(name), name);
  }
});
