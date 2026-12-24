import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { moveLibraryFocus } from "./decky-library-focus";
import { GamepadButton, type GamepadEvent } from "@decky/ui";

const header = '[role="tab"][aria-selected="true"][aria-controls]';
const feed = "[data-achievement-companion-ra-activity],[data-ac-native-local-activity]";

function visible(element: HTMLElement) {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && !element.closest('[hidden],[inert],[aria-hidden="true"]')
    && element.ownerDocument.defaultView?.getComputedStyle(element).visibility !== "hidden";
}

// A shortcut's screenshots are a portal. Steam's focus tree places the
// hidden placeholder and Notes before it, even when Media is above Notes.
function adjacentRow(pane: HTMLElement, from: HTMLElement, down: boolean, tab: HTMLElement) {
  const milestones = pane.querySelector<HTMLElement>("[data-ac-game-milestones]");
  const banner = milestones && visible(milestones) ? milestones : undefined;
  if (banner && from === tab) return banner;
  if (from === banner && !down) return tab;
  const media = pane.querySelector("[data-ac-shortcut-media]:not([hidden])");
  if (!media && (!banner || (from !== banner && down))) return;
  const region = from.closest('[role="region"]');
  const controls = Array.from(pane.querySelectorAll<HTMLElement>(
    '[role="region"] :is([role="button"],[role="link"],button).Focusable',
  )).filter(visible);
  if (banner) {
    // Bridge only the boundary with the portal. Steam owns the carousel.
    if (!media && from !== banner) {
      if (!controls.includes(from)) return;
      const top = from.getBoundingClientRect().top;
      return controls.some(node => node.getBoundingClientRect().bottom <= top + 1) ? undefined : banner;
    }
    controls.push(banner);
  }
  if (!controls.includes(from) && from !== tab) return;
  const current = from.getBoundingClientRect();
  const candidates = controls.map(element => ({ element, rect: element.getBoundingClientRect() }))
    .filter(({ rect }) => from === tab || (down ? rect.top >= current.bottom - 1 : rect.bottom <= current.top + 1))
    .sort((a, b) => (down ? a.rect.top - b.rect.top : b.rect.bottom - a.rect.bottom) || a.rect.left - b.rect.left);
  const target = candidates[0]?.element;
  // Preserve native carousel selection and within-section navigation.
  if (target && region && region === target.closest('[role="region"]')) return;
  // At the last visible row Steam would wrap back into the portal.
  return target ?? (down ? from : tab);
}

// The outer game page can still show the Play bar even when Steam
// reports that the focused row fits inside its own scrolling tab.
export function observeLibraryPanelFocus(root: HTMLElement, pane: HTMLElement) {
  const owner = pane.ownerDocument.defaultView;
  if (!owner) return;
  let pending = 0;
  const reveal = () => {
    if (pending) return;
    pending = owner.requestAnimationFrame(() => {
      pending = 0;
      if (root === pane && !pane.querySelector(feed)) return;
      if (!root.matches(":focus-within") && !root.querySelector(".gpfocus")) return;
      const bounds = pane.getBoundingClientRect();
      if (bounds.bottom <= owner.innerHeight + 1) return;
      const outer = findDeckyScrollContainerAncestor(pane);
      if (!outer) return;
      const excess = bounds.bottom - Math.min(owner.innerHeight, outer.getBoundingClientRect().bottom);
      if (excess > 1) outer.scrollTop += Math.min(excess, Math.max(0, bounds.top));
    });
  };
  const enter = (event: FocusEvent) => {
    const previous = event.relatedTarget as Element | null;
    if (previous?.closest?.(".ac-native-up-next__grid") && (event.target as Element).closest(".ac-native-up-next__grid")) return;
    reveal();
  };
  root.addEventListener("focusin", enter);
  owner.addEventListener("resize", reveal);
  return () => {
    owner.cancelAnimationFrame(pending);
    root.removeEventListener("focusin", enter);
    owner.removeEventListener("resize", reveal);
  };
}

