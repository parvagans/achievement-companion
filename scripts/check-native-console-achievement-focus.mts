import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createNativeAchievementRarityCss, NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS } from "../src/platform/decky/decky-native-achievement-rarity";
import { NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS } from "../src/platform/decky/decky-native-console-achievement-focus";
import { NATIVE_CONSOLE_FOCUSED_ROW, NATIVE_CONSOLE_HIDDEN_RING } from "../src/platform/decky/decky-native-console-achievement-markers";
import { NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS } from "../src/platform/decky/decky-native-playstation-list-style";
import { NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS } from "../src/platform/decky/decky-native-achievement-hero";
import { NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_RA_FILTER_FOCUS_CSS, raAchievementControls } from "../src/platform/decky/decky-native-ra-achievement-controls";
import { loadLocalComponent } from "../tests/helpers/render-decky-component";

const { exports: { NATIVE_ACHIEVEMENT_HERO_SET_CSS } } = loadLocalComponent(
  "src/platform/decky/decky-native-achievement-hero-sets.tsx", { "@decky/ui": {}, "./decky-native-achievement-jump": {} },
);

const { exports: { NATIVE_NINTENDO_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-nintendo-achievements.tsx", {
    "./assets/achievement-badge/wii.svg": "wii.svg",
    "./assets/achievement-badge/game-boy-color.svg": "game-boy-color.svg",
    "./assets/achievement-badge/game-boy-advance.svg": "game-boy-advance.svg",
    "./assets/achievement-badge/nintendo-gamecube.svg": "nintendo-gamecube.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-hero-sets": {}, "./decky-native-ra-achievement-hero": {},
    "./decky-native-ra-set-progress-hero": {}, "./decky-native-achievement-mastery-foil": {},
  },
);
const { exports: { NATIVE_PS1_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-ps1-achievements.tsx", {
    "./assets/achievement-badge/playstation.svg": "playstation.svg",
    "./assets/achievement-badge/ps1-controller.svg": "ps1-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-hero-sets": {},
    "./decky-native-ra-set-progress-hero": {},
    "./decky-native-achievement-mastery-foil": {},
  },
);

