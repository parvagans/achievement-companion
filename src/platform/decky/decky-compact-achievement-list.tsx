import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type FocusEventHandler, type ReactNode } from "react";
import { Focusable, GamepadButton, useQuickAccessVisible, type FocusableProps, type GamepadEvent } from "@decky/ui";
import { DeckyTextField } from "./decky-text-field";
import type { GameDetailSnapshot } from "@core/domain";
import checkCircleIconUrl from "./assets/check-circle.svg";
import { DeckyGameArtwork } from "./decky-game-artwork";
import { DeckyAchievementTypeBadge } from "./decky-achievement-type-badge";
import {
  DECKY_ACHIEVEMENT_FILTER_GROUP_CLASS,
  DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS,
  DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS,
  DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS,
  DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS,
} from "./decky-focus-styles";
import { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { registerCompactAchievementCancelCallback } from "./decky-compact-cancel-bridge";
import { getSteamCompactAchievementFilterStyle } from "./decky-steam-compact-action-styles";
import {
  getCompactAchievementFilterCounts,
  getSupportedCompactAchievementSorts,
  matchesCompactAchievementFilter,
  matchesCompactAchievementModeFilter,
  matchesCompactAchievementSearch,
  normalizeCompactAchievementSearchText,
  sortCompactAchievementRows,
  type CompactAchievementDisplayMode,
  type CompactAchievementFilter,
  type CompactAchievementListViewModel,
  type CompactAchievementModeFilter,
  type CompactAchievementRowViewModel,
  type CompactAchievementSort,
  type CompactAchievementTone,
} from "./decky-compact-achievement-model";
import {
  clearDeckyCompactAchievementRevealRequest,
  readDeckyCompactAchievementRevealRequest,
  readDeckyCompactAchievementPageState,
  writeDeckyCompactAchievementPageState,
  type DeckyCompactAchievementPageState,
} from "./decky-compact-achievement-page-state";
import { DeckyCompactAchievementBrowserControls } from "./decky-compact-achievement-browser-controls";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import {
  readDeckyCompactFocusRestoreRequest,
  subscribeToDeckyCompactFocusRestore,
} from "./decky-compact-focus-restore";
import { DeckySteamAchievementStatusIcon } from "./decky-steam-achievement-status-icon";
import { DeckySteamHuntersIcon } from "./decky-steam-icons";
import {
  achievementCompanionAchievementRowRecipes,
  achievementCompanionQamTheme as qamTheme,
  getQamCompactFocusControlStyle,
} from "./decky-qam-theme";
import { steamRecipes, steamTheme } from "./steam-theme";
import { raRecipes, raTheme } from "./ra-theme";
import { centerDeckyQamBrowseTarget, DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus } from "./decky-qam-browse-ui";
import { DeckyQamStateCard } from "./decky-qam-states";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { useDeckySettings } from "./decky-settings";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { isAchievementCompleteForPin } from "./decky-game-overview-recommendations";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

type DeckyGamepadFocusHandler = NonNullable<FocusableProps["onGamepadFocus"]>;

export interface DeckyCompactAchievementListProps {
  readonly embedded: boolean;
  readonly focusRestorationReady?: boolean;
  readonly model: CompactAchievementListViewModel;
  readonly onBack: () => void;
  readonly onOpenAchievement: (achievementId: string) => void;
  readonly qamSnapshot?: GameDetailSnapshot;
  readonly statusNotice?: ReactNode;
}

const FILTERS: readonly CompactAchievementFilter[] = ["all", "unlocked", "locked"];
const MODE_FILTERS: readonly CompactAchievementModeFilter[] = ["all", "hardcore", "softcore"];
const QAM_ACHIEVEMENT_BATCH_SIZE = 24;
const QAM_ACHIEVEMENT_PREFETCH_ROWS = 4;
const qamSortLabels: Partial<Record<CompactAchievementSort, NativeSteamMessage>> = {
  default: "qamAchievementSortDefault", "rarity-asc": "qamAchievementSortRare",
  "recently-unlocked": "qamAchievementSortRecent", "points-desc": "qamAchievementSortPoints",
};

function getRootStyle(embedded: boolean): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    gap: 10,
    width: "100%",
    minWidth: 0,
    boxSizing: "border-box",
    padding: embedded ? 0 : "0 16px 4px",
  };
}

function getHeadingStyle(isSteam: boolean): CSSProperties {
  return {
    margin: 0,
    ...(isSteam ? steamRecipes.text("compact", "heading") : raRecipes.text("compact", "heading")),
    color: isSteam ? steamTheme.color.accent : raTheme.color.accent,
    fontSize: isSteam ? steamTheme.type.compact.heading : raTheme.type.compact.heading,
    fontWeight: 850,
    letterSpacing: "0.06em",
    lineHeight: 1.2,
    textTransform: "uppercase",
  };
}

function getGameTitleStyle(isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "metadata") : raRecipes.text("compact", "metadata")),
    marginTop: -6,
    color: isSteam ? steamTheme.color.textSecondary : raTheme.color.textSecondary,
    fontSize: isSteam ? steamTheme.type.compact.metadata : raTheme.type.compact.metadata,
    lineHeight: 1.2,
    minWidth: 0,
    overflow: "hidden",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
  };
}

function getRowsStyle(): CSSProperties {
  return { display: "flex", flexDirection: "column", gap: 8, minWidth: 0 };
}

