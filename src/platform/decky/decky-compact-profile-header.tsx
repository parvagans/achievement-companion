import { DeckyUpNextPinIcon } from "./decky-up-next-pin-icon";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { Focusable, PanelSection } from "@decky/ui";
import { useRef, useState } from "react";
import type { NormalizedProfile } from "@core/domain";
import type { DeckyCompactUpNextFocusTargetProps } from "./decky-compact-up-next-card";
import { addProfileAvatarCacheBustParam } from "./decky-avatar-cache-busting";
import { DeckyRetroAchievementsActiveGameDot } from "./decky-retroachievements-active-game-dot";
import { scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { useDeckyVisualFocusState } from "./decky-visual-focus-state";
import { achievementCompanionQamTheme as theme, getQamCompactFocusControlStyle, qamPanelFocusRing } from "./decky-qam-theme";

interface DeckyCompactProfileHeaderProps {
  readonly identity: NormalizedProfile["identity"];
  readonly providerName: string;
  readonly refreshedAt: number | undefined;
  readonly currentGame?: boolean;
  readonly quietSection?: boolean;
  readonly homeTitle?: string;
  readonly native?: boolean;
  readonly onActivate: () => void;
  readonly onCancel: () => void;
  readonly targetProps: DeckyCompactUpNextFocusTargetProps;
  readonly pinnedTargetProps: DeckyCompactUpNextFocusTargetProps;
  readonly onOpenPinned: (anchor: HTMLDivElement) => void;
}

/** Account navigation stays mounted independently of recommendation availability. */
export function DeckyCompactProfileHeader(props: DeckyCompactProfileHeaderProps): JSX.Element {
  if (!props.native) return <ThemedCompactProfileHeader {...props} />;

  const { currentGame, identity, providerName, targetProps, pinnedTargetProps, onActivate, onCancel, onOpenPinned } = props;
  return <Focusable data-ac-compact-profile-header data-ac-native-compact-profile-header="true"
    flow-children="column" tabIndex={-1} onCancel={(event) => {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    }}>

    <PanelSection title={currentGame ? "Current Game" : "Continue Playing"}>
      <DeckyNativeProviderMenuButton label="Pinned Achievements" actionDescription="Pinned Achievements"
        elementRef={pinnedTargetProps.elementRef} preferredFocus={pinnedTargetProps.preferredFocus}
        onFocused={pinnedTargetProps.onFocused}
        onSelect={(target) => { pinnedTargetProps.onActivated(target); onOpenPinned(target); }}
      />
      <DeckyNativeProviderMenuButton label="Open Profile" ariaLabel={`Open ${providerName} profile full-screen for ${identity.displayName}`}
        actionDescription="Open Profile" elementRef={targetProps.elementRef} preferredFocus={targetProps.preferredFocus}
        onFocused={targetProps.onFocused}
        onSelect={(target) => { targetProps.onActivated(target); onActivate(); }}
      />
    </PanelSection>
  </Focusable>;
}

function ThemedCompactProfileHeader({
  identity, providerName, refreshedAt, currentGame = false, quietSection = false, homeTitle,
  onActivate, onCancel, targetProps, pinnedTargetProps, onOpenPinned,
}: DeckyCompactProfileHeaderProps): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const generation = useRef(0);
  const [focused, setFocused] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState<string>();
  useDeckyVisualFocusState(ref, setFocused);
  const avatar = addProfileAvatarCacheBustParam(identity.avatarUrl, refreshedAt);
  const activate = (): void => {
    if (ref.current !== null) targetProps.onActivated(ref.current);
    onActivate();
  };
  const focus = (): void => {
    const node = ref.current;
    if (node === null) return;
    const request = ++generation.current;
    setFocused(true);
    scrollDeckyFocusTargetToTop(node, () => generation.current === request);
    targetProps.onFocused(node);
  };
  const blur = (): void => { generation.current += 1; setFocused(false); };
  const initials = identity.displayName.trim().split(/\s+/u).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "AC";
  const heading = currentGame ? "Current Game" : "Continue Playing";
  const actionSize = homeTitle === undefined ? 38 : 44;
  const actionsWidth = 2 * actionSize + 4;
  return <div data-ac-compact-profile-header style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 8, minWidth: 0, width: "100%" }}>
    {homeTitle !== undefined ? <div data-ac-qam-home-heading>
      <span>{providerName}</span>
      <h2>{homeTitle}</h2>
    </div> : <div data-ac-compact-game-heading style={{ minWidth: 0, overflowWrap: "anywhere", color: quietSection ? theme.color.textSecondary : theme.color.accent,
      fontSize: theme.type.compact.heading, fontWeight: quietSection ? theme.type.weight.strong : 850,
      letterSpacing: quietSection ? undefined : "0.055em", whiteSpace: quietSection ? undefined : "nowrap", lineHeight: 1.2 }}>
      {currentGame ? <DeckyRetroAchievementsActiveGameDot /> : null}{quietSection ? heading : heading.toUpperCase()}
    </div>}
    <Focusable flow-children="left-right" noFocusRing tabIndex={-1} style={{ display: "flex", gap: 4, width: actionsWidth, minWidth: actionsWidth, maxWidth: actionsWidth }}>
    <PinnedShortcut targetProps={pinnedTargetProps} onOpen={onOpenPinned} onCancel={onCancel} quietSection={quietSection} actionSize={actionSize} />
    <Focusable noFocusRing role="button" tabIndex={0} aria-label={`Open ${providerName} profile full-screen for ${identity.displayName}`} onOKActionDescription="Open Profile"
      data-ac-qam-home-control={homeTitle !== undefined ? "true" : undefined}
      preferredFocus={targetProps.preferredFocus} ref={(node) => { ref.current = node; targetProps.elementRef?.(node); }}
      onActivate={activate} onClick={activate} onCancel={onCancel} onFocus={focus} onGamepadFocus={focus} onBlur={blur} onGamepadBlur={blur}
      style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", justifySelf: "end", gap: 6,
        width: actionSize, minWidth: actionSize, maxWidth: actionSize, height: actionSize, minHeight: actionSize, maxHeight: actionSize, flex: "0 0 auto", whiteSpace: "nowrap", lineHeight: 1.2, padding: 0, boxSizing: "border-box",
        borderRadius: theme.radius.small, border: `1px solid ${quietSection ? theme.color.borderSubtle : "transparent"}`,
        background: quietSection ? (focused ? theme.surface.focusedContentCard : theme.surface.card) : "transparent",
        color: theme.color.textPrimary, fontSize: theme.type.compact.metadata, fontWeight: 700,
        ...(focused ? (quietSection ? qamPanelFocusRing : getQamCompactFocusControlStyle()) : {}) }}>
      {homeTitle !== undefined ? <DeckyQamDesignIcon name="user-round" /> : <span data-ac-compact-profile-avatar aria-hidden="true" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center",
        width: 24, minWidth: 24, maxWidth: 24, height: 24, minHeight: 24, maxHeight: 24, flex: "0 0 24px", boxSizing: "border-box",
        borderRadius: theme.radius.small, background: theme.surface.contentStat, color: theme.color.textPrimary, fontSize: theme.type.compact.caption, lineHeight: 1 }}>
        {avatar !== undefined && avatar !== failedAvatar
          ? <img alt="" src={avatar} width={24} height={24} onError={() => setFailedAvatar(avatar)} style={{ display: "block", width: 24, minWidth: 24, maxWidth: 24,
            height: 24, minHeight: 24, maxHeight: 24, flex: "0 0 24px", objectFit: "cover", borderRadius: theme.radius.small }} />
          : initials}
      </span>}
    </Focusable>
    </Focusable>
  </div>;
}

