import { useSyncExternalStore, type ReactElement } from "react";
import nintendo64Logo from "./assets/achievement-badge/nintendo-64.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { formatNativeSteamNumber, nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-n64-native-achievement-style", "n64");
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
${hero} {
  --ac-hero-edge: #9798a1;
  --ac-hero-radius: .82em .82em .4em .4em;
  --ac-hero-shadow: inset 0 2px #cfd1d963, inset 0 -3px #181920, 0 5px 14px #07070ab8;
  --ac-hero-glass:
    radial-gradient(ellipse at 2% -10%, #a9a7a48a, transparent 62%),
    linear-gradient(173deg, #626370, #41434e 38%, #303139 80%, #272830);
  --ac-hero-reflection:
    repeating-linear-gradient(104deg, transparent 0 2px, #d5d9ec07 2px 3px),
    linear-gradient(137deg, transparent 79%, #9296a72b 79.12%, #686b7838 88%, #acafbd1c 88.15%),
    linear-gradient(180deg, #c0c1c92b, transparent 26%);
  color: #f7f6f2;
}
${hero} .ac-native-hero-brand { border-color: #b7b9c84a; }
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img {
  width: 2.45em; height: auto; filter: none; box-sizing: content-box;
  padding: .14em .22em; background: #f0eff0; border-radius: .18em;
  box-shadow: 0 1px 2px #17192199;
}
${hero} .ac-native-hero-art {
  border: .23em solid #202128; border-radius: .32em; box-sizing: border-box;
  box-shadow: 0 1px #9698a3, inset 0 0 0 1px #111217, 0 2px 7px #14141ab5;
}
${hero} .ac-native-hero-progress progress {
  height: .47em; border-radius: .16em;
  box-shadow: inset 0 1px 3px #050509, 0 1px #a0a4b166;
}
${hero} :is(.ac-n64-hero-mode, .ac-n64-hero-points) { color: #e3e3ed; font-size: .88em; }
${hero} .ac-n64-hero-points { font-variant-numeric: tabular-nums; }
${hero} .ac-native-hero-set-trigger {
  background: linear-gradient(#424552, #272932); border-color: #969bab7a;
}
${hero} .ac-native-hero-set-trigger:is(.gpfocus,:focus-visible) {
  background: #294779; border-color: #91bbff;
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_N64_HERO_STYLE,
].join("\n");

type N64HeroProps = Omit<NativeRaAchievementHeroProps, "subsets"> & { readonly subsets?: readonly NativeRaAchievementSet[] | undefined };

export function NativeN64AchievementSummary({ surface, ...props }: N64HeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="n64" style={style} surface={surface}
    render={view => <NativeN64HeroContent {...props} {...view} />} /> : null;
}

export function NativeN64HeroContent(props: N64HeroProps & NativeAchievementHeroView): ReactElement {
  const rows = [props.projection, ...(props.subsets?.map(set => set.projection) ?? [])].flatMap(game => game.achievements);
  let total = 0;
  let earned = 0;
  let complete = rows.length > 0;
  for (const row of rows) {
    if (row.points === undefined) {
      complete = false;
      break;
    }
    total += row.points;
    if (row.isUnlocked) earned += row.points;
  }
  const points = complete && total > 0 && <span className="ac-n64-hero-points">
    {t("points")} · {formatNativeSteamNumber(earned)} / {formatNativeSteamNumber(total)}
  </span>;
  return <NativeRaAchievementHeroContent {...props} platform="n64" extraMetrics={points}
    logo={<img src={nintendo64Logo} alt="Nintendo 64" width={340} height={294} />} />;
}
