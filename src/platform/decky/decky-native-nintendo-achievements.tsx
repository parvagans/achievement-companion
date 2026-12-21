import { useSyncExternalStore, type ReactElement } from "react";
import wiiLogo from "./assets/achievement-badge/wii.svg";
import gbcLogo from "./assets/achievement-badge/game-boy-color.svg";
import gbaLogo from "./assets/achievement-badge/game-boy-advance.svg";
import gameCubeLogo from "./assets/achievement-badge/nintendo-gamecube.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS } from "./decky-native-ra-achievement-controls";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { NativeRaSetProgressHeroContent, type NativeRaSetProgressHeroProps } from "./decky-native-ra-set-progress-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

type NintendoTheme = "gbc" | "gba" | "gamecube" | "wii";
const definitions = {
  wii: { id: "19", names: ["wii", "nintendowii"], label: "wiiStyle" },
  gbc: { id: "6", names: ["gameboycolor", "nintendogameboycolor", "gbc", "gameboycolour"], label: "gbcStyle" },
  gba: { id: "5", names: ["gameboyadvance", "nintendogameboyadvance", "gba"], label: "gbaStyle" },
  gamecube: { id: "16", names: ["gamecube", "nintendogamecube", "gc", "ngc"], label: "gameCubeStyle" },
} as const;
export const wiiAchievementStylePreference = createNativeConsoleStylePreference("ac-wii-native-achievement-style", "wii");
export const gbcAchievementStylePreference = createNativeConsoleStylePreference("ac-gbc-native-achievement-style", "gbc");
export const gbaAchievementStylePreference = createNativeConsoleStylePreference("ac-gba-native-achievement-style", "gba");
export const gameCubeAchievementStylePreference = createNativeConsoleStylePreference("ac-gamecube-native-achievement-style", "gamecube");

function matchesNintendoPlatform(platform: NintendoTheme, { platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  const { id, names } = definitions[platform];
  const aliases: readonly string[] = names;
  return platformId === undefined ? aliases.includes((platformLabel ?? "").toLowerCase().replace(/[^a-z\d]/gu, "")) : platformId === id;
}

export function isNativeWiiAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("wii", projection);
}

export function isNativeGameCubeAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("gamecube", projection);
}

export function isNativeGbcAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("gbc", projection);
}


export function isNativeGbaAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("gba", projection);
}
const logos = {
  wii: { src: wiiLogo, alt: "Wii", width: 282, height: 123 },
  gbc: { src: gbcLogo, alt: "Game Boy Color", width: 258, height: 32 },
  gba: { src: gbaLogo, alt: "Game Boy Advance", width: 402, height: 47 },
  gamecube: { src: gameCubeLogo, alt: "GameCube", width: 3840, height: 866 },
} as const;
const wii = '[data-ac-native-achievement-hero="wii"]';
const gbc = '[data-ac-native-achievement-hero="gbc"]';
const gbcPage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gbc"]`;
const gbcHandheld = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 24">
  <path fill="#ad91ed" stroke="#f1e7ff" d="M1 2Q1 1 3 1H15Q17 1 17 3V19Q17 23 10 23H3Q1 23 1 21Z"/>
  <rect x="3" y="3" width="12" height="10" rx="1" fill="#211935"/>
  <path fill="#98f1d4" d="M5 5H13V11H5Z"/>
  <path stroke="#181329" stroke-width="2" d="M3 17H9M6 14V20"/>
  <circle cx="11.5" cy="18" r="1.4" fill="#251538"/><circle cx="14.5" cy="16" r="1.4" fill="#251538"/>
