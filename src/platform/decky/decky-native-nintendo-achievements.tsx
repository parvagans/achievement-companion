import { useSyncExternalStore, type ReactElement } from "react";
import wiiLogo from "./assets/achievement-badge/wii.svg";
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

type NintendoTheme = "gba" | "gamecube" | "wii";
const definitions = {
  wii: { id: "19", names: ["wii", "nintendowii"], label: "wiiStyle" },
  gba: { id: "5", names: ["gameboyadvance", "nintendogameboyadvance", "gba"], label: "gbaStyle" },
  gamecube: { id: "16", names: ["gamecube", "nintendogamecube", "gc", "ngc"], label: "gameCubeStyle" },
} as const;
export const wiiAchievementStylePreference = createNativeConsoleStylePreference("ac-wii-native-achievement-style", "wii");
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

export function isNativeGbaAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("gba", projection);
}
const logos = {
  wii: { src: wiiLogo, alt: "Wii", width: 282, height: 123 },
  gba: { src: gbaLogo, alt: "Game Boy Advance", width: 402, height: 47 },
  gamecube: { src: gameCubeLogo, alt: "GameCube", width: 3840, height: 866 },
} as const;
const wii = '[data-ac-native-achievement-hero="wii"]';
const gba = '[data-ac-native-achievement-hero="gba"]';
const gameCube = '[data-ac-native-achievement-hero="gamecube"]';
const gbaPage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gba"]`;
const gameCubePage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gamecube"]`;
const gbaSetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";
const gameCubeSetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export const NATIVE_NINTENDO_HERO_STYLE = `
${gba}, ${gbaPage} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-gba-screen: #172b26;
  --ac-gba-screen-edge: #9ab4a478;
  --ac-gba-power-light: #bbf799;
  --ac-gba-focus: #d3ecbc;
  --ac-mastery-icon-opacity: .16;
  --ac-mastery-fallback: linear-gradient(104deg, #213b32, #285247);
  --ac-hero-track: #15241d;
  --ac-hero-fill: linear-gradient(180deg, #c3eba5 0 27%, #9fcc85 28% 80%, #88b671 81%);
  --ac-hero-fill-highlight: inset 0 1px #edfcd78a;
  --ac-set-glass: linear-gradient(180deg, #353d55, #252b3e 75%);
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
  --ac-hero-edge: #7d89a9;
  --ac-hero-radius: 1.05em;
  --ac-hero-soft: #d2e6d5;
  --ac-hero-shadow: inset 0 1px #dae4ff77, inset 0 -2px #14172a, 0 4px 11px #0e112322;
  --ac-hero-glass: linear-gradient(164deg, #48517b, #363b60 32%, #282d49 82%, #323752);
  --ac-hero-reflection:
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
  background: #222c34; color: #edf2e8; box-shadow: inset 0 1px #cdd8dd20;
}
${gba} .ac-native-hero-count::before {
  content: ""; flex: none; inline-size: .29em; block-size: .29em; border-radius: 50%;
  background: var(--ac-gba-power-light); box-shadow: 0 0 .28em #aff48b91;
}
${gba} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .72em; padding: .5em .63em;
  border: 1px solid var(--ac-gba-screen-edge); border-radius: .47em;
  background: radial-gradient(ellipse at 50% 117%, #32503b80, transparent 72%), var(--ac-gba-screen);
  box-shadow: inset 0 2px 6px #0e1716bc, 0 0 0 1px #181d36, 0 1px #c5d0ed3d;
}
${gba} .ac-native-hero-art {
  border: 1px solid #a3baaeb0; border-radius: .23em;
  box-shadow: 0 0 0 1px #172324, 0 2px 5px #0c17159e;
}
${gba} .ac-native-hero-title { color: #f0f8e9; font-weight: 720; text-shadow: 0 1px #111f19; }
${gba} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${gba} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #dbedc9; }
${gba} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%; min-inline-size: 0; block-size: .47em; border-radius: .06em;
  box-shadow: inset 0 1px 3px #0a110c, 0 1px #a5c58a60;
}
${gba} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: .47em; border-radius: .06em;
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
  background: #415850; outline: 2px solid var(--ac-gba-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f4ffe4, 0 0 6px #cee8af57;
}
${gba} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em; border: 1px solid #9cadb17d;
  border-radius: .32em; background: linear-gradient(162deg, #30394b, #272d3c);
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
html ${gbaPage} {
  --ac-rarity-accent: #dceecf;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(158deg, #354052, #252d3b 52%, #27393b);
  --ac-rarity-reflection: linear-gradient(170deg, #e1ead627, transparent 45%);
  --ac-rarity-facet: polygon(18% 18%, 82% 18%, 98% 38%, 98% 63%, 83% 83%, 17% 83%, 2% 63%, 2% 38%);
  --ac-rarity-glyph:
    linear-gradient(#1b302c, #1b302c) center / 43% 46% no-repeat,
    linear-gradient(#253740, #253740) 17% center / 17% 8% no-repeat,
    linear-gradient(#253740, #253740) 21% center / 5% 23% no-repeat,
    radial-gradient(circle at 81% 57%, #253740 0 5%, transparent 6%),
    radial-gradient(circle at 89% 45%, #253740 0 5%, transparent 6%),
    linear-gradient(currentColor, color-mix(in srgb, currentColor 77%, #374757));
  --ac-row-radius: 8px;
  --ac-row-glass: #263d39;
  --ac-row-surface: linear-gradient(168deg, #3e5264, #31474b 56%, #2b3f3d);
  --ac-row-edge: inset 0 0 0 2px #c7e4bb, inset 0 4px 8px -5px #edfbd9;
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
  --ac-rarity-icon-width: 1.26rem;
  --ac-rarity-glyph: currentColor;
  --ac-rarity-icon-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 44 32'%3E%3Cpath fill-rule='evenodd' d='M3 11Q4 1 12 2L22 4L32 2Q40 1 41 11C48 34 39 36 34 21Q30 24 26 19H18Q14 24 10 21C5 36 -4 34 3 11ZM6 10a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 16h2v-2h2v2h2v2h-2v2h-2v-2h-2ZM26 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M31 10a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M26 11a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0M30 5l5-1v2l-5 1ZM38 7l2 5h-2l-1-4Z'/%3E%3C/svg%3E");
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

export const nativeNintendoAchievementThemes = (["gba", "gamecube", "wii"] as const).map(platform => {
  const { id, label } = definitions[platform];
  const preference = { wii: wiiAchievementStylePreference, gamecube: gameCubeAchievementStylePreference, gba: gbaAchievementStylePreference }[platform];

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
