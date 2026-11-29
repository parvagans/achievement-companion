import { Focusable, PanelSection } from "@decky/ui";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import type { DeckyNativeProviderMenuDestination } from "./decky-compact-navigation";
import { registerCompactProviderCancelCallback } from "./decky-full-screen-cancel-bridge";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { TopAlignedScrollViewport } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyUpdateSettingsPanel } from "./decky-update-settings-panel";

interface DeckyNativeProviderMenuPageProps {
  readonly destination: DeckyNativeProviderMenuDestination;
  readonly appearance: ReactNode;
  readonly onBack: () => void;
  readonly onOpenPage: (page: "appearance" | "updates") => void;
  readonly onProviderSettings: (onClose: () => void) => void;
  readonly onOpenWhatsNew: (onClose: () => void) => void;
  readonly onOpenGitHub: () => void;
  readonly onOpenKoFi: () => void;
}

export function DeckyNativeProviderMenuPage({
  destination, appearance, onBack, onOpenPage, onProviderSettings,
  onOpenWhatsNew, onOpenGitHub, onOpenKoFi,
}: DeckyNativeProviderMenuPageProps): JSX.Element {
  const surface = useRef<HTMLDivElement>(null);
  const focusTarget = useRef<HTMLElement | null>(null);
  const newsTarget = useRef<HTMLElement | null>(null);
  const settingsTarget = useRef<HTMLElement | null>(null);
  const setFocusTarget = (element: HTMLElement | null): void => { focusTarget.current = element; };
  const { page } = destination;
  const returnFocus = page === "hub" ? destination.returnFocus : undefined;

  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, onBack), [onBack]);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(focusTarget.current), [page, returnFocus]);

  return <TopAlignedScrollViewport scrollKey={`provider-menu-${page}`}>
    <Focusable ref={surface} tabIndex={-1} flow-children="vertical" onCancel={onBack} data-ac-native-provider-menu-page={page}>
      {page === "hub" ? <>
        <PanelSection title="Settings">
          <DeckyNativeProviderMenuButton label="Provider Settings" preferredFocus={returnFocus === undefined}
            elementRef={element => {
              settingsTarget.current = element;
              if (returnFocus === undefined) setFocusTarget(element);
            }}
            onSelect={() => onProviderSettings(() => requestDeckySteamGamepadFocusAfterMount(settingsTarget.current))} />
          <DeckyNativeProviderMenuButton label="Appearance" onSelect={() => onOpenPage("appearance")}
            preferredFocus={returnFocus === "appearance"} elementRef={returnFocus === "appearance" ? setFocusTarget : undefined} />
          <DeckyNativeProviderMenuButton label="Updates" onSelect={() => onOpenPage("updates")}
            preferredFocus={returnFocus === "updates"} elementRef={returnFocus === "updates" ? setFocusTarget : undefined} />
        </PanelSection>
        <PanelSection title="About">
          <DeckyNativeProviderMenuButton label="What's New" elementRef={element => { newsTarget.current = element; }}
            onSelect={() => onOpenWhatsNew(() => requestDeckySteamGamepadFocusAfterMount(newsTarget.current))} />
          <DeckyNativeProviderMenuButton label="Star on GitHub" link onSelect={onOpenGitHub} />
          <DeckyNativeProviderMenuButton label="Support on Ko-fi" link onSelect={onOpenKoFi} />
        </PanelSection>
        <PanelSection>
          <DeckyNativeProviderMenuButton label="Back to providers" onSelect={onBack} />
        </PanelSection>
      </> : <>
        <PanelSection title={page === "appearance" ? "Appearance" : "Updates"}>
          <DeckyNativeProviderMenuButton label="Back to settings" preferredFocus elementRef={setFocusTarget} onSelect={onBack} />
          {page === "updates" ? <DeckyUpdateSettingsPanel compact native /> : null}
        </PanelSection>
        {page === "appearance" ? appearance : null}
      </>}
    </Focusable>
  </TopAlignedScrollViewport>;
}
