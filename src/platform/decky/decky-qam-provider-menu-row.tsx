import { Focusable, gamepadDialogClasses } from "@decky/ui";
import type { ReactNode, RefCallback } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { scrollDeckyFocusTargetIntoView } from "./decky-focus-scroll";
import { achievementCompanionQamTheme as theme, qamPanelFocusRing } from "./decky-qam-theme";
import { qamProviderFontFaces } from "./decky-qam-provider-fonts";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";

interface ProviderMenuRowProps {
  readonly label: string;
  readonly ariaLabel?: string | undefined;
  readonly icon: ReactNode;
  readonly status?: { readonly label: string; readonly configured: boolean } | undefined;
  readonly expanded?: boolean | undefined;
  readonly marker?: string | undefined;
  readonly link?: boolean;
  readonly preferredFocus?: boolean | undefined;
  readonly elementRef?: RefCallback<HTMLElement> | undefined;
  readonly onFocused?: (() => void) | undefined;
  readonly onSelect: () => void;
}

export function DeckyQamProviderGroup({ label, palette, children }: {
  readonly label: string;
  readonly palette: AchievementCompanionTheme;
  readonly children: ReactNode;
}): JSX.Element {
  if (palette === "ac-steam-decky") return <>{children}</>;
  return <section data-ac-qam-provider-section aria-label={label} style={getDeckyQamProviderPalette(palette)}>
    <h2>{label}</h2>
    <div data-ac-qam-provider-list>{children}</div>
  </section>;
}

export function DeckyQamMenuDivider(): JSX.Element {
  return <div data-ac-qam-menu-divider role="separator" aria-orientation="horizontal" />;
}

