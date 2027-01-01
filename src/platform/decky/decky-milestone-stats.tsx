import { dayBounds, readUnlockDays } from "./ac-unlock-ledger";
import { Navigation } from "@decky/ui";
import { openNativeSteamAchievements } from "./decky-native-achievement-jump";
import { markMilestonesRead, milestoneKey, unreadMilestones } from "./decky-milestones";
import { loadDeckyXeniaNativeProjection } from "./providers/xenia/native-projection";
import { loadDeckyRpcs3NativeProjection } from "./providers/rpcs3/native-projection";
import { loadDeckyShadPs4NativeProjection } from "./providers/shadps4/native-projection";
import { nextMilestone } from "./ac-completion-progress";
import { Focusable } from "@decky/ui";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { steamMilestoneArt, type GameMilestoneEntry } from "./decky-steam-game-milestones";
import { lazy, Suspense, type CSSProperties, useLayoutEffect, useState, useRef, useSyncExternalStore } from "react";
import { milestoneEnabled, currentStreak, milestoneRevision, milestoneWeek, readMilestones, subscribeMilestones,
  type MilestoneState } from "./decky-milestones";
import { lifetimeMilestoneStats } from "@core/ac-milestone-model";
import { markKind, milestoneSymbols, milestoneTitle, type MarkKind } from "./decky-milestone-labels";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, nativeSteamPlural, nativeSteamTrophyGrade, readNativeSteamLocale } from "./native-localization";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { historyCss, medalCss } from "./ac-milestone-styles";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { AcCommunity } from "./ac-community";
import { communityLabels } from "./ac-community-labels";
import { useCommunityViewer } from "./ac-community-access";

function medalPlate(kind: MarkKind, rate?: number, count?: number) {
  const locale = readNativeSteamLocale();
  if (kind === "completed") return new Intl.NumberFormat(locale, { style: "percent" }).format(1);
  if ((kind === "rare" || kind === "ultra") && rate && rate > 0 && rate <= 100) {
    const digits = rate < 1 ? 2 : 1;
    const format = new Intl.NumberFormat(locale, {
      style: "percent", minimumFractionDigits: digits, maximumFractionDigits: digits,
    });
    return rate < .01 ? "<" + format.format(.0001) : format.format(rate / 100);
  }
  if (kind === "personal" && count) return count.toLocaleString(locale);
  if (kind === "streak" && count && count > 1) return "\u00d7" + count.toLocaleString(locale);
  return undefined;
}

export function Mark({ kind, art, size = 44, game = false, rate, count }: {
  game?: boolean; kind: MarkKind; art?: string | undefined; size?: number;
  rate?: number | undefined; count?: number;
}) {
  const [failed, setFailed] = useState<string>();
  // Only game summaries have provider-validated live art. Keep the saved-history allowlist.
  const source = game ? art : steamMilestoneArt(art);
  const image = source && source !== failed ? source : undefined;
  const plate = size >= 52 ? medalPlate(kind, rate, count) : undefined;
  const badge = Math.max(18, 2 * Math.round(size * .2));
  const style = { "--mk": milestoneSymbols[kind].color, "--ms": size + "px" } as CSSProperties;
  return <span aria-hidden="true" className="ac-medal" style={style} data-kind={kind}
    data-art={image ? "" : undefined} data-plate={plate ? "" : undefined} data-small={size < 40 ? "" : undefined}>
    {kind === "ultra" && <svg className="ac-medal__rays" viewBox="-64 -64 128 128">
      {(plate ? [0, 180, 240, 300] : [0, 60, 120, 180, 240, 300]).map(angle =>
        <line key={angle} x1={49} x2={60} y1={0} y2={0} transform={"rotate(" + angle + ")"} />)}
    </svg>}
    <span className="ac-medal__rim"><span className="ac-medal__face">
      {image ? <img src={image} alt="" onError={() => setFailed(image)} />
        : <MilestoneSymbol kind={kind} size={Math.round(size * .58)} />}
    </span></span>
    {image && size >= 30 && <span className="ac-medal__badge" style={{ width: badge, height: badge }}>
      <MilestoneSymbol kind={kind} size={badge - 6} />
    </span>}
    {plate && <span className="ac-medal__plate">{plate}</span>}
  </span>;
}