assert.doesNotMatch(NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS + NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS
  + NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS + NATIVE_ACHIEVEMENT_HERO_SET_CSS
  + NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS + NATIVE_RA_FILTER_FOCUS_CSS, /:has\(/u);
const { exports: { NATIVE_SNES_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-snes-achievements.tsx", {
    "./assets/achievement-badge/super-nintendo.svg": "super-nintendo.svg",
    "./assets/achievement-badge/snes-controller.svg": "snes-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-hero-sets": {},
    "./decky-native-ra-set-progress-hero": {},
    "./decky-native-achievement-mastery-foil": {},
  },
);
const { exports: { NATIVE_NES_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-nes-achievements.tsx", {
    "./assets/achievement-badge/nintendo-entertainment-system.svg": "nintendo-entertainment-system.svg",
    "./assets/achievement-badge/nes-controller.svg": "nes-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-hero-sets": {},
    "./decky-native-ra-set-progress-hero": {},
    "./decky-native-achievement-mastery-foil": {},
  },
);
const { exports: { NATIVE_PS2_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-ps2-achievements.tsx", {
    "./assets/achievement-badge/ps2.svg": "ps2.svg",
    "./assets/achievement-badge/ps2-controller.svg": "ps2-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-hero-sets": {},
    "./decky-native-ra-set-progress-hero": {},
    "./decky-native-achievement-mastery-foil": {},
  },
);
let playstationCss = "";
const { exports: { PlayStationTrophyBanner } } = loadLocalComponent(
  "src/platform/decky/decky-native-playstation-trophy-banner.tsx", {
    "./assets/achievement-badge/ps3.svg": "ps3.svg",
    "./assets/achievement-badge/ps3-controller.svg": "ps3-controller.svg",
    "./assets/achievement-badge/ps4.svg": "ps4.svg",
    "./assets/achievement-badge/ps4-controller.svg": "ps4-controller.svg",
    "./assets/achievement-badge/ps5.svg": "ps5.svg",
    "./assets/achievement-badge/ps5-controller.svg": "ps5-controller.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": {},
    "./decky-native-achievement-hero-sets": {},
    "./decky-native-achievement-hero": { AttachedNativeAchievementHero: ({ style }: { style: string }) => {
      playstationCss = style;
      return null;
    } },
  },
);
renderToStaticMarkup(createElement(PlayStationTrophyBanner, { platform: "ps3", projection: {} }));
const { exports: { NATIVE_XBOX_NETWORK_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/providers/xbox-network/achievements-style.tsx", {
    "@decky/ui": {},
    "../../assets/achievement-badge/xbox-network-controller.svg": "xbox-network-controller.svg",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": {},
  },
);
const { exports: { NATIVE_XENIA_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/providers/xenia/achievements-style.tsx", {
    "../../assets/achievement-badge/xbox-360-gamerscore-logo.png": "xbox-360-gamerscore-logo.png",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": {},
  },
);

const { exports: { NATIVE_STEAM_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/decky-native-steam-achievement-theme.tsx", {
    "./assets/globe.svg": "globe.svg",
    "./assets/steam.svg": "steam.svg",
    "./assets/unlocked-lock.svg": "unlocked-lock.svg",
    "./decky-native-achievement-dates": {},
  },
);
const { exports: { NATIVE_GOG_HERO_STYLE } } = loadLocalComponent(
  "src/platform/decky/providers/gog/achievements-style.tsx", {
    "@decky/ui": {},
    "../../assets/achievement-badge/gog.svg": "gog.svg",
    "../../assets/unlocked-lock.svg": "unlocked-lock.svg",
    "../../decky-native-achievement-dates": {},
  },
);

// Check the shipped CSS in Chromium. Steam's input and virtualizer are tested on-device.
const output = resolve(".tmp/native-console-achievement-focus");
mkdirSync(output, { recursive: true });
const fixture = resolve(output, "focus.html");
const rarityCss = createNativeAchievementRarityCss({
  ShowGlobalProgress: "show-global", GlobalProgressSection: "native-global-section",
  GlobalProgressIcon: "native-global-icon", GlobalProgressText: "native-global-text", Rare: "native-rare",
});
assert.equal(createNativeAchievementRarityCss({ ShowGlobalProgress: "show-global" }), "");
const nativeRarity = (rate: string, rare = false) => `<div class="native-global-section${rare ? " native-rare" : ""}">
  <div class="native-global-icon"><svg viewBox="0 0 16 16"></svg></div>
  <span class="native-global-text" title="Fixture tooltip">${rate}</span>
</div>`;
const rows = `
  <div data-tableindex="0" tabindex="0" data-ac-xbox-network-row="earned">Completed Act 1 on Casual
    <span data-ac-xbox-network-score-badge data-ac-xenia-score-badge>10 G</span> <time>Nov 29</time>${nativeRarity("6,6%", true)}</div>
  <div data-tableindex="1" tabindex="0"><button aria-label="Pin achievement" aria-pressed="true">Pin</button>
    An unusually long locked achievement whose description wraps onto more than one line.
    <img alt="Grayscale locked trophy" style="filter:grayscale(1)"> ${nativeRarity("100,0 %")}
  </div>
  <div data-tableindex="2" tabindex="0">Hidden trophy</div>
  <button id="filter">All Achievements</button>
`;
writeFileSync(fixture, `<!doctype html><meta charset="utf-8"><style>
body { background:#151922; color:#e4ebf3; font:16px sans-serif; }
main { width:540px; }
:root { --color-greyneutral-4:#171d25; --color-greyneutral-6:#232a33; }
.steam-achievement-group { background:var(--background); }
.steam-pinned-row { background-color:var(--color-greyneutral-4); }
.steam-pinned-row.is-dragging { background-color:var(--color-greyneutral-6); }
[data-tableindex] { padding:8px; min-height:32px; border-block-end:1px solid #444; }
[data-tableindex].gpfocus { outline:2px solid white; }
[data-fixture-progress] { width:100px; height:8px; position:relative; }
[data-fixture-progress]::after { content:''; position:absolute; width:calc(var(--percent) * 100%); height:100%; }
[data-ac-playstation-achievement-set] svg { width:12px; color:#8b929a; }
${NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS}
.native-global-section { display:none; }
.show-global .native-global-section, .modern-global-section { display:flex; }
.modern-global-section { width:max-content; }
.modern-global-section > * { max-width:0; overflow:hidden; }
.show-global .modern-global-section > * { max-width:7em; }
.native-global-icon > svg { width:16px; height:16px; }
.native-global-text { color:inherit; }
${rarityCss}
${NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS}
${NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS}
${NATIVE_NINTENDO_HERO_STYLE}
${NATIVE_PS1_HERO_STYLE}
${NATIVE_SNES_HERO_STYLE}
${NATIVE_NES_HERO_STYLE}
${NATIVE_PS2_HERO_STYLE}
${playstationCss}
${NATIVE_XBOX_NETWORK_HERO_STYLE}
${NATIVE_XENIA_HERO_STYLE}
${NATIVE_STEAM_HERO_STYLE}
${NATIVE_GOG_HERO_STYLE}
${NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS}
${NATIVE_RA_FILTER_FOCUS_CSS}
/* Steam's native wrapped Flex regions in the toolbar fixture. */
[${raAchievementControls.toolbar}], [${raAchievementControls.switches}], [${raAchievementControls.filters}] {
  display: flex; flex-wrap: wrap;
}
</style><div id="GamepadUI_Full_Root"><main>${rows}
<div data-index="3"><div class="steam-achievement-group" style="--background: var(--color-greyneutral-4)"><span>Steam group heading</span></div></div>
<div data-index="4"><div class="steam-pinned-row" data-rbd-draggable-id="pin"><div data-tableindex="3" tabindex="0">Pinned row</div></div></div>
<div class="steam-achievement-group" style="--background: var(--color-greyneutral-4)" id="other-stock">Other Steam surface</div>
<div data-ac-playstation-empty-section>Empty native section fixture</div>
<div data-ac-playstation-achievement-set="collapsed" tabindex="0">
  <span><svg><path fill="currentColor" d="M0 0H10V10H0Z"/></svg></span>
  <div>Native set header fixture <div data-fixture-progress style="--percent: 0.425;"></div></div>
  <span><svg><path fill="currentColor" d="M0 0H10V10H0Z"/></svg></span>
</div>
<div ${raAchievementControls.toolbar}>
  <div ${raAchievementControls.switches}>
    <div>Show Global Stats <div id="toolbar-toggle" role="switch" aria-checked="true"><i></i><i></i></div></div>
  </div>
  <div ${raAchievementControls.filters}><div role="combobox" tabindex="0">All Sets (3)</div></div>
  <div ${raAchievementControls.search}><div><input type="text" placeholder="Search"></div></div>
</div>
</main><div id="portal-ring"></div>
<div role="listbox" id="ported-options">
  <div role="option" aria-selected="true">Base Game</div>
  <div role="option" aria-selected="false" data-focused="true">Bonus Challenges</div>
</div></div><div id="modern-theme" data-ac-console-achievement-page="n64" data-ac-native-global-stats-disabled>
  <div data-tableindex="0">
    <div class="modern-global-section" data-ac-native-rarity="rare">
      <div data-ac-native-rarity-icon><svg viewBox="0 0 16 16"></svg></div>
      <span data-ac-native-rarity-text>6,6%</span>
    </div>
  </div>
</div><pre id="result"></pre><script>
const page = document.querySelector('main');
const [earned, locked, hidden] = page.querySelectorAll('[data-tableindex]');
const pin = locked.querySelector('button');
const filter = document.getElementById('filter');
const portalRing = document.getElementById('portal-ring');
const emptySection = page.querySelector('[data-ac-playstation-empty-section]');
const setHeader = page.querySelector('[data-ac-playstation-achievement-set]');
const setProgress = setHeader.querySelector('[data-fixture-progress]');
const [setIcon, chevron] = setHeader.querySelectorAll('svg');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const geometry = row => JSON.stringify(row.getBoundingClientRect());
const paint = row => getComputedStyle(row).backgroundImage;
const reflection = row => getComputedStyle(row, '::after');
const surfaces = new Set();
const setSurfaces = new Set();
const setFills = new Set();
const failures = [];
const check = (condition, name) => { if (!condition) failures.push(name); };
const modernPane = document.querySelector('#modern-theme');
const modernBadge = modernPane.querySelector('[data-ac-native-rarity]');
const statsDisabled = 'data-ac-native-global-stats-disabled';
const rarityIsHidden = badge => getComputedStyle(badge).display === 'none' && badge.getBoundingClientRect().width === 0;
check(rarityIsHidden(modernBadge), 'modern rarity has no badge shell when stats are off');
modernPane.removeAttribute('data-ac-native-global-stats-disabled');
modernPane.classList.add('show-global');
check(getComputedStyle(modernBadge).display === 'flex' && getComputedStyle(modernBadge).backgroundImage !== 'none',
  'modern rarity uses theme paint with Steam stats on');
check(getComputedStyle(modernBadge.querySelector('[data-ac-native-rarity-text]')).color === 'rgb(255, 226, 165)',
  'modern rare percentage treatment');
modernPane.setAttribute(statsDisabled, '');
check(rarityIsHidden(modernBadge) && getComputedStyle(modernBadge.querySelector('svg')).display === 'none',
  'modern rarity hides immediately while Steam is still showing its percentage');
modernPane.removeAttribute(statsDisabled);
check(modernBadge.getBoundingClientRect().width > 0, 'modern rarity returns after turning stats back on');
modernPane.removeAttribute('data-ac-console-achievement-page');
check(getComputedStyle(modernBadge).backgroundImage === 'none', 'modern rarity leaves Steam theme opt-out alone');
const stockIcon = getComputedStyle(setIcon).color;
const stockGroup = page.querySelector('[data-index="3"] > div');
const pinnedGroup = page.querySelector('.steam-pinned-row');
const unrelated = document.querySelector('#other-stock');
const color = node => getComputedStyle(node).backgroundColor;
const stockBackground = color(stockGroup);
const transparent = 'rgba(0, 0, 0, 0)';
const badge = earned.querySelector('.native-global-section');
const icon = badge.querySelector('.native-global-icon');
const percentage = badge.querySelector('.native-global-text');
const commonBadge = locked.querySelector('.native-global-section');
const raritySurfaces = new Set();
const rarityGlyphs = new Set();
for (const theme of ['blades', 'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'n64', 'nes', 'snes', 'gba', 'gamecube', 'xbox-network', 'gog']) {
  page.dataset.acConsoleAchievementPage = theme;
  for (const surface of ['compact', 'expanded']) {
    page.dataset.acNativeAchievementLayout = surface;
    page.toggleAttribute('data-ac-console-achievement-overlay', surface === 'compact');
    page.classList.add('show-global');
    const glyph = getComputedStyle(icon, '::before');
    const style = getComputedStyle(badge);
    raritySurfaces.add(style.backgroundImage);
    rarityGlyphs.add(glyph.maskImage === 'none' ? glyph.backgroundImage : glyph.maskImage);
    check(style.backgroundImage !== 'none' && style.display === 'grid', theme + ': visible themed rarity in ' + surface);
    check((glyph.backgroundImage !== 'none' || glyph.maskImage !== 'none') && glyph.animationName === 'none',
      theme + ': static original rarity symbol');
    if (theme === 'ps1') check(glyph.clipPath === 'none' && glyph.maskImage.includes('ps1-controller.svg'),
      'PS1: original controller rarity symbol');
    check(glyph.maskImage.includes('ps3-controller.svg') === (theme === 'ps3'), theme + ': PS3 controller mask isolation');
    check(glyph.maskImage.includes('ps4-controller.svg') === (theme === 'ps4'), theme + ': PS4 controller mask isolation');
    check(glyph.maskImage.includes('ps5-controller.svg') === (theme === 'ps5'), theme + ': PS5 controller mask isolation');
    check(glyph.maskImage.includes('xbox-network-controller.svg') === (theme === 'xbox-network'),
      theme + ': Xbox Network controller mask is separate from local Xenia and other providers');
    if (theme === 'ps5') check(glyph.backgroundImage === 'none', 'PS5 uses the DualSense silhouette as its sole rarity mark');
    if (['ps3', 'ps4', 'ps5'].includes(theme)) check(glyph.backgroundColor === getComputedStyle(badge).color && glyph.clipPath === 'none',
      theme + ': controller preserves the rarity color');
    if (theme === 'xbox-network') check(glyph.backgroundImage === 'none' && glyph.clipPath === 'none'
      && glyph.backgroundColor === getComputedStyle(badge).color, 'Xbox Network controller shape preserves the rarity color');
    check(glyph.pointerEvents === 'none' && getComputedStyle(icon.querySelector('svg')).display === 'none',
      theme + ': original mark and no input interception');
    const badgeBox = badge.getBoundingClientRect();
    const longBox = commonBadge.getBoundingClientRect();
    const longText = commonBadge.querySelector('.native-global-text');
    check(badgeBox.width === longBox.width && badgeBox.height === longBox.height, theme + ': symmetrical rarity bounds');
    check(longText.getBoundingClientRect().right <= longBox.right, theme + ': widest global percentage fits');
    check(getComputedStyle(longText).textAlign === 'end', theme + ': right aligned figures');
    const gold = ({ blades: 'rgb(255, 218, 120)', ps3: 'rgb(255, 223, 145)',
      gba: 'rgb(255, 218, 124)', gamecube: 'rgb(255, 218, 124)' })[theme] ?? 'rgb(255, 226, 165)';
    check(getComputedStyle(percentage).color === gold
      && getComputedStyle(commonBadge).color !== gold, theme + ': rare treatment only on the rare row');
    check(percentage.textContent === '6,6%' && percentage.title === 'Fixture tooltip', theme + ': source percentage and tooltip');
    const hiddenBadge = hidden.querySelector('.native-global-section');
    check(hiddenBadge === null, theme + ': row without rates remains clear');
    page.setAttribute(statsDisabled, '');
    check(rarityIsHidden(badge) && rarityIsHidden(commonBadge) && earned.querySelector('time').getBoundingClientRect().width > 0,
      theme + ': stats switch hides both rates immediately while Steam is still showing them');
    page.removeAttribute(statsDisabled);
    check(getComputedStyle(badge).display === 'grid', theme + ': stats on restores themed rarity');
    page.classList.remove('show-global');
    check(getComputedStyle(badge).backgroundImage === 'none' && getComputedStyle(badge).display === 'none', theme + ': global stats off');
  }
}
check(raritySurfaces.size === 13 && rarityGlyphs.size === 13, 'thirteen distinct rarity surfaces and marks');
delete page.dataset.acConsoleAchievementPage;
delete page.dataset.acNativeAchievementLayout;
page.removeAttribute('data-ac-console-achievement-overlay');
page.classList.add('show-global');
check(getComputedStyle(badge).backgroundImage === 'none' && getComputedStyle(icon.querySelector('svg')).display !== 'none',
  'turning theme off restores native rarity');
page.classList.remove('show-global');
for (const theme of ['blades', 'ps1', 'ps2', 'ps3', 'ps4', 'ps5', 'n64', 'nes', 'snes', 'gba', 'gamecube']) {
  const hasSetStyle = theme !== 'blades';
  const markFocus = row => {
    for (const candidate of [earned,locked,hidden]) candidate.toggleAttribute('${NATIVE_CONSOLE_FOCUSED_ROW}', candidate===row);
    portalRing.toggleAttribute('${NATIVE_CONSOLE_HIDDEN_RING}', !!row);
  };
  page.dataset.acConsoleAchievementPage = theme;
  check(color(stockGroup) === (theme === 'blades' ? transparent : stockBackground) && color(pinnedGroup) === stockBackground,
    theme + ': library list uses its intended group background and keeps the pinned background');
  page.setAttribute('data-ac-console-achievement-overlay', '');
  const expectedOverlay = transparent;
  check(color(stockGroup) === expectedOverlay && color(pinnedGroup) === expectedOverlay, theme + ': overlay row backdrop');
  check(color(unrelated) === stockBackground, theme + ': unrelated Steam color');
  pinnedGroup.classList.add('is-dragging');
  check(color(pinnedGroup) === 'rgb(35, 42, 51)', theme + ': native drag feedback');
  pinnedGroup.classList.remove('is-dragging');
  const before = [earned, locked, hidden].map(geometry);
  const unfocused = [paint(earned), paint(locked)];
  earned.classList.add('gpfocus');
  locked.focus();
  markFocus(earned);
  check(getComputedStyle(portalRing).visibility === 'hidden', theme + ': portal ring ownership');
  check(getComputedStyle(emptySection).visibility === 'hidden', theme + ': empty section isolation');
  check((paint(setHeader) !== 'none') === hasSetStyle, theme + ': set header isolation');
  if (hasSetStyle) {
    setSurfaces.add(paint(setHeader));
    setFills.add(reflection(setProgress).backgroundImage);
    check(getComputedStyle(setIcon).color === getComputedStyle(chevron).color
      && getComputedStyle(setIcon).color !== stockIcon, theme + ': cool silver glyphs');
    const collapsedBorder = getComputedStyle(setHeader).borderColor;
    setHeader.dataset.acPlaystationAchievementSet = 'expanded';
    check(getComputedStyle(setHeader).borderColor !== collapsedBorder, theme + ': expanded set edge');
    setHeader.dataset.acPlaystationAchievementSet = 'collapsed';
    for (const [fraction, expected] of [[0, 0], [.425, 42.5], [1, 100]]) {
      setProgress.style.setProperty('--percent', fraction);
      check(Math.abs(parseFloat(reflection(setProgress).width) - expected) < .02, theme + ': set width ' + fraction);
    }
  }
  check((getComputedStyle(earned, '::before').maskImage !== 'none') === (theme === 'ps2'), theme + ': crystal mask isolation');
  if (theme === 'n64') {
    check(getComputedStyle(earned, '::before').clipPath.startsWith('polygon('), 'N64: original gold corner accents');
    check(getComputedStyle(earned).boxShadow.includes('rgb(169, 212, 255)') &&
      getComputedStyle(earned).boxShadow.split('inset').length === 4, 'N64: original beveled focus edge');
  }
  if (theme === 'blades') {
    const score = earned.querySelector('[data-ac-xenia-score-badge]');
    check(score.textContent === '10 G' && getComputedStyle(score).borderColor.startsWith('rgba(228, 236, 220,'),
      'Blades uses its dedicated focused Gamerscore treatment');
    check(!getComputedStyle(icon, '::before').maskImage.includes('xbox-network-controller.svg'),
      'Blades does not use the Xbox Network controller glyph');
  }
  check((getComputedStyle(earned, '::before').backgroundColor === 'rgb(255, 103, 109)') === (theme === 'snes'), theme + ': power light isolation');
  check((getComputedStyle(earned, '::before').backgroundColor === 'rgb(255, 66, 69)') === (theme === 'nes'), theme + ': NES power light isolation');
  check(getComputedStyle(earned, '::before').backgroundImage.includes('rgb(255, 104, 104)') === (theme === 'ps1'), theme + ': memory-card contacts isolation');
  surfaces.add(paint(earned));
  check(paint(earned) !== 'none' && paint(earned) !== unfocused[0] && paint(locked) === unfocused[1], theme + ': controller wins over DOM focus');
  check(reflection(earned).animationName === 'none', theme + ': static focus reflection');
  check(reflection(earned).pointerEvents === 'none' && reflection(earned).zIndex === '-1', theme + ': reflection layer');
  check(getComputedStyle(earned).outlineStyle === 'none', theme + ': console edge replaces native row outline');
  const edge = getComputedStyle(earned).boxShadow;
  check((edge.match(/inset/g) || []).length === edge.split('rgb').length - 1,
    theme + ': focus paint stays inside the row');
  check(getComputedStyle(earned).zIndex === '1' && getComputedStyle(locked).zIndex === 'auto',
    theme + ': focused frame paints above the next row');
  check(parseFloat(getComputedStyle(earned).scrollMarginBlockEnd) > 0,
    theme + ': focused frame has clearance at the bottom of the scroll area');
  earned.classList.remove('gpfocus');
  markFocus(locked);
  check(paint(locked) !== 'none' && paint(locked) !== unfocused[1] && paint(earned) === unfocused[0], theme + ': keyboard/pointer focus fallback');
  check(pin.getAttribute('aria-pressed') === 'true' && getComputedStyle(locked.querySelector('img')).filter === 'grayscale(1)', theme + ': pin and locked art');
  const pinBox = pin.getBoundingClientRect();
  check(document.elementFromPoint(pinBox.x + 5, pinBox.y + 5) === pin, theme + ': pointer reaches pin');
  filter.focus();
  markFocus(null);
  check(getComputedStyle(portalRing).visibility === 'visible', theme + ': native ring restored on non-row focus');
  hidden.classList.add('gpfocus');
  markFocus(hidden);
  check(paint(hidden) !== 'none' && paint(filter) === 'none', theme + ': hidden row and filter isolation');
  check(before.every((box, index) => box === geometry([earned, locked, hidden][index])), theme + ': stable row bounds');
  delete page.dataset.acConsoleAchievementPage;
  markFocus(null);
  check(color(stockGroup) === stockBackground && color(pinnedGroup) === stockBackground, theme + ': stock overlay background restored');
  page.removeAttribute('data-ac-console-achievement-overlay');
  check(paint(setHeader) === 'none' && reflection(setProgress).backgroundImage === 'none', theme + ': native sets restored');
  check(getComputedStyle(emptySection).visibility === 'visible' && getComputedStyle(portalRing).visibility === 'visible', theme + ': original display restored');
  check(paint(hidden) === 'none' && getComputedStyle(hidden).outlineStyle === 'solid', theme + ': native focus restored');
  hidden.classList.remove('gpfocus');
}
check(surfaces.size === 11, 'eleven distinct painted surfaces');
check(setSurfaces.size === 10 && setFills.size === 10 && !setFills.has('none'), 'distinct set surfaces and progress');
page.dataset.acConsoleAchievementPage = 'xbox-network';
const networkRowBounds = geometry(earned);
earned.classList.add('gpfocus');
earned.setAttribute('${NATIVE_CONSOLE_FOCUSED_ROW}', '');
check(paint(earned) !== 'none' && getComputedStyle(earned).boxShadow === 'rgb(167, 255, 174) 0px 0px 0px 2px inset, rgb(83, 237, 127) 5px 0px 0px 0px inset',
  'Xbox Network applies its own controller row edge');
const networkScore = earned.querySelector('[data-ac-xbox-network-score-badge]');
check(networkScore.textContent === '10 G' && getComputedStyle(networkScore).backgroundColor === 'rgb(11, 56, 35)',
  'Xbox Network Gamerscore remains a separate earned row badge');
check(geometry(earned) === networkRowBounds, 'Xbox Network controller focus preserves row geometry');
earned.classList.remove('gpfocus');
earned.removeAttribute('${NATIVE_CONSOLE_FOCUSED_ROW}');
page.classList.add('show-global');
for (const theme of ['nes', 'snes', 'ps2']) {
  page.dataset.acConsoleAchievementPage = theme;
  const glyph = getComputedStyle(icon, '::before');
  check(glyph.maskImage.includes(theme + '-controller.svg') && glyph.clipPath === 'none',
    theme + ': controller SVG supplies the rarity glyph silhouette');
}
page.classList.remove('show-global');
const toolbarToggle = page.querySelector('#toolbar-toggle');
const toolbarFilter = page.querySelector('[role="combobox"]');
const toolbarSearch = page.querySelector('input[type="text"]');
const [selectedOption, focusedOption] = document.querySelectorAll('#ported-options [role="option"]');
for (const [theme, enabledSwitch, searchWell, portalFocus] of [
  ['n64', 'rgb(120, 201, 137)', 'rgb(25, 27, 29)', 'rgb(141, 186, 255)'],
  ['gamecube', 'rgb(157, 246, 220)', 'rgb(16, 15, 38)', 'rgb(248, 239, 255)'],
  ['gba', 'rgb(202, 255, 135)', 'rgb(27, 43, 44)', 'rgb(226, 255, 173)'],
  ['ps1', 'rgb(149, 247, 187)', 'rgb(10, 18, 52)', 'rgb(255, 245, 165)'],
  ['snes', 'rgb(223, 204, 255)', 'rgb(42, 37, 51)', 'rgb(255, 243, 189)'],
  ['nes', 'rgb(255, 112, 96)', 'rgb(37, 34, 38)', 'rgb(255, 241, 217)'],
  ['ps2', 'rgb(162, 232, 255)', 'rgb(12, 13, 25)', 'rgb(225, 251, 255)'],
]) {
  page.dataset.acConsoleAchievementPage = theme;
  toolbarToggle.setAttribute('aria-checked', 'true');
  for (const [layout, width] of [['compact', 540], ['expanded', 1050]]) {
    page.style.width = width + 'px';
    page.dataset.acNativeAchievementLayout = layout;
    check(paint(toolbarToggle.firstElementChild).includes(enabledSwitch), theme + ': enabled switch ' + layout);
    check(paint(toolbarFilter) !== 'none', theme + ': recessed filter trigger ' + layout);
    check(color(toolbarSearch.parentElement) === searchWell, theme + ': recessed search field ' + layout);
    check(toolbarSearch.getBoundingClientRect().right <= page.getBoundingClientRect().right, theme + ': search remains inside pane ' + layout);
  }
  toolbarToggle.setAttribute('aria-checked', 'false');
  check(paint(toolbarToggle.firstElementChild) === 'none', theme + ': off switch has no themed fill');
  for (const option of [selectedOption, focusedOption]) option.setAttribute('${raAchievementControls.option}', theme);
  check(getComputedStyle(focusedOption).borderColor === portalFocus && color(selectedOption) !== color(focusedOption),
    theme + ': portaled dropdown distinguishes controller focus from selection');
  selectedOption.setAttribute('data-focused', 'true');
  focusedOption.removeAttribute('data-focused');
  check(getComputedStyle(selectedOption).borderColor === portalFocus && getComputedStyle(focusedOption).borderColor !== portalFocus
    && selectedOption.getAttribute('aria-selected') === 'true' && focusedOption.getAttribute('aria-selected') === 'false',
    theme + ': portaled dropdown moves the controller focus without changing selection');
  selectedOption.removeAttribute('data-focused');
  focusedOption.setAttribute('data-focused', 'true');
}
for (const [theme, expectedOutline, expectedFill] of [
  ['ps3', 'rgb(237, 252, 255)', 'rgb(21, 70, 116)'],
  ['ps4', 'rgb(240, 251, 255)', 'rgb(0, 86, 185)'],
  ['ps5', 'rgb(255, 255, 255)', 'rgb(32, 71, 129)'],
  ['xbox-network', 'rgb(179, 255, 190)', 'rgb(9, 82, 48)'],
  ['blades', 'rgb(212, 255, 112)', 'rgb(49, 87, 16)'],
  ['steam', 'rgb(166, 226, 252)', 'rgb(36, 61, 80)'],
  ['gog', 'rgb(243, 229, 255)', 'rgb(87, 49, 140)'],
]) {
  page.dataset.acConsoleAchievementPage = theme;
  for (const [layout, width] of [['compact', 540], ['expanded', 1050]]) {
    page.style.width = width + 'px';
    page.dataset.acNativeAchievementLayout = layout;
    for (const control of [toolbarFilter, toolbarSearch, toolbarToggle]) {
      control.classList.add('gpfocus');
      const { outlineColor, outlineWidth, outlineStyle } = getComputedStyle(control);
      check(outlineColor === expectedOutline && outlineStyle === 'solid' && outlineWidth === '1px',
        theme + ': controller focus stays scoped to Steam controls in ' + layout);
      control.classList.remove('gpfocus');
    }
    toolbarFilter.setAttribute('aria-expanded', 'true');
    check(color(toolbarFilter) === expectedFill, theme + ': expanded filter retains the focused fill in ' + layout);
    toolbarFilter.removeAttribute('aria-expanded');
  }
}
delete page.dataset.acConsoleAchievementPage;
check(paint(toolbarFilter) === 'none', 'filters restore native styling when disabled');
for (const option of [selectedOption, focusedOption]) option.setAttribute('${raAchievementControls.option}', 'native');
check(getComputedStyle(focusedOption).outlineStyle === 'solid' && getComputedStyle(selectedOption).outlineStyle === 'none',
  'native portaled dropdown keeps controller focus when themes are disabled');
document.getElementById('result').textContent = JSON.stringify({ reduced, failures });
</script>`);

const browser = process.env["AC_LAYOUT_BROWSER"] ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
for (const reduced of [false, true]) {
  const result = spawnSync(browser, [
    "--headless", "--disable-gpu", "--no-first-run", `--user-data-dir=${output}/profile-${reduced}`,
    ...(reduced ? ["--force-prefers-reduced-motion"] : []),
    "--dump-dom", "--window-size=1280,800", pathToFileURL(fixture).href,
  ], { encoding: "utf8", timeout: 30000 });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  const payload = result.stdout.match(/<pre id="result">(.*?)<\/pre>/s)?.[1];
  assert.ok(payload, "Chromium did not return the focus checks");
  assert.deepEqual(JSON.parse(payload), { reduced, failures: [] });
  console.log(`Eleven console focus styles and thirteen rarity styles passed with reduced motion ${reduced ? "on" : "off"}.`);
}
