import { DialogButton, type FooterLegendProps } from "@decky/ui";
import type { CSSProperties, HTMLAttributes, ReactNode, RefCallback } from "react";
import { scrollDeckyFocusTargetIntoView } from "./decky-focus-scroll";

// Steam multiplies the settings Field indent by 20 px in GamepadUI.
export const NATIVE_QAM_FIELD_INDENT = 0.5;

const buttonLayout: CSSProperties = {
  display: "flex",
  alignItems: "center",
  justifyContent: "flex-start",
  gap: 10,
  width: "100%",
  minHeight: "var(--ac-qam-menu-action-height, 40px)",
  boxSizing: "border-box",
  marginBlock: 4,
  textAlign: "start",
  whiteSpace: "normal",
};

interface NativeProviderMenuButtonProps {
  readonly label: string;
  readonly ariaLabel?: string | undefined;
  readonly accessory?: ReactNode;
  readonly description?: ReactNode;
  readonly iconSrc?: string | undefined;
  readonly icon?: ReactNode;
  readonly link?: boolean;
  readonly expanded?: boolean;
  readonly preferredFocus?: boolean;
  readonly elementRef?: RefCallback<HTMLElement> | undefined;
  readonly onFocused?: ((target: HTMLDivElement) => void) | undefined;
  readonly onSelect: (target: HTMLDivElement) => void;
  readonly actionDescription?: string;
  readonly footerActions?: Pick<FooterLegendProps, "onSecondaryButton" | "onSecondaryActionDescription" |
    "onOptionsButton" | "onOptionsActionDescription" | "onGamepadBlur">;
}

export function DeckyNativeProviderMenuButton({
  label, ariaLabel = label, accessory, description, iconSrc, icon, link, expanded, preferredFocus,
  elementRef, onFocused, onSelect, actionDescription, footerActions,
}: NativeProviderMenuButtonProps): JSX.Element {
  const focus = (target: EventTarget | null): void => {
    if (target === null) return;
    const button = target as HTMLDivElement;
    onFocused?.(button);
    scrollDeckyFocusTargetIntoView(button);
  };
  const navigation: Pick<HTMLAttributes<HTMLElement>, "role" | "aria-label" | "onFocus"> = {
    ...(link ? { role: "link" } : {}),
    "aria-label": ariaLabel,
    onFocus: event => focus(event.currentTarget),
  };
  return <DialogButton ref={elementRef} {...navigation}
    aria-expanded={expanded}
    {...(preferredFocus === undefined ? {} : { preferredFocus })}
    data-ac-qam-support-action={link ? label : undefined}
    focusable
    onGamepadFocus={event => focus(event.currentTarget)}
    {...(actionDescription === undefined ? {} : { onOKActionDescription: actionDescription })}
    {...footerActions}
    onClick={event => onSelect(event.currentTarget as HTMLDivElement)}
    style={buttonLayout}
  >
    {icon ?? (iconSrc === undefined ? null : <img alt="" src={iconSrc} width={24} height={24} style={{ flexShrink: 0 }} />)}
    <span>
      {label}
      {description === undefined ? null : <span style={{ display: "block", fontSize: "max(13px, 0.85em)" }}>{description}</span>}
    </span>
    {accessory}
    {expanded === undefined ? null : <span aria-hidden="true" style={{ marginInlineStart: "auto" }}>{expanded ? "▴" : "▾"}</span>}
  </DialogButton>;
}
