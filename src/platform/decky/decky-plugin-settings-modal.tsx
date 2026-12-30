import { HistoryControls } from "./ac-history-view";
import { readLibraryOption, subscribeNativeGlobalStatsPreference, writeLibraryOption } from "./decky-native-achievement-global-stats";
import { NativeSystemFields, RaGameStatsField, SteamHuntersField, SteamHuntersProfileField, SteamMetadataField } from "./decky-library-settings";
import { librarySystems } from "./decky-library-systems";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { achievementStyles, gamePageStyles, matchGamePage } from "./decky-native-console-style-preference";
import { useSyncExternalStore, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DropdownItem, PanelSection, PanelSectionRow, ToggleField } from "@decky/ui";
import {
  ACHIEVEMENT_CLIPS_AVAILABLE,
  ACHIEVEMENT_COMPANION_THEME_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS,
  GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS,
  GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS,
  NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS,
  NATIVE_STEAM_LANGUAGE_OPTIONS,
  type AchievementCompanionSettings,
  type AchievementCompanionTheme,
  type GamePageAchievementBadgeColor,
  type GamePageAchievementBadgeColors,
  type GamePageAchievementBadgePosition,
  type GamePageAchievementBadgeSize,
  type GamePageAchievementBadgeStyle,
  type GamePageUpNextPreview,
  type NativeAchievementLayoutPreference,
  type NativeSteamLanguage,
} from "@core/settings";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { readDeckySettings, saveDeckySettings, useDeckySettings } from "./decky-settings";
import { DeckyEmulatorToastSettings } from "./decky-emulator-toast-settings";
import { DeckyMilestoneSettings } from "./decky-milestone-settings";
import { DeckySteamAchievementToastSettings } from "./decky-steam-achievement-toast-settings";
import { DeckyAchievementClipSettings } from "./decky-achievement-clips-menu";
import { DeckyAppearanceSettingsRow, renderAppearanceDropdownValue } from "./decky-appearance-settings-row";
import { DeckyResetAppearanceButton } from "./decky-reset-appearance-button";
import { DeckyUpdateSettingsPanel } from "./decky-update-settings-panel";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { DeckyDiagnosticsSettings } from "./decky-diagnostics-settings";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { getDeckyGamePageAchievementBadgeColorPreview } from "./decky-game-page-achievement-badge-colors";
import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";
import { steamTheme } from "./steam-theme";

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
  { data: "ac-steam-decky", label: "Steam/Decky" },
  { data: "ac-terminal", label: "Terminal" },
  { data: "ac-velvet", label: "Velvet" },
];

const GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_LABELS: Readonly<
  Record<GamePageAchievementBadgePosition, NativeSteamMessage>
> = {
  "top-left": "emulatorToastTopLeft",
  "top-center": "emulatorToastTopCenter",
  "top-right": "emulatorToastTopRight",
  "bottom-left": "emulatorToastBottomLeft",
  "bottom-center": "emulatorToastBottomCenter",
  "bottom-right": "emulatorToastBottomRight",
};

const GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_LABELS: Record<GamePageAchievementBadgeSize, NativeSteamMessage> = {
  small: "emulatorToastSmall", medium: "emulatorToastMedium", large: "emulatorToastLarge",
};
const GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_LABELS: Record<GamePageAchievementBadgeStyle, NativeSteamMessage> = {
  dial: "qamDial", bar: "qamBar", minimal: "qamMinimal",
};

const GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS: Readonly<
  Record<GamePageAchievementBadgeColor, NativeSteamMessage>
> = {
  purple: "qamPurple",
  blue: "qamBlue",
  green: "qamGreen",
  gray: "qamGray",
  cyan: "qamCyan",
  gold: "gradeGold",
  red: "qamRed",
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
      <span>{t(GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS[color])}</span>
    </span>
  );
}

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

const pluginSettingsTabs = [
  { id: "theme", text: "qamTheme" },
  { id: "badge", text: "qamBadgeTab" },
  { id: "notifications", text: "qamNotificationsTab" },
  { id: "language", text: "qamLanguage" },
  { id: "updates", text: "qamUpdates" },
  { id: "history", text: "historyTab" },
  { id: "diagnostics", text: "qamDiagnosticsTab" },
] as const;

