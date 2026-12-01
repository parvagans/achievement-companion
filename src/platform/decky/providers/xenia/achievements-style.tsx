import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { createPortal } from "react-dom";
import type { RenderNativeAchievementToggle } from "../../decky-native-ra-achievement-pinning";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "../../storage";
import { nativeAchievementId } from "../../decky-native-achievement-jump";
import { formatNativeSteamNumber, nativeSteamText, readNativeSteamLocale } from "../../native-localization";
import type { DeckyXeniaNativeProjection } from "./native-projection";
import xbox360GamerscoreLogoUrl from "../../assets/achievement-badge/xbox-360-gamerscore-logo.png";

const STORAGE_KEY = "ac-xenia-native-achievement-style";
const styleListeners = new Set<() => void>();
let bladesEnabled: boolean | undefined;

function readBladesEnabled(): boolean {
  return bladesEnabled ?? (readDeckyStorageText(STORAGE_KEY) !== "steam");
}

function subscribeToStyle(listener: () => void): () => void {
  styleListeners.add(listener);
  return () => { styleListeners.delete(listener); };
}

function setBladesEnabled(enabled: boolean): void {
  if (readBladesEnabled() === enabled) return;
  bladesEnabled = enabled;
  writeDeckyStorageTextPreservingExisting(STORAGE_KEY, enabled ? "blades" : "steam");
  styleListeners.forEach(listener => listener());
}

function XeniaBladesToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(subscribeToStyle, readBladesEnabled, readBladesEnabled);
  return renderToggle(nativeSteamText("xeniaBladesStyle"), enabled, setBladesEnabled);
}

export function renderXeniaBladesToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <XeniaBladesToggle renderToggle={renderToggle} />;
}

