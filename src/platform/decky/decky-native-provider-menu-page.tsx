import { Focusable, PanelSection } from "@decky/ui";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { DeckyNativeProviderMenuDestination } from "./decky-compact-navigation";
import { registerCompactProviderCancelCallback } from "./decky-full-screen-cancel-bridge";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyUpdateSettingsPanel } from "./decky-update-settings-panel";
import { nativeSteamText as t } from "./native-localization";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";

interface DeckyNativeProviderMenuPageProps {
  readonly destination: DeckyNativeProviderMenuDestination;
  readonly appearance: ReactNode;
  readonly onBack: () => void;
  readonly onOpenPage: (page: "appearance" | "updates") => void;
  readonly onProviderSettings: (onClose: () => void) => void;
  readonly onOpenLatestRelease: () => void;
  readonly onOpenGitHub: () => void;
  readonly onOpenKoFi: () => void;
}

export function DeckyNativeProviderMenuPage({
  destination, appearance, onBack, onOpenPage, onProviderSettings,
  onOpenLatestRelease, onOpenGitHub, onOpenKoFi,
}: DeckyNativeProviderMenuPageProps): JSX.Element {
  const surface = useRef<HTMLDivElement | null>(null);
  const layoutRef = useDeckyResponsiveSurface("qam", surface);
  const focusTarget = useRef<HTMLElement | null>(null);
  const settingsTarget = useRef<HTMLElement | null>(null);
  const setFocusTarget = (element: HTMLElement | null): void => { focusTarget.current = element; };
  const { page } = destination;
  const returnFocus = page === "hub" ? destination.returnFocus : undefined;

  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, onBack), [onBack]);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(focusTarget.current), [page, returnFocus]);

  return <TopAlignedScrollViewport scrollKey={`provider-menu-${page}`}>
    <Focusable ref={layoutRef} tabIndex={-1} flow-children="vertical" onCancel={onBack} data-ac-native-provider-menu-page={page}>
      {page === "hub" ? <>
        <PanelSection title={t("qamSettings")}>
          <DeckyNativeProviderMenuButton label={t("qamProviderSettings")} preferredFocus={returnFocus === undefined}
            elementRef={element => {
              settingsTarget.current = element;
              if (returnFocus === undefined) setFocusTarget(element);
            }}
            onSelect={() => onProviderSettings(() => requestDeckySteamGamepadFocusAfterMount(settingsTarget.current))} />
          <DeckyNativeProviderMenuButton label={t("qamAppearance")} onSelect={() => onOpenPage("appearance")}
            preferredFocus={returnFocus === "appearance"} elementRef={returnFocus === "appearance" ? setFocusTarget : undefined} />
          <DeckyNativeProviderMenuButton label={t("qamUpdates")} onSelect={() => onOpenPage("updates")}
            preferredFocus={returnFocus === "updates"} elementRef={returnFocus === "updates" ? setFocusTarget : undefined} />
        </PanelSection>
        <PanelSection title={t("qamAbout")}>
          <DeckyNativeProviderMenuButton label={t("qamWhatsNew")} link onSelect={onOpenLatestRelease} />
          <DeckyNativeProviderMenuButton label={t("qamStarGitHub")} link onSelect={onOpenGitHub} />
          <DeckyNativeProviderMenuButton label={t("qamSupportKoFi")} link onSelect={onOpenKoFi} />
        </PanelSection>
        <PanelSection>
          <DeckyNativeProviderMenuButton label={t("qamBackProviders")} onSelect={onBack} />
        </PanelSection>
      </> : <>
        <PanelSection title={t(page === "appearance" ? "qamAppearance" : "qamUpdates")}>
          <DeckyNativeProviderMenuButton label={t("qamBackSettings")} preferredFocus elementRef={setFocusTarget} onSelect={onBack} />
          {page === "updates" ? <DeckyUpdateSettingsPanel compact native /> : null}
        </PanelSection>
        {page === "appearance" ? appearance : null}
      </>}
    </Focusable>
  </TopAlignedScrollViewport>;
}
