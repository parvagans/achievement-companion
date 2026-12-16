import { Toggle } from "@decky/ui";
import { useSyncExternalStore, type ReactElement } from "react";
import gogLogo from "../../assets/achievement-badge/gog.svg";
import unlockedLock from "../../assets/unlocked-lock.svg";
import { NativeAchievementUnlockTime } from "../../decky-native-achievement-dates";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroLatest,
  NativeAchievementHeroPlaytime, latestNativeHeroUnlock,
  type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView,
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
export const NATIVE_GOG_HERO_STYLE = `
${pane}, ${frame} {
  --ac-console-header-color: #151020;
  --ac-console-backdrop-color: #151020;
  --ac-console-backdrop-image:
    radial-gradient(ellipse at 93% -12%, #4f2785 0%, transparent 61%),
    linear-gradient(151deg, #231636, #151020 67%);
}
${pane} {
  --ac-native-achievement-control-focus: #d6bcff;
  --ac-native-achievement-control-fill: #3a245b;
  --ac-row-radius: .5em;
  --ac-row-glass: #2b1d3d;
  --ac-row-soft: #e3d6f7;
  --ac-row-surface: linear-gradient(108deg, #3d275b, #2d1d44 55%, #3b245f);
  --ac-row-edge: inset 0 0 0 2px #d6bcff;
  --ac-row-reflection: linear-gradient(156deg, #ddbdff24, transparent 50%);
}
${pane} :where([data-tableindex][tabindex]:not([${NATIVE_CONSOLE_FOCUSED_ROW}])) {
  background-color: #21172dd9;
  box-shadow: inset 0 -1px #b58add29;
}
${pane}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  --ac-hero-edge: #ad89dc9c;
  --ac-hero-radius: .65em;
  --ac-hero-soft: #e3d6f7;
  --ac-hero-shadow: inset 0 1px #ecd6ff52, inset 0 -1px #180d28b5, 0 4px 13px #130a1ebb;
  --ac-hero-glass: linear-gradient(108deg, #261936, #362053 57%, #542d89);
  --ac-hero-reflection:
    radial-gradient(ellipse 73% 190% at 105% 160%,
      transparent 67%, #d7bcff47 68%, transparent 69%, transparent 76%, #d7bcff2b 77%, transparent 78%),
    radial-gradient(ellipse 53% 126% at 100% -12%, #a362fb53, transparent 84%),
    linear-gradient(156deg, #f2dfff21, transparent 43%);
  --ac-hero-track: #190e28;
  --ac-hero-fill: linear-gradient(90deg, #9259ef, #c99af9 84%, #e8c7ff);
  --ac-hero-fill-highlight: inset 0 1px #f8e4ff91;
  color: #fbf5ff;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-native-hero-wordmark img { inline-size: 1.85em; block-size: 1.85em; object-fit: contain; filter: none; }
${hero} .ac-native-hero-brand { padding-block-end: .22em; border-bottom-color: #ddbeff58; }
${hero} .ac-native-hero-count {
  color: #f0dfff; padding: .12em .5em; border: 1px solid #d5adff82; border-radius: .38em;
  background: #26153bba;
}
${hero} .ac-native-hero-body {
  padding: .47em .62em; border: 1px solid #a87ddb71; border-radius: .5em;
  background: linear-gradient(143deg, #28193cbf, #20142ec2 65%, #3a2158b0);
  box-shadow: inset 0 2px 6px #160e26cf, 0 1px #d1aaff3b;
}
${hero} .ac-native-hero-art {
  border: 1px solid #c8a9f3a5; border-radius: .32em; box-sizing: border-box;
  box-shadow: 0 1px 5px #150b22ca;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #1e112f; }
${hero} .ac-native-hero-progress > span { color: #efdcff; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .41em;
  box-shadow: inset 0 1px 3px #120a1f, 0 1px #d5adff54, 0 0 .26em #c890ff43;
}
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #b691e487; border-radius: .4em;
  background: linear-gradient(149deg, #392451, #302044 74%, #3c2560); box-shadow: inset 0 1px #edd4ff35;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: var(--ac-hero-soft); }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .18em; }
${hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-wordmark img { inline-size: 1.56em; block-size: 1.56em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .32em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .53em;
  margin-block-start: .22em; padding-block: .16em;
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
`;

const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_GOG_HERO_STYLE].join("\n");

export function GogHeroContent({ host, layout, hardware, model, steamDetails }: NativeAchievementHeroView & {
  readonly model: NativeSteamAchievements;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
}): ReactElement {
  const locale = readNativeSteamLocale(host.pane.ownerDocument.defaultView ?? undefined);
  const { nAchieved, nTotal } = model;
  const latest = latestNativeHeroUnlock([model]);
  const latestCard = latest === undefined ? undefined : <NativeAchievementHeroLatest row={latest}
    label={t("latestAchievement", undefined, locale)} renderDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />} />;
  const portraitArtwork = steamDetails?.portraitArtwork;
  const preferPortrait = portraitArtwork !== undefined && host.artwork?.startsWith("data:") === true;
  return <NativeAchievementHero platform="gog" layout={layout} hardware={hardware} title={host.title}
    logo={<img src={gogLogo} alt="GOG" />} label={t("achievements", undefined, locale)}
    artwork={preferPortrait ? portraitArtwork : host.artwork} artworkIsPortrait={preferPortrait || host.portrait}
    portraitArtwork={portraitArtwork} fallbackArtwork={preferPortrait ? host.artwork : portraitArtwork}
    progress={{
      earned: nAchieved, total: nTotal, label: t("achievementProgress", { earned: nAchieved, total: nTotal }, locale),
      percent: formatNativeSteamPercent(nTotal > 0 ? nAchieved / nTotal : 0, locale),
    }}
    metadata={steamDetails?.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
    metrics={null} latest={latestCard} compactLatest={latestCard} />;
}

export function GogAchievementsStyle({ model, steamDetails, surface }: {
  readonly model: NativeSteamAchievements;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
  readonly surface?: NativeAchievementHeroSurface | undefined;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  if (!enabled) return null;
  return <AttachedNativeAchievementHero platform="gog" style={style} surface={surface}
    render={view => <GogHeroContent {...view} model={model} steamDetails={steamDetails} />} />;
}
