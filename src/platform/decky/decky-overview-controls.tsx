import { DialogButton, Focusable, Menu, MenuItem, showContextMenu, type GamepadEvent } from "@decky/ui";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { registerDeckyPopupCancel } from "./decky-popup-cancel";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { dedupeDeckyOverviewDetailRows, type DeckyOverviewDetailRow } from "./decky-overview-format";
import { getQamCompactFocusControlStyle } from "./decky-qam-theme";
import { steamRecipes, steamTheme } from "./steam-theme";
import {
  getDeckyOverviewMenuParentFocusKey,
  getDeckyOverviewMenuParentPath,
  resolveDeckyOverviewMenuFrame,
  type DeckyOverviewMenuItem,
  type DeckyOverviewMenuNavigation,
} from "./decky-overview-menu-model";
export type { DeckyGameOverviewActions } from "./decky-overview-menu-model";

const overviewMetadataStyle = steamRecipes.text("compact", "metadata");

function frameKey(path: readonly string[]): string {
  return path.join("/");
}

function scheduleInDocument(element: HTMLElement, callback: () => void): void {
  const ownerWindow = element.ownerDocument.defaultView;
  if (ownerWindow === null) return;
  ownerWindow.requestAnimationFrame(() => ownerWindow.requestAnimationFrame(callback));
}

function findScrollableMenuAncestor(element: HTMLElement): HTMLElement | undefined {
  const ownerWindow = element.ownerDocument.defaultView;
  let current = element.parentElement;
  while (current !== null && ownerWindow !== null) {
    const overflowY = ownerWindow.getComputedStyle(current).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && current.scrollHeight > current.clientHeight) return current;
    current = current.parentElement;
  }
  return undefined;
}