function PinnedShortcut({ targetProps, onOpen, onCancel, quietSection, actionSize = 38 }: {
  targetProps: DeckyCompactUpNextFocusTargetProps; onOpen: (anchor: HTMLDivElement) => void; onCancel: () => void; quietSection: boolean; actionSize?: number;
}): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const [focused, setFocused] = useState(false);
  useDeckyVisualFocusState(ref, setFocused);
  const activate = (): void => { if (ref.current) { targetProps.onActivated(ref.current); onOpen(ref.current); } };
  return <Focusable noFocusRing role="button" tabIndex={0} aria-label="Pinned Achievements" onOKActionDescription="Pinned Achievements" preferredFocus={targetProps.preferredFocus}
    data-ac-qam-home-control={actionSize === 44 ? "true" : undefined}
    ref={(node) => { ref.current = node; targetProps.elementRef?.(node); }} onActivate={activate} onClick={activate} onCancel={onCancel}
    onGamepadFocus={() => { setFocused(true); if (ref.current) { scrollDeckyFocusTargetToTop(ref.current); targetProps.onFocused(ref.current); } }} onGamepadBlur={() => setFocused(false)}
    style={{ width: actionSize, minWidth: actionSize, maxWidth: actionSize, height: actionSize, minHeight: actionSize, maxHeight: actionSize, flex: "0 0 auto", display: "grid", placeItems: "center",
      padding: 0, boxSizing: "border-box", border: `1px solid ${quietSection ? theme.color.borderSubtle : "transparent"}`, borderRadius: theme.radius.small,
      background: quietSection ? (focused ? theme.surface.focusedContentCard : theme.surface.card) : "transparent",
      color: theme.color.textPrimary, ...(focused ? (quietSection ? qamPanelFocusRing : getQamCompactFocusControlStyle()) : {}) }}>
    {actionSize === 44 ? <DeckyQamDesignIcon name="pin" /> : <span aria-hidden="true" style={{ display: "flex", width: 20, minWidth: 20, maxWidth: 20, height: 20, minHeight: 20, maxHeight: 20, flex: "0 0 20px" }}><DeckyUpNextPinIcon size={20} /></span>}
  </Focusable>;
}
