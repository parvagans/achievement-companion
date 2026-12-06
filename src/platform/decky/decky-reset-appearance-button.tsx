import { ButtonItem, ConfirmModal, DialogButton, showModal, type GamepadEvent } from "@decky/ui";
import { useRef, useState } from "react";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { resetDeckyAppearanceSettings } from "./decky-settings";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { registerDeckyFullscreenPopupCancel } from "./decky-full-screen-popup-state";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import { nativeSteamText as t } from "./native-localization";

export function AppearanceResetConfirmation({ closeModal, onReset, compact = false }: {
  readonly closeModal: () => void;
  readonly onReset?: (() => void) | undefined;
  readonly compact?: boolean;
}): JSX.Element {
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const locale = compact ? undefined : "en";
  const status = error ? <div role="alert">{t("qamResetAppearanceFailed", undefined, locale)}</div> : null;
  return <ConfirmModal strTitle={t("qamResetAppearanceQuestion", undefined, locale)}
    strDescription={t("qamResetAppearanceHelp", undefined, locale)}
    strOKButtonText={t("qamResetToDefaults", undefined, locale)} strCancelButtonText={t("qamCancel", undefined, locale)} bOKDisabled={saving} bCancelDisabled={saving}
    closeModal={closeModal} onCancel={() => { if (!savingRef.current) closeModal(); }}
    onOK={async () => {
      if (savingRef.current) return;
      savingRef.current = true; setSaving(true); setError(false);
      const saved = await resetDeckyAppearanceSettings();
      savingRef.current = false; setSaving(false);
      if (saved) {
        closeModal();
        onReset?.();
      } else {
        setError(true);
      }
    }}>
    {DECKY_VIEWPORT_DIAGNOSTICS ? <>{status}<DeckyViewportReadout surface="dialog" section="Reset Appearance" /></> : status}
  </ConfirmModal>;
}

export function openAppearanceResetConfirmation(compact: boolean, onReset?: () => void): void {
  let modal: ReturnType<typeof showModal> | undefined;
  let unregister: (() => void) | undefined;
  const release = compact ? beginDeckyCompactPopup() : undefined;
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true; unregister?.(); modal?.Close(); release?.();
  };
  try {
    // Match the existing detail dialogs: Steam resolves the owning modal window.
    // A trigger element is not a native modal window (especially while QAM is open).
    modal = showModal(<AppearanceResetConfirmation closeModal={close} onReset={onReset} compact={compact} />, undefined, {
      strTitle: t("qamResetAppearanceQuestion", undefined, compact ? undefined : "en"),
      bHideMainWindowForPopouts: false, bNeverPopOut: true,
    });
    if (!closed) unregister = registerDeckyFullscreenPopupCancel(close);
  } catch (error) { close(); throw error; }
}

export function DeckyResetAppearanceButton({ compact = false, native = false, onGamepadDirection, onReset }: {
  readonly compact?: boolean;
  readonly native?: boolean;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
  readonly onReset?: () => void;
}): JSX.Element {
  if (native) return <ButtonItem data-ac-reset-appearance layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT} onClick={() => openAppearanceResetConfirmation(compact, onReset)}>
    {t("qamResetAppearance")}
  </ButtonItem>;
  return <DialogButton {...(!compact ? { className: "ac-settings-action" } : {})} data-ac-reset-appearance onClick={() => openAppearanceResetConfirmation(compact)}
    {...(onGamepadDirection ? { onGamepadDirection } : {})}
    style={{ width: "100%", minHeight: 40, marginTop: 8, whiteSpace: "normal" }}>
    {t("qamResetAppearance", undefined, compact ? undefined : "en")}
  </DialogButton>;
}
