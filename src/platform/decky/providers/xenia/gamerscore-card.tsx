import { Focusable, ProgressBar } from "@decky/ui";
import { useCallback } from "react";
import { NATIVE_BADGE_SURFACE as surface } from "../../decky-native-badge-surface";
import { useNativeBadgeCompanionPlacement } from "../../decky-native-badge-companion-placement";
import { useNativeGamePageSurfaceVisible } from "../../decky-native-game-page-visibility";
import { formatNativeSteamNumber, nativeSteamText as t } from "../../native-localization";
import type { DeckyXeniaNativeProjection } from "./native-projection";

export function DeckyXeniaGamerscoreCard({ appId, badge, score, onActivate, onElement }: {
  readonly appId: string;
  readonly badge: HTMLElement;
  readonly score: DeckyXeniaNativeProjection["gamerscore"];
  readonly onActivate: () => void;
  readonly onElement?: ((element: HTMLDivElement | null) => void) | undefined;
}): JSX.Element | null {
  const pageVisible = useNativeGamePageSurfaceVisible(badge, appId);
  const { cardRef, placement } = useNativeBadgeCompanionPlacement(badge, pageVisible, score);
  const setElement = useCallback((element: HTMLDivElement | null) => {
    cardRef.current = element;
    onElement?.(element);
  }, [cardRef, onElement]);
  if (!pageVisible) return null;

  const label = score.total === 0 ? "0 G" : `${formatNativeSteamNumber(score.earned)} / ${formatNativeSteamNumber(score.total)} G`;
  return <Focusable ref={setElement} data-ac-native-gamerscore-card=""
    role="button" aria-label={`Gamerscore ${label}. ${t("myAchievements")}`} tabIndex={placement === undefined ? -1 : 0}
    onActivate={onActivate} onClick={onActivate}
    style={{
      position: "absolute", left: placement?.left ?? 0, top: placement?.top ?? 0, zIndex: 1000,
      visibility: placement === undefined ? "hidden" : "visible",
      width: "max-content", minHeight: 36, boxSizing: "border-box", padding: "5px 8px",
      borderRadius: surface.radius, border: `1px solid ${surface.border}`,
      background: surface.background, color: surface.color, fontFamily: surface.fontFamily,
    }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 6, fontSize: 12, lineHeight: 1.2 }}>
      <span>Gamerscore</span>
      <strong>{label}</strong>
    </div>
    {score.total > 0 ? <ProgressBar nProgress={score.earned / score.total * 100} focusable={false} /> : null}
  </Focusable>;
}
