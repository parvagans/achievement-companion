import { tracePsnNativeDiagnostic } from "./decky-psn-native-diagnostics";
import { nativeSteamText as t } from "./native-localization";
import { afterPatch, createModuleMapping, findModuleExport, playSectionClasses, type Patch } from "@decky/ui";
import { cloneElement, isValidElement, useLayoutEffect, useRef, type ComponentType, type HTMLAttributes, type ReactElement, type ReactNode, type RefAttributes } from "react";
import { mapNativeChildren } from "./decky-native-achievement-actions";
import { openNativeSteamAchievements, restoreNativeAchievementJumpReturn } from "./decky-native-achievement-jump";
import { openDeckyNativeOpticalDiscMatchDialog } from "./decky-native-optical-disc-dialog";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { openPsnTitleMatch, PsnPlayStationSymbol } from "./providers/playstation/shortcut-controls";
import type { PsnShortcut } from "./providers/playstation/library";
import { openXboxNetworkTitleMatch, XboxNetworkSymbol } from "./providers/xbox-network/ui";
import type { XboxNetworkShortcut } from "./providers/xbox-network/library";

interface PlayBarProps {
  readonly overview?: { readonly appid?: number };
  readonly details?: { readonly unAppID?: number };
}

interface NativePlayBar {
  render(props: PlayBarProps, ref: unknown): ReactNode;
}

interface GamepadPlayBarStyles {
  readonly ActionButtonAndStatusPanel: string;
  readonly ActionRow?: string;
  readonly AppButtons: string;
}

interface NativeMenuStyles {
  readonly MenuButton: string;
  readonly MiniAchievements: string;
  readonly ControllerConfigButton: string;
}

interface NativeButtonProps extends HTMLAttributes<HTMLDivElement> {
  readonly focusable: boolean;
  readonly onActivate: () => void;
  readonly onOKActionDescription: string;
}

type NativeButtonComponent = ComponentType<NativeButtonProps & RefAttributes<HTMLDivElement>>;
type NativeElement = ReactElement<Record<string, unknown>>;
interface PlayBarActionProps {
  readonly appId: number;
  readonly NativeButton: NativeButtonComponent;
  readonly buttonClass: string;
}
const SLOT_KEY = "achievement-companion-native-play-bar-achievements";
const DISC_MATCH_SLOT_KEY = "ac-native-play-bar-disc-match";
const PSN_MATCH_SLOT_KEY = "ac-native-play-bar-psn-match";
const XBOX_MATCH_SLOT_KEY = "ac-native-play-bar-xbox-network-match";
const modernFallbackButtonClass = "ac-modern-play-bar-action";
const modernFallbackButtonCss = `
  .ac-modern-play-bar-action {
    box-sizing: border-box;
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    inline-size: clamp(44px, 5.5vw, 48px);
    block-size: clamp(44px, 5.5vw, 48px);
    border-radius: 4px;
    background: #ffffff19;
    color: #fff;
  }
  .ac-modern-play-bar-action:is(.gpfocus,:focus-visible) {
    background: #fff;
    color: #17212c;
  }
`;

function nativePlayBarRendererSource(value: unknown): string {
  if (typeof value !== "object" || value === null) return "";
  const render = Object.getOwnPropertyDescriptor(value, "render");
  return render?.writable === true && typeof render.value === "function" ? String(render.value) : "";
}

function isModernNativeRaPlayBarRenderer(value: unknown): boolean {
  const source = nativePlayBarRendererSource(value);
  return source.includes("bShowStreamingSelector") && source.includes("overview") && source.includes("details")
    && /statusPanelType\s*:\s*2\b/u.test(source) && /statusPanelType\s*:\s*1\b/u.test(source);
}

export function isNativeRaPlayBarRenderer(value: unknown): value is NativePlayBar {
  if (isModernNativeRaPlayBarRenderer(value)) return true;
  const source = nativePlayBarRendererSource(value);
  return source.includes(".AppButtons") && (source.includes(".ActionButtonAndStatusPanel") || source.includes(".ActionRow"));
}