export function MilestoneGate({ children, community }: { children: React.ReactNode; community?: boolean }) {
  const enabled = useSyncExternalStore(subscribeMilestones, milestoneEnabled, milestoneEnabled);
  return enabled || community ? <>{children}</> : null;
}

export function MilestoneCard({ state, compact = false, interactive = false }: { state: MilestoneState; compact?: boolean; interactive?: boolean }) {
  const now = new Date();
  const week = milestoneWeek(+now);
  const run = currentStreak(state, +now);
  const done = state.week === week;
  const count = state.weekly?.week === week ? state.weekly.unlocks : 0;
  const locale = readNativeSteamLocale();
  const need = 5 - Math.min(count, 5);
  const form = nativeSteamPlural(need, locale);
  const nudge = run > 0
    ? form === "one" ? "mileKeepOne" : form === "few" ? "mileKeepFew" : "mileKeepMany"
    : form === "one" ? "mileStartOne" : form === "few" ? "mileStartFew" : "mileStartMany";
  const { goal, share, remaining } = nextMilestone(state.tracked);
  const weekStart = now.getDate() - (now.getDay() + 6) % 7;
  const offset = Math.min(3, Math.max(0, run - Number(done)));
  // All supported translations separate the number with a middle dot.
  const label = (key: "mileWeeks" | "mileBest" | "mileTracked") => t(key, { count: 0 }).split(" · ")[0];
  if (compact) return <div className="ac-mile" style={{ padding: "10px 14px" }}>
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <MilestoneSymbol kind="streak" size={22} />
      <strong style={{ fontSize: 15 }}>{t("mileWeeks", { count: run })}</strong>
      <b style={{ marginInlineStart: "auto", color: "#bdf2ff" }}>{done ? t("mileGoalMet") : t("mileProgress", { count })}</b>
    </div>
    <div style={{ marginBlock: 5 }}>{t(done ? "mileDone" : "mileGoal")}</div>
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <span>{t(remaining === 1 ? "mileNextLast" : "mileNextValue", { goal, count: remaining })}</span>
      {interactive && <strong style={{ marginInlineStart: "auto", color: "#bdf2ff" }}>{t("milePersonalHub")} ›</strong>}
    </div>
  </div>;
  return <div className="ac-mile">
    <style>{medalCss + historyCss}</style>
    <div className="ac-mile__head">
      <Mark kind="streak" size={72} />
      <div className="ac-mile__headcopy">
        <b className="ac-mile__title">{t("mileStreak")}</b>
        <div className="ac-mile__run"><strong>{run.toLocaleString(locale)}</strong><span>{label("mileWeeks")}</span></div>
      </div>
    </div>
    <ol className="ac-mile__weeks">
      {[0, 1, 2, 3].map(index => {
        const date = new Date(now.getFullYear(), now.getMonth(), weekStart + (index - offset) * 7);
        const filled = index < offset + Number(done);
        return <li key={index} data-current={index === offset ? "" : undefined} data-filled={filled ? "" : undefined}>
          <span className="ac-mile__node" aria-hidden="true">{filled && <svg width="16" height="16" viewBox="0 0 16 16">
            <path d="M3 8l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.5" />
          </svg>}</span>
          {date.toLocaleDateString(undefined, { day: "numeric", month: "numeric" })}
        </li>;
      })}
    </ol>
    <div className="ac-mile__goal">
      {!done && <>
        <strong className="ac-mile__count">{need > 0 ? t(nudge, { count: need }) : t("mileProgress", { count: 5 })}</strong>
        {need > 0 && <span>{t("mileProgress", { count })}</span>}
        <div className="ac-mile__slots" aria-hidden="true">{[0, 1, 2, 3, 4].map(i =>
          <span key={i} data-filled={i < count ? "" : undefined}>
            {i < count && <MilestoneSymbol kind="streak" size={19} color="#1d1b3c" />}
          </span>)}</div>
      </>}
      <span>{t(done ? "mileDone" : "mileGoal")}</span>
    </div>
    <div className="ac-mile__next">
      <strong><MilestoneSymbol kind="personal" size={20} color="#ffab91" />{t("mileNext")}</strong>
      <span>{t(remaining === 1 ? "mileNextLast" : "mileNextValue", { goal, count: remaining })}</span>
      <div aria-hidden="true"><div style={{ width: String(share * 100) + "%" }} /></div>
    </div>
    <dl className="ac-mile__foot">
      <div><dt>{label("mileBest")}</dt><dd>{state.record.toLocaleString(locale)}</dd></div>
      <div><dt>{label("mileTracked")}</dt><dd>{state.tracked.toLocaleString(locale)}</dd></div>
    </dl>
  </div>;
}

