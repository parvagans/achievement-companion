import { medalCss, historyCss } from "./ac-milestone-styles";
import { milestoneSymbols, markKind } from "./decky-milestone-labels";
import { Focusable } from "@decky/ui";
import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { steamGameMilestones } from "./decky-steam-game-milestones";
import { Mark } from "./ac-milestone-mark";
import { MilestoneDetail } from "./decky-milestone-stats";
import { nativeSteamText as t, formatNativeSteamPercent } from "./native-localization";
import { useSteamLibraryAchievements } from "./decky-steam-library-achievements";
import { openNativeSteamAchievements } from "./decky-native-achievement-jump";

export function GameMilestones({ appId, viewer, readShortcut, subscribe }: {
  appId: number; viewer: string;
  readShortcut: ((id: number, viewer: string) => ReturnType<typeof steamGameMilestones>) | undefined;
  subscribe: (listener: () => void) => () => void;
}) {
  const [revision, update] = useState(0);
  useEffect(() => subscribe(() => update(n => n + 1)), [subscribe]);
  const response = useSteamLibraryAchievements(appId, readShortcut ? undefined : viewer);
  const summary = useMemo(() => readShortcut ? readShortcut(appId, viewer) : steamGameMilestones(response),
    [appId, viewer, response, readShortcut, revision]);
  if (viewer !== readDeckySteamShortcutViewer()) return null;
  const total = summary?.total;
  const earned = summary?.earned ?? 0;
  const date = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle:"short" });
  return <Focusable flow-children="column" noFocusRing tabIndex={-1} data-ac-game-timeline=""
    style={{ maxWidth: 1080, margin: "0 auto", padding: "calc(14px + var(--ac-tabs-overlap, 0px)) 4% 32px" }}>
    <style>{medalCss + historyCss + `
      [data-ac-game-timeline] .ac-milerow { margin: 10px 0; cursor: pointer; scroll-margin-block: 72px; }
      [data-ac-game-timeline] .ac-milerow:is(.gpfocus,:focus-visible) { outline: 2px solid white; outline-offset: 2px; }
    `}</style>
    <div className="ac-mile">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "6px 22px" }}>
        <strong style={{ fontSize: 20 }}>{t("mileGame")}</strong>
        {summary && <>
          <b>{total ? t("achievementProgress", { earned: String(earned), total: String(total) }) : t("mileTracked", { count: earned })}</b>
          <span>{t("mileDays")} · {summary.days}</span>
          <span>{t("mileRareCount")} · {summary.rareCount}</span>
        </>}
      </div>
      {summary && <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
        {summary.best && <div style={{ padding: "8px 12px", background: "#ffffff12", borderRadius: 8 }}>
          {t("mileDayRecord")} · <b>{summary.best[1]}</b><div>{date(summary.best[0])}</div>
        </div>}
        {summary.lowest && <div style={{ padding: "8px 12px", background: "#ffffff12", borderRadius: 8 }}>
          {t("activityRarest")} · <b>{formatNativeSteamPercent(summary.lowest.globalRate! / 100)}</b>
          <div>{summary.lowest.title}</div>
        </div>}
        {summary.checkpoints.map(({ percent, at }) => <div key={percent}
          style={{ padding: "8px 12px", background: "#ffffff12", borderRadius: 8 }}>
          <b>{formatNativeSteamPercent(percent / 100)}</b><div>{date(at)}</div>
        </div>)}
      </div>}
      {!summary && <div>{t("mileNone")}</div>}
    </div>
    {summary?.recent.slice().sort((a,b) => b.at - a.at).map(row => {
      const kind = markKind(row);
      const open = () => {
        if (viewer === readDeckySteamShortcutViewer()) openNativeSteamAchievements({
          appId, targetId: row.targetId, document, surface: "your-stuff", originKey: row.targetId,
        });
      };
      return <Focusable key={row.kind + ":" + row.targetId + ":" + row.at} tabIndex={0} role="button"
        noFocusRing {...{ focusable: true }} className="ac-milerow" onActivate={open} onClick={open}
        onOKActionDescription={t("viewAchievements")} style={{ "--mk": milestoneSymbols[kind].color } as CSSProperties}>
        <Mark kind={kind} art={row.art} size={64} rate={row.rate} count={row.count} game />
        <MilestoneDetail row={row} game />
      </Focusable>;
    })}
  </Focusable>;
}
