import { TextField } from "@decky/ui";
import { useEffect, useRef, type ComponentProps } from "react";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";

type DeckyTextFieldProps = ComponentProps<typeof TextField> & {
  readonly autoComplete?: string;
  readonly autoCorrect?: string;
  readonly inputMode?: "text";
  readonly placeholder?: string;
};

interface DeckyTextFieldViewport {
  align: () => void;
  dispose: () => void;
}

function getStickyHeaderBottom(field: HTMLElement, scrollport: HTMLElement, ownerWindow: Window): number {
  const portTop = scrollport.getBoundingClientRect().top;
  const input = field.getBoundingClientRect();
  let bottom = portTop;
  // Decky's pinned title is a preceding sibling of the plugin content within
  // the pane. Measure top-pinned siblings without relying on Decky's CSS names.
  for (let node: Element | null = field; node !== null && node !== scrollport; node = node.parentElement) {
    for (let sibling = node.previousElementSibling; sibling !== null; sibling = sibling.previousElementSibling) {
      const style = ownerWindow.getComputedStyle(sibling);
      if (style.position !== "sticky" || style.top === "auto") continue;
      const box = sibling.getBoundingClientRect();
      if (box.top <= portTop + Number.parseFloat(style.top) + 1 && box.left < input.right && box.right > input.left) {
        bottom = Math.max(bottom, box.bottom);
      }
    }
  }
  return bottom;
}

function followSteamKeyboard(field: HTMLInputElement): DeckyTextFieldViewport | undefined {
  const ownerWindow = field.ownerDocument.defaultView;
  const scrollport = findDeckyScrollContainerAncestor(field);
  if (ownerWindow === null || scrollport === null) return;

  const visual = ownerWindow.visualViewport;
  const viewportHeight = (): number => Math.min(visual?.height ?? Infinity, ownerWindow.innerHeight);
  let fullHeight = viewportHeight();
  let originalTop: number | undefined;
  let frame: number | undefined;

  const apply = (): void => {
    frame = undefined;
    if (!field.isConnected) return;
    const height = viewportHeight();
    const keyboardOpen = field.offsetHeight > 0 && fullHeight - height >= field.offsetHeight;
    if (!keyboardOpen) {
      if (originalTop !== undefined) {
        scrollport.removeEventListener("scrollend", schedule);
        scrollport.scrollTop = originalTop;
        originalTop = undefined;
      }
      fullHeight = height;
      return;
    }

    if (originalTop === undefined) {
      originalTop = scrollport.scrollTop;
      // Steam can center the same field after resizing the view. Align again
      // once that opening scroll settles, then leave navigation to Steam.
      scrollport.addEventListener("scrollend", schedule, { once: true });
    }
    const area = scrollport.getBoundingClientRect();
    const visualTop = visual?.offsetTop ?? 0;
    const top = Math.max(getStickyHeaderBottom(field, scrollport, ownerWindow), visualTop);
    const bottom = Math.min(area.bottom, visualTop + height);
    const input = field.getBoundingClientRect();
    // Leave room for the label when the keyboard reduces the available pane.
    const inset = Math.min(28, Math.max(0, bottom - top - input.height));
    const target = scrollport.scrollTop + input.top - top - inset;
    if (Math.abs(target - scrollport.scrollTop) > 1) scrollport.scrollTop = target;
  };
  const schedule = (): void => {
    if (frame === undefined) frame = ownerWindow.requestAnimationFrame(apply);
  };
  ownerWindow.addEventListener("resize", schedule);
  visual?.addEventListener("resize", schedule);

  return {
    align: () => { if (originalTop !== undefined) schedule(); },
    dispose: () => {
      if (frame !== undefined) ownerWindow.cancelAnimationFrame(frame);
      ownerWindow.removeEventListener("resize", schedule);
      visual?.removeEventListener("resize", schedule);
      scrollport.removeEventListener("scrollend", schedule);
      if (originalTop !== undefined && scrollport.isConnected) scrollport.scrollTop = originalTop;
    },
  };
}

/** Steam owns keyboard activation, input and dismissal. Align only the editable field's scroll area. */
export function DeckyTextField({ onFocus, onBlur, onChange, ...props }: DeckyTextFieldProps): JSX.Element {
  const viewport = useRef<DeckyTextFieldViewport>();
  const dispose = (): void => {
    viewport.current?.dispose();
    viewport.current = undefined;
  };
  useEffect(() => dispose, []);

  return <TextField {...props}
    onFocus={event => {
      dispose();
      viewport.current = followSteamKeyboard(event.currentTarget);
      onFocus?.(event);
    }}
    onBlur={event => {
      dispose();
      onBlur?.(event);
    }}
    onChange={event => {
      onChange?.(event);
      viewport.current?.align();
    }}
  />;
}
