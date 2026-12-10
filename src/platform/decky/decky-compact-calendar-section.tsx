import { Focusable } from "@decky/ui";
import { useId, useRef, useState, type ReactNode } from "react";
import { formatCompactActivityDate, formatCompactActivityRange } from "./decky-compact-activity-model";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { achievementCompanionQamTheme as theme, getQamCompactFocusControlStyle } from "./decky-qam-theme";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

export function DeckyCompactCalendarSection({ providerId, weeks, selectedDay, onClear, onCancel, clearTargetProps, localized = false, children }: {
  readonly providerId: string;
  readonly weeks: number;
  readonly selectedDay: number | undefined;
  readonly onClear: () => void;
  readonly onCancel: () => void;
  readonly clearTargetProps: DeckyCompactUpNextFocusTargetProps;
  readonly localized?: boolean;
  readonly children: ReactNode;
}): JSX.Element {
  const headingId = useId();
  const section = useRef<HTMLElement | null>(null);
  const clearRef = useRef<HTMLDivElement | null>(null);
  const [clearFocused, setClearFocused] = useState(false);
  useDeckyVisualFocusState(clearRef, setClearFocused);
  const date = selectedDay === undefined ? undefined : formatCompactActivityDate(selectedDay, localized ? readNativeSteamLocale() : undefined);
  const range = date === undefined ? formatCompactActivityRange(weeks, localized)
    : localized ? t("qamStatsFilteredDate", { date }) : `Filtered: ${date}`;
  const clearLabel = localized ? t("qamStatsClearDate") : "Clear date filter";
  const clear = (): void => {
    const entry = section.current?.querySelector<HTMLElement>("[data-ac-calendar-entry]");
    onClear();
    requestDeckySteamGamepadFocusAfterMount(entry);
  };
  return <section ref={section} aria-labelledby={headingId} data-ac-calendar-section={providerId}
    style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
    <div data-ac-calendar-heading style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: "4px 8px" }}>
      <h2 id={headingId} data-ac-qam-home-section-title={localized || undefined} style={{
        margin: 0, fontSize: theme.type.compact.heading, fontWeight: theme.type.weight.strong, color: theme.color.textSecondary,
      }}>{localized ? t("qamCalendar") : "Activity Calendar"}</h2>
      <span data-ac-qam-stats-calendar-summary={localized || undefined} style={{ fontSize: theme.type.compact.caption, color: theme.color.textSecondary }}>{range}</span>
    </div>
    {children}
    {selectedDay !== undefined ? <Focusable noFocusRing role="button" tabIndex={0} data-ac-calendar-clear aria-label={clearLabel} onOKActionDescription={clearLabel}
      preferredFocus={clearTargetProps.preferredFocus}
      ref={(node) => { clearRef.current = node; clearTargetProps.elementRef?.(node); }} onActivate={clear} onClick={clear} onCancel={onCancel}
      onGamepadFocus={() => { setClearFocused(true); if (clearRef.current) clearTargetProps.onFocused(clearRef.current); }} onGamepadBlur={() => setClearFocused(false)}
      style={{ minHeight: 44, borderRadius: theme.radius.small, border: `1px solid ${theme.color.borderSubtle}`, background: theme.surface.contentStat, color: theme.color.textPrimary, fontSize: theme.type.compact.metadata, display: "grid", placeItems: "center", ...(clearFocused ? getQamCompactFocusControlStyle() : {}) }}>{clearLabel}</Focusable> : null}
  </section>;
}
