import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { pinnedModalHarness } from "../tests/helpers/pinned-modal-render";
import { loadLocalComponent } from "../tests/helpers/render-decky-component";

const art = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="100%" height="100%" fill="#159ccb"/></svg>')}`;
const pins = Array.from({ length: 6 }, (_, index) => ({ providerId: index < 3 ? "steam" : "retroachievements", accountId: index < 3 ? "current" : "ra", gameId: String(index + 1), achievementId: String(index), completionMode: "hardcore" }));
const metadata = Object.fromEntries(pins.map((pin, index) => [JSON.stringify([pin.providerId, pin.accountId, pin.gameId]), { status: "success", data: {
  game: { providerId: pin.providerId, gameId: pin.gameId, title: `Example game ${index + 1}`, platformLabel: "PlayStation", coverImageUrl: art },
  achievements: [{ achievementId: pin.achievementId, title: "A meaningful achievement title", description: "Complete the final mission without losing a unit. ".repeat(3), badgeImageUrl: art }],
} }]));
const harness = pinnedModalHarness({ pins, metadata });
const modals = ["steam", "retroachievements"].map((initialProvider) => renderToStaticMarkup(createElement(harness.exports.PinnedAchievementsContent, { initialProvider, focusCloseButton: () => true, onDetails: () => {}, onList: () => {} })));
const { exports } = loadLocalComponent("src/platform/decky/decky-compact-calendar-section.tsx", {
  "./decky-steam-gamepad-focus": {},
});
const target = { preferredFocus: false, onActivated: () => {}, onFocused: () => {} };
const calendars = [undefined, Date.UTC(2026, 9, 25)].map(selectedDay =>
  renderToStaticMarkup(createElement(exports.DeckyCompactCalendarSection, {
    providerId: "steam", weeks: 12, selectedDay, onClear: () => {}, onCancel: () => {}, clearTargetProps: target,
    children: createElement("div", { "data-calendar-grid": true, style: { height: 100 } }, "Activity calendar grid"),
  })));
const output = resolve(".tmp/qam-enhancements"); mkdirSync(output, { recursive: true });
const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{background:#06111a;color:#f2f7fb;font-family:Arial;margin:16px}main{display:flex;gap:18px}.modal{width:590px;min-width:0;padding:16px;background:#071b29;box-sizing:border-box}.calendar{width:268px;margin-top:12px;border:1px solid #456}h2{font-size:20px}*{box-sizing:border-box}</style></head><body><p>Local component geometry preview — native Steam shell and controller behavior require Deck verification.</p><main>${modals.map((modal) => `<section class="modal"><h2>Pinned Achievements</h2>${modal}</section>`).join("")}</main>${calendars.map((item) => `<section class="calendar">${item}</section>`).join("")}<pre id="results"></pre><script>
window.addEventListener('load',()=>{
 const lists=[...document.querySelectorAll('[data-ac-pinned-list]')];
 const calendars=[...document.querySelectorAll('[data-ac-calendar-section]')];
 const results={listHeights:lists.map(x=>x.getBoundingClientRect().height),scrolls:lists.map(x=>x.scrollHeight>x.clientHeight),overflow:lists.some(x=>x.scrollWidth>x.clientWidth+1),
  calendars:calendars.map(x=>{const header=x.querySelector('[data-ac-calendar-heading]'), title=header.firstElementChild.getBoundingClientRect(), summary=header.lastElementChild.getBoundingClientRect();return {gridHeight:x.querySelector('[data-calendar-grid]').getBoundingClientRect().height, expands:x.querySelector('[aria-expanded]')!==null, overlap:title.right>summary.left&&title.bottom>summary.top};})};
 document.getElementById('results').textContent=JSON.stringify(results);
});</script></body></html>`;
const file = resolve(output, "preview.html"); writeFileSync(file, html);
const browser = process.env["AC_LAYOUT_BROWSER"] ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const result = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${output}/profile`, "--dump-dom", "--virtual-time-budget=2000", "--window-size=1280,800", `--screenshot=${output}/preview.png`, pathToFileURL(file).href], { encoding: "utf8", timeout: 45000, maxBuffer: 4 * 1024 * 1024 });
assert.equal(result.status, 0, result.stderr);
const json = result.stdout.match(/<pre id="results">(.*?)<\/pre>/s)?.[1]; assert.ok(json);
const report = JSON.parse(json); writeFileSync(resolve(output, "measurements.json"), JSON.stringify(report, null, 2)); console.log(report);
assert.equal(report.listHeights.length, 2);
for (const height of report.listHeights) assert.ok(height > 0 && height <= 344);
assert.deepEqual(report.scrolls, [true, true]); assert.equal(report.overflow, false);
for (const row of report.calendars) { assert.equal(row.gridHeight, 100); assert.equal(row.expands, false); assert.equal(row.overlap, false); }
