import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { rollup } from "rollup";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement, useState } from "react";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { loadLocalComponent } from "../tests/helpers/render-decky-component";
import * as localization from "../src/platform/decky/native-localization";
import { resolveNativeAchievementHeroLayout } from "../src/platform/decky/decky-native-achievement-hero-layout";
import * as nativeHero from "../src/platform/decky/decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS } from "../src/platform/decky/decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS } from "../src/platform/decky/decky-native-playstation-list-style";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "../src/platform/decky/decky-native-console-achievement-backdrop";
import type { NativeSteamAchievement, NativeSteamAchievements } from "../src/platform/decky/decky-native-steam-achievement-types";

const { NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS } = nativeHero;
const source = "src/platform/decky";
const output = resolve(".tmp/native-playstation-hero");
mkdirSync(output, { recursive: true });

const art = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="100%" height="100%" fill="#355986"/></svg>')}`;
const asset = (file: string) => `data:image/svg+xml,${encodeURIComponent(readFileSync(resolve(source, "assets/achievement-badge", file), "utf8"))}`;
const unlockIcon = `data:image/svg+xml;base64,${readFileSync(resolve(source, "assets/unlocked-lock.svg")).toString("base64")}`;
function model(earned: number, total: number): NativeSteamAchievements {
  const row: NativeSteamAchievement = {
    strID: "fixture:1", strName: "A dated trophy for the expanded layout", strDescription: "Fixture", strImage: art,
    trophyGrade: "bronze", bAchieved: true, bHidden: false, rtUnlocked: 1764535843,
    flMinProgress: 0, flCurrentProgress: 0, flMaxProgress: 0,
  };
  return { nAchieved: earned, nTotal: total,
    vecHighlight: Array.from({ length: earned }, (_, index) => ({ ...row, strID: `fixture:${index}` })),
    vecAchievedHidden: [], vecUnachieved: [] };
}

const inputs = [
  { width: 854, height: 454, label: "1280×800 at 150%" },
  { width: 1280, height: 658, label: "1920×1080 at 150%" },
  { width: 960, height: 478, label: "1920×1080 at 200%" },
  { width: 1706, height: 898, label: "2560×1440 at 150%" },
  { width: 1920, height: 1018, label: "3840×2160 at 200%" },
  { width: 1800, height: 620, label: "Ultrawide constrained height" },
  { width: 1500, height: 764, label: "Measured Steam Machine pane" },
];
const bladesInputs = [...inputs, { width: 520, height: 480, label: "Narrow native pane" },
  { ...inputs[0]!, label: "1280×800 at 150% with an earned achievement" }];
