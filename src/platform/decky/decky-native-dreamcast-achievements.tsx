import { useSyncExternalStore, type ReactElement } from "react";
import dreamcastLogo from "./assets/achievement-badge/dreamcast.svg";
import dreamcastController from "./assets/achievement-badge/dreamcast-controller.svg";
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

const preference = createNativeConsoleStylePreference("ac-dreamcast-native-achievement-style", "dreamcast");
export { preference as dreamcastAchievementStylePreference };
const hero = '[data-ac-native-achievement-hero="dreamcast"]';

export function isNativeDreamcastAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  if (platformId !== undefined) return platformId === "40";
  const name = (platformLabel ?? "").toLowerCase().replace(/[^a-z0-9]/gu, "");
  return /^(?:sega)?(?:dreamcast|dc)$/u.test(name);
}

function DreamcastStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("dreamcastStyle"), enabled, preference.set);
}

export function renderDreamcastStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <DreamcastStyleToggle renderToggle={renderToggle} />;
}

const page = '[data-ac-console-achievement-page="dreamcast"]';
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";
export const NATIVE_DREAMCAST_HERO_STYLE = `
${page}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${page} {
  --ac-rarity-accent: #d3efff;
  --ac-rarity-radius: .45rem;
  --ac-rarity-surface: linear-gradient(160deg, #315877, #152d4b);
  --ac-rarity-reflection: linear-gradient(#ffffff20, transparent 56%);
  --ac-rarity-icon-width: 1.55rem;
  --ac-rarity-icon-height: 1.2rem;
  --ac-rarity-glyph: url("${dreamcastController}") center / contain no-repeat;
}
${hero} {
  --ac-hero-edge: #fff;
  --ac-hero-radius: 1em;
  --ac-hero-shadow: inset 0 2px white, inset 0 -3px #8f9eaf, 0 4px 9px #0e162a70;
  --ac-hero-glass: linear-gradient(160deg, #fff, #e0e6ea 60%, #cbd4df);
  --ac-hero-reflection:
    radial-gradient(circle at 73% 80%, transparent 0 8.8em, #8592a766 8.9em, #fff 9em, transparent 9.1em),
    radial-gradient(circle at 73% 80%, #ffffff44 0 8.45em, #bac6d752 8.5em, transparent 8.6em);
  --ac-hero-track: #0c253e;
  --ac-hero-fill: linear-gradient(#ffbd81, #ff712c 45%, #ed5119);
  --ac-hero-fill-highlight: inset 0 1px #fff8;
  --ac-hero-soft: #d5e9f9;
  --ac-mastery-fallback: linear-gradient(130deg, #214a71, #1a304a);
  --ac-mastery-icon-opacity: .16;
  color: #1b3046;
}
${hero} .ac-native-hero-brand { padding-block-end: 0; border: 0; }
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img { inline-size: 8.4em; filter: none; }
${hero} .ac-native-hero-count {
  padding: .16em .6em; background: #f4f7fb; border-radius: 1em;
  box-shadow: inset 0 1px 3px #50648066, 0 1px white;
}
${hero} .ac-native-hero-count::before {
  content: ""; display: inline-block; vertical-align: middle; margin-inline-end: .48em;
  width: .66em; height: .66em; border-radius: 50%; background: #f86621; box-shadow: inset 0 1px 2px #b73a13;
}
${hero} .ac-native-hero-body {
  padding: .55em .76em; border: 1px solid #142e49; border-radius: .68em;
  color: #fff; background: linear-gradient(120deg, #245179, #153556 62%, #183f5e);
  box-shadow: inset 0 2px 6px #04132785, 0 1px #fff;
}
${hero} .ac-native-hero-art { border-radius: .35em; box-shadow: 0 0 0 2px #dce5ed, 0 2px 5px #07162a; }
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0e1c32; }
${hero} .ac-native-hero-progress > span { color: #ffe3c4; font-weight: 700; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  height: .56em; border-radius: 1em; box-shadow: 0 1px #82bade88;
}
${hero} .ac-native-hero-metrics { font-size: .9em; overflow-wrap: anywhere; }
${hero} .ac-dreamcast-hero-scope { color: #ffddbb; }
${hero} ${setControls} { background: #1c3c5a; color: white; border-color: #9dc2e4; border-radius: .5em; }
${hero} .ac-native-hero-set[aria-pressed="true"] { border-color: #ffba79; background: #6b351e; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #7d3817; outline: 2px solid #ffd3a3; outline-offset: -2px;
}
${hero} .ac-native-hero-latest {
  flex: 0 1 32%; min-width: 0; box-sizing: border-box; padding: .36em .55em;
  border-radius: .55em; border: 2px solid #e8eef3; color: #112d40;
  background: repeating-linear-gradient(#31597908 0 1px, transparent 1px 3px), linear-gradient(#cbebf7, #a5d6e7);
  box-shadow: inset 0 1px 4px #25496180, 0 1px 4px #081628;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #24465b; font-weight: 650; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .2em; }
${hero}[data-layout="compact"] { padding: .32em .62em .44em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .4em .55em; gap: .6em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}:has(.ac-native-mastery-foil) {
  --ac-hero-edge: #ffdb82;
  --ac-hero-fill: linear-gradient(90deg, #ff782d, #ffcf65, #fff6bf);
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_DREAMCAST_HERO_STYLE,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS,
  NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeDreamcastAchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="dreamcast" style={style} surface={surface}
    render={view => <NativeDreamcastHeroContent {...props} {...view} />} /> : null;
}

export function NativeDreamcastHeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="dreamcast"
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />}
    logo={<img src={dreamcastLogo} alt="Dreamcast" width={230} height={48} />} />;
}
