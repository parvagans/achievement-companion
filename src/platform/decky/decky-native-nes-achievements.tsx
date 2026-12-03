import { useSyncExternalStore, type ReactElement } from "react";
import nintendoEntertainmentSystemLogo from "./assets/achievement-badge/nintendo-entertainment-system.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-nes-native-achievement-style", "nes");
const hero = '[data-ac-native-achievement-hero="nes"]';

export function isNativeNesAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:nes(?:\s*\/\s*famicom)?|nintendo entertainment system|famicom)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "7";
}

function NesStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("nesStyle"), enabled, preference.set);
}

export function renderNesStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <NesStyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_NES_HERO_STYLE = `
${hero} {
  --ac-hero-edge: #8e8d86;
  --ac-hero-radius: .32em .32em .2em .2em;
  --ac-hero-glass: linear-gradient(180deg, #d9d7d0 0 52%, #bdbab1 52.3%, #b0aea6);
  --ac-hero-shadow: inset 0 1px #fffdf6, inset 0 -3px #74716f, 0 5px 15px #101012a6;
  --ac-hero-reflection:
    repeating-linear-gradient(90deg, #3e3a3318 0 2px, #fff5 2px 3px, transparent 3px 7px) right 1em top / 3.2em 100% no-repeat;
  color: #242323;
}
${hero} .ac-native-hero-brand {
  padding-block: .1em .33em;
  border-bottom-color: #726e6559;
}
${hero} .ac-native-hero-wordmark {
  inline-size: clamp(5.5em, 32%, 8.3em);
}
${hero} .ac-native-hero-wordmark img { width: 100%; filter: none; }
${hero} .ac-native-hero-art {
  border: 2px solid #373638; box-sizing: border-box; border-radius: .15em;
  box-shadow: 0 1px #eeece4, 0 2px 6px #38343958;
}
${hero} .ac-native-hero-progress progress {
  height: .52em; border-radius: .09em; box-shadow: inset 0 2px 3px #070708, 0 1px #f0eee3;
}
${hero} .ac-nes-hero-mode { color: #3e3836; font-size: .88em; }
${hero} :is(.ac-native-hero-metadata, .ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #393434; }
${hero} .ac-native-hero-latest { border-inline-start-color: #726d677d; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  color: #faf7f1; background: linear-gradient(#3a393c, #29282b); border-color: #57545a;
}
${hero} .ac-native-hero-sets-count { color: #eadfd9; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus,:focus-visible) {
  background: #4a2d30; border-color: #f7837b; outline-color: #f9adaa;
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_NES_HERO_STYLE,
].join("\n");

export function NativeNesAchievementSummary({ surface, ...props }: NativeRaAchievementHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="nes" style={style} surface={surface}
    render={view => <NativeNesHeroContent {...props} {...view} />} /> : null;
}

export function NativeNesHeroContent(props: NativeRaAchievementHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaAchievementHeroContent {...props} platform="nes"
    logo={<img src={nintendoEntertainmentSystemLogo} alt="Nintendo Entertainment System" width={139} height={51} />} />;
}
