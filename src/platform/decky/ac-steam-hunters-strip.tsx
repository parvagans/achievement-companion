import { DialogButton, Focusable } from "@decky/ui";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { RA_GAME_STATS_CSS } from "./decky-native-ra-achievement-controls";
import { nativeSteamText as t } from "./native-localization";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";

export type Stats = [string, string][];
type StripProps = {
  game: Stats;
  personal: Stats | null;
  sync: (close: () => void) => ReactNode;
};

// Only whole metrics fit on the first flex line, independent of language, UI
// scale and number length. The details dialog always contains every value.
const style = `
  html body button[data-ac-game-stats].DialogButton {
    display:flex; align-items:center; box-sizing:border-box; width:100%; min-width:0;
    height:auto; min-height:2.25rem; flex:none; margin:6px 0 0 !important; padding:6px 12px !important;
    background:var(--ac-ra-control-panel, linear-gradient(105deg,#19374b,#142433)) !important;
    color:var(--ac-ra-control-text, #e1ebf3) !important;
    box-shadow:inset 3px 0 var(--ac-ra-control-accent,#66c0f4), inset 0 0 0 1px var(--ac-ra-control-edge,transparent) !important; border-radius:4px; gap:1em;
    font-size:14px !important; font-weight:400; line-height:1.4; font-variant-numeric:tabular-nums;
    text-align:start; text-shadow:none;
  }
  [data-ac-game-stats].DialogButton > strong { color:var(--ac-ra-control-accent,#83d1ff); flex:none; }
  [data-ac-game-stats] .ac-hunters-metrics {
    display:flex; flex:1; min-width:0; flex-wrap:wrap; align-content:start;
    gap:4px 1em; block-size:1.4em; overflow:clip; justify-content:space-evenly;
  }
  [data-ac-game-stats] .ac-hunters-metrics > span {
    display:block; line-height:1.4; white-space:nowrap; flex:none;
  }
  [data-ac-game-stats] b { color:var(--ac-ra-control-text,#fff); margin-inline-start:.35em; }
  html body button[data-ac-game-stats].DialogButton:is(.gpfocus,:focus-visible,:hover) {
    background:var(--ac-ra-control-focus-fill,#e4f7ff) !important; color:var(--ac-ra-control-text,var(--ac-ra-control-focus,#152f43)) !important;
    outline:2px solid var(--ac-ra-control-focus,#e4f7ff); outline-offset:-2px;
  }
  [data-ac-game-stats].DialogButton:is(.gpfocus,:focus-visible,:hover) :is(strong,b) { color:inherit; }
`;

const detailStyle = `
  [data-ac-stats-details] { background:var(--ac-ra-control-panel,transparent); color:var(--ac-ra-control-text,#eef7ff); border-radius:6px; padding:6px; }
  [data-ac-stats-details] strong { color:var(--ac-ra-control-accent,#a7deff); padding:0 8px; }
  [data-ac-stats-row] { display:flex; flex-wrap:wrap; align-items:center; min-height:44px; box-sizing:border-box; gap:2px 12px;
    padding:7px 8px; border-top:1px solid color-mix(in srgb,currentColor 14%,transparent);
    border-radius:4px; scroll-margin-block:6px; overflow-wrap:anywhere; }
  [data-ac-stats-row]:first-child { scroll-margin-block-start: 2.5em; }
  [data-ac-stats-details] > section:last-child [data-ac-stats-row]:last-child { scroll-margin-block-end: 18px; }
  [data-ac-stats-row]:is(.gpfocus,:focus-visible) {
    background:var(--ac-ra-control-focus-fill,#264762); outline:2px solid var(--ac-ra-control-focus,#c4ebff); outline-offset:-2px;
  }
`;

function Breakdown({ title, rows, initial }: { title: string; rows: Stats; initial: boolean }) {
  const first = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => initial && first.current ? requestDeckySteamGamepadFocusAfterMount(first.current) : undefined, [initial]);
  if (!rows.length) return null;
  return <section style={{ padding: "4px 2px" }}>
    <strong>{title}</strong>
    <dl style={{ margin: "4px 0 0" }}>
      {rows.map(([label, value], i) => <Focusable key={label} ref={i === 0 ? first : undefined}
        data-ac-stats-row="" role="group" noFocusRing tabIndex={0} preferredFocus={initial && i === 0}
        {...{ focusable: true }} aria-label={label + " " + value}>
        <dt>{label}</dt>
        <dd style={{ margin: "0 0 0 auto", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{value}</dd>
      </Focusable>)}
    </dl>
  </section>;
}

export function GameStatsStrip({ title, section, personalTitle, game, personal, sync, metrics }: Omit<StripProps, "sync"> & {
  title: "SteamHunters" | "RetroAchievements";
  section: string;
  personalTitle: string;
  metrics: Stats;
  sync?: StripProps["sync"];
}) {
  const button = useRef<HTMLDivElement>(null);
  const open = useRef(false);
  if (!game.length && personal !== null && !personal.length) return null;
  function show() {
    if (open.current) return;
    open.current = true;
    try {
      const owner = title === "RetroAchievements"
        ? button.current?.closest("[data-ac-console-achievement-page], [data-ac-game-page-style]") : null;
      const system = owner?.getAttribute("data-ac-console-achievement-page") ?? owner?.getAttribute("data-ac-game-page-style");
      openDeckyStandardModal({
        title, closeLabel: t("close"), viewportSafe: true, fitSteamContent: true,
        renderContent: close => <DeckyModalScroll kind="achievement-details">
          <style>{system ? RA_GAME_STATS_CSS + detailStyle : detailStyle}</style>
          <div data-ac-stats-details="" data-ac-stats-style={system}>
            <Breakdown title={section} rows={game} initial />
            {personal === null ? sync?.(close) : <Breakdown title={personalTitle} rows={personal} initial={!game.length} />}
          </div>
        </DeckyModalScroll>,
        onClose: () => {
          open.current = false;
          if (button.current?.isConnected) requestDeckySteamGamepadFocusAfterMount(button.current);
        },
      });
    } catch (error) { open.current = false; throw error; }
  }
  return <>
    <style>{title === "RetroAchievements" ? RA_GAME_STATS_CSS + style : style}</style>
    <DialogButton data-ac-game-stats="" {...(title === "SteamHunters"
      ? { "data-ac-steamhunters-summary": "", "data-ac-hunters-strip": "" }
      : { "data-ac-ra-strip": "" })} ref={button}
      onClick={show} onOKActionDescription={t("details")} aria-label={title + " · " + t("details")}>
      <strong>{title}</strong>
      <span className="ac-hunters-metrics">
        {personal === null && <span>{t("shSyncAccount")}</span>}
        {metrics.map(([label, value]) => <span key={label}>{label}<b>{value}</b></span>)}
      </span>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none" }}>
        <path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </DialogButton>
  </>;
}

export function SteamHuntersStrip({ game, personal, sync }: StripProps) {
  const metrics = [...game, ...(personal ?? [])];
  const priority = [t("shMedian100"), t("shTimeLeft"), t("points"), t("shFastest100"), t("shRarestEarned")];
  const rank = (name: string) => {
    const index = priority.indexOf(name);
    return index === -1 ? priority.length : index;
  };
  metrics.sort(([a], [b]) => rank(a) - rank(b));
  return <GameStatsStrip title="SteamHunters" section={t("librarySteamHunters")} personalTitle={t("libraryHuntersPersonal")}
    game={game} personal={personal} sync={sync} metrics={metrics} />;
}
