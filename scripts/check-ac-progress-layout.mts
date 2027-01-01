import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { boardFixture, panel as cloudPanel } from "../tests/helpers/ac-cloud-qam";
import { player, playersView } from "../tests/helpers/ac-cloud-players";
import { components } from "../tests/helpers/decky-component-declarations";
import { loadLocalComponent } from "../tests/helpers/render-decky-component";
import * as messages from "../src/platform/decky/native-localization";
import * as model from "../src/core/ac-milestone-model";
import { sprintLabels } from "../src/platform/decky/ac-sprint-labels";
import { Mark } from "../src/platform/decky/ac-milestone-mark";
import { medalCss } from "../src/platform/decky/ac-milestone-styles";
import { communityLabels } from "../src/platform/decky/ac-community-labels";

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
const languages = { en: "Unlocked", de: "Freigeschaltet", es: "Desbloqueados", pl: "Odblokowane", ru: "Ð Ð°Ð·Ð±Ð»Ð¾ÐºÐ¸Ñ€Ð¾Ð²Ð°Ð½Ð¾" };
const panels: string[] = [];
const community: string[] = [];
const dialogs: string[] = [];
const medals: string[] = [];
const sprintAwardRows: string[] = [];
const providerStatRows: string[] = [];
// Logical dimensions after Steam's UI scaling, with its top and bottom bars reserved.
const displays = [[640, 420], [854, 480], [854, 534], [1280, 720], [1706, 960]] as const;
const react = await import("react");
const serverReact = { ...react, useLayoutEffect: () => {} };
const modal = load("decky-modal-scroll.tsx", { "@decky/ui": { ScrollPanel: "div", Focusable: "div", DialogButton: "button" },
  "./decky-scroll-viewport": {}, "./decky-steam-navigation-sound": {}, react: serverReact });
const cloudPanels: string[] = [];
const cloudViews = ["signed-out", "sync-off", "syncing", "offline", "local", "confirm-delete", "profile", "edit-profile",
  "account", "privacy", "export", "revoke", "stop-all", "delete-cloud", "weekly", "weekly-past",
  "board", "board-weekly", "board-self", "board-friends", "board-scoring", "social-home", "social-favorite",
  "social-find", "social-player", "social-report", "social-block", "social-safety", "social-friend"];
