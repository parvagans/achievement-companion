import { nativeSteamText as t } from "./native-localization";
import { ConfirmModal, showModal } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { DeckyViewportReadout } from "./decky-viewport-diagnostics";
import {
  clearDeckyOpticalDiscMatch,
  readDeckyOpticalDiscMatch,
  saveDeckyOpticalDiscMatch,
} from "./decky-optical-disc-match";

type DiscRead = Awaited<ReturnType<typeof readDeckyOpticalDiscMatch>>;

interface DiscDialogProps {
  readonly appId: string;
  readonly isCurrent: () => boolean;
  readonly dismiss: () => void;
}

function DiscMatchDialog({ appId, isCurrent, dismiss }: DiscDialogProps): JSX.Element {
  const [disc, setDisc] = useState<DiscRead>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const inFlight = useRef(false);
  const disposed = useRef(false);

  useEffect(() => {
    let current = true;
    disposed.current = false;
    void readDeckyOpticalDiscMatch(appId).then((result) => {
      if (current && isCurrent()) setDisc(result);
    }, () => {
      if (current && isCurrent()) setError(t("discReadFailed"));
    });
    return () => { current = false; disposed.current = true; };
  }, [appId, isCurrent]);

  const cancel = (): void => {
    if (!inFlight.current) dismiss();
  };
  const mutate = (operation: () => Promise<void>, failureMessage: string): void => {
    if (inFlight.current) return;
    if (!isCurrent()) {
      dismiss();
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(undefined);
    void operation().then(dismiss, () => {
      inFlight.current = false;
      if (disposed.current) return;
      setSaving(false);
      setError(failureMessage);
    });
  };
  const clear = (): void => {
    mutate(() => clearDeckyOpticalDiscMatch(appId), t("discClearFailed"));
  };
  const confirm = (): void => {
    if (disc?.status === "ready") {
      mutate(() => saveDeckyOpticalDiscMatch(appId, disc), t("discSaveFailed"));
    } else if (disc?.savedTitle !== undefined) {
      clear();
    } else {
      cancel();
    }
  };
  const detected = disc?.status === "ready";
  const savedTitle = disc?.savedTitle;
  const isReplacing = detected && savedTitle !== undefined;
  const loading = disc === undefined && error === undefined;
  const showCloseOnly = !detected && !loading && savedTitle === undefined;
  const [detectedPrefix, detectedSuffix] = t("discDetected").split("{title}");
  const [savedPrefix, savedSuffix] = t("discSavedTitle").split("{title}");
  return (
    <ConfirmModal
      strTitle={detected ? t("discSaveQuestion") : t("discMatch")}
      strOKButtonText={detected ? (isReplacing ? t("discReplace") : t("discSave")) : savedTitle === undefined ? t("close") : t("discClear")}
      strCancelButtonText={detected || loading ? t("discNotNow") : t("close")}
      bAlertDialog={showCloseOnly}
      bOKDisabled={loading || saving}
      bCancelDisabled={saving}
      {...(isReplacing ? { strMiddleButtonText: t("discClear"), onMiddleButton: clear, bMiddleDisabled: saving } : {})}
      onOK={confirm}
      onCancel={cancel}
      onEscKeypress={cancel}
    >
      {detected ? (
        <p>{detectedPrefix}<strong>{disc.title}</strong>{detectedSuffix}</p>
      ) : loading ? (
        <p role="status">{t("discReading")}</p>
      ) : disc !== undefined ? (
        <p>{disc.message}</p>
      ) : null}
      {savedTitle !== undefined && <p>{savedPrefix}<strong>{savedTitle}</strong>{savedSuffix}</p>}
      {error !== undefined && <p role="alert">{error}</p>}
      {DECKY_VIEWPORT_DIAGNOSTICS && <DeckyViewportReadout surface="dialog" section="Disc Match" />}
    </ConfirmModal>
  );
}

export function openDeckyNativeOpticalDiscMatchDialog(
  appId: string,
  isCurrent: () => boolean,
  onClose: () => void,
  parent?: EventTarget,
): () => void {
  if (typeof ConfirmModal !== "function" &&
    (typeof ConfirmModal !== "object" || ConfirmModal === null)) throw new Error("Steam confirmation dialog unavailable.");
  let modal: ReturnType<typeof showModal> | undefined;
  let closed = false;
  const dismiss = (): void => {
    if (closed) return;
    closed = true;
    try {
      modal?.Close();
    } finally {
      onClose();
    }
  };
  modal = showModal(<DiscMatchDialog appId={appId} isCurrent={isCurrent} dismiss={dismiss} />, parent, {
    strTitle: t("discMatch"),
    bNeverPopOut: true,
  });
  return dismiss;
}
