import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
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
import type { RenderNativeAchievementToggle } from "../../decky-native-ra-achievement-pinning";
import { observeNativeGamerscoreRows } from "../../decky-native-gamerscore-rows";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import type { DeckyXeniaNativeProjection } from "./native-projection";
import xbox360GamerscoreLogoUrl from "../../assets/achievement-badge/xbox-360-gamerscore-logo.png";

const preference = createNativeConsoleStylePreference("ac-xenia-native-achievement-style", "blades");

function XeniaBladesToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("xeniaBladesStyle"), enabled, preference.set);
}

export function renderXeniaBladesToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <XeniaBladesToggle renderToggle={renderToggle} />;
}

const pane = '[data-ac-console-achievement-page="blades"]';
const hero = '[data-ac-native-achievement-hero="blades"]';
const row = ':is([data-tableindex][tabindex], [data-ac-xenia-blade-row])';

export const NATIVE_XENIA_HERO_STYLE = `
${pane}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${hero} {
  container: ac-blades-hero / inline-size;
  --ac-hero-edge: #b6c4acaf;
  --ac-hero-radius: .62em;
  --ac-hero-soft: #d7e1d1;
  --ac-hero-shadow: inset 0 1px #edf3e6ba, inset 0 -2px #12221783, 0 4px 13px #0710098c;
  --ac-hero-glass:
    radial-gradient(ellipse at 94% 0%, #84975058, transparent 64%),
    linear-gradient(159deg, #627277, #38474b 32%, #1c282b 71%, #445552);
  --ac-hero-reflection:
    radial-gradient(ellipse 62% 7% at 52% 0%, #f2f4eab8, #dce5ca40 59%, transparent),
    repeating-linear-gradient(180deg, #edf2e006 0 1px, transparent 1px 3px),
    linear-gradient(175deg, #e6ecdc22, transparent 42%, #101a1427 74%, transparent);
  --ac-hero-track: linear-gradient(#131e16, #26382b 78%, #31412e);
  --ac-hero-fill:
    linear-gradient(90deg, transparent calc(100% - 1px), #f5ffcbbd 100%),
    linear-gradient(180deg, #f6ffc888, transparent 54%),
    linear-gradient(90deg, #529600, #88cc08 63%, #d6ff54);
  --ac-hero-fill-highlight: inset 0 1px #eff5c8bd;
  color: #f4f7ed;
}
${hero} .ac-native-hero-wordmark { inline-size: 7.35em; }
${hero} .ac-native-hero-wordmark img { width: 7.2em; filter: none; }
${hero} .ac-native-hero-brand { padding-block-end: .23em; border-bottom-color: #d7e2cc7d; }
${hero} .ac-native-hero-count {
  padding: .13em .46em; border: 1px solid #b6c8a07f; border-radius: .3em;
  background: linear-gradient(158deg, #526166, #263536); box-shadow: inset 0 1px #e6f0d54e;
}
${hero} .ac-native-hero-body {
  gap: .71em; padding: .47em .61em;
  border: 1px solid #aebda675; border-radius: .35em;
  background: linear-gradient(157deg, #293639ee, #152122e6 61%, #162216b8);
  box-shadow: inset 0 2px 6px #101e1597, 0 1px #c0d0b353;
}
${hero} .ac-native-hero-art {
  border: 1px solid #b9c9b0; border-radius: .23em; box-sizing: border-box;
  box-shadow: 0 0 0 1px #1a2a20, 0 2px 5px #0e1b14a8;
}
${hero} .ac-native-hero-title { font-weight: 650; letter-spacing: -.018em; text-shadow: 0 1px 2px #091413; }
${hero} .ac-native-hero-main {
  display: grid; grid-template-columns: minmax(0, 1fr) max-content; column-gap: .85em;
}
${hero} .ac-native-hero-main > :not(.ac-native-hero-metrics) { grid-column: 1; }
${hero} .ac-native-hero-progress > span { color: #e6f2d5; }
${hero} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  block-size: .54em; border-radius: 1em;
  box-shadow: inset 0 1px 3px #0b130d, 0 1px #d5ddbc63, 0 0 .25em #b3df6338;
}
${hero} .ac-native-hero-metrics {
  grid-column: 2; grid-row: 1 / span 3; align-self: center; margin: 0;
}
${hero} [data-ac-xenia-blade-metal] {
  position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1;
  pointer-events: none; opacity: .76;
  mask-image: linear-gradient(90deg, transparent 16%, #0007 55%, #000 92%);
}
${hero}[data-layout="expanded"] [data-ac-xenia-blade-metal] { opacity: .9; }
${hero} [data-ac-xenia-blade-score] {
  min-width: 9.5em; padding: .38em .7em; text-align: end;
  border: 1px solid #c8d7b048; border-radius: .55em;
  background: linear-gradient(150deg, #31452cef, #101c13f7 73%);
  box-shadow: inset 0 1px #ebf5d735, inset 0 -5px 14px -12px #b9ed62a8;
  color: #f1f5ec; font-variant-numeric: tabular-nums;
}
${hero}:has([data-ac-xenia-blade-score][data-complete]) {
  --ac-hero-edge: #cfff87;
  --ac-hero-fill: linear-gradient(105deg, #89d600, #e1ff89 42%, #80ffcf 65%, #b8ef36);
}
${hero} [data-ac-xenia-blade-score][data-complete] {
  border-color: #d7ff86;
  background: linear-gradient(115deg, transparent 34%, #b4ff953f 45%, #dbfff98c 49%, #81ffda42 54%, transparent 65%) 50% 0 / 300% 100%,
    linear-gradient(160deg, #42690a, #123715 55%, #156453);
  box-shadow: inset 0 1px #eeffbf, 0 0 .55em #a0ff453d;
  text-shadow: 0 1px 3px #102800;
}
@media (prefers-reduced-motion: no-preference) {
  ${hero} [data-ac-xenia-blade-score][data-complete] { animation: ac-blades-prism 7s ease-in-out infinite; }
}
@keyframes ac-blades-prism {
  0%, 62% { background-position: 100% 0, 0 0; }
  100% { background-position: 0 0, 0 0; }
}
${hero} .ac-xenia-score-figure {
  display: flex; align-items: baseline; justify-content: flex-end; gap: .26em; white-space: nowrap;
}
${hero} .ac-xenia-score-figure strong {
  color: #d3f27d; font-size: 1.6em; line-height: 1.08; text-shadow: 0 1px 3px #0f2013;
}
${hero}[data-layout="expanded"] .ac-xenia-score-figure strong { font-size: 1.85em; }
${hero} .ac-xenia-score-unit { display: inline-flex; align-items: center; gap: .28em; }
${hero} .ac-xenia-score-symbol { display: block; flex: none; width: 1.05em; height: 1.05em; }
${hero} .ac-xenia-score-label { display: block; margin-top: .13em; color: #c3cfba; font-size: .79em; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; padding: .34em .5em;
  border: 1px solid #adbea68c; border-radius: .29em;
  background: linear-gradient(153deg, #425356, #263336 77%, #303f41); box-shadow: inset 0 1px #e0ead73d;
}
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: var(--ac-hero-soft); }
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .15em; }
${hero}[data-layout="compact"] { padding: .29em .6em .38em; }
${hero}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .37em .51em; gap: .57em; }
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero}[data-layout="compact"] [data-ac-xenia-blade-score] { min-width: 0; padding: .24em .55em; }
${hero}[data-layout="compact"] .ac-xenia-score-figure strong { font-size: 1.3em; }
${pane} [data-index] > [style*="--background: var(--color-greyneutral-4)"] { background-color: transparent; }
${pane} :where(${row}) {
  background-color: #213033db;
  background-image: linear-gradient(180deg, #dfedf21c, #cfdbdf08 48%, #0001 51%, transparent);
  box-shadow: inset 0 1px #effaff26, inset 0 -1px #050e1099;
}
${pane} :where([data-ac-xenia-blade-row="locked"]) { background-color: #162125bf; }
${pane} [data-ac-xenia-score-badge] {
  display: inline-block; color: #def1a3;
  background: linear-gradient(#42612a, #1d3717 52%, #172817);
  border: 1px solid #aec3806a; border-radius: 1em;
  box-shadow: inset 0 1px #deefb137;
  font-weight: 650; font-variant-numeric: tabular-nums;
  padding-inline: .5em; margin-inline-end: .6em; white-space: nowrap;
}
${pane} [${NATIVE_CONSOLE_FOCUSED_ROW}] [data-ac-xenia-score-badge] {
  border-color: #e4ecdca1; box-shadow: inset 0 1px #edf5d969;
}
@container ac-blades-hero (max-width: 520px) {
  ${hero} .ac-native-hero-main { display: block; }
  ${hero} .ac-native-hero-metrics { margin-top: .26em; }
  ${hero} [data-ac-xenia-blade-score] {
    display: flex; flex-wrap: wrap; align-items: baseline; justify-content: flex-start; gap: .15em .51em;
    min-width: 0; padding: .18em .48em; text-align: start;
  }
  ${hero} .ac-xenia-score-label { margin-top: 0; }
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_XENIA_HERO_STYLE,
].join("\n");

export function observeXeniaBladesRows(
  pane: HTMLElement,
  readProjection: () => DeckyXeniaNativeProjection | undefined,
): () => void {
  return observeNativeGamerscoreRows(pane, () => readProjection()?.model, "xeniaScore", "acXeniaBladeRow", "acXeniaScoreBadge");
}

function BladesMetalwork(): ReactElement {
  const id = useId();
  const silver = `${id}-silver`;
  const acrylic = `${id}-acrylic`;
  const face = "M-3 72 C217 159 433 161 658 113 C884 65 1026 46 1203 62 L1203 105"
    + " C1031 82 891 102 671 146 C441 191 221 177 -3 111 Z";
  return <svg data-ac-xenia-blade-metal="" viewBox="0 0 1200 170" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={silver} x1="0%" y1="0%" x2="17%" y2="100%">
        <stop offset="0" stopColor="#e4e9d9" /><stop offset=".39" stopColor="#f4f7ec" />
        <stop offset=".56" stopColor="#bfc5b9" /><stop offset=".74" stopColor="#59675a" />
        <stop offset=".88" stopColor="#929f8a" /><stop offset="1" stopColor="#ccd7bc" />
      </linearGradient>
      <linearGradient id={acrylic} x1="45%" y1="0%" x2="50%" y2="100%">
        <stop offset="0" stopColor="#b8d978" stopOpacity=".4" />
        <stop offset=".54" stopColor="#435b37" stopOpacity=".8" />
        <stop offset="1" stopColor="#1c2b21" stopOpacity=".3" />
      </linearGradient>
    </defs>
    <path d="M518 169 C748 41 977 -39 1203 6 V63 C999 53 790 95 584 170 Z" fill={`url(#${acrylic})`} />
    <path d="M518 169 C748 41 977 -39 1203 6" fill="none" stroke="#d5ddbd" strokeOpacity=".44" strokeWidth="1.6" />
    <path d={face} fill={`url(#${silver})`} />
    <path d="M-3 73 C217 159 433 161 658 113 C884 65 1026 46 1203 62" fill="none" stroke="#f4f7ec" strokeOpacity=".85" strokeWidth="2" />
    <path d="M-3 113 C221 181 441 194 671 149 C890 104 1031 86 1203 108" fill="none" stroke="#bcde83" strokeOpacity=".61" strokeWidth="1.3" />
  </svg>;
}

