import { useSyncExternalStore, type ReactElement } from "react";
import playStationLogo from "./assets/achievement-badge/playstation.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-ps1-native-achievement-style", "ps1");
const hero = '[data-ac-native-achievement-hero="ps1"]';

export function isNativePs1AchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:(?:sony\s+)?playstation(?:\s*1)?|ps1|psx)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "12";
}

function Ps1StyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("ps1Style"), enabled, preference.set);
}

export function renderPs1StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <Ps1StyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_PS1_HERO_STYLE = `
${hero} {
  --ac-hero-edge: #8d9297;
  --ac-hero-radius: .66em;
  --ac-hero-glass: linear-gradient(165deg, #edeeed, #cdd1d3 55%, #a9afb3);
  --ac-hero-shadow: inset 0 1px #fff, inset 0 -3px #848b91, 0 5px 15px #10171ba3;
  --ac-hero-reflection:
    radial-gradient(circle clamp(6em, 19vw, 14em) at 83% 70%, #b4babd3d 72%, #5b656b94 73%, #f7fbfcab 74%, transparent 76%),
    radial-gradient(circle clamp(5.5em, 17.5vw, 12.9em) at 83% 70%, #e8ebee55 85%, #f7fbfc70 86%, #9da6ad42 89%, transparent 92%);
  color: #222b30;
}
${hero} .ac-native-hero-wordmark { inline-size: 2.9em; }
${hero} .ac-native-hero-wordmark img { width: 2.75em; filter: none; }
${hero} .ac-native-hero-brand { border-bottom-color: #7a858b8a; }
${hero} .ac-native-hero-art {
  border: 2px solid #5d686e; box-sizing: border-box;
  box-shadow: 0 1px #eff4f5, 0 2px 6px #46515866;
}
${hero} .ac-ps1-hero-mode { color: #35494a; font-size: .88em; }
${hero} :is(.ac-native-hero-metadata, .ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #35444d; }
${hero} .ac-native-hero-latest { border-inline-start-color: #7a858b80; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  color: #f0f7f5; background: linear-gradient(#48575d, #303f44); border-color: #627377;
}
${hero} .ac-native-hero-sets-count { color: #d3ebe4; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus,:focus-visible) {
  background: #355952; border-color: #55877d; outline-color: #bce7d9;
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_PS1_HERO_STYLE,
].join("\n");

export function NativePs1AchievementSummary({ surface, ...props }: NativeRaAchievementHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="ps1" style={style} surface={surface}
    render={view => <NativePs1HeroContent {...props} {...view} />} /> : null;
}

export function NativePs1HeroContent(props: NativeRaAchievementHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaAchievementHeroContent {...props} platform="ps1"
    logo={<img src={playStationLogo} alt="PlayStation" width={134} height={102} />} />;
}
