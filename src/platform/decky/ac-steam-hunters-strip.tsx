import { DialogButton } from "@decky/ui";
import { useRef, type ReactNode } from "react";
import { nativeSteamText as t } from "./native-localization";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";

type Stats = [string, string][];
type StripProps = {
  game: Stats;
  personal: Stats | null;
  sync: (close: () => void) => ReactNode;
};

// Only whole metrics fit on the first flex line, independent of language, UI
// scale and number length. The details dialog always contains every value.
const style = `
  html body button[data-ac-hunters-strip].DialogButton {
    display:flex; align-items:center; box-sizing:border-box; width:100%; min-width:0;
    height:auto; min-height:2.25rem; flex:none; margin:6px 0 0 !important; padding:6px 12px !important;
    background:linear-gradient(105deg,#19374b,#142433) !important; color:#c8dfef !important;
    box-shadow:inset 3px 0 #66c0f4 !important; border-radius:4px; gap:1em;
    font-size:14px !important; font-weight:400; line-height:1.4; font-variant-numeric:tabular-nums;
    text-align:start; text-shadow:none;
  }
  [data-ac-hunters-strip].DialogButton > strong { color:#83d1ff; flex:none; }
  [data-ac-hunters-strip] .ac-hunters-metrics {
    display:flex; flex:1; min-width:0; flex-wrap:wrap; align-content:start;
    gap:4px 1em; block-size:1.4em; overflow:clip; justify-content:space-evenly;
  }
  [data-ac-hunters-strip] .ac-hunters-metrics > span {
    display:block; line-height:1.4; white-space:nowrap; flex:none;
  }
  [data-ac-hunters-strip] b { color:#fff; margin-inline-start:.35em; }
  html body button[data-ac-hunters-strip].DialogButton:is(.gpfocus,:focus-visible,:hover) {
    background:#e4f7ff !important; color:#152f43 !important;
  }
  [data-ac-hunters-strip].DialogButton:is(.gpfocus,:focus-visible,:hover) :is(strong,b) { color:#081c2c; }
`;

function Breakdown({ title, rows }: { title: string; rows: Stats }) {
  if (!rows.length) return null;
  return <section style={{ padding: "4px 2px 10px" }}>
    <strong style={{ color: "#a7deff" }}>{title}</strong>
    <dl style={{ margin: "4px 0 0" }}>
      {rows.map(([label, value]) => <div key={label} style={{ display: "flex", flexWrap: "wrap",
        alignItems: "baseline", gap: "2px 12px", padding: "5px 8px", borderTop: "1px solid #ffffff20" }}>
        <dt>{label}</dt>
        <dd style={{ margin: "0 0 0 auto", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{value}</dd>
      </div>)}
    </dl>
  </section>;
}

export function SteamHuntersStrip({ game, personal, sync }: StripProps) {
  const button = useRef<HTMLDivElement>(null);
  const open = useRef(false);
  if (!game.length && personal !== null && !personal.length) return null;
  function show() {
    if (open.current) return;
    open.current = true;
    try {
      openDeckyStandardModal({
        title: "SteamHunters", closeLabel: t("close"), viewportSafe: true, fitSteamContent: true,
        renderContent: close => <DeckyModalScroll kind="achievement-details">
          <Breakdown title={t("librarySteamHunters")} rows={game} />
          {personal === null ? sync(close) : <Breakdown title={t("libraryHuntersPersonal")} rows={personal} />}
        </DeckyModalScroll>,
        onClose: () => {
          open.current = false;
          if (button.current?.isConnected) requestDeckySteamGamepadFocusAfterMount(button.current);
        },
      });
    } catch (error) { open.current = false; throw error; }
  }
  const metrics = [...game, ...(personal ?? [])];
  const priority = [t("shMedian100"), t("shTimeLeft"), t("points"), t("shFastest100"), t("shRarestEarned")];
  const rank = (name: string) => {
    const index = priority.indexOf(name);
    return index === -1 ? priority.length : index;
  };
  metrics.sort(([a], [b]) => rank(a) - rank(b));
  return <>
    <style>{style}</style>
    <DialogButton data-ac-steamhunters-summary="" data-ac-hunters-strip="" ref={button}
      onClick={show} onOKActionDescription={t("details")} aria-label={"SteamHunters · " + t("details")}>
      <strong>SteamHunters</strong>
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
