import { Field, Focusable, PanelSection } from "@decky/ui";
import { useLayoutEffect, useRef } from "react";
import type { DeckyNativeProviderMenuDestination } from "./decky-compact-navigation";
import { registerCompactProviderCancelCallback } from "./decky-compact-cancel-bridge";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t } from "./native-localization";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";

interface DeckyNativeProviderMenuPageProps {
  readonly tools?: import("react").ReactNode;
  readonly destination: DeckyNativeProviderMenuDestination;
  readonly onBack: () => void;
  readonly onProviderSettings: (onClose: () => void) => void;
  readonly onPluginSettings: (onClose: () => void) => void;
  readonly onOpenLatestRelease: () => void;
  readonly onOpenGitHub: () => void;
  readonly onOpenKoFi: () => void;
  readonly onOpenIssueTracker: () => void;
}

export function DeckyNativeProviderMenuPage({
  destination, tools, onBack, onProviderSettings, onPluginSettings,
  onOpenLatestRelease, onOpenGitHub, onOpenKoFi, onOpenIssueTracker,
}: DeckyNativeProviderMenuPageProps): JSX.Element {
  const surface = useRef<HTMLDivElement | null>(null);
  const layoutRef = useDeckyResponsiveSurface("qam", surface);
  const providerSettings = useRef<HTMLElement | null>(null);
  const pluginSettings = useRef<HTMLElement | null>(null);
  const preferPluginSettings = destination.returnFocus === "plugin-settings";

  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, onBack), [onBack]);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(
    (preferPluginSettings ? pluginSettings : providerSettings).current,
  ), [preferPluginSettings]);

  return <TopAlignedScrollViewport scrollKey="provider-menu-hub">
    <Focusable ref={layoutRef} tabIndex={-1} flow-children="vertical" onCancel={onBack} data-ac-native-provider-menu-page="hub">
      <PanelSection title={t("qamSettings")}>
        <DeckyNativeProviderMenuButton label={t("qamProviderSettings")} preferredFocus={!preferPluginSettings}
          elementRef={element => { providerSettings.current = element; }}
          onSelect={() => onProviderSettings(() => requestDeckySteamGamepadFocusAfterMount(providerSettings.current))} />
        <DeckyNativeProviderMenuButton label={t("qamPluginSettings")} preferredFocus={preferPluginSettings}
          elementRef={element => { pluginSettings.current = element; }}
          onSelect={() => onPluginSettings(() => requestDeckySteamGamepadFocusAfterMount(pluginSettings.current))} />
      </PanelSection>
      {tools && <PanelSection title={t("qamTools")}>{tools}</PanelSection>}
      <PanelSection title={t("qamAbout")}>
        <DeckyNativeProviderMenuButton label={t("qamWhatsNew")} link onSelect={onOpenLatestRelease} />
        <DeckyNativeProviderMenuButton label={t("qamStarGitHub")} link onSelect={onOpenGitHub} />
        <DeckyNativeProviderMenuButton label={t("qamSupportKoFi")} link onSelect={onOpenKoFi} />
        <DeckyNativeProviderMenuButton label={t("qamReportIssue")} link onSelect={onOpenIssueTracker} />
        <Field description={t("qamSupportContact")} />
      </PanelSection>
      <PanelSection>
        <DeckyNativeProviderMenuButton label={t("qamBackProviders")} onSelect={onBack} />
      </PanelSection>
    </Focusable>
  </TopAlignedScrollViewport>;
}