type PluginSettingsSection = (typeof pluginSettingsTabs)[number]["id"];

function SystemSettings() {
  const viewer = readDeckySteamShortcutViewer();
  const [key, setKey] = useState("steam");
  const guard = useDeckyCompactDropdownPopupGuard();
  const selected = librarySystems.find(item => item.system === key);
  const enabled = useSyncExternalStore(achievementStyles.subscribe, achievementStyles.read, achievementStyles.read);
  // Shared PSN/emulator and Xbox renderers own a single preference each.
  // Show every style once, even before a Steam viewer is available.
  const styles = new Map(librarySystems.flatMap(({ system, style }) =>
    style ? [[style, system] as const] : []));
  return <>
    {viewer && selected && <>
    <DeckyAppearanceSettingsRow native>
      <DropdownItem label={t("librarySettings")} description={t("settingsSystemHelp")} menuLabel={t("system")} indentLevel={NATIVE_QAM_FIELD_INDENT}
        layout="inline" childrenContainerWidth="max" selectedOption={key} onMenuWillOpen={guard}
        rgOptions={librarySystems.map(({ system, label }) => ({ data: system, label }))}
        onChange={({ data }) => setKey(data)} />
    </DeckyAppearanceSettingsRow>
    <NativeSystemFields key={key} viewer={viewer} {...selected} style={undefined} showProviderOptions={false} />
    </>}
    <h3 style={{ margin: "16px 0 8px" }}>{t("styleBySystem")}</h3>
    {Array.from(styles, ([render, id]) => <PanelSectionRow key={id}>
      {render((label, checked, onChange) => <ToggleField label={label} checked={checked} disabled={!enabled}
        highlightOnFocus indentLevel={NATIVE_QAM_FIELD_INDENT} onChange={onChange} />)}
    </PanelSectionRow>)}
  </>;
}

function StyleField({ label, description, preference }: { label: string; description: string; preference: typeof gamePageStyles }): JSX.Element {
  const checked = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return <PanelSectionRow><ToggleField label={label} description={description} checked={checked} highlightOnFocus
    indentLevel={NATIVE_QAM_FIELD_INDENT} onChange={preference.set} /></PanelSectionRow>;
}

function LibraryFields({ viewer }: { viewer: string }) {
  const comparisons = useSyncExternalStore(subscribeNativeGlobalStatsPreference, () => readLibraryOption(viewer, "comparisons"));
  const summaries = useSyncExternalStore(subscribeNativeGlobalStatsPreference, () => readLibraryOption(viewer, "summaries"));
  return <>
    <PanelSectionRow><ToggleField label={t("cmpTitle")} description={t("libraryCompareHelp")} checked={comparisons}
      highlightOnFocus onChange={value => writeLibraryOption(viewer, "comparisons", value)} /></PanelSectionRow>
    <PanelSectionRow><ToggleField label={t("activitySession")} description={t("librarySummaryHelp")} checked={summaries}
      highlightOnFocus onChange={value => writeLibraryOption(viewer, "summaries", value)} /></PanelSectionRow>
  </>;
}

