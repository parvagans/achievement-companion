import { Toggle } from "@decky/ui";
import { useLayoutEffect, useSyncExternalStore, type ReactElement } from "react";
import {
  AttachedNativeAchievementHero, latestNativeHeroUnlock, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero,
  NativeAchievementHeroLatest, NativeAchievementHeroPlaytime,
  type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView,
} from "../../decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "../../decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "../../decky-native-console-achievement-backdrop";
import { NATIVE_CONSOLE_FOCUSED_ROW } from "../../decky-native-console-achievement-markers";
import { createNativeConsoleStylePreference } from "../../decky-native-console-style-preference";
import { observeNativeGamerscoreRows } from "../../decky-native-gamerscore-rows";
import type { RenderNativeAchievementToggle } from "../../decky-native-ra-achievement-pinning";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import type { XboxNetworkProjection } from "./projection";
import { XboxNetworkSymbol } from "./symbol";

const preference = createNativeConsoleStylePreference("ac-xbox-network-native-achievement-style", "graphite-green");

function XboxNetworkStyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("xboxNetworkStyle"), enabled, preference.set);
}

export function renderXboxNetworkStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <XboxNetworkStyleToggle renderToggle={renderToggle} />;
}

export function XboxNetworkOverlayStyleToggle(): ReactElement {
  return renderXboxNetworkStyleToggle((label, value, onChange) => <div role="group" aria-label={label}
    style={{ display: "flex", alignItems: "center", gap: ".45em", fontSize: ".85em", maxWidth: "100%" }}>
    <span>{label}</span>
    <Toggle value={value} onChange={onChange} />
  </div>);
}

const pane = '[data-ac-console-achievement-page="xbox-network"]';
const frame = '[data-ac-console-achievement-frame="xbox-network"]';
const hero = '[data-ac-native-achievement-hero="xbox-network"]';
const row = ':is([data-tableindex][tabindex], [data-ac-xbox-network-row])';

const graphiteGreen = `
${pane}, ${frame} {
  --ac-console-header-color: #111416;
  --ac-console-backdrop-color: #111416;
  --ac-console-backdrop-image:
    radial-gradient(ellipse at 87% 1%, #283e2e 0%, transparent 58%),
    linear-gradient(155deg, #1d2225, #111416 73%);
}
${pane} {
  --ac-row-radius: .42em;
  --ac-row-glass: #212a24;
  --ac-row-surface: linear-gradient(110deg, #26322a, #212a24 52%, #2d4032);
  --ac-row-edge: inset 0 0 0 2px #92eaa1;
  --ac-row-reflection: none;
}
${hero} {
  --ac-hero-edge: #526457;
  --ac-hero-radius: .55em;
  --ac-hero-shadow: inset 0 1px #e4f6e414, 0 4px 14px #080b0a7d;
  --ac-hero-glass: linear-gradient(112deg, #292e30, #1d2325 57%, #202e25);
  --ac-hero-reflection: linear-gradient(150deg, #c4d4cb13, transparent 41%);
  --ac-hero-track: #101711;
  --ac-hero-fill: linear-gradient(90deg, #50ab65, #92eaa1);
  --ac-hero-fill-highlight: inset 0 1px #e3ffe861;
  color: #f0f4f1;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; gap: .45em; color: #a5e8ae; }
${hero} [data-ac-xbox-network-symbol] { width: 1.18em; height: 1.18em; }
${hero} .ac-native-hero-brand { border-color: #c6e7c331; }
${hero} .ac-native-hero-metadata { color: #bed0c4; }
${hero}::after {
  content: ""; z-index: -1; position: absolute; inset: 0 0 0 55%; pointer-events: none;
  background: radial-gradient(circle, #a5e8ae44 1px, transparent 1.4px) 0 0 / 8px 8px;
  mask-image: linear-gradient(110deg, transparent 7%, #000 84%);
  opacity: .46;
}
${hero} [data-ac-xbox-network-hero-score] {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .22em .55em;
  color: #c1d5c6; font-size: .86em; font-variant-numeric: tabular-nums;
}
${hero} [data-ac-xbox-network-hero-score] strong { color: #a5e8ae; font-size: 1.23em; white-space: nowrap; }
${hero}[data-layout="expanded"] .ac-native-hero-main {
  display: grid; grid-template-columns: minmax(0, 1fr) max-content; column-gap: 1em;
}
${hero}[data-layout="expanded"] .ac-native-hero-main > :not(.ac-native-hero-metrics) { grid-column: 1; }
${hero}[data-layout="expanded"] .ac-native-hero-metrics {
  grid-column: 2; grid-row: 1 / span 3; align-self: center; margin: 0;
}
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] {
  min-width: 9.5em; padding: .5em .8em; text-align: end; justify-content: flex-end;
  border: 1px solid #536a59; border-radius: .45em; background: #19241d;
}
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] strong { font-size: 1.65em; }
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] > :last-child { flex-basis: 100%; }
${pane} [data-index] > [style*="--background: var(--color-greyneutral-4)"] { background-color: transparent; }
${pane} :where(${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}])) {
  background-color: #1b2022; box-shadow: inset 0 -1px #77867c38;
}
${pane} [data-ac-xbox-network-row] { border-radius: var(--ac-row-radius); }
${pane} [data-ac-xbox-network-score-badge] {
  display: inline-block; margin-inline-end: .55em; padding-inline: .5em;
  border: 1px solid #607367; border-radius: .35em;
  color: #c5d6ca; background: #222b26; font-weight: 650;
  white-space: nowrap; font-variant-numeric: tabular-nums;
}
${pane} [data-ac-xbox-network-row="earned"] [data-ac-xbox-network-score-badge] {
  color: #a5e8ae; background: #1c3023;
}
`;

