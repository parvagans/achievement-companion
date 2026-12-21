import { useSyncExternalStore, type ReactElement } from "react";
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

import gbLogo from "./assets/achievement-badge/game-boy.svg";
import pspLogo from "./assets/achievement-badge/psp.svg";

type Handheld = "gb" | "psp";
const logos = {
  gb: { src: gbLogo, alt: "Game Boy", width: 178, height: 32 },
  psp: { src: pspLogo, alt: "PSP", width: 166, height: 32 },
};

const gb = '[data-ac-native-achievement-hero="gb"]';
const psp = '[data-ac-native-achievement-hero="psp"]';
const hero = `:is(${gb}, ${psp})`;
const gbPage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gb"]`;
const pspPage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="psp"]`;
const gameBoy = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 26">
  <path fill="#dddcd6" d="M1 1H17V20Q17 25 12 25H1Z"/>
  <rect x="3" y="3" width="12" height="10" rx="1" fill="#474554"/>
  <path fill="#b9d369" d="M5 4H13V11H5Z"/>
  <path stroke="#181329" stroke-width="2" d="M2 17H9M5.5 14V20"/>
  <circle cx="11" cy="18" r="1.6" fill="#a1124d"/><circle cx="14.5" cy="16" r="1.6" fill="#a1124d"/>
</svg>`);
const portable = encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 20">
  <rect x="1" y="1" width="38" height="18" rx="7" stroke="#e0eafa" stroke-width="2" fill="#101620"/>
  <path fill="#7ecfff" d="M11 4H29V16H11Z"/>
  <path stroke="#fff" stroke-width="1.8" d="M3 9H9M6 6V12M34 5V8M34 11V14M30 9.5H33M35 9.5H38"/>
