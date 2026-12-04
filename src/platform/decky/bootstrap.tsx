import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEventHandler,
  type ReactNode,
  type RefCallback,
} from "react";
import {
  DropdownItem,
  Field,
  Focusable,
  Navigation as DeckyNavigation,
  NavEntryPositionPreferences,
  type FocusableProps,
  PanelSection,
  PanelSectionRow,
  ToggleField,
} from "@decky/ui";
import {
  GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS,
  GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS,
  NATIVE_STEAM_LANGUAGE_OPTIONS,
  EMULATOR_TOAST_MODES,
  type EmulatorToastMode,
  type NativeSteamLanguage,
  type GamePageUpNextPreview,
  type AchievementCompanionSettings,
  ACHIEVEMENT_COMPANION_THEME_OPTIONS,
  type AchievementCompanionTheme,
  type GamePageAchievementBadgeColor,
  type GamePageAchievementBadgeColors,
  type GamePageAchievementBadgePosition,
  type GamePageAchievementBadgeSize,
  type GamePageAchievementBadgeStyle,
} from "@core/settings";
import type { ResourceState } from "@core/cache";
import type { DashboardSnapshot, GameDetailSnapshot, ProviderId } from "@core/domain";
import { PlaceholderState } from "@ui/PlaceholderState";
import { createDeckyNavigationPort, openDeckyProviderSettingsFromQam } from "./decky-navigation";
import { deckyDiagnosticLogger } from "./decky-diagnostic-logger";
import {
  createDeckyPlatform,
  initialDeckyBootstrapState,
  initialDeckyActivityCalendarState,
  initialDeckyAchievementHistoryState,
  initialDeckyGameDetailState,
  initialDeckySteamHuntersProfileState,
  getDeckyAchievementHistoryStateForFullScreenEntryInitial,
  getDeckySteamHuntersProfileStateForFullScreenEntryInitial,
  loadDeckyAchievementHistoryStateForFullScreenEntry,
  loadDeckyDashboardStateForFullScreenEntry,
  getDeckyDashboardStateForFullScreenEntryInitial,
  isDeckyRetroAchievementsProfileFresh,
  loadDeckyGameDetailState,
  loadDeckySteamHuntersProfileStateForFullScreenEntry,
  startDeckyProviderProfileDataSession,
} from "./decky-app-services";
import { DeckyAchievementDetailView } from "./decky-achievement-detail-view";
import { openDeckyAchievementDetailModal } from "./decky-achievement-detail-modal";
import {
  buildDeckyCompactAchievementModalGameDestination,
  readDeckyCompactNavigation,
  setDeckyCompactNavigation,
  shouldRequestDeckyCompactDashboardFocusRestore,
  shouldRequestDeckyCompactGameFocusRestore,
  useDeckyCompactNavigation,
  returnFromDeckyCompactDestination,
  type DeckyCompactAchievementDestination,
  type DeckyCompactAchievementListDestination,
  type DeckyCompactGameDestination,
} from "./decky-compact-navigation";
import { readDeckyCompactGameOverviewState } from "./decky-compact-game-overview-state";
import { requestDeckyCompactFocusRestore } from "./decky-compact-focus-restore";
import { DeckyDashboardView } from "./decky-dashboard-view";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { DeckyCompactLoadingState } from "./decky-compact-loading-state";
import { DeckyGameDetailView } from "./decky-game-detail-view";
import { DeckyFocusStyles } from "./decky-focus-styles";
import { shouldRefreshDashboardOnEntry } from "./dashboard-refresh";
import { useRetroAchievementsConnectionState } from "./providers/retroachievements/connection";
import { useSteamConnectionState } from "./providers/steam/connection";
import { readDeckySettings, saveDeckySettings, useDeckySettings } from "./decky-settings";
import { nativeSteamText } from "./native-localization";
import { DeckyAppearanceSettingsRow, DeckyAppearanceSettingsRowsStyle, renderAppearanceDropdownValue } from "./decky-appearance-settings-row";
import { DeckyResetAppearanceButton } from "./decky-reset-appearance-button";
import {
  readDeckyPluginSettingsExpanded,
  writeDeckyPluginSettingsExpanded,
  readDeckyThemeSettingsExpanded,
  writeDeckyThemeSettingsExpanded,
  readDeckyGamePageBadgeSettingsExpanded,
  writeDeckyGamePageBadgeSettingsExpanded,
  readDeckyUpdatesExpanded,
  writeDeckyUpdatesExpanded,
} from "./decky-provider-menu-session-state";
import {
  DeckyCompactPillActionGroup,
  DeckyCompactPillActionItem,
} from "./decky-compact-pill-action-item";
import { dispatchDeckyScrollReset, TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { DeckyCompactAchievementList } from "./decky-compact-achievement-list";
import {
  buildCompactAchievementDetailModel,
  buildCompactAchievementListModel,
  type CompactAchievementTarget,
} from "./decky-compact-achievement-model";
import { resolveDeckyCompactAchievementResource } from "./decky-compact-achievement-resource";
import {
  claimDeckyCompactRetroAchievementsDashboardRefresh,
  claimDeckyCompactSteamDashboardRefresh,
  clearDeckyCompactSessionResources,
  loadDeckyCompactDashboardState,
  loadDeckyCompactGameState,
  loadDeckyCompactSteamGameState,
  readDeckyCompactDashboardState,
  readDeckyCompactGameState,
  readDeckyCompactSteamGameState,
} from "./decky-compact-session-resources";
import {
  clearDeckyCompactAchievementRevealRequest,
  readDeckyCompactAchievementPageState,
  requestDeckyCompactAchievementReveal,
  resetDeckyCompactAchievementPageState,
} from "./decky-compact-achievement-page-state";
import {
  getDeckyProviderOptions,
  useDeckyProviderConfig,
  useDeckyProviderConfigs,
} from "./providers";
import {
  STEAM_PROVIDER_ID,
  type SteamProviderConfig,
  createDeckySteamLibraryScanDependencies,
  buildDeckySteamCompletionProgressSnapshotFromSummary,
  runAndCacheDeckySteamLibraryAchievementScan,
  useDeckySteamLibraryAchievementScanSummary,
} from "./providers/steam";
import { resolveProviderDashboardPreferences } from "@core/provider-dashboard-preferences";
import { scrollDeckyFocusTargetIntoView } from "./decky-focus-scroll";
import { readDeckyGamepadNavigationTrees } from "./decky-gamepad-navigation";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { readDeckySteamCompactFocusScrollTop } from "./decky-steam-compact-focus-state";
import { readDeckyRetroAchievementsCompactFocusScrollTop } from "./decky-retroachievements-compact-focus-state";
import {
  createDeckyProviderInitialFocusAttempt,
  requestDeckyProviderInitialFocus,
  shouldRequestDeckyProviderInitialFocus,
} from "./decky-provider-initial-focus";
import { steamRecipes, steamTheme } from "./steam-theme";
import { DeckyUpdateSettingsPanel } from "./decky-update-settings-panel";
import { DeckyNativeProviderMenuButton, NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { DeckyNativeProviderMenuPage } from "./decky-native-provider-menu-page";
import { PsnAccountDropdown, PsnPlayStationSymbol } from "./providers/playstation/shortcut-controls";
import { openDeckyNativeProviderSettingsModal } from "./decky-native-provider-settings-modal";
import { achievementCompanionThemeUsesDarkText } from "./decky-theme-palette";
import { getDeckyGamePageAchievementBadgeColorPreview } from "./decky-game-page-achievement-badge-colors";
import githubInvertocatBlackUrl from "./assets/brand/github-invertocat-black.svg";
import githubInvertocatWhiteUrl from "./assets/brand/github-invertocat-white.svg";
import kofiSymbolUrl from "./assets/brand/kofi-symbol.svg";
interface SteamLibraryScanActionState {
  readonly status: "idle" | "scanning" | "success" | "error";
  readonly message?: string;
}

type ProviderLauncherTone = "connected" | "setup" | "neutral";

const ACHIEVEMENT_COMPANION_GITHUB_URL = "https://github.com/parvagans/achievement-companion";
const ACHIEVEMENT_COMPANION_KOFI_URL = "https://ko-fi.com/parvagans";

function openDeckyLatestRelease(): void {
  DeckyNavigation.NavigateToExternalWeb(`${ACHIEVEMENT_COMPANION_GITHUB_URL}/releases/latest`);
}

const ACHIEVEMENT_COMPANION_THEME_DROPDOWN_OPTIONS = [
  { data: "ac-arcade", label: "Arcade" },
  { data: "ac-aurora", label: "Aurora" },
  { data: "ac-blue", label: "Blue (Default)" },
  { data: "ac-carbon", label: "Carbon" },
  // Temporarily hidden; palette and saved-setting support remain available.
  // { data: "ac-dune", label: "Dune" },
  { data: "ac-ember", label: "Ember" },
  { data: "ac-galaxy", label: "Galaxy" },
  { data: "ac-grove", label: "Grove" },
  { data: "ac-halloween", label: "Halloween" },
  { data: "ac-neon", label: "Neon" },
  { data: "ac-onyx", label: "Onyx" },
  { data: "ac-paper", label: "Paper" },
  // { data: "ac-pocket-lcd", label: "Pocket LCD" },
  { data: "ac-ra-classic", label: "RA Classic" },
  { data: "ac-rosewood", label: "Rosewood" },
  { data: "ac-solarized", label: "Solarized" },
  { data: "ac-steam", label: "Steam" },
  // { data: "ac-steam-decky", label: "Steam/Decky" },
  { data: "ac-terminal", label: "Terminal" },
  { data: "ac-velvet", label: "Velvet" },
];

const GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_LABELS: Readonly<
  Record<GamePageAchievementBadgePosition, string>
> = {
  "top-left": "Top Left",
  "top-center": "Top Center",
  "top-right": "Top Right",
  "bottom-left": "Bottom Left",
  "bottom-center": "Bottom Center",
  "bottom-right": "Bottom Right",
};

const COMPACT_GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const satisfies readonly GamePageAchievementBadgePosition[];

const GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_DROPDOWN_OPTIONS =
  COMPACT_GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS.map((position) => ({
    data: position,
    label: GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_LABELS[position],
  }));

const GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_DROPDOWN_OPTIONS =
  GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS.map((size) => ({
    data: size,
    label: size.charAt(0).toUpperCase() + size.slice(1),
  }));

const GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_DROPDOWN_OPTIONS =
  GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS.map((style) => ({
    data: style,
    label: style.charAt(0).toUpperCase() + style.slice(1),
  }));

const GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS: Readonly<
  Record<GamePageAchievementBadgeColor, string>
> = {
  purple: "Purple",
  blue: "Blue",
  green: "Green",
  gray: "Gray",
  cyan: "Cyan",
  gold: "Gold",
  red: "Red",
};

function renderGamePageAchievementBadgeColorOptionLabel(
  color: GamePageAchievementBadgeColor,
): ReactNode {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <span
        aria-hidden="true"
        style={{
          width: 12,
          height: 12,
          flex: "0 0 12px",
          border: "1px solid rgba(255,255,255,.76)",
          borderRadius: 999,
          background: getDeckyGamePageAchievementBadgeColorPreview(color),
          boxShadow: `0 0 7px ${getDeckyGamePageAchievementBadgeColorPreview(color)}`,
        }}
      />
      <span>{GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS[color]}</span>
    </span>
  );
}

const GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_DROPDOWN_OPTIONS =
  GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS.map((color) => ({
    data: color,
    label: renderGamePageAchievementBadgeColorOptionLabel(color),
  }));

const GAME_PAGE_ACHIEVEMENT_BADGE_NATIVE_COLOR_OPTIONS =
  GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS.map(data => ({ data, label: GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS[data] }));

function isGamePageAchievementBadgePosition(value: unknown): value is GamePageAchievementBadgePosition {
  return (
    typeof value === "string" &&
    GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS.includes(value as GamePageAchievementBadgePosition)
  );
}

function isGamePageAchievementBadgeSize(value: unknown): value is GamePageAchievementBadgeSize {
  return typeof value === "string" &&
    GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS.includes(value as GamePageAchievementBadgeSize);
}

function isGamePageAchievementBadgeStyle(value: unknown): value is GamePageAchievementBadgeStyle {
  return typeof value === "string" &&
    GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS.includes(value as GamePageAchievementBadgeStyle);
}

function isGamePageAchievementBadgeColor(value: unknown): value is GamePageAchievementBadgeColor {
  return (
    typeof value === "string" &&
    GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS.includes(value as GamePageAchievementBadgeColor)
  );
}

function getChooserActionRowStyle(): CSSProperties {
  return {
    display: "flex",
    justifyContent: "center",
    width: "100%",
    minWidth: 0,
  };
}

function getChooserProviderListStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: 10,
    width: "100%",
    minWidth: 0,
  };
}