</svg>`);
const gba = '[data-ac-native-achievement-hero="gba"]';
// Keep the two offset sticks and asymmetric face buttons readable at badge size.
const gameCubePad = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 48">
  <path fill="#bbb4df" d="M8 9V4Q14 0 21 3V9M43 9V3Q51 0 56 5V9"/>
  <path fill="#6755b2" stroke="#ded5ff" stroke-width="2.4" d="M3 16Q6 1 19 5Q32 9 45 5Q58 1 61 16L62 40Q61 49 55 43L46 31Q39 39 33 29H31Q25 39 18 31L9 43Q3 49 2 40Z"/>
  <g fill="#292248"><circle cx="15" cy="16" r="9"/><circle cx="24" cy="27" r="7"/><circle cx="40" cy="27" r="7"/></g>
  <circle cx="15" cy="16" r="6.4" fill="#dddde6"/>
  <path fill="#c6bfd9" d="M22 22H26V25H29V29H26V32H22V29H19V25H22Z"/>
  <circle cx="40" cy="27" r="5.6" fill="#ffcf23"/>
  <circle cx="32" cy="16" r="2" fill="#dedbec"/>
  <circle cx="49" cy="16" r="5.9" fill="#31ef9b" stroke="#173345" stroke-width="1.5"/>
  <circle cx="39" cy="18" r="3.7" fill="#ff5254"/>
  <path stroke="#eeeaf8" stroke-linecap="round" stroke-width="3.6" fill="none" d="M42 9Q45 6 50 7M56 10Q59 13 58 18"/>
</svg>`);
const gameCube = '[data-ac-native-achievement-hero="gamecube"]';
const gbaPage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gba"]`;
const gameCubePage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gamecube"]`;
const gbaSetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";
const gameCubeSetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export const NATIVE_NINTENDO_HERO_STYLE = `
${gbcPage}, ${gbc} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-mastery-icon-opacity: .18;
  --ac-mastery-fallback: linear-gradient(110deg, #25355d, #4a2d68 55%, #225254);
}
${gbcPage} {
  --ac-rarity-accent: #eee6ff;
  --ac-rarity-radius: .32rem;
  --ac-rarity-surface: linear-gradient(#473562, #211936);
  --ac-rarity-reflection: linear-gradient(140deg, #c0aeff2b, transparent 55%);
  --ac-rarity-icon-width: 1rem;
  --ac-rarity-icon-height: 1.28rem;
  --ac-rarity-glyph: url("data:image/svg+xml,${gbcHandheld}") center / contain no-repeat;
}
${gbc} {
  --ac-hero-edge: #b89aef;
  --ac-hero-radius: .85em .85em 1.65em .85em;
  --ac-hero-glass: linear-gradient(134deg, #7855b4, #513781 48%, #472e77);
  --ac-hero-shadow: inset 0 2px #e2d4ff58, inset 0 -3px #24143e9c, 0 3px 8px #0005;
  --ac-hero-reflection: repeating-linear-gradient(124deg, #f8edff09 0 2px, transparent 2px 9px);
  --ac-hero-track: #080e19;
  --ac-hero-fill: linear-gradient(#abffe0, #57e4c0 52%, #31bfae);
  --ac-hero-fill-highlight: inset 0 1px #effff9;
  --ac-hero-soft: #d7d2ef;
  color: #fff;
}
${gbc} .ac-native-hero-wordmark { inline-size: auto; }
${gbc} .ac-native-hero-wordmark img { inline-size: 9.2em; filter: drop-shadow(0 1px 1px #211632); }
${gbc} .ac-native-hero-brand { padding-block-end: 0; border: 0; }
${gbc} .ac-native-hero-count {
  padding: .18em .55em; border-radius: .5em; background: #281c47;
  box-shadow: inset 0 1px 3px #120927, 0 1px #dabfff66; font-variant-numeric: tabular-nums;
}
${gbc} .ac-native-hero-count::before {
  content: ""; display: inline-block; vertical-align: middle; margin-inline-end: .48em;
  width: .56em; height: .56em; border-radius: 50%; background: #ff626f; box-shadow: 0 0 .4em #ff465d;
}
${gbc} .ac-native-hero-body {
  padding: .57em .75em; border: 1px solid #130f24; border-radius: .54em .54em 1.15em .54em;
  background: linear-gradient(155deg, #283044, #161925 68%, #202138);
  box-shadow: inset 0 2px 5px #090915bb, 0 1px #eadfff66;
}
${gbc} .ac-native-hero-art { border-radius: .22em; box-shadow: 0 0 0 2px #080915, 0 0 0 3px #696380; }
${gbc} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${gbc} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #99ffde; font-weight: 700; }
${gbc} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track),
${gbc} .ac-native-hero-progress::after {
  grid-area: 1 / 1; width: 100%; height: .59em; border-radius: .1em;
}
${gbc} .ac-native-hero-progress::after {
  content: ""; pointer-events: none; background: repeating-linear-gradient(90deg, transparent 0 .65em, #11152899 .65em .75em);
}
${gbc} :is(.ac-gbc-hero-mode, .ac-gbc-hero-scope, .ac-gbc-hero-points) { color: #d6dcf6; font-size: .88em; }
${gbc} .ac-gbc-hero-scope { min-width: 0; overflow-wrap: anywhere; color: #98f4e3; }
${gbc} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  background: #39315a; border-color: #9281b9; border-radius: .4em; color: white;
}
${gbc} .ac-native-hero-set[aria-pressed="true"] { border-color: #6cfcd3; background: #234856; }
${gbc} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #523481; outline: 2px solid #ffe568; outline-offset: -2px;
}
${gbc} .ac-native-hero-latest {
  flex: 0 1 32%; min-width: 0; box-sizing: border-box; padding: .36em .55em;
  background: #2f2949ed; border: 1px solid #776799; border-radius: .42em .42em .82em .42em;
}
${gbc} .ac-native-hero-latest-label { color: #c9bcff; }
${gbc} .ac-native-hero-latest-content { min-width: 0; }
${gbc} .ac-native-hero-latest-content img { flex: none; border-radius: .2em; }
${gbc}[data-layout="compact"] { padding: .32em .62em .44em; }
${gbc}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .38em .55em; gap: .6em; }
${gbc}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${gbc}:has(.ac-gbc-mastery-glyph) {
  --ac-hero-edge: #ffdd76;
  --ac-hero-fill: linear-gradient(90deg, #fc80aa, #bc91ff, #78dfff, #89ec9e, #ffdb61);
}
${gba}, ${gbaPage} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-gba-screen: #10282a;
  --ac-gba-screen-edge: #b9cac28f;
  --ac-gba-power-light: #98ff74;
  --ac-gba-focus: #e4ffb2;
  --ac-mastery-icon-opacity: .16;
  --ac-mastery-fallback: linear-gradient(104deg, #213b32, #285247);
  --ac-hero-track: #051312;
  --ac-hero-fill: linear-gradient(180deg, #dfffaa 0 24%, #a6e673 25% 78%, #68b44f 79%);
  --ac-hero-fill-highlight: inset 0 1px #edfcd78a;
  --ac-set-glass: linear-gradient(180deg, #514f87, #27264d 75%);
  --ac-set-edge: #8c94ad8c;
  --ac-set-open-edge: #acd69dc2;
  --ac-set-reflection: #d0dcff47;
  --ac-set-open-reflection: #afd69d;
  --ac-set-symbol: #e2eedf;
}
${gameCube}, ${gameCubePage} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-gamecube-cube-shape: polygon(50% 5%, 91% 27%, 91% 73%, 50% 95%, 9% 73%, 9% 27%);
  --ac-gamecube-cube-fill: conic-gradient(from -60deg,
    color-mix(in srgb, currentColor 74%, #fff) 0deg 119deg,
    color-mix(in srgb, currentColor 68%, #2e2256) 120deg 239deg,
    currentColor 240deg 360deg);
  --ac-hero-track: #090820;
  --ac-hero-fill: linear-gradient(180deg, #e3d4ff74, transparent 46%, #4131813d),
    linear-gradient(90deg, #6556da, #ae8aff 62%, #e1dcff);
  --ac-hero-fill-highlight: inset 0 1px #efe4ffbf;
  --ac-set-glass: linear-gradient(159deg, #52488d, #282452 58%, #161232);
  --ac-set-edge: #9c91c385;
  --ac-set-open-edge: #cbb4f4cf;
  --ac-set-reflection: #ebe0ff4d;
  --ac-set-open-reflection: #bfa7fd;
  --ac-set-symbol: #eee5ff;
}
${gba}, ${gameCube} { color: #fbf8ff; }
${wii}, [data-ac-console-achievement-page="wii"] {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-hero-edge: #a3bcc6;
  --ac-hero-radius: 1.15em;
  --ac-hero-soft: #416072;
  --ac-hero-shadow: inset 0 2px #fff, inset 0 -3px #bed2db, 0 2px 6px #344c5e28;
  --ac-hero-glass: linear-gradient(175deg, #fff, #f8fcfd 55%, #deedf2);
  --ac-hero-reflection: radial-gradient(ellipse at 50% 108%, #68dfff50, transparent 53%);
  --ac-hero-track: #b6c8cf;
  --ac-hero-fill: linear-gradient(#84ebff, #15b9ec 46%, #009cd9 52%, #20bdea);
  --ac-hero-fill-highlight: inset 0 1px #fff9;
  --ac-set-glass: linear-gradient(#fff, #e0eff6);
  --ac-set-edge: #93afba;
  --ac-set-open-edge: #0387bf;
  --ac-set-reflection: #fff;
  --ac-set-open-reflection: #61dafa;
  --ac-set-symbol: #006a92;
}
${wii} { color: #233d4d; }
${wii} .ac-native-hero-wordmark { inline-size: 3.25em; }
${wii} .ac-native-hero-wordmark img { inline-size: 2.85em; filter: brightness(.68); }
${wii} .ac-native-hero-brand { border-bottom-color: #b6d2de; }
${wii} .ac-native-hero-title { color: #233d4d; font-weight: 650; letter-spacing: -.025em; }
${wii} .ac-native-hero-count {
  padding: .14em .75em; border-radius: 2em;
  background: #e6f7fc; color: #00698e; box-shadow: inset 0 0 0 1px #90cfe2;
}
${wii} .ac-native-hero-art { border-radius: .62em; box-shadow: 0 0 0 2px white, 0 1px 5px #507d9366; }
${wii} .ac-native-hero-progress :is(progress, .ac-native-hero-progress-track) {
  border-radius: 1em; height: .58em; box-shadow: inset 0 1px 2px #47657599, 0 1px white;
}
${wii} .ac-native-hero-latest {
  border-radius: .95em; padding: .38em .7em;
  background: linear-gradient(175deg,#fff 20%,#e0f6ff);
  border: 1px solid #86cfe5; box-shadow: inset 0 -2px #bde6f4, 0 2px 3px #32627920;
}
${wii} :is(.ac-native-hero-latest-label,.ac-native-hero-latest time,.ac-native-hero-sets-count) { color: #365869; }
${wii} :is(.ac-native-hero-set-trigger,.ac-native-hero-set,.ac-native-hero-set-page) {
  background: var(--ac-set-glass); border-radius: .8em; border-color: #93afba; color: #214456;
}
${wii} .ac-native-hero-set[aria-pressed="true"] { background: #c4f0ff; border-color: #22a8d1; }
${wii} :is(.ac-native-hero-set-trigger,.ac-native-hero-set,.ac-native-hero-set-page):is(.gpfocus,:focus-visible,[data-focused="true"]) {
  outline: 2px solid #008cc4; outline-offset: -2px; background: #e2fbff;
}
${wii} .ac-wii-mastery-glyph {
  display: block; position: absolute; inset: auto 28% .13em; height: .16em;
  background: #17c5ff; border-radius: 2em; box-shadow: 0 0 .45em #00b4f7;
}
${gba} {
  --ac-gba-meter-segments: repeating-linear-gradient(90deg,
    transparent 0 calc(10% - 1px), #101e17b5 calc(10% - 1px) 10%);
  --ac-hero-edge: #a6a7ef;
  --ac-hero-radius: 1.05em;
  --ac-hero-soft: #d2e6d5;
  --ac-hero-shadow: inset 0 1px #edf2ffab, inset 0 -3px #151535, 0 4px 11px #0e112322;
  --ac-hero-glass: linear-gradient(164deg, #6664b2, #47468c 32%, #28295c 82%, #3d3c7b);
  --ac-hero-reflection:
    radial-gradient(ellipse 59% 55% at 50% 119%, transparent 85%, #08083066 86%, #bbbaff66 88%, transparent 90%),
    radial-gradient(ellipse 66% 56% at 50% -11%, #c4caff23, transparent 90%),
    linear-gradient(180deg, #f4edff0e, transparent 26% 82%, #15172a34);
}
${gameCube} {
  --ac-gamecube-focus: #faf6ff;
  --ac-gamecube-meter-cuts: repeating-linear-gradient(90deg, transparent 0 calc(12.5% - 1px),
    #120e27c9 calc(12.5% - 1px) 12.5%);
  --ac-hero-edge: #bcb0f4;
  --ac-hero-radius: .38em;
  --ac-hero-soft: #ddd6f4;
  --ac-hero-shadow: inset 0 1px #ded7ff91, inset 0 -3px #15132d, 0 5px 13px #0e0a1c9e;
  --ac-hero-glass: linear-gradient(157deg, #5a51a6, #302765 44%, #20194d 78%, #49407f);
  --ac-hero-reflection:
    linear-gradient(30deg, transparent 57%, #ae90ff2b 57.2% 68%, transparent 68.2%),
    linear-gradient(150deg, #f5ebff24, transparent 37%),
    linear-gradient(146deg, transparent 54%, #9a8ad32e 54.2% 66%, transparent 66.2%),
    linear-gradient(28deg, transparent 79%, #100e2d38 79.2% 88%, #c3aeff34 88.2%);
}
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark { inline-size: auto; }
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark img { filter: none; }
${gba} .ac-native-hero-brand { padding-block-end: .2em; border-bottom-color: #b6bfd139; }
${gba} .ac-native-hero-wordmark img { inline-size: 8.2em; }
${gba} .ac-native-hero-count {
  display: inline-flex; align-items: center; gap: .38em;
  padding: .14em .46em; border: 1px solid #8e9da46d; border-radius: .32em;
  background: #171935; color: #edf2e8; box-shadow: inset 0 1px #cdd8dd20;
}
${gba} .ac-native-hero-count::before {
  content: ""; flex: none; inline-size: .38em; block-size: .38em; border-radius: 50%;
  background: var(--ac-gba-power-light); box-shadow: 0 0 .28em #aff48b91;
}
${gba} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .72em; padding: .5em .63em;
  border: 1px solid var(--ac-gba-screen-edge); border-radius: .47em;
  background: repeating-linear-gradient(0deg, #0000000c 0 1px, transparent 1px 3px),
    radial-gradient(ellipse at 48% 112%, #43895061, transparent 74%), var(--ac-gba-screen);
  box-shadow: inset 0 2px 8px #030c12d9, 0 0 0 2px #14152d, 0 1px #c5d0ed3d;
}
${gba} .ac-native-hero-art {
  border: 1px solid #a3baaeb0; border-radius: .23em;
  box-shadow: 0 0 0 1px #172324, 0 2px 5px #0c17159e;
}
${gba} .ac-native-hero-title { color: #f0f8e9; font-weight: 720; text-shadow: 0 1px #111f19; }
${gba} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${gba} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #dbedc9; }
${gba} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%; min-inline-size: 0; block-size: .58em; border-radius: .08em;
  box-shadow: inset 0 1px 3px #0a110c, 0 1px #a5c58a60;
}
${gba} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: .58em; border-radius: .08em;
  background: var(--ac-gba-meter-segments); pointer-events: none;
}
${gba} :is(.ac-gba-hero-mode, .ac-gba-hero-scope, .ac-gba-hero-points) { color: #d2e6d5; font-size: .88em; }
${gba} .ac-gba-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #e5f4d2;
}
${gba} .ac-gba-hero-points { font-variant-numeric: tabular-nums; }
${gba} ${gbaSetControls} {
  border-radius: .33em; border-color: var(--ac-set-edge); background: var(--ac-set-glass);
  box-shadow: inset 0 1px #dce5f935;
}
${gba} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${gba} .ac-native-hero-set[aria-pressed="true"] { background: #354d43; border-color: #a8c99c; }
${gba} ${gbaSetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #296045; outline: 2px solid var(--ac-gba-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f4ffe4, 0 0 6px #cee8af57;
}
${gba} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em; border: 1px solid #aad3b688;
  border-radius: .32em; background: linear-gradient(162deg, #324d4a, #142a2a);
  box-shadow: inset 0 1px #d0dce324;
}
${gba} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #dbe8dd; }
${gba} .ac-native-hero-latest-content { min-width: 0; }
${gba} .ac-native-hero-latest-content img { flex: none; border-radius: .16em; }
${gba}[data-layout="compact"] { padding: .29em .6em .38em; }
${gba}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${gba}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${gba} .ac-gba-mastery-glyph {
  position: absolute; inset: .28em .36em auto auto; pointer-events: none;
  inline-size: .53em; block-size: .22em; border-radius: .08em;
  background: var(--ac-gba-power-light); box-shadow: 0 0 .35em #b8f693aa;
}
${gba}:has(.ac-gba-mastery-glyph) {
  --ac-gba-power-light: #ffe580;
  --ac-hero-edge: #ffe7a4;
  --ac-hero-fill: linear-gradient(180deg, #fff4bd 0 24%, #ffdc72 25% 78%, #ca9135 79%);
}
html ${gbaPage} {
  --ac-rarity-accent: #dbffbf;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(158deg, #353760, #222445 52%, #171935);
  --ac-rarity-reflection: linear-gradient(170deg, #e1ead627, transparent 45%);
  --ac-rare-ink: #ffda7c;
  --ac-rarity-icon-width: 1.36rem;
  --ac-rarity-glyph: currentColor;
  --ac-rarity-icon-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 28'%3E%3Cpath fill-rule='evenodd' d='M9 2Q24 0 39 2Q47 3 47 12Q47 21 39 23Q24 29 9 23Q1 21 1 12Q1 3 9 2ZM13 5H35V20H13ZM4 10H7V7H9V10H12V13H9V16H7V13H4ZM36 14a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M41 10a2 2 0 1 0 4 0a2 2 0 1 0 -4 0'/%3E%3C/svg%3E");
  --ac-row-radius: 8px;
  --ac-row-glass: #263d39;
  --ac-row-surface: linear-gradient(168deg, #365b5e, #1d4940 56%, #173c36);
  --ac-row-edge: inset 0 0 0 2px #deffad, inset 5px 0 #95e876, inset 0 4px 8px -5px #edfbd9;
  --ac-row-reflection: linear-gradient(163deg, #d6e3ff28, transparent 28%, transparent 77%, #b4e1a328);
}
${gameCube} .ac-native-hero-brand { padding-block-end: .24em; border-bottom-color: #b5a7e757; }
${gameCube} .ac-native-hero-wordmark img { inline-size: 7.6em; }
${gameCube} .ac-native-hero-count {
  padding: .16em .5em; border: 1px solid #9a8acd91; border-radius: .24em;
  background: linear-gradient(165deg, #534895, #211d4d); box-shadow: inset 0 1px #dbc4ff2e;
}
${gameCube} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .75em; padding: .53em .64em;
  border: 1px solid #9688d499; border-radius: .34em;
  background: linear-gradient(150deg, #1c193ee8, #100e2adc 78%);
  box-shadow: inset 0 2px 6px #13102490, 0 1px #c5b5f340;
}
${gameCube} .ac-native-hero-art {
  border: 1px solid #b2a1ddd4; border-radius: .24em;
  box-shadow: 0 0 0 1px #19162d, 0 2px 5px #090713a8;
}
${gameCube} .ac-native-hero-title { font-weight: 680; letter-spacing: .012em; text-shadow: 0 1px 3px #09071f; }
${gameCube} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${gameCube} .ac-native-hero-progress > span { grid-area: 1 / 2; }
${gameCube} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%; min-inline-size: 0; block-size: .58em; border-radius: .12em;
  box-shadow: inset 0 1px 3px #090617, 0 1px #cab8ff59;
}
${gameCube} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: .58em; border-radius: .12em;
  background: var(--ac-gamecube-meter-cuts); pointer-events: none;
}
${gameCube} :is(.ac-gamecube-hero-mode, .ac-gamecube-hero-scope, .ac-gamecube-hero-points) {
  color: #ddd6f4; font-size: .88em;
}
${gameCube} .ac-gamecube-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #eee0ff;
}
${gameCube} .ac-gamecube-hero-points { font-variant-numeric: tabular-nums; }
${gameCube} ${gameCubeSetControls} {
  border-radius: .25em; border-color: var(--ac-set-edge); background: var(--ac-set-glass);
  box-shadow: inset 0 1px #e6d7ff32;
}
${gameCube} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${gameCube} .ac-native-hero-set[aria-pressed="true"] { background: #473591; border-color: #c0a8f4; }
${gameCube} ${gameCubeSetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(160deg, #735db6, #413485);
  outline: 2px solid var(--ac-gamecube-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f4edff, 0 0 7px #bbaeef5e;
}
${gameCube} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 31%; padding: .34em .5em;
  border: 1px solid #bba8ff9c; border-radius: .26em;
  background: linear-gradient(152deg, #3d337c, #181536); box-shadow: inset 0 1px #d5c1ff32;
}
${gameCube} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #ded4f1; }
${gameCube} .ac-native-hero-latest-content { min-width: 0; }
${gameCube} .ac-native-hero-latest-content img { flex: none; border-radius: .14em; }
${gameCube}[data-layout="compact"] { padding: .3em .6em .38em; }
${gameCube}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .4em .5em; gap: .58em; }
${gameCube}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${gameCube} .ac-gamecube-mastery-glyph {
  position: absolute; inset: .24em .32em auto auto; pointer-events: none;
  inline-size: .9em; block-size: .9em; color: #ffde83;
  background: var(--ac-gamecube-cube-fill); clip-path: var(--ac-gamecube-cube-shape);
}
${gameCube}:has(.ac-gamecube-mastery-glyph) {
  --ac-hero-edge: #ffe4a3;
  --ac-hero-fill: linear-gradient(105deg, #a685ff, #ebe0ff 47%, #ffd576 95%);
}
html ${gameCubePage} {
  --ac-rarity-accent: #eee1ff;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(157deg, #4d428b, #211d4c 60%, #221844);
  --ac-rarity-reflection: linear-gradient(141deg, #e5d6ff3d, transparent 38%, transparent 75%, #a996e32b 76%);
  --ac-rare-ink: #ffda7c;
  --ac-rarity-icon-width: 1.65rem;
  --ac-rarity-icon-height: 1.3rem;
  --ac-rarity-glyph: url("data:image/svg+xml,${gameCubePad}") center / contain no-repeat;
  --ac-row-radius: 6px;
  --ac-row-glass: #32284d;
  --ac-row-surface: linear-gradient(151deg, #6351ad, #443689 43%, #2d2564 77%, #4f3d96);
  --ac-row-edge: inset 0 0 0 2px #ede6ff, inset 0 3px 7px -3px #f6e8ff;
  --ac-row-reflection: linear-gradient(143deg, #f2e8ff1f, transparent 34%, transparent 72%, #bea8f23b 72.5% 80%, transparent 80.5%);
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_NINTENDO_HERO_STYLE,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeNintendoHeroContent({ platform, ...props }: NativeRaSetProgressHeroProps & NativeAchievementHeroView & {
  readonly platform: NintendoTheme;
}): ReactElement {
  const logo = <img {...logos[platform]} />;
  return <NativeRaSetProgressHeroContent {...props} platform={platform} logo={logo} renderMastery={models => <>
    <NativeAchievementMasteryFoil host={props.host} models={models} />
    <span className={`ac-${platform}-mastery-glyph`} aria-hidden="true" />
  </>} />;
}

export const nativeNintendoAchievementThemes = (["gba", "gamecube", "wii", "gbc"] as const).map(platform => {
  const { id, label } = definitions[platform];
  const preference = { gbc: gbcAchievementStylePreference, wii: wiiAchievementStylePreference, gamecube: gameCubeAchievementStylePreference, gba: gbaAchievementStylePreference }[platform];

  function StyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return renderToggle(t(label), enabled, preference.set);
  }

  function Summary({ surface, ...props }: NativeRaSetProgressHeroProps & { readonly surface?: NativeAchievementHeroSurface }): ReactElement | null {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return enabled ? <AttachedNativeAchievementHero platform={platform} style={style} surface={surface}
      render={view => <NativeNintendoHeroContent {...props} {...view} platform={platform} />} /> : null;
  }

  return {
    id,
    Summary,
    render: (renderToggle: RenderNativeAchievementToggle) => <StyleToggle renderToggle={renderToggle} />,
    matches: (projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">) => matchesNintendoPlatform(platform, projection),
  };
});