function DeckyOverviewMenuPopup({ rootLabel, getItems, trigger, initialPath, initialFocusKey, frameState, onClose, onRestoreAfterClose, onUnmount }: {
  readonly rootLabel: string;
  readonly getItems: () => readonly DeckyOverviewMenuItem[];
  readonly trigger: HTMLElement;
  readonly initialPath: readonly string[];
  readonly initialFocusKey?: string;
  readonly frameState: Map<string, { readonly focusKey?: string; readonly scrollTop?: number }>;
  readonly onClose: (restoreTrigger: boolean) => void;
  readonly onRestoreAfterClose: (path: readonly string[], focusKey?: string) => void;
  readonly onUnmount: () => void;
}): JSX.Element {
  const initialFrame = resolveDeckyOverviewMenuFrame(rootLabel, getItems(), initialPath)
    ?? resolveDeckyOverviewMenuFrame(rootLabel, getItems(), []);
  const [path, setPath] = useState<readonly string[]>(initialFrame?.path ?? []);
  const [revision, setRevision] = useState(0);
  const pathRef = useRef(path);
  const pendingFocusKeyRef = useRef(initialFocusKey);
  const cancelInFlightRef = useRef(false);
  const cancelRef = useRef<() => void>(() => undefined);
  pathRef.current = path;
  const frame = resolveDeckyOverviewMenuFrame(rootLabel, getItems(), path)
    ?? resolveDeckyOverviewMenuFrame(rootLabel, getItems(), []);

  const captureFrameState = (): void => {
    const markers = Array.from(trigger.ownerDocument.querySelectorAll<HTMLElement>("[data-ac-overview-menu-item]"));
    const marker = markers.find((candidate) => candidate.closest(".gpfocus") !== null);
    if (marker === undefined) return;
    const scrollable = findScrollableMenuAncestor(marker);
    frameState.set(frameKey(pathRef.current), {
      ...(marker.dataset["acOverviewMenuItem"] ? { focusKey: marker.dataset["acOverviewMenuItem"] } : {}),
      ...(scrollable !== undefined ? { scrollTop: scrollable.scrollTop } : {}),
    });
  };

  const moveToFrame = (requestedPath: readonly string[], requestedFocusKey?: string): void => {
    captureFrameState();
    const nextFrame = resolveDeckyOverviewMenuFrame(rootLabel, getItems(), requestedPath)
      ?? resolveDeckyOverviewMenuFrame(rootLabel, getItems(), []);
    if (nextFrame === undefined) return;
    const saved = frameState.get(frameKey(nextFrame.path));
    pendingFocusKeyRef.current = requestedFocusKey ?? saved?.focusKey;
    pathRef.current = nextFrame.path;
    setPath(nextFrame.path);
    setRevision((value) => value + 1);
  };

  const navigationFor = (currentPath: readonly string[], currentFocusKey?: string): DeckyOverviewMenuNavigation => ({
    restoreCurrent: (nextFocusKey) => moveToFrame(currentPath, nextFocusKey ?? currentFocusKey),
    restoreParent: (nextFocusKey) => moveToFrame(
      getDeckyOverviewMenuParentPath(currentPath) ?? [],
      nextFocusKey ?? getDeckyOverviewMenuParentFocusKey(currentPath),
    ),
  });

  const handleCancel = (): void => {
    if (cancelInFlightRef.current) return;
    cancelInFlightRef.current = true;
    const parentPath = getDeckyOverviewMenuParentPath(pathRef.current);
    if (parentPath === undefined) {
      captureFrameState();
      onClose(true);
      return;
    }
    moveToFrame(parentPath, getDeckyOverviewMenuParentFocusKey(pathRef.current));
    scheduleInDocument(trigger, () => { cancelInFlightRef.current = false; });
  };
  cancelRef.current = handleCancel;

  useEffect(() => {
    const unregister = registerDeckyPopupCancel(() => cancelRef.current());
    return () => {
      unregister();
      onUnmount();
    };
  }, []);
  useEffect(() => {
    const saved = frameState.get(frameKey(path));
    const focusKey = pendingFocusKeyRef.current ?? saved?.focusKey;
    pendingFocusKeyRef.current = undefined;
    scheduleInDocument(trigger, () => {
      const markers = Array.from(trigger.ownerDocument.querySelectorAll<HTMLElement>("[data-ac-overview-menu-item]"));
      const marker = markers.find((candidate) => candidate.dataset["acOverviewMenuItem"] === focusKey);
      const target = marker?.closest<HTMLElement>(".Focusable, [tabindex]") ?? marker?.parentElement;
      if (target === undefined || target === null) return;
      if (saved?.scrollTop !== undefined) {
        const scrollable = findScrollableMenuAncestor(target);
        if (scrollable !== undefined) scrollable.scrollTop = saved.scrollTop;
      }
      requestDeckySteamGamepadFocusAfterMount(target);
    });
  }, [frameState, path, revision, trigger]);

  if (frame === undefined) return <Menu label={rootLabel} onCancel={handleCancel} />;
  const focusKey = frameState.get(frameKey(frame.path))?.focusKey;
  const navigation = navigationFor(frame.path, focusKey);
  return <Menu label={frame.label} onCancel={handleCancel}>
    {frame.items.map((item) => {
      const keepsPopupOpen = item.items !== undefined || item.keepMenuOpenOnSelect === true;
      const rememberItem = (): void => {
        frameState.set(frameKey(frame.path), { ...frameState.get(frameKey(frame.path)), focusKey: item.key });
      };
      return <MenuItem key={item.key} selected={item.selected ?? false} bInteractableItem={keepsPopupOpen}
      {...(item.tone !== undefined ? { tone: item.tone } : {})}
      onSelected={rememberItem}
      {...(item.items === undefined ? {} : { onMoveRight: () => { rememberItem(); moveToFrame([...frame.path, item.key]); } })}
      onClick={() => {
        rememberItem();
        if (item.items !== undefined) {
          moveToFrame([...frame.path, item.key]);
          return;
        }
        if (item.keepMenuOpenOnSelect === true) {
          item.onSelect?.(navigation);
          scheduleInDocument(trigger, () => setRevision((value) => value + 1));
          return;
        }
        captureFrameState();
        onClose(false);
        takeDeckySteamGamepadFocus(trigger);
        item.onSelect?.({
          restoreCurrent: (nextFocusKey) => onRestoreAfterClose(frame.path, nextFocusKey ?? focusKey),
          restoreParent: (nextFocusKey) => onRestoreAfterClose(
            getDeckyOverviewMenuParentPath(frame.path) ?? [],
            nextFocusKey ?? getDeckyOverviewMenuParentFocusKey(frame.path),
          ),
        });
      }}><span data-ac-overview-menu-item={item.key}>{item.label}{item.items !== undefined ? <span aria-hidden="true"> ›</span> : null}</span></MenuItem>;
    })}
  </Menu>;
}

