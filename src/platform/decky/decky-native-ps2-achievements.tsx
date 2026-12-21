import { useSyncExternalStore, type ReactElement } from "react";
import ps2Wordmark from "./assets/achievement-badge/ps2.svg";
import ps2Controller from "./assets/achievement-badge/ps2-controller.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NativeRaSetProgressHeroContent, type NativeRaSetProgressHeroProps } from "./decky-native-ra-set-progress-hero";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS } from "./decky-native-ra-achievement-controls";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { PS2_CRYSTAL_ART } from "./decky-native-ps2-crystals";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

export const ps2AchievementStylePreference = createNativeConsoleStylePreference("ac-ps2-native-achievement-style", "ps2");
const hero = '[data-ac-native-achievement-hero="ps2"]';
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps2"]`;
const setControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export function isNativePs2AchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  // Verified provider platform ID is authoritative. Older snapshots may carry only the console label.
  return platformId === undefined
    ? /^(?:playstation\s*2|ps2)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "21";
}

function Ps2StyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const { subscribe, read, set } = ps2AchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return renderToggle(t("ps2Style"), enabled, set);
}

export function renderPs2StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <Ps2StyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_PS2_HERO_STYLE = `
${hero}, ${page} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  --ac-ps2-focus: #e1fbff;
  --ac-ps2-crystal-size: min(39%, 20em);
  --ac-hero-edge: #637bca;
  --ac-hero-radius: .28em;
  --ac-hero-soft: #c8d1ef;
  --ac-hero-shadow: inset 0 1px #b2bfff73, inset 0 -3px #050610, 0 5px 13px #05050ba6;
  --ac-hero-glass:
    radial-gradient(ellipse at 63% 110%, #314fe485, transparent 64%),
    linear-gradient(167deg, #111537 0%, #080b20 49%, #02030c);
  --ac-hero-reflection:
    linear-gradient(90deg, transparent, #9fb8ff86 43%, #5085f875 86%, transparent)
      right .75em top .16em / 6.4em 1px no-repeat,
    repeating-linear-gradient(0deg, #07081275 0 2px, #8796bd1f 2px 3px, transparent 3px 6px)
      right .36em top / 6.4em 100% no-repeat,
    linear-gradient(180deg, #d6dcff13, transparent 31%);
  --ac-hero-track: #030613;
  --ac-hero-fill: linear-gradient(90deg, #5545ed, #337dff 55%, #66e4ff 95%, #d7fdff);
  --ac-hero-fill-highlight: inset 0 1px #dce5ffad;
  --ac-mastery-fallback: linear-gradient(111deg, #1c2450, #282665 61%, #473a77);
  --ac-mastery-icon-opacity: .18;
  color: #f2f3ff;
}
${hero} .ac-native-hero-brand { padding-block-end: .23em; border-bottom-color: #8391ca70; }
${hero} .ac-native-hero-identity img {
  width: 6.35em;
  filter: drop-shadow(0 0 2px #94cbffa8) drop-shadow(0 0 5px #4e6eff71);
}
${hero} .ac-native-hero-count {
  display: inline-flex; align-items: center; gap: .55em; padding: .13em .46em .13em .68em; border: 1px solid #6f79a9; border-radius: .21em;
  background: linear-gradient(167deg, #16295c, #060e28); box-shadow: inset 0 1px #9faefa48;
}
${hero} .ac-native-hero-count::before {
  content: ""; flex: none; width: .84em; height: .84em;
  background:
    radial-gradient(circle at 50% 11%, #f2ffff 8%, transparent 13%),
    radial-gradient(circle at 78% 22%, #aafaff 8%, transparent 13%),
    radial-gradient(circle at 89% 50%, #56cfff 8%, transparent 13%),
    radial-gradient(circle at 78% 78%, #4397ff 8%, transparent 13%),
    radial-gradient(circle at 50% 89%, #727eff 8%, transparent 13%),
    radial-gradient(circle at 22% 78%, #8e91ff 8%, transparent 13%),
    radial-gradient(circle at 11% 50%, #7ecfff 8%, transparent 13%),
    radial-gradient(circle at 22% 22%, #83eaff 8%, transparent 13%);
  filter: drop-shadow(0 0 .1em #369eff);
}
${hero}:has(.ac-ps2-mastered) {
  --ac-hero-edge: #b6eaff;
  --ac-hero-fill: linear-gradient(110deg, #85afff, #91faff 34%, #f2efff 56%, #c1a0ff 85%, #fbecff);
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .71em; padding: .47em .61em;
  border: 1px solid #66709c; border-radius: .24em;
  background:
    linear-gradient(99deg, #080b1b 12%, #090e27dc 42%, #11194655 67%, #040a22b8),
    ${PS2_CRYSTAL_ART} right 22% bottom -.42em / var(--ac-ps2-crystal-size) auto no-repeat,
    #080b21;
  box-shadow: inset 0 2px 6px #070914b0, 0 1px #a0b0ea38;
}
${hero} .ac-native-hero-art {
  border: 1px solid #8797d2; border-radius: .2em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #11162a, 0 2px 5px #090a17af;
}
${hero} .ac-native-hero-title { font-weight: 600; letter-spacing: .018em; text-shadow: 0 1px 3px #010416, 0 0 .5em #649aff66; }
${hero} .ac-native-hero-progress > span { color: #e3e9ff; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .5em; border-radius: .06em;
  box-shadow: inset 0 1px 3px #080915, 0 1px #9eabee69, 0 0 .26em #4198ff85;
}
${hero} :is(.ac-ps2-hero-mode, .ac-ps2-hero-scope, .ac-ps2-hero-points) { color: #c8d1ef; font-size: .88em; }
${hero} .ac-ps2-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #e1e6ff;
}
${hero} .ac-ps2-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  color: #f2f3ff; border: 1px solid #6f79a9; border-radius: .22em;
  background: linear-gradient(161deg, #1b2b5e, #090e29); box-shadow: inset 0 1px #b8c2f530;
}
${hero} .ac-native-hero-sets-count { color: #d3dcf9; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #263a80; border-color: #9799d0; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #194e98; outline: 2px solid var(--ac-ps2-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f0edff, 0 0 6px #92a4f363;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #759effa6; border-radius: .24em;
  background: linear-gradient(159deg, #172959e6, #050a20e6); box-shadow: inset 0 1px #c5caff24;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #d6ddf7; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${hero}[data-layout="compact"] { --ac-ps2-crystal-size: min(30%, 11.5em); padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] .ac-ps2-hero-scope { flex-basis: 0; }
html ${page} {
  --ac-rarity-accent: #bdefff;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(151deg, #23458a, #081334 62%, #131947);
  --ac-rarity-reflection: linear-gradient(147deg, #d2d7ff32, transparent 47%);
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-glyph: linear-gradient(currentColor, currentColor);
  --ac-rarity-icon-mask: url("${ps2Controller}");
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_PS2_HERO_STYLE,
  NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS,
  NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS,
].join("\n");

export function NativePs2AchievementSummary({ surface, ...props }: NativeRaSetProgressHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const { subscribe, read } = ps2AchievementStylePreference;
  const enabled = useSyncExternalStore(subscribe, read, read);
  return enabled ? <AttachedNativeAchievementHero platform="ps2" style={style} surface={surface}
    render={view => <NativePs2HeroContent {...props} {...view} />} /> : null;
}

export function NativePs2HeroContent(props: NativeRaSetProgressHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaSetProgressHeroContent {...props} platform="ps2"
    logo={<img src={ps2Wordmark} alt="PlayStation 2" width={808} height={138} />}
    renderMastery={models => <>
      <NativeAchievementMasteryFoil host={props.host} models={models} />
      <span className="ac-ps2-mastered" hidden />
    </>} />;
}
