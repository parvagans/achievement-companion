import { DeckyMilestoneStats } from "./decky-milestone-stats";
import { DeckyCompactCalendarSection } from "./decky-compact-calendar-section";
import { openDeckyPinnedAchievementsModal } from "./decky-pinned-achievements-modal";
import { shouldRestoreCompactUpNextToAchievements } from "./decky-compact-up-next-focus";
import { Focusable, GamepadButton, NavEntryPositionPreferences, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type RefCallback } from "react";
import type { DashboardSnapshot, RecentUnlock, RecentlyPlayedGame } from "@core/domain";
import { deckyRaPresence } from "./decky-retroachievements-presence";
import type { RetroAchievementsConnectionState } from "./providers/retroachievements/connection";
import { getRetroAchievementsConnectionBanner } from "./providers/retroachievements/connection";
import type { CompactAchievementTarget } from "./decky-compact-achievement-model";
import { DeckyCompactProfileHeader } from "./decky-compact-profile-header";
import { DeckyCompletionProgressBar, getCompletionPercent } from "./decky-completion-progress-bar";
import { DeckyCompactRecentAchievementRow } from "./decky-compact-recent-achievement-row";
import { DeckyRetroAchievementsGameIcon } from "./decky-retroachievements-game-icon";
import { DeckyGameArtwork } from "./decky-game-artwork";
import { useDeckySettings } from "./decky-settings";
import { useDeckyProviderConfig } from "./providers/retroachievements/config";
import { RETROACHIEVEMENTS_PROVIDER_ID } from "../../providers/retroachievements";
import { raRecipes, raTheme } from "./ra-theme";
import {
  filterRetroAchievementsUnlocksByMode,
  mergeRetroAchievementsActivity,
  getRetroAchievementsPlayedGameProgress,
  getRetroAchievementsProfileOverviewMetrics,
  sortRetroAchievementsUnlocksNewestFirst,
} from "./decky-retroachievements-compact-profile-model";
import { buildRetroAchievementsActivityCalendarModel } from "./decky-retroachievements-activity-calendar-model";
import { getDeckyActivityCalendarFocusDestination } from "./decky-activity-calendar-navigation";
import {
  buildCompactActivityGamesForDay,
  filterCompactActivityEntriesForDay,
  formatCompactActivityDate,
  formatCompactActivityRange,
  formatCompactActivityWeekdays,
} from "./decky-compact-activity-model";
import {
  getDeckyRetroAchievementsCompactAchievementFocusTarget,
  getDeckyRetroAchievementsCompactFocusTargetKey,
  readDeckyRetroAchievementsCompactFocusTarget,
  setDeckyRetroAchievementsCompactFocusTarget,
  type DeckyRetroAchievementsCompactFocusTarget,
} from "./decky-retroachievements-compact-focus-state";
import {
  readDeckyRetroAchievementsCompactActivityDay,
  setDeckyRetroAchievementsCompactActivityDay,
} from "./decky-retroachievements-compact-activity-state";
import {
  readDeckyCompactFocusRestoreRequest,
  subscribeToDeckyCompactFocusRestore,
} from "./decky-compact-focus-restore";
import { getRetroAchievementsCompletionIndicatorState } from "./decky-retroachievements-completion-indicator";
import { getRetroAchievementsModeGameProgress, getRetroAchievementsModeUnlockedCount } from "./decky-retroachievements-mode-progress";
import { DeckyGameStatusIcon } from "./decky-game-status-icon";
import { findDeckyScrollableAncestor } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import { getLocalActivityCalendarDayTimestamp } from "./decky-activity-calendar-model";
import { useDeckyRetroAchievementsPresence } from "./useDeckyRetroAchievementsPresence";
import { DeckyCompactUpNextCard } from "./decky-compact-up-next-card";
import { loadDeckyGameDetailState } from "./decky-app-services";
import {
  loadDeckyCompactRecommendationGameState,
  readDeckyCompactGameState,
  readDeckyCompactRecommendationGameState,
} from "./decky-compact-session-resources";
import {
  findRetroAchievementsActiveGame,
  getRetroAchievementsActiveGameId,
  prependRetroAchievementsActiveGame,
} from "./decky-retroachievements-current-game";
import chevronRightIconUrl from "./assets/chevron-right.svg";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { DeckyQamHomeStyles } from "./decky-qam-home-styles";
import { DeckyQamStateCard } from "./decky-qam-states";
import { DeckyQamHomeAllGamesTile, DeckyQamHomeCoverRail, DeckyQamHomeSection, DeckyQamHomeStat, DeckyQamStatsGameRow, DeckyQamStatsStop, moveDeckyQamHomeFocus, moveDeckyQamHomeFocusToTab } from "./decky-qam-home";
import { getDeckyQamHomeRailState, readDeckyQamStatsOrigin, saveDeckyQamStatsOrigin } from "./decky-qam-home-rail-state";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale, type NativeSteamLocale } from "./native-localization";
import { openDeckyNativeProviderSettingsModal } from "./decky-native-provider-settings-modal";

export interface DeckyRetroAchievementsCompactProfileProps {
  readonly statusNotice?: ReactNode;
  readonly snapshot: DashboardSnapshot;
  readonly upNextCandidateGames?: readonly RecentlyPlayedGame[];
  readonly activityCalendarUnlocks?: readonly RecentUnlock[];
  readonly refreshedAt: number | undefined;
  readonly connectionState?: RetroAchievementsConnectionState;
  readonly onOpenAchievementHistory: () => void;
  readonly onOpenCompletionProgress: () => void;
  readonly onOpenAchievementDetail: (target: CompactAchievementTarget) => void;
  readonly onOpenGameDetail: (game: RecentlyPlayedGame) => void;
  readonly onOpenGameAchievements: (game: RecentlyPlayedGame, achievementId?: string) => void;
  readonly onUpdateCredentials?: () => void;
  readonly onCancel: () => void;
}

interface CompactFocusTargetProps {
  readonly elementRef?: RefCallback<HTMLDivElement>;
  readonly onActivated: (element: HTMLElement) => void;
  readonly onFocused: (element: HTMLElement) => void;
  readonly preferredFocus: boolean;
}

function formatRelativeTime(timestamp: number | undefined): string | undefined {
  if (timestamp === undefined || !Number.isFinite(timestamp)) return undefined;
  const difference = timestamp - Date.now();
  const absolute = Math.abs(difference);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (absolute < 60_000) return formatter.format(Math.round(difference / 1000), "second");
  if (absolute < 3_600_000) return formatter.format(Math.round(difference / 60_000), "minute");
  if (absolute < 86_400_000) return formatter.format(Math.round(difference / 3_600_000), "hour");
  return formatter.format(Math.round(difference / 86_400_000), "day");
}

function formatSummary(summary: RecentlyPlayedGame["summary"] | undefined): string | undefined {
  if (summary === undefined) return undefined;
  const progress = summary.totalCount !== undefined
    ? `${summary.unlockedCount.toLocaleString()} / ${summary.totalCount.toLocaleString()}`
    : `${summary.unlockedCount.toLocaleString()} unlocked`;
  const percent = getCompletionPercent(summary);
  return percent === undefined ? progress : `${progress} · ${percent}%`;
}

