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
  --ac-snes-focus: #fff3bd;
  --ac-hero-edge: #b9b6cb;
  --ac-hero-radius: .65em .65em .45em .45em;
  --ac-hero-glass: linear-gradient(173deg, #f0f0f4, #d5d5df 51%, #aaaaba 97%);
  --ac-hero-reflection:
    repeating-linear-gradient(90deg, #726d8944 0 2px, #fff8 2px 3px, transparent 3px 6px) center top / 18% .46em no-repeat,
    linear-gradient(180deg, #fffcff33, transparent 24%),
    linear-gradient(174deg, transparent 62%, #93869d24 62.4% 63%, #fff8ff30 63.3%, transparent 64%);
  --ac-hero-shadow: inset 0 1px #fdfaff, inset 0 -3px #91869a, 0 4px 11px #1a12248c;
  --ac-hero-soft: #e8dcf3;
  --ac-hero-track: #121026;
  --ac-hero-fill: linear-gradient(180deg, #e8dcff, #b99afd 52%, #8e65dc);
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
  background: linear-gradient(180deg, #dfd9ec, #bbb3d1); box-shadow: inset 0 1px #f5e9ffad, 0 1px #fcf6ff7c;
}
${hero} .ac-native-hero-count::before {
  content: ""; flex: none; inline-size: .29em; block-size: .29em; border-radius: 50%;
  background: #ff373f; box-shadow: 0 0 0 1px #7f39359c, 0 0 .23em #d5565363;
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .72em; padding: .47em .61em;
  border: 1px solid #746780; border-radius: .3em; color: #faf6ff;
  background: linear-gradient(180deg, #171529, #302a48 27%, #25223c 83%, #19172c);
  box-shadow: inset 0 2px 6px #16121db5, 0 1px #f8eef9ba;
}
${hero} .ac-native-hero-art {
  border: 1px solid #a798b5; border-radius: .22em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #241d2c, 0 2px 5px #1a1424b0;
}
${hero} .ac-native-hero-title { font-weight: 750; letter-spacing: .01em; text-shadow: 0 2px #100f21; }
${hero} .ac-native-hero-progress {
  display: grid; grid-template-columns: minmax(0, 1fr) max-content;
}
${hero} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #f0e2fa; }
${hero} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; height: .56em; pointer-events: none;
  background: repeating-linear-gradient(90deg, transparent 0 calc(6.25% - 1px), #15102bc9 calc(6.25% - 1px) 6.25%);
}
${hero}:has(.ac-snes-mastered) {
  --ac-hero-edge: #ffe294;
  --ac-hero-fill: linear-gradient(180deg, #fff4bc, #ffcf52 55%, #c88829);
}
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%; min-inline-size: 0; block-size: .56em; border-radius: .08em;
  box-shadow: inset 0 1px 3px #160f1d, 0 1px #cfb8e760, 0 0 .3em #b397d327;
}
${hero} :is(.ac-snes-hero-mode, .ac-snes-hero-scope, .ac-snes-hero-points) { color: #e9ddf6; font-size: .88em; }
${hero} .ac-snes-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #f0e2fa;
}
${hero} .ac-snes-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  background: linear-gradient(#595289, #322b59); border-color: #b6a1cb95; border-radius: .25em;
  color: #f9f2ff; box-shadow: inset 0 1px #e9d4fb32;
}
${hero} .ac-native-hero-sets-count { color: #ede1f9; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #493581; border-color: #c6aadf; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #563a99; outline: 2px solid var(--ac-snes-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #faeeff, 0 0 6px #c9a7ee57;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #bbaae4ab; border-radius: .27em;
  background: linear-gradient(163deg, #504476, #292442); box-shadow: inset 0 1px #eed9ff21;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #eadff4; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .16em; }
${hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-wordmark { inline-size: clamp(6.4em, 29%, 9em); }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] .ac-snes-hero-scope { flex-basis: 0; }
html ${page} {
  --ac-rarity-accent: #ede3ff;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(156deg, #594a88, #29234c 59%, #221e40);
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
    renderMastery={models => <>
      <NativeAchievementMasteryFoil host={props.host} models={models} />
      <span className="ac-snes-mastered" hidden />
    </>} />;
}
