import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DropdownItem, Focusable } from "@decky/ui";
import { useEffect, useState, useLayoutEffect, useRef, type ReactNode } from "react";
import { metrics, monthStart, parseGoals, personalProgress, targets, type LedgerRow, type Metric } from "@core/ac-personal-progress";
import { readPersonalProgress } from "./ac-unlock-ledger";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Report = ReturnType<ReturnType<typeof personalProgress>["finish"]>;
const tabs = ["mileRecap", "mileChallenges", "mileRecords", "mileCollections"] as const;
const labels = { unlocks: "achievements", rare: "mileRareCount", games: "mileExplorer" } as const;

function Panel({ title, value, kind, children, open, initial = false }: { open?: (node: HTMLDivElement) => void; initial?: boolean; title: string; value: string; kind: MarkKind; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => initial ? requestDeckySteamGamepadFocusAfterMount(ref.current) : undefined, [initial]);
  const activate = () => { if (ref.current) open?.(ref.current); };
  const reveal = () => {
    const node = ref.current;
    const viewport = node?.closest<HTMLElement>("[data-ac-modal-scroll]");
    if (!node || !viewport) return;
    const card = node.getBoundingClientRect();
    const area = viewport.getBoundingClientRect();
    if (card.bottom > area.bottom - 4) viewport.scrollTop += card.bottom - area.bottom + 4;
    else if (card.top < area.top + 4) viewport.scrollTop -= area.top + 4 - card.top;
  };
  return <Focusable ref={ref} preferredFocus={initial} onGamepadFocus={reveal} onFocus={reveal} tabIndex={0} role={open ? "button" : "group"}
    {...(open ? { onClick: activate, onActivate: activate } : {})} data-ac-personal-card="" noFocusRing {...{ focusable: true }}
    style={{ borderRadius: 10, padding: "10px 14px", margin: "5px 4px 8px", scrollMarginBlock: 6, fontSize: 14, lineHeight: 1.35,
      background: "linear-gradient(110deg, #302653, #192e46)", color: "#f7f6ff", overflowWrap: "anywhere" }}>
    <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
      <MilestoneSymbol kind={kind} size={20} /><strong>{title}</strong>
      <b style={{ marginInlineStart: "auto", color: milestoneSymbols[kind].color, fontVariantNumeric: "tabular-nums" }}>{value}</b>
    </div>
    {children}
  </Focusable>;
}

type Collection = Report["collections"][number];
const names: Record<string, string> = { steam: "Steam", retroachievements: "RetroAchievements", psn: "PSN",
  xenia: "Xenia", shadps4: "shadPS4", rpcs3: "RPCS3", gog: "GOG", "xbox-network": "Xbox Network", xbox: "Xbox Network" };

function CollectionList({ item, viewer }: { item: Collection; viewer: string }) {
  const [limit, setLimit] = useState(30);
  const locale = readNativeSteamLocale();
  if (viewer !== readDeckySteamShortcutViewer()) return null;
  return <DeckyModalScroll kind="achievement-details">
    <style>{cardCss}</style>
    {!item.value && <Panel initial title={t("mileNoEntries")} value={"0 / " + item.levels[0]} kind={item.kind}>
      {t("mileLocalHelp")}
    </Panel>}
    {item.entries.slice(0, limit).map((row, i) => {
      const provider = names[row.provider] ?? row.provider;
      const game = row.game || provider + " #" + row.appId;
      const rare = item.id === "mileCollector" || item.id === "mileDiscover";
      const title = item.id === "mileAcross" ? provider : rare && row.title ? row.title : game;
      return <Panel key={i} initial={!i} title={title} kind={item.kind} value={new Date(row.at).toLocaleDateString(locale)}>
        {[title !== game && game, title !== provider && provider, rare && row.rate &&
          (row.rate / 100).toLocaleString(locale, { style: "percent", maximumFractionDigits: 4 })].filter(Boolean).join(" · ")}
      </Panel>;
    })}
    {limit < item.value && <Panel key={limit} title={t("mileMore")} kind={item.kind} value={limit + " / " + item.value}
      open={() => setLimit(limit + 30)} />}
  </DeckyModalScroll>;
}