export function MilestoneDetail({ row, game, dayCount }: { row: GameMilestoneEntry; game: boolean; dayCount?: number | undefined }) {
  const locale = readNativeSteamLocale();
  const trophy = ["psn", "rpcs3", "shadps4"].includes(row.provider);
  const rare = row.kind === "rare" || row.kind === "ultra";
  const rate = row.rate && row.rate > 0 && row.rate <= 100 ? row.rate : undefined;
  const facts: string[] = [];
  if (!game && row.ordinal) facts.push(t("mileUnlockNumber", { count: row.ordinal.toLocaleString(locale) }));
  if (dayCount && dayCount > 1) facts.push(t("mileSameDay", { count: dayCount.toLocaleString(locale) }));
  if (game && row.order && row.total) facts.push(t("achievementProgress", { earned: row.order, total: row.total }));
  if (game && row.grade) facts.push(nativeSteamTrophyGrade(row.grade));
  if (game && row.gamerscore !== undefined) facts.push(row.gamerscore.toLocaleString(locale) + " G");
  if (game && rare && row.rarest) facts.push(t("activityRarest"));
  if (rate !== undefined) {
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 3 });
    facts.push(t("milePlayerRate", { rate: rate < .001 ? "<" + percent.format(.00001) : percent.format(rate / 100) }));
  }
  let reason: string | undefined;
  if (row.completed) {
    const minutes = game && row.elapsedMs ? Math.floor(row.elapsedMs / 60000) : 0;
    const time = [
      minutes >= 1440 && t("durationDays", { count: Math.floor(minutes / 1440) }),
      minutes % 1440 >= 60 && t("durationHours", { count: Math.floor(minutes / 60) % 24 }),
      minutes < 1440 && minutes % 60 > 0 && t("durationMinutes", { count: minutes % 60 }),
    ].filter(Boolean).join(" ");
    reason = time ? t("mileFinishTime", { time }) : t("mileFinalHelp");
  } else if (row.kind === "streak") reason = t(rate && rate < 10 ? "mileStreakRare" : "mileStreakFive");
  else if (row.kind === "personal") reason = t("milePersonalReason");
  else if (rare && !rate) reason = t(row.kind === "ultra" ? "mileUltraHelp" : "mileRareHelp");
  else if (row.kind === "first" && (!game || !row.description)) reason = t("mileFirstReason");

  return <div className="ac-milerow__body">
    <div className="ac-milerow__head">
      <b className="ac-milerow__kind">{milestoneTitle(row, undefined, trophy)}</b>
      <time>{new Date(row.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time>
    </div>
    <div className="ac-milerow__title">{row.title}</div>
    {!game && <div className="ac-milerow__soft">{row.game || row.provider}</div>}
    {game && row.description && <div style={{ marginTop: 3 }}>{row.description}</div>}
    {reason && <div style={{ marginTop: 3 }}>{reason}</div>}
    {facts.length > 0 && <div className="ac-milerow__facts">
      {facts.map(fact => <span key={fact}>{fact}</span>)}
    </div>}
  </div>;
}

// Resolve local artwork only while viewing history. Never load paths or URLs from a backup.
function useLocalMilestoneArt(state: MilestoneState, game: boolean) {
  const [images, setImages] = useState(new Map<object, string>());
  useLayoutEffect(() => {
    if (game) return;
    const viewer = readDeckySteamShortcutViewer();
    if (!viewer) return;
    const store = (globalThis as { appStore?: { GetAppOverviewByAppID(id: number): { display_name?: string } | undefined } }).appStore;
    if (!store) return;
    let cancelled = false;
    const load = async () => {
      const visited = new Set<string>();
      for (const key of state.seen) {
        const [provider, id] = key.split(":");
        if (!id || !provider || !["xenia", "rpcs3", "shadps4"].includes(provider) || visited.has(id)) continue;
        visited.add(id);
        const title = store.GetAppOverviewByAppID(Number(id))?.display_name;
        const missing = state.recent.filter(row => row.provider === provider && !row.art && row.game === title);
        if (!missing.length) continue;
        const projection = await (provider === "xenia" ? loadDeckyXeniaNativeProjection(Number(id), viewer)
          : provider === "rpcs3" ? loadDeckyRpcs3NativeProjection(Number(id), viewer)
          : loadDeckyShadPs4NativeProjection(Number(id), viewer));
        if (cancelled || viewer !== readDeckySteamShortcutViewer()) return;
        if (!projection || typeof projection !== "object" || !("model" in projection)) continue;
        for (const row of missing) {
          const match = projection.model.vecHighlight.find(a => a.strName === row.title && a.rtUnlocked * 1000 === row.at);
          if (match?.strImage) setImages(prev => new Map(prev).set(row, match.strImage));
        }
      }
    };
    void load().catch(() => undefined);
    return () => { cancelled = true; };
  }, [state, game]);
  return images;
}

function milestoneTarget(row: GameMilestoneEntry, seen?: readonly string[]) {
  const { appId, targetId } = row;
  const store = (globalThis as { appStore?: { GetAppOverviewByAppID(id: number): {
    appid: number; BIsShortcut?(): boolean; installed?: boolean; display_name?: string;
  } | undefined } }).appStore;
  // Legacy cards predate target IDs. Never infer an individual unlock from list order.
  if (!appId && seen && row.game) {
    const candidates = new Set<number>();
    for (const key of seen) {
      if (key.startsWith(row.provider + ":")) candidates.add(Number(key.split(":", 2)[1]));
    }
    const matches = [...candidates].filter(id => {
      if (!Number.isSafeInteger(id) || id <= 0 || id > 0xffffffff) return false;
      const app = store?.GetAppOverviewByAppID?.(id);
      return app?.appid === id && app.display_name === row.game &&
        (row.provider === "steam" ? !app.BIsShortcut?.() && app.installed !== false : app.BIsShortcut?.());
    });
    if (matches.length === 1) return { appId: matches[0]!, targetId: undefined };
    return;
  }
  if (!appId || !targetId || (row.provider === "xenia" && !/^xenia:[0-9A-F]{8}:\d+$/u.test(targetId))) return;
  const app = store?.GetAppOverviewByAppID?.(appId);
  if (!app || app.appid !== appId || !app.display_name) return;
  if (row.provider === "steam" ? app.BIsShortcut?.() || app.installed === false : !app.BIsShortcut?.()) return;
  return { appId, targetId };
}

const milestoneDialogStyles = `
  /* Steam bounds the overlay between its own top and bottom bars. */
  .DialogContent:has(> .DialogContent_InnerWidth > [role=dialog] > .DialogHeader [data-ac-milestone-heading]) {
    box-sizing: border-box;
    width: min(94%, 62rem);
    height: min(100%, 56rem);
    min-width: 0;
    margin-inline: auto;
    padding: clamp(10px, 2.2vh, 22px) clamp(14px, 2.1vw, 28px);
  }
  [role=dialog] > .DialogHeader:has([data-ac-milestone-heading]) { margin-block: 0 8px; }
  [role=dialog]:has(> .DialogHeader [data-ac-milestone-heading]) > .DialogBody > .DialogFooter {
    display: none !important;
  }
  [data-ac-milestone-heading] {
    display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0;
    container: ac-milestone-header / inline-size;
    font-size: clamp(18px, 2.35vw, 22px); line-height: 1.15;
  }
  [data-ac-milestone-heading] > span {
    flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between;
    flex-wrap: wrap; gap: 6px 12px;
  }
  [data-ac-milestone-heading] button {
    display: grid; place-items: center; flex: none; width: 36px; height: 36px;
    color: #e6edf7; background: #ffffff12; border: 0; border-radius: 7px; padding: 0; cursor: pointer;
  }
  [data-ac-milestone-heading] button:is(:hover, :focus-visible) { background: #416280; }
  [data-ac-lifetime-totals] {
    display: flex; flex-wrap: wrap; gap: 4px 6px; min-width: 0;
    font-variant-numeric: tabular-nums; white-space: normal;
  }
  [data-ac-lifetime-totals] > span {
    display: flex; gap: 5px; align-items: center; padding: 5px 8px; border-radius: 6px;
    background: color-mix(in srgb, var(--ac-stat) 9%, transparent);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ac-stat) 21%, transparent);
  }
  [data-ac-lifetime-totals] b { font-size: 16px; color: white; }
  [data-ac-lifetime-totals] small { font-size: 13px; font-weight: 500; color: #d4e0ec; }
  @container ac-milestone-header (max-width: 740px) {
    [data-ac-milestone-heading] > span { font-size: 17px; gap: 4px 8px; }
    [data-ac-lifetime-totals] { gap: 4px; flex-wrap: nowrap; }
    [data-ac-lifetime-totals] > span { padding: 3px 4px; gap: 3px; }
    [data-ac-lifetime-totals] svg { width: 14px; height: 14px; flex: none; }
    [data-ac-lifetime-totals] b { font-size: 14px; white-space: nowrap; }
    [data-ac-lifetime-totals] small { font-size: 11px; }
  }
  @container ac-milestone-header (min-width: 600px) and (max-width: 740px) {
    [data-ac-milestone-heading] > span { flex-wrap: nowrap; }
    [data-ac-milestone-heading] > span > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    [data-ac-lifetime-totals] { flex: none; }
  }
  @container ac-milestone-header (max-width: 445px) {
    [data-ac-lifetime-totals] { flex-wrap: wrap; }
  }
`;

function LifetimeTotals({ state }: { state: MilestoneState }) {
  const locale = readNativeSteamLocale();
  const stats = lifetimeMilestoneStats(state);
  const totals = [
    ["personal", stats.unlocks, t("mileTracked", { count: state.tracked })],
    ["completed", stats.completions, t("mileCompletedGames", { count: state.finished.length })],
    ["streak", stats.streak, t("mileBest", { count: state.record })],
  ] as const;
  return <span data-ac-lifetime-totals="">
    {totals.map(([kind, count, label]) => {
      const color = milestoneSymbols[kind].color;
      return <span key={kind} aria-label={label} title={label} style={{ "--ac-stat": color } as CSSProperties}>
        <MilestoneSymbol kind={kind} size={16} color={color} />
        <b>{count.toLocaleString(locale)}</b>
        <small>{t(kind === "personal" ? "mileUnlockLabel" : kind === "completed" ? "mileFinishLabel" : "mileRecordLabel")}</small>
      </span>;
    })}
  </span>;
}

export function MilestoneHeading({ title, state, close }: {
  title: string; state: MilestoneState | undefined; close: () => void;
}) {
  return <span data-ac-milestone-heading="">
    <style>{milestoneDialogStyles}</style>
    <span><span>{title}</span>{state && <LifetimeTotals state={state} />}</span>
    <button type="button" aria-label={t("close")} title={t("close")} onClick={close}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
    </button>
  </span>;
}

const LocalProgress = lazy(async () => ({ default: (await import("./ac-personal-progress-view")).PersonalProgress }));

async function loadPersonalProgress() {
  return (await import("./ac-personal-progress-view")).openPersonalProgress;
}

export function MilestoneHistory({ state, game = false, viewer, close, unread = [], autoFocus = true, onPersonal }: {
  state: MilestoneState; game?: boolean; viewer?: string | undefined; close?: () => void; unread?: string[];
  autoFocus?: boolean; onPersonal?: (() => void) | undefined;
}) {
  const first = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => autoFocus ? requestDeckySteamGamepadFocusAfterMount(first.current) : undefined, [autoFocus]);
  const rows = state.recent;
  const [days, setDays] = useState(new Map<number, number>());
  useLayoutEffect(() => {
    if (!viewer) return;
    let active = true;
    void readUnlockDays(viewer, rows.map(row => row.at)).then(result => {
      if (active && readDeckySteamShortcutViewer() === viewer) setDays(result);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [viewer, rows]);
  useLayoutEffect(() => {
    if (viewer && !game && readDeckySteamShortcutViewer() === viewer) markMilestonesRead(viewer, rows);
  }, [viewer, game, rows]);
  const opening = useRef(false);
  const actions = (row: GameMilestoneEntry) => {
    if (!viewer || !close || !milestoneTarget(row, state.seen)) return { role: "group" as const };
    const open = () => {
      const target = milestoneTarget(row, state.seen);
      if (opening.current || !target || viewer !== readDeckySteamShortcutViewer()) return;
      opening.current = true;
      const owner = first.current?.ownerDocument ?? document;
      close();
      // Steam restores its previous side menu as the modal unmounts. Let
      // that focus handoff finish before dismissing the menu and routing.
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (viewer !== readDeckySteamShortcutViewer()) return;
        Navigation.CloseSideMenus();
        openNativeSteamAchievements({ ...target, document: owner, surface: "your-stuff", originKey: target.targetId });
      }));
    };
    return { role: "button" as const, onOKActionDescription: t("viewAchievements"), onActivate: open, onClick: open };
  };
  const localArt = useLocalMilestoneArt(state, game);
  const viewport = useRef<HTMLElement | null>(null);
  const openProgress = () => {
    if (onPersonal) { onPersonal(); return; }
    if (!viewer || opening.current || viewer !== readDeckySteamShortcutViewer()) return;
    opening.current = true;
    const restore = () => {
      opening.current = false;
      requestDeckySteamGamepadFocusAfterMount(first.current);
    };
    void loadPersonalProgress().then(open => {
      if (!first.current || viewer !== readDeckySteamShortcutViewer()) { opening.current = false; return; }
      open(viewer, restore);
    }).catch(restore);
  };
  const top = () => { if (viewport.current) viewport.current.scrollTop = 0; };
  return <DeckyModalScroll kind="achievement-details" viewportRef={viewport}>
    <style>{medalCss + historyCss + `
      [data-ac-mile-row] { border-radius: 10px; margin: 4px; scroll-margin-block: 6px; }
      [data-ac-mile-row][data-ac-new] { box-shadow: inset 4px 0 #83e3ff; }
      [data-ac-mile-row][role=button] { cursor: pointer; }
      [data-ac-mile-row]:is(.gpfocus,:focus-visible) { outline: 2px solid #fff; outline-offset: 1px; }
    `}</style>
    {game && !rows.length && <Focusable ref={first} preferredFocus noFocusRing tabIndex={0} role="group"
      data-ac-mile-row="" {...{ focusable: true }} style={{ padding: 12 }}>{t("mileNone")}</Focusable>}
    {!game && <Focusable ref={first} preferredFocus noFocusRing tabIndex={0} role={viewer ? "button" : "group"} data-ac-mile-row=""
      onGamepadFocus={top} onFocus={top}
      {...(viewer ? { onActivate: openProgress, onClick: openProgress, onOKActionDescription: t("milePersonalHub") } : {})}
      {...{ focusable: true }} aria-label={t("mileStreak")}>
      <MilestoneCard state={state} compact interactive={!!viewer} />
      {!rows.length && <div style={{ padding: 10, fontSize: 14 }}>{t("mileEmpty")}</div>}
    </Focusable>}
    {!game && rows.length > 0 && <h3>{t("mileRecent")}</h3>}
    {rows.map((row, i) => <Focusable key={i} ref={game && !i ? first : undefined} preferredFocus={game && !i}
      tabIndex={0} {...actions(row)} noFocusRing data-ac-mile-row="" {...{ focusable: true }}
      data-ac-new={unread.length && unread.includes(milestoneKey(row)) ? "" : undefined}
      className="ac-milerow" style={{ "--mk": milestoneSymbols[markKind(row)].color, marginBottom: 8 } as CSSProperties}>
      <Mark kind={markKind(row)} art={localArt.get(row) ?? row.art} size={64} rate={row.rate} count={row.count} game={game || localArt.has(row)} />
      <MilestoneDetail row={row} game={game} dayCount={days.get(dayBounds(row.at)[0])} />
    </Focusable>)}
  </DeckyModalScroll>;
}

