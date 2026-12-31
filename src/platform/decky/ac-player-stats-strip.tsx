import type { CSSProperties } from "react";
import type { AcPlayerStats } from "./ac-cloud-profile";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { milestoneSymbols } from "./decky-milestone-labels";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

const metrics = [
  ["unlocks", "personal", "mileUnlockLabel"],
  ["completions", "completed", "mileFinishLabel"],
  ["streak", "streak", "mileRecordLabel"],
] as const;

const stripStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
  gap: 5,
  width: "100%",
  minWidth: 0,
  fontVariantNumeric: "tabular-nums",
} as const satisfies CSSProperties;

const cardStyle = {
  display: "grid",
  alignContent: "start",
  justifyItems: "center",
  gap: 4,
  boxSizing: "border-box",
  padding: "6px 4px",
  borderRadius: 6,
  textAlign: "center",
  minWidth: 0,
  overflowWrap: "anywhere",
  whiteSpace: "normal",
} as const satisfies CSSProperties;

export function AcPlayerStatsStrip({ stats }: { stats: AcPlayerStats | undefined }) {
  if (!stats) return null;
  const number = new Intl.NumberFormat(readNativeSteamLocale());
  return <div data-ac-player-stats="" style={stripStyle}>
    {metrics.map(([key, symbol, message]) => {
      const label = t(message);
      const count = number.format(stats[key]);
      const color = milestoneSymbols[symbol].color;
      return <div key={key} data-ac-player-stat={key} title={count + " · " + label}
        style={{
          ...cardStyle,
          background: `color-mix(in srgb, ${color} 12%, transparent)`,
          boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${color} 24%, transparent)`,
        }}>
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", alignItems: "center", gap: 4, minWidth: 0, maxWidth: "100%" }}>
          <MilestoneSymbol kind={symbol} size={16} color={color} />
          <b style={{ color: "white", fontSize: "1.06rem", lineHeight: 1.15 }}>{count}</b>
        </div>
        <span style={{ color: "#d4e0ec", fontSize: ".8rem", lineHeight: 1.15 }}>{label}</span>
      </div>;
    })}
  </div>;
}
