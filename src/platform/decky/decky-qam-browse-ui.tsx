import { Focusable, GamepadButton, type FocusableProps, type GamepadEvent } from "@decky/ui";
import type { ReactNode, RefCallback } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { moveDeckyQamHomeFocusToTab } from "./decky-qam-home";
import { qamProviderFontFaces } from "./decky-qam-provider-fonts";
import { findDeckyScrollContainerAncestor, findDeckyScrollableAncestor, getDeckyPinnedHeaderBottom } from "./decky-scroll-viewport";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { qamStateStyles } from "./decky-qam-state-styles";

export function moveDeckyQamBrowseRowFocus(event: GamepadEvent): void {
  const direction = event.detail.button;
  if (direction === GamepadButton.DIR_LEFT) {
    moveDeckyQamHomeFocusToTab(event);
    return;
  }
  if (direction !== GamepadButton.DIR_UP && direction !== GamepadButton.DIR_DOWN) return;
  const row = event.currentTarget as HTMLElement;
  const up = direction === GamepadButton.DIR_UP;
  const sibling = up ? row.previousElementSibling : row.nextElementSibling;
  const root = row.closest("[data-ac-qam-browse]");
  const controls = up ? root?.querySelector<HTMLElement>("input")
    ?? root?.querySelector<HTMLElement>("[data-ac-qam-browse-segments] [aria-checked='true']")
    ?? root?.querySelector<HTMLElement>("[data-ac-qam-browse-header] [data-ac-qam-browse-button]") : undefined;
  const target = sibling?.matches("[data-ac-qam-browse-row]") ? sibling as HTMLElement : controls;
  if (!takeDeckySteamGamepadFocus(target)) return;
  event.preventDefault();
  event.stopPropagation();
  playDeckySteamNavigationSound(row.ownerDocument);
}

export function restoreDeckyQamBrowseScrollAfterFocus(target: HTMLElement, scrollTop: number): void {
  const viewport = findDeckyScrollableAncestor(target);
  // Steam may scroll again when committing native gamepad focus.
  target.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (viewport?.isConnected && target.matches(".gpfocus")) viewport.scrollTop = scrollTop;
  });
}

/** Align content within the visible part of Decky's pane, accounting for pinned controls. */
export function alignDeckyQamBrowseTarget(target: HTMLElement): void {
  if (!target.isConnected) return;
  const pane = findDeckyScrollContainerAncestor(target);
  if (pane === null) return;
  const paneTop = pane.getBoundingClientRect().top + pane.clientTop;
  const surface = target.closest<HTMLElement>("[data-ac-qam-browse], [data-ac-qam-home]") ?? target;
  const top = getDeckyPinnedHeaderBottom(surface, pane);
  const dock = target.closest("[data-ac-qam-achievements]")?.querySelector("[data-ac-qam-browse-peek]");
  const bottom = paneTop + pane.clientHeight - (dock?.getBoundingClientRect().height ?? 0);
  if (bottom <= top) return;
  const bounds = target.getBoundingClientRect();
  pane.scrollTop += (bounds.top + bounds.bottom - top - bottom) / 2;
}

/** Snap after Steam commits focus and the preview updates. */
export function centerDeckyQamBrowseTarget(target: HTMLElement, focusOwner = target): void {
  target.ownerDocument.defaultView?.requestAnimationFrame(() => {
    if (focusOwner.matches(".gpfocus") || focusOwner.ownerDocument.activeElement === focusOwner) {
      alignDeckyQamBrowseTarget(target);
    }
  });
}

