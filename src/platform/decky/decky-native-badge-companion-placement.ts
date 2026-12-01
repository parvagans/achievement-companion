import { appDetailsClasses } from "@decky/ui";
import { useLayoutEffect, useRef, useState } from "react";
import { useDeckySettings } from "./decky-settings";
import { measureNativeUpNextPreviewPlacement, placeNativeUpNextPreview, toNativeUpNextBadgeOffset, type NativeUpNextBadgeOffset } from "./decky-native-up-next-preview-model";

export function useNativeBadgeCompanionPlacement(badge: HTMLElement, active: boolean, content: unknown, layout?: string) {
  const settings = useDeckySettings();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [placement, setPlacement] = useState<NativeUpNextBadgeOffset>();
  useLayoutEffect(() => {
    if (!active) return;
    const document = badge.ownerDocument;
    const window = document.defaultView;
    const container = badge.parentElement;
    const header = Array.from(container?.children ?? []).find((element) => typeof element.className === "string" && element.className.includes(appDetailsClasses.Header)) ?? container?.firstElementChild;
    if (window === null || header === undefined || header === null || header === badge) return;
    const measure = (): void => {
      const card = cardRef.current;
      if (card === null || !badge.isConnected) return;
      if (window.getComputedStyle(badge).visibility === "hidden") {
        setPlacement(undefined);
        return;
      }
      const shell = badge.querySelector<HTMLElement>("[data-ac-game-page-badge-variant]");
      const badgeRect = badge.getBoundingClientRect();
      const anchor = shell?.getBoundingClientRect() ?? badgeRect;
      const scaleX = badgeRect.width / Math.max(1, badge.offsetWidth);
      const scaleY = badgeRect.height / Math.max(1, badge.offsetHeight);
      if (scaleX <= 0 || scaleY <= 0) {
        setPlacement(undefined);
        return;
      }
      card.style.width = `${anchor.width / scaleX}px`;
      // Measure the shell's width, not its silhouette: Classic's capsule radius
      // is unsuitable for multiline content. The card owns its Minimal radius.
      const obstacles = Array.from(header.querySelectorAll<HTMLElement>('button,a[href],[tabindex]:not([tabindex="-1"]),[role="button"]'));
      for (const sibling of Array.from(container?.children ?? [])) {
        if (sibling === badge || sibling === header || sibling === card) continue;
        if (["absolute", "fixed"].includes(window.getComputedStyle(sibling).position)) obstacles.push(sibling as HTMLElement);
      }
      const rects = obstacles.filter((element) => window.getComputedStyle(element).visibility !== "hidden" && window.getComputedStyle(element).display !== "none")
        .map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0);
      // Never crop text to force a fit. Prefer a usable compact indication when
      // the full description has no safe slot; A still opens the details page.
      const next = measureNativeUpNextPreviewPlacement(card, (size) => placeNativeUpNextPreview(anchor, header.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, size, rects));
      // Steam's badge and a focusable companion cannot be nested buttons. For
      // siblings, infer the containing block from the companion's current CSS position.
      const cardRect = card.getBoundingClientRect();
      const origin = card.offsetParent === badge ? badgeRect : {
        left: cardRect.left - (Number.parseFloat(card.style.left) || 0) * scaleX,
        top: cardRect.top - (Number.parseFloat(card.style.top) || 0) * scaleY,
      };
      const offset = next === undefined ? undefined : toNativeUpNextBadgeOffset(next, origin, scaleX, scaleY);
      setPlacement(previous => previous?.left === offset?.left && previous?.top === offset?.top ? previous : offset);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(badge); resize.observe(header); if (cardRef.current !== null) resize.observe(cardRef.current);
    const mutation = new MutationObserver(measure);
    mutation.observe(badge, { attributes: true, attributeFilter: ["style"] });
    window.addEventListener("resize", measure);
    badge.addEventListener("transitionend", measure);
    document.addEventListener("scroll", measure, true);
    return () => { resize.disconnect(); mutation.disconnect(); window.removeEventListener("resize", measure); badge.removeEventListener("transitionend", measure); document.removeEventListener("scroll", measure, true); };
  }, [active, badge, content, layout, settings.gamePageAchievementBadgePosition, settings.gamePageAchievementBadgeSize, settings.gamePageAchievementBadgeStyle]);
  return { cardRef, placement };
}
