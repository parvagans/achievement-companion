import { nativeAchievementId } from "./decky-native-achievement-jump";
import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon, nativeTrophyGradeIconStyle } from "./decky-native-trophy-grade-icon";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText } from "./native-localization";
import { subscribeDeckySettings } from "./decky-settings";

const NATIVE_LIST_ROWS = "[data-tableindex], div[style*='position: absolute']";
const NATIVE_DESCRIPTIONS = "[class*='desc' i]";
const progressRow = "data-ac-psn-trophy-progress-row";
const progressDecoration = "data-ac-psn-trophy-progress";
const partial = `[${progressRow}="partial"]`;
const earned = `[${progressRow}="earned"]`;
const decoration = `[${progressDecoration}]`;
const countText = "[data-ac-psn-progress-count]";
const percentText = "[data-ac-psn-progress-percent]";
const ps5 = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps5"]`;
const expandedTheme = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}][data-ac-native-achievement-layout="expanded"]`;
// Steam renders the progressbar inside its own width-setting wrapper, after the count.
const nativeTrack = 'div:has(> [role="progressbar"])';
const nativeCount = 'div:has(+ div > [role="progressbar"])';
const fallback = `${partial}:not(:has([role="progressbar"]))`;

const PSN_TROPHY_PROGRESS_CSS = `
${decoration} { display: none; pointer-events: none; font-variant-numeric: tabular-nums; white-space: nowrap; }
${fallback} { box-sizing: border-box; padding-inline-end: calc(var(--ac-native-progress-width, 8em) + 1.75em); }
${fallback}:where([data-tableindex]:not([style*="position: absolute"])) { position: relative; }
${fallback} > ${decoration} {
  position: absolute; inset-inline-end: 1.25em; top: 50%; transform: translateY(-50%);
  display: flex; flex-direction: column-reverse; gap: .25em; align-items: flex-end; color: #dce5ef;
}
${decoration}:has(> ${countText}) > ${percentText} { display: none; }
${decoration} > progress {
  appearance: none; display: block; border: 0;
  inline-size: var(--ac-native-progress-width, 8em); block-size: var(--ac-native-progress-height, .38em);
  background: #080b10; border-radius: 999px; overflow: hidden;
}
${decoration} > progress::-webkit-progress-bar { background: transparent; }
${decoration} > progress::-webkit-progress-value { background: var(--gpColor-Blue, #1a9fff); }
${expandedTheme} ${partial} ${nativeTrack} { inline-size: var(--ac-native-progress-width); }
${expandedTheme} ${partial} [role="progressbar"] { block-size: var(--ac-native-progress-height); }
${expandedTheme} ${partial} :is(${nativeCount}, ${decoration} > span) {
  color: #e0e7f0; font-size: .9375rem; font-weight: 550;
}
/* Preserve the wider personal-progress readout when Steam\x27s own style is selected. */
@media (min-width: 1100px) {
  ${partial}:not([${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}] *) {
    --ac-native-progress-width: clamp(200px, 17vw, 288px); --ac-native-progress-height: 9px;
  }
  ${partial}:not([${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}] *) ${nativeTrack} { width: var(--ac-native-progress-width); }
  ${partial}:not([${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}] *) [role="progressbar"] { height: var(--ac-native-progress-height); }
  ${partial}:not([${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}] *) :is(${nativeCount}, ${decoration} > span) {
    color: #e0e7f0; font-size: 15px; font-weight: 550;
  }
}
${ps5} ${partial} { box-sizing: border-box; padding-inline-end: 4.65em; }
${ps5} :is(${partial}, ${earned}) > ${decoration} {
  display: block; position: absolute; inset: 0; transform: none; border-radius: inherit;
}
${ps5} ${partial} ${nativeCount},
${ps5} :is(${partial}, ${earned}) ${nativeTrack} { display: none; }
${ps5} :is(${partial}, ${earned}) > ${decoration} > progress {
  position: absolute; inset-inline: 1px; bottom: 1px; inline-size: calc(100% - 2px); block-size: 3px;
  border-radius: 0 0 max(0px, calc(var(--ac-row-radius, 6px) - 1px)) max(0px, calc(var(--ac-row-radius, 6px) - 1px));
  background: var(--ac-hero-track, #171d29);
}
${ps5} :is(${partial}, ${earned}) > ${decoration} > progress::-webkit-progress-value {
  background: var(--ac-hero-fill, linear-gradient(90deg, #488ae4, #a9ccff));
}
${ps5} ${decoration} > ${countText} { display: none; }
${ps5} ${decoration} > ${percentText} {
  display: block;
  position: absolute; inset-inline-end: 1em; bottom: .55em;
  color: #e8f1ff; font-weight: 550;
}
`;

interface TrophyGradeSurface {
  readonly model: NativeSteamAchievements;
  readonly isList: boolean;
  readonly isPs5?: boolean;
}

function matchText(host: HTMLElement, value: string): boolean {
  if (host.children.length === 0) return host.textContent?.trim() === value.trim();
  const children = [...host.children].filter(child => !child.hasAttribute("data-ac-trophy-grade"));
  return children.length === 0 && [...host.childNodes].filter(node => node.nodeType === 3)
    .map(node => node.textContent).join("").trim() === value.trim();
}

function findGradeHost(card: HTMLElement, row: NativeSteamAchievement): HTMLElement | undefined {
  const elements = [...card.querySelectorAll<HTMLElement>("div, span, p")];
  const description = row.strDescription.trim();
  if (description === "") return elements.find(element => matchText(element, row.strName));
  return elements.find(element => element.matches(NATIVE_DESCRIPTIONS) && matchText(element, description))
    ?? elements.reverse().find(element => matchText(element, description));
}

function createTrophyProgress(document: Document, details: {
  readonly fraction: number; readonly label: string; readonly name: string;
  readonly earned: boolean; readonly count: string | undefined;
}): HTMLSpanElement {
  const { fraction, label, name, earned, count } = details;
  const progress = document.createElement("span");
  progress.setAttribute(progressDecoration, "");
  const track = document.createElement("progress");
  track.value = fraction;
  track.max = 1;
  track.setAttribute("aria-label", name);
  progress.append(track);
  if (earned) {
    progress.setAttribute("aria-hidden", "true");
    return progress;
  }
  const text = document.createElement("span");
  text.textContent = label;
  text.setAttribute("data-ac-psn-progress-percent", "");
  text.setAttribute("aria-hidden", "true");
  progress.append(text);
  if (count !== undefined) {
    const text = document.createElement("span");
    text.textContent = count;
    text.setAttribute("data-ac-psn-progress-count", "");
    text.setAttribute("aria-hidden", "true");
    progress.append(text);
  }
  return progress;
}

/** Decorate verified PlayStation rows without replacing Steam's focusable or virtualized components. */
export function observeNativeTrophyGrades(
  document: Document, getSurface: () => TrophyGradeSurface | undefined, root: HTMLElement = document.body,
  subscribe?: (listener: () => void) => () => void,
): () => void {
  const owner = document.defaultView;
  if (owner === null || root === null) return () => undefined;
  const mounted = new Map<HTMLElement, { readonly card: HTMLElement; readonly icon: HTMLImageElement }>();
  const progressByRow = new Map<HTMLElement, {
    readonly element: HTMLSpanElement; readonly fraction: number; readonly label: string;
    readonly name: string; readonly earned: boolean; readonly count: string | undefined;
  }>();
  let indexedModel: NativeSteamAchievements | undefined;
  let rows = new Map<string, NativeSteamAchievement>();
  let style: HTMLStyleElement | undefined;
  let frame: number | undefined;
  let disposed = false;
  let indexedSurface: Pick<TrophyGradeSurface, "isList" | "isPs5"> | undefined;
  let fullPass = true;
  const dirtyCards = new Set<HTMLElement>();

  function sync(): void {
    frame = undefined;
    if (disposed) return;
    const surface = getSurface();
    let full = fullPass || surface?.isList !== indexedSurface?.isList || surface?.isPs5 !== indexedSurface?.isPs5;
    fullPass = false;
    indexedSurface = surface;
    const seen = new Set<HTMLElement>();
    const seenProgress = new Set<HTMLElement>();
    if (surface !== undefined) {
      const { model, isList, isPs5 } = surface;
      if (indexedModel?.vecHighlight !== model.vecHighlight || indexedModel.vecAchievedHidden !== model.vecAchievedHidden
        || indexedModel.vecUnachieved !== model.vecUnachieved) {
        indexedModel = model;
        full = true;
        rows = new Map([...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved].map(row => [row.strID, row]));
      }
      const cards = full ? root.querySelectorAll<HTMLElement>(isList ? NATIVE_LIST_ROWS : NATIVE_DESCRIPTIONS) : Array.from(dirtyCards);
      for (const card of cards) {
        if (!card.isConnected || !full && !card.matches(NATIVE_LIST_ROWS)) continue;
        const id = nativeAchievementId(card);
        const row = id === undefined ? undefined : rows.get(id);
        const grade = row?.trophyGrade;
        if (row === undefined || grade === undefined || (row.bHidden && !row.bAchieved)) continue;
        const host = isList ? findGradeHost(card, row)
          : row.strDescription.trim() !== "" && matchText(card, row.strDescription) ? card : undefined;
        if (host === undefined || seen.has(host)) continue;
        seen.add(host);
        const completed = isPs5 === true && row.bAchieved;
        const fraction = completed ? 1 : row.bAchieved ? undefined : row.psnProgress;
        if (isList && fraction !== undefined) {
          seenProgress.add(card);
          const label = formatNativeSteamPercent(fraction);
          const name = nativeSteamText("psnTrophyProgress");
          const count = !completed && row.flMaxProgress > 1
            ? `${formatNativeSteamNumber(row.flCurrentProgress)} / ${formatNativeSteamNumber(row.flMaxProgress)}` : undefined;
          const old = progressByRow.get(card);
          if (old?.element.parentElement !== card || old.fraction !== fraction || old.label !== label
            || old.name !== name || old.earned !== completed || old.count !== count) {
            if (style === undefined) {
              style = document.createElement("style");
              style.textContent = PSN_TROPHY_PROGRESS_CSS;
              document.head.append(style);
            }
            old?.element.remove();
            const details = { fraction, label, name, earned: completed, count };
            const element = createTrophyProgress(document, details);
            card.setAttribute(progressRow, completed ? "earned" : "partial");
            card.append(element);
            progressByRow.set(card, { element, ...details });
          }
        }
        const descriptor = nativeTrophyGradeIcon(grade);
        const previous = mounted.get(host)?.icon;
        if (previous?.parentElement === host && previous.dataset["acTrophyGrade"] === grade && previous.alt === descriptor.alt) continue;
        previous?.remove();
        const icon = document.createElement("img");
        icon.src = descriptor.src;
        icon.alt = descriptor.alt;
        icon.title = descriptor.alt;
        icon.dataset["acTrophyGrade"] = grade;
        Object.assign(icon.style, nativeTrophyGradeIconStyle);
        host.prepend(icon);
        mounted.set(host, { card, icon });
      }
    }
    mounted.forEach(({ card, icon }, host) => {
      if (host.isConnected && (!full && !dirtyCards.has(card) || seen.has(host))) return;
      icon.remove();
      mounted.delete(host);
    });
    progressByRow.forEach(({ element }, card) => {
      if (card.isConnected && (!full && !dirtyCards.has(card) || seenProgress.has(card))) return;
      element.remove();
      card.removeAttribute(progressRow);
      progressByRow.delete(card);
    });
    dirtyCards.clear();
    if (progressByRow.size === 0) {
      style?.remove();
      style = undefined;
    }
  }

  const schedule = (): void => {
    if (!disposed && frame === undefined) frame = owner.requestAnimationFrame(sync);
  };

  const scheduleFull = (): void => {
    fullPass = true;
    schedule();
  };
  const ownDecoration = `[data-ac-trophy-grade], ${decoration}`;
  const affectedCards = (node: Node, includeDescendants = false): void => {
    const element = node.nodeType === 1 ? node as Element : node.parentElement;
    for (let card = element?.closest<HTMLElement>(NATIVE_LIST_ROWS); card != null && root.contains(card);
      card = card.parentElement?.closest<HTMLElement>(NATIVE_LIST_ROWS)) dirtyCards.add(card);
    if (includeDescendants && node.nodeType === 1 && element?.firstElementChild != null) {
      for (const card of element.querySelectorAll<HTMLElement>(NATIVE_LIST_ROWS)) dirtyCards.add(card);
    }
  };
  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const observer = new Observer(records => {
    for (const record of records) {
      const target = record.target.nodeType === 1 ? record.target as Element : record.target.parentElement;
      if (target?.closest(ownDecoration) != null) continue;
      if (record.type === "childList" && record.removedNodes.length === 0 && [...record.addedNodes]
        .every(node => node.nodeType === 1 && (node as Element).matches(ownDecoration))) continue;
      if (indexedSurface?.isList !== true) {
        scheduleFull();
        return;
      }
      if (record.type === "attributes" && record.attributeName === "data-tableindex") dirtyCards.add(record.target as HTMLElement);
      affectedCards(record.target);
      for (const node of record.addedNodes) affectedCards(node, true);
      for (const node of record.removedNodes) {
        if (node.nodeType !== 1) continue;
        // A removed subtree can contain a row which no longer has a path to the root.
        const removed = node as Element;
        if (removed.matches(NATIVE_LIST_ROWS) || removed.firstElementChild !== null && removed.querySelector(NATIVE_LIST_ROWS) !== null) {
          schedule();
        }
      }
    }
    if (dirtyCards.size > 0) schedule();
  });
  observer.observe(root, { childList: true, subtree: true, characterData: true,
    attributes: true, attributeFilter: ["data-tableindex", "src"] });
  const unsubscribe = subscribe?.(scheduleFull);
  const unsubscribeSettings = subscribeDeckySettings(scheduleFull);
  scheduleFull();
  return () => {
    disposed = true;
    unsubscribe?.();
    unsubscribeSettings();
    observer.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    mounted.forEach(({ icon }) => icon.remove());
    mounted.clear();
    progressByRow.forEach(({ element }, card) => {
      element.remove();
      card.removeAttribute(progressRow);
    });
    progressByRow.clear();
    style?.remove();
  };
}
