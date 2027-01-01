import { DialogButton, Focusable } from "@decky/ui";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { AcLevel, MyAcLevel } from "./ac-level";
// import { RacePanel } from "./ac-race";
import { formatNativeAchievementUnlockTime, useAchievementDateLocale } from "./decky-native-achievement-dates";
import { filters, type compareRows, type ComparisonFilter, type ComparedRow } from "./decky-comparison-model";
import { isAchievementPinned, pinAchievement, unpinAchievement } from "./decky-game-overview-preferences";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import type { NativeAchievementPinTarget, NativeAchievementRow } from "./decky-native-achievement-actions";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { formatNativeSteamPercent, nativeSteamText as t, nativeSteamTrophyGrade } from "./native-localization";

type Result = ReturnType<typeof compareRows>;
type Resolve = (row: NativeAchievementRow) => NativeAchievementPinTarget | undefined;

const ellipsis: CSSProperties = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const accents = ["#9be065", "#6bd5ff"] as const;

function Progress({ name, count, points, result, color, xbox, level, viewer }: {
  viewer?: string | undefined;
  level?: number | undefined;
  name: string; count: number; points: number; result: Result; color: string; xbox: boolean | undefined;
}) {
  return <div style={{ flex: 1, minWidth: 0 }}>
    <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
      <b style={{ ...ellipsis, minWidth: 0 }}>{name}</b>
      {viewer ? <MyAcLevel viewer={viewer} /> : <AcLevel level={level} />}<span style={{ flex: 1 }} />
      <span>{count} / {result.total}</span>
      <b style={{ color }}>{formatNativeSteamPercent(count / result.total)}</b>
    </div>
    <div style={{ height: 6, borderRadius: 4, overflow: "hidden", background: "#080f1c99", marginTop: 6 }}>
      <div style={{ width: count * 100 / result.total + "%", height: "100%", background: color }} />
    </div>
    {result.possible > 0 && <div style={{ fontSize: 13, marginTop: 3 }}>{t(xbox ? "xeniaGamerscore" : "points")} · {points} / {result.possible}</div>}
  </div>;
}

function comparisonClock(locale?: string) {
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", second: "2-digit" });
  return {
    date: (time: number) => formatNativeAchievementUnlockTime(time, locale, undefined, true),
    time: (time: number) => clock.format(time * 1000),
  };
}

function Status({ earned, time, color, clock }: { earned: boolean; time: number; color: string; clock: ReturnType<typeof comparisonClock> }) {
  const date = earned && time > 0 && clock.date(time);
  return <span style={{ textAlign: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
    <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: earned ? color : "inherit" }}>
      {earned ? "✓" : "—"} {date}
    </span>
    {date ? <time dateTime={new Date(time * 1000).toISOString()}>{clock.time(time)}</time>
      : t(earned ? "qamHomeUnlocked" : "qamGamesLocked")}
  </span>;
}

const columns: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr) repeat(2, 17%)", padding: "5px 9px", gap: 6, alignItems: "center" };
function Achievement({ resolve, valid, row, more, clock }: {
  clock: ReturnType<typeof comparisonClock>; resolve: Resolve | undefined; valid: (() => boolean) | undefined;
  row: ComparedRow; more: (() => void) | undefined;
}) {
  const { mine, friend } = row;
  const target = !mine.bAchieved ? resolve?.(mine) : undefined;
  const [pinned, setPinned] = useState(() => !!target && isAchievementPinned(target, target.achievementId));
  function toggle() {
    if (!target || !valid?.()) return;
    const live = resolve?.(mine);
    if (!live || live.gameId !== target.gameId || live.accountId !== target.accountId || live.mode !== target.mode) return;
    if (isAchievementPinned(live, live.achievementId)) unpinAchievement(live, live.achievementId);
    else pinAchievement(live, live.achievementId, live.mode);
    setPinned(isAchievementPinned(live, live.achievementId));
  }
  return <Focusable tabIndex={0} noFocusRing {...{ focusable: true }} onGamepadFocus={() => more?.()} role={target ? "button" : "group"} data-ac-comparison-row=""
    {...(target ? { onClick: toggle, onActivate: toggle, onOKActionDescription: t(pinned ? "unpin" : "pin") } : {})}
    style={{ ...columns, borderRadius: 5, marginBottom: 5, minHeight: 54, background: "#ffffff12", fontSize: 15 }}>
    <div style={{ display: "flex", gap: 9, alignItems: "center", overflowWrap: "anywhere", minWidth: 0 }}>
      {mine.strImage && <img width={42} height={42} loading="lazy" src={mine.strImage} alt="" style={{ borderRadius: 4, flex: "none", filter: mine.bAchieved ? undefined : "grayscale(1)" }} />}
      <div><b>{mine.trophyGrade && nativeSteamTrophyGrade(mine.trophyGrade) + " · "}{mine.strName || t("hiddenAchievement")}</b>
        {pinned && <strong style={{ color: accents[0] }}> · {t("pinned")}</strong>}
        {mine.strDescription && <div style={{ fontSize: 13, opacity: .88 }}>{mine.strDescription}</div>}</div>
    </div>
    <Status clock={clock} earned={mine.bAchieved} time={mine.rtUnlocked} color={accents[0]} />
    <Status clock={clock} {...friend} color={accents[1]} />
  </Focusable>;
}

