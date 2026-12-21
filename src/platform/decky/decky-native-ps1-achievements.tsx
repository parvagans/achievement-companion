import { useSyncExternalStore, type ReactElement } from "react";
import playStationLogo from "./assets/achievement-badge/playstation.svg";
import ps1Controller from "./assets/achievement-badge/ps1-controller.svg";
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

const preference = createNativeConsoleStylePreference("ac-ps1-native-achievement-style", "ps1");
export { preference as ps1AchievementStylePreference };
const hero = '[data-ac-native-achievement-hero="ps1"]';
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps1"]`;
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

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
${hero}, ${page} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-ps1-focus: #fff5a5;
  --ac-ps1-disc:
    radial-gradient(circle, #223431 0 11%, currentColor 12% 18%, #2d4542 19% 23%, transparent 24%),
    radial-gradient(circle, transparent 0 37%, #263b3866 39% 42%, transparent 45%),
    conic-gradient(from 25deg, currentColor, color-mix(in srgb, currentColor 61%, #426961) 22%,
      currentColor 46%, color-mix(in srgb, currentColor 71%, #52796f) 73%, currentColor);
}
${hero} {
  --ac-hero-edge: #b3babf;
  --ac-hero-radius: .72em;
  --ac-hero-soft: #d3e2df;
  --ac-hero-glass: linear-gradient(162deg, #ecebe8, #c3c5ca 57%, #999da6);
  --ac-hero-shadow: inset 0 1px #f4f6f5, inset 0 -3px #8c969b, 0 4px 11px #10171b8c;
  --ac-hero-reflection:
    radial-gradient(circle clamp(5.6em, 15vw, 11.6em) at 83% 127%,
      #aeb9b663 71%, #677778ad 72%, #f4f8f6ac 73%, #e6eeea5a 74%, transparent 75%),
    radial-gradient(circle clamp(6.6em, 18vw, 13em) at 83% 127%, transparent 79%, #6f83875a 80%, transparent 81%),
    linear-gradient(180deg, #f8faf831, transparent 40%);
  --ac-hero-track: #080f2b;
  --ac-hero-fill: linear-gradient(180deg, #e2ffff, #63e4f9 45%, #368fdb);
  --ac-hero-fill-highlight: inset 0 1px #e3fff199;
  --ac-mastery-fallback: linear-gradient(112deg, #233335, #253e41 55%, #476867);
  --ac-mastery-icon-opacity: .18;
  color: #182135;
}
${hero} .ac-native-hero-wordmark { inline-size: 2.9em; }
${hero} .ac-native-hero-wordmark img { width: 2.75em; filter: none; }
${hero} .ac-native-hero-brand { padding-block-end: .23em; border-bottom-color: #7984877d; }
${hero} .ac-native-hero-count {
  display: inline-flex; align-items: center; gap: .45em; padding: .13em .48em; border: 1px solid #879394; border-radius: .25em;
  background: linear-gradient(180deg, #d2d9d6, #c6cfcb);
  box-shadow: inset 0 1px #a0afac64, 0 1px #eef5f2b0;
}
${hero} .ac-native-hero-count::before {
  content: ""; flex: none; width: .56em; height: .23em;
  background: #6aff80; border-radius: 1px;
  box-shadow: 0 0 0 1px #235838, 0 0 .28em #57d776;
}
${hero}:has(.ac-ps1-mastery-glyph) {
  --ac-hero-fill: linear-gradient(110deg, #72edff, #d6b7ff 35%, #fff8ac 68%, #89ffe0);
  --ac-hero-edge: #fff3ad;
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .71em; padding: .48em .62em;
  border: 1px solid #67777b; border-radius: .36em; color: #f0f7f5;
  background:
    radial-gradient(ellipse 42% 140% at 91% 102%, transparent 77%, #728f8e2d 78%, transparent 80%),
    linear-gradient(161deg, #203675, #101e53 67%, #090e34);
  box-shadow: inset 0 2px 6px #020721dc, 0 1px #f4faf4aa;
}
${hero} .ac-native-hero-art {
  border: 1px solid #b0c9ff; border-radius: .2em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #1a2a2a, 0 2px 5px #0e1a1b99;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #05092a; }
${hero} .ac-native-hero-progress > span { color: #e0f1ec; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .51em; border-radius: .08em; box-shadow: inset 0 1px 3px #0e1b1b, 0 1px #b1c9c66e;
}
${hero} :is(.ac-ps1-hero-mode, .ac-ps1-hero-scope, .ac-ps1-hero-points) { color: #d3e2df; font-size: .88em; }
${hero} .ac-ps1-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #e9f9ee;
}
${hero} .ac-ps1-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  color: #f0f7f5; background: linear-gradient(#3c5389, #182954); border-color: #768689;
  border-radius: .24em; box-shadow: inset 0 1px #dcebe92d;
}
${hero} .ac-native-hero-sets-count { color: #d3ebe4; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #294687; border-color: #a4cbbd; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #284d99; outline: 2px solid var(--ac-ps1-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #edf9f2, 0 0 6px #9dcbbd64;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .33em .49em;
  border: 1px solid #9bb3b17d; border-radius: .26em;
  background: linear-gradient(167deg, #293f83, #0d1748); box-shadow: inset 0 1px #cff0e42b;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #dcece6; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .16em; }
${hero}[data-layout="compact"] { padding: .29em .59em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .5em; gap: .56em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero} .ac-ps1-mastery-glyph {
  position: absolute; inset: .23em .33em auto auto; pointer-events: none;
  inline-size: .82em; block-size: .82em; opacity: .8; color: #fff2ab;
  background: var(--ac-ps1-disc); clip-path: circle(43%);
}
html ${page} {
  --ac-rarity-accent: #dfedff;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(151deg, #314c88, #15275a 62%, #101a40);
  --ac-rarity-reflection: linear-gradient(134deg, #f0fff022, transparent 47%);
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-icon-mask: url("${ps1Controller}");
  --ac-rarity-glyph: linear-gradient(currentColor, currentColor);
  --ac-row-radius: 6px;
  --ac-row-glass: #283c3b;
  --ac-row-surface: linear-gradient(163deg, #365fac, #1d4195 52%, #112862);
  --ac-row-edge: inset 0 0 0 2px #fff5a5, inset 0 4px 8px -5px #f0fff4;
  --ac-row-reflection: linear-gradient(143deg, #e3fff518, transparent 44%, transparent 76%, #a3d8c92b);
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_PS1_HERO_STYLE, NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativePs1AchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="ps1" style={style} surface={surface}
    render={view => <NativePs1HeroContent {...props} {...view} />} /> : null;
}

export function NativePs1HeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="ps1" renderMastery={models => <>
    <NativeAchievementMasteryFoil host={props.host} models={models} />
    <span className="ac-ps1-mastery-glyph" aria-hidden="true" />
  </>}
    logo={<img src={playStationLogo} alt="PlayStation" width={134} height={102} />} />;
}
