import { ScrollPanel } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";

export const deckyModalScrollNavigationProps = { "flow-children": "column", scrollPaddingTop: 8, scrollPaddingBottom: 8 };

export function getDeckyModalTabStyle(selected: boolean): CSSProperties {
  return { flex: "1 1 0", minWidth: 0, margin: 0, minHeight: "2.75rem", padding: "0.5rem", whiteSpace: "normal",
    overflowWrap: "anywhere", boxShadow: selected ? "inset 0 -2px currentColor" : undefined };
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
  readonly kind?: "provider-settings" | "plugin-settings" | "pinned-achievements";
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

  // Reserve space for the cue, the modal actions and Steam's footer. Keep the
  // native scroll panel responsible for both pointer and GamepadUI scrolling.
  return <>
    <ScrollPanel {...deckyModalScrollNavigationProps} data-ac-provider-account-scroll={kind === "provider-settings" ? "true" : undefined}
      data-ac-pinned-list={kind === "pinned-achievements" ? "true" : undefined}
      data-ac-modal-scroll={kind} {...{ style: { minHeight: 0,
        maxHeight: showCue ? "clamp(72px, calc(100dvh - 340px), 344px)" : "clamp(100px, calc(100dvh - 290px), 360px)" } }}>
      <div ref={contentRef}>{children}</div>
    </ScrollPanel>
    {showCue ? <div data-ac-modal-scroll-cue={cue ?? "none"} aria-hidden="true"
      style={{ height: "0.875rem", display: "grid", placeItems: "center", pointerEvents: "none", opacity: 0.55 }}>
      {cue === undefined ? null : <DeckyQamDesignIcon name={cue === "down" ? "chevron-down" : "chevron-up"} size="sm" />}
    </div> : null}
  </>;
}
