import { useId, useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroPlaytime,
  type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView,
} from "../../decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "../../decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "../../decky-native-console-achievement-backdrop";
import { NATIVE_CONSOLE_FOCUSED_ROW } from "../../decky-native-console-achievement-markers";
import { createNativeConsoleStylePreference } from "../../decky-native-console-style-preference";
import type { RenderNativeAchievementToggle } from "../../decky-native-ra-achievement-pinning";
import { nativeAchievementId } from "../../decky-native-achievement-jump";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "../../native-localization";
import type { DeckyXeniaNativeProjection } from "./native-projection";
import type { NativeSteamAchievement } from "../../decky-native-steam-achievement-types";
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
${hero} {
  container: ac-blades-hero / inline-size;
  --ac-hero-edge: #ced7bd8e;
  --ac-hero-radius: .62em;
  --ac-hero-shadow: inset 0 1px #eff4deab, inset 0 0 0 1px #cdd9b318,
    inset 0 -12px 24px -24px #c9ff5690, 0 5px 16px #0710097d;
  --ac-hero-glass:
    radial-gradient(ellipse at 93% 0%, #8eaa4f62, transparent 57%),
    radial-gradient(ellipse at 34% 117%, #4f663655, transparent 64%),
    linear-gradient(160deg, #465b3c, #233529 44%, #18291e 76%, #273b27);
  --ac-hero-reflection:
    radial-gradient(ellipse 66% 8% at 51% 0%, #f4f7ecb0, #dce5ca3c 59%, transparent),
    radial-gradient(ellipse 100% 185% at -9% -132%, transparent 90%, #e4e9d936 92%, #adbe8e24 94%, transparent 97%),
    linear-gradient(178deg, #e1efc72b, transparent 48%, #111b152a 53%, transparent 88%);
  --ac-hero-track: linear-gradient(#101a14, #26392b 65%, #31412e);
  --ac-hero-fill:
    linear-gradient(90deg, transparent calc(100% - 1.5px), #f0ffc3bb 100%),
    linear-gradient(180deg, #f8ffcf8f, transparent 52%),
    linear-gradient(90deg, #6f9c2d, #accd55 66%, #caed76);
  --ac-hero-fill-highlight: inset 0 1px #eff5c8ae;
  color: #f1f5ec;
}
${hero} .ac-native-hero-wordmark { inline-size: 7.35em; }
${hero} .ac-native-hero-wordmark img { width: 7.2em; filter: none; }
${hero} .ac-native-hero-brand { border-color: #e4e9d94c; }
${hero} .ac-native-hero-main {
  display: grid; grid-template-columns: minmax(0, 1fr) max-content; column-gap: .85em;
}
${hero} .ac-native-hero-main > :not(.ac-native-hero-metrics) { grid-column: 1; }
${hero} .ac-native-hero-metadata { color: #c1ceb9; }
${hero} .ac-native-hero-progress progress { box-shadow: inset 0 1px 2px #0009, 0 0 0 1px #d5ddbc55; }
${hero} .ac-native-hero-metrics {
  grid-column: 2; grid-row: 1 / span 3; align-self: center; margin: 0;
}
${hero} [data-ac-xenia-blade-metal] {
  position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1;
  pointer-events: none; opacity: .76;
  mask-image: linear-gradient(90deg, transparent 37%, #0005 67%, #000 95%);
}
${hero}[data-layout="expanded"] [data-ac-xenia-blade-metal] { opacity: .9; }
${hero} [data-ac-xenia-blade-score] {
  min-width: 9.5em; padding: .38em .7em; text-align: end;
  border: 1px solid #c8d7b048; border-radius: .55em;
  background: linear-gradient(150deg, #31452cef, #101c13f7 73%);
  box-shadow: inset 0 1px #ebf5d735, inset 0 -5px 14px -12px #b9ed62a8;
  color: #f1f5ec; font-variant-numeric: tabular-nums;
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
${pane} [data-index] > [style*="--background: var(--color-greyneutral-4)"] { background-color: transparent; }
${pane} :where(${row}) {
  background-color: #1c2921b8; box-shadow: inset 0 -1px #b2c5ad24;
}
${pane} :where([data-ac-xenia-blade-row="locked"]) { background-color: #17231cac; }
${pane} [data-ac-xenia-score-badge] {
  display: inline-block; color: #def1a3;
  background: linear-gradient(#455637, #263522 52%, #21301e);
  border: 1px solid #aec3806a; border-radius: 1em;
  box-shadow: inset 0 1px #deefb137;
  font-weight: 650; font-variant-numeric: tabular-nums;
  padding-inline: .5em; margin-inline-end: .6em; white-space: nowrap;
}
${pane} [${NATIVE_CONSOLE_FOCUSED_ROW}] [data-ac-xenia-score-badge] {
  border-color: #c2db88a8; box-shadow: inset 0 1px #e6f4be69;
}
@container ac-blades-hero (max-width: 520px) {
  ${hero} .ac-native-hero-main { display: block; }
  ${hero} .ac-native-hero-metrics { margin-top: .38em; }
  ${hero} [data-ac-xenia-blade-score] { min-width: 0; }
}
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_XENIA_HERO_STYLE,
].join("\n");

interface DecoratedRow {
  readonly id: string;
  readonly text: Text;
  readonly original: string;
  readonly description: string;
  readonly badge: HTMLElement;
}

function readDescriptionNode(card: HTMLElement, description: string): Text | undefined {
  for (const element of card.querySelectorAll("div, span, p")) {
    for (const node of element.childNodes) {
      if (node.nodeType === 3 && (node as Text).data === description) return node as Text;
    }
  }
  return undefined;
}

/** Match Xenia row identities on Steam's mounted list and keep the original text for cleanup. */
export function observeXeniaBladesRows(
  pane: HTMLElement,
  readProjection: () => DeckyXeniaNativeProjection | undefined,
): () => void {
  const document = pane.ownerDocument;
  const view = document.defaultView;
  if (view === null) return () => undefined;
  const owner = view;
  const decorated = new Map<HTMLElement, DecoratedRow>();
  const locale = readNativeSteamLocale(owner);
  let previousModel: DeckyXeniaNativeProjection["model"] | undefined;
  const rows = new Map<string, NativeSteamAchievement>();
  let frame: number | undefined;

  function clear(card: HTMLElement, row: DecoratedRow): void {
    row.badge.remove();
    if (row.text.data === row.description) row.text.data = row.original;
    delete card.dataset["acXeniaBladeRow"];
    decorated.delete(card);
  }

  function sync(): void {
    frame = undefined;
    const model = readProjection()?.model;
    if (model !== previousModel) {
      previousModel = model;
      rows.clear();
      for (const row of [...(model?.vecHighlight ?? []), ...(model?.vecAchievedHidden ?? []), ...(model?.vecUnachieved ?? [])]) {
        rows.set(row.strID, row);
      }
    }
    const retained = new Set<HTMLElement>();
    if (rows.size > 0) {
      for (const card of pane.querySelectorAll<HTMLElement>("[data-tableindex], div[style*='position: absolute']")) {
        const id = nativeAchievementId(card);
        const row = id === undefined ? undefined : rows.get(id);
        const details = row?.xeniaScore;
        if (row === undefined || details === undefined || (row.bHidden && !row.bAchieved)) continue;
        const points = `${formatNativeSteamNumber(details.gamerscore, locale)} G`;
        const state = row.bAchieved ? "earned" : "locked";
        const existing = decorated.get(card);
        if (existing?.id === row.strID && existing.original === row.strDescription
          && existing.text.data === existing.description && existing.badge.parentNode === existing.text.parentNode
          && card.contains(existing.badge)) {
          if (existing.badge.textContent !== points) existing.badge.textContent = points;
          if (card.dataset["acXeniaBladeRow"] !== state) card.dataset["acXeniaBladeRow"] = state;
          retained.add(card);
          continue;
        }
        if (existing !== undefined) clear(card, existing);
        const text = readDescriptionNode(card, row.strDescription);
        if (text?.parentNode == null) continue;
        const badge = document.createElement("span");
        badge.dataset["acXeniaScoreBadge"] = "";
        badge.textContent = points;
        text.parentNode.insertBefore(badge, text);
        text.data = details.description;
        card.dataset["acXeniaBladeRow"] = state;
        decorated.set(card, { id: row.strID, original: row.strDescription, description: details.description, text, badge });
        retained.add(card);
      }
    }
    decorated.forEach((value, card) => {
      if (!retained.has(card) || !card.isConnected) clear(card, value);
    });
  }

  const schedule = () => { frame ??= owner.requestAnimationFrame(sync); };
  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const observer = new Observer(schedule);
  observer.observe(pane, { childList: true, subtree: true, characterData: true });
  schedule();
  return () => {
    observer.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    decorated.forEach((value, card) => clear(card, value));
  };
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
  const count = t("achievementProgress", { earned: nAchieved, total: nTotal }, locale);
  const score = <div data-ac-xenia-blade-score="">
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