function getRowStyle(
  row: CompactAchievementRowViewModel,
  isFocused: boolean,
  isSteam: boolean,
  displayMode: CompactAchievementDisplayMode,
): CSSProperties {
  const compact = displayMode === "compact";
  if (row.metadataPlacement === "rail") {
    const accentColor = isSteam
      ? row.stateIndicator === "unlocked" ? steamTheme.color.unlocked : steamTheme.color.locked
      : row.tone === "hardcore" ? raTheme.color.hardcore
        : row.tone === "softcore" ? raTheme.color.softcore
          : row.tone === "locked" ? raTheme.color.locked : raTheme.color.unlocked;
    return {
      ...(isSteam ? steamRecipes.card("compact", "raised") : raRecipes.card("compact", true)),
      ...achievementCompanionAchievementRowRecipes.surface("compact", accentColor, isFocused),
      display: "grid",
      gridTemplateColumns: "40px minmax(0, 1fr) minmax(42px, auto)",
      alignItems: "center",
      gap: 10,
      minHeight: compact ? 58 : undefined,
      padding: compact ? "7px 9px" : "9px",
      boxSizing: "border-box",
    };
  }
  if (!isSteam) {
    const state = row.tone === "hardcore"
      ? raRecipes.achievementState.hardcore
      : row.tone === "softcore"
        ? raRecipes.achievementState.softcore
        : row.stateIndicator === "unlocked"
          ? raRecipes.achievementState.unlocked
          : row.stateIndicator === "locked"
            ? raRecipes.achievementState.locked
            : undefined;
    const stateSurface = row.tone === "hardcore"
      ? raTheme.surface.hardcore
      : row.tone === "softcore"
        ? raTheme.surface.softcore
        : row.stateIndicator === "locked"
          ? raTheme.surface.locked
          : "rgba(0, 0, 0, 0)";
    return {
      ...raRecipes.card("compact", true),
      display: "grid",
      gridTemplateColumns: "40px minmax(0, 1fr)",
      gap: raTheme.space.sm,
      width: "100%",
      minWidth: 0,
      minHeight: compact ? 58 : undefined,
      padding: compact ? "7px 9px" : "9px 9px",
      border: `1px solid ${isFocused ? raTheme.focus.border : state?.color ?? raTheme.color.borderSubtle}`,
      borderLeftWidth: 3,
      background: `linear-gradient(180deg, ${stateSurface}, ${stateSurface}), ${isFocused ? raTheme.surface.focusedContentCard : raTheme.surface.contentCard}`,
      boxShadow: isFocused ? raTheme.focus.shadow : "inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 2px 8px rgba(0, 0, 0, 0.16)",
    };
  }
  const accent = row.tone === "hardcore"
    ? "rgba(214, 178, 74, 0.78)"
    : row.tone === "softcore"
      ? "rgba(214, 221, 232, 0.72)"
      : row.stateIndicator === "unlocked"
        ? steamTheme.color.unlocked
        : row.stateIndicator === "locked"
          ? "rgba(248, 113, 113, 0.5)"
          : "rgba(255, 255, 255, 0.12)";
  return {
    display: "grid",
    gridTemplateColumns: "40px minmax(0, 1fr)",
    gap: 8,
    width: "100%",
    minWidth: 0,
    minHeight: compact ? 58 : undefined,
    padding: compact ? "7px 9px" : "9px 9px",
    boxSizing: "border-box",
    border: `1px solid ${accent}`,
    borderLeftWidth: 3,
    borderRadius: 12,
    background: isFocused ? steamTheme.surface.focusedContentCard : steamTheme.surface.contentCard,
    boxShadow: isFocused ? steamTheme.focus.shadow : "inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 2px 8px rgba(0, 0, 0, 0.16)",
  };
}

function getIconFrameStyle(isUnlocked: boolean, isSteam: boolean): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    alignSelf: "center",
    justifyContent: "center",
    width: 40,
    minWidth: 40,
    height: 40,
    lineHeight: 0,
    opacity: isUnlocked ? 1 : 0.9,
    filter: isSteam
      ? (isUnlocked ? steamRecipes.achievementState.unlocked.artworkFilter : steamRecipes.achievementState.locked.artworkFilter)
      : (isUnlocked ? raRecipes.achievementState.unlocked.artworkFilter : raRecipes.achievementState.locked.artworkFilter),
  };
}

function getMainStyle(): CSSProperties {
  return { display: "flex", flexDirection: "column", gap: 3, minWidth: 0 };
}

function getTitleLineStyle(): CSSProperties {
  return { display: "flex", alignItems: "flex-start", flexWrap: "wrap", gap: "3px 5px", minWidth: 0 };
}

function getTitleStyle(isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "title") : raRecipes.text("compact", "title")),
    color: isSteam ? steamTheme.color.textPrimary : raTheme.color.textPrimary,
    fontSize: isSteam ? steamTheme.type.compact.title : raTheme.type.compact.title,
    fontWeight: 800,
    lineHeight: 1.17,
    minWidth: 0,
    overflow: "hidden",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
  };
}

function getDescriptionStyle(isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "body") : raRecipes.text("compact", "body")),
    color: isSteam ? steamTheme.color.textSecondary : raTheme.color.textSecondary,
    fontSize: isSteam ? steamTheme.type.compact.body : raTheme.type.compact.body,
    lineHeight: 1.2,
    overflow: "hidden",
    display: "-webkit-box",
    WebkitBoxOrient: "vertical",
    WebkitLineClamp: 2,
  };
}

function getSecondaryStyle(tone: CompactAchievementTone, isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "metadata") : raRecipes.text("compact", "metadata")),
    color: tone === "hardcore"
      ? raTheme.color.hardcore
      : tone === "softcore"
        ? raTheme.color.softcore
        : isSteam ? steamTheme.color.textSecondary : raTheme.color.textSecondary,
    fontSize: isSteam ? steamTheme.type.compact.metadata : raTheme.type.compact.metadata,
    fontWeight: 650,
    lineHeight: 1.18,
  };
}

function getStateIndicatorStyle(): CSSProperties {
  return {
    width: 18,
    height: 18,
    filter: steamTheme.iconFilter.success,
  };
}

function getLockedStateIndicatorStyle(): CSSProperties {
  return {
    display: "inline-flex",
    width: 18,
    height: 18,
    color: steamRecipes.achievementState.locked.color,
  };
}

function getRailMetadataStyle(isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "metadata") : raRecipes.text("compact", "metadata")),
    color: isSteam ? steamTheme.color.textPrimary : raTheme.color.textPrimary,
    fontSize: isSteam ? steamTheme.type.compact.metadata : raTheme.type.compact.metadata,
    fontWeight: 750,
    lineHeight: 1.1,
    whiteSpace: "nowrap",
  };
}

function getEmptyStyle(isSteam: boolean): CSSProperties {
  return {
    padding: "14px 10px",
    borderRadius: 12,
    color: isSteam ? "rgba(255, 255, 255, 0.68)" : raTheme.color.textMuted,
    fontSize: "0.78em",
    lineHeight: 1.25,
    textAlign: "center",
    background: isSteam ? steamTheme.surface.contentStat : raTheme.surface.contentStat,
  };
}

