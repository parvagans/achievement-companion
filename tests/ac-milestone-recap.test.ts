import assert from "node:assert/strict";
import test from "node:test";
import { recapCards } from "../src/core/ac-milestone-recap";
import { personalProgress } from "../src/core/ac-personal-progress";

test("dated milestone cards enrich the recap, challenges, records and collections once per unlock", () => {
  const now = new Date(2026, 11, 31, 12).getTime();
  const first = { provider:"xenia", game:"Racer", title:"First", at:now-86400000, rate:8 };
  const last = { ...first, title:"Finish", at:now, rate:0.9, completed:true };
  const previous = {...first,title:"Start",at:new Date(2026,10,9).getTime(),rate:10};
  const timeline = personalProgress(now);
  const report = recapCards([first,first,last,last,previous],timeline.add);
  report.add({provider:first.provider,game:first.game,title:first.title,at:first.at,appId:42,gameKey:"release",id:"original"});
  report.finish();
  const result = timeline.finish();
  assert.deepEqual([result.current.unlocks,result.current.rare,result.current.games,result.current.days],[2,2,1,2]);
  assert.equal(result.history[1]?.rare,0);
  assert.equal(result.rarest?.rate,0.9);
  assert.deepEqual(result.collections.map(row=>row.value),[1,2,1,1,1]);
});

test("old shortcut records and updated provider records count as one game in either order", () => {
  const now = Date.now();
  const old = { at: now - 100, provider: "retroachievements", appId: 42, game: "Racer", title: "First", id: "1" };
  const modern = { ...old, at: now, title: "Second", id: "2", gameKey: "official-game" };
  for (const rows of [[modern, old], [old, modern]]) {
    const timeline = personalProgress(now);
    const report = recapCards([], timeline.add);
    rows.forEach(report.add);
    report.finish();
    const result = timeline.finish();
    assert.equal(result.collections[0].value, 1);
    assert.equal(result.history.reduce((total, month) => total + month.unlocks, 0), 2);
  }
});