export function connectLibraryRows(root: HTMLElement, pane: HTMLElement, section: string) {
  const move = (raw: Event) => {
    const event = raw as GamepadEvent;
    const down = event.detail?.button === GamepadButton.DIR_DOWN;
    if (event.defaultPrevented || (!down && event.detail?.button !== GamepadButton.DIR_UP)) return;
    const tab = root.querySelector<HTMLElement>(header);
    const from = (event.target as Element | null)?.closest<HTMLElement>(".Focusable");
    if (!from || !tab || tab.getAttribute("aria-controls") !== pane.id || (from !== tab && !pane.contains(from))
      || from.closest('[role="dialog"],[role="menu"],input,textarea,[contenteditable="true"]')) return;
    if (from === tab && !down) return;
    let target: HTMLElement | undefined;
    if (section === "YourStuff") {
      target = adjacentRow(pane, from, down, tab);
    } else if (section === "WhatsNew") {
      const activity = pane.querySelector(feed);
      if (!activity || (from !== tab && !activity.contains(from))) return;
      // The hidden stock feed still has Steam navigation nodes. Skip them
      // between days, keeping the nearest horizontal position on each row.
      const current = from.getBoundingClientRect();
      let distance = Infinity;
      let horizontal = Infinity;
      for (const link of activity.querySelectorAll<HTMLElement>('[role="link"].Focusable')) {
        const rect = link.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const dy = from === tab ? rect.top + pane.scrollTop : down ? rect.top - current.top : current.top - rect.top;
        if ((from !== tab && dy < current.height / 2) || dy > distance) continue;
        const dx = from === tab ? rect.left : Math.abs(rect.left - current.left);
        if (dy === distance && dx >= horizontal) continue;
        if (!visible(link)) continue;
        distance = dy;
        horizontal = dx;
        target = link;
      }
      if (!target && from !== tab) target = down ? from : tab;
    } else {
      const first = pane.querySelector<HTMLElement>('[data-ac-ra-strip], [data-ac-hunters-strip], [data-achievement-companion-native-community-mode][data-achievement-companion-selected="true"]');
      if (first && from === tab && down) target = first;
      if (first && !down && from === first) target = tab;
      if (first?.hasAttribute("data-ac-ra-strip")) {
        if (from === first && down) {
          target = pane.querySelector<HTMLElement>('[data-achievement-companion-native-community-mode][data-achievement-companion-selected="true"]') ?? undefined;
        }
        if (!down && from.hasAttribute("data-achievement-companion-native-community-mode")) target = first;
      }
      // The Steam Community grid lives in a separate focus tree. Bridge only
      // its top edge so navigation inside the masonry grid remains native.
      if (first?.hasAttribute("data-ac-hunters-strip") && !down && from !== first) {
        const cell = from.closest('[role="gridcell"]');
        const grid = cell?.closest('[role="grid"]');
        if (grid && cell && cell.getBoundingClientRect().top <= grid.getBoundingClientRect().top + 1) target = first;
      }
    }
    if (!target || !visible(target) || !moveLibraryFocus(event, target)) return;
    if (target === tab || target.hasAttribute("data-ac-ra-strip") || target.hasAttribute("data-ac-hunters-strip") || target.hasAttribute("data-ac-game-milestones")) {
      pane.scrollTop = 0;
    }
    event.preventDefault();
    event.stopPropagation();
  };
  const release = section === "WhatsNew" ? observeLibraryPanelFocus(pane, pane) : undefined;
  root.addEventListener("vgp_ondirection", move, true);
  return () => {
    release?.();
    root.removeEventListener("vgp_ondirection", move, true);
  };
}

export function observeLibraryTabClearance(root: HTMLElement) {
  const owner = root.ownerDocument.defaultView;
  if (!owner) return;
  let bar: HTMLElement | null = null;
  let panel: HTMLElement | null = null;
  const measure = () => {
    if (!bar || !panel) return;
    const bounds = bar.getBoundingClientRect();
    const padding = parseFloat(owner.getComputedStyle(panel).paddingTop) || 0;
    const covered = bounds.bottom - panel.getBoundingClientRect().top;
    const inset = Math.max(0, Math.ceil(covered - padding));
    panel.style.setProperty("--ac-tabs-overlap", inset + "px");
    panel.style.setProperty("--ac-tabs-clearance", Math.ceil(padding + inset + 12) + "px");
  };
  const resize = new owner.ResizeObserver(measure);
  const sync = () => {
    const tab = root.querySelector<HTMLElement>(header);
    const next = root.ownerDocument.getElementById(tab?.getAttribute("aria-controls") ?? "");
    if (panel === next && bar === tab?.parentElement) return;
    resize.disconnect();
    panel?.style.removeProperty("--ac-tabs-clearance");
    panel?.style.removeProperty("--ac-tabs-overlap");
    panel = next;
    bar = tab?.parentElement ?? null;
    if (bar) resize.observe(bar);
    if (panel) resize.observe(panel);
    measure();
  };
  const observer = new owner.MutationObserver(sync);
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected"] });
  sync();
  return () => {
    observer.disconnect();
    resize.disconnect();
    panel?.style.removeProperty("--ac-tabs-clearance");
    panel?.style.removeProperty("--ac-tabs-overlap");
  };
}
