import assert from "node:assert/strict";
import test from "node:test";
import type { PlayerResult } from "../src/platform/decky/ac-cloud-players";
import { ownId, player, playersView } from "./helpers/ac-cloud-players";
import { acDisplayName } from "../src/platform/decky/ac-player-name";

test("AC Players separates Following from mutual Friends without discovery or requests", async () => {
  const friend = { ...player, id: "AC-33333333333333333333", name: "d_", relation: "friend" as const };
  const p = playersView({ entries: [{ ...player, relation: "favorite" }, friend] });
  p.render();
  const html = await p.settle();
  assert.deepEqual(p.calls, [{ action: "read" }]);
  assert.match(html, /AC Players.*Following.*OtherPlayer.*Friends.*d_/);
  assert.doesNotMatch(html, /Favorites|AC friends/i);
  assert.ok(p.button("find"));
  assert.equal(p.button("discover"), undefined);
  assert.equal(p.button("request"), undefined);
  assert.equal((html.match(new RegExp("player-" + friend.id, "g")) ?? []).length, 1);
  assert.match(await p.activate("player-" + friend.id), />Unfollow</);
  assert.deepEqual(p.opened,[friend.id]);
  assert.ok(p.button("remove"));
  assert.equal(p.button("favorite"), undefined);
  assert.equal(p.button("accept"), undefined);
  assert.equal(p.button("refresh"), undefined);
  await p.activate("remove");
  assert.deepEqual(p.calls.filter(c=>c.action==="remove"), [{ action:"remove", id:friend.id }]);
});

test("player details display localized counts and skip restricted stats", async () => {
  const stats = { unlocks: 12345, completions: 0, streak: 3 };
  const publicCard = playersView({ entries: [{ ...player, relation: "friend", stats }] });
  publicCard.render();
  await publicCard.settle();
  const details = await publicCard.activate(`player-${player.id}`);
  assert.match(details, /data-ac-player-stat="unlocks"[^>]*>.*>12,345<.*Unlocks/);
  assert.match(details, /data-ac-player-stat="completions"[^>]*>.*>0<.*Completions/);
  assert.match(details, /data-ac-player-stat="streak"[^>]*>.*>3<.*Best streak \(weeks\)/);
  assert.doesNotMatch(details, new RegExp(player.id));

  const blocked = playersView({ entries: [{ ...player, name: null, relation: "blocked", stats }] });
  blocked.render();
  await blocked.settle();
  await blocked.activate("safety");
  assert.doesNotMatch(await blocked.activate(`player-${player.id}`), /data-ac-player-stats=/);
});

test("exact lookup saves the player directly without a request", async () => {
  const p = playersView();
  p.render();
  await p.settle();
  await p.activate("find");
  assert.equal(p.button("search").preferredFocus, false);
  p.edit("*");
  assert.match(await p.activate("search"), /Enter a valid AC ID or exact username/);
  assert.deepEqual(p.calls, [{ action: "read" }]);
  p.edit("Other");
  assert.match(await p.activate("search"), /No player found/);
  p.edit(" OtherPlayer ");
  const found = await p.activate("search");
  assert.match(found, /data-ac-cloud-controls="ac-cloud-player"/);
  assert.match(found, />Follow</);
  assert.doesNotMatch(found, new RegExp(player.id));
  assert.deepEqual(p.calls.at(-1), { action: "find", query: "OtherPlayer", stats: true });
  assert.equal(p.button("request"), undefined);
  await p.activate("favorite");
  assert.deepEqual(p.calls.filter(c=>c.action==="favorite"), [{ action:"favorite", id:player.id }]);
  assert.equal(p.calls.some(c=>String(c.action)==="request"), false);
});

test("report previews the choice and blocking removes the username from the safety list", async () => {
  const p = playersView({ entries: [{ ...player, relation: "friend" }] });
  p.render();
  await p.settle();
  await p.activate(`player-${player.id}`);
  await p.activate("report");
  const preview = await p.activate("impersonation");
  assert.match(preview, /data-ac-cloud-controls="ac-cloud-report"/);
  assert.match(preview, /OtherPlayer · AC-2222/);
  assert.match(preview, /Impersonation/);
  assert.equal(p.calls.length, 1);
  p.back();
  assert.equal(p.calls.length, 1);
  await p.activate("impersonation");
  assert.match(await p.activate("impersonation"), /Report sent/);
  assert.deepEqual(p.calls.at(-1), { action: "report", id: player.id, name: player.name, reason: "impersonation" });
  p.back();
  assert.ok(p.button("report").preferredFocus);
  await p.activate("block");
  await p.activate("block");
  assert.doesNotMatch(await p.activate("safety"), /OtherPlayer/);
  await p.activate(`player-${player.id}`);
  assert.equal(p.button("report"), undefined);
  assert.match(await p.activate("unblock"), /No blocked or muted players/);
  assert.equal(p.calls.filter(c => c.action === "unblock").length, 1);
});

test("unnamed profiles can manage an existing friend and reverse a mute", async () => {
  const p = playersView({ name:null, entries:[{ ...player, relation:"friend" }] });
  p.render();
  await p.settle();
  await p.activate(`player-${player.id}`);
  await p.activate("mute");
  assert.ok(p.calls.some(c => c.action === "mute"));
  if (!p.button("safety")) p.back();
  assert.match(await p.activate("safety"), /Muted players/);
  await p.activate(`player-${player.id}`);
  assert.match(await p.activate("unmute"), /No blocked or muted players/);
});

test("AC IDs alone support exact search and saving a favorite", async () => {
  const p = playersView({ name:null, lookup: async () => ({ player: { ...player, name:null } }) });
  p.render();
  const html=await p.settle();
  assert.match(html, new RegExp(ownId));
  await p.activate("find");
  p.edit(player.id);
  const found=await p.activate("search");
  assert.ok(found.includes(acDisplayName({ id: player.id, name: null })));
  assert.doesNotMatch(found, new RegExp(player.id));
  assert.doesNotMatch(found, /null ·/);
  assert.equal(p.button("report"), undefined);
  await p.activate("favorite");
  assert.ok(p.calls.some(command => command.action === "favorite" && command.id === player.id));
});

test("an anonymous muted player remains manageable without a request or report action", async () => {
  const p = playersView({ entries: [{ ...player, name: null, muted: true }] });
  p.render();
  await p.settle();
  await p.activate("safety");
  await p.activate(`player-${player.id}`);
  assert.equal(p.button("request"), undefined);
  assert.equal(p.button("report"), undefined);
  assert.ok(p.button("block"));
  assert.ok(p.button("unmute"));
});

test("reopening the menu discards late search results", async () => {
  let resolveLookup: (result: PlayerResult) => void = () => assert.fail("No lookup started");
  const p = playersView({ lookup: () => new Promise(resolve => { resolveLookup = resolve; }) });
  p.render();
  await p.settle();
  await p.activate("find");
  p.edit("OtherPlayer");
  await p.activate("search");
  p.setVisible(false);
  p.setVisible(true);
  resolveLookup({ player });
  await p.settle();
  const reopened = await p.settle();
  assert.match(reopened, /data-ac-cloud-controls="ac-cloud-players"/);
  assert.doesNotMatch(reopened, /OtherPlayer/);
  assert.doesNotMatch(await p.activate("find"), /OtherPlayer/);
});