export function DeckyQamBrowseButton({ children, elementRef, onSelect, primary, ...props }: Omit<FocusableProps, "onSelect"> & {
  readonly children: ReactNode;
  readonly elementRef?: RefCallback<HTMLDivElement>;
  readonly onSelect: (target: HTMLDivElement) => void;
  readonly primary?: boolean;
}): JSX.Element {
  return <Focusable {...props} ref={elementRef} role={props.role ?? "button"} tabIndex={0} noFocusRing
    data-ac-qam-browse-button={primary ? "primary" : "secondary"}
    onActivate={event => onSelect(event.currentTarget as HTMLDivElement)}
    onClick={event => onSelect(event.currentTarget as HTMLDivElement)}>{children}</Focusable>;
}

export function DeckyQamBrowseHeader({ eyebrow, title, children }: {
  readonly eyebrow: string;
  readonly title: string;
  readonly children?: ReactNode;
}): JSX.Element {
  return <header data-ac-qam-browse-header>
    <div><span title={eyebrow}>{eyebrow}</span><h2 title={title}>{title}</h2></div>
    {children === undefined ? null : <Focusable flow-children="left-right" tabIndex={-1} noFocusRing>{children}</Focusable>}
  </header>;
}

export function DeckyQamBrowseArtwork({ src, dimmed }: { readonly src?: string | undefined; readonly dimmed?: boolean }): JSX.Element {
  return <span data-ac-qam-browse-art data-ac-qam-browse-dimmed={dimmed || undefined} aria-hidden="true">
    {src ? <img key={src} src={src} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} /> : null}
    <DeckyQamDesignIcon name={dimmed ? "lock" : "gamepad-2"} size="sm" />
  </span>;
}

