import type { ToastNotification } from "@decky/api";
import { ButtonItem, Field, PanelSection, ToggleField } from "@decky/ui";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EMULATOR_TOAST_CONSOLES, EMULATOR_TOAST_POSITIONS, EMULATOR_TOAST_SIZES,
  type AchievementCompanionSettings, type EmulatorToastPreferences } from "@core/settings";
import { ConsoleToastSoundSettings, ToastDropdown, consoleLabels } from "./decky-emulator-toast-settings";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { readDeckySettings, saveDeckySettings } from "./decky-settings";
import { nativeSteamText as t } from "./native-localization";
import {
  changeSteamToasts, readSteamAchievementSoundSetting, readSteamAchievementToastSetting, subscribeSteamAchievementToastSetting,
} from "./decky-steam-achievement-toast-runtime";
import { previewDeckySteamAchievementToast } from "./decky-steam-achievement-toast";

export function DeckySteamAchievementToastSettings({ settings }: { readonly settings: AchievementCompanionSettings }): JSX.Element {
  const [changing, setChanging] = useState(false);
  const [failed, setFailed] = useState(false);
  const toast = useSyncExternalStore(subscribeSteamAchievementToastSetting, readSteamAchievementToastSetting);
  const sound = useSyncExternalStore(subscribeSteamAchievementToastSetting, readSteamAchievementSoundSetting);
  const activePreview = useRef<ToastNotification>();
  const sequence = useRef(0);
  const preferences = settings.steamAchievementToast;

  useEffect(() => () => {
    sequence.current++;
    activePreview.current?.dismiss();
  }, []);

  function save(changes: Partial<EmulatorToastPreferences>) {
    const current = readDeckySettings();
    return saveDeckySettings({ ...current, steamAchievementToast: { ...current.steamAchievementToast, ...changes } });
  }

  async function preview(completion: boolean) {
    const revision = ++sequence.current;
    activePreview.current?.dismiss();
    activePreview.current = undefined;
    const isCurrent = () => revision === sequence.current;
    try {
      const shown = await previewDeckySteamAchievementToast(completion, isCurrent);
      if (isCurrent()) activePreview.current = shown;
      else shown?.dismiss();
    } catch { /* Leave settings usable if the notification window is unavailable. */ }
  }

  const gate = toast === "unknown" ? t("steamToastSettingUnavailable") :
    toast === "enabled" ? t("steamToastTurnOffSteam") :
      sound === "disabled" ? undefined : t("steamToastTurnOffSteamSound");
  return <div data-ac-steam-achievement-toast-settings>
    <PanelSection>
      <ToggleField label={t("steamToastEnable")} description={t("steamToastScope")} checked={settings.steamAchievementToastsEnabled}
        indentLevel={NATIVE_QAM_FIELD_INDENT}
        disabled={changing} onChange={async enabled => {
          setChanging(true);
          setFailed(!await changeSteamToasts(enabled));
          setChanging(false);
        }} />
      {failed && <Field description={t("steamToastChangeFailed")} />}
      {!changing && settings.steamAchievementToastsEnabled && gate && <Field description={gate} />}
    </PanelSection>
    <PanelSection title={t("steamToastAppearance")}>
      <ToastDropdown native label="steamToastStyle" value={preferences.style ?? "default"}
        options={["default", ...EMULATOR_TOAST_CONSOLES]} labels={{ default: "steamToastStyleSteam", ...consoleLabels }}
        select={style => { void save({ style: style === "default" ? undefined : style }); }} />
      {!preferences.style && <ToggleField label={t("steamToastBackdrop")} description={t("steamToastBackdropHelp")} checked={settings.steamToastBackdrop}
        indentLevel={NATIVE_QAM_FIELD_INDENT}
        onChange={steamToastBackdrop => { void saveDeckySettings({ ...readDeckySettings(), steamToastBackdrop }); }} />}
      <ToastDropdown native label="emulatorToastPosition" value={preferences.position} options={EMULATOR_TOAST_POSITIONS}
        labels={{ default: "emulatorToastStyleDefault", "top-left": "emulatorToastTopLeft", "top-center": "emulatorToastTopCenter",
          "top-right": "emulatorToastTopRight", "bottom-left": "emulatorToastBottomLeft",
          "bottom-center": "emulatorToastBottomCenter", "bottom-right": "emulatorToastBottomRight" }}
        select={position => { void save({ position }); }} />
      <ToastDropdown native label="emulatorToastSize" value={preferences.size} options={EMULATOR_TOAST_SIZES}
        labels={{ small: "emulatorToastSmall", medium: "emulatorToastMedium", large: "emulatorToastLarge" }}
        select={size => { void save({ size }); }} />
    </PanelSection>
    <PanelSection title={t("steamToastSounds")}>
      <ConsoleToastSoundSettings native source="steam" preferences={preferences} save={save} />
    </PanelSection>
    <PanelSection title={t("steamToastPreview")}>
      <ButtonItem layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT} onClick={() => { void preview(false); }}>
        {t("steamToastPreviewUnlock")}
      </ButtonItem>
      <ButtonItem layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT} onClick={() => { void preview(true); }}>
        {t("emulatorToastPreviewCompletion")}
      </ButtonItem>
    </PanelSection>
  </div>;
}