function PluginSettingsModalContent({ initialSection = "theme" }: { readonly initialSection?: PluginSettingsSection } = {}): JSX.Element {
  const settings = useDeckySettings();
  const viewer = readDeckySteamShortcutViewer();
  const [section, setSection] = useState<PluginSettingsSection>(initialSection);
  const initialTab = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => initialTab.current?.classList.contains("gpfocus")
    ? undefined : requestDeckySteamGamepadFocusAfterMount(initialTab.current), [initialSection]);
  return <>
    <DeckyModalTabs label={t("qamPluginSettings")} active={section} onSelect={setSection} onFocusTab={setSection}
      setButton={(id, button) => { if (id === initialSection) initialTab.current = button; }}
      tabs={pluginSettingsTabs.map(({ id, text }) => ({ id, label: t(text) }))} />
    {section === "notifications" ? <DeckyNotificationSettings settings={settings} /> :
    <DeckyModalScroll key={section} kind="plugin-settings">
      <PanelSection>
        {section === "theme" && <>
          <ThemeDropdown selectedTheme={settings.theme} native />
          <NativeAchievementLayoutDropdown value={settings.nativeAchievementLayout} />
          {viewer && <PanelSectionRow><SteamMetadataField viewer={viewer} /></PanelSectionRow>}
          {viewer && <PanelSectionRow><SteamHuntersField viewer={viewer} /></PanelSectionRow>}
          {viewer && <PanelSectionRow><SteamHuntersProfileField viewer={viewer} /></PanelSectionRow>}
          {viewer && <PanelSectionRow><RaGameStatsField viewer={viewer} /></PanelSectionRow>}
          {viewer && <LibraryFields viewer={viewer} />}
          <StyleField label={t("qamGamePageStyles")} description={t("settingsGameStylesHelp")} preference={gamePageStyles} />
          <StyleField label={t("qamAchievementStyles")} description={t("settingsAchievementStylesHelp")} preference={achievementStyles} />
          <StyleField label={t("qamMatchGamePage")} description={t("settingsMatchHelp")} preference={matchGamePage} />
          <DeckyResetAppearanceButton compact native onReset={() => {
            for (const pref of [gamePageStyles, achievementStyles, matchGamePage]) pref.set(true);
          }} />
          <SystemSettings />
        </>}
        {section === "badge" && <GamePageBadgeSettingsFields settings={settings} native />}
        {section === "language" && <NativeSteamLanguageDropdown value={settings.nativeSteamLanguage} native />}
        {section === "updates" && <DeckyUpdateSettingsPanel compact native />}
        {section === "history" && (viewer ? <HistoryControls viewer={viewer} key={viewer} /> : <div>{t("historyLogin")}</div>)}
        {section === "diagnostics" && <DeckyDiagnosticsSettings />}
      </PanelSection>
    </DeckyModalScroll>}
    <style>{`
      .DialogContent:has([data-ac-modal-scroll="plugin-settings"]):has([data-ac-steam-content-layout="wide"]) {
        width: min(940px, calc(100% - 32px));
      }
      [data-ac-modal-tablist]:has(> :nth-child(7)) {
        gap: 5px !important;
      }
      [data-ac-modal-tablist]:has(> :nth-child(7)) > [role="tab"] {
        padding-inline: 5px !important;
        font-size: clamp(13px, 1.6vw, 16px);
        flex: 1 1 auto !important;
      }
      /* Steam moves its Focusable class between the field and the button. */
      [data-ac-modal-scroll="plugin-settings"] [data-ac-native-setting] > :has([role="combobox"]) > :nth-child(2) {
        flex: 0 0 min(42%, 13rem) !important;
        min-width: 0;
        margin-inline-start: auto;
      }
      [data-ac-modal-scroll="plugin-settings"] [data-ac-native-setting] > :has([role="combobox"]) > :first-child {
        min-width: 0;
        flex: 1 1 0;
        overflow-wrap: anywhere;
      }
      [data-ac-modal-scroll="plugin-settings"] [role="combobox"] {
        width: 100%; max-width: 100%; height: auto; min-height: 2.5rem;
      }
      [data-ac-modal-scroll="plugin-settings"] .DialogDropDown_CurrentDisplay {
        white-space: normal; line-height: 1.2; overflow-wrap: anywhere;
      }
      [data-ac-modal-scroll="plugin-settings"] [role="combobox"] .ac-appearance-value {
        overflow-wrap: anywhere !important;
      }
    `}</style>
  </>;
}

export function openDeckyPluginSettingsModal({ initialSection, onClose }: {
  readonly initialSection?: PluginSettingsSection;
  readonly onClose?: () => void;
} = {}): void {
  openDeckyStandardModal({
    title: t("qamPluginSettings"), closeLabel: t("close"), viewportSafe: true, fitSteamContent: true, wide: true, preserveCompactSession: true,
    renderContent: () => <PluginSettingsModalContent {...(initialSection === undefined ? {} : { initialSection })} />,
    ...(onClose === undefined ? {} : { onClose }),
  });
}

