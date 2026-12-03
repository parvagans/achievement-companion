import { ConfirmModal, showModal, type ConfirmModalProps } from "@decky/ui";
import { createRef, type CSSProperties, type ReactNode } from "react";
import { steamTheme } from "./steam-theme";
import { registerDeckyFullscreenPopupCancel } from "./decky-full-screen-popup-state";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { preserveModalAncestorScrollWhileFocused } from "./decky-modal-close-scroll";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";

/** The native dialog shell used by Achievement Companion's focused detail modals. */
export function getDeckyStandardModalContentStyle(): CSSProperties {
  return { width: "min(100%, 780px)" };
}

export function getDeckyStandardModalTabStyle(): CSSProperties {
  return {
    flex: "1 1 0",
    minWidth: 0,
    minHeight: 38,
    display: "grid",
    placeItems: "center",
    border: `1px solid ${steamTheme.color.borderSubtle}`,
    borderRadius: steamTheme.radius.pill,
    color: steamTheme.color.textPrimary,
    fontSize: steamTheme.type.fullscreen.body,
    fontWeight: steamTheme.type.weight.strong,
    cursor: "pointer",
  };
}

function ConfirmModalWithBack({ closeModal: _hostClose, ...props }: ConfirmModalProps): JSX.Element {
  // Steam automatically calls closeModal after onCancel. The wrapped dialog
  // delegates cancellation to its caller, which can handle Back in place.
  return <ConfirmModal {...props} />;
}

export function openDeckyStandardModal({
  title,
  closeLabel = "Close",
  renderTitle,
  renderContent,
  onClose,
  onBack,
  parent,
  viewportSafe = false,
  preserveCompactSession = false,
  stabilizeCloseFocus = false,
}: {
  readonly title: string;
  readonly closeLabel?: string;
  readonly renderTitle?: (closeModal: () => void) => ReactNode;
  readonly renderContent: (closeModal: () => void, focusCloseButton: () => boolean) => ReactNode;
  readonly onClose?: () => void;
  readonly onBack?: () => boolean;
  readonly parent?: EventTarget | undefined;
  readonly viewportSafe?: boolean;
  readonly preserveCompactSession?: boolean;
  readonly stabilizeCloseFocus?: boolean;
}): void {
  let modal: ReturnType<typeof showModal> | undefined;
  let unregisterPopupCancel: (() => void) | undefined;
  let releaseCompactPopup = preserveCompactSession ? beginDeckyCompactPopup() : undefined;
  let closed = false;
  const closeLabelRef = createRef<HTMLSpanElement>();
  let releaseCloseScroll: (() => void) | undefined;
  const focusCloseButton = (): boolean => {
    // Resolve only the native action containing our own label, never another dialog.
    const button = closeLabelRef.current?.closest<HTMLElement>("button, [role='button'], [tabindex]");
    releaseCloseScroll?.();
    const guard = stabilizeCloseFocus ? preserveModalAncestorScrollWhileFocused(button) : undefined;
    const focused = takeDeckySteamGamepadFocus(button);
    if (focused) {
      guard?.restore();
      releaseCloseScroll = guard?.release;
    } else guard?.release();
    return focused;
  };
  const closeModal = (): void => {
    if (closed) return;
    closed = true;
    releaseCloseScroll?.();
    unregisterPopupCancel?.();
    modal?.Close();
    releaseCompactPopup?.();
    releaseCompactPopup = undefined;
    onClose?.();
  };
  try {
    const content = renderContent(closeModal, focusCloseButton);
    const dialog = <ConfirmModal
      strTitle={renderTitle?.(closeModal) ?? title}
      strOKButtonText={<span ref={closeLabelRef}>{closeLabel}</span>}
      bAlertDialog
      closeModal={closeModal}
      onOK={closeModal}
      onCancel={closeModal}
    >
      {DECKY_VIEWPORT_DIAGNOSTICS ? <>{content}<DeckyViewportReadout surface="dialog" /></> : content}
    </ConfirmModal>;
    modal = showModal(
      onBack === undefined ? dialog : <ConfirmModalWithBack {...dialog.props}
        onCancel={() => { if (!onBack()) closeModal(); }}
      />,
      parent,
      {
        strTitle: title,
        bHideMainWindowForPopouts: false,
        ...(viewportSafe ? { bNeverPopOut: true, popupWidth: 720, popupHeight: 420 } : {}),
      },
    );
  } catch (error) {
    releaseCloseScroll?.();
    releaseCompactPopup?.();
    releaseCompactPopup = undefined;
    throw error;
  }
  if (!closed) unregisterPopupCancel = registerDeckyFullscreenPopupCancel(closeModal);
}