function getProviderMenuDividerStyle(): CSSProperties {
  return {
    width: "calc(100% - 24px)",
    height: 1,
    margin: "5px 12px",
    flexShrink: 0,
    background: steamTheme.color.borderSubtle,
  };
}

function getPluginSettingsContentCardStyle(): CSSProperties {
  return {
    ...steamRecipes.card("compact"),
    // Bridge the native PanelSection gap and overlap the disclosure's lower edge by one pixel.
    margin: `-${steamTheme.space.xl + 1}px 0 ${steamTheme.space.md}px`,
    borderTop: 0,
    borderColor: steamTheme.decorative.chooserBorder,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    overflow: "hidden",
    boxSizing: "border-box",
  };
}



function getChooserProviderLauncherTone(
  providerId: ProviderId | "settings" | "news",
  connected: boolean,
): ProviderLauncherTone {
  if (providerId === "settings" || providerId === "news") {
    return "neutral";
  }

  return connected ? "connected" : "setup";
}

function getChooserPillGroupStyle(): CSSProperties {
  return {
    display: "inline-flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    width: "fit-content",
    maxWidth: "100%",
    marginInline: "auto",
    gap: "8px 10px",
  };
}

function getChooserProviderCardStyle(
  tone: ProviderLauncherTone,
  isFocused: boolean,
): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    minWidth: 0,
    minHeight: 62,
    padding: "9px 12px",
    borderRadius: 12,
    border: `1px solid ${
      isFocused
        ? tone === "setup"
          ? "rgba(245, 189, 82, 0.72)"
          : steamTheme.decorative.chooserFocusBorder
        : steamTheme.decorative.chooserBorder
    }`,
    background: isFocused ? steamTheme.surface.focusedContentCard : steamTheme.surface.contentCard,
    boxShadow: isFocused
      ? tone === "setup"
        ? "0 0 0 1px rgba(245, 189, 82, 0.5), 0 0 14px rgba(245, 189, 82, 0.28)"
        : steamTheme.decorative.chooserFocusShadow
      : "none",
    boxSizing: "border-box",
    cursor: "pointer",
    color: steamTheme.color.textPrimary,
    transition:
      "background 120ms ease, border-color 120ms ease, box-shadow 120ms ease, color 120ms ease, transform 120ms ease",
  };
}

function getChooserProviderCardSettingsIconStyle(): CSSProperties {
  return {
    width: 40,
    height: 40,
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    borderRadius: 10,
    background: steamTheme.surface.contentStat,
    color: steamTheme.color.textSecondary,
    fontSize: 24,
    lineHeight: 1,
  };
}

function getChooserProviderCardBodyStyle(): CSSProperties {
  return {
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    gap: 3,
    minWidth: 0,
    flex: 1,
    padding: 0,
  };
}

function getChooserProviderCardDetailsStyle(): CSSProperties {
  return {
    display: "flex",
    alignItems: "center",
    gap: 6,
    minWidth: 0,
  };
}

function getChooserProviderCardIconFrameStyle(tone: ProviderLauncherTone): CSSProperties {
  const accentColor =
    tone === "connected"
      ? steamTheme.color.borderSubtle
      : tone === "setup"
        ? "rgba(214, 158, 46, 0.24)"
        : steamTheme.color.borderSubtle;

  return {
    width: 40,
    height: 40,
    flexShrink: 0,
    overflow: "hidden",
    borderRadius: 10,
    border: `1px solid ${accentColor}`,
    background: steamTheme.surface.contentStat,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  };
}

function getChooserProviderCardIconStyle(): CSSProperties {
  return {
    display: "block",
    width: "100%",
    height: "100%",
    objectFit: "cover",
  };
}

function getChooserProviderCardTitleStyle(): CSSProperties {
  return {
    minWidth: 0,
    overflow: "visible",
    overflowWrap: "anywhere",
    wordBreak: "break-word",
    textOverflow: "clip",
    whiteSpace: "normal",
    fontSize: "0.82em",
    fontWeight: 750,
    lineHeight: 1.2,
  };
}

function getChooserProviderCardStatusStyle(tone: ProviderLauncherTone): CSSProperties {
  const isConfigured = tone === "connected";

  return {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    color: isConfigured ? "rgba(194, 239, 210, 0.94)" : "rgba(255, 225, 159, 0.96)",
    fontSize: steamTheme.type.compact.metadata,
    fontWeight: 600,
    lineHeight: 1.15,
    whiteSpace: "nowrap",
  };
}

function getChooserProviderCardStatusDotStyle(tone: ProviderLauncherTone): CSSProperties {
  return {
    width: 8,
    height: 8,
    flexShrink: 0,
    borderRadius: 999,
    background: tone === "connected" ? "#4FD17A" : "#F5C542",
    boxShadow: tone === "connected" ? "0 0 7px rgba(79, 209, 122, 0.68)" : "0 0 7px rgba(245, 197, 66, 0.54)",
  };
}

function getChooserProviderCardChevronStyle(tone: ProviderLauncherTone): CSSProperties {
  return {
    display: "grid",
    placeItems: "center",
    width: 28,
    height: 28,
    flexShrink: 0,
    color: tone === "setup" ? "rgba(245, 197, 66, 0.92)" : steamTheme.decorative.chooserChevron,
  };
}

