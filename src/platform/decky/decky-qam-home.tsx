import { formatNativeSteamNumber } from "./native-localization";
import { Focusable, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type ReactNode } from "react";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { DeckyQamDesignIcon, type DeckyQamDesignIconName } from "./decky-qam-design-icon";
import { getDeckyQamHomeRailState } from "./decky-qam-home-rail-state";

export function DeckyQamHomeSection({ title, children }: { readonly title: string; readonly children: ReactNode }): JSX.Element {
  return <section data-ac-qam-home-section>
    <h2 data-ac-qam-home-section-title>{title}</h2>
    {children}
  </section>;
}

// Keep each read-only summary reachable between the header and the activity calendar.
export function DeckyQamStatsStop({ children, label, targetProps, onCancel }: {
  readonly children: ReactNode;
  readonly label: string;
  readonly targetProps: DeckyCompactUpNextFocusTargetProps | undefined;
  readonly onCancel: () => void;
}): JSX.Element {
  if (!targetProps) return <>{children}</>;
  const focus = (element: HTMLElement) => {
    element.scrollIntoView({ block: "center", inline: "nearest" });
    targetProps.onFocused(element);
  };
  return <Focusable data-ac-qam-stats-stop="" noFocusRing role="group" tabIndex={0} {...{ focusable: true }}
    aria-label={label} ref={targetProps.elementRef} preferredFocus={targetProps.preferredFocus}
    onFocus={event => focus(event.currentTarget)} onGamepadFocus={event => focus(event.currentTarget as HTMLElement)}
    onCancel={onCancel}>
    {children}
  </Focusable>;
}

export function DeckyQamStatsGameRow({ title, summary, progress, artwork, onActivate, onCancel, targetProps }: {
  readonly title: string;
  readonly summary: string;
  readonly progress?: { readonly unlockedCount: number; readonly totalCount?: number | undefined } | undefined;
  readonly artwork: ReactNode;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly targetProps: DeckyCompactUpNextFocusTargetProps;
}): JSX.Element {
  const activate = (element: HTMLElement): void => {
    targetProps.onActivated(element);
    onActivate();
  };
  const total = progress?.totalCount ?? 0;
  const unlocked = progress?.unlockedCount ?? 0;
  const text = total > 0 ? summary + " · " + formatNativeSteamNumber(unlocked) + " / " + formatNativeSteamNumber(total) : summary;
  return <Focusable noFocusRing role="button" tabIndex={0} data-ac-qam-stats-game
    aria-label={`${title}, ${text}`} ref={targetProps.elementRef} preferredFocus={targetProps.preferredFocus}
    onActivate={event => activate(event.currentTarget as HTMLElement)} onClick={event => activate(event.currentTarget)}
    onGamepadFocus={event => targetProps.onFocused(event.currentTarget as HTMLElement)}
    onFocus={event => targetProps.onFocused(event.currentTarget)} onCancel={onCancel}>
    <span data-ac-qam-stats-game-art aria-hidden="true">{artwork}</span>
    <span data-ac-qam-stats-game-copy><strong>{title}</strong><span>{text}</span>
      {total > 0 && <span aria-hidden="true" data-ac-stats-progress="">
        <span style={{ width: String(Math.max(0, Math.min(1, unlocked / total)) * 100) + "%",
          background: unlocked >= total ? "#edbd65" : "var(--ac-provider-success)" }} />
      </span>}
    </span>
    <DeckyQamDesignIcon name="chevron-right" size="sm" />
  </Focusable>;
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

export function DeckyQamHomeStat({ icon, label, value, detail, trend, wide = false }: {
  readonly icon: DeckyQamDesignIconName; readonly label: string; readonly value: string;
  readonly detail?: string;
  readonly trend?: { readonly direction: "up" | "down"; readonly label: string };
  readonly wide?: boolean;
}): JSX.Element {
  const displayLength = value.length + (trend ? 2 : 0);
  return <div data-ac-qam-home-stat data-ac-qam-home-stat-wide={wide || displayLength > 11 || undefined}>
    <DeckyQamDesignIcon name={icon} size="lg" />
    <div data-ac-qam-home-stat-copy>
      <span data-ac-qam-stat-label>{label}</span>
      <strong title={value} style={{ "--ac-stat-value-length": Math.max(1, displayLength) } as CSSProperties}>
        {trend && <span role="img" aria-label={trend.label} title={trend.label} data-ac-qam-stat-trend={trend.direction}>{trend.direction === "up" ? "↑" : "↓"}</span>}
        {value}
      </strong>
      {detail !== undefined && <span data-ac-qam-stat-detail>{detail}</span>}
    </div>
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