const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS, graphiteGreen].join("\n");

export function XboxNetworkHeroContent({ host, layout, hardware, projection, steamDetails }: NativeAchievementHeroView & {
  readonly projection: XboxNetworkProjection;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
}): ReactElement {
  const { model, gamerscore, artworkUrl } = projection;
  const locale = readNativeSteamLocale(host.pane.ownerDocument?.defaultView ?? undefined);
  useLayoutEffect(() => observeNativeGamerscoreRows(
    host.pane, () => model, "xboxNetworkScore", "acXboxNetworkRow", "acXboxNetworkScoreBadge",
  ), [host.pane, model, locale]);
  const { nAchieved, nTotal } = model;
  const latest = layout === "expanded" ? latestNativeHeroUnlock([model]) : undefined;
  const number = (value: number) => formatNativeSteamNumber(value, locale);
  const shortcutArtwork = artworkUrl !== undefined && host.artwork?.startsWith("data:") ? undefined : host.artwork;
  return <NativeAchievementHero platform="xbox-network" layout={layout} hardware={hardware} title={host.title}
    logo={<><XboxNetworkSymbol /><span>{t("xboxNetworkProvider", undefined, locale)}</span></>}
    label={t("achievements", undefined, locale)}
    artwork={shortcutArtwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails?.portraitArtwork}
    fallbackArtwork={artworkUrl}
    progress={{
      earned: nAchieved, total: nTotal, label: t("achievementProgress", { earned: nAchieved, total: nTotal }, locale),
      percent: formatNativeSteamPercent(nTotal > 0 ? nAchieved / nTotal : 0, locale),
    }}
    metadata={steamDetails?.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
    latest={latest && <NativeAchievementHeroLatest row={latest} label={t("latestAchievement", undefined, locale)} />}
    metrics={gamerscore !== undefined && <div data-ac-xbox-network-hero-score="">
      <strong>{number(gamerscore.earned)} G</strong>
      <span>/ {number(gamerscore.total)} G</span>
      <span>{t("xeniaGamerscore", undefined, locale)}</span>
    </div>} />;
}

export function XboxNetworkAchievementsStyle({ projection, standardSummary, steamDetails, surface }: {
  readonly projection: XboxNetworkProjection;
  readonly standardSummary?: ReactElement | undefined;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
  readonly surface?: NativeAchievementHeroSurface;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  if (!enabled) return standardSummary ?? null;
  return <AttachedNativeAchievementHero platform="xbox-network" style={style} surface={surface} fallback={standardSummary}
    render={view => <XboxNetworkHeroContent {...view} projection={projection} steamDetails={steamDetails} />} />;
}
