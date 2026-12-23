import { GamepadButton, Toggle, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { findNativeConsoleAchievementPane } from "./decky-native-console-achievement-backdrop";
import { findNativeOverlayAchievementPane, NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS } from "./decky-native-achievement-hero-host";
import { nativeAchievementId } from "./decky-native-achievement-jump";
import { readNativeRowNavigationNode } from "./decky-native-achievement-navigation-node";
import { readLibraryOption } from "./decky-native-achievement-global-stats";
import { nativeHiddenRowPresentation } from "./decky-native-hidden-achievement-data";
import type { createSteamAchievementQueryProjection } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { observeNativeTrophyGrades } from "./decky-native-trophy-grades";
import { nativeSteamText as t } from "./native-localization";

const rowSelector = "[data-tableindex]";
type ActionProperties = { readonly actionDescriptionMap?: Readonly<Record<number, { readonly value: string }>> };

export function NativeHiddenAchievementsToggle({ appId, viewer, system, overlay = false, readModel, subscribe, projection }: {
  readonly appId: number;
  readonly viewer: string;
  readonly system?: string | undefined;
  readonly overlay?: boolean;
  readonly readModel: () => NativeSteamAchievements | undefined;
  readonly subscribe: (listener: () => void) => () => void;
  readonly projection: ReturnType<typeof createSteamAchievementQueryProjection>;
}): JSX.Element | null {
  const model = useSyncExternalStore(subscribe, readModel, readModel);
  const anchor = useRef<HTMLDivElement>(null);
  const [all, setAll] = useState(() => !!system && readLibraryOption(viewer, `hidden:${system}`));
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const hint = t("revealHiddenAchievement");
  const rows = useMemo(() => nativeHiddenRowPresentation(model, all, revealed, hint), [model, all, revealed, hint]);
  const present = rows.size > 0;
  const current = useRef({ all, rows, revealed });
  current.current = { all, rows, revealed };

  useLayoutEffect(() => () => projection.presentHiddenRows(appId, viewer), [projection, appId, viewer]);
  useLayoutEffect(() => {
    projection.presentHiddenRows(appId, viewer, rows.size === 0 ? undefined : rows);
  }, [projection, appId, viewer, rows]);

  useLayoutEffect(() => {
    const element = anchor.current;
    if (model === undefined || element === null) return;
    const trophies = [...rows.values()].flatMap(({ row, details }) => details.grade === undefined ? [] : [{
      ...row, bHidden: false, strName: details.title, strDescription: details.description, trophyGrade: details.grade,
    }]);
    if (trophies.length === 0) return;
    const pane = overlay ? findNativeOverlayAchievementPane(element) : findNativeConsoleAchievementPane(element);
    if (pane === undefined) return;
    return observeNativeTrophyGrades(element.ownerDocument, () => ({
      model: { ...model, vecHighlight: [], vecAchievedHidden: [], vecUnachieved: trophies }, isList: true,
    }), pane);
  }, [model, overlay, rows]);

  useLayoutEffect(() => {
    const element = anchor.current;
    if (!present || element === null) return;
    const pane = overlay ? findNativeOverlayAchievementPane(element) : findNativeConsoleAchievementPane(element);
    const owner = element.ownerDocument.defaultView as (Window & typeof globalThis) | null;
    if (pane === undefined || owner === null) return;

    function findRow(target: Element | null) {
      const row = target?.closest<HTMLElement>(rowSelector);
      if (row == null || !pane?.contains(row) || row.getClientRects().length === 0) return undefined;
      const id = nativeAchievementId(row);
      return id !== undefined && current.current.rows.has(id) ? { row, id } : undefined;
    }
    function reveal(event: Event, target: Element | null): void {
      if (event.defaultPrevented || current.current.all) return;
      const match = findRow(target);
      if (match === undefined || current.current.revealed.has(match.id)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setRevealed(previous => new Set(previous).add(match.id));
    }
    const pointer = (event: Event) => reveal(event, event.target instanceof owner.Element ? event.target : null);
    const focusedTarget = () => pane.querySelector(`${rowSelector}.gpfocus, ${rowSelector} .gpfocus`)
      ?? element.ownerDocument.activeElement;
    const key = (event: KeyboardEvent) => {
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      const target = event.target instanceof owner.Element ? event.target : null;
      if (target === element.ownerDocument.body || target === null) reveal(event, focusedTarget());
      else reveal(event, target);
    };
    const button = (event: Event) => {
      const detail = (event as GamepadEvent).detail;
      if (detail?.button !== GamepadButton.OK || detail.is_repeat) return;
      const target = event.target instanceof owner.Element ? event.target : null;
      reveal(event, findRow(target) === undefined ? focusedTarget() : target);
    };
    let restoreAction: (() => void) | undefined;
    const syncAction = () => {
      restoreAction?.();
      restoreAction = undefined;
      const match = findRow(focusedTarget());
      if (match === undefined || current.current.all || current.current.revealed.has(match.id)) return;
      const node = readNativeRowNavigationNode(match.row) as (ReturnType<typeof readNativeRowNavigationNode> & {
        m_Properties?: ActionProperties; SetProperties?(properties: ActionProperties): void;
      }) | undefined;
      const previous = node?.m_Properties;
      if (previous === undefined || node?.SetProperties === undefined) return;
      const next = { ...previous, actionDescriptionMap: { ...previous.actionDescriptionMap, [GamepadButton.OK]: { value: hint } } };
      node.SetProperties(next);
      restoreAction = () => { if (node.m_Properties === next) node.SetProperties?.(previous); };
    };
    pane.addEventListener("click", pointer, true);
    owner.addEventListener("keydown", key, true);
    owner.addEventListener("vgp_onbuttondown", button, true);
    pane.addEventListener("vgp_onfocus", syncAction, true);
    pane.addEventListener("focusin", syncAction, true);
    syncAction();
    return () => {
      pane.removeEventListener("click", pointer, true);
      owner.removeEventListener("keydown", key, true);
      owner.removeEventListener("vgp_onbuttondown", button, true);
      pane.removeEventListener("vgp_onfocus", syncAction, true);
      pane.removeEventListener("focusin", syncAction, true);
      restoreAction?.();
    };
  }, [overlay, present, hint, all, revealed]);

  if (!present) return null;
  const label = t("showHiddenAchievements");
  return <div ref={anchor} {...{ [NATIVE_HIDDEN_ACHIEVEMENT_CONTROLS]: "" }} role="group" aria-label={label}
    style={{ display: "flex", width: "fit-content", maxWidth: "100%",
      alignItems: "center", gap: ".45em", fontSize: ".85em" }}>
    <span title={label}>{t("hiddenAchievementsToggle")}</span>
    <Toggle value={all} onChange={value => { setRevealed(new Set()); setAll(value); }} />
  </div>;
}
