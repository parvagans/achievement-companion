import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loadLocalComponent } from "../tests/helpers/render-decky-component";
import * as messages from "../src/platform/decky/native-localization";
import * as model from "../src/core/ac-milestone-model";

const output = resolve(".tmp/ac-progress-layout");
mkdirSync(output, { recursive: true });
const root = "src/platform/decky/";
const load = (name: string, mocks = {}) => loadLocalComponent(root + name, mocks).exports;
// React escapes text when rendering static HTML. Restore style text as mounted in Game Mode.
const render = (component: any, props = {}) => renderToStaticMarkup(createElement(component, props))
  .replace(/<style>[^]*?<\/style>/gu, css => css.replaceAll("&quot;", '"').replaceAll("&#x27;", "'")
    .replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&"));
const assets = (name: string) => Object.fromEntries(
  Array.from(readFileSync(root + name, "utf8").matchAll(/from "(\.\/assets\/[^"]+\.(woff2|svg))"/g), ([, file, ext]) =>
    [file, "data:" + (ext === "svg" ? "image/svg+xml" : "font/woff2") + ";base64," + readFileSync(root + file).toString("base64")])
);
const css = render(load("decky-qam-home-styles.tsx", {
  "./decky-qam-provider-fonts": load("decky-qam-provider-fonts.ts", assets("decky-qam-provider-fonts.ts")),
}).DeckyQamHomeStyles);
const { DeckyQamStatsGameRow } = load("decky-qam-home.tsx", {
  "./decky-steam-gamepad-focus": {}, "./decky-steam-navigation-sound": {},
});
const { DeckyCompactUpNextContent } = load("decky-compact-up-next-content.tsx", { "./decky-achievement-artwork": {} });
const theme = load("decky-game-page-achievement-badge-theme.tsx", {
  ...assets("decky-game-page-achievement-badge-theme.tsx"),
  "./providers/xbox-network/symbol": {}, "./decky-game-status-icon": {}, "./providers/retroachievements/icon": {},
});
const minimal = load("decky-game-page-achievement-badge-minimal.tsx", {
  ...assets("decky-game-page-achievement-badge-minimal.tsx"), "./decky-game-page-achievement-badge-theme": theme,
});
const languages = { en: "Unlocked", de: "Freigeschaltet", es: "Desbloqueados", pl: "Odblokowane", ru: "Разблокировано" };
const panels: string[] = [];
const badges: string[] = [];
for (const locale of Object.keys(languages) as messages.NativeSteamLocale[]) {
  const t = (key: messages.NativeSteamMessage, values = {}) => messages.nativeSteamText(key, values, locale);
  const state = { ...model.emptyMilestones(), tracked: 214, record: 6, run: 3, week: model.milestoneWeek(Date.now()) - 1,
    weekly: { week: model.milestoneWeek(Date.now()), unlocks: 2 } };
  const { DeckyMilestoneStats } = load("decky-milestone-stats.tsx", {
    "./decky-standard-modal": {}, "./decky-modal-scroll": {}, "./decky-steam-gamepad-focus": {},
    "./decky-steam-game-milestones": { steamMilestoneArt: () => undefined },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => "sample" },
    "./native-localization": { ...messages, readNativeSteamLocale: () => locale, nativeSteamText: t },
    "./decky-milestones": { ...model, milestoneEnabled: () => true, unreadMilestones: () => 0, readMilestones: () => state },
    react: { ...await import("react"), useSyncExternalStore: () => 1 },
  });
  const milestone = render(DeckyMilestoneStats, { targetProps: {} });
  const row = render(DeckyQamStatsGameRow, { targetProps: {}, title: "Test", summary: languages[locale],
    progress: { unlockedCount: 63, totalCount: 70 } });
  const leftLabel = t("almostLeft", { count: 3 });
  const next = render(DeckyCompactUpNextContent, { label: "Up next", leftLabel, homeDensity: true,
    achievement: { title: "Test achievement title" } });
  panels.push(`<article lang="${locale}" data-ac-qam-home data-ac-qam-view="stats">
    <button>Home</button>${milestone}${row}<section data-ac-qam-home-hero-next>${next}</section></article>`);
  for (const badgeStyle of ["minimal", "dial", "bar"]) for (const size of ["small", "medium", "large"]) {
    const presentation = { provider: "xenia", variant: "in-progress", almost: true,
      statusLabel: leftLabel.toLocaleUpperCase(locale), countLabel: "135 / 138", progress: 135 / 138 };
    const component = badgeStyle === "minimal" ? minimal.DeckyGamePageAchievementBadgeMinimal : theme.DeckyGamePageAchievementBadgeVisual;
    badges.push(`<section data-badge="${locale}/${badgeStyle}/${size}">${render(component, { presentation, size, badgeStyle })}</section>`);
  }
}
const file = join(output, "measure.html");
writeFileSync(file, `<!doctype html><meta charset="utf-8">${css}<style>
  body{margin:0;background:#123;font:16px system-ui;color:#fff;--ac-provider-line:#abc}
  main{display:flex}article{width:300px;flex:none;box-sizing:border-box;padding:0 16px;height:406px;overflow:auto;
  scrollbar-width:none;display:flex;flex-direction:column;font-family:var(--ac-qam-home-body)}
  article>*{flex:none}button{height:44px}section[data-badge]{width:max-content;margin:6px}
</style><main>${panels.join("")}</main>${badges.join("")}<pre id="result"></pre><script>
document.fonts.ready.then(() => {
  const height = el => Math.ceil(el.getBoundingClientRect().height);
  const overflow = el => [el,...el.querySelectorAll("*")].filter(x=>x.clientWidth && x.scrollWidth > x.clientWidth+1)
    .map(x=>x.className || x.tagName);
  const panes = [...document.querySelectorAll("article")].map(el=>{
    const get = selector => el.querySelector(selector);
    const card = get(".ac-mile"), action = get("[data-ac-mile-open]");
    const top = el.getBoundingClientRect().top;
    const visibleStart = el.clientHeight - (card.getBoundingClientRect().top-top);
    action.parentElement.scrollIntoView({block:"end",inline:"nearest"});
    const visibleEnd = top-card.getBoundingClientRect().top;
    const bottom = action.getBoundingClientRect().bottom-top;
    return {locale:el.lang, pane:el.clientWidth, viewport:el.clientHeight, cardWidth:card.offsetWidth, cardHeight:height(card),
      actionHeight:height(action), actionBottom:bottom, overlap:Math.floor(visibleStart-visibleEnd),
      statsRow:height(get("[data-ac-qam-stats-game]")), bar:height(get("[data-ac-stats-progress]")),
      upNext:height(get("[data-ac-qam-home-hero-next]")), overflow:overflow(el)};
  });
  const badges = [...document.querySelectorAll("[data-badge]")].map(el=>({
    label:el.dataset.badge, width:el.offsetWidth, height:height(el.firstElementChild), overflow:overflow(el)
  }));
  document.querySelector("#result").textContent=JSON.stringify({panes,badges});
});
</script>`);
const result = spawnSync(process.env.AC_LAYOUT_BROWSER ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless", "--disable-gpu", "--no-first-run",
  "--user-data-dir=" + join(output, "browser-profile"), "--dump-dom", "--virtual-time-budget=3000",
  "--window-size=1600,800", pathToFileURL(file).href], { encoding: "utf8", timeout: 45000, maxBuffer: 8 * 1024 * 1024 });
assert.equal(result.status, 0, result.stderr);
const report = JSON.parse(result.stdout.match(/<pre id="result">(.*?)<\/pre>/s)![1]);
writeFileSync(join(output, "measurements.json"), JSON.stringify(report, null, 2));
assert.equal(report.panes.length, 5);
assert.equal(report.badges.length, 45);
for (const pane of report.panes) {
  assert.deepEqual(pane.overflow, [], pane.locale);
  assert.equal(pane.cardWidth, 268);
  assert.equal(pane.bar, 4);
  assert.ok(pane.actionHeight >= 44 && pane.statsRow >= 44);
  assert.ok(pane.actionBottom <= 407 && pane.actionBottom >= pane.actionHeight && pane.overlap > 0, pane.locale);
}
for (const badge of report.badges) {
  assert.deepEqual(badge.overflow, [], badge.label);
  assert.ok(badge.height >= 44);
}