function CompactAction({
  label,
  children,
  primary = false,
  preferredFocus = false,
  elementRef,
  onActivate,
  onCancel,
  dataAttribute,
  scrollToTopOnFocus = false,
  style,
  targetProps,
  home = false,
  onGamepadDirection,
}: {
  readonly label: string;
  readonly children: ReactNode;
  readonly primary?: boolean;
  readonly preferredFocus?: boolean;
  readonly elementRef?: RefCallback<HTMLDivElement>;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly dataAttribute?: string;
  readonly scrollToTopOnFocus?: boolean;
  readonly style?: CSSProperties;
  readonly targetProps?: CompactFocusTargetProps;
  readonly home?: boolean;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const focusGeneration = useRef(0);
  const activate = (): void => {
    const element = actionRef.current;
    if (element !== null) targetProps?.onActivated(element);
    onActivate();
  };
  const actionRef = useRef<HTMLDivElement | null>(null);
  useDeckyVisualFocusState(actionRef, setFocused);
  const handleFocus = (element: HTMLElement): void => {
    const generation = ++focusGeneration.current;
    setFocused(true);
    if (!scrollToTopOnFocus) {
      element.scrollIntoView({ block: "center", inline: "nearest" });
      return;
    }

    const scrollable = findDeckyScrollableAncestor(element);
    if (scrollable === null) return;
    const resetScroll = (): void => {
      if (element.isConnected && focusGeneration.current === generation) scrollable.scrollTop = 0;
    };
    resetScroll();
    const ownerWindow = element.ownerDocument.defaultView;
    ownerWindow?.requestAnimationFrame(() => ownerWindow.requestAnimationFrame(resetScroll));
  };
  return (
    <Focusable
      noFocusRing
      role="button"
      tabIndex={0}
      aria-label={label}
      preferredFocus={preferredFocus || targetProps?.preferredFocus === true}
      ref={(node) => {
        actionRef.current = node;
        elementRef?.(node);
        targetProps?.elementRef?.(node);
      }}
      {...(preferredFocus ? { navEntryPreferPosition: NavEntryPositionPreferences.PREFERRED_CHILD } : {})}
      {...(dataAttribute !== undefined ? { "data-ra-profile-action": dataAttribute } : {})}
      data-ac-qam-home-control={home ? "true" : undefined}
      data-ac-qam-home-all-games={home && dataAttribute === "all-games" ? "" : undefined}
      onActivate={activate}
      onClick={activate}
      {...(onGamepadDirection ? { onGamepadDirection } : {})}
      {...(onCancel === undefined ? {} : { onCancel })}
      onFocus={(event) => { handleFocus(event.currentTarget); targetProps?.onFocused(event.currentTarget); }}
      onGamepadFocus={(event) => { const element = event.currentTarget as HTMLElement; handleFocus(element); targetProps?.onFocused(element); }}
      onBlur={() => { focusGeneration.current += 1; setFocused(false); }}
      style={{ ...raRecipes.action("compact", primary, focused), ...style }}
    >
      {children}
    </Focusable>
  );
}

function Section({ title, children, home = false }: { readonly title: string; readonly children: ReactNode; readonly home?: boolean }): JSX.Element {
  if (home) return <DeckyQamHomeSection title={title}>{children}</DeckyQamHomeSection>;
  return (
    <section style={raRecipes.compactProfile.section}>
      <h2 style={raRecipes.compactProfile.sectionTitle}>{title}</h2>
      {children}
    </section>
  );
}

function OverviewMetric({
  metric,
  wide = false,
  focusable = false,
  onCancel,
  targetProps,
}: {
  readonly metric: ReturnType<typeof getRetroAchievementsProfileOverviewMetrics>[number];
  readonly wide?: boolean;
  readonly focusable?: boolean;
  readonly onCancel?: () => void;
  readonly targetProps?: CompactFocusTargetProps;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const mode = metric.mode ?? "shared";
  const content = (
    <div style={raRecipes.compactProfile.metricText}>
      <span data-ac-qam-stats-caption style={raRecipes.compactProfile.metricLabel(mode)}>{metric.label}</span>
      <span style={raRecipes.compactProfile.metricValue}>{metric.value}</span>
      {metric.detail !== undefined ? <span data-ac-qam-stats-caption style={raRecipes.compactProfile.metricDetail}>{metric.detail}</span> : null}
    </div>
  );
  if (!focusable) return <div style={raRecipes.compactProfile.metric(wide)}>{content}</div>;
  const focus = (element: HTMLElement): void => {
    setFocused(true);
    element.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps?.onFocused(element);
  };
  return (
    <Focusable
      noFocusRing
      role="group"
      tabIndex={0}
      aria-label={`${metric.label}, ${metric.value}${metric.detail === undefined ? "" : `, ${metric.detail}`}`}
      data-ra-profile-overview-focus="true"
      ref={(node) => targetProps?.elementRef?.(node)}
      preferredFocus={targetProps?.preferredFocus ?? false}
      onActivate={() => {}}
      {...(onCancel === undefined ? {} : { onCancel })}
      onFocus={(event) => focus(event.currentTarget)}
      onGamepadFocus={(event) => focus(event.currentTarget as HTMLElement)}
      onBlur={() => setFocused(false)}
      onGamepadBlur={() => setFocused(false)}
      style={{ ...raRecipes.compactProfile.metric(wide), ...raRecipes.compactProfile.focusableMetric(focused) }}
    >
      {content}
    </Focusable>
  );
}

function CompletionCard({
  kind,
  label,
  count,
  onCancel,
  targetProps,
}: {
  readonly kind: "beaten" | "mastered";
  readonly label: string;
  readonly count: number | undefined;
  readonly onCancel?: () => void;
  readonly targetProps?: CompactFocusTargetProps;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const content = (
    <>
      <DeckyGameStatusIcon kind={kind} size={25} color={kind === "mastered" ? raTheme.color.mastered : raTheme.color.beatenFlagWhite} accentColor={kind === "mastered" ? raTheme.color.hardcore : raTheme.color.beatenFlagBlack} />
      <div style={raRecipes.compactProfile.completionText}>
        <span data-ac-qam-stats-caption style={raRecipes.compactProfile.completionLabel(kind)}>{label}</span>
        <span style={raRecipes.compactProfile.completionValue}>{count?.toLocaleString() ?? "—"}</span>
      </div>
    </>
  );
  if (kind === "mastered") return <div style={raRecipes.compactProfile.completionCard}>{content}</div>;
  const focus = (element: HTMLElement): void => {
    setFocused(true);
    element.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps?.onFocused(element);
  };
  return (
    <Focusable
      noFocusRing
      role="group"
      tabIndex={0}
      aria-label={`Beaten, ${count?.toLocaleString() ?? "unavailable"}`}
      data-ra-profile-beaten-focus="true"
      ref={(node) => targetProps?.elementRef?.(node)}
      preferredFocus={targetProps?.preferredFocus ?? false}
      onActivate={() => {}}
      {...(onCancel === undefined ? {} : { onCancel })}
      onFocus={(event) => focus(event.currentTarget)}
      onGamepadFocus={(event) => focus(event.currentTarget as HTMLElement)}
      onBlur={() => setFocused(false)}
      onGamepadBlur={() => setFocused(false)}
      style={{ ...raRecipes.compactProfile.completionCard, ...raRecipes.compactProfile.focusableMetric(focused) }}
    >
      {content}
    </Focusable>
  );
}

function ActivityCalendar({
  entries,
  mode,
  weeks,
  selectedDay,
  onSelectDay,
  onCancel,
  entryTargetProps,
  targetProps,
  locale,
}: {
  readonly entries: readonly RecentUnlock[] | undefined;
  readonly mode: Parameters<typeof buildRetroAchievementsActivityCalendarModel>[0]["achievementMode"];
  readonly weeks: NonNullable<Parameters<typeof buildRetroAchievementsActivityCalendarModel>[0]["weeks"]>;
  readonly selectedDay: number | undefined;
  readonly onSelectDay: (day: number) => void;
  readonly onCancel: () => void;
  readonly entryTargetProps: CompactFocusTargetProps;
  readonly targetProps: (day: number) => CompactFocusTargetProps;
  readonly locale?: NativeSteamLocale | undefined;
}): JSX.Element {
  const [active, setActive] = useState(() => readDeckyRetroAchievementsCompactFocusTarget().kind === "calendar-day");
  const [focused, setFocused] = useState(false);
  const [lastFocusedDay, setLastFocusedDay] = useState<number>();
  const entryRef = useRef<HTMLDivElement | null>(null);
  useDeckyVisualFocusState(entryRef, setFocused);
  const activeDayRef = useRef<HTMLDivElement | null>(null);
  const dayElementRefs = useRef(new Map<number, HTMLDivElement>());
  const pendingFocus = useRef<"entry" | "day">();
  const model = useMemo(
    () => entries === undefined ? undefined : buildRetroAchievementsActivityCalendarModel({ entries, achievementMode: mode, weeks }),
    [entries, mode, weeks],
  );
  const localized = locale !== undefined;
  const labels = formatCompactActivityWeekdays(locale);
  const today = getLocalActivityCalendarDayTimestamp(Date.now());
  const start = model?.days[0]?.day ?? 0;
  const focusDay = selectedDay !== undefined && model?.days.some(({ day }) => day === selectedDay)
    ? selectedDay
    : lastFocusedDay !== undefined && model?.days.some(({ day }) => day === lastFocusedDay)
      ? lastFocusedDay
      : today;
  const selectedDateLabel = selectedDay === undefined
    ? undefined
    : formatCompactActivityDate(selectedDay, locale);
  const unavailable = localized ? t("qamStatsCalendarUnavailable") : "Activity data unavailable";
  const status = model === undefined ? unavailable : selectedDateLabel ?? formatCompactActivityRange(weeks, localized);
  const title = localized ? t("qamCalendar") : "Activity calendar";
  const enterLabel = localized ? t("qamStatsCalendarEnter") : "Press A to use";
  const exitLabel = localized ? t("qamStatsCalendarExit") : "Press B to exit";
  const enterCalendar = (): void => {
    if (model === undefined) return;
    if (entryRef.current !== null) entryTargetProps.onActivated(entryRef.current);
    pendingFocus.current = "day";
    setActive(true);
  };
  const exitCalendar = (): void => {
    pendingFocus.current = "entry";
    setActive(false);
  };
  useLayoutEffect(() => {
    const request = pendingFocus.current;
    if (request === undefined) return;
    pendingFocus.current = undefined;
    return requestDeckySteamGamepadFocusAfterMount(request === "day" ? activeDayRef.current : entryRef.current);
  }, [active, focusDay]);

  const moveCalendarFocus = (event: GamepadEvent, target: HTMLElement | null | undefined): void => {
    const source = event.currentTarget as HTMLElement;
    if (target === undefined || !takeDeckySteamGamepadFocus(target)) return;
    event.preventDefault();
    event.stopPropagation();
    if (target !== source) playDeckySteamNavigationSound(source.ownerDocument);
  };
  const handleCalendarDirection = (event: GamepadEvent): void => {
    const source = event.currentTarget as HTMLElement;
    const calendar = source.closest<HTMLElement>("[data-ra-compact-activity-calendar='true']");
    const profile = source.closest<HTMLElement>("[data-achievement-companion-ra-compact-profile='true']");
    const cells = Array.from(calendar?.querySelectorAll<HTMLElement>("[data-ra-activity-calendar-day='true']") ?? []);
    const index = cells.indexOf(source);
    if (index < 0) return;
    const button = event.detail.button;
    const direction = button === GamepadButton.DIR_UP ? "up"
      : button === GamepadButton.DIR_DOWN ? "down"
        : button === GamepadButton.DIR_LEFT ? "left"
          : button === GamepadButton.DIR_RIGHT ? "right"
            : undefined;
    if (direction === undefined) return;
    const destination = getDeckyActivityCalendarFocusDestination(index, cells.length, direction);
    const target = destination.kind === "cell"
      ? cells[destination.index]
      : destination.kind === "profile"
        ? profile?.querySelector<HTMLElement>("[data-ra-profile-action='profile']") ?? source
        : destination.kind === "activity"
          ? profile?.querySelector<HTMLElement>("[data-ra-profile-recent-achievement='true']")
            ?? profile?.querySelector<HTMLElement>("[data-ac-calendar-clear], [data-ra-profile-action='recent-activity']")
            ?? source
          : source;
    moveCalendarFocus(event, target);
  };

  return (
    <Focusable
      ref={(node) => { entryRef.current = node; entryTargetProps.elementRef?.(node); }}
      noFocusRing
      role="button"
      tabIndex={0}
      aria-label={model === undefined ? localized ? unavailable : "RetroAchievements activity calendar unavailable" : `${title}, ${status}. ${active ? exitLabel : enterLabel}.`}
      data-ac-calendar-entry
      data-ra-compact-activity-calendar="true"
      data-ra-compact-activity-calendar-active={active ? "true" : "false"}
      preferredFocus={entryTargetProps.preferredFocus}
      onActivate={enterCalendar}
      onClick={enterCalendar}
      onCancel={active ? exitCalendar : onCancel}
      onFocus={(event) => {
        setFocused(true);
        if (event.target === event.currentTarget) {
          if (active && activeDayRef.current !== null) {
            requestDeckySteamGamepadFocusAfterMount(activeDayRef.current);
            return;
          }
          event.currentTarget.scrollIntoView({ block: "center", inline: "nearest" });
          entryTargetProps.onFocused(event.currentTarget);
        }
      }}
      onGamepadFocus={(event) => {
        setFocused(true);
        const element = event.currentTarget as HTMLElement;
        if (active && event.target === event.currentTarget && activeDayRef.current !== null) {
          requestDeckySteamGamepadFocusAfterMount(activeDayRef.current);
          return;
        }
        element.scrollIntoView({ block: "center", inline: "nearest" });
        entryTargetProps.onFocused(element);
      }}
      onBlur={() => setFocused(false)}
      style={raRecipes.compactProfile.calendar(focused && !active)}
    >
      {(!localized || model === undefined) && <div style={{ display: "flex", justifyContent: "flex-end", minHeight: 11 }}>
        <span data-ac-qam-stats-calendar-caption={localized || undefined} style={{ ...raRecipes.text("compact", "caption"), color: selectedDay === undefined ? raTheme.color.textMuted : raTheme.color.accent, fontWeight: selectedDay === undefined ? 600 : 800 }}>{status}</span>
      </div>}
      {model !== undefined ? (
        <div style={raRecipes.compactProfile.calendarGrid(weeks)}>
          {labels.map((label, row) => <span key={`${label}:${row}`} data-ac-qam-stats-calendar-caption={localized || undefined} style={{ gridColumn: 1, gridRow: row + 1, alignSelf: "center", ...raRecipes.text("compact", "caption"), color: raTheme.color.textMuted, fontSize: 13 }}>{label}</span>)}
          {model.days.map(({ day, count, intensity }) => {
            const dateLabel = formatCompactActivityDate(day, locale);
            const dayUnlocks = locale === undefined ? `${count} unlock${count === 1 ? "" : "s"}` : t("qamStatsUnlockedCount", { count }, locale);
            const offset = Math.floor((day - start) / 86_400_000);
            const isSelected = day === selectedDay;
            return (
              <div key={day} style={{ gridColumn: Math.floor(offset / 7) + 2, gridRow: offset % 7 + 1, minWidth: 0, minHeight: 0 }}>
                {active && day <= today ? (
                  <Focusable
                    ref={(node) => {
                      if (node === null) dayElementRefs.current.delete(day);
                      else dayElementRefs.current.set(day, node);
                      if (day === focusDay) activeDayRef.current = node;
                      targetProps(day).elementRef?.(node);
                    }}
                    noFocusRing
                    role="button"
                    tabIndex={0}
                    aria-label={`${dateLabel}, ${dayUnlocks}`}
                    aria-pressed={isSelected}
                    preferredFocus={targetProps(day).preferredFocus}
                    data-ra-activity-calendar-day="true"
                    data-ra-activity-calendar-current={day === today ? "true" : "false"}
                    data-ra-activity-calendar-focused={day === focusDay ? "true" : "false"}
                    data-ra-activity-calendar-selected={isSelected ? "true" : "false"}
                    data-ra-activity-calendar-index={offset}
                    onActivate={() => { const props = targetProps(day); const element = dayElementRefs.current.get(day); if (element !== undefined) props.onActivated(element); onSelectDay(day); }}
                    onClick={() => { const props = targetProps(day); const element = dayElementRefs.current.get(day); if (element !== undefined) props.onActivated(element); onSelectDay(day); }}
                    onCancel={exitCalendar}
                    onGamepadDirection={handleCalendarDirection}
                    onFocus={(event) => { const element = event.currentTarget; setLastFocusedDay(day); element.scrollIntoView({ block: "center", inline: "nearest" }); targetProps(day).onFocused(element); }}
                    onGamepadFocus={(event) => { const element = event.currentTarget as HTMLElement; setLastFocusedDay(day); element.scrollIntoView({ block: "center", inline: "nearest" }); targetProps(day).onFocused(element); }}
                    style={raRecipes.compactProfile.calendarCell(intensity, isSelected, false)}
                  >{null}</Focusable>
                ) : (
                  <span aria-hidden="true" title={`${dateLabel}: ${dayUnlocks}`} style={raRecipes.compactProfile.calendarCell(intensity, isSelected, false)} />
                )}
              </div>
            );
          })}
        </div>
      ) : null}
      <div data-ac-qam-stats-calendar-caption={localized || undefined} style={raRecipes.compactProfile.calendarLegend}>
        <span>{localized ? t("qamStatsLess") : "Less"}</span>
        {([0, 1, 2, 3, 4] as const).map((level) => <span key={level} style={raRecipes.compactProfile.calendarLegendCell(level)} />)}
        <span>{localized ? t("qamStatsMore") : "More"}</span>
      </div>
      {active ? <div data-ac-qam-stats-calendar-caption={localized || undefined} style={{ marginTop: 4, ...raRecipes.text("compact", "caption"), color: raTheme.color.textMuted, textAlign: "center" }}>{exitLabel}</div> : null}
    </Focusable>
  );
}

function RecentAchievementRow({
  unlock,
  onActivate,
  onCancel,
  targetProps,
  homeDensity = false,
  onGamepadDirection,
}: {
  readonly unlock: RecentUnlock;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly targetProps: CompactFocusTargetProps;
  readonly homeDensity?: boolean;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
}): JSX.Element {
  return (
    <DeckyCompactRecentAchievementRow
      homeDensity={homeDensity}
      dataAttributes={{ "data-ra-profile-recent-achievement": "true" }}
      elementRef={targetProps.elementRef}
      unlock={unlock}
      onActivate={onActivate}
      onActivated={targetProps.onActivated}
      onCancel={onCancel}
      {...(onGamepadDirection ? { onGamepadDirection } : {})}
      onFocused={targetProps.onFocused}
      preferredFocus={targetProps.preferredFocus}
      timestampText={formatRelativeTime(unlock.unlockedAt ?? unlock.achievement.unlockedAt)}
    />
  );
}

function RecentlyPlayedRow({
  game,
  mode,
  activityUnlockCount,
  activityDateLabel,
  onActivate,
  onCancel,
  targetProps,
  rail = false,
  onGamepadDirection,
}: {
  readonly game: RecentlyPlayedGame;
  readonly mode: Parameters<typeof getRetroAchievementsPlayedGameProgress>[1];
  readonly activityUnlockCount?: number;
  readonly activityDateLabel?: string;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly targetProps: CompactFocusTargetProps;
  readonly rail?: boolean;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const summary = getRetroAchievementsPlayedGameProgress(game, mode);
  const progressLine = formatSummary(summary);
  const lastPlayed = formatRelativeTime(game.lastPlayedAt);
  const percent = summary === undefined ? undefined : getCompletionPercent(summary);
  const award = getRetroAchievementsCompletionIndicatorState(game);
  const awardKind = award?.startsWith("mastered") === true ? "mastered" : "beaten";
  const elementRef = useRef<HTMLDivElement | null>(null);
  const activate = (): void => { if (elementRef.current !== null) targetProps.onActivated(elementRef.current); onActivate(); };
  const focus = (element: HTMLElement): void => {
    setFocused(true);
    element.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps.onFocused(element);
  };
  return (
    <Focusable noFocusRing role="button" tabIndex={0} aria-label={`${game.title}${game.platformLabel ? `, ${game.platformLabel}` : ""}${progressLine ? `, ${progressLine}` : ""}${award !== undefined ? `, ${awardKind}` : ""}${activityUnlockCount !== undefined && activityDateLabel !== undefined ? `, ${activityUnlockCount} unlock${activityUnlockCount === 1 ? "" : "s"} on ${activityDateLabel}` : ""}`} data-ra-profile-recent-game="true" data-ac-qam-home-cover={rail ? "true" : undefined} ref={(node) => { elementRef.current = node; targetProps.elementRef?.(node); }} preferredFocus={targetProps.preferredFocus} onActivate={activate} onClick={activate} onCancel={onCancel} onFocus={(event) => focus(event.currentTarget)} onGamepadFocus={(event) => focus(event.currentTarget as HTMLElement)} onBlur={() => setFocused(false)} {...(onGamepadDirection ? { onGamepadDirection } : {})} {...(rail ? {} : { style: raRecipes.compactProfile.row(focused) })}>
      {rail ? <>
        <span data-ac-qam-home-cover-art data-award={award === undefined ? undefined : awardKind}>
          {game.coverImageUrl || game.systemIconUrl ? (
            <DeckyGameArtwork compact fluid frameless size={84} title={game.title}
              {...(game.coverImageUrl !== undefined ? { src: game.coverImageUrl } : {})} fallbackSrc={game.systemIconUrl} />
          ) : <DeckyRetroAchievementsGameIcon game={game} size={42} />}
          {percent !== undefined ? <span data-ac-qam-home-cover-progress aria-hidden="true"><span style={{ width: `${percent}%` }} /></span> : null}
        </span>
        <span data-ac-qam-home-cover-title title={game.title}>{game.title}</span>
        <span data-ac-qam-home-cover-meta>{summary?.totalCount !== undefined ? `${summary.unlockedCount.toLocaleString()} / ${summary.totalCount.toLocaleString()}` : progressLine ?? game.platformLabel}</span>
      </> : <>
      <DeckyRetroAchievementsGameIcon game={game} src={game.coverImageUrl ?? game.systemIconUrl} size={40} />
      <span style={raRecipes.compactProfile.rowText}>
        <span style={raRecipes.compactProfile.rowTitle}>{game.title}</span>
        <span style={raRecipes.compactProfile.rowMeta}>{game.platformLabel ?? "RetroAchievements game"}</span>
        {progressLine !== undefined ? <span style={raRecipes.compactProfile.rowMeta}>{progressLine}</span> : null}
        {activityUnlockCount !== undefined && activityDateLabel !== undefined ? <span style={raRecipes.compactProfile.rowMeta}>{activityUnlockCount} unlock{activityUnlockCount === 1 ? "" : "s"} on {activityDateLabel}</span> : null}
      </span>
      <span style={raRecipes.compactProfile.rowTrailing}>
        {lastPlayed !== undefined ? <span style={raRecipes.compactProfile.rowMeta}>{lastPlayed}</span> : null}
        <img alt="" src={chevronRightIconUrl} style={{ width: 15, height: 15, filter: raTheme.iconFilter.primary }} />
      </span>
      </>}
    </Focusable>
  );
}

function ViewAll({ label, onActivate, onCancel, dataAttribute, targetProps }: { readonly label: string; readonly onActivate: () => void; readonly onCancel: () => void; readonly dataAttribute?: string; readonly targetProps: CompactFocusTargetProps }): JSX.Element {
  return (
    <CompactAction label={`View all ${label}`} onActivate={onActivate} onCancel={onCancel} targetProps={targetProps} style={{ minHeight: 44, padding: "8px 10px" }} {...(dataAttribute !== undefined ? { dataAttribute } : {})}>
      <span style={{ flex: "1 1 auto", color: raTheme.color.accent, fontSize: 13, fontWeight: 800, textAlign: "center" }}>View All</span>
      <img alt="" src={chevronRightIconUrl} style={{ width: 15, height: 15, filter: raTheme.iconFilter.primary }} />
    </CompactAction>
  );
}

function getMetricNumber(profile: DashboardSnapshot["profile"], key: string): number | undefined {
  const metricValue = profile.metrics.find((metric) => metric.key === key)?.value;
  if (metricValue === undefined) return undefined;
  const value = Number(metricValue);
  return Number.isFinite(value) ? value : undefined;
}

export function DeckyRetroAchievementsCompactProfile({
  statusNotice,
  snapshot: originalSnapshot,
  upNextCandidateGames,
  activityCalendarUnlocks,
  refreshedAt,
  connectionState,
  onOpenAchievementHistory,
  onOpenCompletionProgress,
  onOpenAchievementDetail,
  onOpenGameDetail,
  onOpenGameAchievements,
  onUpdateCredentials,
  onCancel: onCloseProfile,
}: DeckyRetroAchievementsCompactProfileProps): JSX.Element {
  const responsiveRef = useDeckyResponsiveSurface<HTMLDivElement>("qam");
  const isQuickAccessVisible = useQuickAccessVisible();
  const liveState = useDeckyRetroAchievementsPresence({ status: "success", data: originalSnapshot, isStale: false, isRefreshing: false }, isQuickAccessVisible, "qam-entry");
  const snapshot = liveState.data ?? originalSnapshot;
  const profile = snapshot.profile;
  const upNextGames = useMemo(() => upNextCandidateGames === undefined ? snapshot.recentlyPlayedGames
    : deckyRaPresence.project({ ...snapshot, recentlyPlayedGames: upNextCandidateGames }).recentlyPlayedGames, [snapshot, upNextCandidateGames]);
  const activeGameId = getRetroAchievementsActiveGameId(profile);
  const knownActiveGame = useMemo(() => findRetroAchievementsActiveGame(
    activeGameId,
    snapshot.currentGame === undefined ? [] : [snapshot.currentGame],
    upNextGames,
    snapshot.recentlyPlayedGames,
    snapshot.featuredGames,
    profile.featuredGames,
  ), [activeGameId, profile.featuredGames, snapshot.currentGame, snapshot.featuredGames, snapshot.recentlyPlayedGames, upNextGames]);
  const [lookedUpActiveGame, setLookedUpActiveGame] = useState<RecentlyPlayedGame | undefined>();
  useEffect(() => {
    if (activeGameId === undefined || knownActiveGame !== undefined) {
      setLookedUpActiveGame(undefined);
      return;
    }

    let active = true;
    const accept = (game: RecentlyPlayedGame | undefined): void => {
      if (active && game?.gameId === activeGameId) {
        setLookedUpActiveGame(game);
      }
    };
    const cached = readDeckyCompactGameState(RETROACHIEVEMENTS_PROVIDER_ID, activeGameId)
      ?? readDeckyCompactRecommendationGameState(activeGameId);
    if (cached?.data?.game.gameId === activeGameId) {
      accept(cached.data.game);
      return () => { active = false; };
    }

    setLookedUpActiveGame(undefined);
    void loadDeckyCompactRecommendationGameState(
      activeGameId,
      () => loadDeckyGameDetailState(RETROACHIEVEMENTS_PROVIDER_ID, activeGameId, {
        forceRefresh: false,
        recommendationOnly: true,
        entryPoint: "qam-active-game",
      }),
    ).then((state) => accept(state.data?.game)).catch(() => undefined);
    return () => { active = false; };
  }, [activeGameId, knownActiveGame]);
  const activeGame = knownActiveGame
    ?? (lookedUpActiveGame?.gameId === activeGameId ? lookedUpActiveGame : undefined);
  const displayedUpNextGames = useMemo(
    () => prependRetroAchievementsActiveGame(upNextGames, activeGame),
    [activeGame, upNextGames],
  );
  const settings = useDeckySettings();
  const nativeTheme = settings.theme === "ac-steam-decky";
  const [statsOpen, setStatsOpen] = useState(() => {
    const target = readDeckyRetroAchievementsCompactFocusTarget();
    return target.kind.startsWith("stats-") || target.kind === "milestones" || target.kind.startsWith("calendar-")
      || ("fromStats" in target && target.fromStats === true);
  });
  const showStats = statsOpen;
  const openStats = (origin: "stats" | "profile" = "stats"): void => {
    saveDeckyQamStatsOrigin("retroachievements", origin);
    setSelectedActivityDay(undefined);
    setDeckyRetroAchievementsCompactActivityDay(undefined);
    setDeckyRetroAchievementsCompactFocusTarget({ kind: "stats-back" });
    setStatsOpen(true);
  };
  const onCancel = showStats ? () => {
    setDeckyRetroAchievementsCompactFocusTarget({ kind: readDeckyQamStatsOrigin("retroachievements") });
    setStatsOpen(false);
  } : onCloseProfile;
  const providerConfig = useDeckyProviderConfig(RETROACHIEVEMENTS_PROVIDER_ID);
  const recentAchievementsCount = providerConfig?.recentAchievementsCount ?? settings.recentAchievementsCount;
  const recentlyPlayedCount = providerConfig?.recentlyPlayedCount ?? settings.recentlyPlayedCount;
  const restorationRequest = useSyncExternalStore(
    subscribeToDeckyCompactFocusRestore,
    readDeckyCompactFocusRestoreRequest,
    readDeckyCompactFocusRestoreRequest,
  );
  const handledRestorationRequest = useRef(restorationRequest);
  const focusTargetsRef = useRef(new Map<string, HTMLDivElement>());
  const [selectedActivityDay, setSelectedActivityDay] = useState(readDeckyRetroAchievementsCompactActivityDay);
  const calendarEntries = activityCalendarUnlocks ?? snapshot.activityCalendarUnlocks;
  const activityEntries = useMemo(() => mergeRetroAchievementsActivity(snapshot.recentAchievements, calendarEntries),
    [snapshot.recentAchievements, calendarEntries]);
  const modeFilteredActivity = useMemo(() => sortRetroAchievementsUnlocksNewestFirst(
    filterRetroAchievementsUnlocksByMode(
      activityEntries,
      settings.retroAchievementsAchievementMode,
    ),
  ), [activityEntries, settings.retroAchievementsAchievementMode]);
  const selectedDateActivity = useMemo(() => selectedActivityDay === undefined
    ? undefined
    : filterCompactActivityEntriesForDay(modeFilteredActivity, selectedActivityDay)
      .slice().sort((left, right) => (right.unlockedAt ?? right.achievement.unlockedAt ?? 0) - (left.unlockedAt ?? left.achievement.unlockedAt ?? 0)),
  [modeFilteredActivity, selectedActivityDay]);
  const visibleActivity = selectedDateActivity ?? modeFilteredActivity.slice(0, recentAchievementsCount);
  const activityKnownGames = useMemo(
    () => [...(profile.featuredGames ?? []), ...snapshot.recentlyPlayedGames],
    [profile.featuredGames, snapshot.recentlyPlayedGames],
  );
  const selectedDateGames = useMemo(() => selectedDateActivity === undefined
    ? undefined
    : buildCompactActivityGamesForDay(selectedDateActivity, activityKnownGames),
  [activityKnownGames, selectedDateActivity]);
  const recentlyPlayed = selectedDateGames?.map(({ game }) => game) ?? snapshot.recentlyPlayedGames.slice(0, recentlyPlayedCount);
  const heroGame = displayedUpNextGames[0];
  const [displayedHeroGameId, setDisplayedHeroGameId] = useState(heroGame?.gameId);
  const heroGameId = displayedHeroGameId ?? heroGame?.gameId;
  const homeGames = snapshot.recentlyPlayedGames.filter((game) => game.gameId !== heroGameId).slice(0, recentlyPlayedCount);
  const homeUnlocks = modeFilteredActivity.slice(0, recentAchievementsCount);
  const savedTarget = readDeckyRetroAchievementsCompactFocusTarget();
  let restorationTarget = savedTarget;
  if (savedTarget.kind === "calendar-clear" && selectedActivityDay === undefined) {
    restorationTarget = { kind: "calendar-entry" };
  } else if (savedTarget.kind === "entry") {
    restorationTarget = nativeTheme || heroGame === undefined ? { kind: "profile" }
      : { kind: "up-next", control: "recommendation", gameId: heroGame.gameId };
  } else if (savedTarget.kind === "up-next" && heroGame === undefined) {
    restorationTarget = { kind: "profile" };
  } else if (!nativeTheme && !showStats && (savedTarget.kind === "overview" || savedTarget.kind === "beaten")) {
    restorationTarget = { kind: "stats" };
  } else if (!nativeTheme && !showStats && savedTarget.kind === "game" && !homeGames.some((game) => game.gameId === savedTarget.gameId)) {
    restorationTarget = { kind: "games" };
  } else if (!nativeTheme && !showStats && savedTarget.kind === "achievement" &&
    !homeUnlocks.some((unlock) => getDeckyRetroAchievementsCompactFocusTargetKey(getDeckyRetroAchievementsCompactAchievementFocusTarget(unlock))
      === getDeckyRetroAchievementsCompactFocusTargetKey(savedTarget))) {
    restorationTarget = { kind: "activity" };
  }
  const restorationKey = getDeckyRetroAchievementsCompactFocusTargetKey(restorationTarget);
  const activityUnlockCounts = useMemo(
    () => new Map(selectedDateGames?.map(({ game, unlockCount }) => [game.gameId, unlockCount]) ?? []),
    [selectedDateGames],
  );
  const statsLocale = showStats ? readNativeSteamLocale() : undefined;
  const selectedActivityDateLabel = selectedActivityDay === undefined
    ? undefined
    : formatCompactActivityDate(selectedActivityDay, statsLocale);
  const overview = useMemo(
    () => getRetroAchievementsProfileOverviewMetrics(profile, settings.retroAchievementsAchievementMode, statsLocale),
    [profile, settings.retroAchievementsAchievementMode, statsLocale],
  );
  const isSingleModeOverview = settings.retroAchievementsAchievementMode !== "both";
  const firstModeMetricKey = overview.find((metric) => metric.mode !== undefined)?.key;
  const refreshedLabel = nativeTheme ? "RetroAchievements refreshed" : t("qamRaRefreshed");
  const refreshText = refreshedAt === undefined ? refreshedLabel : `${refreshedLabel} ${new Date(refreshedAt).toLocaleTimeString(statsLocale, { hour: "numeric", minute: "2-digit" })}`;
  const connectionMessage = connectionState === undefined ? undefined : getRetroAchievementsConnectionBanner(connectionState);
  const achievementMode = settings.retroAchievementsAchievementMode;
  const beaten = achievementMode === "hardcore"
    ? profile.beatenHardcoreCount
    : achievementMode === "softcore"
      ? profile.beatenSoftcoreCount
      : profile.beatenHardcoreCount !== undefined && profile.beatenSoftcoreCount !== undefined
        ? profile.beatenHardcoreCount + profile.beatenSoftcoreCount
        : getMetricNumber(profile, "games-beaten");
  const mastered = achievementMode === "softcore" ? 0 : profile.masteredHardcoreCount ?? profile.masteredCount;
  const modeUnlocked = getRetroAchievementsModeUnlockedCount(profile, achievementMode);
  const completion = modeUnlocked !== undefined && profile.summary.totalCount !== undefined && profile.summary.totalCount > 0
    ? Math.min(100, Math.round(modeUnlocked / profile.summary.totalCount * 100))
    : undefined;
  const homePoints = overview.find((metric) => metric.mode !== undefined);
  const remainingActivity = nativeTheme ? visibleActivity : selectedDateActivity ?? [];
  const remainingGames = nativeTheme ? recentlyPlayed : selectedDateGames?.map(({ game }) => game) ?? [];
  const recentKeys = homeUnlocks.map((unlock) => getDeckyRetroAchievementsCompactFocusTargetKey(getDeckyRetroAchievementsCompactAchievementFocusTarget(unlock)));
  const railKeys = [...homeGames.map((game) => getDeckyRetroAchievementsCompactFocusTargetKey({ kind: "game", gameId: game.gameId })), "games"];
  const rememberedRailKey = (): string | undefined => {
    const savedKey = getDeckyQamHomeRailState("retroachievements").focusedKey;
    return railKeys.find((key) => key === savedKey) ?? railKeys[0];
  };
  const heroActionKey = heroGameId === undefined ? "profile" : getDeckyRetroAchievementsCompactFocusTargetKey({
    kind: "up-next", control: "achievements", gameId: heroGameId,
  });
  const heroRecommendationKey = heroGameId === undefined ? undefined : getDeckyRetroAchievementsCompactFocusTargetKey({
    kind: "up-next", control: "recommendation", gameId: heroGameId,
  });
  const heroIdentityKey = heroGameId === undefined ? undefined : getDeckyRetroAchievementsCompactFocusTargetKey({
    kind: "up-next", control: "game", gameId: heroGameId,
  });
  const moveFocus = (event: GamepadEvent, key: string | undefined): boolean =>
    moveDeckyQamHomeFocus(event, key === undefined ? undefined : focusTargetsRef.current.get(key));
  const onRailDirection = (event: GamepadEvent, index: number): void => {
    const button = event.detail.button;
    if (button === GamepadButton.DIR_LEFT) {
      if (index === 0) moveDeckyQamHomeFocusToTab(event);
      else moveFocus(event, railKeys[index - 1]);
    }
    if (button === GamepadButton.DIR_RIGHT) moveFocus(event, railKeys[index + 1]);
    if (button === GamepadButton.DIR_UP) moveFocus(event, heroActionKey);
    if (button === GamepadButton.DIR_DOWN) moveFocus(event, recentKeys[0] ?? "activity");
  };
  const onHomeLeftDirection = (event: GamepadEvent): void => {
    if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocusToTab(event);
  };
  const onHomeUnlockDirection = (event: GamepadEvent, index: number): void => {
    onHomeLeftDirection(event);
    if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, recentKeys[index - 1] ?? rememberedRailKey());
    if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, recentKeys[index + 1] ?? "activity");
  };
  const targetProps = (target: DeckyRetroAchievementsCompactFocusTarget): CompactFocusTargetProps => {
    const key = getDeckyRetroAchievementsCompactFocusTargetKey(target);
    return {
      elementRef: (node) => {
        if (node !== null) {
          const previousNode = focusTargetsRef.current.get(key);
          focusTargetsRef.current.set(key, node);
          if (previousNode !== node && isQuickAccessVisible && key === restorationKey) {
            requestDeckySteamGamepadFocusAfterMount(node, 12);
          }
        }
      },
      onActivated: (element) => {
        setDeckyRetroAchievementsCompactFocusTarget(
          target,
          findDeckyScrollableAncestor(element)?.scrollTop ?? 0,
        );
      },
      onFocused: (element) => {
        if (!nativeTheme && !showStats && (target.kind === "game" || target.kind === "games")) getDeckyQamHomeRailState("retroachievements").focusedKey = key;
        setDeckyRetroAchievementsCompactFocusTarget(
          target,
          findDeckyScrollableAncestor(element)?.scrollTop ?? 0,
        );
      },
      preferredFocus: key === restorationKey,
    };
  };
  useLayoutEffect(() => {
    if (!isQuickAccessVisible) return;
    return requestDeckySteamGamepadFocusAfterMount(focusTargetsRef.current.get(restorationKey), 12);
  }, [isQuickAccessVisible, restorationKey]);
  useLayoutEffect(() => {
    if (!isQuickAccessVisible || handledRestorationRequest.current === restorationRequest) return;
    handledRestorationRequest.current = restorationRequest;
    const latestRestorationKey = getDeckyRetroAchievementsCompactFocusTargetKey(
      readDeckyRetroAchievementsCompactFocusTarget(),
    );
    const target = focusTargetsRef.current.get(latestRestorationKey)
      ?? focusTargetsRef.current.get(restorationKey);
    return requestDeckySteamGamepadFocusAfterMount(target, 12);
  }, [isQuickAccessVisible, restorationRequest]);
  const onOpenSettings = () => openDeckyNativeProviderSettingsModal({
    settingsProviders: [RETROACHIEVEMENTS_PROVIDER_ID],
    onClose: () => requestDeckySteamGamepadFocusAfterMount(focusTargetsRef.current.get("settings")),
  });
  const profileHeader = <DeckyCompactProfileHeader native={nativeTheme} {...(nativeTheme ? {} : { homeTitle: t("qamHomeTitle") })}
    quietSection identity={profile.identity} providerName="RetroAchievements" refreshedAt={refreshedAt}
    currentGame={activeGame !== undefined} onActivate={() => openStats("profile")} onCancel={onCancel} targetProps={targetProps({ kind: "profile" })}
    pinnedTargetProps={targetProps({ kind: "pinned-shortcut" })}
    onOpenPinned={(anchor) => openDeckyPinnedAchievementsModal({ providerId: "retroachievements", onClose: () => { requestDeckySteamGamepadFocusAfterMount(anchor); } })} />;
  const upNext = <DeckyCompactUpNextCard native={nativeTheme}
    home={!nativeTheme}
    onOpenGame={onOpenGameDetail}
    {...(savedTarget.kind === "up-next" && savedTarget.control === "game" ? { initialHomeGameId: savedTarget.gameId } : {})}
    {...(nativeTheme ? {} : {
      onHomeGameChange: setDisplayedHeroGameId,
      onHomeGameDirection: (event: GamepadEvent) => {
        if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, "profile");
      },
      onHomeActionDirection: (event: GamepadEvent) => {
        if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, rememberedRailKey());
        if (event.detail.button === GamepadButton.DIR_UP && !moveFocus(event, heroRecommendationKey)
          && !moveFocus(event, heroIdentityKey)) moveFocus(event, "profile");
      },
    })}
    providerId={RETROACHIEVEMENTS_PROVIDER_ID}
    games={displayedUpNextGames}
    {...(activeGame !== undefined ? { activeGameId: activeGame.gameId } : {})}
    achievementMode={settings.retroAchievementsAchievementMode}
    onOpenAchievementDetail={onOpenAchievementDetail}
    onOpenAchievements={onOpenGameAchievements}
    onCancel={onCancel}
    getFocusTargetProps={(control, gameId, unavailableControls = []) => {
      const saved = restorationTarget;
      const fallback = control === "achievements" && shouldRestoreCompactUpNextToAchievements(saved, gameId, unavailableControls);
      return { ...targetProps({ kind: "up-next", control, gameId }), ...(fallback ? { preferredFocus: true } : {}) };
    }}
  />;
  const renderUnlock = (unlock: RecentUnlock, homeDensity = false, homeIndex?: number): JSX.Element => {
    const focusTarget = { ...getDeckyRetroAchievementsCompactAchievementFocusTarget(unlock), ...(showStats ? { fromStats: true } : {}) };
    return <RecentAchievementRow key={getDeckyRetroAchievementsCompactFocusTargetKey(focusTarget)} unlock={unlock}
      homeDensity={homeDensity} onActivate={() => onOpenAchievementDetail({ game: unlock.game, achievement: unlock.achievement })}
      {...(homeIndex === undefined ? {} : { onGamepadDirection: (event: GamepadEvent) => onHomeUnlockDirection(event, homeIndex) })}
      onCancel={onCancel} targetProps={targetProps(focusTarget)} />;
  };
  const renderGame = (game: RecentlyPlayedGame, railIndex?: number): JSX.Element => {
    const rail = railIndex !== undefined;
    const unlockCount = rail ? undefined : activityUnlockCounts.get(game.gameId);
    return <RecentlyPlayedRow key={game.gameId} game={game} mode={achievementMode} rail={rail}
      {...(unlockCount === undefined ? {} : { activityUnlockCount: unlockCount })}
      {...(rail || selectedActivityDateLabel === undefined ? {} : { activityDateLabel: selectedActivityDateLabel })}
      {...(rail ? { onGamepadDirection: (event: GamepadEvent) => onRailDirection(event, railIndex) } : {})}
      onActivate={() => onOpenGameDetail(game)} onCancel={onCancel} targetProps={targetProps({ kind: "game", gameId: game.gameId, ...(showStats ? { fromStats: true } : {}) })} />;
  };
  return (
    <Focusable
      ref={responsiveRef}
      data-ac-ra-theme="compact"
      data-achievement-companion-ra-compact-profile="true"
      data-ac-ra-qam-home={nativeTheme ? undefined : "true"}
      data-ac-qam-home={nativeTheme ? undefined : "retroachievements"}
      data-ac-ra-qam-view={nativeTheme ? undefined : showStats ? "stats" : "home"}
      lang={statsLocale}
      {...(nativeTheme ? {} : { "flow-children": "column" })}
      navEntryPreferPosition={NavEntryPositionPreferences.PREFERRED_CHILD}
      preferredFocus
      style={nativeTheme ? raRecipes.compactProfile.root : { ...raRecipes.compactProfile.root, ...getDeckyQamProviderPalette(settings.theme) }}
    >
      {!nativeTheme || showStats ? <DeckyQamHomeStyles /> : null}
      {statusNotice}
      {statusNotice === undefined && connectionMessage !== undefined ? (
        <div style={{ ...raRecipes.card("compact", true), color: raTheme.color.danger, borderColor: raTheme.color.danger, display: "flex", flexDirection: "column", gap: 7 }}>
          <span style={raRecipes.text("compact", "metadata")}>{connectionMessage}</span>
          {connectionState?.status === "authentication-required" && onUpdateCredentials !== undefined ? (
            <CompactAction label="Update RetroAchievements credentials" primary onActivate={onUpdateCredentials} onCancel={onCancel}>Update credentials</CompactAction>
          ) : null}
        </div>
      ) : null}

      {showStats ? <div data-ac-qam-home-stats-header>
        <div data-ac-qam-home-heading><span>RetroAchievements</span><h2>{t("qamHomeStats")}</h2></div>
        <CompactAction home label={t("qamHomeTitle")} dataAttribute="profile" onActivate={onCancel} onCancel={onCancel}
          targetProps={targetProps({ kind: "stats-back" })} scrollToTopOnFocus>{t("qamHomeTitle")}</CompactAction>
      </div> : <section style={raRecipes.compactProfile.section}>
        {profileHeader}
        {nativeTheme ? upNext : null}
      </section>}

      {showStats && <DeckyMilestoneStats targetProps={targetProps({ kind: "milestones" })} onCancel={onCancel} />}
      {!nativeTheme && !showStats ? <>
        {heroGame === undefined ? null : upNext}
        <div data-ac-qam-home-stats>
          <DeckyQamHomeStat icon="trophy" label={t("points")} value={homePoints?.value ?? "—"} />
          <DeckyQamHomeStat icon="medal"
            label={t("qamRaMastered")} value={mastered?.toLocaleString() ?? "—"} />
        </div>
        <Section home title={t("qamHomeContinue")}>
          <DeckyQamHomeCoverRail provider="retroachievements">
            {homeGames.map((game, index) => renderGame(game, index))}
            <CompactAction home label={t("qamHomeAllGames")} dataAttribute="all-games" onActivate={onOpenCompletionProgress} onCancel={onCancel}
              onGamepadDirection={(event) => onRailDirection(event, homeGames.length)} targetProps={targetProps({ kind: "games" })}>
              <DeckyQamHomeAllGamesTile label={t("qamHomeAllGames")} />
            </CompactAction>
          </DeckyQamHomeCoverRail>
        </Section>
        <Section home title={t("qamHomeRecentUnlocks")}>
          {homeUnlocks.length > 0 ? homeUnlocks.map((unlock, index) => renderUnlock(unlock, true, index))
            : <DeckyQamStateCard kind="empty" title={t("qamHomeNoUnlocks")} inline />}
        </Section>
        <Section home title={t("qamHomeGoTo")}>
          <Focusable data-ac-qam-home-links flow-children="column" tabIndex={-1} noFocusRing>
            <CompactAction home label={t("qamHomeAchievementHistory")} onActivate={onOpenAchievementHistory} onCancel={onCancel}
              dataAttribute="recent-activity" targetProps={targetProps({ kind: "activity" })}
              onGamepadDirection={(event) => {
                onHomeLeftDirection(event);
                if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, recentKeys.at(-1) ?? rememberedRailKey());
                if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, "stats");
              }}>
              <DeckyQamDesignIcon name="clock" />
              <span data-ac-qam-home-link-label>{t("qamHomeAchievementHistory")}</span>
              <DeckyQamDesignIcon name="chevron-right" />
            </CompactAction>
            <CompactAction home label={t("qamHomeStats")} onActivate={openStats} onCancel={onCancel} onGamepadDirection={(event) => {
              onHomeLeftDirection(event);
              if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, "activity");
              if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, "settings");
            }} targetProps={targetProps({ kind: "stats" })}>
              <DeckyQamDesignIcon name="chart-column" />
              <span data-ac-qam-home-link-label>{t("qamHomeStats")}</span>
              <DeckyQamDesignIcon name="chevron-right" />
            </CompactAction>
            <CompactAction home label={t("qamSettings")} onActivate={onOpenSettings} onCancel={onCancel} onGamepadDirection={(event) => {
              onHomeLeftDirection(event);
              if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, "stats");
            }} targetProps={targetProps({ kind: "settings" })}>
              <DeckyQamDesignIcon name="settings" />
              <span data-ac-qam-home-link-label>{t("qamSettings")}</span>
              <DeckyQamDesignIcon name="chevron-right" />
            </CompactAction>
          </Focusable>
        </Section>
      </> : null}

      {nativeTheme || showStats ? <>
      {nativeTheme || overview.length > 0 ? <DeckyQamStatsStop label={t("qamRaOverview")} onCancel={onCancel}
        targetProps={showStats ? targetProps({ kind: "stats-overview" }) : undefined}>
        <Section home={!nativeTheme} title={nativeTheme ? "RA Overview" : t("qamRaOverview")}>
        <div data-ac-qam-stats-grid={showStats || undefined} style={showStats ? undefined : raRecipes.compactProfile.metricGrid(overview.length)}>
          {overview.map((metric) => showStats ? <DeckyQamHomeStat
            key={metric.key}
            icon={metric.key === "ratio" ? "chart-column" : metric.key === "retro-points" ? "star" : "trophy"}
            label={metric.label} value={metric.value}
            {...(metric.detail === undefined ? {} : { detail: metric.detail })}
            wide={isSingleModeOverview && metric.mode !== undefined}
          /> : (
            <OverviewMetric
              key={metric.key}
              metric={metric}
              wide={isSingleModeOverview && metric.mode !== undefined}
              focusable={nativeTheme && metric.key === firstModeMetricKey}
              onCancel={onCancel}
              {...(metric.key === firstModeMetricKey ? { targetProps: targetProps({ kind: "overview" }) } : {})}
            />
          ))}
        </div>
        </Section>
      </DeckyQamStatsStop> : null}

      <DeckyQamStatsStop label={t("qamRaGameCompletion")} onCancel={onCancel}
        targetProps={showStats ? targetProps({ kind: "stats-completion" }) : undefined}>
        <Section home={!nativeTheme} title={nativeTheme ? "Game Completion" : t("qamRaGameCompletion")}>
        <div data-ac-qam-home-completion={showStats ? "" : undefined}
          style={showStats ? { display: "grid", gap: 8 } : raRecipes.compactProfile.completionPanel}>
          <div data-ac-qam-stats-grid={showStats || undefined} style={showStats ? undefined : raRecipes.compactProfile.completionGrid}>
            {showStats ? <>
              <DeckyQamHomeStat icon="circle-check" label={t("qamRaBeaten")} value={beaten === undefined ? "—" : formatNativeSteamNumber(beaten)} />
              <DeckyQamHomeStat icon="medal" label={t("qamRaMastered")} value={mastered === undefined ? "—" : formatNativeSteamNumber(mastered)} />
            </> : <>
              <CompletionCard kind="beaten" label="Beaten" count={beaten} onCancel={onCancel} targetProps={targetProps({ kind: "beaten" })} />
              <CompletionCard kind="mastered" label="Mastered" count={mastered} />
            </>}
          </div>
          {completion !== undefined ? (
            <div style={raRecipes.compactProfile.progressCard}>
              <div style={raRecipes.compactProfile.progressHeader}>
                <span data-ac-qam-stats-caption style={raRecipes.compactProfile.progressLabel}>{nativeTheme ? "Achievement Completion" : t("qamRaAchievementCompletion")}</span>
                <span data-ac-qam-stats-caption style={raRecipes.compactProfile.progressValue}>{showStats ? formatNativeSteamPercent(completion / 100) : `${completion}%`}</span>
              </div>
              <DeckyCompletionProgressBar compact percent={completion} showCaption={false} />
            </div>
          ) : null}
        </div>
        </Section>
      </DeckyQamStatsStop>

      <DeckyCompactCalendarSection providerId="retroachievements" localized={showStats} weeks={settings.retroAchievementsCompactActivityCalendarWeeks} selectedDay={selectedActivityDay}
        onClear={() => { setSelectedActivityDay(undefined); setDeckyRetroAchievementsCompactActivityDay(undefined); }} onCancel={onCancel}
        clearTargetProps={targetProps({ kind: "calendar-clear" })}>
        <ActivityCalendar
          locale={statsLocale}
          entries={activityEntries}
          mode={settings.retroAchievementsAchievementMode}
          weeks={settings.retroAchievementsCompactActivityCalendarWeeks}
          selectedDay={selectedActivityDay}
          onSelectDay={(day) => setSelectedActivityDay((current) => {
            const nextDay = current === day ? undefined : day;
            setDeckyRetroAchievementsCompactActivityDay(nextDay);
            return nextDay;
          })}
          onCancel={onCancel}
          entryTargetProps={targetProps({ kind: "calendar-entry" })}
          targetProps={(day) => targetProps({ kind: "calendar-day", day })}
        />
      </DeckyCompactCalendarSection>

      {nativeTheme || selectedActivityDay !== undefined ? <Section home={!nativeTheme} title={nativeTheme ? "Recent Activity" : t("qamHomeRecentUnlocks")}>
        <div style={raRecipes.compactProfile.listCard}>
          <div style={raRecipes.compactProfile.listRows}>
            {remainingActivity.length > 0 ? remainingActivity.map((unlock) => renderUnlock(unlock, !nativeTheme))
              : showStats ? <DeckyQamStateCard kind="empty" title={t("qamStatsNoDailyUnlocks")} inline />
                : <div style={{ ...raRecipes.state("empty"), padding: 8, textAlign: "left" }}>No recent achievements yet.</div>}
          </div>
          {nativeTheme ? <ViewAll label="achievements" onActivate={onOpenAchievementHistory} onCancel={onCancel} dataAttribute="recent-activity" targetProps={targetProps({ kind: "activity" })} /> : null}
        </div>
      </Section> : null}

      {!nativeTheme && selectedDateGames !== undefined ? <DeckyQamHomeSection title={t("qamHomeContinue")}>
        {selectedDateGames.length ? selectedDateGames.map(({ game, unlockCount }) => <DeckyQamStatsGameRow key={game.gameId}
          progress={getRetroAchievementsModeGameProgress(game, achievementMode)}
          title={game.title} summary={t("qamStatsUnlockedCount", { count: unlockCount })}
          artwork={<DeckyRetroAchievementsGameIcon game={game} src={game.coverImageUrl ?? game.systemIconUrl} size={44} />}
          onActivate={() => onOpenGameDetail(game)} onCancel={onCancel}
          targetProps={targetProps({ kind: "game", gameId: game.gameId, fromStats: true })} />)
          : <DeckyQamStateCard kind="empty" title={t("qamStatsNoDailyGames")} inline />}
      </DeckyQamHomeSection> : null}
      {nativeTheme ? <Section title="Recently Played">
        <div style={raRecipes.compactProfile.listCard}>
          <div style={raRecipes.compactProfile.listRows}>
            {remainingGames.length > 0 ? remainingGames.map((game) => renderGame(game))
              : <div style={{ ...raRecipes.state("empty"), padding: 8, textAlign: "left" }}>No recently played games yet.</div>}
          </div>
          <ViewAll label="games" onActivate={onOpenCompletionProgress} onCancel={onCancel} targetProps={targetProps({ kind: "games" })} />
        </div>
      </Section> : null}

      </> : null}
      <div data-ac-qam-home-footer={nativeTheme ? undefined : ""} style={raRecipes.compactProfile.footer}>{refreshText}</div>
    </Focusable>
  );
}