function ChooserProviderCardChevronGlyph(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="m9 5 7 7-7 7" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function getPluginSettingsDisclosureStyle(
  focused: boolean,
  expanded: boolean,
): CSSProperties {
  const cardStyle = getChooserProviderCardStyle("connected", focused);
  return {
    ...cardStyle,
    marginBottom: 0,
    // Set both states explicitly so React restores the lower edge after collapse.
    borderBottomWidth: expanded ? 0 : 1,
    borderBottomLeftRadius: expanded ? 0 : cardStyle.borderRadius,
    borderBottomRightRadius: expanded ? 0 : cardStyle.borderRadius,
  };
}

function PluginSettingsDisclosure({
  expanded,
  onToggle,
  label = "Plugin Settings",
  icon,
  ariaLabel,
}: {
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly label?: string;
  readonly icon?: ReactNode;
  readonly ariaLabel?: string;
}): JSX.Element {
  const [focused, setFocused] = useState(false);

  return (
    <Focusable
      noFocusRing
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      aria-label={ariaLabel ?? `${label}, ${expanded ? "expanded" : "collapsed"}`}
      data-achievement-companion-plugin-settings-disclosure={label === "Plugin Settings" ? "true" : undefined}
      data-achievement-companion-updates-disclosure={label === "Updates" ? "true" : undefined}
      onActivate={onToggle}
      onClick={onToggle}
      onFocus={(event) => {
        setFocused(true);
        scrollDeckyFocusTargetIntoView(event.currentTarget);
      }}
      onGamepadFocus={(event) => {
        setFocused(true);
        scrollDeckyFocusTargetIntoView(event.currentTarget);
      }}
      onBlur={() => setFocused(false)}
      onGamepadBlur={() => setFocused(false)}
      style={getPluginSettingsDisclosureStyle(focused, expanded)}
    >
      <span aria-hidden="true" style={getChooserProviderCardSettingsIconStyle()}>
        {icon ?? (label === "Updates" ? <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12m-4-4 4 4 4-4M5 16v4h14v-4" /></svg> : "\u2699")}
      </span>
      <span style={getChooserProviderCardBodyStyle()}>
        <span style={getChooserProviderCardTitleStyle()}>{label}</span>
      </span>
      <span
        aria-hidden="true"
        style={{
          ...getChooserProviderCardChevronStyle("connected"),
          transform: expanded ? "rotate(-90deg)" : "rotate(90deg)",
          transition: "transform 120ms ease",
        }}
      >
        <ChooserProviderCardChevronGlyph />
      </span>
    </Focusable>
  );
}

const nativeSteamLanguageLabels: Record<NativeSteamLanguage, string> = {
  auto: "Follow Steam",
  en: "English",
  de: "Deutsch",
  es: "Español",
  pl: "Polski",
  ru: "Русский",
};

function NativeSteamLanguageDropdown({ value, native = false }: {
  readonly value: NativeSteamLanguage;
  readonly native?: boolean;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  return <DeckyAppearanceSettingsRow native={native}>
    <DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline"
      bottomSeparator={native ? "standard" : "none"}
      childrenContainerWidth="max"
      label="Native Steam language"
      description="Only affects Achievement Companion text in Steam."
      selectedOption={value}
      menuLabel="Native Steam language"
      onMenuWillOpen={openGuardedMenu}
      rgOptions={NATIVE_STEAM_LANGUAGE_OPTIONS.map((data) => ({ data, label: nativeSteamLanguageLabels[data] }))}
      onChange={({ data }) => {
        const nativeSteamLanguage = NATIVE_STEAM_LANGUAGE_OPTIONS.find((option) => option === data);
        if (nativeSteamLanguage !== undefined && nativeSteamLanguage !== value) {
          void saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage });
        }
      }}
    />
  </DeckyAppearanceSettingsRow>;
}

function EmulatorToastDropdown({ value, native = false }: {
  readonly value: EmulatorToastMode;
  readonly native?: boolean;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  const label = nativeSteamText("emulatorToastMode");
  const labels = {
    off: nativeSteamText("emulatorToastOff"),
    ac: nativeSteamText("emulatorToastAc"),
    steam: nativeSteamText("emulatorToastSteam"),
  };
  return <DeckyAppearanceSettingsRow native={native}>
    <DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline"
      bottomSeparator={native ? "standard" : "none"}
      childrenContainerWidth="max"
      label={label}
      description={nativeSteamText("emulatorToastHelp")}
      selectedOption={value}
      menuLabel={label}
      onMenuWillOpen={openGuardedMenu}
      rgOptions={EMULATOR_TOAST_MODES.map(data => ({ data, label: labels[data] }))}
      onChange={({ data }) => {
        const emulatorToastMode = EMULATOR_TOAST_MODES.find(option => option === data);
        if (emulatorToastMode !== undefined && emulatorToastMode !== value) {
          void saveDeckySettings({ ...readDeckySettings(), emulatorToastMode });
        }
      }}
    />
  </DeckyAppearanceSettingsRow>;
}

function GamePageUpNextDisplayDropdown({ mode, disabled, setting, label, native = false }: {
  readonly native?: boolean;
  readonly mode: GamePageUpNextPreview; readonly disabled: boolean;
  readonly setting: "gamePageUpNextPreview" | "gamePageUpNextDescription"; readonly label: string;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  const description = setting === "gamePageUpNextPreview" ? "When to show your next target." : "When to show the requirement.";
  return <DeckyAppearanceSettingsRow native={native}><DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
    label={native ? label : <span style={getGamePageBadgeLabelStyle(disabled)}>{label}</span>}
    description={native ? description : <span style={getGamePageBadgeDescriptionStyle(disabled)}>{description}</span>}
    disabled={disabled} selectedOption={mode} menuLabel={label} onMenuWillOpen={openGuardedMenu}
    rgOptions={GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS.map((data) => ({ data, label: data === "focus" ? "On Focus" : data === "always" ? "Always Show" : "Hidden" }))}
    onChange={(option) => { if (GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS.includes(option.data as GamePageUpNextPreview)) void saveDeckySettings({ ...readDeckySettings(), [setting]: option.data as GamePageUpNextPreview }); }}
  /></DeckyAppearanceSettingsRow>;
}

function GamePageBadgeStyleDropdown({
  selectedStyle,
  disabled,
  onChange,
  native = false,
}: {
  readonly native?: boolean;
  readonly selectedStyle: GamePageAchievementBadgeStyle;
  readonly disabled: boolean;
  readonly onChange: (style: GamePageAchievementBadgeStyle) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  return (
    <DeckyAppearanceSettingsRow native={native}>
      <DropdownItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
        layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
        label={native ? "Badge style" : <span style={getGamePageBadgeLabelStyle(disabled)}>Badge style</span>}
        disabled={disabled}
        menuLabel="Game Page Badge Style"
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_DROPDOWN_OPTIONS}
        selectedOption={selectedStyle}
        onChange={(option) => {
          if (isGamePageAchievementBadgeStyle(option.data)) onChange(option.data);
        }}
      />
    </DeckyAppearanceSettingsRow>
  );
}

function GamePageBadgeSizeDropdown({
  selectedSize,
  disabled,
  onChange,
  native = false,
}: {
  readonly native?: boolean;
  readonly selectedSize: GamePageAchievementBadgeSize;
  readonly disabled: boolean;
  readonly onChange: (size: GamePageAchievementBadgeSize) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  return (
    <DeckyAppearanceSettingsRow native={native}>
      <DropdownItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
        layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
        label={native ? "Badge size" : <span style={getGamePageBadgeLabelStyle(disabled)}>Badge size</span>}
        disabled={disabled}
        menuLabel="Game Page Badge Size"
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_DROPDOWN_OPTIONS}
        selectedOption={selectedSize}
        onChange={(option) => {
          if (isGamePageAchievementBadgeSize(option.data)) onChange(option.data);
        }}
      />
    </DeckyAppearanceSettingsRow>
  );
}

function ThemeDropdown({ selectedTheme, native = false, onThemeSaved }: {
  readonly selectedTheme: AchievementCompanionTheme;
  readonly native?: boolean;
  readonly onThemeSaved?: (theme: AchievementCompanionTheme) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  return (
    <DeckyAppearanceSettingsRow native={native}><DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
      label={native ? "Theme" : <span style={getGamePageBadgeLabelStyle()}>Theme</span>}
      menuLabel="Achievement Companion Theme"
      onMenuWillOpen={openGuardedMenu}
      rgOptions={ACHIEVEMENT_COMPANION_THEME_DROPDOWN_OPTIONS}
      selectedOption={selectedTheme}
      onChange={async ({ data }) => {
        const theme = data as AchievementCompanionTheme;
        if (!ACHIEVEMENT_COMPANION_THEME_OPTIONS.some((option) => option === theme)) return;
        if (await saveDeckySettings({ ...readDeckySettings(), theme })) onThemeSaved?.(theme);
      }}
    /></DeckyAppearanceSettingsRow>
  );
}

function getGamePageBadgeLabelStyle(disabled = false): CSSProperties {
  return {
    color: disabled ? steamTheme.color.textMuted : steamTheme.color.textPrimary,
    opacity: disabled ? 0.58 : 1,
    fontSize: "0.9em",
    fontWeight: 700,
    lineHeight: 1.2,
  };
}

function getGamePageBadgeDescriptionStyle(disabled = false): CSSProperties {
  return {
    color: disabled ? steamTheme.color.textMuted : steamTheme.color.textSecondary,
    opacity: disabled ? 0.48 : 1,
    fontSize: "0.8em",
    lineHeight: 1.25,
  };
}

function GamePageBadgePositionDropdown({
  selectedPosition,
  disabled,
  onChange,
  native = false,
}: {
  readonly native?: boolean;
  readonly selectedPosition: GamePageAchievementBadgePosition;
  readonly disabled: boolean;
  readonly onChange: (position: GamePageAchievementBadgePosition) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();

  return (
    <DeckyAppearanceSettingsRow native={native}>
      <DropdownItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
        layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
        label={native ? "Badge position" : <span style={getGamePageBadgeLabelStyle(disabled)}>Badge position</span>}
        disabled={disabled}
        menuLabel="Game Page Badge Position"
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_DROPDOWN_OPTIONS}
        selectedOption={selectedPosition}
        onChange={(option) => {
          if (isGamePageAchievementBadgePosition(option.data)) {
            onChange(option.data);
          }
        }}
      />
    </DeckyAppearanceSettingsRow>
  );
}

function GamePageBadgeColorDropdown({
  label,
  description,
  selectedColor,
  disabled,
  onChange,
  native = false,
}: {
  readonly native?: boolean;
  readonly label: string;
  readonly description: string;
  readonly selectedColor: GamePageAchievementBadgeColor;
  readonly disabled: boolean;
  readonly onChange: (color: GamePageAchievementBadgeColor) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();

  return (
    <DeckyAppearanceSettingsRow native={native}>
      <DropdownItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
        layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
        label={native ? label : <span style={getGamePageBadgeLabelStyle(disabled)}>{label}</span>}
        description={native ? description : <span style={getGamePageBadgeDescriptionStyle(disabled)}>{description}</span>}
        disabled={disabled}
        menuLabel={`${label} Badge Color`}
        onMenuWillOpen={openGuardedMenu}
        rgOptions={native ? GAME_PAGE_ACHIEVEMENT_BADGE_NATIVE_COLOR_OPTIONS : GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_DROPDOWN_OPTIONS}
        selectedOption={selectedColor}
        onChange={(option) => {
          if (isGamePageAchievementBadgeColor(option.data)) {
            onChange(option.data);
          }
        }}
      />
    </DeckyAppearanceSettingsRow>
  );
}

function saveGamePageAchievementBadgeColor(
  status: keyof GamePageAchievementBadgeColors,
  color: GamePageAchievementBadgeColor,
): void {
  const currentSettings = readDeckySettings();
  void saveDeckySettings({
    ...currentSettings,
    gamePageAchievementBadgeColors: {
      ...currentSettings.gamePageAchievementBadgeColors,
      [status]: color,
    },
  });
}

const scrollFocusedLauncherElementIntoView: FocusEventHandler<HTMLElement> = (event) => {
  scrollDeckyFocusTargetIntoView(event.currentTarget);
};

type DeckyGamepadFocusHandler = NonNullable<FocusableProps["onGamepadFocus"]>;

const scrollFocusedLauncherGamepadElementIntoView: DeckyGamepadFocusHandler = (event) => {
  scrollDeckyFocusTargetIntoView(event.currentTarget);
};

function ProviderLauncherCard({
  providerId,
  iconSrc,
  label,
  statusLabel,
  connected,
  ariaLabel,
  onClick,
  onFocused,
  preferredFocus = false,
  native = false,
  elementRef,
}: {
  readonly providerId: ProviderId | "settings" | "news";
  readonly iconSrc: string | undefined;
  readonly label: string;
  readonly connected?: boolean;
  readonly statusLabel?: string;
  readonly ariaLabel: string;
  readonly onClick: () => void;
  readonly onFocused?: () => void;
  readonly preferredFocus?: boolean;
  readonly native?: boolean;
  readonly elementRef?: RefCallback<HTMLElement>;
}): JSX.Element {
  const [isFocused, setIsFocused] = useState(false);
  if (native) return <DeckyNativeProviderMenuButton
    label={label} ariaLabel={ariaLabel} description={statusLabel} iconSrc={iconSrc}
    preferredFocus={preferredFocus} elementRef={elementRef} onFocused={onFocused} onSelect={onClick}
  />;
  const tone = getChooserProviderLauncherTone(providerId, connected === true);

  return (
    <Focusable
      noFocusRing
      role="button"
      aria-label={ariaLabel}
      tabIndex={0}
      preferredFocus={preferredFocus}
      ref={elementRef}
      onActivate={onClick}
      onClick={onClick}
      onFocus={(event) => {
        setIsFocused(true);
        onFocused?.();
        scrollFocusedLauncherElementIntoView(event);
      }}
      onGamepadFocus={(event) => {
        setIsFocused(true);
        onFocused?.();
        scrollFocusedLauncherGamepadElementIntoView(event);
      }}
      onBlur={() => {
        setIsFocused(false);
      }}
      onGamepadBlur={() => {
        setIsFocused(false);
      }}
      style={getChooserProviderCardStyle(tone, isFocused)}
    >
      {iconSrc !== undefined ? (
        <span aria-hidden="true" style={getChooserProviderCardIconFrameStyle(tone)}>
          <img alt="" loading="lazy" src={iconSrc} style={getChooserProviderCardIconStyle()} />
        </span>
      ) : (
        <span aria-hidden="true" style={getChooserProviderCardSettingsIconStyle()}>
          {providerId === "news" ? (
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <rect x="6" y="7" width="6" height="5" rx="0.5" />
              <path d="M15 8h3M15 11h3M6 15h12M6 18h12" />
            </svg>
          ) : "\u2699"}
        </span>
      )}
      <span style={getChooserProviderCardBodyStyle()}>
        <span style={getChooserProviderCardTitleStyle()}>{label}</span>
        {statusLabel !== undefined ? (
          <span style={getChooserProviderCardDetailsStyle()}>
            <span aria-hidden="true" style={getChooserProviderCardStatusDotStyle(tone)} />
            <span style={getChooserProviderCardStatusStyle(tone)}>{statusLabel}</span>
          </span>
        ) : null}
      </span>
      <span aria-hidden="true" style={getChooserProviderCardChevronStyle(tone)}><ChooserProviderCardChevronGlyph /></span>
    </Focusable>
  );
}

function QamSupportAction({
  label,
  lines,
  url,
  iconSrc,
  iconStyle,
}: {
  readonly label: string;
  readonly lines: readonly [string, string];
  readonly url: string;
  readonly iconSrc: string;
  readonly iconStyle: CSSProperties;
}): JSX.Element {
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const openExternalUrl = (): void => DeckyNavigation.NavigateToExternalWeb(url);

  return (
    <Focusable
      data-ac-qam-support-action={label}
      noFocusRing
      role="link"
      tabIndex={0}
      aria-label={label}
      onActivate={openExternalUrl}
      onClick={openExternalUrl}
      onFocus={(event) => {
        setFocused(true);
        scrollFocusedLauncherElementIntoView(event);
      }}
      onGamepadFocus={(event) => {
        setFocused(true);
        scrollFocusedLauncherGamepadElementIntoView(event);
      }}
      onBlur={() => setFocused(false)}
      onGamepadBlur={() => setFocused(false)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        flex: "1 1 0",
        minWidth: 0,
        minHeight: 38,
        display: "grid",
        gridTemplateColumns: "22px minmax(0, 1fr)",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: "6px 10px",
        boxSizing: "border-box",
        border: `1px solid ${focused ? steamTheme.focus.border : hovered ? steamTheme.color.borderStrong : steamTheme.color.borderSubtle}`,
        borderRadius: steamTheme.radius.pill,
        background: focused
          ? steamTheme.surface.focusedContentStat
          : hovered ? steamTheme.surface.selectedContentStat : steamTheme.surface.contentStat,
        boxShadow: focused ? steamTheme.focus.shadow : undefined,
        color: steamTheme.color.textPrimary,
        fontSize: steamTheme.type.compact.body,
        fontWeight: steamTheme.type.weight.medium,
        lineHeight: 1.15,
        cursor: "pointer",
      }}
    >
      <img alt="" aria-hidden="true" src={iconSrc} style={{ ...iconStyle, justifySelf: "center" }} />
      <span style={{ minWidth: 0, textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center", lineHeight: 1.2 }}>
        {lines.map((line) => <span key={line} style={{ whiteSpace: "nowrap" }}>{line}</span>)}
      </span>
    </Focusable>
  );
}

function QamSupportActions({ theme }: { readonly theme: AchievementCompanionTheme }): JSX.Element {
  const githubIconUrl = achievementCompanionThemeUsesDarkText(theme)
    ? githubInvertocatBlackUrl
    : githubInvertocatWhiteUrl;
  return (
    <div data-ac-qam-support-section="true" style={{ display: "flex", flexDirection: "column", gap: steamTheme.space.sm, width: "100%", minWidth: 0 }}>
      <div
        aria-orientation="horizontal"
        data-ac-qam-support-divider="true"
        role="separator"
        style={getProviderMenuDividerStyle()}
      />
      <div style={{ color: steamTheme.color.textSecondary, fontSize: steamTheme.type.compact.metadata, fontWeight: steamTheme.type.weight.medium, lineHeight: 1.2, textAlign: "center" }}>
        Enjoying Achievement Companion?
      </div>
      <Focusable
        data-ac-qam-support-actions="true"
        flow-children="left-right"
        noFocusRing
        tabIndex={-1}
        role="group"
        aria-label="Support Achievement Companion"
        style={{ display: "flex", alignItems: "center", gap: steamTheme.space.sm, width: "100%", minWidth: 0 }}
      >
        <QamSupportAction
          label="Star on GitHub"
          lines={["Star on", "GitHub"]}
          url={ACHIEVEMENT_COMPANION_GITHUB_URL}
          iconSrc={githubIconUrl}
          iconStyle={{ width: 19, height: 19, flexShrink: 0, objectFit: "contain" }}
        />
        <QamSupportAction
          label="Support on Ko-fi"
          lines={["Support on", "Ko-fi"]}
          url={ACHIEVEMENT_COMPANION_KOFI_URL}
          iconSrc={kofiSymbolUrl}
          iconStyle={{ width: 22, height: 18, flexShrink: 0, objectFit: "contain" }}
        />
      </Focusable>
    </div>
  );
}

function formatSteamLibraryScanUpdatedLabel(scannedAt: string | undefined): string | undefined {
  if (scannedAt === undefined) {
    return undefined;
  }

  const parsed = Date.parse(scannedAt);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  const elapsedMs = Date.now() - parsed;
  const absoluteMs = Math.abs(elapsedMs);
  const formatter = new Intl.RelativeTimeFormat(undefined, {
    numeric: "auto",
  });

  if (absoluteMs < 60_000) {
    const value = Math.max(1, Math.round(absoluteMs / 1000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "second");
  }

  if (absoluteMs < 3_600_000) {
    const value = Math.max(1, Math.round(absoluteMs / 60_000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "minute");
  }

  if (absoluteMs < 86_400_000) {
    const value = Math.max(1, Math.round(absoluteMs / 3_600_000));
    return formatter.format(elapsedMs >= 0 ? -value : value, "hour");
  }

  const value = Math.max(1, Math.round(absoluteMs / 86_400_000));
  return formatter.format(elapsedMs >= 0 ? -value : value, "day");
}

const platform = createDeckyPlatform(createDeckyNavigationPort());
let lastDeckyDashboardSettingsSignature: string | undefined;

function loadGameDetailState(providerId: ProviderId, gameId: string): Promise<ResourceState<GameDetailSnapshot>> {
  return loadDeckyGameDetailState(providerId, gameId, { entryPoint: "qam-game" });
}

function isRenderableDashboardState(
  state: ResourceState<DashboardSnapshot>,
): state is ResourceState<DashboardSnapshot> & { readonly data: DashboardSnapshot } {
  return (state.status === "success" || state.status === "stale") && state.data !== undefined;
}

function isRenderableGameDetailState(
  state: ResourceState<GameDetailSnapshot>,
): state is ResourceState<GameDetailSnapshot> & { readonly data: GameDetailSnapshot } {
  return (state.status === "success" || state.status === "stale") && state.data !== undefined;
}

function DashboardScreen({
  providerId,
  onOpenGameDetail,
  onOpenGameAchievements,
  onOpenAchievementDetail,
  onOpenProfile,
  onOpenAchievementHistory,
  onOpenCompletionProgress,
  onBackToProviders,
  onOpenSettings,
  isShowingSteamCompactSettings,
  isShowingRetroAchievementsCompactSettings,
  onCloseSteamCompactSettings,
  onCloseRetroAchievementsCompactSettings,
}: {
  readonly providerId: ProviderId;
  readonly onOpenGameDetail: (providerId: ProviderId, gameId: string, gameTitle: string) => void;
  readonly onOpenGameAchievements: (providerId: ProviderId, gameId: string, gameTitle: string, achievementId?: string) => void;
  readonly onOpenAchievementDetail: (target: CompactAchievementTarget) => void;
  readonly onOpenProfile: (providerId: string) => void;
  readonly onOpenAchievementHistory: (providerId: string) => void;
  readonly onOpenCompletionProgress: (providerId: string) => void;
  readonly onBackToProviders: () => void;
  readonly onOpenSettings: () => void;
  readonly isShowingSteamCompactSettings: boolean;
  readonly isShowingRetroAchievementsCompactSettings: boolean;
  readonly onCloseSteamCompactSettings: () => void;
  readonly onCloseRetroAchievementsCompactSettings: () => void;
}): JSX.Element {
  const settings = useDeckySettings();
  const providerConfig = useDeckyProviderConfig(providerId);
  const retroAchievementsConnectionState = useRetroAchievementsConnectionState();
  const steamConnectionState = useSteamConnectionState();
  const [dashboardRefreshNonce, setDashboardRefreshNonce] = useState(0);
  const [steamLibraryScanState, setSteamLibraryScanState] = useState<SteamLibraryScanActionState>({
    status: "idle",
  });
  // A compact Steam visit mirrors the full-screen profile's fresh account
  // boundary. Cached dashboard data remains available to other surfaces, but
  // this view waits for Steam and, when enabled, the personal SteamHunters
  // lookup to settle before showing the profile.
  const initialProviderRefresh = useRef<boolean | undefined>(undefined);
  if (initialProviderRefresh.current === undefined) {
    initialProviderRefresh.current = providerId === STEAM_PROVIDER_ID
      ? claimDeckyCompactSteamDashboardRefresh()
      : providerId === "retroachievements"
        ? claimDeckyCompactRetroAchievementsDashboardRefresh() && !isDeckyRetroAchievementsProfileFresh()
        : false;
  }
  const dashboardForceRefreshNextLoad = useRef(initialProviderRefresh.current);
  const activityCalendarForceRefreshNextLoad = useRef(initialProviderRefresh.current);
  const dashboardPreferences = useMemo(
    () => resolveProviderDashboardPreferences(providerConfig, settings),
    [providerConfig, settings],
  );
  const steamLibraryAchievementScanSummary = useDeckySteamLibraryAchievementScanSummary(providerId);
  // Count settings are presentation slices over a maximum-size dashboard snapshot.
  const dashboardSettingsSignature = providerId;
  const requestDashboardReload = useCallback((forceRefresh: boolean) => {
    if (forceRefresh) {
      dashboardForceRefreshNextLoad.current = true;
      activityCalendarForceRefreshNextLoad.current = true;
    }

    setDashboardRefreshNonce((value) => value + 1);
  }, []);
  const requestSteamLibraryScan = useCallback(async () => {
    if (providerId !== STEAM_PROVIDER_ID || providerConfig === undefined || steamLibraryScanState.status === "scanning") {
      return;
    }

    const steamProviderConfig = providerConfig as SteamProviderConfig;
    setSteamLibraryScanState({ status: "scanning" });
    try {
      await runAndCacheDeckySteamLibraryAchievementScan(
        steamProviderConfig,
        createDeckySteamLibraryScanDependencies(),
      );
      setSteamLibraryScanState({ status: "success" });
    } catch {
      setSteamLibraryScanState({
        status: "error",
        message: "Steam library scan failed. Try again.",
      });
    }
  }, [providerConfig, providerId, steamLibraryScanState.status]);
  const dashboardLoader = useMemo(
    () => () => {
      const forceRefresh = dashboardForceRefreshNextLoad.current;
      dashboardForceRefreshNextLoad.current = false;

      if (forceRefresh) {
        startDeckyProviderProfileDataSession(providerId);
      }

      const loader = () => loadDeckyDashboardStateForFullScreenEntry(providerId, "qam-entry");
      return loadDeckyCompactDashboardState(providerId, loader, forceRefresh);
    },
    [dashboardRefreshNonce, providerId],
  );
  const initialDashboardState = readDeckyCompactDashboardState(providerId)
    ?? (providerId === "retroachievements" ? getDeckyDashboardStateForFullScreenEntryInitial(providerId) : initialDeckyBootstrapState);
  const state = useAsyncResourceState(dashboardLoader, initialDashboardState);
  const activityCalendarLoader = useMemo(
    () => () => {
      activityCalendarForceRefreshNextLoad.current = false;
      // RA calendar data is hydrated from verified history during profile entry,
      // then presented atomically with that profile. This hook starts no import.
      return Promise.resolve(initialDeckyActivityCalendarState);
    },
    [dashboardRefreshNonce, providerId],
  );
  const activityCalendarState = useAsyncResourceState(
    activityCalendarLoader,
    providerId === "retroachievements" && initialDashboardState.data?.activityCalendarUnlocks !== undefined
      ? { ...initialDeckyActivityCalendarState, data: initialDashboardState.data.activityCalendarUnlocks }
      : initialDeckyActivityCalendarState,
  );
  const steamActivityLoader = useMemo(
    () => () => providerId === STEAM_PROVIDER_ID
      ? loadDeckyAchievementHistoryStateForFullScreenEntry(providerId)
      : Promise.resolve(initialDeckyAchievementHistoryState),
    [dashboardRefreshNonce, providerId],
  );
  const steamActivityState = useAsyncResourceState(
    steamActivityLoader,
    providerId === STEAM_PROVIDER_ID
      ? getDeckyAchievementHistoryStateForFullScreenEntryInitial(providerId)
      : initialDeckyAchievementHistoryState,
  );
  const steamId = providerId === STEAM_PROVIDER_ID
    ? (providerConfig as SteamProviderConfig | undefined)?.steamId64.trim()
    : undefined;
  const steamHuntersPersonalDataEnabled = settings.steamHuntersPersonalDataEnabled;
  const steamHuntersProfileLoader = useMemo(
    () => () => {
      if (!steamHuntersPersonalDataEnabled || steamId === undefined || steamId.length === 0) {
        return Promise.resolve(getDeckySteamHuntersProfileStateForFullScreenEntryInitial(undefined));
      }

      return loadDeckySteamHuntersProfileStateForFullScreenEntry(STEAM_PROVIDER_ID);
    },
    [dashboardRefreshNonce, steamId, steamHuntersPersonalDataEnabled],
  );
  const steamHuntersProfileInitialState = providerId === STEAM_PROVIDER_ID
    ? getDeckySteamHuntersProfileStateForFullScreenEntryInitial(providerId)
    : initialDeckySteamHuntersProfileState;
  const steamHuntersProfileState = useAsyncResourceState(
    steamHuntersProfileLoader,
    steamHuntersProfileInitialState,
  );
  const steamHuntersProfile = steamHuntersPersonalDataEnabled
    && steamHuntersProfileInitialState.status !== "error"
    && steamHuntersProfileState.data?.steamId === steamId
    ? steamHuntersProfileState.data
    : undefined;
  const isSteamCompactProfileLoading =
    providerId === STEAM_PROVIDER_ID &&
    state.status !== "error" &&
    (!isRenderableDashboardState(state) || state.isRefreshing === true ||
      (steamHuntersPersonalDataEnabled && steamId !== undefined && steamId.length > 0 &&
        (steamHuntersProfileInitialState.status === "loading" ||
          steamHuntersProfileState.status === "idle" || steamHuntersProfileState.status === "loading" ||
          steamHuntersProfileState.status === "refreshing" || steamHuntersProfileState.isRefreshing === true)));
  const isRetroAchievementsCompactProfileLoading =
    providerId === "retroachievements" &&
    state.status !== "error" &&
    (!isRenderableDashboardState(state) || state.isRefreshing === true);
  const isCompactProfileLoading = isSteamCompactProfileLoading || isRetroAchievementsCompactProfileLoading;
  const dashboardReentryRefreshKey = `${providerId}:${state.status}:${state.data?.profile.providerId ?? "none"}:${state.error?.kind ?? "none"}:${state.error?.debugMessage ?? "none"}`;
  const lastDashboardReentryRefreshKey = useRef<string | undefined>(undefined);

  useEffect(() => {
    const previousSettingsSignature = lastDeckyDashboardSettingsSignature;
    lastDeckyDashboardSettingsSignature = dashboardSettingsSignature;

    if (previousSettingsSignature === undefined || previousSettingsSignature === dashboardSettingsSignature) {
      return;
    }

    requestDashboardReload(true);
  }, [dashboardSettingsSignature, requestDashboardReload]);

  useEffect(() => {
    if (readDeckyCompactDashboardState(providerId) !== undefined) {
      lastDashboardReentryRefreshKey.current = undefined;
      return;
    }

    if (!shouldRefreshDashboardOnEntry({ providerId, state })) {
      lastDashboardReentryRefreshKey.current = undefined;
      return;
    }

    if (lastDashboardReentryRefreshKey.current === dashboardReentryRefreshKey) {
      return;
    }

    lastDashboardReentryRefreshKey.current = dashboardReentryRefreshKey;
    requestDashboardReload(true);
  }, [dashboardReentryRefreshKey, providerId, requestDashboardReload, state]);

  const visibleState = useMemo(() => {
    if (!isRenderableDashboardState(state)) {
      return state;
    }

    return {
      ...state,
      data: {
        ...state.data,
        recentAchievements: state.data.recentAchievements.slice(0, dashboardPreferences.recentAchievementsCount),
        recentUnlocks: state.data.recentUnlocks.slice(0, dashboardPreferences.recentAchievementsCount),
        recentlyPlayedGames: state.data.recentlyPlayedGames.slice(0, dashboardPreferences.recentlyPlayedCount),
      },
    };
  }, [dashboardPreferences.recentAchievementsCount, dashboardPreferences.recentlyPlayedCount, state]);
  const steamLibraryScanStatusLabel =
    providerId === STEAM_PROVIDER_ID
      ? steamLibraryScanState.status === "scanning"
        ? "Scanning library… this can take a few minutes"
        : steamLibraryScanState.status === "error"
          ? steamLibraryScanState.message
          : steamLibraryScanState.status === "success"
            ? "Library scan completed just now"
            : steamLibraryAchievementScanSummary !== undefined
              ? `Library scan updated ${formatSteamLibraryScanUpdatedLabel(steamLibraryAchievementScanSummary.scannedAt) ?? "just now"}`
              : "No full-library scan yet"
      : undefined;

  const steamLibraryScanButtonLabel =
    providerId === STEAM_PROVIDER_ID
      ? steamLibraryScanState.status === "scanning"
        ? "Scanning full Steam library…"
        : steamLibraryScanState.status === "success" || steamLibraryScanState.status === "error"
          ? "Scan full Steam library again"
          : steamLibraryAchievementScanSummary !== undefined
            ? "Scan full Steam library again"
            : "Scan full Steam library"
      : undefined;

  return isRenderableDashboardState(visibleState) && !isCompactProfileLoading ? (
    <DeckyDashboardView
      state={visibleState}
      {...(state.data !== undefined ? { upNextCandidateGames: state.data.recentlyPlayedGames } : {})}
      {...(providerId === STEAM_PROVIDER_ID && state.data !== undefined
        ? {
            steamActivityKnownGames: [
              ...(steamLibraryAchievementScanSummary === undefined
                ? []
                : buildDeckySteamCompletionProgressSnapshotFromSummary(steamLibraryAchievementScanSummary).games),
              ...state.data.recentlyPlayedGames,
            ],
          }
        : {})}
      {...(providerId === STEAM_PROVIDER_ID && steamActivityState.data !== undefined
        ? { steamActivityEntries: steamActivityState.data.entries }
        : {})}
      {...(steamLibraryAchievementScanSummary !== undefined
        ? { steamLibraryAchievementScanSummary }
        : {})}
      onBackToProviders={onBackToProviders}
      onOpenSettings={onOpenSettings}
      isShowingSteamCompactSettings={isShowingSteamCompactSettings}
      onCloseSteamCompactSettings={onCloseSteamCompactSettings}
      isShowingRetroAchievementsCompactSettings={isShowingRetroAchievementsCompactSettings}
      onCloseRetroAchievementsCompactSettings={onCloseRetroAchievementsCompactSettings}
      onRefreshDashboard={() => {
        requestDashboardReload(true);
      }}
      {...(providerId === "retroachievements"
        ? {
            ...((activityCalendarState.data ?? state.data?.activityCalendarUnlocks) !== undefined
              ? { retroAchievementsActivityCalendarUnlocks: activityCalendarState.data ?? state.data?.activityCalendarUnlocks! }
              : {}),
            retroAchievementsConnectionState,
            onUpdateRetroAchievementsCredentials: onOpenSettings,
          }
        : {})}
      {...(providerId === "steam" ? { steamConnectionState, onUpdateSteamCredentials: onOpenSettings } : {})}
      onOpenGameDetail={onOpenGameDetail}
      onOpenGameAchievements={onOpenGameAchievements}
      onOpenAchievementDetail={onOpenAchievementDetail}
      onOpenProfile={onOpenProfile}
      onOpenAchievementHistory={onOpenAchievementHistory}
      onOpenCompletionProgress={onOpenCompletionProgress}
      {...(steamHuntersProfile !== undefined ? { steamHuntersProfile } : {})}
      {...(providerId === STEAM_PROVIDER_ID && steamLibraryScanButtonLabel !== undefined && steamLibraryScanStatusLabel !== undefined
        ? {
            steamLibraryScanAction: {
              label: steamLibraryScanButtonLabel,
              statusLabel: steamLibraryScanStatusLabel,
              disabled: providerConfig === undefined || steamLibraryScanState.status === "scanning",
              onClick: requestSteamLibraryScan,
            },
          }
        : {})}
    />
  ) : providerId === STEAM_PROVIDER_ID ? (
    <DeckyCompactLoadingState
      steamTheme
      description={state.error?.userMessage ?? (steamHuntersPersonalDataEnabled
        ? "Fetching the latest Steam profile and SteamHunters data."
        : "Fetching the latest Steam profile data.")}
      isError={state.status === "error"}
      onCancel={onBackToProviders}
      title={state.status === "error" ? "Steam profile unavailable" : "Loading Steam profile..."}
    />
  ) : providerId === "retroachievements" ? (
    <DeckyCompactLoadingState
      description={state.error?.userMessage ?? "Fetching the latest RetroAchievements profile and unlock activity."}
      isError={state.status === "error"}
      onCancel={onBackToProviders}
      title={state.status === "error" ? "RetroAchievements profile unavailable" : "Loading RetroAchievements profile..."}
    />
  ) : (
    <PlaceholderState
      title="Achievement Companion"
      description="Loading your selected provider dashboard."
      providerId={providerId}
      state={visibleState}
      footer={
        <div style={getChooserActionRowStyle()}>
          <DeckyCompactPillActionGroup style={getChooserPillGroupStyle()}>
            <DeckyCompactPillActionItem
              label="Back"
              ariaLabel="Return to provider chooser"
              onClick={onBackToProviders}
              onCancelButton={onBackToProviders}
            />
            <DeckyCompactPillActionItem
              label="Settings"
              onClick={onOpenSettings}
              onCancelButton={onBackToProviders}
            />
          </DeckyCompactPillActionGroup>
          <span>The compact panel will show your overview, recent achievements, and recently played games when data is ready.</span>
        </div>
      }
    />
  );
}

function GameDetailScreen({
  game,
  onOpenFullScreenGame,
  onOpenCompactAchievements,
  onBackToDashboard,
  onOpenAchievementDetail,
  onRequestScrollReset,
  scrollResetNonce,
}: {
  readonly game: DeckyCompactGameDestination;
  readonly onOpenFullScreenGame: (game: DeckyCompactGameDestination) => void;
  readonly onOpenCompactAchievements: (game: DeckyCompactGameDestination, achievementId?: string) => void;
  readonly onBackToDashboard: () => void;
  readonly onOpenAchievementDetail: (achievementId: string, onClose?: () => void) => void;
  readonly onRequestScrollReset: () => void;
  readonly scrollResetNonce: number;
}): JSX.Element {
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
  const loadSelectedGameDetail = useMemo(
    () => () => game.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        game.gameId,
        () => resolveDeckyCompactAchievementResource(game.providerId, game.gameId),
      )
      : loadDeckyCompactGameState(
        game.providerId,
        game.gameId,
        () => loadGameDetailState(game.providerId, game.gameId),
      ),
    [game.gameId, game.providerId],
  );
  const initialGameDetailState = game.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(game.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(game.providerId, game.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadSelectedGameDetail, initialGameDetailState);
  const overviewState = readDeckyCompactGameOverviewState(game.providerId, game.gameId);
  return (
    <TopAlignedScrollViewport
      restoreAfterLayout={overviewState.scrollTop !== undefined && overviewState.scrollTop > 0}
      restoreScrollTop={overviewState.scrollTop}
      resetNonce={scrollResetNonce}
      scrollKey={`game-detail:${game.providerId}:${game.gameId}`}
    >
      {isRenderableGameDetailState(loader) ? (
        <DeckyGameDetailView
          achievementMode={achievementMode}
          onBackToDashboard={onBackToDashboard}
          onOpenAchievementDetail={onOpenAchievementDetail}
          onOpenFullScreenPage={
            platform.navigation !== undefined
              ? () => {
                  onRequestScrollReset();
                  onOpenFullScreenGame(game);
                }
              : undefined
          }
          onOpenCompactAchievements={(achievementId) => onOpenCompactAchievements(game, achievementId)}
          state={loader}
        />
      ) : game.providerId === STEAM_PROVIDER_ID ? (
        <DeckyCompactLoadingState
          steamTheme
          description={loader.error?.userMessage ?? "Fetching the latest Steam game and SteamHunters data."}
          isError={loader.status === "error"}
          onCancel={onBackToDashboard}
          title={loader.status === "error" ? "Steam game unavailable" : `Loading ${game.gameTitle}...`}
        />
      ) : (
        <DeckyCompactLoadingState
          description={loader.error?.userMessage ?? "Fetching game details from RetroAchievements."}
          isError={loader.status === "error"}
          onCancel={onBackToDashboard}
          title={loader.status === "error" ? "RetroAchievements game unavailable" : `Loading ${game.gameTitle}...`}
        />
      )}
    </TopAlignedScrollViewport>
  );
}

function CompactAchievementListScreen({
  destination,
  onBack,
  onOpenAchievement,
}: {
  readonly destination: DeckyCompactAchievementListDestination;
  readonly onBack: () => void;
  readonly onOpenAchievement: (achievementId: string) => void;
}): JSX.Element {
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
  const loadAchievementList = useMemo(
    () => () => destination.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      )
      : loadDeckyCompactGameState(
        destination.providerId,
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      ),
    [destination.gameId, destination.providerId],
  );
  const initialGameDetailState = destination.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(destination.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(destination.providerId, destination.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadAchievementList, initialGameDetailState);
  const model = isRenderableGameDetailState(loader)
    ? buildCompactAchievementListModel(loader.data, achievementMode)
    : undefined;
  const restoredPageState = readDeckyCompactAchievementPageState(
    destination.providerId,
    destination.gameId,
    model?.initialVisibleCount ?? 12,
  );
  const [isScrollRestored, setIsScrollRestored] = useState(false);
  const handleScrollRestoreComplete = useCallback(() => setIsScrollRestored(true), []);
  const handleBack = useCallback(() => {
    clearDeckyCompactAchievementRevealRequest(destination.providerId, destination.gameId);
    onBack();
  }, [destination.gameId, destination.providerId, onBack]);
  const focusRestorationReady = restoredPageState.scrollTop <= 0 || isScrollRestored;

  return (
    <TopAlignedScrollViewport
      onRestoreAfterLayoutComplete={handleScrollRestoreComplete}
      restoreAfterLayout
      restoreScrollTop={restoredPageState.scrollTop}
      scrollKey={`achievement-list:${destination.providerId}:${destination.gameId}`}
    >
      {model !== undefined ? (
        <DeckyCompactAchievementList
          embedded={false}
          focusRestorationReady={focusRestorationReady}
          model={model}
          onBack={handleBack}
          onOpenAchievement={onOpenAchievement}
        />
      ) : (
        <DeckyCompactLoadingState
          steamTheme={destination.providerId === STEAM_PROVIDER_ID}
          description={loader.error?.userMessage ?? (
            destination.providerId === STEAM_PROVIDER_ID
              ? "Fetching Steam achievements and SteamHunters data."
              : "Fetching achievements from RetroAchievements."
          )}
          isError={loader.status === "error"}
          onCancel={handleBack}
          title={loader.status === "error" ? "Achievements unavailable" : `Loading ${destination.gameTitle} achievements...`}
        />
      )}
    </TopAlignedScrollViewport>
  );
}

function DeckySteamCompactAchievementDetailSurface({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const surfaceRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    const ownerWindow = surface?.ownerDocument.defaultView;
    if (surface === null || ownerWindow === null || ownerWindow === undefined) {
      return;
    }
    const frame = ownerWindow.requestAnimationFrame(() => {
      // The page wrapper must not own focus: a Focusable wrapper traps QAM's
      // vertical navigation before it can reach the clickable game context.
      const initialFocusTarget = surface.querySelector<HTMLElement>("[role='group'][aria-label^='Achievement ']")
        ?? surface.querySelector<HTMLElement>("[role='button']");
      takeDeckySteamGamepadFocus(initialFocusTarget);
    });
    return () => ownerWindow.cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      ref={surfaceRef}
      aria-label="Achievement details"
    >
      {children}
    </div>
  );
}

function CompactAchievementDetailScreen({
  destination,
  onBack,
  onOpenCompactGame,
  onOpenFullScreenGame,
}: {
  readonly destination: DeckyCompactAchievementDestination;
  readonly onBack: () => void;
  readonly onOpenCompactGame: () => void;
  readonly onOpenFullScreenGame: () => void;
}): JSX.Element {
  const achievementMode = useDeckySettings().retroAchievementsAchievementMode;
  const loadAchievementGameDetail = useMemo(
    () => () => destination.providerId === STEAM_PROVIDER_ID
      ? loadDeckyCompactSteamGameState(
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      )
      : loadDeckyCompactGameState(
        destination.providerId,
        destination.gameId,
        () => resolveDeckyCompactAchievementResource(destination.providerId, destination.gameId),
      ),
    [destination.gameId, destination.providerId],
  );
  const initialGameDetailState = destination.providerId === STEAM_PROVIDER_ID
    ? readDeckyCompactSteamGameState(destination.gameId) ?? initialDeckyGameDetailState
    : readDeckyCompactGameState(destination.providerId, destination.gameId) ?? initialDeckyGameDetailState;
  const loader = useAsyncResourceState(loadAchievementGameDetail, initialGameDetailState);
  const model = isRenderableGameDetailState(loader)
    ? buildCompactAchievementDetailModel(loader.data, destination.achievementId, achievementMode)
    : undefined;

  const detailContent = model === undefined ? undefined : (
    <DeckyAchievementDetailView
      model={model}
      onBack={onBack}
      onOpenCompactGame={onOpenCompactGame}
      onOpenFullScreenGame={
        model.showLegacyActions && platform.navigation !== undefined ? onOpenFullScreenGame : undefined
      }
    />
  );

  return (
    <TopAlignedScrollViewport
      key={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
      scrollKey={`achievement:${destination.providerId}:${destination.gameId}:${destination.achievementId}`}
    >
      {model !== undefined ? (
        <DeckySteamCompactAchievementDetailSurface>
          {detailContent}
        </DeckySteamCompactAchievementDetailSurface>
      ) : (
        <DeckyCompactLoadingState
          steamTheme={destination.providerId === STEAM_PROVIDER_ID}
          description={loader.error?.userMessage ?? (
            destination.providerId === STEAM_PROVIDER_ID
              ? "Fetching the Steam achievement and SteamHunters data."
              : "Fetching achievement details from RetroAchievements."
          )}
          isError={loader.status === "error" || isRenderableGameDetailState(loader)}
          onCancel={onBack}
          title={loader.status === "error" || isRenderableGameDetailState(loader)
            ? "Achievement unavailable"
            : "Loading achievement details..."}
        />
      )}
    </TopAlignedScrollViewport>
  );
}

function GamePageBadgeSettingsFields({ settings, native = false }: {
  readonly settings: AchievementCompanionSettings;
  readonly native?: boolean;
}): JSX.Element {
  return (
    <>
    <PanelSectionRow>
      <DeckyAppearanceSettingsRow native={native}><ToggleField {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})} childrenContainerWidth="max" bottomSeparator={native ? "standard" : "none"}
        label={native ? "Show game page badge" : <span style={getGamePageBadgeLabelStyle()}>Show game page badge</span>}
        description={native ? "Progress on game pages." : <span style={getGamePageBadgeDescriptionStyle()}>Progress on game pages.</span>}
        checked={settings.showGamePageAchievementBadge}
        highlightOnFocus
        onChange={(showGamePageAchievementBadge) => {
          void saveDeckySettings({
            ...readDeckySettings(),
            showGamePageAchievementBadge,
          });
        }}
      /></DeckyAppearanceSettingsRow>
    </PanelSectionRow>

    <GamePageUpNextDisplayDropdown label="Up Next Preview" setting="gamePageUpNextPreview" native={native} mode={settings.gamePageUpNextPreview} disabled={!settings.showGamePageAchievementBadge} />
    <GamePageUpNextDisplayDropdown label="Achievement Description" setting="gamePageUpNextDescription" native={native} mode={settings.gamePageUpNextDescription} disabled={!settings.showGamePageAchievementBadge} />

    <GamePageBadgeStyleDropdown
      native={native}
      selectedStyle={settings.gamePageAchievementBadgeStyle}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(gamePageAchievementBadgeStyle) => {
        void saveDeckySettings({
          ...readDeckySettings(),
          gamePageAchievementBadgeStyle,
        });
      }}
    />

    <GamePageBadgeSizeDropdown
      native={native}
      selectedSize={settings.gamePageAchievementBadgeSize}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(gamePageAchievementBadgeSize) => {
        void saveDeckySettings({
          ...readDeckySettings(),
          gamePageAchievementBadgeSize,
        });
      }}
    />

    <GamePageBadgePositionDropdown
      native={native}
      selectedPosition={settings.gamePageAchievementBadgePosition}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(gamePageAchievementBadgePosition) => {
        void saveDeckySettings({
          ...readDeckySettings(),
          gamePageAchievementBadgePosition,
        });
      }}
    />

    {settings.gamePageAchievementBadgeStyle === "classic" ? (<>
    <GamePageBadgeColorDropdown
      native={native}
      label="Perfected color"
      description="Color used for completed Steam achievement sets."
      selectedColor={settings.gamePageAchievementBadgeColors.perfected}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("perfected", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label="Mastered color"
      description="Color used for mastered RetroAchievements games."
      selectedColor={settings.gamePageAchievementBadgeColors.mastered}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("mastered", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label="Beaten color"
      description="Color used for beaten RetroAchievements games."
      selectedColor={settings.gamePageAchievementBadgeColors.beaten}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("beaten", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label="In Progress color"
      description="Color used while a ready game is still in progress."
      selectedColor={settings.gamePageAchievementBadgeColors.inProgress}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("inProgress", color)}
    />
    </>) : null}
    </>
  );
}

function DeckyBootstrapStateBridge(): JSX.Element {
  const providerConfigs = useDeckyProviderConfigs();
  const settings = useDeckySettings();
  const nativeProviderMenu = settings.theme === "ac-steam-decky";
  const compactNavigation = useDeckyCompactNavigation();
  const previousCompactNavigation = useRef(compactNavigation);
  const previousNativeProviderMenu = useRef(nativeProviderMenu);
  const nativeSettingsEntry = useRef<HTMLElement | null>(null);
  const nativeProviderEntries = useRef<Partial<Record<ProviderId, HTMLElement | null>>>({});
  const legacyThemeSettingsEntry = useRef<HTMLDivElement>(null);
  const [providerChooserFocusRequest, setProviderChooserFocusRequest] = useState(
    () => shouldRequestDeckyProviderInitialFocus(compactNavigation) ? 1 : 0,
  );
  useLayoutEffect(() => {
    const previous = previousCompactNavigation.current;
    const wasNative = previousNativeProviderMenu.current;
    previousCompactNavigation.current = compactNavigation;
    previousNativeProviderMenu.current = nativeProviderMenu;
    if (compactNavigation.kind === "provider-chooser") {
      if (nativeProviderMenu && (previous.kind === "provider-menu" || !wasNative)) {
        return requestDeckySteamGamepadFocusAfterMount(nativeSettingsEntry.current);
      }
      if (!nativeProviderMenu && previous.kind === "provider-menu") {
        return requestDeckySteamGamepadFocusAfterMount(legacyThemeSettingsEntry.current);
      }
    }
    if (
      shouldRequestDeckyCompactDashboardFocusRestore(previous, compactNavigation)
      || shouldRequestDeckyCompactGameFocusRestore(previous, compactNavigation)
    ) {
      requestDeckyCompactFocusRestore();
    }
  }, [compactNavigation, nativeProviderMenu]);
  const returnFromCompactDestination = useCallback(() => {
    returnFromDeckyCompactDestination(compactNavigation);
  }, [compactNavigation]);
  const returnToProviderChooser = useCallback(() => {
    // Back from a provider loader is a cancellation boundary. Invalidate its
    // in-flight work before another provider can mount so a fast B -> provider
    // handoff always starts the newly selected provider's own refresh.
    clearDeckyCompactSessionResources();
    returnFromDeckyCompactDestination(compactNavigation);
    dispatchDeckyScrollReset("providers");
    setProviderChooserFocusRequest((request) => request + 1);
  }, [compactNavigation]);
  const openProviderDashboard = useCallback((providerId: ProviderId) => {
    void deckyDiagnosticLogger.record({ event: "provider_opened", providerId, entryPoint: "qam" });
    // A chooser selection must never reuse a previous provider's transient
    // loading state or cached promise, including when Back and A are batched
    // by GamepadUI before React commits the chooser in between.
    clearDeckyCompactSessionResources();
    setDeckyCompactNavigation({ kind: "provider-dashboard", providerId });
  }, []);
  const openCompactAchievementModal = useCallback((target: {
    readonly providerId: ProviderId;
    readonly gameId: string;
    readonly gameTitle: string;
    readonly achievementId: string;
    readonly onDismiss?: () => void;
  }) => {
    const origin = compactNavigation;
    openDeckyAchievementDetailModal({
      providerId: target.providerId,
      gameId: target.gameId,
      achievementId: target.achievementId,
      compactContext: {
        onDismiss: () => {
          if (target.onDismiss !== undefined) target.onDismiss();
          else requestDeckyCompactFocusRestore();
        },
        onViewGame: () => {
          if (origin.kind === "game" && origin.providerId === target.providerId && origin.gameId === target.gameId) {
            requestDeckyCompactFocusRestore();
            return;
          }
          setDeckyCompactNavigation(buildDeckyCompactAchievementModalGameDestination(origin, target));
        },
      },
    });
  }, [compactNavigation]);
  const [detailScrollResetNonce, setDetailScrollResetNonce] = useState(0);
  const [providerListHasReceivedFocus, setProviderListHasReceivedFocus] = useState(false);
  const [pluginSettingsExpanded, setPluginSettingsExpanded] = useState(
    readDeckyPluginSettingsExpanded,
  );
  const [updatesExpanded, setUpdatesExpanded] = useState(readDeckyUpdatesExpanded);
  const [themeSettingsExpanded, setThemeSettingsExpanded] = useState(
    readDeckyThemeSettingsExpanded,
  );
  const [gamePageBadgeSettingsExpanded, setGamePageBadgeSettingsExpanded] = useState(
    readDeckyGamePageBadgeSettingsExpanded,
  );
  const returnToLegacyAppearance = (theme: AchievementCompanionTheme): void => {
    if (theme === "ac-steam-decky" || readDeckySettings().theme !== theme ||
      readDeckyCompactNavigation() !== compactNavigation) return;
    setPluginSettingsExpanded(true);
    writeDeckyPluginSettingsExpanded(true);
    setThemeSettingsExpanded(true);
    writeDeckyThemeSettingsExpanded(true);
    setDeckyCompactNavigation({ kind: "provider-chooser" });
  };
  const providerInitialFocusTargetRef = useRef<HTMLElement | null>(null);
  const providerConfigsSignature = `${providerConfigs.retroAchievements?.username ?? ""}:${providerConfigs.retroAchievements?.hasApiKey ? 1 : 0}:${providerConfigs.steam?.steamId64 ?? ""}:${providerConfigs.steam?.hasApiKey ? 1 : 0}`;
  const enabledProviders = useMemo(() => getDeckyProviderOptions(providerConfigs), [providerConfigs]);
  const visibleProviders = useMemo(
    () => enabledProviders.filter((provider) => provider.enabled),
    [enabledProviders],
  );
  const selectedProviderId = compactNavigation.kind === "provider-dashboard" || compactNavigation.kind === "settings"
    ? compactNavigation.providerId
    : undefined;
  const selectedGame = compactNavigation.kind === "game" ? compactNavigation : undefined;
  const selectedAchievementList = compactNavigation.kind === "achievement-list" ? compactNavigation : undefined;
  const selectedAchievement = compactNavigation.kind === "achievement" ? compactNavigation : undefined;
  const selectedProviderConfig =
    selectedProviderId === "retroachievements"
      ? providerConfigs.retroAchievements
      : selectedProviderId === "steam"
        ? providerConfigs.steam
        : undefined;
  const lastProviderConfigsSignature = useRef<string | undefined>(undefined);

  const setProviderInitialFocusTarget = useCallback((node: HTMLElement | null) => {
    providerInitialFocusTargetRef.current = node;
  }, []);

  useLayoutEffect(() => {
    if (compactNavigation.kind !== "provider-chooser" || providerChooserFocusRequest === 0 || providerInitialFocusTargetRef.current === null) {
      return;
    }

    const attempt = createDeckyProviderInitialFocusAttempt({
      requestAnimationFrame: window.requestAnimationFrame.bind(window),
      cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
      requestFocus: (target) => requestDeckyProviderInitialFocus(target, {
        getNavigationTrees: readDeckyGamepadNavigationTrees,
      }),
    });
    attempt.start(providerInitialFocusTargetRef.current);

    return () => {
      attempt.cancel();
    };
  }, [providerChooserFocusRequest, selectedProviderId]);

  const openProviderFullScreenView = useCallback((
    providerId: string,
    view: "profile" | "achievement-history" | "completion-progress",
  ) => {
    dispatchDeckyScrollReset("dashboard");
    void platform.navigation?.go({
      view,
      providerId,
      surface: "full-screen",
    });
  }, []);

  useEffect(() => {
    const previousSignature = lastProviderConfigsSignature.current;
    lastProviderConfigsSignature.current = providerConfigsSignature;

    if (previousSignature === undefined || previousSignature === providerConfigsSignature) {
      return;
    }

    resetDeckyCompactAchievementPageState();
    const destination = readDeckyCompactNavigation();
    // Saving an account from the modal must keep its chooser or hub button mounted.
    if (destination.kind !== "provider-menu" && destination.kind !== "provider-chooser") {
      setDeckyCompactNavigation({ kind: "provider-chooser" });
    }
  }, [providerConfigsSignature]);

  useEffect(() => {
    if (selectedProviderId === undefined || selectedProviderConfig !== undefined) {
      return;
    }

    setDeckyCompactNavigation({ kind: "provider-chooser" });
  }, [selectedProviderConfig, selectedProviderId]);

  return (
    <>
      {selectedAchievement !== undefined ? (
        <CompactAchievementDetailScreen
          destination={selectedAchievement}
          onBack={() => {
            returnFromCompactDestination();
          }}
          onOpenCompactGame={() => {
            setDeckyCompactNavigation({
              kind: "game",
              providerId: selectedAchievement.providerId,
              gameId: selectedAchievement.gameId,
              gameTitle: selectedAchievement.gameTitle,
              returnToAchievement: {
                achievementId: selectedAchievement.achievementId,
                parent: selectedAchievement.parent,
                ...(selectedAchievement.achievementListParent !== undefined
                  ? { achievementListParent: selectedAchievement.achievementListParent }
                  : {}),
              },
            });
          }}
          onOpenFullScreenGame={() => {
            void platform.navigation?.go({
              view: "game",
              providerId: selectedAchievement.providerId,
              gameId: selectedAchievement.gameId,
              surface: "full-screen",
            });
          }}
        />
      ) : selectedAchievementList !== undefined ? (
        <CompactAchievementListScreen
          destination={selectedAchievementList}
          onBack={() => {
            returnFromCompactDestination();
          }}
          onOpenAchievement={(achievementId) => {
            openCompactAchievementModal({
              providerId: selectedAchievementList.providerId,
              gameId: selectedAchievementList.gameId,
              gameTitle: selectedAchievementList.gameTitle,
              achievementId,
            });
          }}
        />
      ) : selectedGame !== undefined ? (
        <>
          <GameDetailScreen
            key={`${selectedGame.providerId}:${selectedGame.gameId}`}
            game={selectedGame}
            onOpenFullScreenGame={(game) => {
              void platform.navigation?.go({
                view: "game",
                providerId: game.providerId,
                gameId: game.gameId,
                surface: "full-screen",
              });
            }}
            onOpenCompactAchievements={(game, achievementId) => {
              if (achievementId === undefined) {
                clearDeckyCompactAchievementRevealRequest(game.providerId, game.gameId);
              } else {
                requestDeckyCompactAchievementReveal(game.providerId, game.gameId, achievementId);
              }
              setDeckyCompactNavigation({
                kind: "achievement-list",
                providerId: game.providerId,
                gameId: game.gameId,
                gameTitle: game.gameTitle,
                parent: "game",
              });
            }}
            onBackToDashboard={() => {
              returnFromCompactDestination();
            }}
            onOpenAchievementDetail={(achievementId, onClose) => {
              openCompactAchievementModal({
                providerId: selectedGame.providerId,
                gameId: selectedGame.gameId,
                achievementId,
                gameTitle: selectedGame.gameTitle,
                ...(onClose !== undefined ? { onDismiss: onClose } : {}),
              });
            }}
            onRequestScrollReset={() => {
              setDetailScrollResetNonce((value) => value + 1);
            }}
            scrollResetNonce={detailScrollResetNonce}
          />
        </>
  ) : (
        <>
          {compactNavigation.kind === "provider-menu" ? (
            <DeckyNativeProviderMenuPage destination={compactNavigation} onBack={returnFromCompactDestination}
              onOpenPage={page => setDeckyCompactNavigation({ kind: "provider-menu", page })}
              onProviderSettings={onClose => openDeckyNativeProviderSettingsModal({ onClose })}
              onOpenLatestRelease={openDeckyLatestRelease}
              onOpenGitHub={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_GITHUB_URL)}
              onOpenKoFi={() => DeckyNavigation.NavigateToExternalWeb(ACHIEVEMENT_COMPANION_KOFI_URL)}
              appearance={<>
                <PanelSection><ThemeDropdown selectedTheme={settings.theme} native onThemeSaved={returnToLegacyAppearance} /></PanelSection>
                <PanelSection title="Game Page Badge"><GamePageBadgeSettingsFields settings={settings} native /></PanelSection>
                <PanelSection><NativeSteamLanguageDropdown value={settings.nativeSteamLanguage} native /></PanelSection>
                <PanelSection><EmulatorToastDropdown value={settings.emulatorToastMode} native /></PanelSection>
                <PanelSection><DeckyResetAppearanceButton compact native onReset={() => returnToLegacyAppearance(readDeckySettings().theme)} /></PanelSection>
              </>}
            />
          ) : selectedProviderId === undefined ? (
            <TopAlignedScrollViewport scrollKey="providers">
              <>
                <PanelSection>
                  <PanelSectionRow>
                    <Focusable
                      // Prefer RA only on first entry; afterward native focus should resume the last card.
                      {...(!providerListHasReceivedFocus
                        ? { navEntryPreferPosition: NavEntryPositionPreferences.PREFERRED_CHILD }
                        : {})}
                      preferredFocus
                      style={nativeProviderMenu ? undefined : getChooserProviderListStyle()}
                    >
                      {visibleProviders.map((provider, index) => (
                        <ProviderLauncherCard
                          key={provider.id}
                          native={nativeProviderMenu}
                          providerId={provider.id}
                          iconSrc={provider.iconSrc}
                          label={provider.label}
                          connected={provider.connected}
                          ariaLabel={
                            provider.connected
                              ? `${provider.label} provider, configured`
                              : `${provider.label} provider, needs setup`
                          }
                          statusLabel={provider.connected ? "Configured" : "Set up"}
                          preferredFocus={index === 0}
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          {...(nativeProviderMenu ? { elementRef: (element: HTMLElement | null) => {
                            nativeProviderEntries.current[provider.id] = element;
                            if (index === 0) setProviderInitialFocusTarget(element);
                          } } : index === 0 ? { elementRef: setProviderInitialFocusTarget } : {})}
                          onClick={() => {
                            if (!provider.enabled) {
                              return;
                            }

                            if (nativeProviderMenu && !provider.connected &&
                              (provider.id === "steam" || provider.id === "retroachievements")) {
                              openDeckyNativeProviderSettingsModal({
                                initialProvider: provider.id,
                                onClose: () => requestDeckySteamGamepadFocusAfterMount(nativeProviderEntries.current[provider.id]),
                              });
                              return;
                            }

                            if (
                              (provider.id === "retroachievements" && providerConfigs.retroAchievements === undefined) ||
                              (provider.id === "steam" && providerConfigs.steam === undefined)
                            ) {
                              openDeckyProviderSettingsFromQam(provider.id);
                              return;
                            }

                            openProviderDashboard(provider.id);
                          }}
                        />
                      ))}
                      {nativeProviderMenu ? null : <>
                        <ProviderLauncherCard
                          providerId="settings"
                          iconSrc={undefined}
                          label="Provider Settings"
                          ariaLabel="Open provider settings"
                          preferredFocus={visibleProviders.length === 0}
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          {...(visibleProviders.length === 0 ? { elementRef: setProviderInitialFocusTarget } : {})}
                          onClick={() => {
                            void platform.navigation?.go({
                              view: "settings",
                              surface: "full-screen",
                            });
                          }}
                        />
                        <div
                          aria-orientation="horizontal"
                          data-achievement-companion-provider-menu-divider="true"
                          role="separator"
                          style={getProviderMenuDividerStyle()}
                        />
                        <PluginSettingsDisclosure
                          expanded={pluginSettingsExpanded}
                          onToggle={() => {
                            setPluginSettingsExpanded((expanded) => {
                              const nextExpanded = !expanded;
                              writeDeckyPluginSettingsExpanded(nextExpanded);
                              return nextExpanded;
                            });
                          }}
                        />
                      </>}
                    </Focusable>
                  </PanelSectionRow>
                </PanelSection>

                {nativeProviderMenu ? <PanelSection>
                  <PsnAccountDropdown native renderDisclosure={(label, expanded, onToggle) =>
                    <DeckyNativeProviderMenuButton label={label} icon={<PsnPlayStationSymbol />} expanded={expanded} onSelect={onToggle} />} />
                  <DeckyNativeProviderMenuButton label="Settings & Support" preferredFocus={visibleProviders.length === 0}
                    elementRef={element => {
                      nativeSettingsEntry.current = element;
                      if (visibleProviders.length === 0) setProviderInitialFocusTarget(element);
                    }}
                    onSelect={() => setDeckyCompactNavigation({ kind: "provider-menu", page: "hub" })}
                  />
                </PanelSection> : null}

                {!nativeProviderMenu && pluginSettingsExpanded ? (
                  <PanelSection>
                    <div data-achievement-companion-plugin-settings-card="true" style={getPluginSettingsContentCardStyle()}>
                      <DeckyAppearanceSettingsRowsStyle />
                      <PanelSectionRow>
                        <Field
                          ref={legacyThemeSettingsEntry}
                          label="Theme Settings"
                          focusable
                          highlightOnFocus
                          onActivate={() => {
                            setThemeSettingsExpanded((expanded) => {
                              const nextExpanded = !expanded;
                              writeDeckyThemeSettingsExpanded(nextExpanded);
                              return nextExpanded;
                            });
                          }}
                        >{themeSettingsExpanded ? "▴" : "▾"}</Field>
                      </PanelSectionRow>
                      {themeSettingsExpanded ? (
                        <ThemeDropdown selectedTheme={settings.theme} />
                      ) : null}
                      <PanelSectionRow>
                        <Field
                          label="Game Badge Settings"
                          focusable
                          highlightOnFocus
                          onActivate={() => {
                            setGamePageBadgeSettingsExpanded((expanded) => {
                              const nextExpanded = !expanded;
                              writeDeckyGamePageBadgeSettingsExpanded(nextExpanded);
                              return nextExpanded;
                            });
                          }}
                        >{gamePageBadgeSettingsExpanded ? "▴" : "▾"}</Field>
                      </PanelSectionRow>
                      {gamePageBadgeSettingsExpanded ? <GamePageBadgeSettingsFields settings={settings} /> : null}
                      <NativeSteamLanguageDropdown value={settings.nativeSteamLanguage} />
                      <EmulatorToastDropdown value={settings.emulatorToastMode} />
                      <DeckyResetAppearanceButton compact />
                    </div>
                  </PanelSection>
                ) : null}
                {nativeProviderMenu ? null : <div style={{ marginTop: -steamTheme.space.md }}>
                  <PanelSection>
                    <PanelSectionRow>
                      <div
                        data-ac-qam-news-support-stack="true"
                        style={getChooserProviderListStyle()}
                      >
                        <PsnAccountDropdown native={false} renderDisclosure={(label, expanded, onToggle) =>
                          <PluginSettingsDisclosure label={label} ariaLabel={label} icon={<PsnPlayStationSymbol />} expanded={expanded} onToggle={onToggle} />}
                          cardStyle={{ ...getPluginSettingsContentCardStyle(), margin: 0 }} />
                        <ProviderLauncherCard
                          providerId="news"
                          iconSrc={undefined}
                          label="What's New"
                          ariaLabel="Open latest release on GitHub"
                          onFocused={() => setProviderListHasReceivedFocus(true)}
                          onClick={openDeckyLatestRelease}
                        />
                        <div data-ac-qam-updates="true" style={{ width: "100%", minWidth: 0 }}>
                          <PluginSettingsDisclosure
                            label="Updates"
                            expanded={updatesExpanded}
                            onToggle={() => setUpdatesExpanded((expanded) => {
                              writeDeckyUpdatesExpanded(!expanded);
                              return !expanded;
                            })}
                          />
                          {updatesExpanded ? <div style={{ ...getPluginSettingsContentCardStyle(), margin: 0 }}>
                            <DeckyUpdateSettingsPanel compact />
                          </div> : null}
                        </div>
                        <QamSupportActions theme={settings.theme} />
                      </div>
                    </PanelSectionRow>
                  </PanelSection>
                </div>}
              </>
            </TopAlignedScrollViewport>
          ) : (
            <TopAlignedScrollViewport
              restoreAfterLayout={selectedProviderId === STEAM_PROVIDER_ID || selectedProviderId === "retroachievements"}
              restoreScrollTop={
                compactNavigation.kind !== "provider-dashboard"
                  ? undefined
                  : selectedProviderId === STEAM_PROVIDER_ID
                    ? readDeckySteamCompactFocusScrollTop()
                    : selectedProviderId === "retroachievements"
                      ? readDeckyRetroAchievementsCompactFocusScrollTop()
                      : undefined
              }
              scrollKey="dashboard"
            >
              <DashboardScreen
                key={selectedProviderId}
                providerId={selectedProviderId}
                onBackToProviders={() => {
                  returnToProviderChooser();
                }}
                onOpenSettings={() => {
                  void platform.navigation?.go({
                    view: "settings",
                    surface: "full-screen",
                    providerId: selectedProviderId,
                  });
                }}
                isShowingSteamCompactSettings={compactNavigation.kind === "settings" && selectedProviderId === STEAM_PROVIDER_ID}
                isShowingRetroAchievementsCompactSettings={compactNavigation.kind === "settings" && selectedProviderId === "retroachievements"}
                onCloseSteamCompactSettings={() => {
                  setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: STEAM_PROVIDER_ID });
                }}
                onCloseRetroAchievementsCompactSettings={() => {
                  setDeckyCompactNavigation({ kind: "provider-dashboard", providerId: "retroachievements" });
                }}
                onOpenGameDetail={(providerId, gameId, gameTitle) => {
                  setDeckyCompactNavigation({
                    kind: "game",
                    providerId,
                    gameId,
                    gameTitle,
                  });
                }}
                onOpenGameAchievements={(providerId, gameId, gameTitle, achievementId) => {
                  if (achievementId === undefined) {
                    clearDeckyCompactAchievementRevealRequest(providerId, gameId);
                  } else {
                    requestDeckyCompactAchievementReveal(providerId, gameId, achievementId);
                  }
                  setDeckyCompactNavigation({
                    kind: "achievement-list",
                    providerId,
                    gameId,
                    gameTitle,
                    parent: "provider-dashboard",
                  });
                }}
                onOpenAchievementDetail={(target) => {
                  openCompactAchievementModal({
                    providerId: target.game.providerId,
                    gameId: target.game.gameId,
                    achievementId: target.achievement.achievementId,
                    gameTitle: target.game.title,
                  });
                }}
                onOpenProfile={(providerId) => {
                  openProviderFullScreenView(providerId, "profile");
                }}
                onOpenAchievementHistory={(providerId) => {
                  openProviderFullScreenView(providerId, "achievement-history");
                }}
                onOpenCompletionProgress={(providerId) => {
                  openProviderFullScreenView(providerId, "completion-progress");
                }}
              />
            </TopAlignedScrollViewport>
          )}
        </>
      )}
    </>
  );
}

export function DeckyBootstrap(): JSX.Element {
  useEffect(() => {
    console.debug("[Achievement Companion] Decky bootstrap mounted");
  }, []);

  return (
    <>
      <DeckyFocusStyles />
      <DeckyBootstrapStateBridge />
    </>
  );
}

export default DeckyBootstrap;
