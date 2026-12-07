import { DialogButton, Focusable } from "@decky/ui";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS } from "./decky-native-achievement-hero-host";
import { listRevealableNativeAchievements, readNativeHiddenAchievementDetails } from "./decky-native-hidden-achievement-data";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { nativeSteamText as t } from "./native-localization";

function HiddenAchievements({ rows }: { readonly rows: readonly NativeSteamAchievement[] }): JSX.Element {
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const allRevealed = revealed.size === rows.length;
  return <Focusable style={{ display: "grid", gap: 8 }}>
    <DialogButton onClick={() => setRevealed(new Set(allRevealed ? [] : rows.map(row => row.strID)))}>
      {t(allRevealed ? "hideAllHiddenAchievements" : "revealAllHiddenAchievements")}
    </DialogButton>
    <Focusable style={{ display: "grid", gap: 4, maxHeight: "min(42vh, 360px)", overflowY: "auto", padding: 4 }}>
      {rows.map((row, index) => {
        const shown = revealed.has(row.strID);
        const details = shown ? readNativeHiddenAchievementDetails(row) : undefined;
        const label = t("hiddenAchievementNumber", { number: index + 1 });
        return <div key={row.strID}>
          <DialogButton style={{ textAlign: "start", whiteSpace: "normal", width: "100%", overflowWrap: "anywhere" }}
            onOKActionDescription={t(shown ? "hideHiddenAchievement" : "revealHiddenAchievement")}
            onClick={() => setRevealed(previous => {
              const next = new Set(previous);
              if (!next.delete(row.strID)) next.add(row.strID);
              return next;
            })}>
            {details?.title ?? label}
          </DialogButton>
          {details?.description && <div style={{ padding: "4px 12px 8px", overflowWrap: "anywhere" }}>{details.description}</div>}
        </div>;
      })}
    </Focusable>
  </Focusable>;
}

export function NativeHiddenAchievementsButton({ readModel, subscribe }: {
  readonly readModel: () => NativeSteamAchievements | undefined;
  readonly subscribe: (listener: () => void) => () => void;
}): JSX.Element | null {
  const model = useSyncExternalStore(subscribe, readModel, readModel);
  const button = useRef<HTMLDivElement>(null);
  const closeDialog = useRef<() => void>();
  const rows = listRevealableNativeAchievements(model);
  const available = rows.length > 0;
  useEffect(() => {
    if (!available) closeDialog.current?.();
    return () => closeDialog.current?.();
  }, [available]);
  if (!available) return null;

  const title = t("showHiddenAchievements");
  return <div {...{ [NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS]: "" }} style={{ display: "flex", justifyContent: "flex-end", padding: "4px 16px" }}>
    <DialogButton ref={button} style={{ width: "auto", minWidth: 0 }} onClick={() => {
      if (closeDialog.current !== undefined) return;
      const current = listRevealableNativeAchievements(readModel());
      if (current.length === 0) return;
      openDeckyStandardModal({
        title, closeLabel: t("close"), parent: button.current?.ownerDocument.defaultView ?? undefined, viewportSafe: true,
        renderContent: close => {
          closeDialog.current = close;
          return <HiddenAchievements rows={current} />;
        },
        onClose: () => {
          closeDialog.current = undefined;
          const origin = button.current;
          origin?.ownerDocument.defaultView?.requestAnimationFrame(() => {
            if (origin.isConnected && readModel() !== undefined) takeDeckySteamGamepadFocus(origin);
          });
        },
      });
    }}>{title}</DialogButton>
  </div>;
}