</svg>`);

const handheldStyle = `
${hero}, ${gbPage}, ${pspPage} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${gbPage} {
  --ac-rarity-accent: #d7ed9f;
  --ac-rarity-radius: .2rem .2rem .6rem .2rem;
  --ac-rarity-surface: linear-gradient(#343b2a, #212920);
  --ac-rarity-reflection: linear-gradient(140deg, #ddffa018, transparent 56%);
  --ac-rarity-icon-height: 1.3rem;
  --ac-rarity-glyph: url("data:image/svg+xml,${gameBoy}") center / contain no-repeat;
}
${pspPage} {
  --ac-rarity-accent: #c9e6ff;
  --ac-rarity-radius: .55rem;
  --ac-rarity-surface: linear-gradient(#233a59, #0b1424);
  --ac-rarity-reflection: linear-gradient(#ffffff25, transparent 52%);
  --ac-rarity-icon-width: 1.42rem;
  --ac-rarity-glyph: url("data:image/svg+xml,${portable}") center / contain no-repeat;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img { inline-size: 6.8em; filter: none; }
${hero} .ac-native-hero-brand { padding-block-end: 0; border: 0; }
${hero} .ac-native-hero-count { padding: .15em .55em; }
${hero} .ac-native-hero-body { padding: .57em .76em; }
${hero} .ac-native-hero-art { box-shadow: 0 0 0 2px #0a101a, 0 1px 5px #0006; }
${hero} .ac-native-hero-metrics { font-size: .9em; overflow-wrap: anywhere; }
${hero} .ac-native-hero-latest {
  flex: 0 1 32%; min-width: 0; box-sizing: border-box; padding: .36em .55em;
}
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .18em; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  background: var(--handheld-button); color: #fff; border-color: var(--handheld-focus);
}
${hero} .ac-native-hero-set[aria-pressed="true"] { background: var(--handheld-selected); }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: var(--handheld-selected); outline: 2px solid var(--handheld-focus); outline-offset: -2px;
}
${hero}[data-layout="compact"] { padding: .33em .62em .44em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .28em; padding: .4em .58em; gap: .6em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${gb} {
  --ac-hero-edge: #efefe9;
  --ac-hero-radius: .52em .52em 1.6em .52em;
  --ac-hero-shadow: inset 0 2px #ffffff94, inset 0 -3px #787780;
  --ac-hero-glass: linear-gradient(155deg, #e1dfd7, #b5b4be);
  --ac-hero-reflection: linear-gradient(#a62957 0 30%, transparent 30% 65%, #393171 65%) center .24em / 94% 4px no-repeat;
  --ac-hero-track: #879d50;
  --ac-hero-fill: linear-gradient(#21391b, #132d19);
  --ac-hero-soft: #253710;
  --ac-mastery-fallback: #b7ce71;
  --ac-mastery-icon-opacity: .08;
  --handheld-button: #393941;
  --handheld-selected: #773056;
  --handheld-focus: #f3ffb7;
  color: #23234d;
}
${gb} .ac-native-hero-count { background: #d9d8d3; border-radius: .3em; box-shadow: inset 0 1px 3px #27213255; }
${gb} .ac-native-hero-count::before {
  content: ""; display: inline-block; vertical-align: middle;
  width: .56em; height: .56em; border-radius: 50%; background: #a41950; box-shadow: .69em -.22em #a41950;
  margin-inline-end: 1.1em;
}
${gb} .ac-native-hero-body {
  color: #16270f; border: .3em solid #51505a; border-radius: .38em .38em 1.2em .38em;
  box-shadow: inset 0 2px 6px #20301c99, 0 1px #fff9;
  background: repeating-linear-gradient(#35460009 0 1px, transparent 1px 3px), linear-gradient(145deg, #d0e18a, #a4ba61);
}
${gb} .ac-native-hero-progress progress { height: .58em; border-radius: .05em; }
${gb} .ac-native-hero-latest {
  background: #d6e798c9; border: 1px solid #536a34; border-radius: .19em .19em .72em .19em;
}
${gb} :is(.ac-native-hero-title, .ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #192e12; }
${gb}:has(.ac-gb-mastery-glyph) .ac-native-hero-body { border-color: #884164; }
${psp} {
  --ac-hero-edge: #95a9c2;
  --ac-hero-radius: 1.25em;
  --ac-hero-glass: linear-gradient(#242e3b, #090e17 52%, #111925);
  --ac-hero-shadow: inset 0 2px #ffffff66, inset 0 -3px #53677e, 0 4px 10px #0006;
  --ac-hero-reflection: linear-gradient(168deg, #fff2, transparent 34%);
  --ac-hero-track: #061225;
  --ac-hero-fill: linear-gradient(#e9ffff, #6cdfff 47%, #218ade);
  --ac-hero-soft: #d6edff;
  --ac-mastery-fallback: #164273;
  --handheld-button: #11253f;
  --handheld-selected: #185e8c;
  --handheld-focus: #b3ebff;
}
${psp} .ac-native-hero-wordmark img { inline-size: 5.3em; }
${psp} .ac-native-hero-count { border-radius: 1em; background: #081322aa; box-shadow: inset 0 0 0 1px #9fb9d766; }
${psp} .ac-native-hero-body {
  border-radius: .6em; border: 1px solid #6888ac;
  background:
    radial-gradient(ellipse 75% 145% at 75% -74%, transparent 96%, #a4eeff55 98%, transparent 99%),
    radial-gradient(ellipse 82% 150% at 72% -82%, #1982cc33 92%, #7ad8ff66 95%, transparent 96%),
    linear-gradient(106deg, #0e2340, #124879 60%, #0c2645);
  box-shadow: inset 0 1px 5px #0008;
}
${psp} .ac-native-hero-latest { border-radius: .45em; background: #07162ccc; border: 1px solid #94d6ff80; }
${psp} .ac-native-hero-progress progress { height: .45em; box-shadow: 0 1px #a5eaff77; }
${psp}:has(.ac-psp-mastery-glyph) { --ac-hero-fill: linear-gradient(90deg, #97e7ff, #fff4bc, #e6b849); }
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_ACHIEVEMENT_HERO_SET_CSS, handheldStyle,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeHandheldHeroContent({ platform, ...props }: NativeRaSetProgressHeroProps & NativeAchievementHeroView & {
  readonly platform: Handheld;
}): ReactElement {
  const logo = <img {...logos[platform]} />;
  return <NativeRaSetProgressHeroContent {...props} platform={platform} logo={logo} renderMastery={models => <>
    <NativeAchievementMasteryFoil host={props.host} models={models} />
    <span className={`ac-${platform}-mastery-glyph`} aria-hidden="true" />
  </>} />;
}

function createHandheldTheme(platform: Handheld, id: string, names: readonly string[]) {
  const preference = createNativeConsoleStylePreference(`ac-${platform}-native-achievement-style`, platform);
  const label = platform === "gb" ? "gbStyle" : "pspStyle";

  function StyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return renderToggle(t(label), enabled, preference.set);
  }

  function Summary({ surface, ...props }: NativeRaSetProgressHeroProps & { readonly surface?: NativeAchievementHeroSurface }): ReactElement | null {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return enabled ? <AttachedNativeAchievementHero platform={platform} style={style} surface={surface}
      render={view => <NativeHandheldHeroContent {...props} {...view} platform={platform} />} /> : null;
  }

  return {
    id,
    Summary,
    render: (renderToggle: RenderNativeAchievementToggle) => <StyleToggle renderToggle={renderToggle} />,
    preference,
    matches: ({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">) =>
      platformId === undefined ? names.includes((platformLabel ?? "").toLowerCase().replace(/[^a-z\d]/gu, "")) : platformId === id,
  };
}

export const gbTheme = createHandheldTheme("gb", "4", ["gb", "gameboy", "nintendogameboy", "dmg"]);
export const pspTheme = createHandheldTheme("psp", "41", ["psp", "sonypsp", "playstationportable", "sonyplaystationportable"]);
export const nativeHandheldThemes = [gbTheme, pspTheme];