function DeckyNotificationSettings({ settings }: { readonly settings: AchievementCompanionSettings }): JSX.Element {
  const [source, setSource] = useState<"steam" | "emulators" | "milestones">("steam");
  return <>
    <DeckyModalTabs label={t("qamNotificationsTab")} active={source} onSelect={setSource} onFocusTab={setSource} tabs={[
      { id: "steam", label: t("steamToastSource") }, { id: "emulators", label: t("steamToastEmulatorTab") },
      { id: "milestones", label: t("milestones") },
    ]} />
    <DeckyModalScroll key={source} kind="plugin-settings">
      {source === "milestones" ? <DeckyMilestoneSettings /> : source === "steam" ? <DeckySteamAchievementToastSettings settings={settings} />
        : <PanelSection>
          <DeckyEmulatorToastSettings settings={settings} native />
          {ACHIEVEMENT_CLIPS_AVAILABLE && <DeckyAchievementClipSettings preferences={settings.achievementClips} native />}
        </PanelSection>}
    </DeckyModalScroll>
  </>;
}

const nativeAchievementLayoutLabels: Record<NativeAchievementLayoutPreference, NativeSteamMessage> = {
  auto: "nativeAchievementLayoutAuto", compact: "nativeAchievementLayoutCompact", expanded: "nativeAchievementLayoutExpanded",
};

function NativeAchievementLayoutDropdown({ value }: { readonly value: NativeAchievementLayoutPreference }): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  const label = t("nativeAchievementLayout");
  return <DeckyAppearanceSettingsRow native>
    <DropdownItem label={label} description={t("settingsLayoutHelp")} menuLabel={label} indentLevel={NATIVE_QAM_FIELD_INDENT}
      layout="inline" childrenContainerWidth="max" selectedOption={value} onMenuWillOpen={openGuardedMenu}
      rgOptions={NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS.map(data => ({ data, label: t(nativeAchievementLayoutLabels[data]) }))}
      onChange={({ data }) => {
        const nativeAchievementLayout = NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS.find(option => option === data);
        if (nativeAchievementLayout !== undefined && nativeAchievementLayout !== value) {
          void saveDeckySettings({ ...readDeckySettings(), nativeAchievementLayout });
        }
      }} />
  </DeckyAppearanceSettingsRow>;
}

