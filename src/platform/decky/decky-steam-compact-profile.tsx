import { DeckyMilestoneStats } from "./decky-milestone-stats";
import { DeckyCompactCalendarSection } from "./decky-compact-calendar-section";
import { openDeckyPinnedAchievementsModal } from "./decky-pinned-achievements-modal";
import { shouldRestoreCompactUpNextToAchievements } from "./decky-compact-up-next-focus";
import { Focusable, GamepadButton, NavEntryPositionPreferences, Router, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import type { DashboardSnapshot, RecentUnlock, RecentlyPlayedGame } from "@core/domain";
import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type RefCallback,
  type ReactNode,
} from "react";
import { hasMeaningfulSteamHuntersProfile, type SteamHuntersProfile } from "../../providers/steamhunters";
import { STEAM_PROVIDER_ID } from "../../providers/steam/config";
import type { SteamLibraryAchievementScanOverview } from "./providers/steam";
import { useDeckySteamProviderConfig } from "./providers/steam/config";
import { steamRecipes, steamTheme } from "./steam-theme";
import {
  achievementCompanionQamTheme as qamTheme,
  getQamActivityCalendarLegendCellStyle,
  getQamActivityCalendarLegendStyle,
  getQamCompactProfileListCardStyle,
  getQamPassiveCardFocusStyle,
  qamActivityCalendarColors,
} from "./decky-qam-theme";
import { useDeckySettings } from "./decky-settings";
import { DeckySteamHuntersIcon } from "./decky-steam-icons";
import { DeckyCompactProfileHeader } from "./decky-compact-profile-header";
import { DeckyGameArtwork } from "./decky-game-artwork";
import { DeckyCompactRecentAchievementRow } from "./decky-compact-recent-achievement-row";
import { findDeckyScrollableAncestor } from "./decky-scroll-viewport";
import {
  formatSteamPlaytimeMinutes,
} from "./decky-stat-helpers";
import { getSteamCompactGameArtworkUrl, getSteamQamCoverArtworkSources } from "./decky-steam-game-artwork";
import { getSteamCompactActionStyle, type DeckySteamCompactActionTone } from "./decky-steam-compact-action-styles";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import {
  getDeckySteamCompactFocusTargetKey,
  readDeckySteamCompactFocusRestoreRequest,
  readDeckySteamCompactFocusTarget,
  setDeckySteamCompactFocusTarget,
  subscribeToDeckySteamCompactFocusRestore,
  type DeckySteamCompactFocusTarget,
} from "./decky-steam-compact-focus-state";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { buildSteamActivityStats } from "./decky-steam-activity-data";
import {
  buildSteamActivityCalendarModel,
  type SteamActivityCalendarIntensity,
  type SteamActivityCalendarWeeks,
} from "./decky-steam-activity-calendar-model";
import { getDeckyActivityCalendarFocusDestination } from "./decky-activity-calendar-navigation";
import {
  buildSteamCompactActivityGamesForDay,
  filterSteamActivityEntriesForDay,
  getSteamActivityLocalDayTimestamp,
  STEAM_COMPACT_ACTIVITY_CALENDAR_WEEKS,
} from "./decky-steam-compact-activity-data";
import { formatCompactActivityDate, formatCompactActivityRange, formatCompactActivityWeekdays } from "./decky-compact-activity-model";
import {
  readDeckySteamCompactActivityDay,
  setDeckySteamCompactActivityDay,
} from "./decky-steam-compact-activity-state";
import chevronRightIconUrl from "./assets/chevron-right.svg";
import masteredIconUrl from "./assets/mastered.svg";
import rankPointsIconUrl from "./assets/rank-points.svg";
import starIconUrl from "./assets/star.svg";
import trophyIconUrl from "./assets/trophy-filled.svg";
import { DeckyCompactUpNextCard } from "./decky-compact-up-next-card";
import { selectDeckyCompactUpNextCandidates } from "./decky-compact-up-next-model";
import { getCompletionPercent } from "./decky-completion-progress-bar";
import type { CompactAchievementTarget } from "./decky-compact-achievement-model";
import { DeckyQamHomeAllGamesTile, DeckyQamHomeCoverRail, DeckyQamHomeSection, DeckyQamHomeStat, DeckyQamStatsGameRow, DeckyQamStatsStop, moveDeckyQamHomeFocus, moveDeckyQamHomeFocusToTab } from "./decky-qam-home";
import { getDeckyQamHomeRailState, readDeckyQamStatsOrigin, saveDeckyQamStatsOrigin } from "./decky-qam-home-rail-state";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { DeckyQamHomeStyles } from "./decky-qam-home-styles";
import { DeckyQamStateCard } from "./decky-qam-states";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { openDeckyNativeProviderSettingsModal } from "./decky-native-provider-settings-modal";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale, type NativeSteamLocale } from "./native-localization";

export type { DeckySteamCompactActionTone } from "./decky-steam-compact-action-styles";
type SteamCompactIconTone = "blue" | "gold" | "purple";
interface CompactTargetProps {
  readonly elementRef?: RefCallback<HTMLDivElement>;
  readonly onActivated: (element: HTMLElement) => void;
  readonly onFocused: (element: HTMLElement) => void;
  readonly preferredFocus: boolean;
}

export interface DeckySteamCompactProfileProps {
  readonly statusNotice?: ReactNode;
  readonly profile: DashboardSnapshot["profile"];
  readonly steamHuntersProfile: SteamHuntersProfile | undefined;
  readonly steamLibraryAchievementScanSummary?: SteamLibraryAchievementScanOverview;
  readonly activityEntries: readonly RecentUnlock[];
  readonly activityKnownGames: readonly RecentlyPlayedGame[];
  readonly recentAchievements: readonly RecentUnlock[];
  readonly recentlyPlayedGames: readonly RecentlyPlayedGame[];
  readonly upNextCandidateGames?: readonly RecentlyPlayedGame[];
  readonly refreshedAt: number | undefined;
  readonly activityCalendarWeeks?: SteamActivityCalendarWeeks;
  readonly onOpenAchievementHistory: () => void;
  readonly onOpenCompletionProgress: () => void;
  readonly onOpenAchievementDetail: (target: CompactAchievementTarget) => void;
  readonly onOpenGameDetail: (game: RecentlyPlayedGame) => void;
  readonly onOpenGameAchievements: (game: RecentlyPlayedGame, achievementId?: string) => void;
  readonly onCancel: () => void;
}

function scrollCompactViewToTop(target: HTMLElement, isStillFocused: () => boolean): void {
  const scrollable = findDeckyScrollableAncestor(target);
  if (scrollable === null) {
    return;
  }

  const resetScroll = (): void => {
    if (target.isConnected && isStillFocused()) {
      scrollable.scrollTop = 0;
    }
  };

  resetScroll();
  // Decky may apply its own focus scroll after the focus callback.
  const ownerWindow = target.ownerDocument.defaultView;
  ownerWindow?.requestAnimationFrame(() => {
    ownerWindow.requestAnimationFrame(resetScroll);
  });
}

function scrollFocusedCompactAction(
  target: HTMLElement,
  scrollToTopOnFocus: boolean,
  isStillFocused: () => boolean,
): void {
  if (scrollToTopOnFocus) {
    scrollCompactViewToTop(target, isStillFocused);
    return;
  }

  // The QAM content lives in a different browser realm from the injected
  // plugin bundle, so shared `instanceof HTMLElement` guards cannot safely
  // identify this node. Use the node's own native scrolling method.
  target.scrollIntoView({ block: "center", inline: "nearest" });
}

function getRootStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: qamTheme.compactProfileSpacing.section,
    width: "100%",
    minWidth: 0,
    padding: "0 16px 4px",
    boxSizing: "border-box",
    color: steamTheme.color.textPrimary,
    fontFamily: steamTheme.type.fontFamily,
  };
}

function getSectionStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: qamTheme.compactProfileSpacing.content,
    minWidth: 0,
  };
}

function getSectionHeaderStyle(): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    minHeight: 16,
    minWidth: 0,
  };
}

function getSectionTitleStyle(): CSSProperties {
  return {
    color: steamTheme.color.accent,
    fontSize: steamTheme.type.compact.heading,
    fontWeight: 850,
    letterSpacing: "0.055em",
    lineHeight: 1,
    textTransform: "uppercase",
  };
}

