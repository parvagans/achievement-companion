import { ConfirmModal, showModal, type ConfirmModalProps } from "@decky/ui";
import { createRef, type CSSProperties, type ReactNode } from "react";
import { steamTheme } from "./steam-theme";
import { registerDeckyPopupCancel } from "./decky-popup-cancel";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { preserveModalAncestorScrollWhileFocused } from "./decky-modal-close-scroll";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";

// Steam already bounds its inner overlay host between the header and footer.
// Match the native dialog hierarchy so other overlays keep Steam's default layout.
export function getDeckySteamModalFrameLayout(contentPath: string): string {
  const steamContentFrame = `.DialogContent:has(${contentPath})`;
  return `
  .ModalOverlayContent > :has(> .DialogContent ${contentPath}) {
    padding-block: 12px;
    justify-content: center;
  }
  ${steamContentFrame} {
    height: min(100%, 640px);
    min-height: 0;
    margin-block: 0;
  }
  ${steamContentFrame} > .DialogContent_InnerWidth,
  ${steamContentFrame} > .DialogContent_InnerWidth > [role="dialog"],
  ${steamContentFrame} .DialogBody {
    min-height: 0;
  }
  ${steamContentFrame} .DialogHeader,
  ${steamContentFrame} .DialogFooter {
    flex: none;
  }
`;
}

const steamContentBody = "> .DialogContent_InnerWidth > [role='dialog'] > .DialogBody > .DialogBodyText > [data-ac-steam-content-layout]";
const steamContentFrame = `.DialogContent:has(${steamContentBody})`;
const steamContentLayout = `${getDeckySteamModalFrameLayout(steamContentBody)}
  ${steamContentFrame}:has([data-ac-steam-content-layout="wide"]) {
    width: min(780px, calc(100% - 32px));
    min-width: 0;
  }
  ${steamContentFrame}:has([data-ac-modal-scroll-cue]) .DialogFooter {
    margin-block-start: 2px;
    padding-block-start: 4px;
  }
  .DialogBodyText:has(> [data-ac-steam-content-layout]),
  .DialogBodyText:has(> [data-ac-steam-content-layout]) > [data-ac-native-pinned-modal] {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .DialogBodyText:has(> [data-ac-steam-content-layout]) {
    --ac-modal-scroll-flex: 1 1 0%;
    --ac-modal-scroll-max-height: none;
  }
  .DialogBodyText:has(> [data-ac-steam-content-layout]) [data-ac-modal-scroll] {
    overflow-y: auto;
  }
  /* Steam's last section adds a trailing margin beyond the final focusable field. */
  [data-ac-modal-scroll="plugin-settings"] [data-ac-scroll-content] > :last-child,
  [data-ac-modal-scroll="plugin-settings"] [data-ac-steam-achievement-toast-settings] > :last-child {
    margin-block-end: 0 !important;
  }
  .DialogBodyText:has(> [data-ac-steam-content-layout]):has([data-ac-modal-scroll-cue]) {
    margin-block-end: 0;
  }
`;

/** The native dialog shell used by Achievement Companion's focused detail modals. */
export function getDeckyStandardModalContentStyle(): CSSProperties {
  return { width: "min(100%, 780px)" };
}

export function getDeckyStandardModalTabStyle(): CSSProperties {
  return {
    flex: "1 1 0",
    minWidth: 0,
    minHeight: 44,
    display: "grid",
    placeItems: "center",
    border: `1px solid ${steamTheme.color.borderSubtle}`,
    borderRadius: steamTheme.radius.pill,
    color: steamTheme.color.textPrimary,
    fontSize: steamTheme.type.roomy.body,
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
  fitSteamContent = false,
  wide = false,
  preserveCompactSession = false,
  stabilizeCloseFocus = false,
  closeInHeader = false,
}: {
  readonly title: string;
  readonly closeLabel?: string;
  readonly renderTitle?: (closeModal: () => void) => ReactNode;
  readonly renderContent: (closeModal: () => void, focusCloseButton: () => boolean) => ReactNode;
  readonly onClose?: () => void;
  readonly onBack?: () => boolean;
  readonly parent?: EventTarget | undefined;
  readonly viewportSafe?: boolean;
  readonly fitSteamContent?: boolean;
  readonly wide?: boolean;
  readonly preserveCompactSession?: boolean;
  readonly stabilizeCloseFocus?: boolean;
  readonly closeInHeader?: boolean;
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
    const body = renderContent(closeModal, focusCloseButton);
    const content = fitSteamContent ? <><style data-ac-steam-content-layout={wide ? "wide" : ""}>{steamContentLayout}</style>{body}</> : body;
    // Steam's progress variant omits the native action row. Hiding it with
    // CSS alone leaves an invisible Close button in the gamepad focus tree.
    const dialog = <ConfirmModal
      {...(closeInHeader ? { bProgressDialog: true } : {})}
      strTitle={renderTitle?.(closeModal) ?? title}
      strOKButtonText={<span ref={closeLabelRef}>{closeLabel}</span>}
      bAlertDialog
      closeModal={closeModal}
      onOK={closeModal}
      onCancel={closeModal}
    >
      {content}<DeckyViewportReadout surface="dialog" />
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
  if (!closed) unregisterPopupCancel = registerDeckyPopupCancel(closeModal);
}
