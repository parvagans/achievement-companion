import assert from "node:assert/strict";
import test from "node:test";
import { getDeckyCompactParentDestination } from "../src/platform/decky/decky-compact-navigation";
import { panel } from "./helpers/ac-cloud-qam";

test("AC Cloud is an in-panel destination with controller Back to the chooser", () => {
  assert.deepEqual(getDeckyCompactParentDestination({ kind: "ac-cloud" }), { kind: "provider-chooser" });
  for (const section of ["weekly", "leaderboard"] as const) {
    assert.deepEqual(getDeckyCompactParentDestination({ kind: "ac-cloud", section }), { kind: "provider-chooser" });
  }
  assert.match(panel("disconnected", { enabled: false }).render(), /Sign in with Steam to sync automatically.*Sign in &amp; sync.*including hidden ones/);
  const p = panel("connected");
  const html = p.render();
  assert.match(html, /<h2[^>]*>.*AC Cloud · Settings<\/h2>/);
  assert.equal(p.button("weekly"), undefined);
  assert.equal(p.button("leaderboard"), undefined);
  assert.match(html, /5<\/strong> Synced/);
  assert.match(html, /2<\/strong> Pending/);
  assert.match(html, /Last sync/);
  assert.ok(p.button("pause").preferredFocus);
  assert.equal(p.button("pause")["aria-checked"], true);
  assert.equal((html.match(/role="switch"/g) ?? []).length, 1);
  p.button("sync").onActivate();
  p.back();
  assert.deepEqual(p.calls, ["sync", "back"]);
});

test("import and disconnect each require a second press and Back or blur cancels confirmation", () => {
  for (const [action, confirmation] of [["import", /Start import/], ["disconnect", /Confirm disconnect/]] as const) {
    const p = panel("connected", { recording: action !== "import" });
    p.render();
    p.button(action).onActivate();
    assert.match(p.render(), confirmation);
    p.back();
    assert.doesNotMatch(p.render(), confirmation);
    p.button(action).onClick();
    p.render();
    p.button(action).onBlur();
    p.render();
    assert.deepEqual(p.calls, []);
    p.button(action).onActivate();
    p.render();
    p.button(action).onActivate();
    assert.deepEqual(p.calls, [action]);
  }
});

test("offline and pending states cannot start a new import or silently restart sign-in", () => {
  const off = panel("unavailable", { importing: true });
  assert.match(off.render(), /Can’t reach AC Cloud/);
  assert.ok(off.button("check").preferredFocus);
  assert.ok(off.button("stopImport") && off.button("pause"));
  assert.equal(off.button("signIn"), undefined);
  assert.equal(off.button("import"), undefined);
  const pending = panel("pending");
  assert.match(pending.render(), /Finish sign-in in the Steam browser/);
  pending.button("check").onActivate();
  assert.deepEqual(pending.calls, ["check"]);
  const out = panel("disconnected", { enabled: false });
  out.render();
  assert.ok(out.button("signIn").preferredFocus);
  assert.equal(out.button("sync"), undefined);
  const noViewer = panel("loading", { viewer: null });
  assert.match(noViewer.render(), /Sign in to Steam first/);
  assert.ok(noViewer.button("notice").preferredFocus);
});

test("one switch covers imports, player discovery, comparisons and weekly rankings, with no upload when off", () => {
  const localOff = panel("connected", { recording: false, enabled: false });
  assert.match(localOff.render(), /On-device data/);
  assert.equal(localOff.button("enable"), undefined);
  assert.equal(localOff.button("sync"), undefined);
  assert.equal(localOff.button("import"), undefined);
  const syncOff = panel("connected", { enabled: false });
  const html = syncOff.render();
  assert.match(html, /Back up your unlocks and join AC Community\..*Players can follow you and compare matching achievement sets, including hidden unlocks\./);
  assert.equal((html.match(/role="switch"/g) ?? []).length, 1);
  assert.equal(syncOff.button("enable")["aria-checked"], false);
  assert.equal(syncOff.button("import"), undefined);
  assert.equal(syncOff.button("leaderboard"), undefined);
  assert.equal(syncOff.button("weekly"), undefined);
  syncOff.button("enable").onActivate();
  assert.deepEqual(syncOff.calls, ["enable"]);
});

test("On-device data works without AC sign-in and returns to the same row", () => {
  for (const connection of ["disconnected", "pending", "unavailable", "loading", "connected"]) {
    const p = panel(connection, { enabled: false });
    p.render();
    p.button("data").onActivate();
    const data = p.render();
    assert.match(data, /On-device data/);
    assert.ok(p.button("record").preferredFocus);
    assert.equal(p.button("sync"), undefined);
    for (const action of ["record", "sessions", "size", "audit", "export", "restore", "delete"]) assert.ok(p.button(action));
    p.back();
    p.render();
    assert.ok(p.button("data").preferredFocus);
    assert.deepEqual(p.calls, []);
    p.back();
    assert.deepEqual(p.calls, ["back"]);
  }
  const guest = panel("loading", {viewer: null});
  guest.render();
  assert.equal(guest.button("data"), undefined);
});