export function DeckyQamProviderMenuRow({
  label, ariaLabel, icon, status, expanded, marker, link, preferredFocus, elementRef, onFocused, onSelect,
}: ProviderMenuRowProps): JSX.Element {
  const handleFocus = (target: EventTarget | null): void => {
    if (target === null) return;
    onFocused?.();
    scrollDeckyFocusTargetIntoView(target as HTMLElement);
  };
  return (
    <Focusable
      ref={elementRef}
      role={link ? "link" : "button"}
      tabIndex={0}
      noFocusRing
      preferredFocus={preferredFocus ?? false}
      aria-label={ariaLabel ?? label}
      aria-expanded={expanded}
      data-ac-qam-provider-menu-row={status === undefined ? "action" : "provider"}
      data-ac-qam-support-action={link ? label : undefined}
      data-achievement-companion-plugin-settings-disclosure={marker === "settings" ? "true" : undefined}
      data-achievement-companion-updates-disclosure={marker === "updates" ? "true" : undefined}
      onActivate={onSelect}
      onClick={onSelect}
      onFocus={event => handleFocus(event.currentTarget)}
      onGamepadFocus={event => handleFocus(event.currentTarget)}
    >
      <span className="ac-qam-menu-icon" aria-hidden="true">{icon}</span>
      <span className="ac-qam-menu-copy">
        <span className="ac-qam-menu-label">{label}</span>
        {status === undefined ? null : (
          <span className="ac-qam-menu-status" data-configured={status.configured}>
            <svg viewBox="0 0 16 16" width="13" height="13" fill="none" aria-hidden="true">
              <circle cx="8" cy="8" r="6" stroke="currentColor" />
              <path d={status.configured ? "m5 8 2 2 4-4" : "M8 5v3m0 2v1"} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {status.label}
          </span>
        )}
      </span>
      <svg className="ac-qam-menu-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
        <path d={expanded === undefined ? "m9 6 6 6-6 6" : expanded ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"}
          stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Focusable>
  );
}

export function DeckyQamProviderMenuStyles(): JSX.Element {
  const menu = "[data-ac-qam-provider-settings]";
  const settingsCard = `${menu} [data-achievement-companion-plugin-settings-card]`;
  const settingsGroup = `${menu} [data-ac-qam-settings-group]`;
  const disclosure = `${settingsCard} [data-ac-qam-settings-disclosure]`;
  return <style>{`
    ${qamProviderFontFaces}
    [data-ac-qam-provider-settings] [data-ac-qam-provider-menu-group] {
      display: flex;
      flex-direction: column;
      min-width: 0;
      width: 100%;
      gap: var(--ac-qam-layout-gap, ${theme.space.sm}px);
    }
    [data-ac-qam-provider-settings] [data-ac-qam-provider-menu-row] {
      display: flex;
      align-items: center;
      gap: ${theme.space.sm}px;
      width: 100%;
      min-width: 0;
      min-height: var(--ac-qam-menu-action-height, 44px);
      padding: ${theme.space.xs}px ${theme.space.md}px;
      box-sizing: border-box;
      border: 1px solid ${theme.color.borderSubtle};
      border-radius: ${theme.radius.medium}px;
      background: ${theme.surface.card};
      color: ${theme.color.textPrimary};
      text-align: start;
      cursor: pointer;
    }
    [data-ac-qam-provider-settings] [data-ac-qam-provider-menu-row]:is(.gpfocus, :focus-visible) {
      background: ${theme.surface.focusedContentCard};
      outline: ${qamPanelFocusRing.outline};
      outline-offset: ${qamPanelFocusRing.outlineOffset}px;
      box-shadow: ${qamPanelFocusRing.boxShadow};
    }
    [data-ac-qam-provider-settings] .ac-qam-menu-icon {
      display: grid;
      place-items: center;
      flex: 0 0 28px;
      height: 28px;
      border-radius: ${theme.radius.small}px;
      color: ${theme.color.textSecondary};
    }
    [data-ac-qam-provider-settings] .ac-qam-menu-icon > :is(img, svg) { width: 20px; height: 20px; }
    [data-ac-qam-provider-settings] .ac-qam-menu-copy {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    [data-ac-qam-provider-settings] .ac-qam-menu-label {
      font: ${theme.type.weight.strong} ${theme.type.compact.title}px/1.25 ${theme.type.fontFamily};
    }
    [data-ac-qam-provider-settings] .ac-qam-menu-status {
      display: flex;
      align-items: center;
      gap: ${theme.space.xs}px;
      color: ${theme.color.textSecondary};
      font: ${theme.type.weight.medium} ${theme.type.compact.body}px/1.2 ${theme.type.fontFamily};
    }
    [data-ac-qam-provider-settings] .ac-qam-menu-status > svg { flex: none; color: ${theme.color.warning}; }
    [data-ac-qam-provider-settings] .ac-qam-menu-status[data-configured="true"] > svg { color: ${theme.color.success}; }
    [data-ac-qam-provider-settings] .ac-qam-menu-chevron { flex: none; color: ${theme.color.textSecondary}; }
    ${settingsCard}, ${settingsGroup} {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: ${theme.space.xs}px;
      min-width: 0;
      padding: ${theme.space.sm}px;
      border: 1px solid ${theme.color.borderSubtle};
      border-radius: ${theme.radius.medium}px;
      background: ${theme.surface.contentCard};
      color: ${theme.color.textPrimary};
      box-sizing: border-box;
    }
    ${settingsCard} [data-ac-qam-settings-group] {
      background: ${theme.surface.contentStat};
      border-radius: ${theme.radius.small}px;
    }
    ${disclosure} .${gamepadDialogClasses.Field} {
      box-sizing: border-box;
      min-height: 44px;
      min-width: 0;
      margin: 0;
      padding: ${theme.space.xs}px ${theme.space.sm}px;
      border-radius: ${theme.radius.small}px;
    }
    :is(${disclosure}, ${settingsGroup}) .${gamepadDialogClasses.FieldLabel},
    ${settingsGroup} .ac-appearance-value {
      font: ${theme.type.weight.medium} ${theme.type.compact.body}px/1.3 ${theme.type.fontFamily};
      white-space: normal;
      overflow-wrap: anywhere;
    }
    ${settingsGroup} .${gamepadDialogClasses.FieldDescription},
    ${settingsGroup} [data-ac-qam-settings-status] {
      color: ${theme.color.textSecondary};
      font: ${theme.type.weight.regular} ${theme.type.compact.body}px/1.3 ${theme.type.fontFamily};
      white-space: normal;
      overflow-wrap: anywhere;
    }
    ${settingsGroup} [data-ac-qam-settings-status] {
      padding: ${theme.space.xs}px;
    }
    ${settingsGroup} [data-ac-qam-settings-status] strong {
      color: ${theme.color.textPrimary};
      font-weight: ${theme.type.weight.strong};
    }
    ${settingsGroup} [data-ac-qam-settings-actions] {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: ${theme.space.xs}px;
      min-width: 0;
    }
    ${settingsGroup} [data-ac-qam-settings-actions] button {
      min-height: 44px;
      min-width: 0;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    ${menu} [data-ac-qam-provider-stack] {
      padding-inline: 1rem;
      box-sizing: border-box;
    }
    ${menu}[data-ac-responsive-layout="compact"] [data-ac-qam-provider-stack] {
      padding-inline: 0.75rem;
    }
    ${menu} [data-ac-qam-provider-section] {
      --ac-provider-text: "AC Atkinson Hyperlegible Next", "AC IBM Plex Sans", system-ui, sans-serif;
      --ac-provider-display: "AC Chakra Petch", "AC IBM Plex Sans", system-ui, sans-serif;
      --ac-provider-type-label: 600 0.8125rem/1.2 var(--ac-provider-display);
      --ac-provider-type-subhead: 700 1.0625rem/1.3 var(--ac-provider-text);
      --ac-provider-type-caption: 500 0.8125rem/1.35 var(--ac-provider-text);
      display: grid;
      gap: 0.5rem;
      min-width: 0;
    }
    ${menu} [data-ac-qam-provider-section] > h2 {
      margin: 0;
      padding: 0;
      font: var(--ac-provider-type-label);
      color: var(--ac-provider-ink-quiet);
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }
    ${menu} [data-ac-qam-provider-list] {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      border: 1px solid var(--ac-provider-line);
      border-radius: 1rem;
      overflow: hidden;
      background: var(--ac-provider-raised);
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row] {
      position: relative;
      min-height: 3.5rem;
      gap: 0.75rem;
      padding: 0.5rem 1rem;
      border: 0;
      border-radius: 0;
      background: transparent;
      color: var(--ac-provider-ink);
      box-shadow: none;
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row] + [data-ac-qam-provider-menu-row] {
      border-top: 1px solid var(--ac-provider-line);
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row]:is(.gpfocus, :focus-visible) {
      outline: none;
      box-shadow: none;
      background: var(--ac-provider-focused);
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row]:is(.gpfocus, :focus-visible)::after {
      content: "";
      position: absolute;
      inset: 0.125rem;
      border: 0.1875rem solid var(--ac-provider-ink);
      border-radius: 0.75rem;
      box-shadow: inset 0 0 0 0.125rem var(--ac-provider-ground);
      pointer-events: none;
    }
    ${menu} [data-ac-qam-menu-divider] {
      flex: none;
      height: 1px;
      margin: 0.3125rem 0.75rem;
      background: ${theme.color.borderSubtle};
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-settings-group],
    ${menu} [data-ac-qam-provider-list] > [data-achievement-companion-plugin-settings-card] {
      padding: 0.5rem;
      border: 0;
      border-top: 1px solid var(--ac-provider-line);
      border-radius: 0;
      background: transparent;
    }
    @media (hover: hover) and (pointer: fine) {
      ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row]:hover {
        background: var(--ac-provider-focused);
      }
    }
    ${menu} [data-ac-qam-provider-list] > [data-ac-qam-provider-menu-row]:active { opacity: 0.85; }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-icon {
      flex-basis: 1.5rem;
      height: 1.5rem;
      background: transparent;
      color: var(--ac-provider-ink-soft);
    }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-icon > :is(img, svg) {
      width: 1.5rem;
      height: 1.5rem;
      object-fit: contain;
    }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-copy { gap: 0.125rem; }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-label {
      color: var(--ac-provider-ink);
      font: var(--ac-provider-type-subhead);
    }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-status {
      color: var(--ac-provider-ink-soft);
      font: var(--ac-provider-type-caption);
      gap: 0.25rem;
    }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-status > svg {
      width: 0.875rem;
      height: 0.875rem;
      color: var(--ac-provider-warning);
    }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-status[data-configured="true"] > svg { color: var(--ac-provider-success); }
    ${menu} [data-ac-qam-provider-list] .ac-qam-menu-chevron {
      width: 1.25rem;
      height: 1.25rem;
      color: var(--ac-provider-ink-soft);
    }
  `}</style>;
}
