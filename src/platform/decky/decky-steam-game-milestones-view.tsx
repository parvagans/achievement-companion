import { Focusable } from "@decky/ui";
import { useMemo, useRef } from "react";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { emptyMilestones } from "./decky-milestones";
import { steamGameMilestones } from "./decky-steam-game-milestones";
import { useSteamLibraryAchievements, type ReadSteamProgress } from "./decky-steam-library-achievements";
import { Mark, openMilestoneHistory } from "./decky-milestone-stats";
import { nativeSteamText as t, formatNativeSteamPercent } from "./native-localization";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";

export function SteamGameMilestones({ appId, viewer, readProgress }: { appId: number; viewer: string; readProgress: ReadSteamProgress }) {
  const response = useSteamLibraryAchievements(appId, viewer, readProgress);
  const summary = useMemo(() => steamGameMilestones(response), [response]);
  const origin = useRef<HTMLDivElement>(null);
  if (!summary) return null;
  const open = () => {
    if (readDeckySteamShortcutViewer() !== viewer) return;
    openMilestoneHistory({ ...emptyMilestones(), recent: summary.recent },
      () => requestDeckySteamGamepadFocusAfterMount(origin.current), t("mileGame"));
  };
  return <Focusable ref={origin} role="button" tabIndex={0} {...{ focusable: true }} noFocusRing
    data-ac-game-milestones="" onClick={open} onActivate={open} onOKActionDescription={t("mileGame")}
    style={{ display: "flex", gap: 12, margin: "6px 0", alignItems: "center", flexShrink: 0, borderRadius: 5,
      padding: "10px 12px", background: "linear-gradient(110deg,#302953,#16283b)", color: "white",
      borderLeft: "3px solid #bd9bff", cursor: "pointer", fontSize: 14 }}>
    <style>{`
      [data-ac-game-milestones]:is(.gpfocus,:focus-visible) { outline: 2px solid white; outline-offset: -2px; }
      [data-ac-game-milestones] > span { min-width: 0; flex: 1; display: flex; align-items: center; gap: 9px; }
      [data-ac-game-milestones] > span > span { min-width: 0; font-size: 13px; }
      [data-ac-game-milestones] b { display: block; font-size: 15px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    `}</style>
    <strong style={{ color: "#e1cfff" }}>{t("milestones")}</strong>
    {summary.first && <span><Mark kind="first" art={summary.first.art} size={40} />
      <span>{t("mileFirst")}<b>{summary.first.title}</b></span></span>}
    {summary.rarest && <span><Mark kind="rare" art={summary.rarest.art} size={40} />
      <span style={{ color: "#ffda85" }}>{t("activityRarest")} · {formatNativeSteamPercent(summary.rarest.globalRate! / 100)}
        <b>{summary.rarest.title}</b></span></span>}
    <DeckyQamDesignIcon name="chevron-right" size="sm" />
  </Focusable>;
}