export function XeniaBladesHeroContent({ host, layout, hardware, projection, readProjection, steamDetails }: NativeAchievementHeroView & {
  readonly projection: DeckyXeniaNativeProjection;
  readonly readProjection: () => DeckyXeniaNativeProjection | undefined;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
}): ReactElement {
  const locale = readNativeSteamLocale();
  const currentProjection = useRef(readProjection);
  currentProjection.current = readProjection;
  useLayoutEffect(() => observeXeniaBladesRows(host.pane, () => currentProjection.current()), [host.pane, locale]);
  const { earned, total } = projection.gamerscore;
  const { nAchieved, nTotal } = projection.model;
  const latest = latestNativeHeroUnlock([projection.model]);
  const latestCard = latest === undefined ? undefined : <NativeAchievementHeroLatest row={latest}
    label={t("latestAchievement", undefined, locale)} renderDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />} />;
  const count = t("achievementProgress", { earned: nAchieved, total: nTotal }, locale);
  const score = <div data-ac-xenia-blade-score="" data-complete={nTotal > 0 && nAchieved === nTotal ? "true" : undefined}>
    <span className="ac-xenia-score-figure">
      <strong>{formatNativeSteamNumber(earned, locale)}</strong>
      <span className="ac-xenia-score-unit">
        <span>/ {formatNativeSteamNumber(total, locale)}</span>
        <svg className="ac-xenia-score-symbol" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="10" fill="#e7e8d9" />
          <path d="M13.25 6.85C12.42 6.02 11.35 5.6 10.1 5.6C7.62 5.6 5.75 7.45 5.75 10C5.75 12.63 7.6 14.4 10.13 14.4C11.65 14.4 13.01 13.83 14.25 12.68V10.1H10.72"
            fill="none" stroke="#283423" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
    <span className="ac-xenia-score-label">{t("xeniaGamerscore", undefined, locale)}</span>
  </div>;
  return <NativeAchievementHero platform="blades" layout={layout} hardware={hardware} title={host.title} label={t("achievements", undefined, locale)}
    artwork={host.artwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails?.portraitArtwork}
    logo={<img src={xbox360GamerscoreLogoUrl} alt="Xbox 360™" width={344} height={76} />}
    progress={{ earned: nAchieved, total: nTotal, label: count, percent: formatNativeSteamPercent(nTotal > 0 ? nAchieved / nTotal : 0, locale) }}
    decoration={<BladesMetalwork />} metrics={score}
    latest={latestCard}
    metadata={steamDetails?.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />} />;
}

export function XeniaAchievementsStyle({ projection, readProjection, standardSummary, steamDetails, surface }: {
  readonly projection?: DeckyXeniaNativeProjection | undefined;
  readonly readProjection: () => DeckyXeniaNativeProjection | undefined;
  readonly standardSummary?: ReactElement | undefined;
  readonly steamDetails?: NativeAchievementHeroSteamDetails;
  readonly surface?: NativeAchievementHeroSurface;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  if (!enabled) return standardSummary === undefined ? null
    : <div data-ac-xenia-achievements-style="steam" style={{ marginBlock: ".5em" }}>{standardSummary}</div>;
  return <AttachedNativeAchievementHero platform="blades" style={style} surface={surface}
    render={view => projection === undefined ? null
      : <XeniaBladesHeroContent {...view} projection={projection} readProjection={readProjection} steamDetails={steamDetails} />} />;
}
