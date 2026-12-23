import { useEffect, useState } from "react";
import type { SteamHuntersApp } from "../../providers/steamhunters";
import { steamHuntersRows } from "./decky-steam-hunters-presentation";

export function useSteamHuntersApp(appId: number | undefined, initial?: SteamHuntersApp): SteamHuntersApp | undefined {
  const [loaded, setLoaded] = useState<SteamHuntersApp>();
  const valid = appId !== undefined && Number.isSafeInteger(appId) && appId > 0 && appId < 0x80000000;
  const fromSnapshot = valid && initial?.appId === appId ? initial : undefined;
  useEffect(() => {
    if (!valid || fromSnapshot) return;
    let active = true;
    void import("./decky-app-services").then(services => services.loadDeckySteamHuntersApp(appId))
      .then(app => { if (active) setLoaded(app); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [appId, valid, fromSnapshot]);
  return fromSnapshot ?? (valid && loaded?.appId === appId ? loaded : undefined);
}

export function SteamHuntersSummary({ appId }: { readonly appId: number }): JSX.Element | null {
  const rows = steamHuntersRows(useSteamHuntersApp(appId), true);
  if (!rows.length) return null;
  return <div data-ac-steamhunters-summary="" style={{
    display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 16px", flexShrink: 0,
    padding: "8px 12px", margin: "6px 0", borderRadius: 4, borderLeft: "3px solid #66c0f4",
    background: "linear-gradient(105deg, #19374b, #142433)", fontSize: 14, lineHeight: 1.3,
    fontVariantNumeric: "tabular-nums", color: "#b9d1e2",
  }}>
    <strong style={{ color: "#83d1ff" }}>SteamHunters</strong>
    {rows.map(([label, value]) => <span key={label} style={{ flex: "1 0 auto", whiteSpace: "nowrap" }}>
      {label} <strong style={{ color: "#fff", marginLeft: 4 }}>{value}</strong>
    </span>)}
  </div>;
}
