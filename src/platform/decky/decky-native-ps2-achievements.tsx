import { useSyncExternalStore, type ReactElement } from "react";
import ps2Wordmark from "./assets/achievement-badge/ps2.svg";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { PS2_CRYSTAL_ART } from "./decky-native-ps2-crystals";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-ps2-native-achievement-style", "ps2");

export function isNativePs2AchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  // Verified provider platform ID is authoritative. Older snapshots may carry only the console label.
  return platformId === undefined
    ? /^(?:playstation\s*2|ps2)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "21";
}

function Ps2StyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("ps2Style"), enabled, preference.set);
}

export function renderPs2StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <Ps2StyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_PS2_HERO_STYLE = `
[data-ac-native-achievement-hero="ps2"] {
  --ac-hero-edge: #879dff84;
  --ac-hero-shadow: inset 0 1px #b6ceff68, inset 0 0 0 1px #9fb6ff19,
    inset 0 -7px 21px -12px #5676ff, 0 4px 14px #05061990;
  --ac-hero-glass:
    radial-gradient(ellipse at 81% 128%, #423dd478, transparent 55%),
    radial-gradient(ellipse at 91% -38%, #7764ba55, transparent 58%),
    linear-gradient(174deg, #171630, #080813 54%, #161237);
  --ac-hero-reflection:
    radial-gradient(ellipse 52% 7% at 50% 0%, #b4cde872, transparent),
    radial-gradient(circle at 59% 30%, #edf8ff 0 1px, #76daff 2px, #284fff77 4px, transparent 10px),
    radial-gradient(circle at 65% 18%, #e5edff 0 1px, #76daff 2px, #284fff66 5px, transparent 13px),
    radial-gradient(circle at 66% 82%, #e5edff 0 1px, #76daff 2px, #284fff88 4px, transparent 11px),
    linear-gradient(180deg, #0d0f25 1%, #10102b72 24%, transparent 57%, #1713309c 95%),
    ${PS2_CRYSTAL_ART} right 5% bottom -.52em / min(43%, 27em) auto no-repeat;
}
[data-ac-native-achievement-hero="ps2"] .ac-native-hero-identity img {
  width: 6.35em;
  filter: drop-shadow(0 0 2px #76daffb8) drop-shadow(0 0 6px #284fff80);
}
.ac-ps2-hero-mode { color: #b9c9ed; font-size: .88em; }
[data-ac-native-achievement-hero="ps2"] .ac-native-hero-set-trigger {
  border-color: #9cafff45; background: #11122ee0;
}
[data-ac-native-achievement-hero="ps2"] .ac-native-hero-set-trigger:is(.gpfocus,:focus-visible) {
  border-color: #b0cbff; background: #263b76;
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_PS2_HERO_STYLE,
].join("\n");

export function NativePs2AchievementSummary({ surface, ...props }: NativeRaAchievementHeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="ps2" style={style} surface={surface}
    render={view => <NativePs2HeroContent {...props} {...view} />} /> : null;
}

export function NativePs2HeroContent(props: NativeRaAchievementHeroProps & NativeAchievementHeroView): ReactElement {
  return <NativeRaAchievementHeroContent {...props} platform="ps2"
    logo={<img src={ps2Wordmark} alt="PlayStation 2" width={808} height={138} />} />;
}