/** Native menu and native return focus, shared by Actions, goals, and suggestions. */
export function DeckyOverviewMenuButton({ label, displayLabel, items, compact = false, deckyDialogButton = false, dialogButtonStyle, preserveCompactSession = false, preferredFocus = false, elementRef, onActivated, onFocused, onCancel, onGamepadDirection, minHeight, scrollToTopOnFocus = false }: {
  readonly label: string; readonly items: readonly DeckyOverviewMenuItem[] | (() => readonly DeckyOverviewMenuItem[]); readonly compact?: boolean;
  readonly deckyDialogButton?: boolean;
  readonly dialogButtonStyle?: CSSProperties;
  readonly displayLabel?: ReactNode;
  readonly preserveCompactSession?: boolean;
  readonly preferredFocus?: boolean;
  readonly elementRef?: (element: HTMLDivElement | null) => void;
  readonly onActivated?: (element: HTMLElement) => void;
  readonly onFocused?: (element: HTMLElement) => void;
  readonly onCancel?: () => void;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
  readonly minHeight?: number;
  readonly scrollToTopOnFocus?: boolean;
}): JSX.Element {
  const triggerRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<ReturnType<typeof showContextMenu>>();
  const releaseCompactPopupRef = useRef<() => void>();
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const getItems = () => typeof itemsRef.current === "function" ? itemsRef.current() : itemsRef.current;
  const frameStateRef = useRef(new Map<string, { readonly focusKey?: string; readonly scrollTop?: number }>());
  const openMenuAtRef = useRef<(path: readonly string[], focusKey?: string) => void>(() => undefined);
  const [focused, setFocused] = useState(false);
  const focusGeneration = useRef(0);
  const handlePopupUnmount = (): void => {
    menuRef.current = undefined;
    releaseCompactPopupRef.current?.(); releaseCompactPopupRef.current = undefined;
  };
  const hideMenu = (restoreFocus = false): void => {
    const menu = menuRef.current;
    menuRef.current = undefined;
    menu?.Hide();
    releaseCompactPopupRef.current?.(); releaseCompactPopupRef.current = undefined;
    if (restoreFocus && triggerRef.current !== null) requestDeckySteamGamepadFocusAfterMount(triggerRef.current);
  };

  const restoreMenu = (path: readonly string[], focusKey?: string): void => {
    const trigger = triggerRef.current;
    if (trigger === null || menuRef.current !== undefined) return;
    if (preserveCompactSession && releaseCompactPopupRef.current === undefined) releaseCompactPopupRef.current = beginDeckyCompactPopup();
    scheduleInDocument(trigger, () => openMenuAtRef.current(path, focusKey));
  };

  openMenuAtRef.current = (requestedPath, requestedFocusKey) => {
    const trigger = triggerRef.current;
    if (trigger === null || menuRef.current !== undefined) return;
    const frame = resolveDeckyOverviewMenuFrame(label, getItems(), requestedPath)
      ?? resolveDeckyOverviewMenuFrame(label, getItems(), []);
    if (frame === undefined) return;
    const saved = frameStateRef.current.get(frameKey(frame.path));
    const focusKey = requestedFocusKey ?? saved?.focusKey;
    menuRef.current = showContextMenu(
      <DeckyOverviewMenuPopup rootLabel={label} getItems={getItems} trigger={trigger}
        initialPath={frame.path} {...(focusKey !== undefined ? { initialFocusKey: focusKey } : {})}
        frameState={frameStateRef.current} onClose={hideMenu} onRestoreAfterClose={restoreMenu} onUnmount={handlePopupUnmount} />,
      trigger, { bModal: true, bFitToWindow: true, bShiftToFitWindow: true },
    );
  };
  const openMenu = (): void => {
    if (triggerRef.current === null || menuRef.current !== undefined) return;
    onActivated?.(triggerRef.current);
    if (preserveCompactSession) releaseCompactPopupRef.current = beginDeckyCompactPopup();
    try {
      openMenuAtRef.current([], frameStateRef.current.get("")?.focusKey);
    } catch (error) {
      releaseCompactPopupRef.current?.(); releaseCompactPopupRef.current = undefined;
      throw error;
    }
  };
  useEffect(() => () => { menuRef.current?.Hide(); releaseCompactPopupRef.current?.(); }, []);
  const focus = (): void => {
    const target = triggerRef.current;
    if (target === null) return;
    const generation = ++focusGeneration.current;
    setFocused(true);
    if (scrollToTopOnFocus) {
      scrollDeckyFocusTargetToTop(target, () => focusGeneration.current === generation);
    }
    onFocused?.(target);
  };
  const blur = (): void => {
    focusGeneration.current += 1;
    setFocused(false);
  };
  if (deckyDialogButton && compact) return <DeckyNativeProviderMenuButton
    label={label}
    preferredFocus={preferredFocus}
    elementRef={(node) => { triggerRef.current = node as HTMLDivElement | null; elementRef?.(triggerRef.current); }}
    onFocused={focus}
    onSelect={openMenu}
  />;
  if (deckyDialogButton) return <DialogButton ref={(node) => { triggerRef.current = node; elementRef?.(node); }} onClick={openMenu}
    style={dialogButtonStyle ?? { flex: "0 0 160px", fontSize: 15, height: 40, minWidth: 160, padding: "0 12px", width: 160 }}>
    {displayLabel ?? label}
  </DialogButton>;
  return <Focusable ref={(node) => { triggerRef.current = node; elementRef?.(node); }} role="button" aria-label={label} noFocusRing preferredFocus={preferredFocus} onActivate={openMenu} onClick={openMenu} {...(onCancel !== undefined ? { onCancel } : {})}
    {...(onGamepadDirection !== undefined ? { onGamepadDirection } : {})}
    onFocus={focus} onGamepadFocus={focus} onBlur={blur} onGamepadBlur={blur}
    style={{ ...steamRecipes.action("roomy"), minHeight: minHeight ?? (compact ? 28 : 34), padding: "0 10px", flexShrink: 0,
      fontSize: steamTheme.type.roomy[compact ? "metadata" : "body"], display: "flex", alignItems: "center", justifyContent: "center",
      ...(focused ? compact
        ? { ...getQamCompactFocusControlStyle(), background: steamTheme.surface.focusedContentStat }
        : { background: steamTheme.surface.focusedContentStat, boxShadow: steamTheme.focus.shadow }
        : {}) }}>
    {displayLabel ?? <>{label} <span aria-hidden="true" style={{ marginLeft: 6 }}>▾</span></>}
  </Focusable>;
}

