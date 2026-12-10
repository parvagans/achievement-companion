import { Focusable } from "@decky/ui";
import { useRef, useState, type ReactNode } from "react";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { useCompactCalendarExpanded } from "./decky-compact-calendar-preference";
import { formatCompactActivityDate, formatCompactActivityRange } from "./decky-compact-activity-model";
import { achievementCompanionQamTheme as theme, getQamCompactFocusControlStyle } from "./decky-qam-theme";
import { scrollDeckyFocusTargetIntoView } from "./decky-focus-scroll";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

export function DeckyCompactCalendarDisclosure({ providerId, weeks, selectedDay, onClear, onCancel, targetProps, clearTargetProps, quietHeading = false, designIcons = false, children }: {
  readonly providerId: string; readonly weeks: number; readonly selectedDay: number | undefined;
  readonly onClear: () => void; readonly onCancel: () => void;
  readonly targetProps: DeckyCompactUpNextFocusTargetProps; readonly clearTargetProps: DeckyCompactUpNextFocusTargetProps;
  readonly quietHeading?: boolean;
  readonly designIcons?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  const [expanded, setExpanded] = useCompactCalendarExpanded(providerId);
  const ref = useRef<HTMLDivElement | null>(null);
  const clearRef = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [clearFocused, setClearFocused] = useState(false);
  useDeckyVisualFocusState(ref, setFocused);
  useDeckyVisualFocusState(clearRef, setClearFocused);
  const title = designIcons ? t("qamCalendar") : quietHeading ? "Activity Calendar" : "ACTIVITY CALENDAR";
  const date = selectedDay === undefined ? undefined : formatCompactActivityDate(selectedDay, designIcons ? readNativeSteamLocale() : undefined);
  const range = date === undefined ? formatCompactActivityRange(weeks, designIcons)
    : designIcons ? t("qamStatsFilteredDate", { date }) : `Filtered: ${date}`;
  const action = designIcons ? t(expanded ? "qamStatsCollapse" : "qamStatsExpand") : expanded ? "Collapse" : "Expand";
  const clearLabel = designIcons ? t("qamStatsClearDate") : "Clear date filter";
  const toggle = (): void => {
    if (ref.current) targetProps.onActivated(ref.current);
    setExpanded(!expanded);
    requestDeckySteamGamepadFocusAfterMount(ref.current);
  };
  const clear = (): void => {
    // Clear disappears with the filter; move focus before unmounting it.
    if (ref.current) { targetProps.onFocused(ref.current); }
    onClear();
    requestDeckySteamGamepadFocusAfterMount(ref.current);
  };
  return <section data-ac-calendar-disclosure={providerId} style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
    <Focusable noFocusRing role="button" tabIndex={0} aria-expanded={expanded} aria-label={`${designIcons ? title : "Activity Calendar"}. ${range}. ${action}`}
      preferredFocus={targetProps.preferredFocus} onOKActionDescription={action} onActivate={toggle} onClick={toggle} onCancel={onCancel}
      ref={(node) => { ref.current = node; targetProps.elementRef?.(node); }}
      onGamepadFocus={() => { setFocused(true); if (ref.current) { scrollDeckyFocusTargetIntoView(ref.current); targetProps.onFocused(ref.current); } }} onGamepadBlur={() => setFocused(false)}
      style={{ minHeight: 38, display: "grid", gridTemplateColumns: designIcons ? "minmax(0, 1fr) minmax(0, auto)" : "minmax(0, 1fr) auto", alignItems: "center", gap: 6, padding: "0 4px", borderRadius: theme.radius.small, border: "1px solid transparent", color: theme.color.accent, boxSizing: "border-box", ...(focused ? getQamCompactFocusControlStyle() : {}) }}>
      <span style={{ fontSize: theme.type.compact.heading, fontWeight: quietHeading ? theme.type.weight.strong : 850,
        color: quietHeading ? theme.color.textSecondary : undefined, overflowWrap: "anywhere", whiteSpace: quietHeading ? undefined : "nowrap" }}>
        {title}
      </span>
      <span data-ac-qam-stats-calendar-summary={designIcons || undefined} style={{ fontSize: theme.type.compact.caption, color: theme.color.textSecondary, whiteSpace: "nowrap",
        ...(designIcons ? { display: "inline-flex", alignItems: "center", gap: 4 } : {}) }}>
        {range}
        {designIcons ? <DeckyQamDesignIcon name={expanded ? "chevron-up" : "chevron-down"} size="sm" />
          : <span aria-hidden="true"> {expanded ? "▴" : "▾"}</span>}
      </span>
    </Focusable>
    {selectedDay !== undefined ? <Focusable noFocusRing role="button" tabIndex={0} aria-label={designIcons ? clearLabel : "Clear calendar date filter"} onOKActionDescription={designIcons ? clearLabel : "Clear date"} preferredFocus={clearTargetProps.preferredFocus}
      ref={(node) => { clearRef.current = node; clearTargetProps.elementRef?.(node); }} onActivate={clear} onClick={clear} onCancel={onCancel}
      onGamepadFocus={() => { setClearFocused(true); if (clearRef.current) clearTargetProps.onFocused(clearRef.current); }} onGamepadBlur={() => setClearFocused(false)}
      style={{ minHeight: 38, borderRadius: theme.radius.small, border: `1px solid ${theme.color.borderSubtle}`, background: theme.surface.contentStat, color: theme.color.textPrimary, fontSize: theme.type.compact.metadata, display: "grid", placeItems: "center", ...(clearFocused ? getQamCompactFocusControlStyle() : {}) }}>{clearLabel}</Focusable> : null}
    {expanded ? children : null}
  </section>;
}

