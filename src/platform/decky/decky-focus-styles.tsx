import { useLayoutEffect, useRef, type JSX } from "react";
import { getSteamFocusStylesCss } from "./steam-theme";
import { getRaFocusStylesCss } from "./ra-theme";
import { achievementCompanionQamTheme as qamTheme } from "./decky-qam-theme";
import { useDeckySettings } from "./decky-settings";
import { applyAchievementCompanionTheme } from "./decky-theme-palette";
import { retainDeckyDocumentStyles } from "./decky-document-styles";

export const DECKY_FOCUS_NAV_ROW_CLASS = "achievement-companion-focus-nav-row";
export const DECKY_FOCUS_ACTION_ROW_CLASS = "achievement-companion-focus-action-row";
export const DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS = "achievement-companion-focus-achievement-row";
export const DECKY_FOCUS_PILL_CLASS = "achievement-companion-focus-pill";
export const DECKY_FOCUS_PILL_ACTIVE_CLASS = "achievement-companion-focus-pill--focused";
export const DECKY_FOCUS_PILL_ACTIVE_WITHIN_CLASS = "achievement-companion-focus-pill--focus-within";
export const DECKY_FULLSCREEN_ACTION_ROW_CLASS = "achievement-companion-fullscreen-action-controls";
export const DECKY_FULLSCREEN_ACTION_ROW_CENTERED_CLASS =
  "achievement-companion-fullscreen-action-controls--centered";
export const DECKY_FULLSCREEN_CHIP_CLASS = "achievement-companion-fullscreen-chip";
export const DECKY_FULLSCREEN_CHIP_SELECTED_CLASS = "achievement-companion-fullscreen-chip--selected";
export const DECKY_FULLSCREEN_CHIP_FOCUSED_CLASS = "achievement-companion-fullscreen-chip--focused";
export const DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS =
  "achievement-companion-provider-settings-action-row";
export const DECKY_PROVIDER_SETTINGS_ACTION_ROW_ACTIVE_CLASS =
  "achievement-companion-provider-settings-action-row--focused";
export const DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS =
  "achievement-companion-provider-settings-action-pill";
export const DECKY_ACHIEVEMENT_FILTER_GROUP_CLASS = "achievement-companion-achievement-filter-group";
export const DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS = "achievement-companion-achievement-filter-option";
export const DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS =
  "achievement-companion-achievement-filter-option--selected";
export const DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS =
  "achievement-companion-achievement-filter-option--focused";
export const DECKY_HEADER_SCROLL_MARGIN_TOP_PX = 140;
export const DECKY_FOOTER_SCROLL_MARGIN_BOTTOM_PX = 104;

