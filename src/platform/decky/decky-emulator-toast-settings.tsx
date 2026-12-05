import { openFilePicker, type FileSelectionType } from "@decky/api";
import { ButtonItem, DropdownItem } from "@decky/ui";
import { useRef, useState } from "react";
import {
  EMULATOR_TOAST_CONSOLES,
  EMULATOR_TOAST_MODES,
  EMULATOR_TOAST_POSITIONS,
  EMULATOR_TOAST_SIZES,
  EMULATOR_TOAST_SOUNDS,
  type AchievementCompanionSettings,
  type EmulatorToastConsole,
  type EmulatorToastPreferences,
} from "@core/settings";
import { DeckyAppearanceSettingsRow, renderAppearanceDropdownValue } from "./decky-appearance-settings-row";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { readDeckySettings, saveDeckySettings } from "./decky-settings";
import { nativeSteamText, type NativeSteamMessage } from "./native-localization";
import { emulatorToastDurationMs, emulatorToastGapMs } from "./providers/emulator-achievement-toast";
import { previewSteamAchievementToast } from "./providers/emulator-toast-presentation";
import { previewRpcs3TrophyToast } from "./providers/rpcs3/trophy-toast";
import { previewXeniaAchievementToast } from "./providers/xenia/achievement-toast";

// Decky declares FILE as an ambient const enum, which cannot be imported at runtime.
const selectSingleFile: FileSelectionType = 0;
const previewConsoleToast = { xenia: previewXeniaAchievementToast, rpcs3: previewRpcs3TrophyToast };

function ToastDropdown<T extends string>({ native, label, description, value, options, labels, select }: {
  readonly native: boolean;
  readonly label: NativeSteamMessage;
  readonly description?: NativeSteamMessage;
  readonly value: T;
  readonly options: readonly T[];
  readonly labels: Readonly<Record<T, NativeSteamMessage>>;
  readonly select: (value: T) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  const text = nativeSteamText(label);
  return <DeckyAppearanceSettingsRow native={native}>
    <DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      {...(description ? { description: nativeSteamText(description) } : {})}
      layout="inline"
      bottomSeparator={native ? "standard" : "none"}
      childrenContainerWidth="max"
      label={text}
      selectedOption={value}
      menuLabel={text}
      onMenuWillOpen={openGuardedMenu}
      rgOptions={options.map(data => ({ data, label: nativeSteamText(labels[data]) }))}
      onChange={({ data }) => {
        const selected = options.find(option => option === data);
        if (selected !== undefined && selected !== value) select(selected);
      }}
    />
  </DeckyAppearanceSettingsRow>;
}

export function DeckyEmulatorToastSettings({ settings, native = false }: {
  readonly settings: AchievementCompanionSettings;
  readonly native?: boolean;
}): JSX.Element {
  const [choosing, setChoosing] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [console, setConsole] = useState<EmulatorToastConsole>("xenia");
  const [previewError, setPreviewError] = useState(false);
  const nextPreviewAt = useRef(0);
  const preferences = settings.emulatorToastByConsole[console];

  function saveConsolePreferences(changes: Partial<EmulatorToastPreferences>): Promise<boolean> {
    const current = readDeckySettings();
    return saveDeckySettings({
      ...current,
      emulatorToastByConsole: {
        ...current.emulatorToastByConsole,
        [console]: { ...current.emulatorToastByConsole[console], ...changes },
      },
    });
  }

  async function preview(): Promise<void> {
    if (performance.now() < nextPreviewAt.current) return;
    nextPreviewAt.current = Infinity;
    setPreviewError(false);
    try {
      const show = settings.emulatorToastMode === "steam" ? previewSteamAchievementToast : previewConsoleToast[console];
      await show();
      nextPreviewAt.current = performance.now() + emulatorToastDurationMs + emulatorToastGapMs;
    } catch {
      setPreviewError(true);
      nextPreviewAt.current = 0;
    }
  }

  async function chooseAudio(): Promise<void> {
    if (choosing) return;
    setChoosing(true);
    setAudioError(false);
    const releasePopup = beginDeckyCompactPopup();
    try {
      const file = await openFilePicker(
        selectSingleFile, "/home", true, true, undefined, ["mp3", "wav", "ogg"], false, false,
      ).catch(() => undefined);
      if (!file?.path) return;
      const name = await callDeckyBackendMethod<string | null>("set_emulator_toast_sound", file.path, console);
      if (!name || !await saveConsolePreferences({ sound: "custom", customSoundName: name })) setAudioError(true);
    } catch {
      setAudioError(true);
    } finally {
      releasePopup();
      setChoosing(false);
    }
  }

  return <div data-ac-emulator-toast-settings>
    <ToastDropdown native={native} label="emulatorToastMode" description="emulatorToastHelp"
      value={settings.emulatorToastMode} options={EMULATOR_TOAST_MODES}
      labels={{ off: "emulatorToastOff", ac: "emulatorToastAc", steam: "emulatorToastSteam" }}
      select={emulatorToastMode => { void saveDeckySettings({ ...readDeckySettings(), emulatorToastMode }); }} />
    {settings.emulatorToastMode === "ac" && <>
      <ToastDropdown native={native} label="emulatorToastConsole"
        value={console} options={EMULATOR_TOAST_CONSOLES}
        labels={{ xenia: "emulatorToastXbox360", rpcs3: "emulatorToastPs3" }}
        select={selected => { setAudioError(false); setConsole(selected); }} />
      <ToastDropdown native={native} label="emulatorToastSound"
        value={preferences.sound} options={EMULATOR_TOAST_SOUNDS}
        labels={{
          default: "emulatorToastStyleDefault", chime: "emulatorToastBuiltInChime",
          custom: "emulatorToastCustomAudio", silent: "emulatorToastSilent",
        }}
        select={sound => {
          setAudioError(false);
          void saveConsolePreferences({ sound });
        }} />
      {preferences.sound === "custom" && <ButtonItem
          {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
          layout="below" disabled={choosing}
          description={<><span>{nativeSteamText("emulatorToastAudioHelp")}</span>
            {preferences.customSoundName && <div>{preferences.customSoundName}</div>}
            {audioError && <div role="alert">{nativeSteamText("emulatorToastAudioFailed")}</div>}
          </>}
          onClick={() => { void chooseAudio(); }}>
          {nativeSteamText("emulatorToastChooseAudio")}
      </ButtonItem>}
      <ToastDropdown native={native} label="emulatorToastPosition"
        value={preferences.position} options={EMULATOR_TOAST_POSITIONS}
        labels={{
          default: "emulatorToastStyleDefault",
          "top-left": "emulatorToastTopLeft", "top-center": "emulatorToastTopCenter",
          "top-right": "emulatorToastTopRight", "bottom-left": "emulatorToastBottomLeft",
          "bottom-center": "emulatorToastBottomCenter", "bottom-right": "emulatorToastBottomRight",
        }}
        select={position => { void saveConsolePreferences({ position }); }} />
      <ToastDropdown native={native} label="emulatorToastSize"
        value={preferences.size} options={EMULATOR_TOAST_SIZES}
        labels={{ small: "emulatorToastSmall", medium: "emulatorToastMedium", large: "emulatorToastLarge" }}
        select={size => { void saveConsolePreferences({ size }); }} />
    </>}
    {settings.emulatorToastMode !== "off" && <ButtonItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
      layout="below"
      {...(previewError ? { description: <span role="alert">{nativeSteamText("emulatorToastPreviewFailed")}</span> } : {})}
      onClick={() => { void preview(); }}>
      {nativeSteamText("emulatorToastPreviewButton")}
    </ButtonItem>}
  </div>;
}
