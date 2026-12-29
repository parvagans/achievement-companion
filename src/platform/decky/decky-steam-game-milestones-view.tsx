import { medalCss, bannerCss } from "./ac-milestone-styles";
import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";
import { Focusable } from "@decky/ui";
import { type CSSProperties, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { emptyMilestones } from "./decky-milestones";
import { steamGameMilestones } from "./decky-steam-game-milestones";
import { Mark, openMilestoneHistory } from "./decky-milestone-stats";
import { nativeSteamText as t, formatNativeSteamPercent, readNativeSteamLocale } from "./native-localization";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";

export type ReadShortcutMilestones = (appId: number, viewer: string) => ReturnType<typeof steamGameMilestones>;

export function GameMilestones({ appId, viewer, pane, response, readShortcut, revision }: {
  appId: number; viewer: string; pane: HTMLElement; response: unknown;
  readShortcut: ReadShortcutMilestones | undefined; revision: number;
}) {
  const summary = useMemo(() => readShortcut ? readShortcut(appId, viewer) : steamGameMilestones(response),
    [appId, viewer, response, readShortcut, revision]);
  // Use a separate mount so a native trophy count or Gamerscore caption cannot
  // suppress the banner. Some Steam clients populate the rail after tab entry.
  const host = useMemo(() => pane.ownerDocument.createElement("div"), [pane]);
  const visible = !!summary;
  useLayoutEffect(() => {
    if (!visible) return;
    host.style.display = "contents";
    pane.prepend(host);
    return () => host.remove();
  }, [pane, host, visible]);
  const origin = useRef<HTMLDivElement>(null);
  const opening = useRef(false);
  if (!summary) return null;
  const trophies = ["psn", "rpcs3", "shadps4"].includes(summary.provider);
  const open = () => {
    if (opening.current || readDeckySteamShortcutViewer() !== viewer) return;
    opening.current = true;
    try {
      openMilestoneHistory({ ...emptyMilestones(), recent: summary.recent.map(row => ({ ...row, appId })) }, () => {
        opening.current = false;
        if (origin.current?.isConnected) requestDeckySteamGamepadFocusAfterMount(origin.current);
      }, t("mileGame"));
    } catch (error) { opening.current = false; throw error; }
  };
  const item = (kind: MarkKind, art: string | undefined, label: string, title: string) =>
    <span className="ac-milebanner__item" style={{ "--mk": milestoneSymbols[kind].color } as CSSProperties}>
      <Mark game kind={kind} art={art} size={44} />
      <span><span className="ac-milebanner__over">{label}</span><b>{title}</b></span>
    </span>;
  return createPortal(<Focusable ref={origin} role="button" tabIndex={0} {...{ focusable: true }} noFocusRing
    data-ac-game-milestones="" onClick={open} onActivate={open} onOKActionDescription={t("mileGame")}
    className="ac-milebanner" style={{ margin: "calc(6px + var(--ac-tabs-overlap, 0px)) 0 6px", flexShrink: 0 }}>
    <style>{medalCss + bannerCss}</style>
    <strong className="ac-milebanner__title">{t("milestones")}</strong>
    {summary.first && item("first", summary.first.art, t(trophies ? "mileFirstTrophy" : "mileFirst"), summary.first.title)}
    {summary.rarest && item(summary.rarest.globalRate! < 1 ? "ultra" : "rare", summary.rarest.art,
      t(summary.rarest.details.rarest ? "activityRarest" : "mileRare") + " · " + formatNativeSteamPercent(summary.rarest.globalRate! / 100),
      summary.rarest.title)}
    {summary.completed && item("completed", summary.completed.art, t("milestoneCompleted"),
      new Date(summary.completed.unlockedAt).toLocaleDateString(readNativeSteamLocale(), { dateStyle: "short" }))}
    <DeckyQamDesignIcon name="chevron-right" size="sm" />
  </Focusable>, host);
}
