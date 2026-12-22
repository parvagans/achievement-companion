import { moveLibraryFocus } from "./decky-library-focus";
import { Focusable, GamepadButton, ToggleField, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t } from "./native-localization";
import { readLibraryOption, writeLibraryOption, readNativeGlobalStatsPreference, writeNativeGlobalStatsPreference,
  subscribeNativeGlobalStatsPreference, readPinEditorPreference, writePinEditorPreference } from "./decky-native-achievement-global-stats";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";

export interface LibrarySettings {
  viewer: string;
  system: string;
  psnPlatform?: "ps3" | "ps4" | "ps5";
  stats: boolean;
  hidden: boolean;
  style: ((render: RenderNativeAchievementToggle) => ReactElement) | undefined;
}

function useValue(read: () => boolean) {
  return useSyncExternalStore(subscribeNativeGlobalStatsPreference, read);
}

export function NativeSystemFields({ viewer, system, stats, hidden, style }: LibrarySettings) {
  const global = useValue(() => readNativeGlobalStatsPreference(viewer, system));
  const pin = useValue(() => readPinEditorPreference(viewer, system) ?? false);
  const reveal = useValue(() => readLibraryOption(viewer, "hidden:" + system));
  const metadata = useValue(() => readLibraryOption(viewer, "metadata"));
  return <div data-ac-library-settings="">
    {style?.((label, value, onChange) => <ToggleField label={label} checked={value} onChange={onChange} />)}
    {stats && <ToggleField label={t("showGlobalStats")} checked={global}
      onChange={value => writeNativeGlobalStatsPreference(viewer, system, value)} />}
    <ToggleField label={t("libraryPins")} checked={pin}
      onChange={value => writePinEditorPreference(viewer, system, value)} />
    {hidden && <ToggleField label={t("libraryHidden")} checked={reveal}
      onChange={value => writeLibraryOption(viewer, "hidden:" + system, value)} />}
    {system === "steam" && <ToggleField label={t("librarySteamMetadata")} checked={metadata}
      onChange={value => writeLibraryOption(viewer, "metadata", value)} />}
  </div>;
}

const openers = new WeakSet<HTMLElement>();

export function openLibrarySettings(settings: LibrarySettings, origin: HTMLElement | null) {
  if (!origin?.isConnected || openers.has(origin)) return;
  openers.add(origin);
  openDeckyStandardModal({
    title: t("librarySettings"), closeLabel: t("close"), viewportSafe: true, fitSteamContent: true,
    onClose: () => {
      openers.delete(origin);
      if (origin.isConnected) requestDeckySteamGamepadFocusAfterMount(origin);
    },
    renderContent: () => <NativeSystemFields {...settings} />,
  });
}

export function LibrarySettingsGear({ settings, strip }: { settings: LibrarySettings; strip: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  const open = () => openLibrarySettings(settings, ref.current);
  useLayoutEffect(() => {
    const move = (raw: Event) => {
      const event = raw as GamepadEvent;
      const button = event.detail?.button;
      const gear = ref.current;
      if (!gear || openers.has(gear) || event.defaultPrevented) return;
      const source = event.target as Node;
      const last = Array.from(strip.querySelectorAll<HTMLElement>('[role="tab"]')).filter(el => el.offsetWidth > 0).pop();
      if (!last) return;
      const target = gear.contains(source) && button === GamepadButton.DIR_LEFT ? last
        : last.contains(source) && button === GamepadButton.DIR_RIGHT ? gear : undefined;
      if (!moveLibraryFocus(event, target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    strip.addEventListener("vgp_ondirection", move, true);
    return () => strip.removeEventListener("vgp_ondirection", move, true);
  }, [strip]);
  return <Focusable ref={ref} role="button" aria-label={t("librarySettings")} data-ac-library-gear=""
    onClick={open} onActivate={open} onOKActionDescription={t("librarySettings")}
    style={{ display: "flex", flex: "0 0 auto", alignSelf: "center", alignItems: "center", justifyContent: "center",
      width: 34, height: 34, marginInline: 4, borderRadius: "50%", cursor: "pointer" }}>
    <DeckyQamDesignIcon name="settings" size="sm" />
  </Focusable>;
}
