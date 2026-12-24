import { Focusable } from "@decky/ui";
import { useLayoutEffect, useMemo, useRef } from "react";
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
      openMilestoneHistory({ ...emptyMilestones(), recent: summary.recent }, () => {
        opening.current = false;
        if (origin.current?.isConnected) requestDeckySteamGamepadFocusAfterMount(origin.current);
      }, t("mileGame"));
    } catch (error) { opening.current = false; throw error; }
  };
  return createPortal(<Focusable ref={origin} role="button" tabIndex={0} {...{ focusable: true }} noFocusRing
    data-ac-game-milestones="" onClick={open} onActivate={open} onOKActionDescription={t("mileGame")}
    style={{ display: "flex", gap: "clamp(6px,1vw,12px)", margin: "calc(6px + var(--ac-tabs-overlap, 0px)) 0 6px", boxSizing: "border-box", width: "100%", minWidth: 0, alignItems: "center", flexShrink: 0, borderRadius: 5,
      padding: "10px 12px", background: "linear-gradient(110deg,#302953,#16283b)", color: "white",
      borderLeft: "3px solid #bd9bff", cursor: "pointer", fontSize: 14 }}>
    <style>{`
      [data-ac-game-milestones]:is(.gpfocus,:focus-visible) { outline: 2px solid white; outline-offset: -2px; }
      [data-ac-game-milestones] > span { min-width: 0; flex: 1; display: flex; align-items: center; gap: 9px; }
      [data-ac-game-milestones] > span > span { min-width: 0; font-size: 13px; line-height: 1.3; }
      [data-ac-game-milestones] > strong { flex: none; font-size: 14px; }
      [data-ac-game-milestones] > svg { flex: none; }
      [data-ac-game-milestones] > span:last-of-type[data-ac-completed] { flex: none; }
      [data-ac-game-milestones] b { display: block; font-size: 15px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    `}</style>
    <strong style={{ color: "#e1cfff" }}>{t("milestones")}</strong>
    {summary.first && <span><Mark game kind="first" art={summary.first.art} size={40} />
      <span>{t(trophies ? "mileFirstTrophy" : "mileFirst")}<b>{summary.first.title}</b></span></span>}
    {summary.rarest && <span><Mark game kind="rare" art={summary.rarest.art} size={40} />
      <span style={{ color: "#ffda85" }}>{t(summary.rarest.details.rarest ? "activityRarest" : "mileRare")} · {formatNativeSteamPercent(summary.rarest.globalRate! / 100)}
        <b>{summary.rarest.title}</b></span></span>}
    {summary.completed && <span data-ac-completed=""><span>{t("milestoneCompleted")}
      <b>{new Date(summary.completed.unlockedAt).toLocaleDateString(readNativeSteamLocale(), { dateStyle: "short" })}</b>
    </span></span>}
    <DeckyQamDesignIcon name="chevron-right" size="sm" />
  </Focusable>, host);
}