export function openMilestoneHistory(sample?: MilestoneState, onClose?: () => void, gameTitle?: string, communityViewer?: string) {
  const viewer = sample && !gameTitle ? undefined : readDeckySteamShortcutViewer();
  const member = !sample && !gameTitle && viewer === communityViewer ? viewer : undefined;
  const title = member ? communityLabels[readNativeSteamLocale()].modalTitle : t("mileHistory");
  const state = sample ?? readMilestones(viewer);
  const unread = sample ? [] : unreadMilestones(viewer, state);
  let navigating = false;
  openDeckyStandardModal({
    ...(!sample && !gameTitle ? { closeInHeader: true, renderTitle: close => <MilestoneHeading title={title}
      state={!member || milestoneEnabled() ? state : undefined} close={close} /> } : {}),
    title: gameTitle ?? (sample ? t("milePreview", { name: t("milestones") }) : title), closeLabel: t("close"),
    viewportSafe: true, fitSteamContent: true, preserveCompactSession: true, stabilizeCloseFocus: true,
    // Returning focus to the opener reopens Quick Access over My Achievements.
    onClose: () => { if (!navigating) onClose?.(); },
    renderContent: close => {
      const history = (autoFocus = true, onPersonal?: () => void) => <MilestoneHistory state={state} game={!!gameTitle} viewer={viewer}
        close={() => { navigating = true; close(); }} unread={unread} autoFocus={autoFocus} onPersonal={onPersonal} />;
      if (member) return <AcCommunity viewer={member} close={close} history={milestoneEnabled() ? history : undefined} />;
      if (!sample && !gameTitle && viewer) return <AcCommunity viewer={viewer} close={close} history={history}
        personal={tab => <Suspense fallback={<div role="status">{t("qamStateLoadingAchievements")}</div>}><LocalProgress viewer={viewer} tab={tab} /></Suspense>} />;
      return history();
    },
  });
}

