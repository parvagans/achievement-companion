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
  --ac-ps2-focus: #c5cbff;
  --ac-ps2-crystal-size: min(39%, 20em);
  --ac-hero-edge: #696fa0;
  --ac-hero-radius: .28em;
  --ac-hero-soft: #c8d1ef;
  --ac-hero-shadow: inset 0 1px #b2bfff73, inset 0 -3px #050610, 0 5px 13px #05050ba6;
  --ac-hero-glass:
    radial-gradient(ellipse at 63% 110%, #29275167, transparent 64%),
    linear-gradient(167deg, #1a1b2b 0%, #10111c 49%, #0c0d19);
  --ac-hero-reflection:
    linear-gradient(90deg, transparent, #9fb8ff86 43%, #5085f875 86%, transparent)
      right .75em top .16em / 6.4em 1px no-repeat,
    repeating-linear-gradient(0deg, #07081275 0 2px, #8796bd1f 2px 3px, transparent 3px 6px)
      right .36em top / 6.4em 100% no-repeat,
    linear-gradient(180deg, #d6dcff13, transparent 31%);
  --ac-hero-track: #0c1022;
  --ac-hero-fill: linear-gradient(180deg, #a2b9ff 0%, #6689ee 48%, #4f58bc);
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
  padding: .13em .46em; border: 1px solid #6f79a9; border-radius: .21em;
  background: linear-gradient(167deg, #22243f, #16172a); box-shadow: inset 0 1px #9faefa48;
}
${hero} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .71em; padding: .47em .61em;
  border: 1px solid #66709c; border-radius: .24em;
  background:
    linear-gradient(99deg, #14162a 15%, #17182bce 57%, #16152c69 79%, #17172a96),
    ${PS2_CRYSTAL_ART} right 3% bottom -.42em / var(--ac-ps2-crystal-size) auto no-repeat,
    #111224;
  box-shadow: inset 0 2px 6px #070914b0, 0 1px #a0b0ea38;
}
${hero} .ac-native-hero-art {
  border: 1px solid #8797d2; border-radius: .2em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #11162a, 0 2px 5px #090a17af;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0e1122; }
${hero} .ac-native-hero-progress > span { color: #e3e9ff; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .42em; border-radius: .11em;
  box-shadow: inset 0 1px 3px #080915, 0 1px #9eabee69, 0 0 .26em #6b83e843;
}
${hero} :is(.ac-ps2-hero-mode, .ac-ps2-hero-scope, .ac-ps2-hero-points) { color: #c8d1ef; font-size: .88em; }
${hero} .ac-ps2-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #e1e6ff;
}
${hero} .ac-ps2-hero-points { font-variant-numeric: tabular-nums; }
${hero} ${setControls} {
  color: #f2f3ff; border: 1px solid #6f79a9; border-radius: .22em;
  background: linear-gradient(161deg, #22233c, #17182d); box-shadow: inset 0 1px #b8c2f530;
}
${hero} .ac-native-hero-sets-count { color: #d3dcf9; }
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${hero} .ac-native-hero-set[aria-pressed="true"] { background: #302d55; border-color: #9799d0; }
${hero} ${setControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: #384372; outline: 2px solid var(--ac-ps2-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f0edff, 0 0 6px #92a4f363;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #8591c68b; border-radius: .24em;
  background: linear-gradient(159deg, #27293f, #1a1b30); box-shadow: inset 0 1px #c5caff24;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #d6ddf7; }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${hero}[data-layout="compact"] { --ac-ps2-crystal-size: min(30%, 11.5em); padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] .ac-ps2-hero-scope { flex-basis: 0; }
${hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em;
  background: linear-gradient(164deg, #222438, #191b2b);
}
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
  --ac-rarity-accent: #d3dcff;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(151deg, #303453, #202437 62%, #292943);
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
    renderMastery={models => <NativeAchievementMasteryFoil host={props.host} models={models} />} />;
}