const badges: string[] = [];
const playerStats = { unlocks: 123456, completions: 1234, streak: 52 };
for (const locale of Object.keys(languages) as messages.NativeSteamLocale[]) {
  const t = (key: messages.NativeSteamMessage, values = {}) => messages.nativeSteamText(key, values, locale);
  for (const view of cloudViews) {
    const enabled = view === "syncing" || view === "offline" || view.startsWith("weekly") || view.startsWith("board");
    const showProfile = view === "profile" || view === "edit-profile";
    const page = cloudPanel(view === "signed-out" ? "disconnected" : view === "offline" ? "unavailable" : "connected",
      { locale, enabled: enabled || showProfile, synced: enabled ? 12345 : 0, pending: enabled ? 145 : 0, importing: enabled,
        ...(showProfile && { profile: { id: "AC-1234567890ABCDEF1234", name: view === "profile" ? null : "W".repeat(20),
          prompted: view === "edit-profile", revision: 1, stats: playerStats } }) });
    let cloud = page.render();
    if (view.startsWith("board")) {
      page.openSection("leaderboard");
      page.render();
      await new Promise(resolve => setImmediate(resolve));
      cloud = page.render();
      if (view === "board-scoring") {
        page.button("scoring").onActivate();
        cloud = page.render();
      } else if (view !== "board") {
        if (view === "board-friends") page.scopeTrigger("left");
        else page.button(view === "board-self" ? "near" : "weekly").onActivate();
        page.render();
        await new Promise(resolve => setImmediate(resolve));
        cloud = page.render();
      }
      page.back();
    }
    if (view.startsWith("weekly")) {
      page.openSection("weekly");
      page.render();
      await new Promise(resolve => setImmediate(resolve));
      cloud = page.render();
      if (view === "weekly-past") {
        page.button("switch-week").onActivate();
        cloud = page.render();
      }
      page.back();
    }
    if (view.startsWith("social-")) {
      const entry = { ...player, name: "W".repeat(20), stats: playerStats };
      const players = playersView({ locale, name: entry.name, entries: [entry,
        { ...entry, id: "AC-33333333333333333333", relation: "favorite" },
        { ...entry, id: "AC-44444444444444444444", relation: "blocked", name: null },
        { ...entry, id: "AC-55555555555555555555", relation: "friend" }] });
      players.render();
      cloud = await players.settle();
      if (view === "social-safety") cloud = await players.activate("safety");
      if (view === "social-friend") cloud = await players.activate("player-AC-55555555555555555555");
      if (view === "social-favorite") cloud = await players.activate("player-AC-33333333333333333333");
      if (["social-find","social-player","social-report","social-block"].includes(view)) {
        await players.activate("find");
        players.edit(entry.id);
        cloud = players.render();
        if (view !== "social-find") {
          cloud = await players.activate("search");
          if (view !== "social-player") cloud = await players.activate(view.slice("social-".length));
          if (view === "social-report") cloud = await players.activate("impersonation");
        }
      }
    }
    if (["account", "privacy", "export", "revoke", "stop-all", "delete-cloud"].includes(view)) {
      page.button("account").onActivate();
      page.render();
      await new Promise(resolve => setImmediate(resolve));
      cloud = page.render();
      const action = ({ privacy: "notice", export: "export", revoke: "device-2222222222222222",
        "stop-all": "stopAll", "delete-cloud": "delete" } as Record<string, string>)[view];
      if (action) {
        page.button(action).onActivate();
        await new Promise(resolve => setImmediate(resolve));
        cloud = page.render();
      }
    }
    if (showProfile) {
      page.button("profile").onActivate();
      cloud = page.render();
    }
    if (view === "local" || view === "confirm-delete") {
      page.button("data").onActivate();
      cloud = page.render();
    }
    if (view === "confirm-delete") {
      page.button("delete").onActivate();
      cloud = page.render();
    }
    cloud = cloud.replace(/<style>[^]*?<\/style>/gu, css => css.replaceAll("&quot;", '"').replaceAll("&#x27;", "'")
      .replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&amp;", "&"));
    for (const width of [280, 300, 360]) {
      cloudPanels.push(`<div data-cloud-case="${locale}/${view}/${width}" lang="${locale}" style="width:${width}px">${cloud}</div>`);
    }
  }
  const state = { ...model.emptyMilestones(), tracked: 214, record: 6, run: 3, week: model.milestoneWeek(Date.now()) - 1,
    weekly: { week: model.milestoneWeek(Date.now()), unlocks: 2 } };
  const { DeckyMilestoneStats, MilestoneCard, MilestoneHeading } = load("decky-milestone-stats.tsx", {
    "./ac-community": {}, "./ac-community-access": { useCommunityViewer: () => undefined },
    "./decky-standard-modal": {}, "./decky-modal-scroll": {}, "./decky-steam-gamepad-focus": {},
    "./decky-steam-game-milestones": { steamMilestoneArt: () => undefined },
    "./decky-steam-shortcut-metadata": { readDeckySteamShortcutViewer: () => "sample" },
    "./native-localization": { ...messages, readNativeSteamLocale: () => locale, nativeSteamText: t },
    "./decky-milestones": { ...model, milestoneEnabled: () => true, unreadMilestones: () => 0, readMilestones: () => state },
    react: { ...serverReact, useSyncExternalStore: () => 1 },
  });
  const milestone = render(DeckyMilestoneStats, { targetProps: {} });
  const localization = { readNativeSteamLocale: () => locale, nativeSteamText: t };
  const shared = { "./ac-player-dialog": {}, "./native-localization": localization, "./decky-steam-navigation-sound": {},
    "./decky-steam-gamepad-focus": {}, "./ac-profile-stats": {} };
  const scopeControls = load("ac-community-player-controls.tsx", shared);
  const level = load("ac-level.tsx", { ...shared, "./ac-cloud-profile": {} });
  const badge = load("ac-sprint-badge.tsx", shared);
  const totals = load("ac-player-stats-strip.tsx", shared);
  const players = load("ac-community-players.tsx", {
    ...shared, "./ac-community-player-controls": scopeControls, "./ac-level": level, "./ac-sprint-badge": badge,
    "./ac-player-stats-strip": totals,
    "./ac-cloud-sync": {}, "./ac-cloud-players": {}, "./decky-text-field": { DeckyTextField: "input" },
    react: serverReact,
  });
  const board = load("ac-cloud-leaderboard-view.tsx", {
    ...shared, "@decky/api": {}, "./ac-cloud-page": {}, "./ac-cloud-leaderboard": {}, "./ac-community-player-controls": scopeControls,
    "./ac-cloud-sync": { subscribeCloudAccess: () => {} }, "./ac-cloud-players": { subscribeAcPlayerRelations: () => {} },
    "./ac-cloud-weekly-view": {}, "./ac-level": level,
  });
  const rivals = load("ac-community-rivals.tsx", {
    ...shared, "./ac-cloud-leaderboard-view": board, "./ac-community-player-controls": scopeControls,
  });
  const rankings = load("ac-community-rankings.tsx", {
    "./ac-community-rivals": rivals,
    ...shared, "./ac-community-player-controls": scopeControls, "./ac-level": level,
    "./ac-player-stats-strip": totals,
    "./ac-community-players": players, "./ac-cloud-players": {},
    "./ac-cloud-leaderboard-view": { ...board, useStandings: () => ({
      query: { period: "lifetime", scope: "community", offset: 0 },
      result: boardFixture({ action: "read", period: "lifetime", scope: "community", offset: 0 }),
    }) },
  });
  const milestoneLabels = load("decky-milestone-labels.ts", { "./native-localization": localization });
  const milestoneIcon = load("ac-milestone-symbol.tsx", { "./decky-milestone-labels": milestoneLabels });
  const designIcon = load("decky-qam-design-icon.tsx");
  let upcomingSprint = false;
  let eventSection = "sprint";
  const sprint = load("ac-sprint-view.tsx", {
    ...shared, "./decky-backend-bridge": {}, "./decky-steam-shortcut-metadata": {},
    "./ac-community-player-controls":scopeControls,"./ac-sprint-awards":{},"./ac-level":level,"./ac-sprint-badge":badge,
    "./decky-standard-modal":{},"./decky-modal-scroll":modal,
    "./ac-milestone-symbol": milestoneIcon, "./decky-milestone-labels": milestoneLabels, "./decky-qam-design-icon": designIcon,
    "./ac-cloud-sync": {}, "./ac-cloud-players": { subscribeAcPlayerRelations: () => {} },
    react: { ...react, useState: (initial: unknown) => react.useState((initial === "sprint" ? eventSection : initial) ?? {
      startsAt: Date.UTC(2026, 8, 25), endsAt: Date.UTC(2026, 8, 28), nextStartsAt: Date.UTC(2026, 9, 2),
      now: upcomingSprint ? Date.UTC(2026, 8, 24) : Date.UTC(2026, 8, 26),
      target: 5, goal: 50, rank: 1, unlocks: 5, communityUnlocks: 12345, players: 123, finishers: 42,
      entries:eventSection === "completionist" ? [] : [
        {id:"AC-1234567890ABCDEF1234",rank:1,name:"W".repeat(20),count:25,self:true},
        {id:"AC-1234567890ABCDEF4321",rank:2,name:"A second player",count:4,self:false},
      ],
      providers:eventSection === "completionist" ? [] : [
        {provider:"steam",count:24}, {provider:"retroachievements",count:7}, {provider:"psn",count:4},
      ],items:[],
      played:53,best:30,wins:2,finished:36,history:[],
      total: eventSection === "completionist" ? 0 : 987654321,
    }) },
  });
  const communityPanel = (view: string) => {
    const { AcCommunity } = load("ac-community.tsx", {
      ...shared, "./decky-modal-scroll": modal, "./ac-cloud-sync": {},
      "./ac-community-players": players, "./ac-community-rankings": rankings, "./ac-sprint-view": sprint,
      "./decky-steam-shortcut-metadata": {}, "./ac-cloud-weekly-view": {}, "./ac-race": {},
      react: { ...serverReact, useState: () => react.useState(view) },
    });
    return render(AcCommunity, { viewer: "pilot", history: () => createElement(MilestoneCard, { compact: true, interactive: true, state }) });
  };
  const medal = await components("ac-sprint-view.tsx", [
    "SprintParticipantMedal", "sprintMedalTier", "Medal", "SprintAwardMilestones", "SprintAwardArtwork", "sprintAwardRarity", "styles",
    "PlatformStatistics", "date", "platform", "platforms",
  ], {
    createElement, labels: () => sprintLabels[locale], t, useState: react.useState, useEffect: react.useEffect,
    awardImageSources: () => [], useRef: react.useRef, Mark,
    readNativeSteamLocale: () => locale, CommunityButton: scopeControls.CommunityButton,
    MilestoneSymbol: milestoneIcon.MilestoneSymbol, milestoneSymbols: milestoneLabels.milestoneSymbols,
    DeckyQamDesignIcon: designIcon.DeckyQamDesignIcon,
  });
  for (const [kind, award] of [
    ["three-badges", { first: true, rate: 3.25, completed: true }],
    ["ultra", { rate: .42 }],
    ["ordinary", { rate: 42 }],
  ] as const) {
    const rarity = medal.sprintAwardRarity(award.rate);
    const markup = render(() => createElement("div", { className: "ac-sp-detail" },
      createElement("style", null, medal.styles + medalCss),
      createElement("div", { className: "ac-sp-stack" },
        createElement(scopeControls.CommunityButton, { className: "ac-sp-line ac-sp-award", onSelect: () => {},
          "data-ac-award-mark": rarity, style: rarity && { "--mk": milestoneLabels.milestoneSymbols[rarity].color } },
          createElement(medal.SprintAwardArtwork, { kind: rarity }),
          createElement("div", null, createElement("strong", null, "Sprint achievement"),
            createElement("small", null, "Sample Game · Steam"), createElement(medal.SprintAwardMilestones, { award, compact: true })),
          createElement("b", null, new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(award.rate / 100))))));
    sprintAwardRows.push('<div data-sprint-award-case="' + locale + "/" + kind + '" lang="' + locale
      + '" style="width:242px">' + markup + "</div>");
  }
  for (const width of [242, 320, 480]) for (const [unlocks, total, kind] of [[1, 100, "bronze"], [5, 99, "silver"], [5, 100, "gold"]] as const) {
    const props = { event: { target: 5, goal: 100, communityUnlocks: total }, count: unlocks };
    const markup = render(() => createElement("div", { className: "ac-sp-detail" },
      createElement("style", null, medal.styles), createElement(medal.SprintParticipantMedal, props)));
    medals.push('<div data-sprint-medal-case="' + locale + "/" + width + "/" + kind + '" lang="' + locale
      + '" style="width:' + width + 'px">' + markup + "</div>");
  }
  const providerStats = render(() => createElement("div", { className: "ac-sp-detail" },
    createElement("style", null, scopeControls.communityPlayerStyles + medal.styles),
    createElement(medal.PlatformStatistics, {
      viewer: "pilot", event: "weekly", showPlayer: () => {},
      activity: {
        startsAt: Date.UTC(2026, 8, 25), endsAt: Date.UTC(2026, 8, 28), total: 246913,
        providers: [{ provider: "steam", count: 123456, players: 6300 }, { provider: "retroachievements", count: 123456, players: 12000 },
          { provider: "psn", count: 1, players: 1 }],
      },
    })));
  for (const width of [280, 480, 720]) {
    providerStatRows.push(`<div data-provider-stat-case="${locale}/${width}" lang="${locale}" style="width:${width}px">${providerStats}</div>`);
  }
  const overview = communityPanel("overview");
  for (const [width, height] of displays) for (const synced of [true, false]) {
    const title = synced ? communityLabels[locale].modalTitle : t("mileHistory");
    const heading = render(MilestoneHeading, { title, state: width === 640 ? { ...state, tracked: 1234567 } : state });
    dialogs.push(`<div data-history-case="${locale}/${width}x${height}/${synced ? "synced" : "local"}" lang="${locale}"
      style="width:${width - 48}px;height:${height - 106}px"><div class="DialogContent"><div class="DialogContent_InnerWidth">
      <form role="dialog"><div class="DialogHeader">${heading}</div><div class="DialogBody">
      ${synced ? overview : ""}<div class="DialogFooter"><button>Close</button></div>
      </div></form></div></div></div>`);
  }
  for (const view of ["overview", "rankings", "players", "sprint", "upcoming", "weekly", "completionist"]) {
    upcomingSprint = view === "upcoming";
    eventSection = view === "weekly" || view === "completionist" ? view : "sprint";
    const markup = view === "overview" ? overview : communityPanel(
      upcomingSprint || eventSection !== "sprint" ? "sprint" : view,
    );
    if (view === "upcoming") assert.match(markup, /class="ac-sp-hero ac-sp-kickoff"/);
    if (view === "sprint") assert.match(markup, /class="ac-sp-top"/);
    if (view === "weekly") assert.ok(markup.includes(sprintLabels[locale].topPlatforms));
    if (view === "completionist") assert.ok(markup.includes(sprintLabels[locale].noCompletions));
    for (const width of [540, 640, 760]) {
      community.push(`<div data-community-case="${locale}/${width}/${view}" lang="${locale}" style="width:${width}px">${markup}</div>`);
    }
  }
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
  [data-cloud-case]{height:360px;overflow:auto;scrollbar-width:none}
  [data-history-case] .DialogContent { border:2px solid transparent; }
  [data-history-case] .DialogHeader { font-weight:bold; }
</style><main>${panels.join("")}</main>${medals.join("")}${sprintAwardRows.join("")}${providerStatRows.join("")}${badges.join("")}${cloudPanels.join("")}${community.join("")}${dialogs.join("")}<pre id="result"></pre><script>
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
  const cloud = [...document.querySelectorAll("[data-cloud-case]")].map(el=>{
    const actions = [...el.querySelectorAll("[data-ac-cloud-action]")];
    const clipped = actions.filter(action=>{
      action.scrollIntoView({block:"nearest",inline:"nearest"});
      const box = action.getBoundingClientRect(), pane = el.getBoundingClientRect();
      return box.top < pane.top-1 || box.bottom > pane.bottom+1 || box.height < 44;
    }).map(action=>action.dataset.acCloudAction);
    return {label:el.dataset.cloudCase, actions:actions.length, clipped, overflow:overflow(el),
      stats:el.querySelectorAll("[data-ac-player-stat]").length};
  });
  const community = [...document.querySelectorAll("[data-community-case]")].map(el=>{
    const controls = [...el.querySelectorAll(".ac-community-ranking-controls .ac-community-control")];
    return { label:el.dataset.communityCase, overflow:overflow(el),
      tabs:[...el.querySelectorAll('.ac-community-tabs [role="tab"]')].map(tab => tab.textContent.trim()),
      height:height(el.querySelector(".ac-community-tabs")),
      rankingControls:controls.length,
      rankingRows:new Set(controls.map(control=>Math.round(control.getBoundingClientRect().top))).size,
      rankingHeight:Math.max(0,...controls.map(height)),
      rankingClipped:controls.filter(control=>control.scrollHeight>control.clientHeight+1).map(control=>control.textContent.trim()),
      metrics:el.querySelectorAll(".ac-sp-activity-metrics dd").length,
      metricsClipped:[...el.querySelectorAll(".ac-sp-activity-metrics dd")].filter(metric=>metric.scrollWidth>metric.clientWidth+1).length,
      platformPreview:el.querySelectorAll(".ac-sp-activity-platform-list>span").length,
      activityRows:el.querySelectorAll(".ac-sp-activity-player").length,
    };
  });
  const dialogs = [...document.querySelectorAll("[data-history-case]")].map(el=>{
    const frame = el.querySelector(".DialogContent"), header=el.querySelector(".DialogHeader");
    const tabs = el.querySelector(".ac-community-tabs"), close=header.querySelector("button");
    return {label:el.dataset.historyCase, overflow:overflow(el), header:height(header), close:height(close),
      footer:height(el.querySelector(".DialogFooter")), fits:height(frame)<=height(el),
      list:frame.clientHeight - 2*parseFloat(getComputedStyle(frame).paddingTop) - height(header) - (tabs ? height(tabs)+7 : 0) - 16};
  });
  const medals = [...document.querySelectorAll("[data-sprint-medal-case]")].map(el=>({
    label:el.dataset.sprintMedalCase, overflow:overflow(el), height:height(el.querySelector(".ac-sp-participant-medal")),
  }));
  const sprintAwardRows = [...document.querySelectorAll("[data-sprint-award-case]")].map(el=>{
    const row = el.querySelector(".ac-sp-award");
    const bounds = row.getBoundingClientRect();
    const chips = [...row.querySelectorAll("[data-ac-sprint-milestone]")];
    // The rays extend beyond the medal, with room inside the row's padding.
    const decorations = [...row.querySelectorAll(".ac-medal__rays,.ac-medal__badge")];
    return { label:el.dataset.sprintAwardCase, overflow:overflow(el).filter(name=>name!=="ac-medal"), height:height(row),
      decorationsClipped:decorations.some(decoration=>{
        const box = decoration.getBoundingClientRect();
        return box.left < bounds.left-1 || box.right > bounds.right+1 || box.top < bounds.top-1 || box.bottom > bounds.bottom+1;
      }),
      kinds:chips.map(chip=>chip.dataset.acSprintMilestone), frame:row.querySelector(".ac-medal")?.dataset.kind,
      symbols:chips.filter(chip=>chip.querySelector("svg")).length,
      clipped:chips.filter(chip=>{
        const box = chip.getBoundingClientRect();
        return box.left < bounds.left-1 || box.right > bounds.right+1 || box.top < bounds.top-1 || box.bottom > bounds.bottom+1;
      }).map(chip=>chip.dataset.acSprintMilestone),
    };
  });
  const providerStats = [...document.querySelectorAll("[data-provider-stat-case]")].map(el=>{
    const rows = [...el.querySelectorAll(".ac-sp-platform-stat")];
    const uniform = selector => new Set(rows.map(row=>{
      const rect = row.querySelector(selector).getBoundingClientRect();
      return Math.round(rect.width) + "x" + Math.round(rect.height);
    })).size === 1;
    const names = rows.map(row=>row.querySelector(".ac-sp-platform-stat-name"));
    const wraps = names.filter(name=>{
      const range = document.createRange();
      range.selectNodeContents(name);
      return new Set([...range.getClientRects()].map(rect=>Math.round(rect.top))).size > 1;
    }).map(name=>name.textContent);
    return { label:el.dataset.providerStatCase, rows:rows.length, overflow:overflow(el), wraps,
      uniform:uniform(".ac-sp-platform-stat-facts") && uniform("progress") };
  });
  document.querySelector("#result").textContent=JSON.stringify({panes,badges,cloud,community,dialogs,medals,sprintAwardRows,providerStats});
});
</script>`);
const result = spawnSync(process.env.AC_LAYOUT_BROWSER ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless", "--disable-gpu", "--no-first-run",
  "--user-data-dir=" + join(output, "browser-profile"), "--dump-dom", "--virtual-time-budget=3000",
  "--window-size=1600,800", pathToFileURL(file).href], { encoding: "utf8", timeout: 45000, maxBuffer: 16 * 1024 * 1024 });
assert.equal(result.status, 0, result.stderr);
const report = JSON.parse(result.stdout.match(/<pre id="result">(.*?)<\/pre>/s)![1]);
writeFileSync(join(output, "measurements.json"), JSON.stringify(report, null, 2));
assert.equal(report.panes.length, 5);
assert.equal(report.badges.length, 45);
assert.equal(report.medals.length, 45);
for (const medal of report.medals) {
  assert.deepEqual(medal.overflow, [], medal.label);
  assert.ok(medal.height <= 88, `${medal.label}: medal is ${medal.height}px tall (limit 88px)`);
}
assert.equal(report.sprintAwardRows.length, 3 * Object.keys(languages).length);
for (const row of report.sprintAwardRows) {
  const kinds = row.label.endsWith("/three-badges") ? ["first", "rare", "completed"] : row.label.endsWith("/ultra") ? ["ultra"] : [];
  assert.deepEqual(row.kinds, kinds, row.label);
  assert.equal(row.frame, kinds.find(kind => kind === "rare" || kind === "ultra"), row.label);
  assert.equal(row.symbols, kinds.length, row.label);
  assert.deepEqual(row.overflow, [], row.label);
  assert.deepEqual(row.clipped, [], row.label);
  assert.equal(row.decorationsClipped, false, row.label);
  assert.ok(row.height >= 44, row.label);
}
assert.equal(report.dialogs.length, displays.length * Object.keys(languages).length * 2);
for (const panel of report.dialogs) {
  assert.ok(panel.fits && panel.close >= 36 && !panel.footer, panel.label);
  assert.ok(panel.header <= 95 && panel.list >= 130, panel.label);
  if (panel.label.startsWith("en/854x534/")) {
    assert.ok(panel.header <= 36 && panel.list >= 280,
      `${panel.label} (header ${panel.header}px, list ${panel.list}px)`);
  }
  assert.deepEqual(panel.overflow, [], panel.label);
}
assert.equal(report.providerStats.length, Object.keys(languages).length * 3);
for (const panel of report.providerStats) {
  assert.equal(panel.rows, 3, panel.label);
  assert.deepEqual(panel.wraps, [], panel.label);
  assert.equal(panel.uniform, true, panel.label);
  assert.deepEqual(panel.overflow, [], panel.label);
}
assert.equal(report.community.length, Object.keys(languages).length * 3 * 7);
for (const panel of report.community) {
  const locale = panel.label.split("/")[0] as messages.NativeSteamLocale;
  assert.equal(panel.tabs.length, 5, panel.label);
  assert.equal(panel.tabs[1], messages.nativeSteamText("acRankingsTitle", {}, locale), panel.label);
  assert.equal(panel.tabs[4], sprintLabels[locale].tab, panel.label);
  assert.ok(panel.height <= 48, panel.label);
  assert.deepEqual(panel.overflow, [], panel.label);
  if (panel.label.endsWith("/weekly")) {
    assert.equal(panel.metrics, 3, panel.label);
    assert.equal(panel.metricsClipped, 0, panel.label);
    assert.equal(panel.platformPreview, 3, panel.label);
    assert.equal(panel.activityRows, 2, panel.label);
  }
  if (panel.label.endsWith("/rankings")) {
    assert.equal(panel.rankingControls, 6, panel.label);
    assert.equal(panel.rankingRows, 1, panel.label);
    assert.ok(panel.rankingHeight <= 44, `${panel.label} (${panel.rankingHeight}px)`);
    assert.deepEqual(panel.rankingClipped, [], panel.label);
  }
}
assert.equal(report.cloud.length, Object.keys(languages).length * cloudViews.length * 3);
for (const panel of report.cloud) {
  assert.ok(panel.actions >= 2, panel.label);
  assert.deepEqual(panel.overflow, [], panel.label);
  assert.deepEqual(panel.clipped, [], panel.label);
  if (/\/(?:profile|edit-profile|social-player|social-favorite|social-friend)\//.test(panel.label)) {
    assert.equal(panel.stats, 3, panel.label);
  }
}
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