export function DeckyMilestoneStats({ targetProps, onCancel }: {
  targetProps: DeckyCompactUpNextFocusTargetProps; onCancel: () => void;
}) {
  useSyncExternalStore(subscribeMilestones, milestoneRevision);
  const viewer = readDeckySteamShortcutViewer();
  const member = useCommunityViewer(viewer);
  if (!milestoneEnabled()) return null;
  const state = readMilestones(viewer);
  const unread = unreadMilestones(viewer, state).length;
  const title = member ? communityLabels[readNativeSteamLocale()].title : t("mileHistory");
  const historyLabel = title + (unread ? " (" + unread + ")" : "");
  const focus = (element: HTMLElement) => {
    targetProps.onFocused(element);
    // Home exposes the top of the card. Keep its bottom and the history action together.
    element.parentElement?.scrollIntoView({ block: "end", inline: "nearest" });
  };
  const open = (element: HTMLElement) => {
    targetProps.onActivated(element);
    openMilestoneHistory(undefined, () => requestDeckySteamGamepadFocusAfterMount(element), undefined, member);
  };
  return <section>
    <style>{`
      [data-ac-mile-open] {
        display: flex; justify-content: space-between; align-items: center; cursor: pointer;
        margin-top: 6px; padding: 9px 12px; min-height: 44px; box-sizing: border-box;
        border-radius: 10px; font-size: 14px; font-weight: 650; color: #fff; background: #493375;
      }
      [data-ac-mile-open]:is(.gpfocus,:focus-visible) { color: #162631; background: white; }
    `}</style>
    <MilestoneCard state={state} />
    <Focusable role="button" aria-label={historyLabel} tabIndex={0} noFocusRing data-ac-mile-open=""
      {...{ focusable: true }} ref={targetProps.elementRef} preferredFocus={targetProps.preferredFocus}
      onFocus={event => focus(event.currentTarget)}
      onGamepadFocus={event => focus(event.currentTarget as HTMLElement)}
      onClick={event => open(event.currentTarget)} onActivate={event => open(event.currentTarget as HTMLElement)}
      onCancel={onCancel} onOKActionDescription={title}>
      {historyLabel} <DeckyQamDesignIcon name="chevron-right" size="sm" />
    </Focusable>
  </section>;
}