const settleAccount = () => new Promise(resolve => setImmediate(resolve));

async function openAccount(p = panel("connected")) {
  p.render();
  p.button("account").onActivate();
  p.render();
  await settleAccount();
  p.render();
  return p;
}

test("The AC Cloud notice is available before sign-in and from Account & privacy", async () => {
  const guest = panel("loading", { viewer: null });
  guest.render();
  guest.button("notice").onActivate();
  const notice = guest.render();
  assert.match(notice, /data-ac-cloud-controls="ac-cloud-privacy"/);
  assert.match(notice, /Steam and AC IDs.*hashed ID.*public game and achievement IDs.*hosting providers.*until you delete.*achievement-companion@proton\.me/);
  assert.match(notice, /follow you without approval.*follow each other.*Friends.*Your Steam ID and unlock dates stay private/);
  assert.match(notice, /Game comparisons.*unlock status for complete achievement sets it loads.*Followers can compare the same game, set and mode/);
  assert.equal(guest.button("comparisons").role, "group");
  assert.match(notice, /Eligible synced unlocks from supported providers count toward weekly rankings.*Synced players see your AC name or short ID, weekly XP, rank and level/);
  assert.match(notice, /90 days.*30 days/);
  assert.doesNotMatch(notice, /7 days|friend requests/i);
  assert.ok(guest.button("purpose").preferredFocus);
  assert.equal(guest.button("processors").role, "group");
  guest.button("processors").onActivate();
  guest.back();
  guest.render();
  assert.ok(guest.button("notice").preferredFocus);
  assert.deepEqual(guest.accountRequests, []);

  const connected = await openAccount();
  connected.button("notice").onActivate();
  assert.match(connected.render(), /AC Cloud privacy/);
  connected.back();
  assert.match(connected.render(), /Account &amp; privacy/);
  assert.ok(connected.button("notice").preferredFocus);
  connected.back();
  connected.render();
  assert.ok(connected.button("account").preferredFocus);
});

test("Account devices show upload access and revocation refreshes the list without affecting this device", async () => {
  const p = await openAccount();
  const current = "device-1111111111111111";
  const other = "device-2222222222222222";
  const html = p.render();
  assert.match(html, /This device · 11111111.*Expires.*Sync on.*Device · 22222222.*Expires.*Uploads off/);
  p.button(current).onActivate();
  p.button(other).onActivate();
  assert.match(p.render(), /Sign out 22222222/);
  p.back();
  assert.doesNotMatch(p.render(), /Sign out 22222222/);
  p.button(other).onActivate();
  p.render();
  p.button(other).onActivate();
  await settleAccount();
  assert.match(p.render(), /Device signed out/);
  assert.ok(p.button(current));
  assert.equal(p.button(other), undefined);
  assert.ok(p.button("refresh").preferredFocus);
  assert.deepEqual(p.accountRequests, [{ action: "read" }, { action: "revoke", device: "2222222222222222" }, { action: "read" }]);
});

test("Cloud export reports the file and count, and failures stay in the account page", async () => {
  for (const accountReject of [undefined, "export"] as const) {
    const p = await openAccount(panel("connected", { accountReject }));
    p.button("export").onActivate();
    await settleAccount();
    const html = p.render();
    assert.match(html, accountReject ? /Couldn’t complete that/ : /Export saved.*15.*\/home\/deck\/ac-cloud\.json/);
    assert.deepEqual(p.accountRequests, [{ action: "read" }, { action: "export" }]);
  }
});

test("Stop sync everywhere requires confirmation and leaves a visible signed-out result", async () => {
  const p = await openAccount();
  p.button("stopAll").onActivate();
  assert.match(p.render(), /Confirm sign-out on all devices/);
  p.back();
  assert.doesNotMatch(p.render(), /Confirm sign-out on all devices/);
  assert.deepEqual(p.accountRequests, [{ action: "read" }]);
  p.button("stopAll").onActivate();
  p.render();
  p.button("stopAll").onActivate();
  p.render();
  p.back();
  await settleAccount();
  assert.match(p.render(), /Sync stopped\. All devices signed out/);
  assert.equal(p.button("stopAll"), undefined);
  p.back();
  p.render();
  assert.equal(p.button("account"), undefined);
  assert.ok(p.button("notice").preferredFocus);
  assert.deepEqual(p.accountRequests, [{ action: "read" }, { action: "stopAll" }]);
});

