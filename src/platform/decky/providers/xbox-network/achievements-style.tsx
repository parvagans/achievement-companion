import { Toggle } from "@decky/ui";
import { useLayoutEffect, useSyncExternalStore, type ReactElement } from "react";
import xboxNetworkController from "../../assets/achievement-badge/xbox-network-controller.svg";
import unlockedLock from "../../assets/unlocked-lock.svg";
import { NativeAchievementUnlockTime } from "../../decky-native-achievement-dates";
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

export const NATIVE_XBOX_NETWORK_HERO_STYLE = `
${pane}, ${frame} {
  --ac-console-header-color: #090d0d;
  --ac-console-backdrop-color: #090d0d;
  --ac-console-backdrop-image:
    radial-gradient(ellipse 75% 128% at 112% 114%, transparent 65%, #39d38318 71%, transparent 72%),
    radial-gradient(ellipse 80% 130% at 115% 114%, transparent 70%, #18ae8024 76%, transparent 76.3%),
    radial-gradient(ellipse at 87% 1%, #006b4777 0%, transparent 58%),
    linear-gradient(155deg, #161c20, #090d0d 73%);
}
${pane} {
  --ac-row-radius: .42em;
  --ac-row-glass: #212a24;
  --ac-row-surface: linear-gradient(110deg, #07592f, #103f2b 52%, #075d42);
  --ac-row-edge: inset 0 0 0 2px #a7ffae, inset 5px 0 #53ed7f;
  --ac-row-reflection: none;
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-icon-mask: url("${xboxNetworkController}");
  --ac-rarity-glyph: currentColor;
}
${pane}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  --ac-hero-edge: #6dcf9480;
  --ac-hero-radius: .43em;
  --ac-hero-soft: #d3e2d8;
  --ac-hero-shadow: inset 0 1px #dcece433, inset 0 -2px #09110e8c, 0 4px 11px #080b0a90;
  --ac-hero-glass: linear-gradient(114deg, #142322, #10181c 49%, #06382b 72%, #00623d);
  --ac-hero-reflection:
    radial-gradient(ellipse 44% 88% at 98% 109%, #3dff9766, transparent 74%),
    linear-gradient(154deg, #eef8ee16, transparent 37%);
  --ac-hero-track: #040c0a;
  --ac-hero-fill: linear-gradient(90deg, #0ab04a, #5ee374 68%, #aaffb0);
  --ac-hero-fill-highlight: inset 0 1px #edfff0a6;
  color: #eef5ef;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; gap: .45em; color: #96ffa8; }
${hero} [data-ac-xbox-network-symbol] { width: 1.18em; height: 1.18em; }
${hero} .ac-native-hero-brand { padding-block-end: .23em; border-bottom-color: #a6c3ad59; }
${hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #6c8c739c; border-radius: .24em;
  background: linear-gradient(161deg, #084b30, #02271c); box-shadow: inset 0 1px #d0e7d642;
}
${hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #718b7b76; border-radius: .29em;
  background: linear-gradient(155deg, #101616b8, #0a1314da 68%, #0b241dcc);
  box-shadow: inset 0 2px 6px #101714aa, 0 1px #a5c4ad49;
}
${hero} .ac-native-hero-art {
  border: 1px solid #8dac99; border-radius: .21em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #17221c, 0 2px 5px #0e1912a8;
}
${hero} .ac-native-hero-title { font-weight: 650; letter-spacing: -.012em; text-shadow: 0 1px 2px #030907; }
${hero} .ac-native-hero-progress > span { color: #d9eedc; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .5em; border-radius: 1em;
  box-shadow: inset 0 1px 3px #070d09, 0 1px #a6cfa862, 0 0 .24em #7be88938;
}
${hero}::after {
  content: ""; z-index: -1; position: absolute; inset: 0 0 12% 58%; pointer-events: none;
  background: radial-gradient(circle, #a1ffc957 1.1px, transparent 1.4px) 0 0 / 8px 8px;
  mask-image: linear-gradient(110deg, transparent 7%, #000 84%);
  opacity: .54;
}
${hero} [data-ac-xbox-network-hero-score] {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .22em .55em;
  position: relative; color: #d3e6dc; font-size: .86em; font-variant-numeric: tabular-nums;
}
${hero} [data-ac-xbox-network-hero-score]:has(.ac-xbox-score-ring) {
  padding-inline-start: 2em;
}
${hero} .ac-xbox-score-ring {
  position: absolute; inset-inline-start: 0; top: 50%; transform: translateY(-50%);
  width: 1.55em; height: 1.55em; color: #70fa91; pointer-events: none;
}
${hero}[data-layout="expanded"] .ac-xbox-score-ring {
  inset-inline-start: .55em; width: 2.45em; height: 2.45em;
}
${hero} [data-ac-xbox-network-hero-score] strong { color: #96ffa8; font-size: 1.23em; white-space: nowrap; }
${hero}[data-layout="expanded"] .ac-native-hero-main {
  display: grid; grid-template-columns: minmax(0, 1fr) max-content; column-gap: 1em;
}
${hero}[data-layout="expanded"] .ac-native-hero-main > :not(.ac-native-hero-metrics) { grid-column: 1; }
${hero}[data-layout="expanded"] .ac-native-hero-metrics {
  grid-column: 2; grid-row: 1 / span 3; align-self: center; margin: 0;
}
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] {
  min-width: 9.5em; padding: .5em .8em; text-align: end; justify-content: flex-end;
  border: 1px solid #6be39473; border-radius: .45em; background: #071d15;
}
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score]:has(.ac-xbox-score-ring) {
  padding-inline-start: 3.55em;
}
${hero}:has([data-ac-xbox-network-hero-score][data-complete]) {
  --ac-hero-edge: #afffc6;
  --ac-hero-fill: linear-gradient(110deg, #33dc7f, #e1ffbf, #66ffe5);
}
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] strong { font-size: 1.65em; }
${hero}[data-layout="expanded"] [data-ac-xbox-network-hero-score] > :last-child { flex-basis: 100%; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #839f8c8a; border-radius: .25em;
  background: linear-gradient(155deg, #164535ba, #081f18f5); box-shadow: inset 0 1px #d0e9d936;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: var(--ac-hero-soft); }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .14em; }
${hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${pane} [data-index] > [style*="--background: var(--color-greyneutral-4)"] { background-color: transparent; }
${pane} :where(${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}])) {
  background-color: #121b1bd9; box-shadow: inset 0 -1px #77867c38;
}
${pane} [data-ac-xbox-network-row] { border-radius: var(--ac-row-radius); }
${pane} [data-ac-xbox-network-score-badge] {
  display: inline-block; margin-inline-end: .55em; padding-inline: .5em;
  border: 1px solid #607367; border-radius: .35em;
  color: #d2dcd8; background: #182121; font-weight: 650;
  white-space: nowrap; font-variant-numeric: tabular-nums;
}
${pane} [data-ac-xbox-network-row="earned"] [data-ac-xbox-network-score-badge] {
  color: #96ffa8; background: #0b3823; border-color: #3d995b;
}
`;

