import { useSyncExternalStore, type ReactElement } from "react";
import superNintendoLogo from "./assets/achievement-badge/super-nintendo.svg";
import snesController from "./assets/achievement-badge/snes-controller.svg";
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

export const snesAchievementStylePreference = createNativeConsoleStylePreference("ac-snes-native-achievement-style", "snes");
const hero = '[data-ac-native-achievement-hero="snes"]';
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="snes"]`;
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export function isNativeSnesAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:snes(?:\s*\/\s*super famicom)?|super (?:famicom|nintendo(?: entertainment system)?))$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "3";
}

function SnesStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const { subscribe, read, set } = snesAchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return renderToggle(t("snesStyle"), enabled, set);
}

export function renderSnesStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <SnesStyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_SNES_HERO_STYLE = `
${hero}, ${page} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  --ac-snes-focus: #eedcff;
  --ac-hero-edge: #978e9e;
  --ac-hero-radius: .65em .65em .45em .45em;
  --ac-hero-glass: linear-gradient(173deg, #e8e4e6, #d5ced5 51%, #bcb3c2 97%);
  --ac-hero-reflection:
    linear-gradient(180deg, #fffcff33, transparent 24%),
    linear-gradient(174deg, transparent 62%, #93869d24 62.4% 63%, #fff8ff30 63.3%, transparent 64%);
  --ac-hero-shadow: inset 0 1px #fdfaff, inset 0 -3px #91869a, 0 4px 11px #1a12248c;
  --ac-hero-soft: #e8dcf3;
  --ac-hero-track: #211b29;
  --ac-hero-fill: linear-gradient(180deg, #dfc7f7, #ad89d8 52%, #8f6fbc);
  --ac-hero-fill-highlight: inset 0 1px #f5e6ff99;
  --ac-mastery-fallback: linear-gradient(111deg, #403550, #4c3b64 61%, #695087);
  --ac-mastery-icon-opacity: .18;
  color: #24202b;
}
${hero} .ac-native-hero-wordmark { inline-size: clamp(6.7em, 28%, 11em); }
${hero} .ac-native-hero-wordmark img { width: 100%; filter: none; }
${hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #81758888; }
${hero} .ac-native-hero-count {
  display: inline-flex; align-items: center; gap: .39em;
  padding: .13em .45em; border: 1px solid #9a8ba9; border-radius: .26em;
  background: linear-gradient(180deg, #cfc0dd, #c7b9d1); box-shadow: inset 0 1px #f5e9ffad, 0 1px #fcf6ff7c;
}
${hero} .ac-native-hero-count::before {
  content: ""; flex: none; inline-size: .29em; block-size: .29em; border-radius: 50%;
  background: #d34b49; box-shadow: 0 0 0 1px #7f39359c, 0 0 .23em #d5565363;
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .72em; padding: .47em .61em;
  border: 1px solid #746780; border-radius: .3em; color: #faf6ff;
  background: linear-gradient(180deg, #2d2734, #373041 27%, #332c3d 83%, #2c2632);
  box-shadow: inset 0 2px 6px #16121db5, 0 1px #f8eef9ba;
}
${hero} .ac-native-hero-art {
  border: 1px solid #a798b5; border-radius: .22em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #241d2c, 0 2px 5px #1a1424b0;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #201726; }
${hero} .ac-native-hero-progress > span { color: #f0e2fa; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .42em; border-radius: .17em;
  box-shadow: inset 0 1px 3px #160f1d, 0 1px #cfb8e760, 0 0 .3em #b397d327;
}
${hero} :is(.ac-snes-hero-mode, .ac-snes-hero-scope, .ac-snes-hero-points) { color: #e9ddf6; font-size: .88em; }
${hero} .ac-snes-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #f0e2fa;
}
${hero} .ac-snes-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  background: linear-gradient(#554566, #3c3048); border-color: #b6a1cb95; border-radius: .25em;
  color: #f9f2ff; box-shadow: inset 0 1px #e9d4fb32;
}
${hero} .ac-native-hero-sets-count { color: #ede1f9; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #56426a; border-color: #c6aadf; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #695581; outline: 2px solid var(--ac-snes-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #faeeff, 0 0 6px #c9a7ee57;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #a58db996; border-radius: .27em;
  background: linear-gradient(163deg, #43364e, #372c42); box-shadow: inset 0 1px #eed9ff21;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #eadff4; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .16em; }
${hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-wordmark { inline-size: clamp(6.4em, 29%, 9em); }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] .ac-snes-hero-scope { flex-basis: 0; }
${hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em; color: #2e213a;
  border-color: #9e8cb0; background: linear-gradient(180deg, #d4c6df, #c6b7d1);
  box-shadow: inset 0 1px #f8ecff9c;
}
${hero}[data-layout="compact"] > .ac-native-hero-latest :is(.ac-native-hero-latest-label, time) { color: #45344f; }
${hero}[data-layout="compact"] .ac-native-hero-latest-content { flex: 1 1 12em; margin: 0; gap: .4em; }
${hero}[data-layout="compact"] .ac-native-hero-latest-content img { width: 1.5em; height: 1.5em; }
${hero}[data-layout="compact"] .ac-native-hero-latest-content > div {
  display: flex; flex: 1; align-items: baseline; gap: .49em; min-width: 0;
}
${hero}[data-layout="compact"] .ac-native-hero-latest-content br { display: none; }
${hero}[data-layout="compact"] .ac-native-hero-latest-content strong {
  flex: 0 1 auto; min-width: 0; font-size: .86em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${hero}[data-layout="compact"] .ac-native-hero-latest-content time { flex: none; white-space: nowrap; }
html ${page} {
  --ac-rarity-accent: #ead8fb;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(156deg, #4d3e61, #30263d 59%, #3b2d49);
  --ac-rarity-reflection: linear-gradient(147deg, #ecd8ff33, transparent 48%);
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-glyph: linear-gradient(currentColor, currentColor);
  --ac-rarity-icon-mask: url("${snesController}");
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_SNES_HERO_STYLE, NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeSnesAchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const { subscribe, read } = snesAchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return enabled ? <AttachedNativeAchievementHero platform="snes" style={style} surface={surface}
    render={view => <NativeSnesHeroContent {...props} {...view} />} /> : null;
}

export function NativeSnesHeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="snes"
    logo={<img src={superNintendoLogo} alt="Super Nintendo Entertainment System" width={296} height={74} />}
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />} />;
}