function getSearchSummaryStyle(isSteam: boolean): CSSProperties {
  return {
    ...(isSteam ? steamRecipes.text("compact", "metadata") : raRecipes.text("compact", "metadata")),
    color: isSteam ? steamTheme.color.textSecondary : raTheme.color.textSecondary,
    fontSize: isSteam ? steamTheme.type.compact.metadata : raTheme.type.compact.metadata,
    lineHeight: 1.2,
    minHeight: 13,
  };
}

function getClearSearchStyle(focused: boolean): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    minHeight: 44,
    padding: "0 12px",
    border: `1px solid ${qamTheme.color.borderSubtle}`,
    borderRadius: qamTheme.radius.small,
    color: qamTheme.color.textPrimary,
    background: qamTheme.surface.contentStat,
    fontFamily: qamTheme.type.fontFamily,
    fontSize: qamTheme.type.compact.metadata,
    fontWeight: qamTheme.type.weight.strong,
    ...(focused
      ? { ...getQamCompactFocusControlStyle(), background: qamTheme.surface.focusedContentStat }
      : {}),
  };
}

function formatFilterLabel(
  filter: CompactAchievementFilter,
  counts: Readonly<Record<CompactAchievementFilter, number>>,
): string {
  const label = filter === "all" ? "All" : filter === "unlocked" ? "Unlocked" : "Locked";
  return `${label} (${counts[filter].toLocaleString()})`;
}

function formatModeFilterLabel(filter: CompactAchievementModeFilter): string {
  return filter === "all" ? "All" : filter === "hardcore" ? "Hardcore" : "Softcore";
}

function readScrollTop(target: EventTarget | null, fallback: number): number {
  return target instanceof HTMLElement
    ? findDeckyScrollContainerAncestor(target)?.scrollTop ?? fallback
    : fallback;
}

function readSteamScrollTop(target: EventTarget | null, fallback: number): number {
  const element = target as HTMLElement | null;
  const HTMLElementConstructor = element?.ownerDocument?.defaultView?.HTMLElement;
  return HTMLElementConstructor !== undefined && element instanceof HTMLElementConstructor
    ? findDeckyScrollContainerAncestor(element)?.scrollTop ?? fallback
    : fallback;
}

