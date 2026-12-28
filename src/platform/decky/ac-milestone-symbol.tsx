import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";

export function MilestoneSymbol({ kind, size, color }: { kind: MarkKind; size: number; color?: string }) {
  const symbol = milestoneSymbols[kind];
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ display: "block" }}>
    <path d={symbol.path} fill={color ?? symbol.color} fillRule={symbol.rule} />
    {symbol.facets && <path d={symbol.facets} fill="none" stroke="#10142b" strokeWidth="1" />}
    {symbol.cut && <path d={symbol.cut} fill="#10142b" />}
  </svg>;
}

export function MilestoneToastBadge({ kind }: { kind: MarkKind }) {
  return <span aria-hidden="true" className="ac-ctoast__mile" style={{
    position: "absolute", right: 0, bottom: 0, zIndex: 1, display: "grid", placeItems: "center",
    width: 18, height: 18, boxSizing: "border-box", borderRadius: "50%", background: "#10142b",
    border: "1.5px solid " + milestoneSymbols[kind].color, pointerEvents: "none",
  }}>
    <MilestoneSymbol size={12} kind={kind} />
  </span>;
}