const ROW_SELECTOR = "[data-tableindex], div[style*='position: absolute']";
const INTERACTIVE_SELECTOR = "button,a[href],input,select,[role='button'],[role='switch'],[tabindex]:not([tabindex='-1'])";
const HEADER_ATTRIBUTE = "data-ac-xenia-blade-native-header";
const TITLE_ATTRIBUTE = "data-ac-xenia-blade-title";
const PROGRESS_ATTRIBUTE = "data-ac-xenia-blade-native-progress";
const STYLE = `
[data-ac-xenia-blade-page] {
  background-color: #222820;
  background-image:
    radial-gradient(ellipse at 87% 2%, #485437 0%, #303829 37%, transparent 76%),
    linear-gradient(160deg, #343d2d, #272e25 55%, #1c211d);
}
[data-ac-xenia-blade-brand] {
  display: flex; align-items: center;
  padding: .36em 1.65em; min-height: 2em;
  background: linear-gradient(#2c322a, #171c19);
  border-bottom: 2px solid #a8c94f;
}
[data-ac-xenia-blade-brand] img { display: block; width: 7.7em; max-width: 100%; height: auto; }
[data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) {
  position: relative; isolation: isolate; overflow: hidden;
  display: grid; align-items: center;
  grid-template-columns: max-content minmax(0, 1fr) minmax(11em, .7fr);
  grid-template-areas: "capsule title score" ". metrics score";
  margin: 0 0 .4em; padding: .92em 1.65em 1.7em;
  gap: .18em .8em; min-height: 6.85em;
  border-bottom: 1px solid #8a8b7b;
  border-radius: 0 0 10% 3% / 0 0 9% 4%;
  background: linear-gradient(110deg, #5d7339, #607c36 54%, #304220);
}
[data-ac-xenia-blade-metal] {
  position: absolute; inset: 0; width: 100%; height: 100%; z-index: -1;
  pointer-events: none;
}
[data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) > [data-ac-xenia-blade-title] {
  grid-area: title; min-width: 0; margin: 0;
  color: #242821; --color-text-body-title: #171a15; --color-text-body: #34372d;
}
[data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) [data-ac-xenia-blade-title] :is(h1,[role="heading"]) {
  color: #171a15; overflow-wrap: anywhere;
}
[data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) [data-ac-xenia-blade-native-progress] { display: none; }
[data-ac-xenia-blade-overview] { display: contents; }
[data-ac-xenia-blade-score] {
  grid-area: score; align-self: start;
  min-width: 0; color: #fbf9ed; text-align: end;
  font-variant-numeric: tabular-nums; white-space: normal; text-shadow: 0 1px 2px #182112;
}
[data-ac-xenia-blade-score] strong { color: #d3f26d; font-size: 1.8em; line-height: 1.05; }
[data-ac-xenia-blade-score] .ac-xenia-score-figure {
  display: flex; align-items: baseline; justify-content: flex-end; gap: .28em;
}
[data-ac-xenia-blade-score] .ac-xenia-score-unit {
  display: inline-flex; align-items: center; gap: .3em; line-height: 1; white-space: nowrap;
}
[data-ac-xenia-blade-score] .ac-xenia-score-symbol {
  display: block; flex: none; width: 1.05em; height: 1.05em;
}
[data-ac-xenia-blade-score] .ac-xenia-score-label { display: block; margin-top: .2em; font-size: .9em; }
[data-ac-xenia-blade-metrics] { grid-area: metrics; color: #2d3027; min-width: 0; }
[data-ac-xenia-blade-metrics] .ac-xenia-progress-label {
  display: flex; align-items: baseline; flex-wrap: wrap; gap: .15em .58em;
  margin: 0 0 .3em; font-size: .92em; font-variant-numeric: tabular-nums;
}
[data-ac-xenia-blade-metrics] .ac-xenia-progress-label > :first-child::first-letter { text-transform: uppercase; }
[data-ac-xenia-blade-metrics] progress {
  appearance: none; display: block; width: min(100%, 28em); height: .42em;
  overflow: hidden; border-radius: 1em; background: #343a30;
  box-shadow: 0 0 0 1px #e1e3cc;
}
[data-ac-xenia-blade-metrics] progress::-webkit-progress-bar { background: #343a30; }
[data-ac-xenia-blade-metrics] progress::-webkit-progress-value { background: linear-gradient(#d7f56c, #aaca43); }
[data-ac-xenia-blade-fallback] {
  display: flex; justify-content: flex-end; padding: .55em 1.65em; background: #303b29;
}
[data-ac-xenia-blade-row] {
  border-radius: .55em; background-color: #2c352a55;
  box-shadow: inset 0 -1px #cbd9bf2d;
  transition: background-color 100ms ease-out;
}
[data-ac-xenia-blade-row="locked"] { background-color: #242b2266; }
[data-ac-xenia-blade-row]:is(.gpfocus,:has(.gpfocus)), .gpfocus > [data-ac-xenia-blade-row] {
  --color-text-body-title: #1a2511; --color-text-body: #23321a;
  background-color: #b7d83e;
  background-image: linear-gradient(110deg, #c8ef62, #b8db47 62%, #a8ce37);
  box-shadow: inset 0 0 0 1px #ebfaaf, inset 0 -3px 4px #76962a2c;
  color: #1d2813;
}
[data-ac-xenia-blade-row]:is(.gpfocus,:has(.gpfocus)) :where(div,span,p,h2,h3,time):not([data-ac-xenia-score-badge]),
.gpfocus > [data-ac-xenia-blade-row] :where(div,span,p,h2,h3,time):not([data-ac-xenia-score-badge]) { color: #1d2813; }
[data-ac-xenia-score-badge] {
  display: inline-block; color: #e1f3a5; background: #24311e;
  border: 1px solid #a5bb5e36; border-radius: 1em;
  font-weight: 650; padding-inline: .5em; margin-inline-end: .6em; white-space: nowrap;
}
[data-ac-xenia-blade-row="locked"] [data-ac-xenia-score-badge] { color: #e1efad; background: #293421; }
@media (max-width: 640px) {
  [data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) { column-gap: .6em; padding-inline: 1em; }
}
@media (max-width: 430px) {
  [data-ac-xenia-blade-native-header]:has(> [data-ac-xenia-blade-overview]) {
    grid-template-columns: max-content minmax(0, 1fr) auto;
    grid-template-areas: "capsule title score" "metrics metrics metrics";
  }
  [data-ac-xenia-blade-score] strong { font-size: 1.35em; }
}
@media (prefers-reduced-motion: reduce) { [data-ac-xenia-blade-row] { transition: none; } }
`;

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