const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_XBOX_NETWORK_HERO_STYLE].join("\n");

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
  const latest = latestNativeHeroUnlock([model]);
  const latestCard = latest === undefined ? undefined : <NativeAchievementHeroLatest row={latest}
    label={t("latestAchievement", undefined, locale)} renderDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />} />;
  const scorePercent = gamerscore && gamerscore.total > 0
    ? Math.max(0, Math.min(100, gamerscore.earned / gamerscore.total * 100))
    : undefined;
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
    latest={latestCard}
    metrics={gamerscore !== undefined && <div data-ac-xbox-network-hero-score=""
      data-complete={nTotal > 0 && nAchieved === nTotal || undefined}>
      {scorePercent !== undefined && <svg className="ac-xbox-score-ring" viewBox="0 0 32 32"
        aria-hidden="true" focusable="false" fill="none" strokeWidth="4">
        <circle cx="16" cy="16" r="13" stroke="#384c44" />
        <circle cx="16" cy="16" r="13" stroke="currentColor" pathLength="100"
          strokeDasharray={`${scorePercent.toFixed(2)} 100`} transform="rotate(-90 16 16)" />
      </svg>}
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
  return <AttachedNativeAchievementHero platform="xbox-network" style={style} surface={surface} fallback={standardSummary} preserveHeaderActions
    render={view => <XboxNetworkHeroContent {...view} projection={projection} steamDetails={steamDetails} />} />;
}
