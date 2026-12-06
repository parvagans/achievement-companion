import { useSyncExternalStore, type ReactElement } from "react";
import superNintendoLogo from "./assets/achievement-badge/super-nintendo.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-snes-native-achievement-style", "snes");
const hero = '[data-ac-native-achievement-hero="snes"]';

export function isNativeSnesAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:snes(?:\s*\/\s*super famicom)?|super (?:famicom|nintendo(?: entertainment system)?))$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "3";
}

function SnesStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("snesStyle"), enabled, preference.set);
}

export function renderSnesStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <SnesStyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_SNES_HERO_STYLE = `
${hero} {
  --ac-hero-edge: #9c939e;
  --ac-hero-radius: .65em .65em .45em .45em;
  --ac-hero-glass: linear-gradient(174deg, #eeebea, #d6cfd4 43%, #b4aab7 96%);
  --ac-hero-reflection: linear-gradient(179deg, #fff8, transparent 26%);
  --ac-hero-shadow: inset 0 1px #fff, inset 0 -3px #8e8596, 0 5px 15px #100d18a8;
  color: #24202b;
}
${hero} .ac-native-hero-wordmark { inline-size: clamp(6.7em, 30%, 11.6em); }
${hero} .ac-native-hero-wordmark img { width: 100%; filter: none; }
${hero} .ac-native-hero-brand { border-bottom-color: #786e80a8; }
${hero} .ac-native-hero-body {
  padding: .38em .56em; border-radius: .28em; color: #faf6ff;
  background: linear-gradient(180deg, #282530 0%, #383442 15%, #332d3e 82%, #2d2936);
  border: 1px solid #6f6577;
  box-shadow: inset 0 2px 6px #16121dbd, 0 1px #f7edf7a6;
}
${hero} .ac-native-hero-art {
  border: 2px solid #1c1822; box-sizing: border-box;
  box-shadow: 0 1px #6c5f78, 0 2px 5px #1a1424b8;
}
${hero} .ac-snes-hero-mode { color: #e9ddf6; font-size: .88em; }
${hero} :is(.ac-native-hero-metadata, .ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #e1d7ec; }
${hero} .ac-native-hero-set-trigger { background: linear-gradient(#5c4c6e, #3f324e); border-color: #b7a1cc79; }
${hero} .ac-native-hero-sets-count { color: #ede1f9; }
${hero} .ac-native-hero-set { background: #282031; border-color: #b7a1cc59; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set):is(.gpfocus,:focus-visible) {
  background: #604d78; border-color: #dbbfff; outline-color: #ebdcff;
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_SNES_HERO_STYLE,
].join("\n");

export function NativeSnesAchievementSummary({ surface, ...props }: NativeRaAchievementHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="snes" style={style} surface={surface}
    render={view => <NativeSnesHeroContent {...props} {...view} />} /> : null;
}

export function NativeSnesHeroContent(props: NativeRaAchievementHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaAchievementHeroContent {...props} platform="snes"
    logo={<img src={superNintendoLogo} alt="Super Nintendo Entertainment System" width={296} height={74} />} />;
}