export function openDeckyOverviewDetails(
  title: string,
  rows: readonly DeckyOverviewDetailRow[],
  extra?: ReactNode,
  onClose?: () => void,
  options: { readonly preserveCompactSession?: boolean } = {},
): void {
  const uniqueRows = dedupeDeckyOverviewDetailRows(rows);
  openDeckyStandardModal({ title, viewportSafe: true, preserveCompactSession: options.preserveCompactSession === true, renderContent: () => <div
    data-ac-game-info-grid="true"
    style={{ maxHeight: "min(228px, calc(100vh - 300px))", overflowY: "auto", overscrollBehavior: "contain", padding: 3, display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gridAutoRows: "minmax(52px, auto)", gap: 6 }}>
    {uniqueRows.map((row, index) => <div key={`${row.key ?? row.label}-${index}`} style={{ ...steamRecipes.card("roomy", "raised"), padding: "6px 9px", display: "flex", minWidth: 0, minHeight: 52, boxSizing: "border-box", flexDirection: "column", justifyContent: "space-between", gap: 2 }}>
      <span style={overviewMetadataStyle}>{row.label}</span><span style={{ ...steamRecipes.text("roomy", "body"), textAlign: "right", overflowWrap: "anywhere" }}>{row.value}</span>
    </div>)}{extra}
  </div>, ...(onClose !== undefined ? { onClose } : {}) });
}
