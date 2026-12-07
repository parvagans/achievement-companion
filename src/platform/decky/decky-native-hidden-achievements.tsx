import { GamepadButton, Toggle, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS, readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import { nativeAchievementId } from "./decky-native-achievement-jump";
import { nativeHiddenRowPresentation } from "./decky-native-hidden-achievement-data";
import type { createSteamAchievementQueryProjection } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeSteamText as t } from "./native-localization";

const rowSelector = "[data-tableindex]";

export function NativeHiddenAchievementsToggle({ appId, viewer, overlay = false, readModel, subscribe, projection }: {
  readonly appId: number;
  readonly viewer: string;
  readonly overlay?: boolean;
  readonly readModel: () => NativeSteamAchievements | undefined;
  readonly subscribe: (listener: () => void) => () => void;
  readonly projection: ReturnType<typeof createSteamAchievementQueryProjection>;
}): JSX.Element | null {
  const model = useSyncExternalStore(subscribe, readModel, readModel);
  const anchor = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const hint = t("revealHiddenAchievement");
  const rows = useMemo(() => nativeHiddenRowPresentation(model, all, revealed, hint), [model, all, revealed, hint]);
  const present = rows.size > 0;
  const current = useRef({ all, rows });
  current.current = { all, rows };

  useLayoutEffect(() => () => projection.presentHiddenRows(appId, viewer), [projection, appId, viewer]);
  useLayoutEffect(() => {
    projection.presentHiddenRows(appId, viewer, rows.size === 0 ? undefined : rows);
  }, [projection, appId, viewer, rows]);

  useLayoutEffect(() => {
    const element = anchor.current;
    if (!present || element === null) return;
    const pane = overlay ? readNativeOverlayAchievementLayout(element)?.pane : findNativeConsoleAchievementPane(element);
    const owner = element.ownerDocument.defaultView as (Window & typeof globalThis) | null;
    if (pane === undefined || owner === null) return;

    function reveal(event: Event, target: Element | null): void {
      if (event.defaultPrevented || current.current.all) return;
      const row = target?.closest<HTMLElement>(rowSelector);
      if (row == null || !pane?.contains(row) || row.getClientRects().length === 0) return;
      const id = nativeAchievementId(row);
      if (id === undefined || !current.current.rows.has(id)) return;
      event.preventDefault();
      event.stopPropagation();
      setRevealed(previous => {
        const next = new Set(previous);
        if (!next.delete(id)) next.add(id);
        return next;
      });
    }
    const pointer = (event: Event) => reveal(event, event.target instanceof owner.Element ? event.target : null);
    const key = (event: KeyboardEvent) => {
      if (!event.repeat && (event.key === "Enter" || event.key === " ")) pointer(event);
    };
    const button = (event: Event) => {
      const detail = (event as GamepadEvent).detail;
      if (detail?.button !== GamepadButton.OK || detail.is_repeat) return;
      const focused = pane.querySelector(`${rowSelector}.gpfocus, ${rowSelector} .gpfocus`);
      reveal(event, focused);
    };
    pane.addEventListener("click", pointer, true);
    pane.addEventListener("keydown", key, true);
    owner.addEventListener("vgp_onbuttondown", button, true);
    return () => {
      pane.removeEventListener("click", pointer, true);
      pane.removeEventListener("keydown", key, true);
      owner.removeEventListener("vgp_onbuttondown", button, true);
    };
  }, [overlay, present]);

  if (!present) return null;
  const label = t("showHiddenAchievements");
  return <div ref={anchor} {...{ [NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS]: "" }} role="group" aria-label={label}
    style={{ display: "flex", width: "fit-content", maxWidth: "100%", marginInlineStart: "auto", paddingBlock: "4px",
      alignItems: "center", gap: ".55em", fontSize: ".9em" }}>
    <span>{label}</span>
    <Toggle value={all} onChange={value => { setRevealed(new Set()); setAll(value); }} />
  </div>;
}