const cardCss = "[data-ac-personal-card]:is(.gpfocus,:focus-visible){outline:2px solid white;outline-offset:-2px}";

function PersonalProgress({ viewer }: { viewer: string }) {
  const [tab, select] = useState<typeof tabs[number]>("mileRecap");
  const [report, setReport] = useState<Report>();
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState(() => monthStart(Date.now()));
  const [month, setMonth] = useState(at);
  const key = "ac-personal-goals:v1:" + viewer;
  const [goals, setGoals] = useState(() => parseGoals(readDeckyStorageText(key)));
  const [saveError, setSaveError] = useState(false);
  const first = useRef<HTMLDivElement | null>(null);
  const showing = useRef(false);
  const ready = !!report;
  useLayoutEffect(() => ready ? requestDeckySteamGamepadFocusAfterMount(first.current, 6) : undefined, [ready]);
  function show(item: Collection, node: HTMLDivElement) {
    if (showing.current || viewer !== readDeckySteamShortcutViewer()) return;
    showing.current = true;
    openDeckyStandardModal({ title: t(item.id) + " · " + item.value, closeLabel: t("close"),
      viewportSafe: true, fitSteamContent: true, preserveCompactSession: true, stabilizeCloseFocus: true,
      onClose: () => { showing.current = false; requestDeckySteamGamepadFocusAfterMount(node); },
      renderContent: () => <CollectionList item={item} viewer={viewer} /> });
  }
  const guard = useDeckyCompactDropdownPopupGuard();
  useEffect(() => {
    let active = true;
    const valid = () => active && viewer === readDeckySteamShortcutViewer();
    const update = () => {
      const timeline = personalProgress(Date.now());
      void readPersonalProgress(viewer, timeline.add, valid).then(() => {
        if (valid()) setReport(timeline.finish());
      }).catch(() => { if (valid()) setFailed(true); });
    };
    update();
    const timer = setInterval(() => {
      const next = monthStart(Date.now());
      if (next !== at) { setAt(next); setMonth(next); }
      if (!valid()) setFailed(true);
    }, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [at, viewer]);
  if (failed || viewer !== readDeckySteamShortcutViewer()) return <div role="alert">{t("mileLocalError")}</div>;
  if (!report) return <div role="status">{t("qamStateLoadingAchievements")}</div>;
  const locale = readNativeSteamLocale();
  const number = (n: number) => n.toLocaleString(locale);
  const date = (value: number, day = false) => new Date(value).toLocaleDateString(locale,
    { month: "long", year: "numeric", ...(day ? { day: "numeric" } : {}) });
  const selected = report.history.find(p => p.at === month) ?? report.current;
  const record = (row?: LedgerRow) => row?.rate ? <Panel title={t("activityRarest")} kind="ultra"
    value={new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 4 }).format(row.rate / 100)}>
    {[row.title, row.game, date(row.at, true)].filter(Boolean).join(" · ")}
  </Panel> : null;
  const save = (id: Metric, value: number) => {
    if (viewer !== readDeckySteamShortcutViewer() || !targets[id].some(n => n === value)) return;
    const next = { ...goals, [id]: value };
    const saved = writeDeckyStorageTextPreservingExisting(key, JSON.stringify(next));
    setSaveError(!saved);
    if (saved) setGoals(next);
  };
  return <Focusable flow-children="column" tabIndex={-1} noFocusRing style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
    <style>{cardCss}</style>
    <DeckyModalTabs label={t("milePersonalHub")} tabs={tabs.map(id => ({ id, label: t(id) }))}
      setButton={(id, node) => { if (id === "mileRecap") first.current = node; }} active={tab} onSelect={select} onFocusTab={select} />
    <div style={{ fontSize: 13, lineHeight: 1.3, marginBottom: 6, color: "#c5d6e8" }}>
      {tab === "mileCollections" ? ((!report.best ? t("mileNoLedger") + " " : "") + t("mileTierHelp"))
        : t(tab === "mileChallenges" ? "mileChallengeHelp" : "mileLocalHelp")}
    </div>
    <DeckyModalScroll key={tab} kind="plugin-settings">
      {tab === "mileRecap" && <>
        <DropdownItem label={t("mileRecap")} layout="inline" selectedOption={selected.at} onMenuWillOpen={guard}
          rgOptions={report.history.map(p => ({ data: p.at, label: date(p.at) }))} onChange={({ data }) => setMonth(data)} />
        <Panel kind="personal" title={t("achievements")} value={number(selected.unlocks)}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,minmax(0,1fr))", gap: 8, marginBlock: 10 }}>
            {([[t("mileExplorer"), selected.games], [t("mileDays"), selected.days], [t("mileRareCount"), selected.rare]] as const)
              .map(([label, count]) => <div key={label} style={{ background: "#ffffff12", borderRadius: 7, padding: "8px 12px" }}>
                <b style={{ display: "block", fontSize: 24 }}>{number(count)}</b>{label}
              </div>)}
          </div>
          {!selected.unlocks && t(report.best ? "mileNoMonth" : "mileNoLedger")}
        </Panel>
        {record(selected.rarest)}
      </>}
      {tab === "mileChallenges" && <>
        {saveError && <div role="alert">{t("mileLocalError")}</div>}
        {metrics.map(id => {
          const value = report.current[id], goal = goals[id];
          return <div key={id} style={{ margin: "0 6px 12px" }}>
            <DropdownItem label={t(labels[id])} layout="inline" selectedOption={goal} onMenuWillOpen={guard}
              rgOptions={targets[id].map(data => ({ data, label: data ? number(data) : t("mileOff") }))}
              onChange={({ data }) => save(id, data)} />
            {goal > 0 && <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
              <progress max={goal} value={Math.min(value, goal)} style={{ flex: 1, accentColor: "#88e4cc" }} />
              <b>{number(value)} / {number(goal)} {value >= goal && "✓"}</b>
            </div>}
          </div>;
        })}
      </>}
      {tab === "mileRecords" && (report.best ? <>
        <Panel title={t("mileDayRecord")} value={number(report.day.count)} kind="streak">{date(report.day.at, true)}</Panel>
        <Panel title={t("mileMonthRecord")} value={number(report.best.unlocks)} kind="personal">{date(report.best.at)}</Panel>
        {record(report.rarest)}
      </> : <Panel title={t("mileNone")} value="—" kind="first" />)}
      {tab === "mileCollections" && report.collections.map((item) => { const { id, kind, levels, value } = item; return (
        <Panel key={id} kind={kind} title={t(id)} value={number(value) + "  ›"} open={node => show(item, node)}>
          <div style={{ display: "flex", gap: 6, marginTop: 7 }}>
            {levels.map(level => <span key={level} style={{ flex: 1, textAlign: "center", borderRadius: 5, paddingBlock: 3,
              color: value >= level ? "#141f33" : "#c5d6e8", background: value >= level ? milestoneSymbols[kind].color : "#ffffff15" }}>
              {value >= level && "✓ "}{number(level)}</span>)}
          </div>
        </Panel>); })}
    </DeckyModalScroll>
  </Focusable>;
}

export function openPersonalProgress(viewer: string, onClose: () => void) {
  openDeckyStandardModal({ title: t("milePersonalHub"), closeLabel: t("close"), onClose,
    viewportSafe: true, fitSteamContent: true, preserveCompactSession: true, stabilizeCloseFocus: true,
    renderContent: () => <PersonalProgress viewer={viewer} /> });
}