const nativeSteamLanguageLabels: Record<Exclude<NativeSteamLanguage, "auto">, string> = {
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
  return <DeckyAppearanceSettingsRow native={native} hint={native ? undefined : t("qamLanguageHelp")}>
    <DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline"
      bottomSeparator={native ? "standard" : "none"}
      childrenContainerWidth="max"
      label={t("qamLanguage")} {...(native ? { description: t("qamLanguageHelp") } : {})}
      selectedOption={value}
      menuLabel={t("qamLanguage")}
      onMenuWillOpen={openGuardedMenu}
      rgOptions={NATIVE_STEAM_LANGUAGE_OPTIONS.map((data) => ({ data, label: data === "auto" ? t("qamFollowSteam") : nativeSteamLanguageLabels[data] }))}
      onChange={({ data }) => {
        const nativeSteamLanguage = NATIVE_STEAM_LANGUAGE_OPTIONS.find((option) => option === data);
        if (nativeSteamLanguage !== undefined && nativeSteamLanguage !== value) {
          void saveDeckySettings({ ...readDeckySettings(), nativeSteamLanguage });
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
  const description = t(setting === "gamePageUpNextPreview" ? "qamUpNextHelp" : "qamAchievementDescriptionHelp");
  return <DeckyAppearanceSettingsRow native={native} hint={native ? undefined : description}><DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
    label={native ? label : <span style={getGamePageBadgeLabelStyle(disabled)}>{label}</span>}
    {...(native ? { description } : {})}
    disabled={disabled} selectedOption={mode} menuLabel={label} onMenuWillOpen={openGuardedMenu}
    rgOptions={GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS.map((data) => ({ data, label: t(data === "focus" ? "qamOnFocus" : data === "always" ? "qamAlwaysShow" : "qamHidden") }))}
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
        {...(native ? { description: t("settingsBadgeStyleHelp") } : {})}
        label={native ? t("qamBadgeStyle") : <span style={getGamePageBadgeLabelStyle(disabled)}>{t("qamBadgeStyle")}</span>}
        disabled={disabled}
        menuLabel={t("qamBadgeStyleMenu")}
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS.map(data => ({ data, label: t(GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_LABELS[data]) }))}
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
        {...(native ? { description: t("settingsBadgeSizeHelp") } : {})}
        label={native ? t("qamBadgeSize") : <span style={getGamePageBadgeLabelStyle(disabled)}>{t("qamBadgeSize")}</span>}
        disabled={disabled}
        menuLabel={t("qamBadgeSizeMenu")}
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS.map(data => ({ data, label: t(GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_LABELS[data]) }))}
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
      {...(native ? { description: t("settingsThemeHelp") } : {})}
      label={native ? t("qamTheme") : <span style={getGamePageBadgeLabelStyle()}>{t("qamTheme")}</span>}
      menuLabel={t("qamThemeMenu")}
      onMenuWillOpen={openGuardedMenu}
      rgOptions={ACHIEVEMENT_COMPANION_THEME_DROPDOWN_OPTIONS.map(option =>
        option.data === "ac-blue" ? { ...option, label: t("qamThemeBlue") } : option)}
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
        {...(native ? { description: t("settingsBadgePositionHelp") } : {})}
        label={native ? t("qamBadgePosition") : <span style={getGamePageBadgeLabelStyle(disabled)}>{t("qamBadgePosition")}</span>}
        disabled={disabled}
        menuLabel={t("qamBadgePositionMenu")}
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS.map(data => ({ data, label: t(GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_LABELS[data]) }))}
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
    <DeckyAppearanceSettingsRow native={native} hint={native ? undefined : description}>
      <DropdownItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
        layout="inline" bottomSeparator={native ? "standard" : "none"} childrenContainerWidth="max"
        label={native ? label : <span style={getGamePageBadgeLabelStyle(disabled)}>{label}</span>}
        {...(native ? { description } : {})}
        disabled={disabled}
        menuLabel={t("qamBadgeColorMenu", { label })}
        onMenuWillOpen={openGuardedMenu}
        rgOptions={GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS.map(data => ({
          data, label: native ? t(GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_LABELS[data]) : renderGamePageAchievementBadgeColorOptionLabel(data),
        }))}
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

function GamePageBadgeSettingsFields({ settings, native = false }: {
  readonly settings: AchievementCompanionSettings;
  readonly native?: boolean;
}): JSX.Element {
  return (
    <>
    <PanelSectionRow>
      <DeckyAppearanceSettingsRow native={native} hint={native ? undefined : t("qamShowGameBadgeHelp")}><ToggleField {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})} childrenContainerWidth="max" bottomSeparator={native ? "standard" : "none"}
        label={native ? t("qamShowGameBadge") : <span style={getGamePageBadgeLabelStyle()}>{t("qamShowGameBadge")}</span>}
        {...(native ? { description: t("qamShowGameBadgeHelp") } : {})}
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

    <GamePageUpNextDisplayDropdown label={t("qamUpNextPreview")} setting="gamePageUpNextPreview" native={native} mode={settings.gamePageUpNextPreview} disabled={!settings.showGamePageAchievementBadge} />
    <GamePageUpNextDisplayDropdown label={t("qamAchievementDescription")} setting="gamePageUpNextDescription" native={native} mode={settings.gamePageUpNextDescription} disabled={!settings.showGamePageAchievementBadge} />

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

    {settings.gamePageAchievementBadgeStyle !== "minimal" ? (<>
    <GamePageBadgeColorDropdown
      native={native}
      label={t("qamPerfectedColor")}
      description={t("qamPerfectedColorHelp")}
      selectedColor={settings.gamePageAchievementBadgeColors.perfected}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("perfected", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label={t("qamMasteredColor")}
      description={t("qamMasteredColorHelp")}
      selectedColor={settings.gamePageAchievementBadgeColors.mastered}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("mastered", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label={t("qamBeatenColor")}
      description={t("qamBeatenColorHelp")}
      selectedColor={settings.gamePageAchievementBadgeColors.beaten}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("beaten", color)}
    />
    <GamePageBadgeColorDropdown
      native={native}
      label={t("qamProgressColor")}
      description={t("qamProgressColorHelp")}
      selectedColor={settings.gamePageAchievementBadgeColors.inProgress}
      disabled={!settings.showGamePageAchievementBadge}
      onChange={(color) => saveGamePageAchievementBadgeColor("inProgress", color)}
    />
    </>) : null}
    </>
  );
}
