import { cloneElement, useCallback, useRef, type ReactElement } from "react";
import { findDeckyScrollContainerAncestor, getDeckyPinnedHeaderBottom } from "./decky-scroll-viewport";
import { readSteamGamepadMainWindow } from "./decky-native-ra-achievement-controls";

const searchRegion = "[data-ac-ra-achievement-search]";
const steamKeyboardGrid = '[role="grid"][class*="Layout_"]:has([class~="KeyTheme_Backspace"])';

interface SteamKeyboardHandle {
  TakeFocusAndShowKeyboard(event?: Event): void;
}

interface NativeSearchProps extends Record<string, unknown> {
  inputRef?: ((input: HTMLInputElement | null) => void) | { current: HTMLInputElement | null };
  refKeyboardHandle?: ((handle: SteamKeyboardHandle | null) => void) | { current: SteamKeyboardHandle | null };
  onKeyboardShow?: () => void;
  onKeyboardFullyVisible?: () => void;
}

function assignRef<T>(ref: ((value: T | null) => void) | { current: T | null } | undefined, value: T | null): void {
  if (typeof ref === "function") ref(value);
  else if (ref != null && typeof ref === "object" && "current" in ref) ref.current = value;
}

/** Use Steam's input ref and place the field in the visible area above the native keyboard. */
function bindSearchKeyboard(input: HTMLInputElement, getKeyboard: () => SteamKeyboardHandle | null) {
  const view = input.ownerDocument.defaultView;
  if (view === null) return;
  const owner = view;
  const region = input.closest<HTMLElement>(searchRegion) ?? input;
  let pane: HTMLElement | null = null;
  const visual = owner.visualViewport;
  const viewportHeight = () => Math.min(visual?.height ?? Infinity, owner.innerHeight);
  const keyboardWindow = readSteamGamepadMainWindow() ?? owner;
  const keyboardDocuments = new Set([input.ownerDocument, keyboardWindow.document]);
  // Reading visualViewport.height forces a layout during list mount. Measure on focus.
  let fullHeight = 0;
  let pendingAlignment: number | undefined;
  let preOpenScroll: number | undefined;
  let savedScroll: number | undefined;
  let savedPlacement: Pick<CSSStyleDeclaration, "translate" | "position" | "zIndex"> | undefined;
  let placedOffset = 0;
  let keyboardObserver: MutationObserver | undefined;
  let paneObserver: ResizeObserver | undefined;

  const restore = (): void => {
    pane?.removeEventListener("scrollend", schedule);
    if (pane?.isConnected && savedScroll !== undefined) pane.scrollTop = savedScroll;
    savedScroll = undefined;
    preOpenScroll = undefined;
    if (savedPlacement !== undefined) {
      region.style.translate = savedPlacement.translate;
      region.style.position = savedPlacement.position;
      region.style.zIndex = savedPlacement.zIndex;
      savedPlacement = undefined;
      placedOffset = 0;
    }
  };

  function finishKeyboard(): void {
    keyboardObserver?.disconnect();
    keyboardObserver = undefined;
    paneObserver?.disconnect();
    paneObserver = undefined;
    restore();
  }

  function align(): void {
    pendingAlignment = undefined;
    if (!input.isConnected || input.ownerDocument.activeElement !== input) {
      finishKeyboard();
      return;
    }
    const height = viewportHeight();
    const keyboardTop = Array.from(keyboardDocuments).flatMap(document => Array.from(document?.querySelectorAll(steamKeyboardGrid) ?? []))
      .map(grid => grid.getBoundingClientRect())
      .find(bounds => bounds.height > 0 && bounds.top >= 0 && bounds.top < height)?.top;
    if (keyboardTop === undefined && fullHeight - height < Math.max(12, input.offsetHeight / 2)) {
      if (savedPlacement !== undefined || savedScroll !== undefined) restore();
      fullHeight = height;
      return;
    }
    const viewportTop = visual?.offsetTop ?? 0;
    const paneBounds = pane?.getBoundingClientRect();
    const top = Math.max(viewportTop, pane === null ? 0 : getDeckyPinnedHeaderBottom(input, pane));
    const bottom = Math.min(viewportTop + height, paneBounds?.bottom ?? Infinity, keyboardTop ?? Infinity);
    const bounds = region.getBoundingClientRect();
    if (bottom - top < bounds.height) return;
    const target = Math.round(top + (bottom - top - bounds.height) / 2);
    if (pane !== null) {
      if (savedScroll === undefined) {
        savedScroll = preOpenScroll ?? pane.scrollTop;
        pane.addEventListener("scrollend", schedule, { once: true });
      }
      const desired = pane.scrollTop + bounds.top - placedOffset - target;
      if (Math.abs(desired - pane.scrollTop) > 1) pane.scrollTop = desired;
    }
    // The overlay header can sit outside the scrolling achievement list.
    const unshifted = region.getBoundingClientRect().top - placedOffset;
    const remaining = Math.round(target - unshifted);
    if (savedPlacement === undefined && remaining === 0) return;
    savedPlacement ??= { translate: region.style.translate, position: region.style.position, zIndex: region.style.zIndex };
    if (owner.getComputedStyle(region).position === "static") region.style.position = "relative";
    region.style.zIndex = "2";
    region.style.translate = `0 ${remaining}px`;
    placedOffset = remaining;
  }

  function schedule(): void {
    // Steam pauses frames in the menu popup while its keyboard window has focus.
    pendingAlignment ??= keyboardWindow.setTimeout(align, 16);
  }

  function watchKeyboard(): void {
    if (keyboardObserver === undefined) {
      keyboardObserver = new MutationObserver(schedule);
      for (const document of keyboardDocuments) {
        if (document.body) keyboardObserver.observe(document.body, { childList: true, subtree: true });
      }
      if (pane !== null) {
        paneObserver = new ResizeObserver(schedule);
        paneObserver.observe(pane);
      }
    }
    schedule();
  }

  const onActivate = (event: Event): void => {
    const keyboard = getKeyboard();
    const target = event.target as Node | null;
    if (keyboard === null || input.disabled || input.readOnly || target === null || !target.contains(input)) return;
    if (!fullHeight) fullHeight = viewportHeight();
    if (!(event as CustomEvent<{ is_repeat?: boolean }>).detail?.is_repeat
      && savedPlacement === undefined && fullHeight - viewportHeight() < Math.max(12, input.offsetHeight / 2)) {
      fullHeight = Math.max(fullHeight, viewportHeight());
      pane ??= findDeckyScrollContainerAncestor(input);
      preOpenScroll = pane?.scrollTop;
      keyboard.TakeFocusAndShowKeyboard(event);
      watchKeyboard();
    }
    // Consume this logical A press before the native fallback would open a second keyboard.
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const onFocus = (): void => {
    pane ??= findDeckyScrollContainerAncestor(input);
    fullHeight = Math.max(fullHeight, viewportHeight());
    watchKeyboard();
  };
  region.addEventListener("vgp_onok", onActivate, true);
  input.addEventListener("focus", onFocus);
  input.addEventListener("blur", finishKeyboard);
  owner.addEventListener("resize", schedule);
  visual?.addEventListener("resize", schedule);
  visual?.addEventListener("scroll", schedule);
  return {
    watchKeyboard,
    dispose: () => {
      if (pendingAlignment !== undefined) keyboardWindow.clearTimeout(pendingAlignment);
      region.removeEventListener("vgp_onok", onActivate, true);
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", finishKeyboard);
      owner.removeEventListener("resize", schedule);
      visual?.removeEventListener("resize", schedule);
      visual?.removeEventListener("scroll", schedule);
      finishKeyboard();
    },
  };
}

/** A thin adapter for Steam's controlled TextInput inside its achievement toolbar. */
export function NativeRaAchievementSearch({ entry }: { readonly entry: ReactElement<NativeSearchProps> }): ReactElement {
  const binding = useRef<ReturnType<typeof bindSearchKeyboard>>();
  const keyboard = useRef<SteamKeyboardHandle | null>(null);
  const { inputRef, refKeyboardHandle, onKeyboardShow, onKeyboardFullyVisible } = entry.props;
  const wireInput = useCallback((input: HTMLInputElement | null) => {
    binding.current?.dispose();
    binding.current = input === null ? undefined : bindSearchKeyboard(input, () => keyboard.current);
    assignRef(inputRef, input);
  }, [inputRef]);
  const wireKeyboard = useCallback((handle: SteamKeyboardHandle | null) => {
    keyboard.current = handle;
    assignRef(refKeyboardHandle, handle);
  }, [refKeyboardHandle]);

  return cloneElement(entry, {
    inputRef: wireInput,
    refKeyboardHandle: wireKeyboard,
    onKeyboardShow: () => { onKeyboardShow?.(); binding.current?.watchKeyboard(); },
    onKeyboardFullyVisible: () => { onKeyboardFullyVisible?.(); binding.current?.watchKeyboard(); },
  });
}
