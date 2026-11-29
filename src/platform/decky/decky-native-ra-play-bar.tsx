import { nativeSteamText as t } from "./native-localization";
import { afterPatch, createModuleMapping, findModuleExport, Navigation, type Patch } from "@decky/ui";
import { cloneElement, isValidElement, useLayoutEffect, useRef, type ComponentType, type HTMLAttributes, type ReactNode, type RefAttributes } from "react";
import { mapNativeChildren } from "./decky-native-achievement-actions";
import { buildDeckyNativeSteamAchievementsRoute } from "./decky-game-page-achievement-route";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { openDeckyNativeOpticalDiscMatchDialog } from "./decky-native-optical-disc-dialog";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

interface PlayBarProps {
  readonly overview?: { readonly appid?: number };
  readonly details?: { readonly unAppID?: number };
}

interface NativePlayBar {
  render(props: PlayBarProps, ref: unknown): ReactNode;
}

interface GamepadPlayBarStyles {
  readonly ActionButtonAndStatusPanel: string;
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

const SLOT_KEY = "achievement-companion-native-play-bar-achievements";
const DISC_MATCH_SLOT_KEY = "ac-native-play-bar-disc-match";

export function isNativeRaPlayBarRenderer(value: unknown): value is NativePlayBar {
  if (typeof value !== "object" || value === null) return false;
  const render = Object.getOwnPropertyDescriptor(value, "render");
  if (render?.writable !== true || typeof render.value !== "function") return false;
  const source = String(render.value);
  return source.includes(".ActionRow") && source.includes(".ActionButtonAndStatusPanel") && source.includes(".AppButtons");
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
): Patch | undefined {
  if (!isNativeRaPlayBarRenderer(playBar)) return undefined;
  const rowStyles = createModuleMapping(isGamepadPlayBarStyles).values().next().value;
  const menuStyles = createModuleMapping(isNativeMenuStyles).values().next().value;
  const OverlayAchievements = findModuleExport((value, name) => name === "OverlayAchievements"
    && typeof value === "function") as ComponentType | undefined;
  if (!isGamepadPlayBarStyles(rowStyles) || !isNativeMenuStyles(menuStyles)
    || (OverlayAchievements === undefined && canMatchDisc === undefined)) return undefined;

  const NativeIcon = OverlayAchievements;
  const { MenuButton, MiniAchievements } = menuStyles;
  let dismissDiscMatch: (() => void) | undefined;
  let activatedFrom: { readonly appId: number; readonly pathname: string } | undefined;

  function PlayBarAchievementButton({ appId, NativeButton }: {
    readonly appId: number;
    readonly NativeButton: ComponentType<NativeButtonProps & RefAttributes<HTMLDivElement>>;
  }) {
    const buttonRef = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
      if (activatedFrom?.appId !== appId || activatedFrom.pathname !== globalThis.location?.pathname) return;
      activatedFrom = undefined;
      return requestDeckySteamGamepadFocusAfterMount(buttonRef.current, 6);
    }, [appId]);

    const openAchievements = (): void => {
      if (!isEligible(appId)) return;
      const pathname = globalThis.location?.pathname;
      activatedFrom = pathname === undefined ? undefined : { appId, pathname };
      Navigation.Navigate(buildDeckyNativeSteamAchievementsRoute(appId));
    };
    return (
      <NativeButton ref={buttonRef} className={MenuButton} role="button" aria-label={t("achievements")} focusable
        onOKActionDescription={t("myAchievements")} onActivate={openAchievements} onClick={openAchievements}>
        {NativeIcon !== undefined && <NativeIcon />}
      </NativeButton>
    );
  }

  function PlayBarDiscMatchButton({ appId, NativeButton }: {
    readonly appId: number;
    readonly NativeButton: ComponentType<NativeButtonProps & RefAttributes<HTMLDivElement>>;
  }) {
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
      <NativeButton ref={button} className={MenuButton} role="button" aria-label={t("discMatch")} focusable
        onOKActionDescription={t("readDisc")} onActivate={openMatch} onClick={openMatch}>
        <span aria-hidden="true" className="ac-optical-disc-icon" style={{ display: "inline-grid", placeItems: "center",
          width: 20, height: 20, boxSizing: "border-box", border: "2px solid currentColor", borderRadius: "50%" }}>
          <span style={{ width: 5, height: 5, boxSizing: "border-box", border: "1.5px solid currentColor", borderRadius: "50%" }} />
        </span>
      </NativeButton>
    );
  }

  const patch = afterPatch(playBar, "render", ([props], rendered: ReactNode) => {
    const appId = props.overview?.appid;
    if (appId === undefined || props.details?.unAppID !== appId
      || !isValidElement(rendered) || typeof rendered.type === "string" || typeof rendered.type === "symbol") return rendered;
    const showAchievements = NativeIcon !== undefined && isEligible(appId);
    const showDiscMatch = canMatchDisc?.(appId) === true;
    if (!showAchievements && !showDiscMatch) return rendered;
    const NativeButton = rendered.type as ComponentType<NativeButtonProps & RefAttributes<HTMLDivElement>>;

    return mapNativeChildren(rendered, (node) => {
      const className = node.props["className"];
      if (typeof className !== "string" || !className.split(/\s+/u).includes(rowStyles.AppButtons)) return node;
      const nativeChildren = node.props["children"] as ReactNode;
      const children = Array.isArray(nativeChildren) ? nativeChildren : [nativeChildren];
      let alreadyHasAchievements = false;
      let alreadyHasDiscMatch = false;
      mapNativeChildren(children, (child) => {
        const nativeClass = child.props["className"];
        if (String(child.key).endsWith(SLOT_KEY)
          || (typeof nativeClass === "string" && nativeClass.split(/\s+/u).includes(MiniAchievements))) {
          alreadyHasAchievements = true;
        }
        if (String(child.key).endsWith(DISC_MATCH_SLOT_KEY)) alreadyHasDiscMatch = true;
        return child;
      });
      const injected: ReactNode[] = [];
      if (showAchievements && !alreadyHasAchievements) {
        injected.push(<PlayBarAchievementButton key={SLOT_KEY} appId={appId} NativeButton={NativeButton} />);
      }
      if (showDiscMatch && !alreadyHasDiscMatch) {
        injected.push(<PlayBarDiscMatchButton key={DISC_MATCH_SLOT_KEY} appId={appId} NativeButton={NativeButton} />);
      }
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
    } finally {
      unpatch();
    }
  };
  return patch;
}
