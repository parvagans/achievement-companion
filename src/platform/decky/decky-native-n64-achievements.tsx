import { useSyncExternalStore, type ReactElement } from "react";
import nintendo64Logo from "./assets/achievement-badge/nintendo-64.svg";
import n64Controller from "./assets/achievement-badge/n64-controller.svg";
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

const preference = createNativeConsoleStylePreference("ac-n64-native-achievement-style", "n64");
export { preference as n64AchievementStylePreference };
const hero = '[data-ac-native-achievement-hero="n64"]';

export function isNativeN64AchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:nintendo\s*64|n64)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "2";
}

function N64StyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("n64Style"), enabled, preference.set);
}

export function renderN64StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <N64StyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_N64_HERO_STYLE = `
[data-ac-console-achievement-page="n64"], ${hero} {
  --ac-rarity-icon-mask: url("${n64Controller}");
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
}
${hero} {
  --ac-n64-molded-focus: #8dbaff;
  --ac-hero-edge: #777d83;
  --ac-hero-radius: 1.05em 1.05em .35em .35em;
  --ac-hero-shadow: inset 0 1px #b3b5b550, inset 0 -3px #0e1012c9, 0 4px 10px #0008;
  --ac-hero-glass: linear-gradient(172deg, #50555c, #353940 43%, #23262c);
  --ac-hero-reflection:
    linear-gradient(90deg, transparent 7%, #b4bab619 7% 93%, transparent 93%) top .28em center / 100% 1px no-repeat,
    linear-gradient(164deg, #8a928b18, transparent 45%);
  --ac-hero-track: #121618;
  --ac-hero-fill: linear-gradient(180deg, #adf598, #60c477 46%, #379e58);
  --ac-hero-fill-highlight: inset 0 1px #d1ffb85c;
  --ac-n64-meter-height: .56em;
  --ac-n64-meter-ticks: repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), #101b20a8 calc(10% - 1px) 10%);
  --ac-hero-soft: #d0d5d1;
  color: #f6f6ed;
}
${hero} .ac-native-hero-brand { border: 0; padding-block-end: 0; }
${hero} .ac-native-hero-identity { gap: .55em; }
${hero} .ac-native-hero-wordmark { position: relative; inline-size: 2.19em; block-size: 2.1em; overflow: hidden; }
/* Show the original colored N from the transparent, combined N and wordmark artwork. */
${hero} .ac-native-hero-wordmark img {
  position: absolute; inset: -.5em auto auto 50%; width: 2.94em; max-width: none; height: auto;
  transform: translateX(-50%); filter: drop-shadow(0 1px 1px #0008);
}
${hero} .ac-native-hero-count {
  padding: .18em .55em;
  border: 1px solid #181a1d; border-radius: .25em;
  background: #1b1f24; box-shadow: inset 0 2px 3px #0006, 0 1px #c2c7ca42;
  font-variant-numeric: tabular-nums;
}
${hero} .ac-native-hero-count::before {
  content: ""; display: inline-block; vertical-align: middle;
  inline-size: 1.24em; block-size: .78em; margin-inline-end: .5em;
  transform: skewX(-14deg);
  background: linear-gradient(90deg, #499fff 20%, transparent 20% 27%, #69d773 27% 47%,
    transparent 47% 54%, #ffcf46 54% 74%, transparent 74% 81%, #ff6254 81%);
}
${hero} .ac-native-hero-body {
  gap: .78em; padding: .62em .7em;
  border: 1px solid #181b1e; border-radius: .31em;
  background: linear-gradient(145deg, #30363c, #1a1e23 66%, #212830);
  box-shadow: inset 0 2px 4px #0d101186, 0 1px #b4b8b830;
}
${hero} .ac-native-hero-art {
  border: 1px solid #656968; border-radius: .2em;
  box-shadow: 0 0 0 .11em #171a1c, 0 2px 5px #090a0d8c;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0d0f11; }
${hero} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${hero} .ac-native-hero-progress > span { grid-area: 1 / 2; color: #b6f4bf; font-weight: 700; }
${hero} :is(.ac-native-hero-progress progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%;
  height: var(--ac-n64-meter-height); border-radius: .13em;
  box-shadow: inset 0 1px 3px #050509, 0 1px #a0a4b166;
}
${hero} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: var(--ac-n64-meter-height); border-radius: .13em;
  pointer-events: none; background: var(--ac-n64-meter-ticks);
}
${hero} :is(.ac-n64-hero-mode, .ac-n64-hero-points) { color: #cdd3cc; font-size: .88em; }
${hero} .ac-n64-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #b6dafe; font-size: .88em;
}
${hero} .ac-n64-hero-points { font-variant-numeric: tabular-nums; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  background: linear-gradient(#383d41, #2a2e33); border-color: #4a5157;
  border-radius: .25em; color: #f6f6ed;
}
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); overflow-wrap: anywhere; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #284975; box-shadow: inset 0 0 0 1px #c9e2ff; border-color: var(--ac-n64-molded-focus); outline: none;
}
${hero} .ac-native-hero-set[aria-pressed="true"] { border-color: var(--ac-n64-molded-focus); }
${hero}[data-layout="compact"] { padding: .32em .62em .43em; }
${hero}[data-layout="compact"] .ac-native-hero-body {
  margin-block-start: .25em; padding: .43em .52em; gap: .59em;
}
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; min-inline-size: 0;
  padding: .38em .55em;
  border: 1px solid #606b76; border-radius: .4em;
  background: linear-gradient(118deg, #303942, #1c232a);
  box-shadow: inset 0 1px #ffffff18, 0 2px 3px #0005;
}
${hero} .ac-native-hero-latest-label { font-weight: 650; color: #c7e1ff; }
${hero} .ac-native-hero-latest-content { min-inline-size: 0; gap: .45em; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .18em; box-shadow: 0 0 0 1px #ffffff42; }
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_N64_HERO_STYLE,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS,
  NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativeN64AchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="n64" style={style} surface={surface}
    render={view => <NativeN64HeroContent {...props} {...view} />} /> : null;
}

export function NativeN64HeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="n64"
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />}
    logo={<img src={nintendo64Logo} alt="Nintendo 64" width={340} height={294} />} />;
}
