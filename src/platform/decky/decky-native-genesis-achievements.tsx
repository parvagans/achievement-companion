import { useSyncExternalStore, type ReactElement } from "react";
import genesisLogo from "./assets/achievement-badge/genesis.svg";
import genesisController from "./assets/achievement-badge/genesis-controller.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS } from "./decky-native-ra-achievement-controls";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { NativeRaSetProgressHeroContent, type NativeRaSetProgressHeroProps } from "./decky-native-ra-set-progress-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-genesis-native-achievement-style", "genesis");
export { preference as genesisAchievementStylePreference };
const hero = '[data-ac-native-achievement-hero="genesis"]';

export function isNativeGenesisAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  if (platformId !== undefined) return platformId === "1";
  const name = (platformLabel ?? "").toLowerCase().replace(/[^a-z0-9]/gu, "");
  return /^(?:sega)?(?:genesis(?:megadrive)?|megadrive(?:genesis)?|md)$/u.test(name);
}

function GenesisStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("genesisStyle"), enabled, preference.set);
}

export function renderGenesisStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <GenesisStyleToggle renderToggle={renderToggle} />;
}

const page = '[data-ac-console-achievement-page="genesis"]';
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";
export const NATIVE_GENESIS_HERO_STYLE = `
${page}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${page} {
  --ac-rarity-accent: #f3ebed;
  --ac-rarity-radius: .3rem;
  --ac-rarity-surface: linear-gradient(#393b45, #17181d);
  --ac-rarity-reflection: linear-gradient(160deg, #ffffff17, transparent 56%);
  --ac-rarity-icon-width: 1.55rem;
  --ac-rarity-icon-height: 1.1rem;
  --ac-rarity-glyph: url("${genesisController}") center / contain no-repeat;
}
${hero} {
  --ac-hero-edge: #75767d;
  --ac-hero-radius: .8em .8em .38em .38em;
  --ac-hero-shadow: inset 0 2px #ffffff26, inset 0 -3px #09090d, 0 3px 7px #0007;
  --ac-hero-glass: linear-gradient(166deg, #36373d, #1a1b21 59%, #26252d);
  --ac-hero-reflection:
    radial-gradient(circle at 79% 106%, transparent 0 10em, #93949a45 10.1em, #090a0d 10.25em, transparent 10.45em),
    repeating-linear-gradient(90deg, transparent 0 5px, #09090a66 5px 8px) right .75em top .2em / 18% 100% no-repeat;
  --ac-hero-track: #090a0e;
  --ac-hero-fill: linear-gradient(#ffb49a, #ff4654 37%, #c6203d);
  --ac-hero-fill-highlight: inset 0 1px #fff6;
  --ac-hero-soft: #d3d4dd;
  --ac-mastery-fallback: linear-gradient(120deg, #352328, #5b3324);
  --ac-mastery-icon-opacity: .16;
  color: #fbf8f6;
}
${hero} .ac-native-hero-brand { padding-block-end: 0; border: 0; }
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img { inline-size: 5.7em; filter: drop-shadow(0 1px 1px #000); }
${hero} .ac-native-hero-count {
  padding: .14em .55em; background: #141419; border-radius: .23em;
  box-shadow: inset 0 1px 3px #050507, 0 1px #aaa9b555;
}
${hero} .ac-native-hero-count::before {
  content: ""; display: inline-block; vertical-align: middle; margin-inline-end: .5em;
  width: .68em; height: .34em; background: #ff3948; box-shadow: 0 0 .4em #ff162ccc;
}
${hero} .ac-native-hero-body {
  padding: .55em .72em; border: 1px solid #08080b; border-radius: .38em;
  background: linear-gradient(120deg, #25262e, #131419 62%, #241a21);
  box-shadow: inset 0 2px 6px #05050acf, 0 1px #a0a4ad66;
}
${hero} .ac-native-hero-art { border-radius: .18em; box-shadow: 0 0 0 2px #090a0e, 0 0 0 3px #838590; }
${hero} .ac-native-hero-title { font-weight: 750; text-shadow: 0 1px 2px #000; }
${hero} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${hero} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #ffddaa; font-weight: 700; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track),
${hero} .ac-native-hero-progress::after {
  grid-area: 1 / 1; width: 100%; height: .58em; border-radius: .1em;
}
${hero} .ac-native-hero-progress::after {
  content: ""; pointer-events: none;
  background: repeating-linear-gradient(90deg, transparent 0 calc(6.25% - 2px), #07080dbb calc(6.25% - 2px) 6.25%);
}
${hero} .ac-native-hero-metrics { font-size: .9em; overflow-wrap: anywhere; }
${hero} .ac-genesis-hero-scope { color: #ffda92; }
${hero} ${setControls} { background: #32333a; color: white; border-color: #81828a; border-radius: .3em; }
${hero} .ac-native-hero-set[aria-pressed="true"] { border-color: #ffba79; background: #5c2835; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #642739; outline: 2px solid #ffdc93; outline-offset: -2px;
}
${hero} .ac-native-hero-latest {
  flex: 0 1 32%; min-width: 0; box-sizing: border-box; padding: .38em .55em;
  border-radius: .32em; border: 1px solid #777781;
  background: linear-gradient(145deg, #393940, #1d1d23); box-shadow: inset .22em 0 #ed374d;
}
${hero} .ac-native-hero-latest-label { color: #ffd893; font-weight: 650; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${hero}[data-layout="compact"] { padding: .32em .62em .44em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .4em .55em; gap: .6em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}:has(.ac-native-mastery-foil) {
  --ac-hero-edge: #f9d782;
  --ac-hero-fill: linear-gradient(#fff4c2, #ffc955 52%, #ba7426);
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_GENESIS_HERO_STYLE,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS,
  NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeGenesisAchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="genesis" style={style} surface={surface}
    render={view => <NativeGenesisHeroContent {...props} {...view} />} /> : null;
}

export function NativeGenesisHeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="genesis"
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />}
    logo={<img src={genesisLogo} alt="16-BIT" width={161} height={36} />} />;
}
