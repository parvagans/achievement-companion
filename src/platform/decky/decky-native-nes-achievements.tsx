import { useSyncExternalStore, type ReactElement } from "react";
import nintendoEntertainmentSystemLogo from "./assets/achievement-badge/nintendo-entertainment-system.svg";
import nesController from "./assets/achievement-badge/nes-controller.svg";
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

export const nesAchievementStylePreference = createNativeConsoleStylePreference("ac-nes-native-achievement-style", "nes");
const hero = '[data-ac-native-achievement-hero="nes"]';
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="nes"]`;
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export function isNativeNesAchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:nes(?:\s*\/\s*famicom)?|nintendo entertainment system|famicom)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "7";
}

function NesStyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const { subscribe, read, set } = nesAchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return renderToggle(t("nesStyle"), enabled, set);
}

export function renderNesStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <NesStyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_NES_HERO_STYLE = `
${hero}, ${page} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  --ac-nes-focus: #ffc0b5;
  --ac-nes-content-inset: .61em;
  --ac-hero-edge: #8d887f;
  --ac-hero-radius: .32em .32em .2em .2em;
  --ac-hero-glass: linear-gradient(180deg, #dcd9d1 0 43%, #bbb7ad 43.3%, #ada99f);
  --ac-hero-shadow: inset 0 1px #fbf8ee, inset 0 -3px #716b67, 0 4px 11px #1712178c;
  --ac-hero-reflection:
    repeating-linear-gradient(90deg, #39352e23 0 2px, #f8f3e43c 2px 3px, transparent 3px 7px)
      right .85em top / 3em 44% no-repeat,
    linear-gradient(180deg, #fbf7f030, transparent 24%);
  --ac-hero-soft: #e7d9d4;
  --ac-hero-track: #211b1d;
  --ac-hero-fill: linear-gradient(180deg, #eda194, #d2776b 48%, #ad4d4a);
  --ac-hero-fill-highlight: inset 0 1px #ffe2d9a1;
  --ac-mastery-fallback: linear-gradient(114deg, #382d36, #57363d 62%, #71504e);
  --ac-mastery-icon-opacity: .18;
  color: #2a2524;
}
${hero} .ac-native-hero-brand {
  padding-block: .04em .23em;
  padding-inline-start: calc(var(--ac-nes-content-inset) + 1px);
  border-bottom-color: #73696087;
}
${hero} .ac-native-hero-wordmark {
  inline-size: clamp(5.5em, 32%, 8.3em);
}
${hero} .ac-native-hero-wordmark img { width: 100%; filter: none; }
${hero} .ac-native-hero-count {
  padding: .13em .44em; border: 1px solid #9a8f85; border-inline-start: .22em solid #a34a4e;
  border-radius: .15em; background: linear-gradient(180deg, #d8d0c6, #cec4ba);
  box-shadow: inset 0 1px #f4e9e2b0, 0 1px #faf2e680;
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .71em; padding: .47em var(--ac-nes-content-inset);
  border: 1px solid #776c69; border-radius: .18em; color: #fbf5ed;
  background: linear-gradient(180deg, #2e292c, #3a3337 28%, #312a2d 82%, #2b2428);
  box-shadow: inset 0 2px 6px #161115b5, 0 1px #f4e9e182;
}
${hero} .ac-native-hero-art {
  border: 1px solid #ad9f99; box-sizing: border-box; border-radius: .15em;
  box-shadow: 0 0 0 1px #251d20, 0 2px 5px #1a1718a8;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #1f191b; }
${hero} .ac-native-hero-progress > span { color: #f9dfd7; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .43em; border-radius: .08em;
  box-shadow: inset 0 1px 3px #150f12, 0 1px #e6b2a25c;
}
${hero} :is(.ac-nes-hero-mode, .ac-nes-hero-scope, .ac-nes-hero-points) { color: #e7d9d4; font-size: .88em; }
${hero} .ac-nes-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #f6e1d9;
}
${hero} .ac-nes-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  color: #fbf5ed; background: linear-gradient(#37363a, #28272b); border-color: #897a7c;
  border-radius: .19em; box-shadow: inset 0 1px #f1e2dd25;
}
${hero} .ac-native-hero-sets-count { color: #eadfd9; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #4f3036; border-color: #aa7b7f; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #654047; outline: 2px solid var(--ac-nes-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #ffddd6, 0 0 6px #e8998957;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #aa888aa3; border-radius: .19em;
  background: linear-gradient(162deg, #46363c, #382e35); box-shadow: inset 0 1px #f1d8d722;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #ede0da; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .14em; }
${hero}[data-layout="compact"] { --ac-nes-content-inset: .51em; padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-wordmark { inline-size: clamp(5.5em, 28%, 6em); }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding-block: .37em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] .ac-nes-hero-scope { flex-basis: 0; }
${hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em; color: #362d2b;
  border-color: #8e817a; background: linear-gradient(180deg, #d1c5ba, #c3b7aa);
  box-shadow: inset 0 1px #f2e8dd92;
}
${hero}[data-layout="compact"] > .ac-native-hero-latest :is(.ac-native-hero-latest-label, time) { color: #473c39; }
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
  --ac-rarity-accent: #ffd5ca;
  --ac-rarity-radius: 3px;
  --ac-rarity-surface: linear-gradient(155deg, #503a40, #32292c 60%, #402d33);
  --ac-rarity-reflection: linear-gradient(145deg, #ffe2d72e, transparent 48%);
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-glyph: linear-gradient(currentColor, currentColor);
  --ac-rarity-icon-mask: url("${nesController}");
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_NES_HERO_STYLE, NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeNesAchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const { subscribe, read } = nesAchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return enabled ? <AttachedNativeAchievementHero platform="nes" style={style} surface={surface}
    render={view => <NativeNesHeroContent {...props} {...view} />} /> : null;
}

export function NativeNesHeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="nes"
    logo={<img src={nintendoEntertainmentSystemLogo} alt="Nintendo Entertainment System" width={139} height={51} />}
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />} />;
}