function isGamepadPlayBarStyles(value: unknown): value is GamepadPlayBarStyles {
  if (typeof value !== "object" || value === null) return false;
  const styles = value as Partial<GamepadPlayBarStyles>;
  return typeof styles.ActionButtonAndStatusPanel === "string" && typeof styles.AppButtons === "string";
}

function isNativeMenuStyles(value: unknown): value is NativeMenuStyles {
  if (typeof value !== "object" || value === null) return false;
  const styles = value as Partial<NativeMenuStyles>;
  return typeof styles.MenuButton === "string" && typeof styles.MiniAchievements === "string"
    && typeof styles.ControllerConfigButton === "string";
}

/** Patch Gaming Mode's mounted action row. Leave its Play and management controls in place. */
export function installNativeRaPlayBarAchievementAction(
  playBar: unknown,
  isEligible: (appId: number) => boolean,
  canMatchDisc?: (appId: number) => boolean,
  readPsnMatch?: (appId: number) => PsnShortcut | undefined,
  readXboxMatch?: (appId: number) => XboxNetworkShortcut | undefined,
  settingsAction?: (appId: number) => ((origin: HTMLElement | null) => void) | undefined,
): Patch | undefined {
  if (!isNativeRaPlayBarRenderer(playBar)) return undefined;
  const modern = isModernNativeRaPlayBarRenderer(playBar);
  const rowStyles = modern ? undefined : createModuleMapping(isGamepadPlayBarStyles).values().next().value;
  const menuStyles = createModuleMapping(isNativeMenuStyles).values().next().value;
  const modernButtonClass = playSectionClasses?.MenuButton ?? menuStyles?.MenuButton ?? modernFallbackButtonClass;
  if (!modern && (!isGamepadPlayBarStyles(rowStyles) || !isNativeMenuStyles(menuStyles))) return undefined;
  // Steam's Vite client can keep the ribbon glyph private even when its native button is available.
  const NativeIcon = findModuleExport((value, name) => name === "OverlayAchievements"
    && typeof value === "function") as ComponentType | undefined;

  const legacyAchievementsClass = menuStyles?.MiniAchievements;
  const nativeClass = `[class~=${JSON.stringify(legacyAchievementsClass)}]`;
  // Steam may render its own control in the status panel after its data loads.
  const keepOneAchievementControl = [rowStyles?.ActionRow, rowStyles?.ActionButtonAndStatusPanel]
    .filter((name): name is string => typeof name === "string")
    .map(name => `[class~=${JSON.stringify(name)}]:has(${nativeClass}) [data-ac-play-bar-achievements] { display: none; }`)
    .join("");
  function hasAchievementControl(node: ReactNode): boolean {
    if (Array.isArray(node)) return node.some(hasAchievementControl);
    if (!isValidElement<Record<string, unknown>>(node)) return false;
    const className = node.props["className"];
    return String(node.key).endsWith(SLOT_KEY)
      || (legacyAchievementsClass !== undefined && typeof className === "string" && className.split(/\s+/u).includes(legacyAchievementsClass))
      || hasAchievementControl(node.props["children"] as ReactNode);
  }

  let dismissDiscMatch: (() => void) | undefined;
  const dismissAccountMatch = new Map<"psn" | "xbox-network", () => void>();

  function PlayBarSettingsButton({ NativeButton, buttonClass, launch }: PlayBarActionProps & {
    launch: (origin: HTMLElement | null) => void;
  }) {
    const ref = useRef<HTMLDivElement>(null);
    const open = () => launch(ref.current);
    return <NativeButton ref={ref} className={buttonClass} role="button" aria-label={t("librarySettings")} focusable
      data-ac-play-bar-settings="" onOKActionDescription={t("librarySettings")} onActivate={open} onClick={open}>
      <svg width={28} height={28} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <path fillRule="evenodd" style={{ fill: "currentColor", stroke: "none" }}
          d="M5 2h12v2h4v2q0 5-5 7a6 6 0 0 1-4 3v3h1v2H5v-2h5v-3a6 6 0 0 1-4-3Q1 11 1 6V4h4zm0 4H3q0 3 2 4zm12 0v4q2-1 2-4z" />
        <path fillRule="evenodd" style={{ fill: "currentColor", stroke: "none" }}
          d="M21.5 14h3l.5 2.4 1.3.55 2.05-1.35 2.05 2.05-1.35 2.05.55 1.3 2.4.5v3l-2.4.5-.55 1.3 1.35 2.05-2.05 2.05-2.05-1.35-1.3.55-.5 2.4h-3l-.5-2.4-1.3-.55-2.05 1.35-2.05-2.05 1.35-2.05-.55-1.3-2.4-.5v-3l2.4-.5.55-1.3-1.35-2.05 2.05-2.05 2.05 1.35 1.3-.55zM23 19.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 1 0 0-7" />
      </svg>
    </NativeButton>;
  }

  function PlayBarAchievementButton({ appId, NativeButton, buttonClass }: PlayBarActionProps) {
    const buttonRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => restoreNativeAchievementJumpReturn(buttonRef.current, appId, "play-bar", "achievements"), [appId]);

    const openAchievements = (): void => {
      if (!isEligible(appId)) return;
      openNativeSteamAchievements({ appId, surface: "play-bar", originKey: "achievements", origin: buttonRef.current });
    };
    return (
      <NativeButton ref={buttonRef} className={buttonClass} role="button" aria-label={t("achievements")} focusable
        data-ac-play-bar-achievements="" onOKActionDescription={t("myAchievements")} onActivate={openAchievements} onClick={openAchievements}>
        {NativeIcon === undefined ? <svg data-ac-play-bar-trophy="" aria-hidden="true" focusable="false"
          width={21} height={21} viewBox="0 0 24 24" fill="currentColor">
          <path style={{ fill: "currentColor" }}
            d="M6.5 3.5h11V8c0 3-2.4 5.5-5.5 5.5S6.5 11 6.5 8ZM10.9 13h2.2v4.8h-2.2ZM7.8 20.5h8.4v-1.2c0-.9-.7-1.6-1.6-1.6H9.4c-.9 0-1.6.7-1.6 1.6Z" />
          <path style={{ fill: "none", stroke: "currentColor" }} strokeWidth={1.8} strokeLinecap="round"
            d="M6.5 5.3H4.7c-.6 0-1.1.5-1.1 1.1V7c0 1.9 1.4 3.4 3.3 3.6M17.5 5.3h1.8c.6 0 1.1.5 1.1 1.1V7c0 1.9-1.4 3.4-3.3 3.6" />
        </svg> : <NativeIcon />}
      </NativeButton>
    );
  }

  function PlayBarDiscMatchButton({ appId, NativeButton, buttonClass }: PlayBarActionProps) {
    const button = useRef<HTMLDivElement>(null);
    const dismiss = useRef<(() => void) | undefined>();
    useLayoutEffect(() => () => dismiss.current?.(), [appId]);

    const openMatch = (): void => {
      if (dismissDiscMatch !== undefined || canMatchDisc?.(appId) !== true) return;
      const viewer = readDeckySteamShortcutViewer();
      try {
        dismissDiscMatch = dismiss.current = openDeckyNativeOpticalDiscMatchDialog(
          String(appId),
          () => canMatchDisc?.(appId) === true && viewer === readDeckySteamShortcutViewer(),
          () => {
            dismiss.current = undefined;
            dismissDiscMatch = undefined;
          },
          button.current?.ownerDocument.defaultView ?? undefined,
        );
      } catch (error) {
        console.warn("[Achievement Companion] Could not open the native disc dialog.", error);
      }
    };
    return (
      <NativeButton ref={button} className={buttonClass} role="button" aria-label={t("discMatch")} focusable
        onOKActionDescription={t("readDisc")} onActivate={openMatch} onClick={openMatch}>
        <span aria-hidden="true" className="ac-optical-disc-icon" style={{ display: "inline-grid", placeItems: "center",
          width: 20, height: 20, boxSizing: "border-box", border: "2px solid currentColor", borderRadius: "50%" }}>
          <span style={{ width: 5, height: 5, boxSizing: "border-box", border: "1.5px solid currentColor", borderRadius: "50%" }} />
        </span>
      </NativeButton>
    );
  }

  function PlayBarAccountMatchButton({ appId, NativeButton, buttonClass, provider }: PlayBarActionProps & {
    readonly provider: "psn" | "xbox-network";
  }) {
    const button = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      restoreNativeAchievementJumpReturn(button.current, appId, "play-bar", provider);
      return () => dismissAccountMatch.get(provider)?.();
    }, [appId, provider]);
    const playStation = provider === "psn";
    const label = t(playStation ? "psnTrophies" : "xboxNetworkAchievements");
    const readMatch = playStation ? readPsnMatch : readXboxMatch;
    const showMatch = playStation ? openPsnTitleMatch : openXboxNetworkTitleMatch;
    const open = () => {
      const shortcut = readMatch?.(appId);
      if (shortcut === undefined || dismissAccountMatch.has(provider)) return;
      try {
        const dismiss = showMatch(shortcut, () => readMatch?.(appId), () => {
          dismissAccountMatch.delete(provider);
          requestDeckySteamGamepadFocusAfterMount(button.current);
        }, button.current?.ownerDocument.defaultView ?? undefined);
        if (dismiss !== undefined) dismissAccountMatch.set(provider, dismiss);
      } catch {
        console.warn("[Achievement Companion] Could not open the account title match.");
      }
    };
    return <NativeButton ref={button} className={buttonClass} role="button" aria-label={label} focusable
      data-ac-native-psn-match={playStation ? "true" : undefined}
      data-ac-native-xbox-network-match={playStation ? undefined : "true"}
      onOKActionDescription={label} onActivate={open} onClick={open}>
      <style>{`
        [data-ac-native-psn-match]:is(.gpfocus,:focus-visible) [data-ac-psn-symbol] { color: #17212c; }
      `}</style>
      {playStation ? <PsnPlayStationSymbol size={21} /> : <XboxNetworkSymbol size={21} />}
    </NativeButton>;
  }

  function renderProviderActions(props: PlayBarActionProps, actions: { disc: boolean; psn: boolean; xbox: boolean }): ReactNode[] {
    const buttons: ReactNode[] = [];
    if (actions.disc) buttons.push(<PlayBarDiscMatchButton key={DISC_MATCH_SLOT_KEY} {...props} />);
    if (actions.psn) buttons.push(<PlayBarAccountMatchButton key={PSN_MATCH_SLOT_KEY} {...props} provider="psn" />);
    if (actions.xbox) buttons.push(<PlayBarAccountMatchButton key={XBOX_MATCH_SLOT_KEY} {...props} provider="xbox-network" />);
    return buttons;
  }

  function isModernManageAction(node: unknown, appId: number): node is NativeElement {
    return isValidElement<Record<string, unknown>>(node) && typeof node.type === "function"
      && String(node.type).includes("#GameAction_Manage")
      && (node.props["overview"] as PlayBarProps["overview"])?.appid === appId;
  }

  const patch = afterPatch(playBar, "render", ([props], rendered: ReactNode) => {
    const appId = props.overview?.appid;
    const detailsAppId = props.details?.unAppID;
    if (appId === undefined || (!modern && detailsAppId !== undefined && detailsAppId !== appId)) return rendered;
    // PSN verifies the current shortcut from the route and matching app details independently of stale Play bar props.
    const showPsnMatch = readPsnMatch?.(appId) !== undefined;
    const tracePlacement = (outcome: string) => {
      if (showPsnMatch) tracePsnNativeDiagnostic("play-bar", outcome, { appId, surface: "play-bar" }, true);
    };
    if (!isValidElement(rendered) || typeof rendered.type === "string" || typeof rendered.type === "symbol") {
      tracePlacement("renderer-unsupported");
      return rendered;
    }
    const detailsMatch = detailsAppId === appId;
    const showAchievements = detailsMatch && isEligible(appId) && !hasAchievementControl(rendered);
    const showDiscMatch = detailsMatch && canMatchDisc?.(appId) === true;
    const showXboxMatch = detailsMatch && readXboxMatch?.(appId) !== undefined;
    const launch = detailsMatch ? settingsAction?.(appId) : undefined;
    if (!launch && !showAchievements && !showDiscMatch && !showPsnMatch && !showXboxMatch) return rendered;
    const NativeButton = rendered.type as NativeButtonComponent;

    let psnActionPlaced = false;
    const traceActionRow = () => tracePlacement(psnActionPlaced ? "action-injected" : "action-row-missing");
    if (modern) {
      const output = mapNativeChildren(rendered, node => {
        const nativeChildren = node.props["children"] as ReactNode;
        if (node.type !== rendered.type) return node;
        const children = Array.isArray(nativeChildren) ? nativeChildren : [nativeChildren];
        const manageIndex = children.findIndex(child => isModernManageAction(child, appId));
        if (manageIndex === -1) return node;
        psnActionPlaced = showPsnMatch;

        const controlProps = { appId, NativeButton, buttonClass: modernButtonClass };
        const injected = renderProviderActions(controlProps, { disc: showDiscMatch, psn: showPsnMatch, xbox: showXboxMatch });
        // Keep Manage and the other native controls in their own React components.
        const actions = [...children.slice(0, manageIndex), ...injected, ...children.slice(manageIndex)];
        if (launch) actions.unshift(<PlayBarSettingsButton key="ac-play-settings" {...controlProps} launch={launch} />);
        if (showAchievements) actions.unshift(<PlayBarAchievementButton key={SLOT_KEY} {...controlProps} />);
        if (modernButtonClass === modernFallbackButtonClass) {
          actions.push(<style key={modernFallbackButtonClass}>{modernFallbackButtonCss}</style>);
        }
        return cloneElement(node, { children: actions });
      });
      traceActionRow();
      return output;
    }

    if (rowStyles === undefined || menuStyles === undefined) return rendered;
    const output = mapNativeChildren(rendered, (node) => {
      const className = node.props["className"];
      if (typeof className !== "string" || !className.split(/\s+/u).includes(rowStyles.AppButtons)) return node;
      const nativeChildren = node.props["children"] as ReactNode;
      const children = Array.isArray(nativeChildren) ? nativeChildren : [nativeChildren];
      let alreadyHasDiscMatch = false;
      let alreadyHasPsnMatch = false;
      let alreadyHasXboxMatch = false;
      mapNativeChildren(children, (child) => {
        if (String(child.key).endsWith(DISC_MATCH_SLOT_KEY)) alreadyHasDiscMatch = true;
        if (String(child.key).endsWith(PSN_MATCH_SLOT_KEY)) alreadyHasPsnMatch = true;
        if (String(child.key).endsWith(XBOX_MATCH_SLOT_KEY)) alreadyHasXboxMatch = true;
        return child;
      });
      const controlProps = { appId, NativeButton, buttonClass: menuStyles.MenuButton };
      const injected = renderProviderActions(controlProps, {
        disc: showDiscMatch && !alreadyHasDiscMatch,
        psn: showPsnMatch && !alreadyHasPsnMatch, xbox: showXboxMatch && !alreadyHasXboxMatch,
      });
      if (launch) injected.unshift(<PlayBarSettingsButton key="ac-play-settings" {...controlProps} launch={launch} />);
      if (showAchievements) injected.unshift(
        <PlayBarAchievementButton key={SLOT_KEY} {...controlProps} />,
        <style key="ac-native-play-bar-achievements-dedupe">{keepOneAchievementControl}</style>,
      );
      psnActionPlaced = showPsnMatch;
      if (injected.length === 0) return node;

      return cloneElement(node, { children: [
        ...injected,
        ...children,
      ] });
    });
    traceActionRow();
    return output;
  });
  const unpatch = patch.unpatch.bind(patch);
  patch.unpatch = () => {
    try {
      dismissDiscMatch?.();
      dismissAccountMatch.forEach(dismiss => dismiss());
    } finally {
      unpatch();
    }
  };
  return patch;
}
