import { observeChangedNativeAchievementRows } from "./decky-native-achievement-row-observer";
import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { subscribeDeckySettings } from "./decky-settings";
import { formatNativeSteamPercent } from "./native-localization";

const nativeProgress = '[style*="--percent:"]';
const rowSelector = "[data-tableindex]";
const rowMarker = "data-ac-steam-progress-row";
const sourceMarker = "data-ac-steam-progress-source";
const barMarker = "data-ac-steam-progress-bar";
const labelMarker = "data-ac-steam-progress-percent";
const progressRow = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="steam"] [${rowMarker}]`;
const nativeCount = /^\s*[-−]?[\p{Nd}.,\p{Zs}'’]+\s*\/\s*[-−]?[\p{Nd}.,\p{Zs}'’]+\s*$/u;

export const NATIVE_STEAM_ROW_PROGRESS_CSS = `
${progressRow} { position: relative; }
${progressRow} [${sourceMarker}] { display: none; }
${progressRow} > [${barMarker}] {
  appearance: none; position: absolute; display: block; inset-inline: 1px; inset-block-end: 1px;
  inline-size: calc(100% - 2px); block-size: 3px; margin: 0; border: 0;
  overflow: hidden; pointer-events: none; background: #0c141b;
  border-radius: 0 0 max(0px, calc(var(--ac-row-radius, 6px) - 1px)) max(0px, calc(var(--ac-row-radius, 6px) - 1px));
}
${progressRow} > [${barMarker}]::-webkit-progress-bar { background: transparent; }
${progressRow} > [${barMarker}]::-webkit-progress-value { background: linear-gradient(90deg, #2488bd, #68c9f4); }
${progressRow} [${labelMarker}] { color: #dce5ef; white-space: nowrap; font-variant-numeric: tabular-nums; }
`;

interface SteamRowProgress {
  readonly source: HTMLElement;
  readonly count: Element;
  readonly fraction: number;
}

/** Use Steam's own per-row count and fraction, and leave the separate rarity readout alone. */
export function readNativeSteamRowProgress(row: HTMLElement): SteamRowProgress | undefined {
  for (const source of row.querySelectorAll<HTMLElement>(nativeProgress)) {
    const count = source.previousElementSibling;
    if (count?.tagName !== "SPAN") continue;
    const text = Array.from(count.childNodes).filter(node => node.nodeType === 3).map(node => node.textContent).join("");
    if (!nativeCount.test(text)) continue;
    const value = source.style.getPropertyValue("--percent").trim();
    const fraction = Number(value);
    if (value !== "" && Number.isFinite(fraction) && fraction >= 0 && fraction <= 1) return { source, count, fraction };
  }
  return undefined;
}

/** Observe Steam's currently mounted rows and restore their native display when the style is disabled. */
export function observeNativeSteamRowProgress(pane: HTMLElement): () => void {
  const document = pane.ownerDocument;
  const owner = document.defaultView;
  if (owner === null) return () => undefined;
  type Entry = Pick<SteamRowProgress, "source" | "count"> & { bar: HTMLProgressElement; label: HTMLSpanElement };
  const applied = new Map<HTMLElement, Entry>();

  function remove(row: HTMLElement, entry: Entry): void {
    row.removeAttribute(rowMarker);
    entry.source.removeAttribute(sourceMarker);
    entry.bar.remove();
    entry.label.remove();
    applied.delete(row);
  }

  function sync(rows?: ReadonlySet<HTMLElement>): void {
    const changed = rows ?? new Set([
      ...applied.keys(),
      ...pane.querySelectorAll<HTMLElement>(`${rowSelector}:has(${nativeProgress})`),
    ]);
    for (const row of changed) {
      const previous = applied.get(row);
      const progress = row.matches(rowSelector) && pane.contains(row) ? readNativeSteamRowProgress(row) : undefined;
      if (progress === undefined) {
        if (previous !== undefined) remove(row, previous);
        continue;
      }
      const labelText = ` · ${formatNativeSteamPercent(progress.fraction)}`;
      if (previous?.source === progress.source && previous.count === progress.count && previous.bar.parentElement === row
        && previous.label.parentElement === progress.count) {
        if (previous.bar.value !== progress.fraction) previous.bar.value = progress.fraction;
        if (previous.label.textContent !== labelText) previous.label.textContent = labelText;
        continue;
      }
      if (previous !== undefined) remove(row, previous);
      const bar = document.createElement("progress");
      bar.setAttribute(barMarker, "");
      bar.setAttribute("aria-hidden", "true");
      bar.max = 1;
      bar.value = progress.fraction;
      const label = document.createElement("span");
      label.setAttribute(labelMarker, "");
      label.textContent = labelText;
      row.setAttribute(rowMarker, "");
      progress.source.setAttribute(sourceMarker, "");
      row.append(bar);
      progress.count.append(label);
      applied.set(row, { source: progress.source, count: progress.count, bar, label });
    }
  }

  const ownDecoration = `[${barMarker}], [${labelMarker}]`;
  const observer = observeChangedNativeAchievementRows(pane, {
    selector: rowSelector,
    rowAttributes: ["data-tableindex"],
    contentAttributes: ["style"],
    characterData: true,
    ignoreMutation(record) {
      if (record.type === "attributes" && record.attributeName === "style") {
        return !(record.target as Element).matches(`${nativeProgress}, [${sourceMarker}]`);
      }
      if (record.type === "childList" && record.removedNodes.length === 0 && record.addedNodes.length > 0) {
        return [...record.addedNodes].every(node => node.nodeType === 1 && (node as Element).matches(ownDecoration));
      }
      return false;
    },
  }, sync);
  const unsubscribe = subscribeDeckySettings(observer.scheduleFull);
  return () => {
    observer.stop();
    unsubscribe();
    for (const [row, entry] of applied) remove(row, entry);
  };
}
