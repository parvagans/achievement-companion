import { Toggle } from "@decky/ui";
import { useSyncExternalStore, type ReactElement } from "react";
import gogLogo from "../../assets/achievement-badge/gog.svg";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroLatest,
  NativeAchievementHeroPlaytime, latestNativeHeroUnlock,
  type NativeAchievementHeroSteamDetails,
} from "../../decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "../../decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "../../decky-native-console-achievement-backdrop";
import { NATIVE_CONSOLE_FOCUSED_ROW } from "../../decky-native-console-achievement-markers";
import { createNativeConsoleStylePreference } from "../../decky-native-console-style-preference";
import type { RenderNativeAchievementToggle } from "../../decky-native-ra-achievement-pinning";
import type { NativeSteamAchievements } from "../../decky-native-steam-achievement-types";
import { formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";

const preference = createNativeConsoleStylePreference("ac-gog-native-achievement-style", "gog");

function GogStyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("gogStyle"), enabled, preference.set);
}

export function renderGogStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <GogStyleToggle renderToggle={renderToggle} />;
}

export function GogOverlayStyleToggle(): ReactElement {
  return renderGogStyleToggle((label, value, onChange) => <div role="group" aria-label={label}
    style={{ display: "flex", alignItems: "center", gap: ".45em", fontSize: ".85em" }}>
    <span>{label}</span>
    <Toggle value={value} onChange={onChange} />
  </div>);
}

const pane = '[data-ac-console-achievement-page="gog"]';
const frame = '[data-ac-console-achievement-frame="gog"]';
const hero = '[data-ac-native-achievement-hero="gog"]';
const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS, `
${pane}, ${frame} {
  --ac-console-header-color: #100d18;
  --ac-console-backdrop-color: #100d18;
  --ac-console-backdrop-image: radial-gradient(ellipse at 93% -12%, #432077 0%, transparent 58%),
    linear-gradient(160deg, #1d1330, #100d18 65%);
}
${pane} {
  --ac-row-radius: .42em;
  --ac-row-glass: #241735;
  --ac-row-surface: linear-gradient(104deg, #302047, #241735 63%, #38245a);
  --ac-row-edge: inset 0 0 0 2px #c5abff, inset .24em 0 #9769ff;
  --ac-row-reflection: linear-gradient(180deg, #eeceff18, transparent 56%);
}
${pane} [data-tableindex][tabindex]:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) {
  background-color: #15111ebd;
  border-color: #c8afff25;
}
${hero} {
  --ac-hero-edge: #ac90ee79;
  --ac-hero-shadow: inset 0 1px #e8d8ff3b, 0 4px 14px #10071eaa;
  --ac-hero-glass: linear-gradient(115deg, #211631 20%, #2d184e 72%, #42227f);
  --ac-hero-reflection: radial-gradient(ellipse 75% 180% at 96% 141%, transparent 67%, #c4a4ff39 68%, transparent 69%,
    transparent 74%, #b391ff42 75%, transparent 76%), linear-gradient(163deg, #f8e9ff1a, transparent 42%);
  --ac-hero-track: #100d19;
  --ac-hero-fill: linear-gradient(90deg, #7841f0, #c0a3ff);
  --ac-hero-fill-highlight: inset 0 1px #f7eaff5c;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img { inline-size: 2.85em; block-size: 1.8em; object-fit: contain; filter: none; }
${hero} .ac-native-hero-metadata { color: #decff7; }
`].join("\n");

export function GogAchievementsStyle({ model, steamDetails, surface }: {
  readonly model: NativeSteamAchievements;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
  readonly surface?: NativeAchievementHeroSurface | undefined;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  if (!enabled) return null;
  const { nAchieved, nTotal } = model;
  const latest = latestNativeHeroUnlock([model]);
  return <AttachedNativeAchievementHero platform="gog" style={style} surface={surface} render={({ host, layout, hardware }) => {
    const locale = readNativeSteamLocale(host.pane.ownerDocument.defaultView ?? undefined);
    return <NativeAchievementHero platform="gog" layout={layout} hardware={hardware} title={host.title}
      logo={<img src={gogLogo} alt="GOG" />} label={t("achievements", undefined, locale)}
      artwork={host.artwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails?.portraitArtwork}
      progress={{
        earned: nAchieved, total: nTotal, label: t("achievementProgress", { earned: nAchieved, total: nTotal }, locale),
        percent: formatNativeSteamPercent(nTotal === 0 ? 0 : nAchieved / nTotal, locale),
      }} metadata={steamDetails?.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
      metrics={null} latest={latest && <NativeAchievementHeroLatest row={latest} label={t("latestAchievement", undefined, locale)} />} />;
  }} />;
}
