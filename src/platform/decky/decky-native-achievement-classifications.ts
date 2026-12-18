import type { NormalizedAchievement } from "@core/domain";
import { getAchievementTypeBadgeDescriptor, getNativeAchievementTypeLabel, getNativeAchievementTypeLabelStyle } from "./decky-achievement-type-badge";
import { nativeAchievementId } from "./decky-native-achievement-jump";

const ROW_SELECTOR = "div[style*='position: absolute']";

interface DecoratedCard {
  readonly label: HTMLElement;
  readonly title: HTMLElement;
  readonly previousTitlePadding: string;
  readonly previousTitleBoxSizing: string;
}

/** Adds semantic labels to the native full achievement list, not the Your Stuff carousel. */
export function observeNativeAchievementClassifications(
  document: Document,
  getAchievements: () => readonly NormalizedAchievement[] | undefined,
): () => void {
  const ownerWindow = document.defaultView;
  if (ownerWindow === null || document.body === null) return () => undefined;
  const decorated = new Map<HTMLElement, DecoratedCard>();
  let indexedAchievements: readonly NormalizedAchievement[] | undefined;
  let byId = new Map<string, NormalizedAchievement>();
  let frame: number | undefined;
  let disposed = false;

  const clear = (card: HTMLElement): void => {
    const existing = decorated.get(card);
    if (existing === undefined) return;
    existing.label.remove();
    existing.title.style.paddingRight = existing.previousTitlePadding;
    existing.title.style.boxSizing = existing.previousTitleBoxSizing;
    decorated.delete(card);
  };

  const sync = (): void => {
    frame = undefined;
    if (disposed) return;
    const achievements = getAchievements();
    if (achievements !== indexedAchievements) {
      indexedAchievements = achievements;
      byId = new Map(achievements?.map(achievement => [`ra:${achievement.achievementId}`, achievement] as const));
    }
    if (byId.size === 0) {
      for (const card of decorated.keys()) clear(card);
      return;
    }
    const cards = [...document.querySelectorAll<HTMLElement>(ROW_SELECTOR)].filter(card =>
      card.style.position === "absolute" && card.parentElement?.style.position === "relative",
    );
    const visible = new Set(cards);
    for (const card of decorated.keys()) if (!visible.has(card) || !card.isConnected) clear(card);

    const newLabels: DecoratedCard[] = [];
    for (const card of cards) {
      const id = nativeAchievementId(card);
      const achievement = id === undefined ? undefined : byId.get(id);
      const classification = achievement?.classification;
      const descriptor = getAchievementTypeBadgeDescriptor(classification);
      const localizedLabel = getNativeAchievementTypeLabel(classification);
      const title = achievement === undefined || descriptor === undefined || localizedLabel === undefined
        ? undefined : [...card.querySelectorAll<HTMLElement>("div")].find(element =>
          element.children.length === 0 && element.textContent?.trim() === achievement.title,
        );
      if (localizedLabel === undefined || title === undefined) {
        clear(card);
        continue;
      }
      const current = decorated.get(card);
      if (current !== undefined && current.label.parentElement === card && current.title === title
        && current.label.dataset["achievementCompanionClassificationId"] === id
        && current.label.textContent === localizedLabel) continue;
      clear(card);

      const label = document.createElement("span");
      label.dataset["achievementCompanionClassificationId"] = id;
      label.textContent = localizedLabel;
      Object.assign(label.style, {
        ...getNativeAchievementTypeLabelStyle(classification),
        pointerEvents: "none",
        position: "absolute",
        right: "10px",
        top: "15px",
        zIndex: "1",
      });
      const next = {
        label,
        title,
        previousTitlePadding: title.style.paddingRight,
        previousTitleBoxSizing: title.style.boxSizing,
      };
      decorated.set(card, next);
      card.append(label);
      newLabels.push(next);
    }
    // Measure the newly appended labels together before writing any title padding.
    const sizes = newLabels.map(({ label, title }) => ({ title, width: Math.ceil(label.getBoundingClientRect().width) }));
    for (const { title, width } of sizes) {
      title.style.boxSizing = "border-box";
      title.style.paddingRight = `${width + 24}px`;
    }
  };

  const schedule = (): void => {
    if (disposed || frame !== undefined) return;
    frame = ownerWindow.requestAnimationFrame(sync);
  };
  const observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  schedule();
  return () => {
    disposed = true;
    observer.disconnect();
    if (frame !== undefined) ownerWindow.cancelAnimationFrame(frame);
    for (const card of decorated.keys()) clear(card);
  };
}
