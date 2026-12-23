import { Field, gamepadDialogClasses, PanelSectionRow } from "@decky/ui";
import { useId, useState, type ReactNode } from "react";
import { getCompactAppearanceValueLabel, getNativeAppearanceSettingsRowsCss } from "./decky-appearance-settings-layout";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { steamTheme } from "./steam-theme";

export function DeckyQamSettingsGroup({ children, native = false }: {
  readonly children: ReactNode;
  readonly native?: boolean;
}): JSX.Element {
  return native ? <>{children}</> : <div data-ac-qam-settings-group>{children}</div>;
}

/** Informational layout owner only; the existing native Field and its controls own focus. */
export function DeckyAppearanceSettingsRow({ children, native = false, hint, wideControl = false }: {
  readonly children: ReactNode;
  readonly native?: boolean;
  readonly hint?: string | undefined;
  readonly wideControl?: boolean;
}): JSX.Element {
  const hintId = useId();
  return <div data-ac-native-setting={native ? "" : undefined}
    data-ac-appearance-row={native ? undefined : true} data-ac-appearance-wide-control={wideControl ? "" : undefined}
    data-ac-game-page-badge-dropdown={native ? undefined : "true"}
    {...(hint === undefined ? {} : { role: "group", "aria-describedby": hintId })}>
    {children}
    {hint === undefined ? null : <div id={hintId} data-ac-appearance-hint style={{
      paddingInline: native ? 10 : 0, marginBlock: native ? "2px 6px" : "0 6px", fontSize: steamTheme.type.compact.metadata,
      lineHeight: 1.35, color: native ? "inherit" : steamTheme.color.textSecondary,
      opacity: native ? 0.8 : 1, overflowWrap: "anywhere",
    }}>{hint}</div>}
  </div>;
}

export function DeckyAppearanceSettingsDisclosure({ children, label, native, readExpanded, writeExpanded, renderDisclosure }: {
  readonly children: ReactNode;
  readonly label: string;
  readonly native: boolean;
  readonly readExpanded: () => boolean;
  readonly writeExpanded: (expanded: boolean) => void;
  readonly renderDisclosure?: (expanded: boolean, toggle: () => void) => ReactNode;
}): JSX.Element {
  const [expanded, setExpanded] = useState(readExpanded);
  const toggle = () => {
    const next = !readExpanded();
    writeExpanded(next);
    setExpanded(next);
  };
  return <>
    {renderDisclosure ? renderDisclosure(expanded, toggle) : native
      ? <DeckyNativeProviderMenuButton label={label} expanded={expanded} onSelect={toggle} />
      : <PanelSectionRow>
        <div data-ac-qam-settings-disclosure>
          <Field label={label} {...{ "aria-expanded": expanded }} focusable highlightOnFocus onActivate={toggle}>
            <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
          </Field>
        </div>
      </PanelSectionRow>}
    {expanded ? (native ? children : <DeckyQamSettingsGroup>{children}</DeckyQamSettingsGroup>) : null}
  </>;
}

export function DeckyAppearanceSettingsRowsStyle(): JSX.Element {
  return <style>{getNativeAppearanceSettingsRowsCss(gamepadDialogClasses.Field)}</style>;
}

export function renderAppearanceDropdownValue(value: ReactNode): JSX.Element {
  return <span className="ac-appearance-value" title={typeof value === "string" ? value : undefined} aria-label={typeof value === "string" ? value : undefined}>{typeof value === "string" ? getCompactAppearanceValueLabel(value) : value}</span>;
}