const earnedSubsetInputs = [...inputs, { ...inputs[0]!, label: "1280×800 at 150% with an earned subset" }];
const specimens: string[] = [];
let setCss = "";
let ps1Css = "";
let ps2Css = "";
let playstationCss = "";
let n64Css = "";
let nesCss = "";
let snesCss = "";
let bladesCss = "";
let xboxNetworkCss = "";
let steamCss = "";
let gogCss = "";
let nintendoCss = "";
for (const locale of ["en", "pl", "de", "es", "ru"] as const) {
  const local = {
    ...localization,
    readNativeSteamLocale: () => locale,
    formatNativeSteamPercent: (value: number) => localization.formatNativeSteamPercent(value, locale),
    formatNativeSteamNumber: (value: number) => localization.formatNativeSteamNumber(value, locale),
    nativeSteamText: (key: localization.NativeSteamMessage, values?: Record<string, string | number>) =>
      localization.nativeSteamText(key, values, locale),
  };
  let expandedSets = false;
  let firstHook = true;
  const sets = loadLocalComponent(`${source}/decky-native-achievement-hero-sets.tsx`, {
    "./native-localization": local,
    react: { ...React, useState: (initial: unknown) => {
      const substitute = firstHook && expandedSets;
      firstHook = false;
      return useState(substitute || initial);
    } },
  }).exports;
  setCss = sets.NATIVE_ACHIEVEMENT_HERO_SET_CSS;
  const { exports: raHero } = loadLocalComponent(`${source}/decky-native-ra-achievement-hero.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
  });
  const { exports: raControls } = loadLocalComponent(`${source}/decky-native-ra-achievement-controls.ts`);
  const { exports: achievementDates } = loadLocalComponent(`${source}/decky-native-achievement-dates.tsx`, {
    "./native-localization": local,
    "./decky-settings": { useDeckySettings: () => ({ nativeSteamLanguage: locale }) },
    "./decky-native-achievement-actions": {},
  });
  const { exports } = loadLocalComponent(`${source}/decky-native-playstation-trophy-banner.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-dates": achievementDates,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-achievement-hero": { ...nativeHero, AttachedNativeAchievementHero: ({ style }: { style: string }) => {
      playstationCss = style;
      return null;
    } },
    "./assets/achievement-badge/ps3.svg": asset("ps3.svg"),
    "./assets/achievement-badge/ps3-controller.svg": asset("ps3-controller.svg"),
    "./assets/achievement-badge/ps4.svg": asset("ps4.svg"),
    "./assets/achievement-badge/ps4-controller.svg": asset("ps4-controller.svg"),
    "./assets/achievement-badge/ps5.svg": asset("ps5.svg"),
    "./assets/achievement-badge/ps5-controller.svg": asset("ps5-controller.svg"),
    "./assets/unlocked-lock.svg": unlockIcon,
  });
  renderToStaticMarkup(createElement(exports.PlayStationTrophyBanner, { platform: "ps3", projection: { model: model(0, 0) } }));
  const { exports: raSetProgressHero } = loadLocalComponent(`${source}/decky-native-ra-set-progress-hero.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-dates": achievementDates,
    "./decky-native-ra-achievement-controls": raControls,
    "./decky-native-ra-achievement-hero": raHero,
  });
  const masteryFoil = { NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS: "", NativeAchievementMasteryFoil: () => null };
  const { exports: ps1 } = loadLocalComponent(`${source}/decky-native-ps1-achievements.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./assets/achievement-badge/playstation.svg": asset("playstation.svg"),
    "./assets/achievement-badge/ps1-controller.svg": asset("ps1-controller.svg"),
    "./assets/unlocked-lock.svg": unlockIcon,
  });
  ps1Css = ps1.NATIVE_PS1_HERO_STYLE;
  const { exports: ps2 } = loadLocalComponent(`${source}/decky-native-ps2-achievements.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./assets/achievement-badge/ps2.svg": asset("ps2.svg"),
    "./assets/achievement-badge/ps2-controller.svg": "ps2-controller.svg",
    "./assets/unlocked-lock.svg": unlockIcon,
  });
  ps2Css = ps2.NATIVE_PS2_HERO_STYLE;
  const { exports: n64 } = loadLocalComponent(`${source}/decky-native-n64-achievements.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-achievement-hero": raHero,
    "./assets/achievement-badge/nintendo-64.svg": asset("nintendo-64.svg"),
    "./assets/achievement-badge/n64-controller.svg": asset("n64-controller.svg"),
    "./assets/unlocked-lock.svg": unlockIcon,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
  });
  n64Css = n64.NATIVE_N64_HERO_STYLE;
  const { exports: nes } = loadLocalComponent(`${source}/decky-native-nes-achievements.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./assets/achievement-badge/nintendo-entertainment-system.svg": asset("nintendo-entertainment-system.svg"),
    "./assets/achievement-badge/nes-controller.svg": "nes-controller.svg",
    "./assets/unlocked-lock.svg": unlockIcon,
  });
  nesCss = nes.NATIVE_NES_HERO_STYLE;
  const { exports: snes } = loadLocalComponent(`${source}/decky-native-snes-achievements.tsx`, {
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./assets/achievement-badge/super-nintendo.svg": asset("super-nintendo.svg"),
    "./assets/achievement-badge/snes-controller.svg": "snes-controller.svg",
    "./assets/unlocked-lock.svg": unlockIcon,
  });
  snesCss = snes.NATIVE_SNES_HERO_STYLE;
  const { exports: nintendo } = loadLocalComponent(source + "/decky-native-nintendo-achievements.tsx", {
    "./assets/achievement-badge/wii.svg": asset("wii.svg"),
    "./assets/achievement-badge/game-boy-color.svg": asset("game-boy-color.svg"),
    "./assets/achievement-badge/game-boy-advance.svg": asset("game-boy-advance.svg"),
    "./assets/achievement-badge/nintendo-gamecube.svg": asset("nintendo-gamecube.svg"),
    "./assets/unlocked-lock.svg": unlockIcon,
    "./native-localization": local,
    "./decky-native-achievement-hero-sets": sets,
    "./decky-native-achievement-mastery-foil": masteryFoil,
    "./decky-native-ra-achievement-hero": raHero,
    "./decky-native-ra-set-progress-hero": raSetProgressHero,
  });
  nintendoCss = nintendo.NATIVE_NINTENDO_HERO_STYLE;
  const { exports: blades } = loadLocalComponent(`${source}/providers/xenia/achievements-style.tsx`, {
    "../../native-localization": local,
    "../../assets/unlocked-lock.svg": unlockIcon,
    "../../decky-native-achievement-dates": achievementDates,
    "../../assets/achievement-badge/xbox-360-gamerscore-logo.png":
      `data:image/png;base64,${readFileSync(resolve(source, "assets/achievement-badge/xbox-360-gamerscore-logo.png")).toString("base64")}`,
  });
  bladesCss = blades.NATIVE_XENIA_HERO_STYLE;
  const { exports: xboxNetwork } = loadLocalComponent(`${source}/providers/xbox-network/achievements-style.tsx`, {
    "@decky/ui": {},
    "../../native-localization": local,
    "../../assets/achievement-badge/xbox-network-controller.svg": asset("xbox-network-controller.svg"),
    "../../assets/unlocked-lock.svg": unlockIcon,
    "../../decky-native-achievement-dates": achievementDates,
  });
  xboxNetworkCss = xboxNetwork.NATIVE_XBOX_NETWORK_HERO_STYLE;
  const { exports: steam } = loadLocalComponent(`${source}/decky-native-steam-achievement-theme.tsx`, {
    "./native-localization": local,
    "./assets/unlocked-lock.svg": unlockIcon,
    "./assets/globe.svg": `data:image/svg+xml;base64,${readFileSync(resolve(source, "assets/globe.svg")).toString("base64")}`,
    "./assets/steam.svg": `data:image/svg+xml;base64,${readFileSync(resolve(source, "assets/steam.svg")).toString("base64")}`,
    "./decky-native-achievement-dates": achievementDates,
  });
  const { exports: gog } = loadLocalComponent(`${source}/providers/gog/achievements-style.tsx`, {
    "@decky/ui": {},
    "../../native-localization": local,
    "../../assets/unlocked-lock.svg": unlockIcon,
    "../../assets/achievement-badge/gog.svg": asset("gog.svg"),
    "../../decky-native-achievement-dates": achievementDates,
  });
  steamCss = steam.NATIVE_STEAM_HERO_STYLE;
  gogCss = gog.NATIVE_GOG_HERO_STYLE;
  for (const platform of ["ps1", "ps2", "ps3", "ps4", "ps5", "blades", "xbox-network", "n64", "nes", "snes", "gba", "gamecube", "steam", "gog"]) for (const [index, input] of
    (platform === "blades" ? bladesInputs : ["nes", "snes", "ps2", "ps3", "ps4", "ps5", "xbox-network", "steam", "gog"].includes(platform) ? earnedSubsetInputs : inputs).entries()) {
    const layout = resolveNativeAchievementHeroLayout(input.width, input.height);
    const network = platform === "xbox-network";
    const pc = platform === "steam" || platform === "gog";
    const xbox = platform === "blades" || network;
    const newNintendo = platform === "gba" || platform === "gamecube";
    const scopedRa = newNintendo || ["ps1", "ps2", "nes", "snes"].includes(platform);
    const retro = scopedRa || platform === "n64";
    const earned = (xbox ? [0, 3, 49] : [0, 25, 72])[index % 3]!;
    expandedSets = index === 3 && !xbox && !pc;
    firstHook = true;
    const title = platform === "steam" ? "High on Life" : platform === "gog" ? "DOOM (2016)" : network ? "Forza Horizon 5" : xbox ? "Gears of War" : platform === "ps1" ? "Spyro the Dragon" : platform === "ps2" ? "Ghost Recon 2" : platform === "ps3" ? "The Last of Us"
      : platform === "ps4" ? "Bloodborne" : platform === "ps5" ? "Astro Bot" : platform === "nes" ? "Super Mario Bros."
        : platform === "snes" ? "Super Mario World" : platform === "gba" ? "Metroid Fusion"
          : platform === "gamecube" ? "Super Mario Sunshine" : "The Legend of Zelda: Ocarina of Time";
    const main = model(earned, xbox ? 49 : 72);
    const subsets = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1, name: "Dodatkowy zestaw — ein langer Name für einen Zusatzinhalt", model: model(i % 3, 3),
      projection: { achievements: Array.from({ length: 3 }, (_, row) => ({ points: 2, isUnlocked: row < i % 3 })) },
    }));
    const component = platform === "steam" ? steam.SteamAchievementHeroContent : platform === "gog" ? gog.GogHeroContent
      : network ? xboxNetwork.XboxNetworkHeroContent : xbox ? blades.XeniaBladesHeroContent
      : platform === "ps1" ? ps1.NativePs1HeroContent : platform === "ps2" ? ps2.NativePs2HeroContent
      : platform === "n64" ? n64.NativeN64HeroContent : platform === "nes" ? nes.NativeNesHeroContent
        : platform === "snes" ? snes.NativeSnesHeroContent : newNintendo ? nintendo.NativeNintendoHeroContent : exports.PlayStationHeroContent;
    const xboxProjection = { model: main, gamerscore: { earned: [0, 30, 1000][index % 3]!, total: 1000 },
      legacy: network && index === 1 };
    const hero = createElement(component, {
      platform, layout,
      host: { title: index === 2 ? `${title} — ${"Długie zlokalizowane wydanie kompletne der Spielesammlung ".repeat(3)}` : title,
        artwork: art, portrait: true, pane: { ownerDocument: {} } },
      appId: 1583230, progress: { earned, total: main.nTotal, latest: main.vecHighlight[0] }, subscribeArtwork: () => () => {},
      steamDetails: { totalMinutes: 122, recentMinutes: 31, portraitArtwork: art },
      projection: xbox ? xboxProjection : retro
        ? { mode: "hardcore", achievements: Array.from({ length: 72 }, (_, row) => ({ points: 5, isUnlocked: row < earned })) }
        : { model: main, queryBase: model(Math.floor(earned / 2), 36), querySubsets: subsets },
      readProjection: () => xboxProjection,
      model: main, subsets,
    });
    const selectedId = scopedRa ? index === 0 ? 0 : index === 6 || index === 7 ? 2 : undefined : undefined;
    const selectedModel = selectedId === 0 ? main : subsets.find(set => set.id === selectedId)?.model;
    const markup = renderToStaticMarkup(scopedRa
      ? createElement(raControls.nativeRaAchievementSetFilter.Provider, { value: { selectedId, select: () => {} } }, hero)
      : hero);
    const overallEarned = selectedModel?.nAchieved ?? (retro ? earned + subsets.reduce((count, set) => count + set.model.nAchieved, 0) : earned);
    specimens.push(`<article data-specimen="${platform}/${locale}/${input.label}" data-layout-expected="${layout}"
      data-count="${overallEarned}" data-selected-total="${selectedModel?.nTotal ?? ""}"
      data-sets-expanded="${expandedSets}" style="width:${input.width}px;height:${input.height}px">
      <div data-ac-native-achievement-hero-anchor data-ac-native-achievement-hero-visible>${markup}</div>
      <div class="native-header"><div style="--grid-area:capsule"><img src="${art}"></div>
        <div style="--grid-area:title"><h1>${title}</h1></div><div style="--grid-area:header">Stock summary</div></div>
      <nav><button>Steam style toggle</button><button>Pin Achievements</button>${xbox || platform === "gog" ? "" : "<button>All sets</button>"}<input aria-label="Search"></nav>
      ${xbox || platform === "gog" ? "" : '<div class="native-group">Base Game</div>'}
      ${Array.from({ length: 20 }, (_, i) => `<div class="native-row" tabindex="0">Achievement ${i + 1}</div>`).join("")}
    </article>`);
  }
}

// Bundle the actual browser dependencies so new imports cannot leave the fixture
// with an unparseable script or silently replace Steam's scroll handling.
const bundle = await rollup({
  input: "ac-hero-check",
  plugins: [{
    name: "ac-hero-selector",
    resolveId(id, importer) {
      if (id === "ac-hero-check") return id;
      if (id.startsWith("./")) return resolve(importer && importer !== "ac-hero-check" ? dirname(importer) : source, id + ".ts");
      return null;
    },
    load(id) {
      if (id === "ac-hero-check") return `
        export { observeNativeAchievementHeroHost, readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
        export { observeNativeAchievementHeroLayout } from "./decky-native-achievement-hero-layout";
        export { NATIVE_CONSOLE_ACHIEVEMENT_PAGE, attachNativeConsoleAchievementPage } from "./decky-native-console-achievement-backdrop";
      `;
      return ts.transpileModule(readFileSync(id, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      }).outputText;
    },
  }],
});
const { output: [browserSource] } = await bundle.generate({ format: "iife", name: "acHero" });
await bundle.close();
const html = `<!doctype html><meta charset="utf-8"><style>
body { background:#091529; color:white; font:16px/1.2 Arial,sans-serif; }
article { overflow:auto; background:#0b1c36; margin:0 0 2em; }
.library-shell { position: relative; --basicui-header-height: 40px; }
.library-shell > header { position: absolute; inset: 0 0 auto; height: var(--basicui-header-height); }
.library-shell .library-frame { position: relative; box-sizing: border-box; padding-block-start: 60px; }
.library-shell .library-example { overflow: auto; height: 100px; padding-block: 60px; }
.native-header img { width:42px; } nav { margin: 18px 16px; display:flex; gap:8px; }
[data-specimen] > :is([data-ac-native-achievement-hero-anchor], .native-header) { margin-inline: 16px; }
.native-group { margin: 0 1em .3em; padding: 8px; background:#224575; }
.native-row { height:73px; padding:6px; margin-inline:1em; background:#132b45; box-sizing:border-box; }
${NATIVE_ACHIEVEMENT_HERO_CSS}
${NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS}
${NATIVE_ACHIEVEMENT_HERO_HOST_CSS}
${playstationCss}
${ps1Css}
${NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS}
${NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS}
${ps2Css}
${n64Css}
${nesCss}
${snesCss}
${nintendoCss}
${bladesCss}
${xboxNetworkCss}
${steamCss}
${gogCss}
${setCss}
</style>${specimens.join("\n")}
<div id="Main"><section class="BasicUI library-shell">
  <header id="library-bar">Steam header</header>
    <div class="library-frame" style="--gamepad-page-content-max-width: 90vw"><div><div class="library-example">
      <div data-ac-native-achievement-hero-anchor data-ac-native-achievement-hero-visible><section data-ac-native-achievement-hero="steam"></section></div>
    </div></div></div>
</section>
<div id="overlay-frame" style="--gamepad-page-content-max-width: 90vw"><div><div id="overlay-scope">
  <div><div>
    <div data-ac-native-achievement-hero-anchor data-ac-native-achievement-hero-visible><section data-ac-native-achievement-hero="ps2" data-layout="compact"></section></div>
    <div><div style="--grid-area:capsule"></div><div style="--grid-area:title"><h1>Native compact title</h1></div></div>
  </div></div>
  <div id="overlay-list" style="overflow-y:auto;max-height:30px"><div style="height:100px">Native rows</div></div>
</div></div></div></div><pre id="result"></pre><script>
${browserSource.code}
const { observeNativeAchievementHeroHost, readNativeOverlayAchievementLayout, observeNativeAchievementHeroLayout,
  NATIVE_CONSOLE_ACHIEVEMENT_PAGE, attachNativeConsoleAchievementPage } = acHero;
const failures = [], heights = [];
for (const pane of document.querySelectorAll('[data-specimen]')) {
  const id = pane.dataset.specimen;
  const check = (ok, detail) => { if (!ok) failures.push(id + ' ' + detail); };
  const anchor = pane.firstElementChild, stock = anchor.nextElementSibling;
  const disconnectHost = observeNativeAchievementHeroHost(anchor, pane, () => {});
  check(getComputedStyle(stock).display === 'none', 'stock header suppressed');
  check(pane.querySelectorAll('h1:not(.ac-native-hero-title)').length === 1, 'keeps the original Steam node mounted');
  let modes = [];
  const stop = observeNativeAchievementHeroLayout(pane, mode => modes.push(mode));
  // The first value is provisional while Steam mounts. Measure the actual
  // pane via the same resize callback before checking mode transitions.
  window.dispatchEvent(new Event('resize'));
  check(modes.at(-1) === pane.dataset.layoutExpected && modes.length === new Set(modes).size, 'uses expected measured layout');
  check(pane.scrollWidth <= pane.clientWidth + 1, 'no horizontal overflow');
  const hero = anchor.querySelector('section');
  const heroBounds = hero.getBoundingClientRect();
  const recent = hero.querySelector('.ac-native-hero-latest');
  const recentDate = recent?.querySelector('time');
  if (recentDate) {
    const rect = recentDate.getBoundingClientRect(), card = recent.getBoundingClientRect();
    check(rect.width > 0 && rect.left >= card.left && rect.right <= card.right + 0.5
      && rect.bottom <= card.bottom + 0.5 && recentDate.scrollWidth <= recentDate.clientWidth + 1,
      'latest unlock date and time stay inside the card');
  }
  const toolbarBounds = pane.querySelector('nav').getBoundingClientRect();
  check(heroBounds.left === toolbarBounds.left && heroBounds.right === toolbarBounds.right,
    'hero edges match the inherited native toolbar gutter');
  const identity = hero.querySelector('.ac-native-hero-identity > strong');
  if(pane.dataset.specimen.includes('1280×800')) {
    const text = document.createRange();
    text.selectNodeContents(identity);
    check(text.getClientRects().length === 1, 'standard heading stays on one line');
  }
  const bar = hero.querySelector('.ac-native-hero-progress progress');
  check(hero.querySelectorAll('.ac-native-hero-progress progress').length === 1 && bar.value === +pane.dataset.count,
    'one accurate overall bar');
  const locale = id.split('/')[1];
  const percent = value => new Intl.NumberFormat(locale, { style:'percent', maximumFractionDigits:1 }).format(value);
  check(bar.nextElementSibling.textContent === percent(bar.position), 'localized hero percent');
  if (id.startsWith('steam/') || id.startsWith('gog/')) {
    const steam = id.startsWith('steam/');
    const stamp = hero.querySelector('.ac-native-achievement-unlock-time');
    const logo = steam ? hero.querySelector('.ac-steam-hero-symbol') : hero.querySelector('.ac-native-hero-wordmark img');
    check(steam ? getComputedStyle(logo).maskImage !== 'none' : logo.alt === 'GOG' && logo.naturalWidth > 0,
      'provider identity stays visible');
    check(!hero.querySelector('.ac-native-hero-set-trigger'), 'native Steam sets remain in the native list');
    check((stamp !== null) === (bar.value > 0), 'latest earned achievement appears in both layouts');
    if (stamp) {
      const bounds = stamp.getBoundingClientRect();
      const latest = stamp.closest('.ac-native-hero-latest').getBoundingClientRect();
      check(getComputedStyle(stamp.firstElementChild).maskImage !== 'none', 'localized date uses the unlock glyph');
      check(bounds.width > 0 && bounds.right <= latest.right && bounds.bottom <= latest.bottom,
        'regional timestamp fits in the latest unlock panel');
    }
  }
  if (id.startsWith('blades/')) {
    const score = hero.querySelector('.ac-xenia-score-unit');
    const number = score.firstElementChild, symbol = number.nextElementSibling;
    const stamp = hero.querySelector('.ac-native-achievement-unlock-time');
    const center = el => (el.getBoundingClientRect().top + el.getBoundingClientRect().bottom) / 2;
    check(number.textContent === '/ ' + new Intl.NumberFormat(locale).format(1000), 'localized score kept separate from achievement total');
    check(bar.max === 49, 'provider achievement total');
    check(Math.abs(center(number) - center(symbol)) <= 1, 'G symbol vertically centered on total');
    if (id.includes('Narrow native pane')) {
      check(getComputedStyle(hero.querySelector('.ac-native-hero-main')).display === 'block', 'score wraps to its own line in a narrow pane');
    }
    check(getComputedStyle(hero.querySelector('[data-ac-xenia-blade-metal]')).pointerEvents === 'none', 'silver does not take input');
    check(!hero.querySelector('[data-ac-hero-set-summary], .ac-native-hero-set-trigger'), 'flat provider list does not invent sets');
    check((stamp !== null) === (bar.value > 0), 'Blades presents the latest verified unlock in both layouts');
    if (stamp) {
      const bounds = stamp.getBoundingClientRect();
      const latest = stamp.closest('.ac-native-hero-latest').getBoundingClientRect();
      check(getComputedStyle(stamp.firstElementChild).maskImage !== 'none', 'latest Xbox 360 unlock uses its glyph');
      check(bounds.width > 0 && bounds.right <= latest.right && bounds.bottom <= latest.bottom,
        'Xbox 360 localized timestamp fits in the latest unlock strip');
    }
  }
  if (id.startsWith('xbox-network/')) {
    const score = hero.querySelector('[data-ac-xbox-network-hero-score]');
    const stamp = hero.querySelector('.ac-native-achievement-unlock-time');
    check(hero.querySelector('[data-ac-xbox-network-symbol]')?.tagName.toLowerCase() === 'svg'
      && !hero.querySelector('[data-ac-xenia-blade-metal]'), 'Xbox Network keeps its system-agnostic identity');
    check(score.querySelector('strong + span').textContent === '/ ' + new Intl.NumberFormat(locale).format(1000) + ' G'
      && bar.max === 49, 'localized Gamerscore is distinct from the achievement total');
    check(!hero.querySelector('[data-ac-hero-set-summary], .ac-native-hero-set-trigger'), 'Xbox Network does not invent sets');
    check((stamp !== null) === (bar.value > 0), 'Xbox Network presents the latest verified unlock in both layouts');
    if (stamp) {
      const bounds = stamp.getBoundingClientRect();
      const latest = stamp.closest('.ac-native-hero-latest').getBoundingClientRect();
      check(getComputedStyle(stamp.firstElementChild).maskImage !== 'none', 'latest Xbox Network unlock uses its glyph');
      check(bounds.width > 0 && bounds.right <= latest.right && bounds.bottom <= latest.bottom,
        'Xbox Network localized timestamp fits in the latest unlock strip');
    }
  }
  const before = pane.querySelectorAll('.native-row')[1].getBoundingClientRect().bottom;
  if(pane.dataset.specimen.includes('1280×800')) {
    heights.push(Math.round(hero.getBoundingClientRect().height));
    check(before <= pane.getBoundingClientRect().bottom, 'at least two rows visible at the intended scale');
  }
  check(getComputedStyle(hero, '::before').pointerEvents === 'none', 'decorations do not take input');
  check(getComputedStyle(hero, '::before').animationName === 'none', 'static gloss');
  if (id.startsWith('ps1/')) {
    check(getComputedStyle(hero, '::before').backgroundImage.startsWith('radial-gradient'), 'disc lid reflection renders');
    check(hero.querySelector('.ac-native-hero-wordmark img').alt === 'PlayStation', 'original logo identifies the platform');
  }
  if (id.startsWith('ps2/')) {
    const wordmark = hero.querySelector('.ac-native-hero-wordmark img');
    check(wordmark.alt === 'PlayStation 2' && wordmark.complete && wordmark.naturalWidth > 0,
      'PS2 wordmark identifies the platform and decodes');
  }
  const platform = id.split('/')[0];
  if (['ps3', 'ps4', 'ps5'].includes(platform)) {
    const consoleName = 'PlayStation ' + platform.slice(-1);
    const wordmark = hero.querySelector('.ac-native-hero-wordmark img');
    const stamp = hero.querySelector('.ac-native-achievement-unlock-time');
    check(wordmark.alt === consoleName && wordmark.complete && wordmark.naturalWidth > 0,
      'PlayStation wordmark identifies the platform and decodes');
    check(hero.querySelectorAll('.ac-playstation-hero-grades img').length === 4, 'four trophy grades');
    check(hero.querySelector('.ac-native-hero-set-trigger') !== null, 'trophy set disclosure remains available');
    check((stamp !== null) === (bar.value > 0), 'latest trophy is shown whenever a valid unlock is present');
    if (stamp) {
      const bounds = stamp.getBoundingClientRect();
      const latest = stamp.closest('.ac-native-hero-latest').getBoundingClientRect();
      check(getComputedStyle(stamp.firstElementChild).maskImage !== 'none', 'latest trophy uses the unlock glyph');
      check(bounds.width > 0 && bounds.right <= latest.right && bounds.bottom <= latest.bottom,
        'localized timestamp fits in the latest trophy strip');
    }
  }
  if (id.startsWith('nes/')) {
    const wordmark = hero.querySelector('.ac-native-hero-wordmark');
    const art = hero.querySelector('.ac-native-hero-art');
    check(wordmark.querySelector('img').alt === 'Nintendo Entertainment System', 'NES wordmark identifies the platform');
    check(getComputedStyle(wordmark).backgroundColor === 'rgba(0, 0, 0, 0)'
      && getComputedStyle(wordmark.closest('header')).backgroundImage === 'none', 'NES wordmark sits directly on the shell');
    check(Math.abs(wordmark.getBoundingClientRect().left - art.getBoundingClientRect().left) < 1, 'NES wordmark aligns with the game art');
  }
  if (id.startsWith('gba/') || id.startsWith('gamecube/')) {
    const wordmark = hero.querySelector('.ac-native-hero-wordmark img');
    check(wordmark.alt === (id.startsWith('gba/') ? 'Game Boy Advance' : 'GameCube'), 'Nintendo system identity');
    check(wordmark.complete && wordmark.naturalWidth > 0, 'Nintendo SVG decodes');
    const logoBounds = wordmark.getBoundingClientRect();
    check(logoBounds.width >= 84 && logoBounds.height >= 10 && logoBounds.right < identity.getBoundingClientRect().left,
      'Nintendo wordmark fits beside the heading');
    check(getComputedStyle(wordmark).filter === 'none', 'Nintendo source colors');
  }
  if (id.startsWith('snes/')) {
    const wordmark = hero.querySelector('.ac-native-hero-wordmark img');
    check(wordmark.alt === 'Super Nintendo Entertainment System' && wordmark.complete && wordmark.naturalWidth > 0,
      'SNES wordmark identifies the platform and decodes');
  }
  const hasCompactSubsetFixture = ['nes', 'snes', 'ps2'].some(platform => id.startsWith(platform + '/'));
  if (hasCompactSubsetFixture || ['ps1', 'gba', 'gamecube'].some(platform => id.startsWith(platform + '/'))) {
    check(hero.querySelector('.ac-native-hero-set-trigger') !== null, 'shared set disclosure stays available');
    const selectedTotal = pane.dataset.selectedTotal;
    if (selectedTotal) check(bar.max === +selectedTotal, 'progress follows the selected set at Deck and Steam Machine sizes');
    const latestStamp = hero.querySelector('.ac-native-achievement-unlock-time');
    check((latestStamp !== null) === (bar.value > 0), 'latest unlock follows the selected set');
    if (latestStamp) check(getComputedStyle(latestStamp.firstElementChild).maskImage !== 'none',
      'latest unlock uses the localized date stamp and icon');
    if (latestStamp && hasCompactSubsetFixture && pane.dataset.layoutExpected === 'compact') {
      const stampBounds = latestStamp.getBoundingClientRect();
      const latestBounds = latestStamp.closest('.ac-native-hero-latest').getBoundingClientRect();
      check(stampBounds.width > 0 && stampBounds.right <= latestBounds.right && stampBounds.bottom <= latestBounds.bottom,
        'localized timestamp fits in the compact latest unlock strip');
    }
  }
  const sets = hero.querySelectorAll('[data-ac-trophy-set]');
  check(sets.length === (pane.dataset.setsExpanded === 'true' ? 4 : 0), 'bounded or collapsed sets');
  if (sets.length) {
    check(new Set([...sets].map(s => s.getAttribute('aria-label'))).size === sets.length, 'duplicate set names are distinct');
    for (const set of sets) {
      const progress = set.querySelector('progress');
      check(set.textContent.includes(percent(progress.position)) && set.getAttribute('aria-label').includes(percent(progress.position)),
        'set percentage visible and announced');
    }
  }
  const row = pane.querySelector('.native-row');
  row.focus({preventScroll:true});
  pane.scrollTop = 90;
  modes = [modes.at(-1)];
  pane.style.width = '1250px'; pane.style.height = '660px';
  window.dispatchEvent(new Event('resize'));
  check(modes.at(-1) === 'expanded' && modes.length === new Set(modes).size, 'one update per layout change');
  check(document.activeElement === row && pane.scrollTop === 90, 'resize preserves focus and an in-range scroll position');
  stop();
  disconnectHost();
  check(getComputedStyle(stock).display !== 'none', 'stock header restored on cleanup');
}
const libraryBar = document.querySelector('#library-bar');
const libraryFrame = document.querySelector('.library-frame');
const libraryAnchor = libraryFrame.querySelector('[data-ac-native-achievement-hero-anchor]');
const stopLibrary = attachNativeConsoleAchievementPage(libraryAnchor, 'steam');
libraryAnchor.parentElement.setAttribute('data-ac-native-library-achievement-hero-active', '');
for (const offset of [0, 40, 20]) {
  libraryFrame.style.insetBlockStart = offset + 'px';
  window.dispatchEvent(new Event('resize'));
  const gap = libraryAnchor.firstElementChild.getBoundingClientRect().top - libraryBar.getBoundingClientRect().bottom;
  if (gap < 8 || gap >= 14) failures.push('library hero gap with native frame offset ' + offset + ': ' + gap);
}
const libraryPane = libraryAnchor.parentElement;
if (getComputedStyle(libraryPane).paddingBlockEnd !== '60px') failures.push('library retains native bottom scroll clearance');
libraryAnchor.removeAttribute('data-ac-native-achievement-hero-visible');
libraryPane.removeAttribute('data-ac-native-library-achievement-hero-active');
if (getComputedStyle(libraryPane).paddingBlockStart !== '60px') failures.push('native header fallback retains Steam padding');
stopLibrary();
if (getComputedStyle(libraryFrame).paddingBlockStart !== '60px'
  || libraryFrame.style.getPropertyValue('--ac-console-library-header-clearance') !== '') {
  failures.push('library restores stock padding on cleanup');
}
const anchor = document.querySelector('#overlay-scope [data-ac-native-achievement-hero-anchor]');
const overlayLayout = readNativeOverlayAchievementLayout(anchor);
if (overlayLayout?.scope.id !== 'overlay-scope' || overlayLayout?.pane.id !== 'overlay-list') failures.push('overlay resolves the sibling scroll pane');
const stopOverlay = attachNativeConsoleAchievementPage(anchor, 'ps2', overlayLayout?.scope);
const stopHost = observeNativeAchievementHeroHost(anchor, overlayLayout.pane, () => {}, 'overlay');
if (getComputedStyle(anchor.nextElementSibling).display !== 'none') failures.push('compact overlay header is replaced');
if (parseFloat(getComputedStyle(anchor.firstElementChild).marginInlineStart) <= 0) failures.push('compact overlay retains its own hero gutter');
if (getComputedStyle(overlayLayout.scope).backgroundImage === 'none') failures.push('overlay paints the shared shell');
if (getComputedStyle(document.querySelector('#overlay-frame'), '::after').content !== 'none') failures.push('overlay frame retains native backdrop');
stopHost();
stopOverlay();
if (getComputedStyle(anchor.nextElementSibling).display === 'none' || overlayLayout.scope.hasAttribute(NATIVE_CONSOLE_ACHIEVEMENT_PAGE)) {
  failures.push('overlay restores its header and theme scope on cleanup');
}
document.querySelector('#result').textContent = JSON.stringify({ failures, heights });
</script>`;
const fixture = resolve(output, "matrix.html");
writeFileSync(fixture, html);
const browser = process.env["AC_LAYOUT_BROWSER"] ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
for (const reduced of [false, true]) {
  const result = spawnSync(browser, ["--headless", "--disable-gpu", "--no-first-run",
    `--user-data-dir=${mkdtempSync(resolve(output, "profile-"))}`, ...(reduced ? ["--force-prefers-reduced-motion"] : []),
    "--dump-dom", "--window-size=1280,800", pathToFileURL(fixture).href],
  { encoding: "utf8", timeout: 45000, maxBuffer: 16 * 1024 * 1024 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  const payload = result.stdout.match(/<pre id="result">(.*?)<\/pre>/su)?.[1];
  assert.ok(payload, "Chromium did not return the hero layout results");
  const { failures, heights } = JSON.parse(payload);
  assert.deepEqual(failures, []);
  console.log(`${specimens.length} console layout fixtures passed, reduced motion ${reduced ? "on" : "off"}. Handheld hero heights: ${heights.join(", ")} CSS px.`);
}
