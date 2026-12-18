import { nativeSteamText as t } from "./native-localization";
import { afterPatch, createModuleMapping, findModuleExport, type Patch } from "@decky/ui";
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
interface PlayBarActions {
  readonly achievements: boolean;
  readonly disc: boolean;
  readonly psn: boolean;
  readonly xbox: boolean;
}

const SLOT_KEY = "achievement-companion-native-play-bar-achievements";
const DISC_MATCH_SLOT_KEY = "ac-native-play-bar-disc-match";
const PSN_MATCH_SLOT_KEY = "ac-native-play-bar-psn-match";
const XBOX_MATCH_SLOT_KEY = "ac-native-play-bar-xbox-network-match";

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
): Patch | undefined {
  if (!isNativeRaPlayBarRenderer(playBar)) return undefined;
  const modern = isModernNativeRaPlayBarRenderer(playBar);
  const rowStyles = modern ? undefined : createModuleMapping(isGamepadPlayBarStyles).values().next().value;
  const menuStyles = modern ? undefined : createModuleMapping(isNativeMenuStyles).values().next().value;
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
          <path d="M6.5 3.5h11V8c0 3-2.4 5.5-5.5 5.5S6.5 11 6.5 8ZM10.9 13h2.2v4.8h-2.2ZM7.8 20.5h8.4v-1.2c0-.9-.7-1.6-1.6-1.6H9.4c-.9 0-1.6.7-1.6 1.6Z" />
          <path d="M6.5 5.3H4.7c-.6 0-1.1.5-1.1 1.1V7c0 1.9 1.4 3.4 3.3 3.6M17.5 5.3h1.8c.6 0 1.1.5 1.1 1.1V7c0 1.9-1.4 3.4-3.3 3.6"
            fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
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

  function renderProviderActions(props: PlayBarActionProps, actions: Omit<PlayBarActions, "achievements">): ReactNode[] {
    const buttons: ReactNode[] = [];
    if (actions.disc) buttons.push(<PlayBarDiscMatchButton key={DISC_MATCH_SLOT_KEY} {...props} />);
    if (actions.psn) buttons.push(<PlayBarAccountMatchButton key={PSN_MATCH_SLOT_KEY} {...props} provider="psn" />);
    if (actions.xbox) buttons.push(<PlayBarAccountMatchButton key={XBOX_MATCH_SLOT_KEY} {...props} provider="xbox-network" />);
    return buttons;
  }

  function modernAction(node: unknown, token: string): node is NativeElement & { type: (props: Record<string, unknown>) => ReactNode } {
    return isValidElement<Record<string, unknown>>(node) && typeof node.type === "function" && !node.type.prototype?.isReactComponent
      && String(node.type).includes(token);
  }

  function ModernPlayBarActions({ controller, manage, appId, NativeButton, actions }: Omit<PlayBarActionProps, "buttonClass"> & {
    readonly controller: NativeElement;
    readonly manage: NativeElement & { type: (props: Record<string, unknown>) => ReactNode };
    readonly actions: PlayBarActions;
  }): ReactNode {
    // Let Steam render Manage inside its normal hooks and navigation context.
    // Its native button provides the live class shared by the action row.
    const rendered = manage.type(manage.props);
    if (!isValidElement<Record<string, unknown>>(rendered) || !Array.isArray(rendered.props["children"])) return <>{controller}{rendered}</>;
    const controls = rendered.props["children"].filter((child: unknown): child is NativeElement =>
      isValidElement<Record<string, unknown>>(child) && child.props["direction"] === "bottom"
        && typeof child.props["onClick"] === "function" && typeof child.props["aria-label"] === "string"
        && typeof child.props["className"] === "string");
    if (controls.length !== 1) return <>{controller}{rendered}</>;
    const buttonClass = controls[0]!.props["className"] as string;
    const controlProps = { appId, NativeButton, buttonClass };
    return <>
      {actions.achievements && <PlayBarAchievementButton {...controlProps} />}
      {controller}
      {renderProviderActions(controlProps, actions)}
      {rendered}
    </>;
  }

  const patch = afterPatch(playBar, "render", ([props], rendered: ReactNode) => {
    const appId = props.overview?.appid;
    const detailsAppId = props.details?.unAppID;
    if (appId === undefined || (detailsAppId !== undefined && detailsAppId !== appId)
      || !isValidElement(rendered) || typeof rendered.type === "string" || typeof rendered.type === "symbol") return rendered;
    const detailsMatch = detailsAppId === appId;
    const showAchievements = detailsMatch && isEligible(appId) && !hasAchievementControl(rendered);
    const showDiscMatch = detailsMatch && canMatchDisc?.(appId) === true;
    // The PSN callback already verifies the current shortcut and its PlayStation link or launch target.
    const showPsnMatch = readPsnMatch?.(appId) !== undefined;
    const showXboxMatch = detailsMatch && readXboxMatch?.(appId) !== undefined;
    if (!showAchievements && !showDiscMatch && !showPsnMatch && !showXboxMatch) return rendered;
    const NativeButton = rendered.type as NativeButtonComponent;

    if (modern) return mapNativeChildren(rendered, node => {
      const children = node.props["children"];
      if (node.type !== rendered.type || !Array.isArray(children) || children.length !== 2) return node;
      const [controller, manage] = children as readonly unknown[];
      if (!modernAction(controller, "#GameAction_ConfigureController") || !modernAction(manage, "#GameAction_Manage")
        || controller.props["overview"] !== props.overview || manage.props["overview"] !== props.overview) return node;
      return cloneElement(node, { children: <ModernPlayBarActions controller={controller} manage={manage}
        appId={appId} NativeButton={NativeButton}
        actions={{ achievements: showAchievements, disc: showDiscMatch, psn: showPsnMatch, xbox: showXboxMatch }} /> });
    });

    if (rowStyles === undefined || menuStyles === undefined) return rendered;
    return mapNativeChildren(rendered, (node) => {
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
      if (showAchievements) injected.unshift(
        <PlayBarAchievementButton key={SLOT_KEY} {...controlProps} />,
        <style key="ac-native-play-bar-achievements-dedupe">{keepOneAchievementControl}</style>,
      );
      if (injected.length === 0) return node;

      return cloneElement(node, { children: [
        ...injected,
        ...children,
      ] });
    });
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
