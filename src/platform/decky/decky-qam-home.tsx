import { Focusable, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { getDeckyQamHomeRailState } from "./decky-qam-home-rail-state";

export function DeckyQamHomeSection({ title, children }: { readonly title: string; readonly children: ReactNode }): JSX.Element {
  return <section data-ac-qam-home-section>
    <h2 data-ac-qam-home-section-title>{title}</h2>
    {children}
  </section>;
}

export function DeckyQamHomeAllGamesTile({ label }: { readonly label: string }): JSX.Element {
  return <>
    <span data-ac-qam-home-cover-art><DeckyQamDesignIcon name="chevron-right" size="lg" /></span>
    <span data-ac-qam-home-cover-title>{label}</span>
  </>;
}

export function DeckyQamHomeCoverRail({ provider, children }: {
  readonly provider: Parameters<typeof getDeckyQamHomeRailState>[0]; readonly children: ReactNode;
}): JSX.Element {
  const railRef = useRef<HTMLDivElement>(null);
  const [caption, setCaption] = useState<{ title: string; count: string | undefined }>();
  useLayoutEffect(() => {
    if (railRef.current !== null) railRef.current.scrollLeft = getDeckyQamHomeRailState(provider).scrollLeft;
  }, [provider]);

  const readCaption = (event: FocusEvent<HTMLDivElement>): void => {
    const cover = event.target.closest("[data-ac-qam-home-cover]");
    const title = cover?.querySelector("[data-ac-qam-home-cover-title]")?.textContent;
    const count = cover?.querySelector("[data-ac-qam-home-cover-meta]")?.textContent ?? undefined;
    setCaption(title ? { title, count } : undefined);
  };
  return <div data-ac-qam-home-rail-frame data-ac-qam-home-caption-active={caption ? "true" : undefined}
    onFocusCapture={readCaption} onBlurCapture={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setCaption(undefined);
    }}>
    <Focusable ref={railRef} data-ac-qam-home-rail flow-children="left-right" tabIndex={-1} noFocusRing
      onScroll={(event) => {
        const rail = event.currentTarget;
        if (rail.clientWidth > 0) getDeckyQamHomeRailState(provider).scrollLeft = rail.scrollLeft;
      }}>{children}</Focusable>
    {caption ? <div data-ac-qam-home-cover-caption key={caption.title} aria-hidden="true">
      <span data-ac-qam-home-cover-title>{caption.title}</span>
      {caption.count ? <span data-ac-qam-home-cover-meta>{caption.count}</span> : null}
    </div> : null}
  </div>;
}

export function DeckyQamHomeStat({ icon, label, value }: {
  readonly icon: DeckyQamDesignIconName; readonly label: string; readonly value: string;
}): JSX.Element {
  return <div data-ac-qam-home-stat data-ac-qam-home-stat-wide={value.includes(" / ") ? "true" : undefined}>
    <DeckyQamDesignIcon name={icon} size="lg" />
    <div data-ac-qam-home-stat-copy><span>{label}</span><strong title={value}>{value}</strong></div>
  </div>;
}

export function moveDeckyQamHomeFocus(event: GamepadEvent, target: HTMLElement | null | undefined): boolean {
  if (!takeDeckySteamGamepadFocus(target)) return false;
  event.preventDefault();
  event.stopPropagation();
  playDeckySteamNavigationSound((event.currentTarget as HTMLElement).ownerDocument);
  return true;
}

export function moveDeckyQamHomeFocusToTab(event: GamepadEvent): boolean {
  const document = (event.currentTarget as HTMLElement).ownerDocument;
  return moveDeckyQamHomeFocus(event, document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"][id^="quickaccess_tab_"]'));
}