export function getDeckyFocusStylesCss(): string {
  return `
[data-ac-responsive-surface="qam"][data-ac-responsive-layout="compact"] {
  --ac-qam-layout-gap: 6px;
  --ac-qam-menu-action-height: 40px;
  --ac-qam-menu-provider-height: 54px;
  --ac-qam-profile-inset: 12px;
  --ac-qam-profile-section-gap: 8px;
  --ac-qam-profile-metric-height: 52px;
}
[data-ac-responsive-surface="qam"][data-ac-responsive-layout="expanded"] {
  --ac-qam-layout-gap: 12px;
  --ac-qam-menu-action-height: 48px;
  --ac-qam-menu-provider-height: 64px;
  --ac-qam-profile-inset: 20px;
  --ac-qam-profile-section-gap: 16px;
  --ac-qam-profile-metric-height: 60px;
}
[data-ac-steam-theme="fullscreen"] .Panel.Focusable[tabindex] {
  scroll-margin-top: ${DECKY_HEADER_SCROLL_MARGIN_TOP_PX}px;
  scroll-margin-bottom: ${DECKY_FOOTER_SCROLL_MARGIN_BOTTOM_PX}px;
}
.${DECKY_FOCUS_NAV_ROW_CLASS}:focus-visible,
.${DECKY_FOCUS_NAV_ROW_CLASS}:focus-within {
  box-shadow: ${qamTheme.focus.insetShadow};
  border-radius: 12px;
}

.${DECKY_FOCUS_ACTION_ROW_CLASS}:focus-visible,
.${DECKY_FOCUS_ACTION_ROW_CLASS}:focus-within {
  box-shadow: ${qamTheme.focus.insetShadow};
  background: ${qamTheme.surface.focusedContentStat};
  border-radius: 999px;
}

.${DECKY_FOCUS_ACTION_ROW_CLASS} {
  display: block;
  width: 100%;
  overflow: hidden;
  border-radius: 999px;
  background: ${qamTheme.surface.contentStat};
}

.${DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS} {
  display: block;
  width: 100%;
  scroll-margin-block: 10px;
  border-radius: 14px;
  overflow: hidden;
  transition:
    background-color 120ms ease,
    box-shadow 120ms ease,
    transform 120ms ease;
}

.${DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS}:focus-visible,
.${DECKY_FOCUS_ACHIEVEMENT_ROW_CLASS}:focus-within {
  box-shadow: ${qamTheme.focus.insetShadow};
  background: ${qamTheme.surface.focusedContentStat};
}

.achievement-companion-focus-pill[role="button"],
.achievement-companion-focus-pill.Panel.Focusable[role="button"] {
  background: ${qamTheme.surface.contentStat} !important;
  border: 1px solid ${qamTheme.color.borderSubtle} !important;
  border-radius: 999px !important;
  box-shadow: none !important;
  color: ${qamTheme.color.textPrimary} !important;
  transform: none !important;
  transition:
    background 120ms ease,
    border-color 120ms ease,
    box-shadow 120ms ease !important;
}

.achievement-companion-focus-pill[role="button"].achievement-companion-focus-pill--focused,
.achievement-companion-focus-pill[role="button"].gpfocus,
.achievement-companion-focus-pill[role="button"].gpfocuswithin,
.achievement-companion-focus-pill[role="button"]:focus,
.achievement-companion-focus-pill[role="button"]:focus-within,
.achievement-companion-focus-pill.Panel.Focusable[role="button"].achievement-companion-focus-pill--focused,
.achievement-companion-focus-pill.Panel.Focusable[role="button"].gpfocus,
.achievement-companion-focus-pill.Panel.Focusable[role="button"].gpfocuswithin,
.achievement-companion-focus-pill.Panel.Focusable[role="button"]:focus,
.achievement-companion-focus-pill.Panel.Focusable[role="button"]:focus-within {
  border-color: ${qamTheme.focus.border} !important;
  background: ${qamTheme.surface.focusedContentStat} !important;
  box-shadow: ${qamTheme.focus.shadow} !important;
}

.achievement-companion-focus-pill[role="button"][data-ac-selected="true"],
.achievement-companion-focus-pill.Panel.Focusable[role="button"][data-ac-selected="true"] {
  background: ${qamTheme.surface.selectedContentStat} !important;
  color: ${qamTheme.selection.compactText} !important;
  box-shadow: ${qamTheme.selection.compactUnderline} !important;
}
.achievement-companion-focus-pill[role="button"][data-ac-selected="true"]:is(.achievement-companion-focus-pill--focused,.gpfocus,.gpfocuswithin,:focus,:focus-within),
.achievement-companion-focus-pill.Panel.Focusable[role="button"][data-ac-selected="true"]:is(.achievement-companion-focus-pill--focused,.gpfocus,.gpfocuswithin,:focus,:focus-within) {
  background: ${qamTheme.surface.focusedSelectedContentStat} !important;
  box-shadow: ${qamTheme.focus.shadow}, ${qamTheme.selection.compactUnderline} !important;
}

.achievement-companion-focus-pill[role="button"]::before,
.achievement-companion-focus-pill[role="button"]::after,
.achievement-companion-focus-pill.Panel.Focusable[role="button"]::before,
.achievement-companion-focus-pill.Panel.Focusable[role="button"]::after {
  box-shadow: none !important;
  background: transparent !important;
  opacity: 0 !important;
}

.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS} {
  transition:
    background 120ms ease,
    border-color 120ms ease,
    box-shadow 120ms ease !important;
}

.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_ACTIVE_CLASS},
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.gpfocus,
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.gpfocuswithin,
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}:focus,
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}:focus-within {
  background: ${qamTheme.surface.focusedContentCard} !important;
  border-color: ${qamTheme.focus.border} !important;
  box-shadow: ${qamTheme.focus.shadow} !important;
  outline: none !important;
}

.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_ACTIVE_CLASS} .${DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS},
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.gpfocus .${DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS},
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}.gpfocuswithin .${DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS},
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}:focus .${DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS},
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}:focus-within .${DECKY_PROVIDER_SETTINGS_ACTION_PILL_CLASS} {
  border-color: ${qamTheme.focus.border} !important;
  background: ${qamTheme.focus.background} !important;
  color: ${qamTheme.color.textPrimary} !important;
  box-shadow: ${qamTheme.focus.shadow} !important;
}

.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}::before,
.${DECKY_PROVIDER_SETTINGS_ACTION_ROW_CLASS}::after {
  box-shadow: none !important;
  background: transparent !important;
  opacity: 0 !important;
}

.${DECKY_ACHIEVEMENT_FILTER_GROUP_CLASS} {
  display: flex;
  gap: 4px;
  width: 100%;
  padding: 4px;
  border-radius: 18px;
  border: 1px solid ${qamTheme.color.borderSubtle};
  background: ${qamTheme.surface.contentCard};
  box-sizing: border-box;
}

.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS} {
  flex: 1 1 0;
  min-width: 0;
  min-height: 30px;
  padding: 7px 10px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: ${qamTheme.surface.contentStat};
  color: ${qamTheme.color.textSecondary};
  box-shadow: none;
  box-sizing: border-box;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.15;
  text-align: center;
  white-space: nowrap;
  transition:
    background 120ms ease,
    border-color 120ms ease,
    box-shadow 120ms ease,
    color 120ms ease;
  -webkit-appearance: none;
  appearance: none;
}

.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS} {
  background: ${qamTheme.surface.selectedContentStat};
  border-color: ${qamTheme.color.borderStrong};
  color: ${qamTheme.color.textPrimary};
  box-shadow: ${qamTheme.selection.compactUnderline};
  font-weight: 700;
}

.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS},
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.gpfocus,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.gpfocuswithin,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}:focus,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}:focus-within {
  background: ${qamTheme.surface.focusedContentStat};
  border-color: ${qamTheme.focus.border};
  box-shadow: ${qamTheme.focus.shadow};
  color: ${qamTheme.color.textPrimary};
  outline: none;
}

.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_FOCUSED_CLASS},
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS}.gpfocus,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS}.gpfocuswithin,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS}:focus,
.${DECKY_ACHIEVEMENT_FILTER_OPTION_CLASS}.${DECKY_ACHIEVEMENT_FILTER_OPTION_SELECTED_CLASS}:focus-within {
  background: ${qamTheme.surface.focusedSelectedContentStat};
  border-color: ${qamTheme.focus.border};
  box-shadow: ${qamTheme.focus.shadow}, ${qamTheme.selection.compactUnderline};
  color: ${qamTheme.color.textPrimary};
}

/* Day selection persists as a filter; only the current Decky focus receives a glow. */
[data-ra-activity-calendar-day="true"]:is(.gpfocus,:focus-visible),
[data-steam-compact-activity-calendar-day="true"]:is(.gpfocus,:focus-visible) {
  box-shadow: ${qamTheme.focus.compactShadow} !important;
}

/* Steam can retain browser :focus after GamepadUI has moved .gpfocus elsewhere. */
[data-ac-steam-theme="compact"] [data-steam-compact-activity-calendar][data-ac-calendar-visual-focus="false"] {
  border-color: ${qamTheme.color.borderSubtle} !important;
  box-shadow: none !important;
  outline: none !important;
}
[data-ac-steam-theme="compact"] [data-steam-compact-activity-calendar][data-ac-calendar-visual-focus="true"] {
  border-color: ${qamTheme.focus.border} !important;
  box-shadow: ${qamTheme.focus.compactShadow} !important;
  outline: none !important;
}

`; 
}

export function DeckyFocusStyles(): JSX.Element {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const theme = useDeckySettings().theme;
  useLayoutEffect(() => {
    if (anchorRef.current !== null) applyAchievementCompanionTheme(anchorRef.current.ownerDocument, theme);
  }, [theme]);
  useLayoutEffect(() => {
    const ownerDocument = anchorRef.current?.ownerDocument;
    if (ownerDocument === undefined) return;
    return retainDeckyDocumentStyles(ownerDocument, "focus", getDeckyFocusStylesCss() + getSteamFocusStylesCss() + getRaFocusStylesCss());
  }, []);
  return <span ref={anchorRef} hidden aria-hidden="true" />;
}