export function observeXeniaBladesRows(
  anchor: HTMLElement,
  readProjection: () => DeckyXeniaNativeProjection | undefined,
  onHeaderChange?: (host: Element | null) => void,
): () => void {
  const document = anchor.ownerDocument;
  const owner = document.defaultView;
  if (owner === null || document.body === null) return () => undefined;
  const decorated = new Map<HTMLElement, DecoratedRow>();
  let frame: number | undefined;
  let disposed = false;
  let nativePage: HTMLElement | undefined;
  let nativeHeader: Element | undefined;
  let nativeTitle: Element | undefined;
  let nativeCaption: Element | undefined;
  let nativeSummary: Element | undefined;

  function setMarker(previous: Element | undefined, next: Element | undefined, marker: string): void {
    if (previous === next) return;
    previous?.removeAttribute(marker);
    next?.setAttribute(marker, "");
  }

  const syncPanels = (model: DeckyXeniaNativeProjection["model"] | undefined): void => {
    let nextPage: HTMLElement | undefined;
    if (model !== undefined && anchor.isConnected) {
      // The injected slot is inside Steam's own scroll surface. Leave its geometry and scroll owner intact.
      let element = anchor.parentElement;
      for (let depth = 0; element !== null && element !== document.body && depth < 8; depth++, element = element.parentElement) {
        const { overflowY } = owner.getComputedStyle(element);
        if (overflowY === "auto" || overflowY === "scroll") {
          nextPage = element;
          break;
        }
      }
    }
    const sibling = nextPage === undefined ? undefined : anchor.nextElementSibling;
    const heading = sibling?.querySelector("h1,[role='heading']");
    const slots = sibling === undefined || sibling === null ? [] : [...sibling.children]
      .filter(child => !child.hasAttribute("data-ac-xenia-blade-overview"));
    const gridArea = (child: Element) => (child as HTMLElement).style?.getPropertyValue("--grid-area").trim();
    const title = heading == null ? undefined : slots.find(child => child.contains(heading));
    // Steam gives the art, title and summary separate grid cells. Only restyle a recognized header.
    const nativeSummarySlot = slots.find(child => gridArea(child) === "header");
    const firstSummary = nativeSummarySlot ?? title?.nextElementSibling;
    const summary = firstSummary != null && slots.includes(firstSummary) && !firstSummary.querySelector(INTERACTIVE_SELECTOR)
      && !firstSummary.matches(INTERACTIVE_SELECTOR)
      && (nativeSummarySlot === firstSummary || slots.length === 2 || firstSummary.querySelector("progress,[role='progressbar']"))
      ? firstSummary : undefined;
    const canStyle = title !== undefined && slots.every(child => child === title || child === summary || gridArea(child) === "capsule");
    const nextHeader = canStyle ? sibling ?? undefined : undefined;
    const nextTitle = canStyle ? title : undefined;
    const nextSummary = canStyle ? summary : undefined;
    const count = model === undefined ? "" : `${formatNativeSteamNumber(model.nAchieved)}/${formatNativeSteamNumber(model.nTotal)}`
      .replace(/\s/gu, "");
    const nextCaption = heading?.parentElement == null || nextHeader === undefined ? undefined
      : [...heading.parentElement.children].find(child => child !== heading && !child.matches(INTERACTIVE_SELECTOR)
        && !child.querySelector(INTERACTIVE_SELECTOR) && child.textContent?.replace(/\s/gu, "").endsWith(count));

    setMarker(nativePage, nextPage, "data-ac-xenia-blade-page");
    setMarker(nativeHeader, nextHeader, HEADER_ATTRIBUTE);
    setMarker(nativeTitle, nextTitle, TITLE_ATTRIBUTE);
    setMarker(nativeCaption, nextCaption, PROGRESS_ATTRIBUTE);
    setMarker(nativeSummary, nextSummary, PROGRESS_ATTRIBUTE);
    nativePage = nextPage;
    nativeTitle = nextTitle;
    nativeCaption = nextCaption;
    nativeSummary = nextSummary;
    if (nativeHeader !== nextHeader) {
      nativeHeader = nextHeader;
      onHeaderChange?.(nextHeader ?? null);
    }
  };

  function clear(card: HTMLElement, row: DecoratedRow): void {
    row.badge.remove();
    if (row.text.data === row.description) row.text.data = row.original;
    delete card.dataset["acXeniaBladeRow"];
    decorated.delete(card);
  }

  function sync(): void {
    frame = undefined;
    if (disposed) return;
    const model = readProjection()?.model;
    syncPanels(model);
    const rows = new Map([...(model?.vecHighlight ?? []), ...(model?.vecAchievedHidden ?? []), ...(model?.vecUnachieved ?? [])]
      .map(row => [row.strID, row]));
    const retained = new Set<HTMLElement>();
    if (rows.size > 0) {
      for (const card of document.querySelectorAll<HTMLElement>(ROW_SELECTOR)) {
        if (nativePage === undefined || !nativePage.contains(card)) continue;
        const id = nativeAchievementId(card);
        const row = id === undefined ? undefined : rows.get(id);
        const details = row?.xeniaScore;
        const existing = decorated.get(card);
        if (row === undefined || details === undefined || !row.strID.startsWith("xenia:") || (row.bHidden && !row.bAchieved)) continue;
        if (existing?.id === row.strID && existing.original === row.strDescription
          && existing.text.data === existing.description && existing.badge.parentNode === existing.text.parentNode
          && card.contains(existing.badge)) {
          retained.add(card);
          continue;
        }
        if (existing !== undefined) clear(card, existing);
        const text = readDescriptionNode(card, row.strDescription);
        if (text?.parentNode == null) continue;
        const badge = document.createElement("span");
        badge.dataset["acXeniaScoreBadge"] = "";
        badge.textContent = `${formatNativeSteamNumber(details.gamerscore)} G`;
        text.parentNode.insertBefore(badge, text);
        text.data = details.description;
        card.dataset["acXeniaBladeRow"] = row.bAchieved ? "earned" : "locked";
        decorated.set(card, { id: row.strID, original: row.strDescription, description: details.description, text, badge });
        retained.add(card);
      }
    }
    decorated.forEach((row, card) => { if (!retained.has(card) || !card.isConnected) clear(card, row); });
  }

  const schedule = (): void => {
    if (!disposed && frame === undefined) frame = owner.requestAnimationFrame(sync);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  schedule();
  return () => {
    disposed = true;
    observer.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    syncPanels(undefined);
    decorated.forEach((row, card) => clear(card, row));
  };
}

function BladesMetalwork(): ReactElement {
  const id = useId();
  const metal = `${id}-metal`;
  const grain = `${id}-grain`;
  const green = `${id}-green`;
  const face = "M-3 9 C151 -8 303 5 451 31 C570 52 706 91 839 107 C984 125 1108 126 1203 111"
    + " L1203 132 C1122 151 993 152 848 143 C657 139 497 129 321 128 C190 128 84 132 -3 131 Z";
  return (
    <svg data-ac-xenia-blade-metal="" viewBox="0 0 1200 145" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={metal} x1="2%" y1="0%" x2="32%" y2="100%">
          <stop offset="0" stopColor="#ece7d9" />
          <stop offset=".36" stopColor="#d8d1c4" />
          <stop offset=".76" stopColor="#9b988e" />
          <stop offset="1" stopColor="#bcb8ac" />
        </linearGradient>
        <radialGradient id={green} cx="46%" cy="42%" r="72%">
          <stop offset="0" stopColor="#4e672e" />
          <stop offset="1" stopColor="#24391f" />
        </radialGradient>
        <pattern id={grain} width="109" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 .6h43m3 0h63 M0 3h23m2 0h71m3 0h10" stroke="#fffdf5" strokeWidth=".32" opacity=".17" />
          <path d="M0 1.6h81m3 0h25 M0 4h62m2 0h45" stroke="#424137" strokeWidth=".31" opacity=".12" />
        </pattern>
      </defs>
      <path d="M738 88 C807 17 917 -9 1203 -2 L1203 145 H-3 V126Z" fill={`url(#${green})`} />
      <path d="M732 89 C811 17 911 -5 1203 -3" fill="none" stroke="#8f947f" strokeWidth="8" />
      <path d="M732 87 C811 15 911 -7 1203 -5" fill="none" stroke="#f1eddd" strokeWidth="2.3" />
      <path d={face} fill={`url(#${metal})`} stroke="#858478" strokeWidth="1.7" />
      <path d={face} fill={`url(#${grain})`} />
      <path d="M-3 10 C151 -7 303 6 451 32 C570 53 706 92 839 108 C984 126 1108 127 1203 112"
        fill="none" stroke="#fbf7ea" strokeWidth="1.6" opacity=".88" />
      <path d="M-3 127 C84 128 190 124 321 124 C497 125 657 135 848 139 C993 148 1122 147 1203 128"
        fill="none" stroke="#f1e9da" strokeWidth="1.2" opacity=".74" />
    </svg>
  );
}

export function XeniaAchievementsStyle({ projection, readProjection, standardSummary }: {
  readonly projection: DeckyXeniaNativeProjection;
  readonly readProjection: () => DeckyXeniaNativeProjection | undefined;
  readonly standardSummary: ReactElement;
}): ReactElement {
  const enabled = useSyncExternalStore(subscribeToStyle, readBladesEnabled, readBladesEnabled);
  const anchor = useRef<HTMLDivElement>(null);
  const [nativeHeader, setNativeHeader] = useState<Element | null>(null);
  const readCurrentProjection = useRef(readProjection);
  readCurrentProjection.current = readProjection;
  useLayoutEffect(() => {
    const element = anchor.current;
    if (!enabled || element === null) return;
    return observeXeniaBladesRows(element, () => readCurrentProjection.current(), setNativeHeader);
  }, [enabled]);

  if (!enabled) return <div ref={anchor} data-ac-xenia-achievements-style="steam" style={{ marginBlock: ".5em" }}>{standardSummary}</div>;

  const { earned, total } = projection.gamerscore;
  const { nAchieved, nTotal } = projection.model;
  const status = nativeSteamText(nTotal > 0 && nAchieved === nTotal ? "badgePerfected" : "inProgress");
  const count = nativeSteamText("xeniaBladesUnlockedCount", { earned: nAchieved, total: nTotal });
  const percentage = nTotal > 0 ? new Intl.NumberFormat(readNativeSteamLocale(), { style: "percent" }).format(nAchieved / nTotal) : undefined;
  const earnedScore = <strong>{formatNativeSteamNumber(earned)}</strong>;
  const score = <div data-ac-xenia-blade-score="">
    <span className="ac-xenia-score-figure">
      {total > 0 && earnedScore}
      <span className="ac-xenia-score-unit">
        {total > 0 ? <span>/ {formatNativeSteamNumber(total)}</span> : earnedScore}
        <svg className="ac-xenia-score-symbol" viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="10" r="10" fill="#e7e8d9" />
          <path d="M13.25 6.85C12.42 6.02 11.35 5.6 10.1 5.6C7.62 5.6 5.75 7.45 5.75 10C5.75 12.63 7.6 14.4 10.13 14.4C11.65 14.4 13.01 13.83 14.25 12.68V10.1H10.72"
            fill="none" stroke="#283423" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
    <span className="ac-xenia-score-label">Gamerscore</span>
  </div>;

  return (
    <div ref={anchor} data-ac-xenia-achievements-style="blades">
      <div data-ac-xenia-blade-brand=""><img src={xbox360GamerscoreLogoUrl} alt="Xbox 360™" width={344} height={76} /></div>
      <style>{STYLE}</style>
      {nativeHeader === null ? <div data-ac-xenia-blade-fallback="">{score}</div> : createPortal(
        <div data-ac-xenia-blade-overview="">
          <BladesMetalwork />
          {score}
          <div data-ac-xenia-blade-metrics="">
            <div className="ac-xenia-progress-label">
              <span>{status}</span><span aria-hidden="true">|</span><span>{count}</span>
              {percentage !== undefined && <><span aria-hidden="true">|</span><span>{percentage}</span></>}
            </div>
            {nTotal > 0 && <progress aria-label={count} max={nTotal} value={nAchieved} />}
          </div>
        </div>, nativeHeader,
      )}
    </div>
  );
}