export function DeckySteamCompactAction({
  ariaLabel,
  children,
  onActivate,
  onActivated,
  onCancel,
  elementRef,
  onFocused,
  preferredFocus = false,
  scrollToTopOnFocus = false,
  style,
  tone = "row",
  dataAttributes,
  onGamepadDirection,
}: {
  readonly ariaLabel: string;
  readonly children: ReactNode;
  readonly onActivate: () => void;
  readonly onActivated?: ((target: HTMLElement) => void) | undefined;
  readonly onCancel: () => void;
  readonly elementRef?: RefCallback<HTMLDivElement> | undefined;
  readonly onFocused?: ((target: HTMLElement) => void) | undefined;
  readonly preferredFocus?: boolean | undefined;
  readonly scrollToTopOnFocus?: boolean;
  readonly style?: CSSProperties;
  readonly tone?: DeckySteamCompactActionTone;
  readonly dataAttributes?: Readonly<Record<string, string>>;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
}): JSX.Element {
  const [isFocused, setIsFocused] = useState(false);
  const actionElementRef = useRef<HTMLDivElement | null>(null);
  useDeckyVisualFocusState(actionElementRef, setIsFocused);
  const focusGeneration = useRef(0);
  const activate = (): void => {
    const target = actionElementRef.current;
    if (target !== null) {
      onActivated?.(target);
    }
    onActivate();
  };

  return (
    <Focusable
      noFocusRing
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      {...dataAttributes}
      ref={(node) => {
        actionElementRef.current = node;
        elementRef?.(node);
      }}
      preferredFocus={preferredFocus}
      onActivate={activate}
      onClick={activate}
      onCancel={onCancel}
      {...(onGamepadDirection ? { onGamepadDirection } : {})}
      onFocus={(event) => {
        const generation = ++focusGeneration.current;
        setIsFocused(true);
        scrollFocusedCompactAction(event.currentTarget, scrollToTopOnFocus, () => focusGeneration.current === generation);
        onFocused?.(event.currentTarget);
      }}
      onGamepadFocus={(event) => {
        const generation = ++focusGeneration.current;
        setIsFocused(true);
        scrollFocusedCompactAction(event.currentTarget as HTMLElement, scrollToTopOnFocus, () => focusGeneration.current === generation);
        onFocused?.(event.currentTarget as HTMLElement);
      }}
      onBlur={() => {
        focusGeneration.current += 1;
        setIsFocused(false);
      }}
      style={{ ...getSteamCompactActionStyle(tone, isFocused), ...style }}
    >
      {children}
    </Focusable>
  );
}

function getIconStyle(size: number, tone: SteamCompactIconTone = "blue"): CSSProperties {
  return {
    display: "block",
    width: size,
    height: size,
    flexShrink: 0,
    filter: tone === "gold" ? steamTheme.iconFilter.reward : tone === "purple" ? steamTheme.iconFilter.rarityPurple : steamTheme.iconFilter.accent,
  };
}

function getMetricsGridStyle(): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: qamTheme.compactProfileSpacing.item,
    minWidth: 0,
  };
}

const COMPACT_ACTIVITY_CALENDAR_COLORS: Record<SteamActivityCalendarIntensity, string> = qamActivityCalendarColors;

function moveCompactCalendarFocus(event: GamepadEvent, target: HTMLElement | null | undefined): void {
  const source = event.currentTarget as HTMLElement;
  if (!takeDeckySteamGamepadFocus(target)) return;
  event.preventDefault();
  event.stopPropagation();
  if (target !== source) playDeckySteamNavigationSound(source.ownerDocument);
}

function handleCompactCalendarDirection(event: GamepadEvent): void {
  const source = event.currentTarget as HTMLElement;
  const root = source.closest<HTMLElement>("[data-achievement-companion-steam-compact-profile]");
  const cells = Array.from(root?.querySelectorAll<HTMLElement>("[data-steam-compact-activity-calendar-day='true']") ?? []);
  const index = cells.indexOf(source);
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
      ? root?.querySelector<HTMLElement>("[data-steam-compact-profile-action='true']") ?? source
      : destination.kind === "activity"
        ? root?.querySelector<HTMLElement>("[data-steam-compact-recent-achievement='true']")
          ?? root?.querySelector<HTMLElement>("[data-ac-calendar-clear]") ?? source
        : source;
  moveCompactCalendarFocus(event, target);
}

function CompactActivityCalendarDay({ day, count, intensity, current, selected, onSelect, onCancel, targetProps, locale }: {
  readonly day: number;
  readonly count: number;
  readonly intensity: SteamActivityCalendarIntensity;
  readonly current: boolean;
  readonly selected: boolean;
  readonly onSelect: () => void;
  readonly onCancel: () => void;
  readonly targetProps: CompactTargetProps;
  readonly locale?: NativeSteamLocale | undefined;
}): JSX.Element {
  const elementRef = useRef<HTMLDivElement | null>(null);
  const dateLabel = new Date(day).toLocaleDateString(locale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const activate = (): void => {
    if (elementRef.current !== null) targetProps.onActivated(elementRef.current);
    onSelect();
  };
  return (
    <Focusable
      noFocusRing
      role="button"
      tabIndex={0}
      aria-label={`${dateLabel}, ${locale === undefined ? `${count} unlock${count === 1 ? "" : "s"}` : t("qamStatsUnlockedCount", { count }, locale)}`}
      aria-pressed={selected}
      ref={(node) => { elementRef.current = node; targetProps.elementRef?.(node); }}
      preferredFocus={targetProps.preferredFocus}
      data-steam-compact-activity-calendar-day="true"
      data-steam-compact-activity-calendar-current={current ? "true" : "false"}
      data-steam-compact-activity-calendar-selected={selected ? "true" : "false"}
      data-steam-compact-activity-calendar-count={count}
      data-steam-compact-activity-calendar-intensity={intensity}
      onActivate={activate}
      onClick={activate}
      onCancel={onCancel}
      onGamepadDirection={handleCompactCalendarDirection}
      onFocus={(event) => { event.currentTarget.scrollIntoView({ block: "center", inline: "nearest" }); targetProps.onFocused(event.currentTarget); }}
      onGamepadFocus={(event) => { (event.currentTarget as HTMLElement).scrollIntoView({ block: "center", inline: "nearest" }); targetProps.onFocused(event.currentTarget as HTMLElement); }}
      style={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        minHeight: 0,
        padding: 0,
        border: selected ? `2px solid ${steamTheme.selection.compactText}` : "2px solid transparent",
        borderRadius: 4,
        outline: "none",
        background: COMPACT_ACTIVITY_CALENDAR_COLORS[intensity],
        boxShadow: "none",
        boxSizing: "border-box",
      }}
    >{null}</Focusable>
  );
}

function getMetricStyle(): CSSProperties {
  return {
    ...steamRecipes.metricTile("compact"),
    display: "grid",
    gridTemplateColumns: "28px minmax(0, 1fr)",
    alignItems: "center",
    gap: 7,
    minHeight: 49,
    minWidth: 0,
    padding: "8px 8px",
    boxSizing: "border-box",
  };
}

function getMetricTextStyle(): CSSProperties {
  return { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, minWidth: 0, textAlign: "center" };
}

function getMetricLabelStyle(): CSSProperties {
  return {
    minWidth: 0,
    overflowWrap: "anywhere",
    whiteSpace: "normal",
    ...steamRecipes.text("compact", "metadata"),
    color: steamTheme.color.textSecondary,
    fontSize: 13,
    lineHeight: 1.12,
  };
}

function getMetricValueStyle(): CSSProperties {
  return {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    ...steamRecipes.text("compact", "title"),
    color: steamTheme.color.textPrimary,
    fontSize: 14,
    fontWeight: 800,
    lineHeight: 1.1,
  };
}

