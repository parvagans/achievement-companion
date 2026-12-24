import { canReadEmulatorRates, subscribeEmulatorAccounts } from "./providers/emulator-rarity";
import { useDeckySettings } from "./decky-settings";
import { moveLibraryFocus } from "./decky-library-focus";
import { Focusable, GamepadButton, ToggleField, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyModalScroll } from "./decky-modal-scroll";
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

export function SteamMetadataField({ viewer }: { viewer: string }) {
  const enabled = useValue(() => readLibraryOption(viewer, "metadata"));
  return <ToggleField label={t("librarySteamMetadata")} description={t("librarySteamMetadataHelp")}
    checked={enabled} highlightOnFocus onChange={value => writeLibraryOption(viewer, "metadata", value)} />;
}

export function RaGameStatsField({ viewer }: { viewer: string }) {
  const enabled = useValue(() => readLibraryOption(viewer, "raGameStats"));
  return <ToggleField label={t("libraryRaStats")} description={t("libraryRaStatsHelp")}
    checked={enabled} highlightOnFocus onChange={value => writeLibraryOption(viewer, "raGameStats", value)} />;
}

export function SteamHuntersField({ viewer }: { viewer: string }) {
  const enabled = useValue(() => readLibraryOption(viewer, "steamHunters"));
  return <ToggleField label={t("librarySteamHunters")} description={t("librarySteamHuntersHelp")}
    checked={enabled} highlightOnFocus onChange={value => writeLibraryOption(viewer, "steamHunters", value)} />;
}

export function SteamHuntersProfileField({ viewer }: { viewer: string }) {
  const { steamHuntersPersonalDataEnabled: allowed } = useDeckySettings();
  const enabled = useValue(() => readLibraryOption(viewer, "steamHuntersProfile"));
  return <ToggleField label={t("libraryHuntersPersonal")}
    description={t(allowed ? "libraryHuntersProfileHelp" : "libraryHuntersProfileDisabled")}
    checked={allowed && enabled} disabled={!allowed} highlightOnFocus
    onChange={value => writeLibraryOption(viewer, "steamHuntersProfile", value)} />;
}

export function NativeSystemFields({ viewer, system, stats, hidden, style, showProviderOptions = true }: LibrarySettings & { showProviderOptions?: boolean }) {
  const connected = useSyncExternalStore(subscribeEmulatorAccounts, () => canReadEmulatorRates(viewer, system));
  const global = useValue(() => readNativeGlobalStatsPreference(viewer, system));
  const pin = useValue(() => readPinEditorPreference(viewer, system) ?? false);
  const reveal = useValue(() => readLibraryOption(viewer, `hidden:${system}`));
  return <div data-ac-library-settings="">
    {style?.((label, value, onChange) => <ToggleField label={label} checked={value} onChange={onChange} />)}
    {showProviderOptions && system.startsWith("retroachievements:") && <RaGameStatsField viewer={viewer} />}
    {showProviderOptions && system === "steam" && <>
      <SteamMetadataField viewer={viewer} />
      <SteamHuntersField viewer={viewer} />
      <SteamHuntersProfileField viewer={viewer} />
    </>}
    {stats && connected && <ToggleField label={t("showGlobalStats")} description={t("settingsGlobalHelp")} checked={global}
      onChange={value => writeNativeGlobalStatsPreference(viewer, system, value)} />}
    <ToggleField label={t("libraryPins")} description={t("settingsPinsHelp")} checked={pin}
      onChange={value => writePinEditorPreference(viewer, system, value)} />
    {hidden && <ToggleField label={t("libraryHidden")} description={t("settingsHiddenHelp")} checked={reveal}
      onChange={value => writeLibraryOption(viewer, `hidden:${system}`, value)} />}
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
    renderContent: () => <DeckyModalScroll kind="achievement-settings">
      <NativeSystemFields {...settings} />
    </DeckyModalScroll>,
  });
}

export function LibrarySettingsGear({ settings, strip, pane }: {
  settings: LibrarySettings;
  strip: HTMLElement;
  pane: HTMLElement | undefined;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const open = () => openLibrarySettings(settings, ref.current);
  useLayoutEffect(() => {
    const move = (raw: Event) => {
      const event = raw as GamepadEvent;
      const button = event.detail?.button;
      const gear = ref.current;
      if (!gear || openers.has(gear) || event.defaultPrevented) return;
      const document = strip.ownerDocument;
      const source = event.target as Node;
      const tabs = Array.from(strip.querySelectorAll<HTMLElement>('[role="tab"]')).filter(el => el.offsetWidth > 0);
      const last = tabs.at(-1);
      if (!last) return;
      const bumper = event.type === "vgp_onbuttondown";
      const inGear = gear.contains(source) || (bumper && gear.contains(document.activeElement));
      const left = bumper ? button === GamepadButton.BUMPER_LEFT : button === GamepadButton.DIR_LEFT;
      const right = bumper ? button === GamepadButton.BUMPER_RIGHT : button === GamepadButton.DIR_RIGHT;
      if (bumper && inGear && (left || right)) {
        const tab = left ? last : tabs[0];
        if (!tab) return;
        if (!moveLibraryFocus(raw, tab)) requestDeckySteamGamepadFocusAfterMount(tab);
        event.preventDefault();
        event.stopPropagation();
        if (tab.getAttribute("aria-selected") !== "true") tab.click();
        return;
      }
      const onLastTab = last.contains(source);
      const inLastPanel = last.getAttribute("aria-selected") === "true" && pane?.contains(source);
      const target = inGear && left ? last
        : !inGear && right && (onLastTab || (bumper && inLastPanel)) ? gear : undefined;
      if (!moveLibraryFocus(event, target)) return;
      event.preventDefault();
      event.stopPropagation();
    };
    strip.addEventListener("vgp_ondirection", move, true);
    const owner = strip.ownerDocument;
    owner.addEventListener("vgp_onbuttondown", move, true);
    return () => {
      strip.removeEventListener("vgp_ondirection", move, true);
      owner.removeEventListener("vgp_onbuttondown", move, true);
    };
  }, [strip, pane]);
  return <Focusable ref={ref} role="button" tabIndex={0} aria-label={t("openSystemSettings")} data-ac-library-gear=""
    onClick={open} onActivate={open} onOKActionDescription={t("openSystemSettings")}
    style={{ display: "flex", flex: "0 0 auto", alignSelf: "center", alignItems: "center", justifyContent: "center",
      width: 34, height: 34, marginInline: 4, borderRadius: "50%", cursor: "pointer" }}>
    <DeckyQamDesignIcon name="settings" size="sm" />
  </Focusable>;
}
