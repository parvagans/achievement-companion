import { nativeAchievementId } from "./decky-native-achievement-jump";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon, nativeTrophyGradeIconStyle } from "./decky-native-trophy-grade-icon";

const NATIVE_LIST_ROWS = "[data-tableindex], div[style*='position: absolute']";
const NATIVE_DESCRIPTIONS = "[class*='desc' i]";

interface TrophyGradeSurface {
  readonly model: NativeSteamAchievements;
  readonly isList: boolean;
}

function matchText(host: HTMLElement, value: string): boolean {
  const children = [...host.children].filter(child => !child.hasAttribute("data-ac-trophy-grade"));
  return children.length === 0 && host.textContent?.trim() === value.trim();
}

function findGradeHost(card: HTMLElement, row: NativeSteamAchievement): HTMLElement | undefined {
  const elements = [...card.querySelectorAll<HTMLElement>("div, span, p")];
  const description = row.strDescription.trim();
  if (description === "") return elements.find(element => matchText(element, row.strName));
  return elements.find(element => element.matches(NATIVE_DESCRIPTIONS) && matchText(element, description))
    ?? elements.reverse().find(element => matchText(element, description));
}

/** Decorate verified PlayStation rows without replacing Steam's focusable or virtualized components. */
export function observeNativeTrophyGrades(
  document: Document, getSurface: () => TrophyGradeSurface | undefined, root: HTMLElement = document.body,
): () => void {
  const owner = document.defaultView;
  if (owner === null || root === null) return () => undefined;
  const mounted = new Map<HTMLElement, HTMLImageElement>();
  let frame: number | undefined;
  let disposed = false;

  function sync(): void {
    frame = undefined;
    if (disposed) return;
    const surface = getSurface();
    const seen = new Set<HTMLElement>();
    if (surface !== undefined) {
      const { model, isList } = surface;
      const rows = new Map([...model.vecHighlight, ...model.vecAchievedHidden, ...model.vecUnachieved].map(row => [row.strID, row]));
      for (const card of root.querySelectorAll<HTMLElement>(isList ? NATIVE_LIST_ROWS : NATIVE_DESCRIPTIONS)) {
        const id = nativeAchievementId(card);
        const row = id === undefined ? undefined : rows.get(id);
        const grade = row?.trophyGrade;
        if (row === undefined || grade === undefined || (row.bHidden && !row.bAchieved)) continue;
        const host = isList ? findGradeHost(card, row)
          : row.strDescription.trim() !== "" && matchText(card, row.strDescription) ? card : undefined;
        if (host === undefined || seen.has(host)) continue;
        seen.add(host);
        const descriptor = nativeTrophyGradeIcon(grade);
        const previous = mounted.get(host);
        if (previous?.parentElement === host && previous.dataset["acTrophyGrade"] === grade && previous.alt === descriptor.alt) continue;
        previous?.remove();
        const icon = document.createElement("img");
        icon.src = descriptor.src;
        icon.alt = descriptor.alt;
        icon.title = descriptor.alt;
        icon.dataset["acTrophyGrade"] = grade;
        Object.assign(icon.style, nativeTrophyGradeIconStyle);
        host.prepend(icon);
        mounted.set(host, icon);
      }
    }
    mounted.forEach((icon, host) => {
      if (seen.has(host) && host.isConnected) return;
      icon.remove();
      mounted.delete(host);
    });
  }

  const schedule = (): void => {
    if (!disposed && frame === undefined) frame = owner.requestAnimationFrame(sync);
  };

  const Observer = (owner as Window & typeof globalThis).MutationObserver;
  const observer = new Observer(schedule);
  observer.observe(root, { childList: true, subtree: true, characterData: true });
  schedule();
  return () => {
    disposed = true;
    observer.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    mounted.forEach(icon => icon.remove());
    mounted.clear();
  };
}