function SteamProfileMetric({
  icon,
  iconUrl,
  label,
  tone,
  value,
  rankTrend,
  onCancel,
  targetProps,
  homeDensity = false,
  homeIcon = "trophy",
}: {
  readonly icon?: ReactNode;
  readonly iconUrl?: string;
  readonly label: string;
  readonly tone: SteamCompactIconTone;
  readonly value: string;
  readonly rankTrend?: SteamHuntersProfile["globalPointsRankTrend"];
  readonly onCancel?: () => void;
  readonly targetProps?: CompactTargetProps;
  readonly homeDensity?: boolean;
  readonly homeIcon?: DeckyQamDesignIconName;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  if (homeDensity) return <DeckyQamHomeStat icon={homeIcon} label={label} value={value}
    wide={value.includes(" / ")}
    {...(rankTrend === "up" || rankTrend === "down"
      ? { trend: { direction: rankTrend, label: t(rankTrend === "up" ? "qamStatsRankUp" : "qamStatsRankDown") } }
      : {})} />;
  const content = (
    <>
      {icon ?? (iconUrl !== undefined ? <img alt="" src={iconUrl} style={getIconStyle(27, tone)} /> : null)}
      <div style={getMetricTextStyle()}>
        <div style={getMetricLabelStyle()}>{label}</div>
        <div style={getMetricValueStyle()}>
          {rankTrend === "up" || rankTrend === "down" ? <span aria-label={rankTrend === "up" ? "Rank improved" : "Rank declined"} style={{ color: rankTrend === "up" ? "#43dd7f" : "#ff5d5d", marginRight: 3 }}>{rankTrend === "up" ? "↑" : "↓"}</span> : null}
          {value}
        </div>
      </div>
    </>
  );
  if (targetProps === undefined) return <div style={getMetricStyle()}>{content}</div>;
  const focus = (element: HTMLElement): void => {
    setFocused(true);
    element.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps.onFocused(element);
  };
  return (
    <Focusable
      noFocusRing
      role="group"
      tabIndex={0}
      aria-label={`${label}, ${value}`}
      data-steam-compact-steamhunters-points={label === "Points" ? "true" : undefined}
      data-steam-compact-profile-metric="true"
      ref={(node) => targetProps.elementRef?.(node)}
      preferredFocus={targetProps.preferredFocus}
      onActivate={() => {}}
      {...(onCancel === undefined ? {} : { onCancel })}
      onFocus={(event) => focus(event.currentTarget)}
      onGamepadFocus={(event) => focus(event.currentTarget as HTMLElement)}
      onBlur={() => setFocused(false)}
      style={{ ...getMetricStyle(), outline: "none", ...getQamPassiveCardFocusStyle(focused) }}
    >
      {content}
    </Focusable>
  );
}

function getListStyle(): CSSProperties {
  return { display: "flex", flexDirection: "column", gap: qamTheme.compactProfileSpacing.item, minWidth: 0 };
}

function getListRowStyle(height: number): CSSProperties {
  return {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    alignItems: "center",
    gap: 8,
    minHeight: height,
    padding: `${qamTheme.compactProfileSpacing.rowPaddingBlock}px 8px`,
    boxSizing: "border-box",
  };
}

function getGameArtworkFallbackStyle(): CSSProperties {
  return {
    width: 34,
    height: 34,
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    border: `1px solid ${steamTheme.color.borderSubtle}`,
    borderRadius: 6,
    background: steamTheme.surface.contentStat,
    color: steamTheme.color.accent,
    fontSize: 13,
    fontWeight: 800,
    boxSizing: "border-box",
  };
}

function getRowTextStyle(): CSSProperties {
  return { display: "flex", flexDirection: "column", gap: 3, minWidth: 0 };
}

function getRowTitleStyle(): CSSProperties {
  return {
    minWidth: 0,
    overflow: "hidden",
    display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflowWrap: "anywhere",
    color: "#f1f6fa",
    fontSize: 14,
    fontWeight: 800,
    lineHeight: 1.1,
  };
}

function getRowMetaStyle(): CSSProperties {
  return {
    minWidth: 0,
    overflow: "hidden",
    display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflowWrap: "anywhere",
    color: "#83a4bc",
    fontSize: 13,
    lineHeight: 1.1,
  };
}

function getRowTrailingStyle(): CSSProperties {
  return { display: "flex", alignItems: "center", gap: 6, flexShrink: 0, minWidth: 0 };
}

function getLastPlayedStyle(): CSSProperties {
  return { maxWidth: 78, overflow: "hidden", display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflowWrap: "anywhere", color: steamTheme.color.textMuted, fontSize: 13, lineHeight: 1.1 };
}

function getPlaytimeStyle(): CSSProperties {
  return {
    maxWidth: 62,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: steamTheme.color.textSecondary,
    fontSize: 13,
    lineHeight: 1,
  };
}

function formatCount(value: number | undefined, locale?: NativeSteamLocale): string {
  return value === undefined ? "—" : locale === undefined ? value.toLocaleString() : formatNativeSteamNumber(value, locale);
}

function formatRank(value: number | undefined, locale?: NativeSteamLocale): string {
  return value === undefined ? "—" : `#${formatCount(value, locale)}`;
}

function formatRelativeTime(epochMs: number | undefined): string | undefined {
  if (epochMs === undefined) {
    return undefined;
  }

  const elapsedMs = Date.now() - epochMs;
  const absoluteMs = Math.abs(elapsedMs);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  const formatValue = (value: number, unit: Intl.RelativeTimeFormatUnit): string =>
    formatter.format(elapsedMs >= 0 ? -value : value, unit);

  if (absoluteMs < 60_000) {
    return formatValue(Math.max(1, Math.round(absoluteMs / 1000)), "second");
  }
  if (absoluteMs < 3_600_000) {
    return formatValue(Math.max(1, Math.round(absoluteMs / 60_000)), "minute");
  }
  if (absoluteMs < 86_400_000) {
    return formatValue(Math.max(1, Math.round(absoluteMs / 3_600_000)), "hour");
  }

  return formatValue(Math.max(1, Math.round(absoluteMs / 86_400_000)), "day");
}

function formatGameProgress(game: RecentlyPlayedGame): string {
  const count = game.summary.totalCount === undefined
    ? `${formatCount(game.summary.unlockedCount)} unlocked`
    : `${formatCount(game.summary.unlockedCount)} / ${formatCount(game.summary.totalCount)}`;
  return game.summary.completionPercent === undefined
    ? count
    : `${count} · ${game.summary.completionPercent}%`;
}

function formatGamePlaytime(game: RecentlyPlayedGame): string | undefined {
  return formatSteamPlaytimeMinutes(
    game.playtimeTwoWeeksMinutes ?? game.playtimeDeckForeverMinutes ?? game.playtimeForeverMinutes,
  );
}

function formatRefreshTime(epochMs: number | undefined, locale?: NativeSteamLocale): string | undefined {
  if (epochMs === undefined || !Number.isFinite(epochMs)) {
    return undefined;
  }

  return new Date(epochMs).toLocaleTimeString(locale, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function getRefreshTimestampStyle(): CSSProperties {
  return {
    width: "100%",
    paddingTop: 2,
    color: steamTheme.color.textMuted,
    fontSize: 13,
    lineHeight: 1.1,
    textAlign: "center",
  };
}

function getInitials(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "AC";
}

function SectionHeader({ title, home = false }: { readonly title: string; readonly home?: boolean }): JSX.Element {
  if (home) return <h2 data-ac-qam-home-section-title>{title}</h2>;
  return (
    <div style={getSectionHeaderStyle()}>
      <div style={getSectionTitleStyle()}>{title}</div>
    </div>
  );
}

function CompactActivityCalendar({ dayCounts, weeks, selectedDay, onSelectDay, onCancel, entryTargetProps, targetProps, locale }: {
  readonly dayCounts: ReadonlyMap<number, number>;
  readonly weeks: SteamActivityCalendarWeeks;
  readonly selectedDay: number | undefined;
  readonly onSelectDay: (day: number) => void;
  readonly onCancel: () => void;
  readonly entryTargetProps: CompactTargetProps;
  readonly targetProps: (day: number) => CompactTargetProps;
  readonly locale?: NativeSteamLocale | undefined;
}): JSX.Element {
  const [active, setActive] = useState(false);
  const [focused, setFocused] = useState(false);
  const entryRef = useRef<HTMLDivElement | null>(null);
  useDeckyVisualFocusState(entryRef, setFocused);
  const activeDayRef = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef<"entry" | "day">();
  const model = useMemo(() => buildSteamActivityCalendarModel(dayCounts, weeks), [dayCounts, weeks]);
  const today = getSteamActivityLocalDayTimestamp(Date.now());
  const start = model.days[0]?.day ?? 0;
  const focusDay = selectedDay !== undefined && model.days.some(({ day }) => day === selectedDay)
    ? selectedDay
    : today;
  const localized = locale !== undefined;
  const labels = formatCompactActivityWeekdays(locale);
  const status = selectedDay === undefined
    ? formatCompactActivityRange(weeks, localized)
    : formatCompactActivityDate(selectedDay, locale);
  const title = localized ? t("qamCalendar") : "Activity calendar";
  const enterLabel = localized ? t("qamStatsCalendarEnter") : "Press A to use";
  const exitLabel = localized ? t("qamStatsCalendarExit") : "Press B to exit";
  const enterCalendar = (): void => {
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
  return (
    <Focusable
      ref={(node) => {
        entryRef.current = node;
        entryTargetProps.elementRef?.(node);
      }}
      noFocusRing
      role="button"
      tabIndex={0}
      aria-label={`${title}, ${status}. ${active ? exitLabel : enterLabel}.`}
      data-ac-calendar-entry
      data-steam-compact-activity-calendar
      data-steam-compact-activity-calendar-weeks={weeks}
      data-steam-compact-activity-calendar-active={active ? "true" : "false"}
      data-ac-calendar-visual-focus={focused && !active ? "true" : "false"}
      preferredFocus={entryTargetProps.preferredFocus}
      onActivate={enterCalendar}
      onClick={enterCalendar}
      onCancel={active ? exitCalendar : onCancel}
      onFocus={(event) => {
        setFocused(true);
        if (active && event.target === event.currentTarget && activeDayRef.current !== null) {
          requestDeckySteamGamepadFocusAfterMount(activeDayRef.current);
          return;
        }
        entryTargetProps.onFocused(event.currentTarget);
      }}
      onGamepadFocus={(event) => {
        setFocused(true);
        const element = event.currentTarget as HTMLElement;
        if (active && event.target === event.currentTarget && activeDayRef.current !== null) {
          requestDeckySteamGamepadFocusAfterMount(activeDayRef.current);
          return;
        }
        entryTargetProps.onFocused(element);
      }}
      onBlur={() => setFocused(false)}
      style={{
        ...steamRecipes.card("compact"),
        padding: qamTheme.compactProfileSpacing.listPadding,
        minWidth: 0,
        outline: "none",
        ...(focused && !active ? { boxShadow: steamTheme.focus.compactShadow, borderColor: steamTheme.focus.border } : {}),
      }}
    >
      {!localized && <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", minHeight: 11 }}>
        <span style={{ color: selectedDay === undefined ? steamTheme.color.textMuted : steamTheme.color.accent, fontSize: 13, fontWeight: selectedDay === undefined ? 600 : 800 }}>{status}</span>
      </div>}
      <div style={{ display: "grid", gridTemplateColumns: `18px repeat(${weeks}, minmax(0, 1fr))`, gridTemplateRows: "repeat(7, minmax(0, 1fr))", width: "100%", height: 172, gap: 3, marginTop: 7 }}>
        {labels.map((label, row) => <span key={`${label}:${row}`} data-ac-qam-stats-calendar-caption={localized || undefined} style={{ gridColumn: 1, gridRow: row + 1, alignSelf: "center", color: steamTheme.color.textMuted, fontSize: 13 }}>{label}</span>)}
        {model.days.map(({ day, count, intensity }) => {
          const offset = Math.floor((day - start) / 86_400_000);
          const dayTargetProps = targetProps(day);
          return (
            <div key={day} style={{ gridColumn: Math.floor(offset / 7) + 2, gridRow: offset % 7 + 1, minWidth: 0, minHeight: 0 }}>
              {active && today !== undefined && day <= today ? <CompactActivityCalendarDay
                day={day}
                count={count}
                intensity={intensity}
                current={day === today}
                selected={day === selectedDay}
                locale={locale}
                onSelect={() => onSelectDay(day)}
                onCancel={exitCalendar}
                targetProps={{
                  ...dayTargetProps,
                  ...(day === focusDay ? { elementRef: (node) => { activeDayRef.current = node; dayTargetProps.elementRef?.(node); } } : {}),
                }}
              /> : <span aria-hidden="true" style={{ display: "block", width: "100%", height: "100%", borderRadius: 4, background: COMPACT_ACTIVITY_CALENDAR_COLORS[intensity], ...(day === selectedDay ? { boxShadow: `inset 0 0 0 2px ${steamTheme.selection.compactText}` } : {}) }} />}
            </div>
          );
        })}
      </div>
      <div data-ac-qam-stats-calendar-caption={localized || undefined} style={getQamActivityCalendarLegendStyle()}>
        <span>{localized ? t("qamStatsLess") : "Less"}</span>
        {([0, 1, 2, 3, 4] as const).map((level) => <span key={level} style={getQamActivityCalendarLegendCellStyle(level)} />)}
        <span>{localized ? t("qamStatsMore") : "More"}</span>
      </div>
      {active ? <div data-ac-qam-stats-calendar-caption={localized || undefined} style={{ marginTop: 4, color: steamTheme.color.textMuted, fontSize: 13, textAlign: "center" }}>{exitLabel}</div> : null}
    </Focusable>
  );
}

function ViewAllAction({
  ariaLabel,
  elementRef,
  onActivate,
  onActivated,
  onCancel,
  onFocused,
  preferredFocus,
}: {
  readonly ariaLabel: string;
  readonly elementRef?: RefCallback<HTMLDivElement> | undefined;
  readonly onActivate: () => void;
  readonly onActivated?: ((target: HTMLElement) => void) | undefined;
  readonly onCancel: () => void;
  readonly onFocused?: ((target: HTMLElement) => void) | undefined;
  readonly preferredFocus?: boolean | undefined;
}): JSX.Element {
  return (
    <DeckySteamCompactAction
      ariaLabel={ariaLabel}
      elementRef={elementRef}
      onActivate={onActivate}
      onActivated={onActivated}
      onCancel={onCancel}
      onFocused={onFocused}
      preferredFocus={preferredFocus}
      tone="nested"
      style={{ minHeight: 44, padding: "8px 10px" }}
    >
      <span style={{ flex: "1 1 auto", color: qamTheme.selection.compactText, fontSize: 13, fontWeight: 800, textAlign: "center" }}>
        View All
      </span>
      <img alt="" src={chevronRightIconUrl} style={getIconStyle(15)} />
    </DeckySteamCompactAction>
  );
}

function RecentAchievementItem({
  elementRef,
  recentUnlock,
  onActivate,
  onActivated,
  onCancel,
  onFocused,
  preferredFocus,
  homeDensity = false,
  onGamepadDirection,
}: {
  readonly elementRef?: RefCallback<HTMLDivElement> | undefined;
  readonly recentUnlock: RecentUnlock;
  readonly onActivate: () => void;
  readonly onActivated?: ((target: HTMLElement) => void) | undefined;
  readonly onCancel: () => void;
  readonly onFocused?: ((target: HTMLElement) => void) | undefined;
  readonly preferredFocus?: boolean | undefined;
  readonly homeDensity?: boolean;
  readonly onGamepadDirection?: (event: GamepadEvent) => void;
}): JSX.Element {
  return (
    <DeckyCompactRecentAchievementRow
      dataAttributes={{ "data-steam-compact-recent-achievement": "true" }}
      elementRef={elementRef}
      unlock={recentUnlock}
      onActivate={onActivate}
      onActivated={onActivated}
      onCancel={onCancel}
      onFocused={onFocused}
      preferredFocus={preferredFocus}
      homeDensity={homeDensity}
      {...(onGamepadDirection ? { onGamepadDirection } : {})}
      timestampText={formatRelativeTime(recentUnlock.unlockedAt ?? recentUnlock.achievement.unlockedAt)}
    />
  );
}

function RecentlyPlayedItem({
  elementRef,
  game,
  activityUnlockCount,
  activityDateLabel,
  onActivate,
  onActivated,
  onCancel,
  onFocused,
  preferredFocus,
}: {
  readonly elementRef?: RefCallback<HTMLDivElement> | undefined;
  readonly game: RecentlyPlayedGame;
  readonly activityUnlockCount?: number;
  readonly activityDateLabel?: string;
  readonly onActivate: () => void;
  readonly onActivated?: ((target: HTMLElement) => void) | undefined;
  readonly onCancel: () => void;
  readonly onFocused?: ((target: HTMLElement) => void) | undefined;
  readonly preferredFocus?: boolean | undefined;
}): JSX.Element {
  const artworkUrl = getSteamCompactGameArtworkUrl(game);
  const lastPlayed = formatRelativeTime(game.lastPlayedAt);
  const playtime = activityUnlockCount === undefined ? formatGamePlaytime(game) : undefined;
  const progress = formatGameProgress(game);
  const selectedDateActivity = activityUnlockCount === undefined || activityDateLabel === undefined
    ? undefined
    : `${activityUnlockCount.toLocaleString()} unlock${activityUnlockCount === 1 ? "" : "s"} on ${activityDateLabel}`;

  return (
    <DeckySteamCompactAction
      ariaLabel={`Open ${game.title}`}
      elementRef={elementRef}
      onActivate={onActivate}
      onActivated={onActivated}
      onCancel={onCancel}
      onFocused={onFocused}
      preferredFocus={preferredFocus}
      tone="nested"
      style={getListRowStyle(selectedDateActivity === undefined ? 50 : 62)}
    >
      {artworkUrl !== undefined || game.appid !== undefined ? (
        <DeckyGameArtwork compact {...(artworkUrl !== undefined ? { src: artworkUrl } : {})} {...(game.appid !== undefined ? { steamAppId: game.appid } : {})} size={34} title={game.title} />
      ) : (
        <span style={getGameArtworkFallbackStyle()}>{getInitials(game.title)}</span>
      )}
      <span style={getRowTextStyle()}>
        <span style={getRowTitleStyle()}>{game.title}</span>
        <span style={getRowMetaStyle()}>{progress}</span>
        {selectedDateActivity !== undefined ? <span style={getRowMetaStyle()}>{selectedDateActivity}</span> : null}
      </span>
      <span style={getRowTrailingStyle()}>
        {lastPlayed !== undefined || playtime !== undefined ? (
          <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 3, minWidth: 0 }}>
            {lastPlayed !== undefined ? <span style={getLastPlayedStyle()}>{lastPlayed}</span> : null}
            {playtime !== undefined ? <span style={getPlaytimeStyle()}>{playtime}</span> : null}
          </span>
        ) : null}
        <img alt="" src={chevronRightIconUrl} style={getIconStyle(17)} />
      </span>
    </DeckySteamCompactAction>
  );
}

function EmptyListRow({ label }: { readonly label: string }): JSX.Element {
  return (
    <div style={{ ...getListRowStyle(42), gridTemplateColumns: "minmax(0, 1fr)" }}>
      <span style={getRowMetaStyle()}>{label}</span>
    </div>
  );
}

export function DeckySteamCompactProfile({
  statusNotice,
  profile,
  steamHuntersProfile,
  steamLibraryAchievementScanSummary,
  activityEntries,
  activityKnownGames,
  recentAchievements,
  recentlyPlayedGames,
  upNextCandidateGames,
  refreshedAt,
  activityCalendarWeeks,
  onOpenAchievementHistory,
  onOpenCompletionProgress,
  onOpenAchievementDetail,
  onOpenGameDetail,
  onOpenGameAchievements,
  onCancel: onCloseProfile,
}: DeckySteamCompactProfileProps): JSX.Element {
  const settings = useDeckySettings();
  const providerConfig = useDeckySteamProviderConfig(STEAM_PROVIDER_ID);
  const recentlyPlayedCount = providerConfig?.recentlyPlayedCount ?? settings.recentlyPlayedCount;
  const nativeTheme = settings.theme === "ac-steam-decky";
  const responsiveRef = useDeckyResponsiveSurface<HTMLDivElement>("qam");
  const [statsOpen, setStatsOpen] = useState(() => {
    const target = readDeckySteamCompactFocusTarget();
    return target.kind.startsWith("stats-") || target.kind === "milestones" || target.kind.startsWith("calendar") || ("fromStats" in target && target.fromStats === true);
  });
  const showStats = statsOpen;
  const statsLocale = showStats ? readNativeSteamLocale() : undefined;
  const onCancel = showStats ? () => {
    setDeckySteamCompactFocusTarget({ kind: readDeckyQamStatsOrigin("steam") });
    setStatsOpen(false);
  } : onCloseProfile;
  const upNextGames = upNextCandidateGames ?? recentlyPlayedGames;
  const runningAppId = nativeTheme ? undefined : Router?.MainRunningApp?.appid;
  const activeGame = runningAppId === undefined ? undefined : [...upNextGames, ...recentlyPlayedGames]
    .find((game) => game.appid !== undefined && String(game.appid) === String(runningAppId));
  const homeCandidates = useMemo(() => activeGame === undefined ? upNextGames : [activeGame, ...upNextGames.filter((game) => game.gameId !== activeGame.gameId)], [activeGame, upNextGames]);
  const firstCandidate = selectDeckyCompactUpNextCandidates({
    providerId: "steam", games: homeCandidates, ...(activeGame === undefined ? {} : { activeGameId: activeGame.gameId }),
  })[0];
  const [displayedHeroGameId, setDisplayedHeroGameId] = useState(firstCandidate?.gameId);
  const heroGameId = displayedHeroGameId ?? firstCandidate?.gameId;
  const homeGames = recentlyPlayedGames.filter((game) => game.gameId !== heroGameId).slice(0, recentlyPlayedCount);
  const homeUnlocks = recentAchievements;
  const showSteamHuntersProfile = settings.steamHuntersPersonalDataEnabled
    && hasMeaningfulSteamHuntersProfile(steamHuntersProfile)
    && [
      steamHuntersProfile?.points,
      steamHuntersProfile?.globalPointsRank,
      steamHuntersProfile?.legendaryAchievements,
      steamHuntersProfile?.completedGames,
    ].some((value) => value !== undefined && value > 0);
  const scannedAchievements = steamLibraryAchievementScanSummary !== undefined
    && steamLibraryAchievementScanSummary.scannedGameCount > 0
    && steamLibraryAchievementScanSummary.gamesWithAchievements > 0
    && steamLibraryAchievementScanSummary.totalAchievements > 0;
  const hasOwnedGames = (steamLibraryAchievementScanSummary?.ownedGameCount ?? 0) > 0;
  const showSteamLibraryFallback = !showSteamHuntersProfile && (scannedAchievements || hasOwnedGames);
  const effectiveActivityCalendarWeeks = activityCalendarWeeks ?? settings.steamCompactActivityCalendarWeeks ?? STEAM_COMPACT_ACTIVITY_CALENDAR_WEEKS;
  const isQuickAccessVisible = useQuickAccessVisible();
  const restorationRequest = useSyncExternalStore(
    subscribeToDeckySteamCompactFocusRestore,
    readDeckySteamCompactFocusRestoreRequest,
    readDeckySteamCompactFocusRestoreRequest,
  );
  const handledRestorationRequest = useRef(restorationRequest);
  const currentRestorationTarget = readDeckySteamCompactFocusTarget();
  let restorationTarget = currentRestorationTarget;
  if (currentRestorationTarget.kind === "entry") {
    restorationTarget = nativeTheme || heroGameId === undefined ? { kind: "profile" }
      : { kind: "up-next", control: "recommendation", gameId: heroGameId };
  } else if (currentRestorationTarget.kind === "up-next" && upNextGames.length === 0 && activeGame === undefined) {
    restorationTarget = { kind: "profile" };
  } else if (currentRestorationTarget.kind === "steamhunters-points" && !showSteamHuntersProfile) {
    restorationTarget = { kind: nativeTheme && showSteamLibraryFallback ? "steam-profile-metric" : "profile" };
  } else if (currentRestorationTarget.kind === "steam-profile-metric" && !showSteamLibraryFallback) {
    restorationTarget = { kind: nativeTheme && showSteamHuntersProfile ? "steamhunters-points" : "profile" };
  } else if (!nativeTheme && !showStats && (currentRestorationTarget.kind === "steamhunters-points" || currentRestorationTarget.kind === "steam-profile-metric")) {
    restorationTarget = { kind: "stats" };
  } else if (!nativeTheme && !showStats && currentRestorationTarget.kind === "game" && !homeGames.some((game) => game.gameId === currentRestorationTarget.gameId)) {
    restorationTarget = { kind: "games" };
  } else if (!nativeTheme && !showStats && currentRestorationTarget.kind === "achievement" &&
    !homeUnlocks.some(({ game, achievement }) => game.gameId === currentRestorationTarget.gameId && achievement.achievementId === currentRestorationTarget.achievementId)) {
    restorationTarget = { kind: "activity" };
  }
  const restorationKey = getDeckySteamCompactFocusTargetKey(restorationTarget.kind === "calendar-clear" && readDeckySteamCompactActivityDay() === undefined
    ? { kind: "calendar-entry" } : restorationTarget);
  const focusTargetsRef = useRef(new Map<string, HTMLDivElement>());
  const refreshTime = formatRefreshTime(refreshedAt, statsLocale);
  const [selectedActivityDay, setSelectedActivityDay] = useState(readDeckySteamCompactActivityDay);
  const activityStats = useMemo(() => buildSteamActivityStats(activityEntries), [activityEntries]);
  const visibleAchievements = useMemo(
    () => selectedActivityDay === undefined
      ? recentAchievements
      : filterSteamActivityEntriesForDay(activityEntries, selectedActivityDay),
    [activityEntries, recentAchievements, selectedActivityDay],
  );
  const filteredActivityGames = useMemo(
    () => selectedActivityDay === undefined
      ? undefined
      : buildSteamCompactActivityGamesForDay(visibleAchievements, activityKnownGames),
    [activityKnownGames, selectedActivityDay, visibleAchievements],
  );
  const visibleGames = filteredActivityGames?.map(({ game }) => game) ?? recentlyPlayedGames;
  const activityUnlockCounts = useMemo(
    () => new Map(filteredActivityGames?.map(({ game, unlockCount }) => [game.gameId, unlockCount]) ?? []),
    [filteredActivityGames],
  );
  const selectedActivityDateLabel = selectedActivityDay === undefined
    ? undefined
    : formatCompactActivityDate(selectedActivityDay, statsLocale);
  const selectActivityDay = (day: number): void => {
    const nextDay = selectedActivityDay === day ? undefined : day;
    setSelectedActivityDay(nextDay);
    setDeckySteamCompactActivityDay(nextDay);
  };
  const targetProps = (target: DeckySteamCompactFocusTarget): {
    readonly elementRef?: RefCallback<HTMLDivElement>;
    readonly onActivated: (element: HTMLElement) => void;
    readonly onFocused: (element: HTMLElement) => void;
    readonly preferredFocus: boolean;
  } => {
    const key = getDeckySteamCompactFocusTargetKey(target);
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
        const scrollTop = findDeckyScrollableAncestor(element)?.scrollTop ?? 0;
        setDeckySteamCompactFocusTarget(target, scrollTop);
      },
      onFocused: (element) => {
        if (!nativeTheme && !showStats && (target.kind === "game" || target.kind === "games")) getDeckyQamHomeRailState("steam").focusedKey = key;
        const scrollTop = findDeckyScrollableAncestor(element)?.scrollTop ?? 0;
        setDeckySteamCompactFocusTarget(target, scrollTop);
      },
      preferredFocus: key === restorationKey,
    };
  };

  useLayoutEffect(() => {
    if (!isQuickAccessVisible) {
      return;
    }
    return requestDeckySteamGamepadFocusAfterMount(focusTargetsRef.current.get(restorationKey), 12);
  }, [isQuickAccessVisible, restorationKey]);

  useLayoutEffect(() => {
    if (
      !isQuickAccessVisible
      || handledRestorationRequest.current === restorationRequest
    ) {
      return;
    }
    handledRestorationRequest.current = restorationRequest;
    const latestRestorationKey = getDeckySteamCompactFocusTargetKey(readDeckySteamCompactFocusTarget());
    const target = focusTargetsRef.current.get(latestRestorationKey)
      ?? focusTargetsRef.current.get(restorationKey);
    if (target === undefined) {
      return;
    }
    return requestDeckySteamGamepadFocusAfterMount(target, 12);
  }, [isQuickAccessVisible, restorationRequest]);

  useLayoutEffect(() => {
    if (selectedActivityDay === undefined) {
      return;
    }
    const isVisible = buildSteamActivityCalendarModel(activityStats.dayCounts, effectiveActivityCalendarWeeks)
      .days.some(({ day }) => day === selectedActivityDay);
    if (!isVisible) {
      setSelectedActivityDay(undefined);
      setDeckySteamCompactActivityDay(undefined);
    }
  }, [activityStats.dayCounts, effectiveActivityCalendarWeeks, selectedActivityDay]);

  const railKeys = [...homeGames.map((game) => getDeckySteamCompactFocusTargetKey({ kind: "game", gameId: game.gameId })), "games"];
  const recentKeys = homeUnlocks.map(({ game, achievement }) => getDeckySteamCompactFocusTargetKey({
    kind: "achievement", gameId: game.gameId, achievementId: achievement.achievementId,
  }));
  const moveFocus = (event: GamepadEvent, key: string | undefined): boolean =>
    moveDeckyQamHomeFocus(event, key === undefined ? undefined : focusTargetsRef.current.get(key));
  const heroFocusKey = (control: "achievements" | "recommendation" | "game"): string | undefined =>
    heroGameId === undefined ? undefined : getDeckySteamCompactFocusTargetKey({ kind: "up-next", control, gameId: heroGameId });
  const onRailDirection = (event: GamepadEvent, index: number): void => {
    const button = event.detail.button;
    if (button === GamepadButton.DIR_LEFT) {
      if (index === 0) moveDeckyQamHomeFocusToTab(event);
      else moveFocus(event, railKeys[index - 1]);
    }
    if (button === GamepadButton.DIR_RIGHT) moveFocus(event, railKeys[index + 1]);
    if (button === GamepadButton.DIR_UP) moveFocus(event, heroFocusKey("achievements") ?? "profile");
    if (button === GamepadButton.DIR_DOWN) moveFocus(event, recentKeys[0] ?? "activity");
  };
  const rememberedRailKey = (): string | undefined => {
    const savedKey = getDeckyQamHomeRailState("steam").focusedKey;
    return railKeys.find((key) => key === savedKey) ?? railKeys[0];
  };
  const openStats = (origin: "stats" | "profile" = "stats"): void => {
    saveDeckyQamStatsOrigin("steam", origin);
    setSelectedActivityDay(undefined);
    setDeckySteamCompactActivityDay(undefined);
    setDeckySteamCompactFocusTarget({ kind: "stats-back" });
    setStatsOpen(true);
  };
  const openSettings = (): void => openDeckyNativeProviderSettingsModal({
    settingsProviders: ["steam"],
    onClose: () => requestDeckySteamGamepadFocusAfterMount(focusTargetsRef.current.get("settings")),
  });
  const homeActions = [
    { kind: "activity", label: t("qamHomeAchievementHistory"), icon: "clock", onActivate: onOpenAchievementHistory },
    { kind: "stats", label: t("qamHomeStats"), icon: "chart-column", onActivate: openStats },
    { kind: "settings", label: t("qamSettings"), icon: "settings", onActivate: openSettings },
  ] as const;
  const renderUnlock = (recentUnlock: RecentUnlock, homeIndex?: number): JSX.Element => {
    const { game, achievement } = recentUnlock;
    const home = homeIndex !== undefined;
    return <RecentAchievementItem
      key={`${game.gameId}:${achievement.achievementId}`}
      recentUnlock={recentUnlock}
      homeDensity={home || showStats}
      onActivate={() => onOpenAchievementDetail({ game, achievement })}
      onCancel={onCancel}
      {...(home ? { onGamepadDirection: (event: GamepadEvent) => {
        if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocusToTab(event);
        if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, recentKeys[homeIndex - 1] ?? rememberedRailKey());
        if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, recentKeys[homeIndex + 1] ?? "activity");
      } } : {})}
      {...targetProps({ kind: "achievement", gameId: game.gameId, achievementId: achievement.achievementId, ...(showStats ? { fromStats: true } : {}) })}
    />;
  };
  const personalSteamHunters = settings.steamHuntersPersonalDataEnabled ? steamHuntersProfile : undefined;
  const lifetimeUnlocked = scannedAchievements ? steamLibraryAchievementScanSummary.unlockedAchievements : personalSteamHunters?.achievements;
  const recentUnlocked = profile.summary.totalCount !== undefined || profile.summary.unlockedCount > 0 ? profile.summary.unlockedCount : undefined;
  const unlocked = lifetimeUnlocked ?? recentUnlocked;
  const unlockedLabel = lifetimeUnlocked === undefined && recentUnlocked !== undefined ? t("qamHomeRecentGamesUnlocked") : t("qamHomeUnlocked");
  const perfectCount = scannedAchievements ? steamLibraryAchievementScanSummary.perfectGames : personalSteamHunters?.perfectedGames;
  const completedGames = personalSteamHunters?.completedGames;
  const secondStat = perfectCount !== undefined ? { label: t("qamHomePerfectGames"), value: perfectCount }
    : completedGames !== undefined ? { label: t("qamHomeCompletedGames"), value: completedGames }
      : { label: t("qamHomeOwnedGames"), value: steamLibraryAchievementScanSummary?.ownedGameCount ?? profile.ownedGameCount };

  return (
    <Focusable
      ref={responsiveRef}
      data-ac-steam-theme="compact"
      data-achievement-companion-steam-compact-profile
      data-ac-qam-home={nativeTheme ? undefined : "steam"}
      data-ac-qam-view={nativeTheme ? undefined : showStats ? "stats" : "home"}
      lang={statsLocale}
      {...(nativeTheme ? {} : { "flow-children": "column" })}
      navEntryPreferPosition={NavEntryPositionPreferences.PREFERRED_CHILD}
      preferredFocus
      style={nativeTheme ? getRootStyle() : { ...getRootStyle(), ...getDeckyQamProviderPalette(settings.theme) }}
    >
      {!nativeTheme || showStats ? <DeckyQamHomeStyles /> : null}
      {statusNotice}
      {showStats ? <div data-ac-qam-home-stats-header>
        <div data-ac-qam-home-heading><span>Steam</span><h2>{t("qamHomeStats")}</h2></div>
        <DeckySteamCompactAction ariaLabel={t("qamHomeTitle")} onActivate={onCancel} onCancel={onCancel} scrollToTopOnFocus
          dataAttributes={{ "data-ac-qam-home-control": "", "data-steam-compact-profile-action": "true" }}
          {...targetProps({ kind: "stats-back" })}>{t("qamHomeTitle")}</DeckySteamCompactAction>
      </div> : <section data-ac-qam-home-header={nativeTheme ? undefined : ""} style={nativeTheme ? getSectionStyle() : undefined}>
        <DeckyCompactProfileHeader native={nativeTheme} identity={profile.identity} providerName="Steam" refreshedAt={refreshedAt}
          {...(nativeTheme ? {} : { homeTitle: t("qamHomeTitle"), quietSection: true })}
          onActivate={() => openStats("profile")} onCancel={onCancel} targetProps={targetProps({ kind: "profile" })}
          pinnedTargetProps={targetProps({ kind: "pinned-shortcut" })}
          onOpenPinned={(anchor) => openDeckyPinnedAchievementsModal({ providerId: "steam", onClose: () => { requestDeckySteamGamepadFocusAfterMount(anchor); } })} />

        <DeckyCompactUpNextCard native={nativeTheme}
          home={!nativeTheme}
          providerId="steam"
          games={homeCandidates}
          onOpenGame={onOpenGameDetail}
          {...(currentRestorationTarget.kind === "up-next" && currentRestorationTarget.control === "game"
            ? { initialHomeGameId: currentRestorationTarget.gameId } : {})}
          {...(activeGame === undefined ? {} : { activeGameId: activeGame.gameId })}
          {...(nativeTheme ? {} : {
            onHomeGameChange: setDisplayedHeroGameId,
            onHomeGameDirection: (event: GamepadEvent) => {
              if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, "profile");
            },
            onHomeActionDirection: (event: GamepadEvent) => {
              if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, rememberedRailKey());
              if (event.detail.button === GamepadButton.DIR_UP && !moveFocus(event, heroFocusKey("recommendation"))
                && !moveFocus(event, heroFocusKey("game"))) moveFocus(event, "profile");
            },
          })}
          achievementMode={settings.retroAchievementsAchievementMode}
          onOpenAchievementDetail={onOpenAchievementDetail}
          onOpenAchievements={onOpenGameAchievements}
          onCancel={onCancel}
          getFocusTargetProps={(control, gameId, unavailableControls = []) => {
            const openingHero = !nativeTheme && currentRestorationTarget.kind === "entry" && gameId !== "";
            const saved = openingHero ? { kind: "up-next", control: "recommendation" as const, gameId }
              : nativeTheme ? readDeckySteamCompactFocusTarget() : restorationTarget;
            const fallback = control === "achievements" && shouldRestoreCompactUpNextToAchievements(saved, gameId, unavailableControls);
            const preferRecommendation = openingHero && control === "recommendation";
            return { ...targetProps({ kind: "up-next", control, gameId }), ...(fallback || preferRecommendation ? { preferredFocus: true } : {}) };
          }}
        />
      </section>}

      {showStats && <DeckyMilestoneStats targetProps={targetProps({ kind: "milestones" })} onCancel={onCancel} />}
      {!nativeTheme && !showStats ? <>
        <div data-ac-qam-home-stats>
          <DeckyQamHomeStat icon="trophy" label={unlockedLabel} value={unlocked === undefined ? "—" : formatNativeSteamNumber(unlocked)} />
          <DeckyQamHomeStat icon={perfectCount !== undefined || completedGames !== undefined ? "medal" : "library"}
            label={secondStat.label} value={secondStat.value === undefined ? "—" : formatNativeSteamNumber(secondStat.value)} />
        </div>
        <DeckyQamHomeSection title={t("qamHomeContinue")}>
          <DeckyQamHomeCoverRail provider="steam">
            {homeGames.map((game, index) => {
              const { unlockedCount, totalCount } = game.summary;
              const percent = getCompletionPercent(game.summary);
              const count = totalCount === undefined ? undefined : `${formatNativeSteamNumber(unlockedCount)} / ${formatNativeSteamNumber(totalCount)}`;
              return <DeckySteamCompactAction key={game.gameId} ariaLabel={count === undefined ? game.title : `${game.title}, ${count}`}
                onActivate={() => onOpenGameDetail(game)} onCancel={onCancel} onGamepadDirection={(event) => onRailDirection(event, index)}
                dataAttributes={{ "data-ac-qam-home-cover": "", "data-steam-compact-recent-game": "" }}
                {...targetProps({ kind: "game", gameId: game.gameId })}>
                <span data-ac-qam-home-cover-art data-award={percent === 100 ? "perfected" : undefined}>
                  <DeckyGameArtwork compact fluid frameless size={84} title={game.title} {...getSteamQamCoverArtworkSources(game)}
                    {...(game.appid === undefined ? {} : { steamAppId: game.appid })} />
                  {percent === undefined ? null : <span data-ac-qam-home-cover-progress aria-hidden="true"><span style={{ width: `${percent}%` }} /></span>}
                </span>
                <span data-ac-qam-home-cover-title title={game.title}>{game.title}</span>
                {count === undefined ? null : <span data-ac-qam-home-cover-meta>{count}</span>}
              </DeckySteamCompactAction>;
            })}
            <DeckySteamCompactAction ariaLabel={t("qamHomeAllGames")} onActivate={onOpenCompletionProgress} onCancel={onCancel}
              onGamepadDirection={(event) => onRailDirection(event, homeGames.length)}
              dataAttributes={{ "data-ac-qam-home-control": "", "data-ac-qam-home-all-games": "" }} {...targetProps({ kind: "games" })}>
              <DeckyQamHomeAllGamesTile label={t("qamHomeAllGames")} />
            </DeckySteamCompactAction>
          </DeckyQamHomeCoverRail>
        </DeckyQamHomeSection>
        <DeckyQamHomeSection title={t("qamHomeRecentUnlocks")}>
          {homeUnlocks.length ? homeUnlocks.map(renderUnlock) : <DeckyQamStateCard kind="empty" title={t("qamHomeNoUnlocks")} inline />}
        </DeckyQamHomeSection>
        <DeckyQamHomeSection title={t("qamHomeGoTo")}>
          <Focusable data-ac-qam-home-links flow-children="column" tabIndex={-1} noFocusRing>
            {homeActions.map(({ kind, label, icon, onActivate }, index) => <DeckySteamCompactAction key={kind} ariaLabel={label}
              onActivate={onActivate} onCancel={onCancel} dataAttributes={{ "data-ac-qam-home-control": "" }}
              onGamepadDirection={(event) => {
                if (event.detail.button === GamepadButton.DIR_LEFT) moveDeckyQamHomeFocusToTab(event);
                if (event.detail.button === GamepadButton.DIR_UP) moveFocus(event, homeActions[index - 1]?.kind ?? recentKeys.at(-1) ?? rememberedRailKey());
                if (event.detail.button === GamepadButton.DIR_DOWN) moveFocus(event, homeActions[index + 1]?.kind);
              }}
              {...targetProps({ kind })}>
              <DeckyQamDesignIcon name={icon} /><span data-ac-qam-home-link-label>{label}</span><DeckyQamDesignIcon name="chevron-right" />
            </DeckySteamCompactAction>)}
          </Focusable>
        </DeckyQamHomeSection>
      </> : null}

      {nativeTheme || showStats ? <>
      <DeckyQamStatsStop label={t(showSteamHuntersProfile ? "qamStatsSteamHunters" : "qamStatsLibraryScan")} onCancel={onCancel}
        targetProps={showStats && (showSteamHuntersProfile || showSteamLibraryFallback) ? targetProps({ kind: "stats-overview" }) : undefined}>
      {showSteamHuntersProfile ? <section style={getSectionStyle()}>
        <SectionHeader title={showStats ? t("qamStatsSteamHunters") : "SteamHunters Profile"} home={showStats} />
        <div data-ac-qam-stats-grid={showStats || undefined} style={showStats ? undefined : getMetricsGridStyle()}>
          <SteamProfileMetric
            icon={<DeckySteamHuntersIcon color={steamTheme.color.accent} size={showStats ? 16 : 27} />}
            label={showStats ? t("points") : "Points"}
            tone="gold"
            value={formatCount(steamHuntersProfile?.points, statsLocale)}
            onCancel={onCancel}
            {...(showStats ? { homeDensity: true } : { targetProps: targetProps({ kind: "steamhunters-points" }) })}
          />
          <SteamProfileMetric
            iconUrl={rankPointsIconUrl}
            label={showStats ? t("qamStatsPointsRank") : "Points Rank"}
            tone="blue"
            value={formatRank(steamHuntersProfile?.globalPointsRank, statsLocale)}
            rankTrend={steamHuntersProfile?.globalPointsRankTrend}
            homeDensity={showStats}
            homeIcon="chart-column"
          />
          <SteamProfileMetric
            iconUrl={masteredIconUrl}
            label={showStats ? t("qamStatsLegendary") : "Legendary Unlocks"}
            tone="gold"
            value={formatCount(steamHuntersProfile?.legendaryAchievements, statsLocale)}
            homeDensity={showStats}
            homeIcon="star"
          />
          <SteamProfileMetric
            iconUrl={starIconUrl}
            label={showStats ? t("qamHomeCompletedGames") : "Completed Games"}
            tone="gold"
            value={formatCount(steamHuntersProfile?.completedGames, statsLocale)}
            homeDensity={showStats}
            homeIcon="medal"
          />
        </div>
      </section> : showSteamLibraryFallback ? <section style={getSectionStyle()}>
        <SectionHeader title={showStats ? t("qamStatsLibraryScan") : "Steam Library Scan"} home={showStats} />
        <div data-ac-qam-stats-grid={showStats || undefined} style={showStats ? undefined : getMetricsGridStyle()}>
          {scannedAchievements ? <SteamProfileMetric
            iconUrl={trophyIconUrl}
            label={showStats ? t("achievements") : "Achievements"}
            tone="blue"
            value={`${formatCount(steamLibraryAchievementScanSummary?.unlockedAchievements, statsLocale)} / ${formatCount(steamLibraryAchievementScanSummary?.totalAchievements, statsLocale)}`}
            onCancel={onCancel}
            {...(showStats ? { homeDensity: true } : { targetProps: targetProps({ kind: "steam-profile-metric" }) })}
          /> : hasOwnedGames ? <SteamProfileMetric
            iconUrl={starIconUrl}
            label={showStats ? t("qamHomeOwnedGames") : "Owned Games"}
            tone="blue"
            value={formatCount(steamLibraryAchievementScanSummary?.ownedGameCount, statsLocale)}
            onCancel={onCancel}
            {...(showStats ? { homeDensity: true } : { targetProps: targetProps({ kind: "steam-profile-metric" }) })}
          /> : null}
          {scannedAchievements ? <>
            <SteamProfileMetric iconUrl={masteredIconUrl} label={showStats ? t("qamStatsPerfect") : "Perfect Games"} tone="gold" value={formatCount(steamLibraryAchievementScanSummary?.perfectGames, statsLocale)} homeDensity={showStats} homeIcon="medal" />
            <SteamProfileMetric iconUrl={trophyIconUrl} label={showStats ? t("qamStatsCompletion") : "Completion"} tone="blue"
              value={showStats ? formatNativeSteamPercent(steamLibraryAchievementScanSummary!.completionPercent / 100) : `${steamLibraryAchievementScanSummary!.completionPercent}%`} homeDensity={showStats} homeIcon="target" />
          </> : null}
          {scannedAchievements && hasOwnedGames ? <SteamProfileMetric iconUrl={starIconUrl} label={showStats ? t("qamHomeOwnedGames") : "Owned Games"} tone="blue" value={formatCount(steamLibraryAchievementScanSummary?.ownedGameCount, statsLocale)} homeDensity={showStats} /> : null}
        </div>
      </section> : null}

      </DeckyQamStatsStop>
      <DeckyCompactCalendarSection providerId="steam" localized={showStats} weeks={effectiveActivityCalendarWeeks} selectedDay={selectedActivityDay}
        onClear={() => { setSelectedActivityDay(undefined); setDeckySteamCompactActivityDay(undefined); }} onCancel={onCancel}
        clearTargetProps={targetProps({ kind: "calendar-clear" })}>
        <CompactActivityCalendar
          locale={statsLocale}
          dayCounts={activityStats.dayCounts}
          weeks={effectiveActivityCalendarWeeks}
          selectedDay={selectedActivityDay}
          onSelectDay={selectActivityDay}
          onCancel={onCancel}
          entryTargetProps={targetProps({ kind: "calendar-entry" })}
          targetProps={(day) => targetProps({ kind: "calendar", day })}
        />
      </DeckyCompactCalendarSection>

      {nativeTheme || selectedActivityDay !== undefined ? <section style={getSectionStyle()}>
        <SectionHeader title={showStats ? t("qamHomeRecentUnlocks") : "Recent Activity"} home={showStats} />
        <div style={getQamCompactProfileListCardStyle()}>
          <div data-steam-compact-recent-activity-count={visibleAchievements.length} style={getListStyle()}>
            {visibleAchievements.length > 0 ? visibleAchievements.map((unlock) => renderUnlock(unlock))
              : showStats ? <DeckyQamStateCard kind="empty" title={t("qamStatsNoDailyUnlocks")} inline />
                : <EmptyListRow label={selectedActivityDay === undefined ? "No recent achievements yet." : "No achievements unlocked on this date."} />}
          </div>
          {nativeTheme ? <ViewAllAction
            ariaLabel="View all recent Steam achievements"
            onActivate={onOpenAchievementHistory}
            onCancel={onCancel}
            {...targetProps({ kind: "activity" })}
          /> : null}
        </div>
      </section> : null}

      {!nativeTheme && filteredActivityGames !== undefined ? <DeckyQamHomeSection title={t("qamHomeContinue")}>
        {filteredActivityGames.length ? filteredActivityGames.map(({ game, unlockCount }) => <DeckyQamStatsGameRow key={game.gameId}
          progress={game.summary}
          title={game.title} summary={t("qamStatsUnlockedCount", { count: unlockCount })}
          artwork={<DeckyGameArtwork compact frameless {...getSteamQamCoverArtworkSources(game)}
            {...(game.appid === undefined ? {} : { steamAppId: game.appid })} size={44} title={game.title} />}
          onActivate={() => onOpenGameDetail(game)} onCancel={onCancel}
          targetProps={targetProps({ kind: "game", gameId: game.gameId, fromStats: true })} />)
          : <DeckyQamStateCard kind="empty" title={t("qamStatsNoDailyGames")} inline />}
      </DeckyQamHomeSection> : null}
      {nativeTheme ? <section style={getSectionStyle()}>
        <SectionHeader title="Recently Played" />
        <div style={getQamCompactProfileListCardStyle()}>
          <div data-steam-compact-recently-played-count={visibleGames.length} style={getListStyle()}>
            {visibleGames.length > 0 ? visibleGames.map((game) => (
              <RecentlyPlayedItem
                key={game.gameId}
                game={game}
                {...(activityUnlockCounts.has(game.gameId)
                  ? {
                      activityUnlockCount: activityUnlockCounts.get(game.gameId)!,
                      ...(selectedActivityDateLabel !== undefined ? { activityDateLabel: selectedActivityDateLabel } : {}),
                    }
                  : {})}
                onActivate={() => onOpenGameDetail(game)}
                onCancel={onCancel}
                {...targetProps({ kind: "game", gameId: game.gameId, ...(showStats ? { fromStats: true } : {}) })}
              />
            )) : <EmptyListRow label={showStats ? t("qamStatsNoDailyGames") : selectedActivityDay === undefined ? "No recently played games yet." : "No games with achievements on this date."} />}
          </div>
          {nativeTheme ? <ViewAllAction
            ariaLabel="View all Steam games"
            onActivate={onOpenCompletionProgress}
            onCancel={onCancel}
            {...targetProps({ kind: "games" })}
          /> : null}
        </div>
      </section> : null}
      </> : null}

      {refreshTime === undefined ? null : (
        <div data-ac-qam-home-footer={nativeTheme ? undefined : ""} style={getRefreshTimestampStyle()}>
          {`${nativeTheme ? `${showSteamHuntersProfile ? "Steam and SteamHunters" : "Steam"} refreshed`
            : t(showSteamHuntersProfile ? "qamHomeSteamHuntersRefreshed" : "qamHomeSteamRefreshed")} ${refreshTime}`}
        </div>
      )}
    </Focusable>
  );
}
