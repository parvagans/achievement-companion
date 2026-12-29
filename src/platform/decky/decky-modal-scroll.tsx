import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { DialogButton, Focusable, GamepadButton, ScrollPanel, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";

export const deckyModalScrollNavigationProps = { "flow-children": "column", scrollPaddingTop: 8, scrollPaddingBottom: 8 };

export function getDeckyModalTabStyle(selected: boolean): CSSProperties {
  return { flex: "1 1 0", minWidth: 0, margin: 0, minHeight: "2.75rem", padding: "0.5rem", whiteSpace: "normal",
    overflowWrap: "anywhere", boxShadow: selected ? "inset 0 -2px currentColor" : undefined };
}

export function DeckyModalTabs<T extends string>({ label, tabs, active, onSelect, onFocusTab, onDirection, setButton, actions }: {
  readonly label: string;
  readonly tabs: readonly { readonly id: T; readonly label: string }[];
  readonly active: T | undefined;
  readonly onSelect: (id: T) => void;
  readonly onFocusTab?: (id: T) => void;
  readonly onDirection?: (event: GamepadEvent, index: number) => void;
  readonly setButton?: (id: T, button: HTMLDivElement | null) => void;
  readonly actions?: ReactNode;
}): JSX.Element {
  // Let long localized tab names claim their actual width. At high UI
  // scaling wrap whole buttons rather than splitting a word across lines.
  const settings = !!onFocusTab && !actions;
  const tabsStyle: CSSProperties = { display: "flex", minWidth: 0, gap: settings ? 6 : "0.5rem",
    ...(settings ? { containerType: "inline-size", flexWrap: "wrap" } as const : {}) };
  const tabList = <Focusable flow-children="left-right" role="tablist" aria-label={label} noFocusRing tabIndex={-1}
    data-ac-modal-tablist style={{ ...tabsStyle, ...(actions === undefined ? { flex: "none", marginBottom: "0.5rem" } : { flex: tabs.length }) }}>
    {tabs.map(({ id, label: title }, index) => <DialogButton
      key={id} {...{ role: "tab" }} focusable preferredFocus={id === active} aria-selected={id === active}
      style={{ ...getDeckyModalTabStyle(id === active), ...(settings ? {
        flex: "1 1 auto", width: "auto", minWidth: "min-content", padding: "6px 5px", fontSize: "clamp(13px, 2.1cqi, 16px)",
        overflowWrap: "normal", whiteSpace: "nowrap",
      } : {}) }}
      ref={button => setButton?.(id, button)}
      {...(onFocusTab ? { onGamepadFocus: () => onFocusTab(id) } : {})}
      {...(onDirection ? { onGamepadDirection: (event: GamepadEvent) => onDirection(event, index) } : {})}
      onClick={() => onSelect(id)}>{title}</DialogButton>)}
  </Focusable>;
  return actions === undefined ? tabList : <Focusable flow-children="left-right" noFocusRing tabIndex={-1}
    style={{ ...tabsStyle, flex: "none", marginBottom: "0.5rem" }}>{tabList}{actions}</Focusable>;
}

export function scrollDetailRegion(event: GamepadEvent, region: HTMLElement | null): boolean {
  if (region === null) return false;
  const maxScroll = region.scrollHeight - region.clientHeight;
  const direction = event.detail.button;
  const nextScroll = direction === GamepadButton.DIR_DOWN && region.scrollTop < maxScroll - 1
    ? Math.min(maxScroll, region.scrollTop + 42)
    : direction === GamepadButton.DIR_UP && region.scrollTop > 1
      ? Math.max(0, region.scrollTop - 42)
      : undefined;
  if (nextScroll === undefined) return false;
  region.scrollTop = nextScroll;
  event.preventDefault();
  event.stopPropagation();
  if (!event.detail.is_repeat) playDeckySteamNavigationSound(region.ownerDocument);
  return true;
}

export function getDeckyModalScrollCue({ clientHeight, scrollHeight, scrollTop }: {
  readonly clientHeight: number;
  readonly scrollHeight: number;
  readonly scrollTop: number;
}): "down" | "up" | undefined {
  const maxScroll = scrollHeight - clientHeight;
  if (clientHeight <= 0 || maxScroll <= 1) return undefined;
  return maxScroll - scrollTop > 1 ? "down" : "up";
}

export function DeckyModalScroll({ children, kind, showCue = true, viewportRef, onViewportChange }: {
  readonly children: ReactNode;
  readonly kind?: "provider-settings" | "plugin-settings" | "achievement-settings" | "pinned-achievements" | "achievement-details";
  readonly showCue?: boolean;
  readonly viewportRef?: MutableRefObject<HTMLElement | null>;
  readonly onViewportChange?: () => void;
}): JSX.Element {
  const contentRef = useRef<HTMLDivElement>(null);
  const viewportChange = useRef(onViewportChange);
  viewportChange.current = onViewportChange;
  const [cue, setCue] = useState<ReturnType<typeof getDeckyModalScrollCue>>();
  useLayoutEffect(() => {
    setCue(undefined);
    const content = contentRef.current;
    if ((!showCue && viewportRef === undefined) || content === null) return;
    const viewport = findDeckyScrollContainerAncestor(content);
    const ownerWindow = content.ownerDocument.defaultView;
    if (viewport === null || ownerWindow === null) return;
    if (viewportRef !== undefined) viewportRef.current = viewport;
    const update = () => {
      if (showCue) setCue(getDeckyModalScrollCue(viewport));
      viewportChange.current?.();
    };
    const observer = new ownerWindow.ResizeObserver(update);
    observer.observe(viewport);
    observer.observe(content);
    viewport.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      viewport.removeEventListener("scroll", update);
      if (viewportRef !== undefined) viewportRef.current = null;
    };
  }, [showCue, viewportRef]);

  const fallbackHeight = showCue ? "clamp(72px, calc(100dvh - 340px), 344px)" : "clamp(100px, calc(100dvh - 290px), 360px)";
  // The shared layout supplies the available space. Other callers retain the
  // previous cap, and Steam still handles pointer and gamepad scrolling.
  return <>
    <ScrollPanel {...deckyModalScrollNavigationProps} data-ac-provider-account-scroll={kind === "provider-settings" ? "true" : undefined}
      data-ac-pinned-list={kind === "pinned-achievements" ? "true" : undefined}
      data-ac-modal-scroll={kind} {...{ style: { minHeight: 0, flex: "var(--ac-modal-scroll-flex, 0 1 auto)",
        maxHeight: `var(--ac-modal-scroll-max-height, ${fallbackHeight})` } }}>
      <div ref={contentRef} data-ac-scroll-content="">{children}</div>
    </ScrollPanel>
    {showCue ? <div data-ac-modal-scroll-cue={cue ?? "none"} aria-hidden="true"
      style={{ height: cue === undefined ? 0 : "0.5rem", flex: "none", display: "grid", placeItems: "center", pointerEvents: "none", opacity: 0.65 }}>
      {cue === undefined ? null : <DeckyQamDesignIcon name={cue === "down" ? "chevron-down" : "chevron-up"} size="xs" />}
    </div> : null}
  </>;
}