export function DeckyQamBrowseStyles(): JSX.Element {
  return <style>{qamProviderFontFaces + qamStateStyles + `
    [data-ac-qam-browse] {
      display: flex; flex-direction: column; min-width: 0; gap: .75rem; box-sizing: border-box;
      width: 100%; padding: 0 1rem .25rem;
      color: var(--ac-provider-ink);
      font: 400 .9375rem/1.2 "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
    }
    [data-ac-qam-browse][data-ac-responsive-layout="compact"] { padding-inline: .75rem; }
    [data-ac-qam-browse] [data-ac-qam-browse-header] {
      display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 2.75rem;
    }
    [data-ac-qam-browse-header] > div { min-width: 0; }
    [data-ac-qam-browse-header] > div:last-child:not(:first-child) { display: flex; gap: .5rem; flex: none; }
    [data-ac-qam-browse-header] span, [data-ac-qam-browse-label] {
      color: var(--ac-provider-ink-quiet); font: 600 .8125rem/1.2 "AC Chakra Petch", "AC IBM Plex Sans", system-ui, sans-serif;
      letter-spacing: .075em; text-transform: uppercase; overflow-wrap: anywhere;
    }
    [data-ac-qam-browse-header] > div:first-child > span { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    [data-ac-qam-browse-header] h2 { margin: 0; font-size: 1.25rem; line-height: 1.1; overflow-wrap: anywhere; }
    [data-ac-qam-browse] [data-ac-qam-browse-button] {
      box-sizing: border-box; display: flex; justify-content: center; align-items: center; text-align: center;
      min-width: 2.75rem; min-height: 2.75rem; padding: .375rem .5rem; gap: .35rem;
      border: 1px solid var(--ac-provider-line); border-radius: .625rem; background: var(--ac-provider-raised);
      color: var(--ac-provider-ink); font: inherit; font-weight: 700; overflow-wrap: anywhere; cursor: pointer;
    }
    [data-ac-qam-browse] [data-ac-qam-browse-button="primary"] {
      background: var(--ac-provider-focused); border-color: var(--ac-provider-ink-quiet);
    }
    [data-ac-qam-browse] [data-ac-qam-browse-button]:is(.gpfocus,:focus-visible),
    [data-ac-qam-browse] [data-ac-qam-browse-row]:is(.gpfocus,:focus-visible) {
      outline: 0; background: var(--ac-provider-focused);
      box-shadow: inset 0 0 0 3px var(--ac-provider-ink), inset 0 0 0 5px var(--ac-provider-ground);
    }
    [data-ac-qam-browse] [data-ac-qam-browse-segments] {
      display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .25rem;
      padding: .125rem; border-radius: .75rem; background: var(--ac-provider-surface);
    }
    [data-ac-qam-browse] [data-ac-qam-browse-segments] [data-ac-qam-browse-button] {
      flex-direction: column; font-size: .8125rem; gap: .125rem; border-color: transparent; padding: .25rem;
    }
    [data-ac-qam-browse] [data-ac-qam-browse-button][aria-checked="true"] { border-color: var(--ac-provider-success); }
    [data-ac-qam-browse] [data-ac-qam-browse-rows] { display: flex; flex-direction: column; gap: .5rem; }
    [data-ac-qam-browse] [data-ac-qam-browse-row] {
      display: grid; grid-template-columns: 2.75rem minmax(0,1fr); align-items: start; gap: .5rem; cursor: pointer;
      box-sizing: border-box; min-height: 3.875rem; padding: .5rem; min-width: 0;
      background: var(--ac-provider-raised); border: 1px solid var(--ac-provider-line); border-radius: .75rem;
    }
    [data-ac-qam-browse] [data-ac-qam-centered-row]:is(.gpfocus,:focus-visible) {
      outline: none; box-shadow: none;
      background: linear-gradient(120deg, color-mix(in srgb, var(--ac-qam-loading-signal) 23%, var(--ac-provider-raised)), var(--ac-provider-focused));
    }
    [data-ac-qam-browse-art] {
      display: grid; place-items: center; position: relative; overflow: hidden;
      width: 2.75rem; height: 2.75rem; border-radius: .5rem; background: var(--ac-provider-surface);
    }
    [data-ac-qam-browse-art] img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; z-index: 1; }
    [data-ac-qam-browse-art] img:not([hidden]) + * { display: none; }
    [data-ac-qam-browse-art][data-ac-qam-browse-dimmed] img { filter: grayscale(1); }
    [data-ac-qam-browse-copy] { min-width: 0; display: grid; align-self: center; gap: .125rem; }
    [data-ac-qam-browse-copy] > :is(strong,span) {
      display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1;
      overflow: hidden; overflow-wrap: anywhere;
    }
    [data-ac-qam-browse-copy] > span { color: var(--ac-provider-ink-soft); font-size: .8125rem; }
    [data-ac-qam-browse-row][data-ac-qam-grow]:is(.gpfocus,:focus-visible) [data-ac-qam-browse-copy] > :is(strong,span) { -webkit-line-clamp: 3; }
    [data-ac-qam-browse-row][data-ac-qam-grow]:not(.gpfocus,:focus-visible) [data-ac-qam-browse-meta] {
      display: flex; flex-wrap: wrap; align-content: start; gap: 0 .25em; line-height: 1.2; max-height: 1.2em;
    }
    [data-ac-qam-browse-row][data-ac-qam-grow]:not(.gpfocus,:focus-visible) [data-ac-qam-browse-meta] > span {
      flex: 0 0 auto; white-space: nowrap;
    }
    [data-ac-qam-browse-progress] { height: .25rem; border-radius: 1rem; overflow: hidden; background: var(--ac-provider-ground); }
    [data-ac-qam-browse-progress] > span { display: block; height: 100%; background: var(--ac-provider-success); }
    [data-ac-qam-browse-progress][data-complete] > span { background: #edbd65; }
    [data-ac-qam-browse] [data-ac-qam-browse-sheet] {
      display: flex; flex-direction: column; gap: .5rem; padding: .75rem; border-radius: .875rem;
      border: 1px solid var(--ac-provider-line); background: var(--ac-provider-surface);
    }
    [data-ac-qam-browse-sheet] [data-ac-qam-browse-button] { justify-content: space-between; text-align: start; }
    [data-ac-qam-browse-sheet] [data-ac-qam-browse-button] small { font-size: .8125rem; color: var(--ac-provider-ink-soft); }
    [data-ac-qam-browse-detail-copy] { min-width: 0; min-height: 2.75rem; border-radius: .875rem; }
    [data-ac-qam-browse-detail-copy]:is(.gpfocus,:focus-visible) { outline: none; box-shadow: none; }
    [data-ac-qam-browse] input { min-height: 2.75rem; box-sizing: border-box; }
    [data-ac-qam-browse-facts] {
      display: grid; margin: 0; background: var(--ac-provider-raised); border: 1px solid var(--ac-provider-line);
      border-radius: .75rem; overflow: hidden;
    }
    [data-ac-qam-browse-facts] > div { display: flex; justify-content: space-between; gap: .75rem; padding: .625rem .75rem; }
    [data-ac-qam-browse-facts] > div + div { border-top: 1px solid var(--ac-provider-line); }
    [data-ac-qam-browse-facts] dt { color: var(--ac-provider-ink-soft); }
    [data-ac-qam-browse-facts] dd { margin: 0; font-weight: 700; text-align: end; overflow-wrap: anywhere; }
    [data-ac-qam-browse-peek] {
      position: sticky; bottom: 0; z-index: 2; box-sizing: border-box; min-height: 6rem;
      margin-top: -.25rem; padding: .75rem; display: flex; gap: .625rem; align-items: center;
      border: 1px solid var(--ac-provider-line); border-radius: .75rem; background: var(--ac-provider-ground);
    }
    [data-ac-qam-browse-peek]::before {
      content: ""; position: absolute; z-index: -1; height: 1.125rem;
      inset-inline: -1px; bottom: calc(100% - 1px); border-radius: .75rem .75rem 0 0; pointer-events: none;
      background: linear-gradient(to top, color-mix(in srgb, var(--ac-qam-loading-signal) 25%, var(--ac-provider-ground)), transparent);
    }
    [data-ac-qam-browse-peek] [data-ac-qam-browse-copy] > span { -webkit-line-clamp: 2; }
    [data-ac-qam-browse]:is([data-ac-qam-achievements], [data-ac-qam-game-achievement]) {
      --ac-achievement-accent: var(--ac-qam-loading-accent);
      --ac-achievement-edge: color-mix(in srgb, var(--ac-achievement-accent) 24%, var(--ac-provider-line));
      --ac-achievement-surface: color-mix(in srgb, var(--ac-achievement-accent) 15%, var(--ac-provider-surface));
    }
    [data-ac-qam-browse][data-ac-qam-achievements] [data-ac-qam-browse-row] {
      border-color: var(--ac-achievement-edge);
      background: linear-gradient(115deg, var(--ac-achievement-surface), var(--ac-provider-raised));
    }
    [data-ac-qam-browse][data-ac-qam-achievements] [data-ac-qam-centered-row]:is(.gpfocus,:focus-visible) {
      background: linear-gradient(115deg, color-mix(in srgb, var(--ac-achievement-accent) 33%, var(--ac-provider-raised)), var(--ac-provider-focused));
    }
    [data-ac-qam-achievements] [data-ac-qam-browse-peek] {
      border-color: var(--ac-achievement-edge);
      background: linear-gradient(155deg, var(--ac-achievement-surface), var(--ac-provider-ground));
    }
    [data-ac-qam-achievements] [data-ac-qam-browse-peek]::before {
      background: linear-gradient(to top, color-mix(in srgb, var(--ac-achievement-accent) 38%, transparent), transparent);
    }
    [data-ac-qam-game-achievement] [data-ac-qam-browse-detail-copy] :is([data-ac-qam-browse-sheet], [data-ac-qam-browse-facts]) {
      border-color: var(--ac-achievement-edge);
      background: linear-gradient(145deg, var(--ac-achievement-surface), var(--ac-provider-raised));
    }
  `}</style>;
}