test("Steam browser verification returns to a separate confirmation with Cancel focused", async t => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "requestAnimationFrame");
  let nextFrame: FrameRequestCallback | undefined;
  Object.defineProperty(globalThis, "requestAnimationFrame", {
    configurable: true, value: (callback: FrameRequestCallback) => { nextFrame = callback; return 1; },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "requestAnimationFrame", original);
    else Reflect.deleteProperty(globalThis, "requestAnimationFrame");
  });

  const p = await openAccount();
  p.button("delete").onActivate();
  assert.match(p.render(), /Verify with Steam to permanently delete/);
  assert.equal(p.button("erase"), undefined);
  p.button("verify").onActivate();
  await settleAccount();
  assert.deepEqual(p.calls, ["close"]);
  assert.ok(nextFrame);
  nextFrame(0);
  assert.deepEqual(p.calls, ["close", "https://steamcommunity.com/openid/login"]);
  p.setVisible(false);
  assert.match(p.render(), /Finish verification in the Steam browser/i);
  assert.equal(p.button("erase"), undefined);
  p.setDeletion("verified");
  p.setVisible(true);
  p.render();
  await settleAccount();
  assert.match(p.render(), /Steam verified.*Permanently delete cloud data/);
  assert.ok(p.button("cancelDelete").preferredFocus);
  assert.deepEqual(p.accountRequests, [{ action: "read" }, { action: "beginDelete" }, { action: "read" }]);
  p.button("erase").onActivate();
  await settleAccount();
  assert.match(p.render(), /Cloud data deleted.*All devices signed out/);
  p.back();
  p.render();
  assert.ok(p.button("notice").preferredFocus);
  assert.deepEqual(p.accountRequests.map(command => command.action), ["read", "beginDelete", "read", "delete"]);
});

test("Steam confirmation completed outside a stale panel resumes instead of restarting sign-in", async () => {
  const p = await openAccount();
  p.button("delete").onActivate();
  p.render();
  p.setDeletion("verified");
  p.button("verify").onActivate();
  await settleAccount();
  assert.match(p.render(), /Permanently delete cloud data/);
  assert.deepEqual(p.calls, []);
  assert.ok(p.button("cancelDelete").preferredFocus);
});

test("Back preserves the Steam check and only explicit cancel invalidates it", async () => {
  for (const deletion of ["pending", "verified"] as const) {
    const p = await openAccount(panel("connected", { deletion }));
    assert.match(p.render(), /Cancel deletion/);
    p.back();
    p.render();
    assert.deepEqual(p.accountRequests, [{action:"read"}]);
    p.setDeletion("verified");
    p.button("delete").onActivate();
    await settleAccount();
    assert.match(p.render(), /Permanently delete cloud data/);
    assert.ok(p.button("cancelDelete").preferredFocus);
    p.button("cancelDelete").onActivate();
    await settleAccount();
    assert.match(p.render(), /Deletion canceled/);
    assert.equal(p.button("erase"), undefined);
    assert.deepEqual(p.accountRequests.map(c => c.action),
      deletion === "pending" ? ["read", "read", "cancelDelete"] : ["read", "cancelDelete"]);
  }
});

test("recording and session switches stay local and size checks report inline", async () => {
  const p = panel("unavailable", { recording: false });
  p.render();
  p.button("data").onActivate();
  p.render();
  p.button("sessions").onActivate();
  assert.deepEqual(p.calls, []);
  p.button("record").onClick();
  p.render();
  p.button("sessions").onActivate();
  p.render();
  assert.equal(p.button("sessions")["aria-checked"], true);
  p.button("record").onActivate();
  p.render();
  assert.equal(p.button("sessions")["aria-checked"], false);
  assert.equal(p.button("sessions")["aria-disabled"], true);
  p.button("size").onClick();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(p.render(), /15 unlocks · 5.0 KiB/);
  assert.deepEqual(p.calls, ["save", "save", "save", "size"]);
});

test("B and blur cancel backup actions, and only confirmed restore and delete pause sync", async () => {
  for (const action of ["restore", "delete", "export"]) {
    const p = panel("connected");
    p.render();
    p.button("data").onClick();
    p.render();
    p.button(action).onActivate();
    assert.match(p.render(), /Press again to confirm/);
    p.back();
    assert.doesNotMatch(p.render(), /Press again to confirm/);
    p.button(action).onActivate();
    p.render();
    p.button(action).onBlur();
    assert.doesNotMatch(p.render(), /Press again to confirm/);
    assert.deepEqual(p.calls, []);
    p.button(action).onActivate();
    p.render();
    p.button(action).onActivate();
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(p.calls.filter(c => c !== "save"), action === "export" ? [action] : ["stopImport", "pause", action]);
  }
});