function CompactClearSearchAction({
  onBack,
  onClear,
}: {
  readonly onBack: () => void;
  readonly onClear: () => void;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  return (
    <Focusable
      aria-label="Clear achievement search"
      noFocusRing
      onActivate={onClear}
      onCancel={onBack}
      onClick={onClear}
      onFocus={() => setFocused(true)}
      onGamepadFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      role="button"
      style={getClearSearchStyle(focused)}
    >
      Clear Search
    </Focusable>
  );
}

function CompactAchievementRow({
  displayMode,
  model,
  isSteam,
  onBack,
  onFocusRow,
  onBlurRow,
  onOpen,
  preferredFocus,
  qam = false,
  pinned = false,
  onTogglePin,
}: {
  readonly displayMode: CompactAchievementDisplayMode;
  readonly model: CompactAchievementRowViewModel;
  readonly isSteam: boolean;
  readonly onBack: () => void;
  readonly onFocusRow: (target: EventTarget | null, achievementId: string) => void;
  readonly onBlurRow: (achievementId: string) => void;
  readonly onOpen: (target: EventTarget | null) => void;
  readonly preferredFocus: boolean;
  readonly qam?: boolean;
  readonly pinned?: boolean;
  readonly onTogglePin?: (() => void) | undefined;
}): JSX.Element {
  const [isFocused, setIsFocused] = useState(false);
  const handleFocus: FocusEventHandler<HTMLElement> = (event) => {
    if (qam) centerDeckyQamBrowseTarget(event.currentTarget);
    else {
      setIsFocused(true);
      scrollDeckyFocusTargetIntoView(event.currentTarget);
    }
    onFocusRow(event.currentTarget, model.achievementId);
  };
  const handleGamepadFocus: DeckyGamepadFocusHandler = (event) => {
    if (qam) centerDeckyQamBrowseTarget(event.currentTarget as HTMLElement);
    else {
      setIsFocused(true);
      scrollDeckyFocusTargetIntoView(event.currentTarget);
    }
    onFocusRow(event.currentTarget, model.achievementId);
  };

  if (qam) {
    const handleBlur = (): void => onBlurRow(model.achievementId);
    const meta = [model.isUnlocked ? model.timestampText ?? model.statusText : t("qamGamesLocked"),
      ...model.metadata.map(item => item.value)].join(" · ");
    return <Focusable data-ac-qam-browse-row data-ac-qam-centered-row data-achievement-companion-compact-achievement-id={model.achievementId}
      role="button" tabIndex={0} noFocusRing aria-label={`${model.title}, ${meta}${pinned ? `, ${t("pinned")}` : ""}`}
      {...{ scrollOnFocus: false }}
      preferredFocus={preferredFocus} onCancel={onBack} onClick={event => onOpen(event.currentTarget)}
      onActivate={event => onOpen(event.currentTarget)} onFocus={handleFocus} onGamepadFocus={handleGamepadFocus}
      onBlur={handleBlur} onGamepadBlur={handleBlur}
      onGamepadDirection={moveDeckyQamBrowseRowFocus}
      {...(onTogglePin === undefined ? {} : {
        onSecondaryActionDescription: t(pinned ? (isSteam ? "unpin" : "removeNext") : (isSteam ? "pin" : "setNext")),
        onSecondaryButton: (event: GamepadEvent) => { if (!event.detail.is_repeat) onTogglePin(); event.preventDefault(); event.stopPropagation(); },
      })}>
      <DeckyQamBrowseArtwork src={model.iconUrl} dimmed={!model.isUnlocked} />
      <span data-ac-qam-browse-copy>
        <strong>{model.title}{pinned ? <DeckyQamDesignIcon name="pin" size="sm" /> : null}</strong>
        <span>{meta}</span>
      </span>
    </Focusable>;
  }

  return (
    <Focusable
      data-achievement-companion-compact-achievement-id={model.achievementId}
      data-ac-ra-achievement-tone={isSteam ? undefined : model.tone}
      aria-label={`${model.title}, ${model.statusText}`}
      className={model.metadataPlacement === "rail" ? undefined : DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS}
      noFocusRing
      onActivate={(event) => onOpen(event.currentTarget)}
      onBlur={() => setIsFocused(false)}
      onGamepadBlur={() => setIsFocused(false)}
      onCancel={onBack}
      onClick={(event) => onOpen(event.currentTarget)}
      onFocus={handleFocus}
      onGamepadFocus={handleGamepadFocus}
      preferredFocus={preferredFocus}
      role="button"
      style={getRowStyle(model, isFocused, isSteam, displayMode)}
    >
      <div style={getIconFrameStyle(model.isUnlocked, isSteam)}>
        {model.iconUrl !== undefined ? (
          <DeckyGameArtwork compact src={model.iconUrl} size={raTheme.density.compact.artwork} title={model.title} />
        ) : null}
      </div>

      <div style={getMainStyle()}>
        <div style={getTitleLineStyle()}>
          <span style={getTitleStyle(isSteam)}>{model.title}</span>
          <DeckyAchievementTypeBadge classification={model.classification} />
        </div>
        {displayMode === "detailed" && model.description !== undefined ? <div style={getDescriptionStyle(isSteam)}>{model.description}</div> : null}
        {model.metadataPlacement === "stack" ? (
          <>
            <div style={getSecondaryStyle(model.tone, isSteam)}>{model.statusText}</div>
            {model.metadata.map((item) => (
              <div key={item.key} style={getSecondaryStyle(model.tone, isSteam)}>
                {item.value}
              </div>
            ))}
          </>
        ) : null}
        {displayMode === "detailed" && model.timestampText !== undefined ? (
          <div style={getSecondaryStyle(model.tone, isSteam)}>{model.timestampText}</div>
        ) : null}
      </div>

      {model.metadataPlacement === "rail" ? (
        <div style={achievementCompanionAchievementRowRecipes.rail("compact")}>
          <span style={achievementCompanionAchievementRowRecipes.status("compact", isSteam
            ? model.isUnlocked ? steamTheme.color.unlocked : steamTheme.color.locked
            : model.unlockMode === "hardcore" ? raTheme.color.hardcore
              : model.unlockMode === "softcore" ? raTheme.color.softcore : raTheme.color.locked)}>
            {!isSteam && model.isUnlocked && model.unlockMode !== undefined
              ? model.unlockMode === "hardcore" ? "Hardcore" : "Softcore"
              : model.statusText}
          </span>
          {model.stateIndicator !== undefined ? (
            <span aria-label={model.statusText} role="img" style={{ color: model.stateIndicator === "unlocked" ? steamRecipes.achievementState.unlocked.color : steamRecipes.achievementState.locked.color }}>
              {model.stateIndicator === "unlocked" ? (
                <img alt="" aria-hidden="true" src={checkCircleIconUrl} style={getStateIndicatorStyle()} />
              ) : (
                <span style={getLockedStateIndicatorStyle()}>
                  <DeckySteamAchievementStatusIcon isUnlocked={false} size={18} />
                </span>
              )}
            </span>
          ) : null}
          {model.metadata.map((item) => {
            const rarityPercent = item.key === "rarity" || item.key === "community-percentage" ? Number.parseFloat(item.value) : undefined;
            return rarityPercent !== undefined && Number.isFinite(rarityPercent) ? (
              <div key={item.key} style={achievementCompanionAchievementRowRecipes.rarity.root("compact")}>
                <span aria-hidden="true" style={achievementCompanionAchievementRowRecipes.rarity.track("compact")}>
                  <span style={{ ...achievementCompanionAchievementRowRecipes.rarity.fill(rarityPercent), display: "block" }} />
                </span>
                <span style={achievementCompanionAchievementRowRecipes.rarity.label("compact")}>{`${Math.round(rarityPercent)}% players`}</span>
              </div>
            ) : (
              <span key={item.key} style={getRailMetadataStyle(isSteam)}>
                {item.key === "points" ? <span style={achievementCompanionAchievementRowRecipes.points("compact")}>
                  {isSteam ? <DeckySteamHuntersIcon color={steamTheme.color.accent} size={12} /> : null}
                  {item.value}
                </span> : item.value}
              </span>
            );
          })}
        </div>
      ) : null}
    </Focusable>
  );
}

export function DeckyCompactAchievementList({
  embedded,
  focusRestorationReady = true,
  model,
  onBack,
  onOpenAchievement,
  qamSnapshot,
  statusNotice,
}: DeckyCompactAchievementListProps): JSX.Element {
  const rootRef = useRef<HTMLElement>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", rootRef);
  const qam = qamSnapshot !== undefined;
  const settings = useDeckySettings();
  const preferences = useDeckyGameOverviewPreferences(model.providerId, model.gameId);
  const isQuickAccessVisible = useQuickAccessVisible();
  const restorationRequest = useSyncExternalStore(
    subscribeToDeckyCompactFocusRestore,
    readDeckyCompactFocusRestoreRequest,
    readDeckyCompactFocusRestoreRequest,
  );
  const handledRestorationRequest = useRef(restorationRequest);
  const [pageState, setPageState] = useState<DeckyCompactAchievementPageState>(() => ({
    ...readDeckyCompactAchievementPageState(
      model.providerId,
      model.gameId,
      qam ? QAM_ACHIEVEMENT_BATCH_SIZE : model.initialVisibleCount,
    ),
    ...(qam ? { modeFilter: "all" as const } : {}),
  }));
  const revealRequestRef = useRef(readDeckyCompactAchievementRevealRequest(model.providerId, model.gameId));
  const pageStateRef = useRef(pageState);
  const restoreAchievementIdRef = useRef(
    revealRequestRef.current?.achievementId ?? pageState.focusedAchievementId,
  );
  const [focusedControl, setFocusedControl] = useState<string | undefined>();
  const [peekId, setPeekId] = useState<string>();
  const [tool, setTool] = useState<"search" | "sort">();
  const toolButtonRef = useRef<HTMLDivElement | null>(null);
  const searchButtonRef = useRef<HTMLDivElement | null>(null);
  const sortButtonRef = useRef<HTMLDivElement | null>(null);
  const toolFocusRef = useRef<HTMLDivElement>(null);
  const endOfBatchRef = useRef<HTMLDivElement>(null);
  const refocusAfterFilter = useRef(false);
  const isSteam = model.providerId === "steam";
  const refined = true;
  const revealTarget = revealRequestRef.current === undefined
    ? undefined
    : model.rows.find((row) => row.achievementId === revealRequestRef.current?.achievementId);
  const [revealOverrideActive, setRevealOverrideActive] = useState(() => {
    if (revealTarget === undefined) return false;
    return !(
      matchesCompactAchievementFilter(revealTarget, pageState.filter)
      && (!model.supportsModeFilter || matchesCompactAchievementModeFilter(revealTarget, pageState.modeFilter))
      && matchesCompactAchievementSearch(revealTarget, pageState.searchQuery)
    );
  });
  const normalizedQuery = useMemo(
    () => normalizeCompactAchievementSearchText(pageState.searchQuery),
    [pageState.searchQuery],
  );
  const hidden = useMemo(() => new Set(qamSnapshot?.achievements
    .filter(a => !a.isUnlocked && a.metrics.some(metric => metric.key === "hidden" && metric.value === "Yes"))
    .map(a => a.achievementId)), [qamSnapshot]);
  const [disclosure, setDisclosure] = useState<{ game: string; all: boolean; ids: Set<string> }>();
  const gameKey = model.providerId + ":" + model.gameId;
  const revealed = disclosure?.game === gameKey ? disclosure : undefined;
  const concealed = useMemo(() => new Set([...hidden].filter(id => !revealed?.all && !revealed?.ids.has(id))),
    [hidden, revealed]);
  const browseRows = useMemo<typeof model.rows>(() => {
    if (!qamSnapshot) return model.rows;
    const icons = new Map(qamSnapshot.achievements.map(a => [a.achievementId, a.fullBadgeImageUrl]));
    return model.rows.map(row => {
      if (concealed.has(row.achievementId)) {
        const { iconUrl: _icon, ...rest } = row;
        return { ...rest, title: t("hiddenAchievement"), description: t("revealHiddenAchievement"), searchText: "" };
      }
      const iconUrl = icons.get(row.achievementId);
      return iconUrl ? { ...row, iconUrl } : row;
    });
  }, [model.rows, qamSnapshot, concealed]);
  const modeScopedRows = useMemo(
    () => browseRows.filter((row) =>
      !model.supportsModeFilter || matchesCompactAchievementModeFilter(row, pageState.modeFilter)),
    [browseRows, model.supportsModeFilter, pageState.modeFilter],
  );
  const counts = useMemo(() => getCompactAchievementFilterCounts(modeScopedRows), [modeScopedRows]);
  const filteredRows = useMemo(
    () => modeScopedRows.filter((row) =>
      matchesCompactAchievementFilter(row, pageState.filter)
      && matchesCompactAchievementSearch(row, pageState.searchQuery)),
    [modeScopedRows, pageState.filter, pageState.searchQuery],
  );
  const supportedSorts = useMemo(
    () => getSupportedCompactAchievementSorts(modeScopedRows, pageState.modeFilter).filter(sort => !qam || qamSortLabels[sort] !== undefined),
    [modeScopedRows, pageState.modeFilter, qam],
  );
  const activeSort: CompactAchievementSort = supportedSorts.includes(pageState.sort)
    ? pageState.sort
    : "default";
  const sortedRows = useMemo(
    () => sortCompactAchievementRows(filteredRows, activeSort, pageState.modeFilter),
    [activeSort, filteredRows, pageState.modeFilter],
  );
  const visibleRows = revealOverrideActive && revealTarget !== undefined ? browseRows.filter(row => row.achievementId === revealTarget.achievementId) : sortedRows;
  const requestedAchievementId = revealRequestRef.current?.achievementId ?? pageState.focusedAchievementId;
  const requestedRowCount = useMemo(() => qam && requestedAchievementId !== undefined
    ? visibleRows.findIndex(row => row.achievementId === requestedAchievementId) + 1
    : 0, [qam, requestedAchievementId, visibleRows]);
  // Mount the target before the parent restores scroll and Steam restores focus.
  const renderLimit = qam
    ? Math.max(pageState.visibleCount, Math.ceil(requestedRowCount / QAM_ACHIEVEMENT_BATCH_SIZE) * QAM_ACHIEVEMENT_BATCH_SIZE)
    : visibleRows.length;
  const renderedRows = qam ? visibleRows.slice(0, renderLimit) : visibleRows;
  const hasMoreRows = renderLimit < visibleRows.length;
  const peekRow = peekId === undefined ? undefined : visibleRows.find(row => row.achievementId === peekId);
  const achievementsById = useMemo(() => new Map(qamSnapshot?.achievements.map(achievement => [achievement.achievementId, achievement])), [qamSnapshot]);

  const commitPageState = useCallback((
    update: (current: DeckyCompactAchievementPageState) => DeckyCompactAchievementPageState,
  ): void => {
    // Persist before opening details can unmount the list in the same React batch.
    const current = pageStateRef.current;
    const next = update(current);
    if (next === current) return;
    pageStateRef.current = next;
    writeDeckyCompactAchievementPageState(model.providerId, model.gameId, next);
    setPageState(next);
  }, [model.gameId, model.providerId]);

  const extendRows = useCallback((): void => {
    if (!hasMoreRows) return;
    commitPageState(current => current.visibleCount > renderLimit ? current : {
      ...current,
      visibleCount: renderLimit + QAM_ACHIEVEMENT_BATCH_SIZE,
    });
  }, [commitPageState, hasMoreRows, renderLimit]);

  useLayoutEffect(() => {
    const marker = endOfBatchRef.current;
    const Observer = marker?.ownerDocument.defaultView?.IntersectionObserver;
    if (!marker || !Observer) return;
    const observer = new Observer(entries => {
      if (entries.some(entry => entry.isIntersecting)) extendRows();
    }, { root: findDeckyScrollContainerAncestor(marker) });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [extendRows, tool, visibleRows]);

  const dismissRevealRequest = useCallback((): void => {
    const request = revealRequestRef.current;
    if (request === undefined) return;
    clearDeckyCompactAchievementRevealRequest(model.providerId, model.gameId, request.requestId);
    revealRequestRef.current = undefined;
    setRevealOverrideActive(false);
  }, [model.gameId, model.providerId]);

  const handleBack = useCallback((): void => {
    if (tool !== undefined) {
      setTool(undefined);
      requestDeckySteamGamepadFocusAfterMount(toolButtonRef.current);
      return;
    }
    dismissRevealRequest();
    onBack();
  }, [dismissRevealRequest, onBack, tool]);

  useLayoutEffect(() => {
    if (tool === undefined) return;
    const target = toolFocusRef.current?.querySelector<HTMLElement>(tool === "search" ? "input" : "[aria-checked='true']");
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [tool]);

  const selectTool = (next: "sort" | "search", target: HTMLDivElement): void => {
    if (tool === next) { handleBack(); return; }
    toolButtonRef.current = target;
    setTool(next);
  };
  const applyFilter = (filter: CompactAchievementFilter): void => {
    dismissRevealRequest();
    commitPageState(current => ({
      ...current, filter, visibleCount: qam ? QAM_ACHIEVEMENT_BATCH_SIZE : model.rows.length,
      focusedAchievementId: undefined, scrollTop: 0,
    }));
  };
  useLayoutEffect(() => {
    if (!refocusAfterFilter.current) return;
    refocusAfterFilter.current = false;
    const root = rootRef.current;
    const target = root?.querySelector<HTMLElement>("[data-ac-qam-browse-row]")
      ?? root?.querySelector<HTMLElement>("[data-ac-compact-filter-selected='true']");
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [pageState.filter]);

  const clearSearch = (): void => {
    dismissRevealRequest();
    commitPageState(current => ({
      ...current, searchQuery: "", visibleCount: QAM_ACHIEVEMENT_BATCH_SIZE,
      focusedAchievementId: undefined, scrollTop: 0,
    }));
    requestDeckySteamGamepadFocusAfterMount(
      toolFocusRef.current?.querySelector("input") ?? rootRef.current?.querySelector<HTMLElement>("[data-ac-compact-achievement-search] input"),
    );
  };
  const goToTop = (event: GamepadEvent): void => {
    const target = rootRef.current?.querySelector<HTMLElement>("[data-ac-qam-browse-row]");
    if (!target || !takeDeckySteamGamepadFocus(target)) return;
    scrollDeckyFocusTargetToTop(target, () => target.matches(".gpfocus"), findDeckyScrollContainerAncestor(target));
    event.preventDefault();
    event.stopPropagation();
  };

  const rememberFocus = useCallback((target: EventTarget | null, achievementId: string): void => {
    if (qam) setPeekId(achievementId);
    restoreAchievementIdRef.current = achievementId;
    if (revealRequestRef.current?.achievementId === achievementId) return;
    dismissRevealRequest();
    commitPageState((current) => ({
      ...current,
      focusedAchievementId: achievementId,
      scrollTop: refined ? readSteamScrollTop(target, current.scrollTop) : readScrollTop(target, current.scrollTop),
    }));
  }, [commitPageState, dismissRevealRequest, refined, qam]);
  const clearPreview = useCallback((achievementId: string): void => {
    setPeekId(current => current === achievementId ? undefined : current);
  }, []);

  useLayoutEffect(() => {
    if (pageState.sort === activeSort) return;
    commitPageState((current) => current.sort === activeSort
      ? current
      : { ...current, sort: activeSort });
  }, [activeSort, commitPageState, pageState.sort]);

  useLayoutEffect(() => {
    const restoreAchievementId = restoreAchievementIdRef.current;
    if (!focusRestorationReady || embedded || restoreAchievementId === undefined) {
      return;
    }

    const target = rootRef.current?.querySelector<HTMLElement>(
      `[data-achievement-companion-compact-achievement-id='${restoreAchievementId}']`,
    ) ?? rootRef.current?.querySelector<HTMLElement>("[data-ac-compact-filter-selected='true']");
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [embedded, focusRestorationReady, model.gameId, model.providerId]);

  useLayoutEffect(() => {
    if (embedded || !focusRestorationReady || restoreAchievementIdRef.current !== undefined || (isSteam && !qam)) return;
    const firstRow = qam ? rootRef.current?.querySelector<HTMLElement>("[data-ac-qam-browse-row]") : undefined;
    if (qam && !firstRow) return;
    const target = firstRow ?? rootRef.current?.querySelector<HTMLElement>("[data-ac-compact-filter-selected='true']");
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [embedded, focusRestorationReady, isSteam, model.gameId, model.providerId, qam]);

  useLayoutEffect(() => {
    if (
      embedded
      || !focusRestorationReady
      || !isQuickAccessVisible
      || handledRestorationRequest.current === restorationRequest
    ) {
      return;
    }
    handledRestorationRequest.current = restorationRequest;
    const focusedAchievementId = revealRequestRef.current?.achievementId
      ?? pageStateRef.current.focusedAchievementId;
    const target = focusedAchievementId === undefined
      ? undefined
      : rootRef.current?.querySelector<HTMLElement>(
        `[data-achievement-companion-compact-achievement-id='${focusedAchievementId}']`,
      );
    const fallback = rootRef.current?.querySelector<HTMLElement>("[data-ac-compact-filter-selected='true']");
    return requestDeckySteamGamepadFocusAfterMount(target ?? fallback);
  }, [embedded, focusRestorationReady, isQuickAccessVisible, restorationRequest]);

  useLayoutEffect(() => {
    if (embedded) {
      return;
    }
    return registerCompactAchievementCancelCallback(rootRef.current, handleBack);
  }, [embedded, handleBack]);

  return (
      <section aria-label={`${model.gameTitle} achievements`} data-ac-qam-browse={qam || undefined} data-ac-qam-achievements={qam || undefined}
        data-ac-ra-achievement-list={isSteam ? undefined : "true"} data-ac-steam-theme={isSteam ? "compact" : undefined} data-ac-ra-theme={!isSteam ? "compact" : undefined}
        ref={qam ? responsiveRef : rootRef}
        style={qam ? getDeckyQamProviderPalette(settings.theme === "ac-steam-decky" ? "ac-steam" : settings.theme) : getRootStyle(embedded)}>
      {qam ? <><DeckyQamBrowseStyles /><DeckyQamBrowseHeader eyebrow={model.gameTitle} title={t("achievements")}>
        <DeckyQamBrowseButton aria-label={t("qamAchievementSearch")} elementRef={node => { searchButtonRef.current = node; }}
          onSelect={target => selectTool("search", target)}>
          <DeckyQamDesignIcon name="search" />
        </DeckyQamBrowseButton>
        <DeckyQamBrowseButton aria-label={t("qamGamesSort")} elementRef={node => { sortButtonRef.current = node; }}
          onSelect={target => selectTool("sort", target)}>
          <DeckyQamDesignIcon name="sliders-horizontal" />
        </DeckyQamBrowseButton>
      </DeckyQamBrowseHeader></> : null}
      {statusNotice}
      {!embedded && !qam ? <h2 style={getHeadingStyle(isSteam)}>Achievements</h2> : null}
      {!embedded && !qam ? <div aria-label={`Game: ${model.gameTitle}`} title={model.gameTitle} style={getGameTitleStyle(isSteam)}>{model.gameTitle}</div> : null}

      {qam && tool === "sort" ? <div ref={toolFocusRef} data-ac-qam-browse-sheet aria-label={t("qamGamesSort")}>
        {hidden.size > 0 && <DeckyQamBrowseButton role="switch" aria-checked={!!revealed?.all}
          primary={!!revealed?.all} onSelect={() => {
            setDisclosure({ game: gameKey, all: !revealed?.all, ids: new Set() });
            handleBack();
          }}>{t("showHiddenAchievements")}<span aria-hidden="true" style={{ flex: "0 0 2rem", padding: ".125rem", background: revealed?.all ? "#1986cf" : "#495565", borderRadius: "1rem" }}><span style={{ display: "block", width: "1rem", height: "1rem", marginLeft: revealed?.all ? "auto" : 0, borderRadius: "50%", background: "white" }} /></span></DeckyQamBrowseButton>}
        {supportedSorts.filter(sort => qamSortLabels[sort] !== undefined).map(sort => <DeckyQamBrowseButton key={sort}
          role="radio" aria-checked={activeSort === sort} onSelect={() => {
            commitPageState(current => ({
              ...current, sort, visibleCount: QAM_ACHIEVEMENT_BATCH_SIZE,
              focusedAchievementId: undefined, scrollTop: 0,
            }));
            handleBack();
          }}>{t(qamSortLabels[sort]!)}</DeckyQamBrowseButton>)}
      </div> : null}
      {qam && tool === "search" ? <div ref={toolFocusRef} data-ac-compact-achievement-search="true">
        <DeckyTextField label={t("qamAchievementSearch")} value={pageState.searchQuery} onChange={event => {
          const searchQuery = event.currentTarget.value;
          dismissRevealRequest();
          commitPageState(current => ({
            ...current, searchQuery, visibleCount: QAM_ACHIEVEMENT_BATCH_SIZE,
            focusedAchievementId: undefined, scrollTop: 0,
          }));
        }} />
      </div> : null}
      {model.supportsModeFilter && !qam ? (
        <Focusable
          aria-label="Achievement mode filters"
          style={{ display: "flex", gap: 5, width: "100%", minWidth: 0 }}
          flow-children="left-right"
          role="radiogroup"
        >
          {MODE_FILTERS.map((filter) => {
            const active = pageState.modeFilter === filter;
            return (
              <Focusable
                aria-checked={active}
                aria-label={formatModeFilterLabel(filter)}
                style={raRecipes.filter(active, focusedControl === `mode:${filter}`)}
                key={filter}
                noFocusRing
                 onActivate={() => {
                   dismissRevealRequest();
                   commitPageState((current) => ({
                     ...current,
                     modeFilter: filter,
                     visibleCount: model.rows.length,
                     focusedAchievementId: undefined,
                     scrollTop: 0,
                   }));
                 }}
                 onCancelButton={handleBack}
                 onClick={() => {
                   dismissRevealRequest();
                   commitPageState((current) => ({
                     ...current,
                     modeFilter: filter,
                     visibleCount: model.rows.length,
                     focusedAchievementId: undefined,
                     scrollTop: 0,
                   }));
                 }}
                 onFocus={(event) => { dismissRevealRequest(); setFocusedControl(`mode:${filter}`); scrollDeckyFocusTargetIntoView(event.currentTarget); }}
                 onGamepadFocus={(event) => { dismissRevealRequest(); setFocusedControl(`mode:${filter}`); scrollDeckyFocusTargetIntoView(event.currentTarget); }}
                onBlur={() => setFocusedControl(undefined)}
                role="radio"
              >
                {formatModeFilterLabel(filter)}
              </Focusable>
            );
          })}
        </Focusable>
      ) : null}

      {tool === undefined ? <Focusable
        aria-label="Achievement filters"
        data-ac-qam-browse-segments={qam || undefined}
        className={refined ? undefined : DECKY_ACHIEVEMENT_FILTER_GROUP_CLASS}
        style={refined && !qam ? { display: "flex", gap: 5, width: "100%", minWidth: 0 } : undefined}
        flow-children="left-right"
        role="radiogroup"
      >
        {FILTERS.map((filter) => {
          const active = pageState.filter === filter;
          const className = [
            DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS,
            active ? DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS : undefined,
          ].filter((value): value is string => value !== undefined).join(" ");
          const label = qam ? `${t(filter === "all" ? "qamGamesAll" : filter === "unlocked" ? "qamHomeUnlocked" : "qamGamesLocked")} (${formatNativeSteamNumber(counts[filter])})`
            : formatFilterLabel(filter, counts);
          return (
            <Focusable
              data-ac-compact-filter-selected={active ? "true" : undefined}
              data-ac-qam-browse-button={qam ? "secondary" : undefined}
              aria-checked={active}
              aria-label={label}
              className={refined ? undefined : className}
              {...(refined ? {} : {
                focusClassName: DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS,
                focusWithinClassName: DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS,
              })}
              key={filter}
              noFocusRing
              onActivate={() => applyFilter(filter)}
              onCancelButton={handleBack}
              onClick={() => applyFilter(filter)}
              onFocus={(event) => {
                dismissRevealRequest();
                setFocusedControl(filter);
                scrollDeckyFocusTargetIntoView(event.currentTarget);
              }}
              onGamepadFocus={(event) => {
                dismissRevealRequest();
                setFocusedControl(filter);
                scrollDeckyFocusTargetIntoView(event.currentTarget);
              }}
              onBlur={() => setFocusedControl(undefined)}
              role="radio"
              style={qam ? undefined : isSteam
                ? getSteamCompactAchievementFilterStyle(active, focusedControl === filter)
                : raRecipes.filter(active, focusedControl === filter)}
            >
              {label}
            </Focusable>
          );
        })}
      </Focusable> : null}

      {!qam ? <DeckyCompactAchievementBrowserControls
        displayMode={pageState.displayMode}
        onBack={handleBack}
        onChangeDisplayMode={(displayMode) => commitPageState((current) => ({
          ...current,
          displayMode,
        }))}
        onChangeQuery={(searchQuery) => {
          dismissRevealRequest();
          commitPageState((current) => ({
            ...current,
            searchQuery,
            focusedAchievementId: undefined,
            scrollTop: 0,
          }));
        }}
        onChangeSort={(sort) => commitPageState((current) => ({
          ...current,
          sort,
        }))}
        onControlFocus={dismissRevealRequest}
        query={pageState.searchQuery}
        sort={activeSort}
        supportedSorts={supportedSorts}
      /> : null}

      {revealOverrideActive && revealTarget !== undefined ? (
        <div aria-live="polite" style={getSearchSummaryStyle(isSteam)}>Showing selected achievement</div>
      ) : normalizedQuery.length > 0 && (!qam || visibleRows.length > 0) ? (
        <div aria-live="polite" style={getSearchSummaryStyle(isSteam)}>
          {`${visibleRows.length.toLocaleString()} matching ${visibleRows.length === 1 ? "achievement" : "achievements"}`}
        </div>
      ) : null}

      {tool === "sort" ? null : visibleRows.length > 0 ? (
        <Focusable data-ac-qam-browse-rows={qam || undefined} noFocusRing tabIndex={-1} flow-children="column"
          style={qam ? undefined : getRowsStyle()}
          {...(qam ? { onOptionsActionDescription: t("qamGoToTop"), onOptionsButton: goToTop, onButtonDown: (event: GamepadEvent) => {
            const button = event.detail.button;
            if (button !== GamepadButton.BUMPER_LEFT && button !== GamepadButton.BUMPER_RIGHT) return;
            const offset = button === GamepadButton.BUMPER_LEFT ? FILTERS.length - 1 : 1;
            refocusAfterFilter.current = true;
            applyFilter(FILTERS[(FILTERS.indexOf(pageState.filter) + offset) % FILTERS.length]!);
            event.preventDefault(); event.stopPropagation();
          }} : {})}>
          {renderedRows.map((row, index) => (
            <CompactAchievementRow
              displayMode={pageState.displayMode}
              key={row.achievementId}
              model={row}
              isSteam={isSteam}
              qam={qam}
              pinned={qam && preferences.pinnedAchievementIds.includes(row.achievementId)}
              onTogglePin={(() => {
                const achievement = achievementsById.get(row.achievementId);
                const mode = settings.retroAchievementsAchievementMode;
                return concealed.has(row.achievementId) || !qam || !preferences.canPin || achievement === undefined || isAchievementCompleteForPin(achievement, mode)
                  ? undefined : () => { void preferences.togglePinnedAchievement(row.achievementId, mode); };
              })()}
              onBack={handleBack}
              onFocusRow={(target, achievementId) => {
                rememberFocus(target, achievementId);
                if (index >= renderLimit - QAM_ACHIEVEMENT_PREFETCH_ROWS) extendRows();
              }}
              onBlurRow={clearPreview}
              onOpen={(target) => {
                if (concealed.has(row.achievementId)) {
                  setDisclosure({ game: gameKey, all: false, ids: new Set(revealed?.ids).add(row.achievementId) });
                  return;
                }
                restoreAchievementIdRef.current = row.achievementId;
                if (revealRequestRef.current?.achievementId !== row.achievementId) {
                  dismissRevealRequest();
                  commitPageState((current) => ({
                    ...current,
                    focusedAchievementId: row.achievementId,
                    scrollTop: refined
                      ? readSteamScrollTop(target, current.scrollTop)
                      : current.scrollTop,
                  }));
                }
                onOpenAchievement(row.achievementId);
              }}
              preferredFocus={
                embedded &&
                (revealRequestRef.current?.achievementId ?? pageState.focusedAchievementId) === row.achievementId
              }
            />
          ))}
          {hasMoreRows ? <div ref={endOfBatchRef} aria-hidden="true" style={{ height: 1 }} /> : null}
        </Focusable>
      ) : qam ? (
        <DeckyQamStateCard kind="empty" icon={normalizedQuery ? "search" : "trophy"}
          title={t(normalizedQuery ? "qamStateNoAchievementMatches" : pageState.filter === "all" ? "qamStateNoGameAchievements" : "qamStateNoAchievementFilter")}
          focusAction={tool !== "search"}
          action={normalizedQuery
            ? { label: t("qamStateClearSearch"), icon: "x", onSelect: () => {
                if (tool !== "search" && searchButtonRef.current !== null) selectTool("search", searchButtonRef.current);
                clearSearch();
              } }
            : pageState.filter === "all"
              ? { label: t("qamGamesBack"), onSelect: handleBack }
              : { label: t("qamStateChangeFilters"), onSelect: () => {
                  applyFilter("all");
                  requestDeckySteamGamepadFocusAfterMount(rootRef.current?.querySelector<HTMLElement>("[data-ac-qam-browse-segments] [role=radio]"));
                } }} />
      ) : (
        <div style={{ ...getEmptyStyle(isSteam), display: "flex", flexDirection: "column", gap: 10 }}>
          {normalizedQuery.length > 0 ? (
            <>
              <span>No achievements match your search.</span>
              <CompactClearSearchAction onBack={handleBack} onClear={clearSearch} />
            </>
          ) : pageState.filter === "all"
            ? "No achievements were returned for this game."
            : `No ${pageState.filter} achievements match this filter.`}
        </div>
      )}
      {qam && tool !== "sort" && peekRow !== undefined ? <aside data-ac-qam-browse-peek aria-label={peekRow.title}>
        <DeckyQamBrowseArtwork src={peekRow.iconUrl} dimmed={!peekRow.isUnlocked} />
        <span data-ac-qam-browse-copy><strong>{peekRow.title}</strong><span>{peekRow.description}</span></span>
      </aside> : null}
    </section>
  );
}
