import { nativeAchievementId } from "./decky-native-achievement-jump";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { formatNativeSteamNumber, readNativeSteamLocale } from "./native-localization";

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

/** Match provider row identities on Steam's mounted list and keep the original text for cleanup. */
export function observeNativeGamerscoreRows(
  pane: HTMLElement,
  readModel: () => NativeSteamAchievements | undefined,
  scoreField: "xeniaScore" | "xboxNetworkScore",
  rowMarker: string,
  badgeMarker: string,
): () => void {
  const document = pane.ownerDocument;
  const view = document.defaultView;
  if (view === null) return () => undefined;
  const owner = view;
  const decorated = new Map<HTMLElement, DecoratedRow>();
  const locale = readNativeSteamLocale(owner);
  let previousModel: NativeSteamAchievements | undefined;
  const rows = new Map<string, NativeSteamAchievement>();
  let frame: number | undefined;

  function clear(card: HTMLElement, row: DecoratedRow): void {
    row.badge.remove();
    if (row.text.data === row.description) row.text.data = row.original;
    delete card.dataset[rowMarker];
    decorated.delete(card);
  }

  function sync(): void {
    frame = undefined;
    const model = readModel();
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
        const details = row?.[scoreField];
        if (row === undefined || details === undefined || (row.bHidden && !row.bAchieved)) continue;
        const points = `${formatNativeSteamNumber(details.gamerscore, locale)} G`;
        const state = row.bAchieved ? "earned" : "locked";
        const existing = decorated.get(card);
        if (existing?.id === row.strID && existing.original === row.strDescription
          && existing.text.data === existing.description && existing.badge.parentNode === existing.text.parentNode
          && card.contains(existing.badge)) {
          if (existing.badge.textContent !== points) existing.badge.textContent = points;
          if (card.dataset[rowMarker] !== state) card.dataset[rowMarker] = state;
          retained.add(card);
          continue;
        }
        if (existing !== undefined) clear(card, existing);
        const text = readDescriptionNode(card, row.strDescription);
        if (text?.parentNode == null) continue;
        const badge = document.createElement("span");
        badge.dataset[badgeMarker] = "";
        badge.textContent = points;
        text.parentNode.insertBefore(badge, text);
        text.data = details.description;
        card.dataset[rowMarker] = state;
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