export function ResultPanel({ viewer, xbox, resolve, valid, result, name, change, shared, level, mode,
  continuous }: {
  viewer: string; xbox?: boolean; resolve?: Resolve; valid?: () => boolean; continuous?: boolean;
  level?: number | undefined;
  race?: { peer: string; key: string; remaining: number } | undefined;
  result: Result; name: string; change?: () => void; shared?: boolean;
  mode?: NativeRetroAchievementsProjection["mode"] | undefined;
}) {
  const [filter, setFilter] = useState<ComparisonFilter>(() => filters.find(k => result.groups[k].length > 0) ?? "theirs");
  const [limit, setLimit] = useState(40);
  const rows = result.groups[filter];
  const { locale, readLocale } = useAchievementDateLocale();
  const clock = useMemo(() => comparisonClock(locale), [locale]);
  const active = useRef<HTMLDivElement | null>(null);
  useEffect(() => requestDeckySteamGamepadFocusAfterMount(active.current), []);
  const select = (k: ComparisonFilter) => { if (filter !== k) { setFilter(k); setLimit(40); } };
  const labels = { theirs: t("cmpTheirs"), mine: t("cmpMine"), both: t("cmpBoth"), neither: t("cmpNeither") };
  return <>
    <div style={{ display: "flex", gap: 22, padding: "6px 12px", marginBottom: 6, flex: "none", borderRadius: 7, fontSize: 16,
      background: "linear-gradient(112deg,#32493b,#182e42 65%,#214862)" }}>
      <Progress xbox={xbox} viewer={shared ? viewer : undefined} name={t("cmpYou")} color={accents[0]} count={result.mine} points={result.myPoints} result={result} />
      <Progress xbox={xbox} level={level} name={name} color={accents[1]} count={result.theirs} points={result.theirPoints} result={result} />
    </div>
    {/* race && <RacePanel key={race.key+race.peer} viewer={viewer} match={race} /> */}
    <DeckyModalTabs label={t("cmpTitle")} tabs={filters.map(id => ({ id, label: labels[id] + " (" + result.groups[id].length + ")" }))}
      active={filter} onSelect={select} onFocusTab={select} setButton={(k, node) => { if (k === filter && node) active.current = node; }} />
    <style>{`
      [data-ac-comparison-row].gpfocus, [data-ac-comparison-row]:hover {
        box-shadow: inset 0 0 0 2px #c3ebff;
        background: linear-gradient(110deg,#325775,#253e50) !important;
      }
      [data-ac-compare-switch].gpfocus { color: white; background: #35566d; }
    `}</style>
    <div ref={readLocale} style={{ ...columns, paddingBlock: 0, marginBottom: 4, fontSize: 14, flex: "none" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
        {change && <Focusable data-ac-compare-switch="" tabIndex={0} role="button" onClick={change} onActivate={change}
          onOKActionDescription={t(shared ? "acCmpSwitch" : "cmpSwitch")} style={{ cursor: "pointer", padding: "3px 6px", borderRadius: 3 }}>
          {t(shared ? "acCmpSwitch" : "cmpSwitch")} ▾
        </Focusable>}
        {mode && <strong data-ac-compare-mode={mode} style={{ color: "#bfe5ff" }}>
          {t(mode === "hardcore" ? "emulatorToastHardcore" : mode === "softcore" ? "emulatorToastSoftcore" : "qamBoth")}
        </strong>}
      </div>
      <b style={{ textAlign: "center", color: accents[0] }}>{t("cmpYou")}</b>
      <b style={{ ...ellipsis, textAlign: "center", color: accents[1] }}>{name}</b>
    </div>
    <DeckyModalScroll key={filter} kind="achievement-details">
      {rows.length === 0 && <div>{t("qamStateNoAchievementFilter")}</div>}
      {rows.slice(0, limit).map((row, i) => <Achievement key={row.mine.strID} row={row} resolve={resolve} valid={valid} clock={clock}
        more={i === limit - 5 && limit < rows.length ? () => setLimit(n => n + 40) : undefined} />)}
      {rows.length > limit && (continuous
        ? <ComparisonScrollEnd key={limit} onReach={() => setLimit(current => current === limit ? current + 40 : current)} />
        : <DialogButton onClick={() => setLimit(limit + 40)}>{t("qamStatsMore")}</DialogButton>)}
    </DeckyModalScroll>
  </>;
}

export function ComparisonHeading({ game, back }: { game: string; back(): void }) {
  return <div data-ac-compare-heading="">
    <style>{`
      [data-ac-compare-heading] { display:flex; align-items:center; gap:10px; min-width:0; font-size:20px; }
      [data-ac-compare-heading] button { flex:none; display:grid; place-items:center; padding:0;
        width:38px; height:34px; background:#ffffff14; color:inherit; border:0; border-radius:5px; cursor:pointer; }
      [data-ac-compare-heading] button:is(:hover,:focus-visible) { background:#416280; }
      [data-ac-compare-heading] span { flex:1; min-width:0; text-align:right; font-size:15px; color:#b6cadd;
        text-overflow:ellipsis; white-space:nowrap; overflow:hidden; }
      [role=dialog]:has([data-ac-compare-heading]) .DialogFooter { display:none !important; }
      [role=dialog]:has([data-ac-compare-heading]) [data-ac-modal-tablist] button.DialogButton {
        min-height:34px !important; padding-block:4px !important; }
    `}</style>
    <button type="button" aria-label={t("qamGamesBack")} onClick={back}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M20 12H4m7-7-7 7 7 7" />
      </svg>
    </button>
    {t("cmpTitle")}
    <span>{game}</span>
  </div>;
}

export function ComparisonScrollEnd({onReach}:{onReach:()=>void}) {
  const marker = useRef<HTMLDivElement>(null);
  const callback = useRef(onReach);
  callback.current = onReach;
  useEffect(() => {
    const node=marker.current;
    const Observer=node?.ownerDocument.defaultView?.IntersectionObserver;
    if (!node || !Observer) return;
    const observer=new Observer(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) {
        observer.disconnect();
        callback.current();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  },[]);
  return <div ref={marker} aria-hidden="true" style={{height:1}}/>;
}
