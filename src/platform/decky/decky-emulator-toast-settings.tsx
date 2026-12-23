import { ButtonItem, DropdownItem, ToggleField } from "@decky/ui";
import { Fragment, useRef, useState } from "react";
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
import { DeckyAppearanceSettingsRow } from "./decky-appearance-settings-row";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { pickDeckyToastAudio } from "./decky-toast-audio-picker";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { readDeckySettings, saveDeckySettings } from "./decky-settings";
import { nativeSteamText, type NativeSteamMessage } from "./native-localization";
import { emulatorToastDurationMs, emulatorToastGapMs } from "./providers/emulator-achievement-toast";
import { previewSteamAchievementToast } from "./providers/emulator-toast-presentation";
import { showEmulatorConsoleToast } from "./providers/emulator-toast-styles";
import { previewRpcs3TrophyToast } from "./providers/rpcs3/trophy-toast";
import { previewPcsx2AchievementToast } from "./providers/pcsx2/achievement-toast";
import { previewShadPs4TrophyToast } from "./providers/shadps4/trophy-toast";
import { previewXeniaAchievementToast } from "./providers/xenia/achievement-toast";

const previewConsoleToast = {
  xenia: previewXeniaAchievementToast, rpcs3: previewRpcs3TrophyToast, shadps4: previewShadPs4TrophyToast,
  pcsx2: previewPcsx2AchievementToast,
};
export const consoleLabels = {
  xenia: "emulatorToastXbox360", rpcs3: "emulatorToastPs3", shadps4: "emulatorToastPs4", pcsx2: "emulatorToastPs2",
} as const;
export function ToastDropdown<T extends string>({ native, label, hint, value, options, labels, select }: {
  readonly native: boolean;
  readonly label: NativeSteamMessage;
  readonly hint?: string;
  readonly value: T;
  readonly options: readonly T[];
  readonly labels: Readonly<Record<T, NativeSteamMessage>>;
  readonly select: (value: T) => void;
}): JSX.Element {
  const openGuardedMenu = useDeckyCompactDropdownPopupGuard();
  const text = nativeSteamText(label);
  const descriptions: Partial<Record<NativeSteamMessage, NativeSteamMessage>> = {
    steamToastStyle: "steamToastStyleHelp",
    emulatorToastConsole: "toastConsoleHelp",
    emulatorToastUseAnotherConsole: "toastConsoleStyleHelp",
    emulatorToastPosition: "toastPositionHelp",
    emulatorToastSize: "toastSizeHelp",
    emulatorToastSound: "toastSoundHelp",
    emulatorToastCompletionSound: "toastCompletionHelp",
  };
  const help = descriptions[label];
  const description = hint ?? (help && nativeSteamText(help));
  return <DeckyAppearanceSettingsRow native={native} wideControl hint={native ? undefined : description}>
    <DropdownItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT, description } : {})}
      renderButtonValue={value => <span className="ac-appearance-value"
        data-ac-toast-dropdown-value style={{ whiteSpace: "normal", overflowWrap: "normal", wordBreak: "normal", minWidth: 0 }}>
        {value}</span>}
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

export function ConsoleToastSoundSettings({ native, source, preferences, save }: {
  readonly native: boolean;
  readonly source: EmulatorToastConsole | "steam";
  readonly preferences: EmulatorToastPreferences;
  readonly save: (changes: Partial<EmulatorToastPreferences>) => Promise<boolean>;
}): JSX.Element {
  const [choosing, setChoosing] = useState(false);
  const [audioError, setAudioError] = useState<"unlock" | "completion">();
  const inFlight = useRef(false);
  async function chooseAudio(kind: "unlock" | "completion"): Promise<void> {
    if (inFlight.current) return;
    inFlight.current = true;
    setChoosing(true);
    setAudioError(undefined);
    const releasePopup = beginDeckyCompactPopup();
    try {
      const path = await pickDeckyToastAudio();
      if (!path) return;
      const completion = kind === "completion";
      const name = await callDeckyBackendMethod<string | null>("set_emulator_toast_sound", path, source, ...(completion ? [true] : []));
      if (!name || !await save(completion ? { completionSound: "custom", completionSoundName: name }
        : { sound: "custom", customSoundName: name })) setAudioError(kind);
    } catch {
      setAudioError(kind);
    } finally {
      releasePopup();
      inFlight.current = false;
      setChoosing(false);
    }
  }


  return <>
      {(["unlock", "completion"] as const).map(kind => {
        const completion = kind === "completion";
        const sound = completion ? preferences.completionSound ?? "default" : preferences.sound;
        const filename = completion ? preferences.completionSoundName : preferences.customSoundName;
        return <Fragment key={kind}>
          <ToastDropdown native={native} label={completion ? "emulatorToastCompletionSound" : "emulatorToastSound"}
            value={sound} options={EMULATOR_TOAST_SOUNDS}
            labels={{
              default: completion ? "emulatorToastCompletionChime" : source === "steam" ? "steamToastGlassChime" : "emulatorToastStyleDefault",
              chime: source === "steam" ? "steamToastSoftChime" : "emulatorToastBuiltInChime",
              custom: "emulatorToastCustomAudio", silent: "emulatorToastSilent",
            }}
            select={selected => {
              setAudioError(undefined);
              void save(completion ? { completionSound: selected } : { sound: selected });
            }} />
          {sound === "custom" && <div data-ac-qam-settings-actions><ButtonItem
            {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
            layout="below" disabled={choosing}
            description={<><span>{nativeSteamText("emulatorToastAudioHelp")}</span>
              {filename && <div>{filename}</div>}
              {audioError === kind && <div role="alert">{nativeSteamText("emulatorToastAudioFailed")}</div>}
            </>}
            onClick={() => { void chooseAudio(kind); }}>
            {nativeSteamText(completion ? "emulatorToastChooseCompletionAudio" : "emulatorToastChooseAudio")}
          </ButtonItem></div>}
        </Fragment>;
      })}

  </>;
}

const modeHints = {
  off: "emulatorToastOffHelp", ac: "emulatorToastAcHelp", steam: "emulatorToastSteamHelp",
} as const;

export function DeckyEmulatorToastSettings({ settings, native }: {
  readonly settings: AchievementCompanionSettings;
  readonly native: boolean;
}): JSX.Element {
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

  async function preview(completion = false): Promise<void> {
    if (performance.now() < nextPreviewAt.current) return;
    nextPreviewAt.current = Infinity;
    setPreviewError(false);
    try {
      if (completion) {
        const trophy = console === "rpcs3" || console === "shadps4";
        await showEmulatorConsoleToast(console, {
          title: nativeSteamText(trophy ? "emulatorToastSampleTrophy" : "emulatorToastSampleAchievement"),
          ...(trophy ? { grade: "platinum" } : { completed: true }),
        }, () => true, "ac");
      } else {
        const show = settings.emulatorToastMode === "steam" ? previewSteamAchievementToast : previewConsoleToast[console];
        await show();
      }
      nextPreviewAt.current = performance.now() + emulatorToastDurationMs + emulatorToastGapMs;
    } catch {
      setPreviewError(true);
      nextPreviewAt.current = 0;
    }
  }

  return <div data-ac-emulator-toast-settings>
    <ToastDropdown native={native} label="emulatorToastMode" hint={nativeSteamText(modeHints[settings.emulatorToastMode])}
      value={settings.emulatorToastMode} options={EMULATOR_TOAST_MODES}
      labels={{ off: "emulatorToastOff", ac: "emulatorToastAc", steam: "emulatorToastSteam" }}
      select={emulatorToastMode => { void saveDeckySettings({ ...readDeckySettings(), emulatorToastMode }); }} />
    {settings.emulatorToastMode === "ac" && <>
      <ToastDropdown native={native} label="emulatorToastConsole"
        value={console} options={EMULATOR_TOAST_CONSOLES}
        labels={consoleLabels}
        select={setConsole} />
      <ToastDropdown<"default" | EmulatorToastConsole> native={native} label="emulatorToastUseAnotherConsole"
        value={preferences.style === console ? "default" : preferences.style ?? "default"}
        options={["default", ...EMULATOR_TOAST_CONSOLES.filter(option => option !== console)]}
        labels={{ default: "emulatorToastStyleDefault", ...consoleLabels }}
        select={style => { void saveConsolePreferences({ style: style === "default" ? undefined : style }); }} />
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
      {console === "shadps4" && <DeckyAppearanceSettingsRow native={native} hint={native ? undefined : nativeSteamText("emulatorToastMuteShadPs4Help")}>
        <ToggleField
          {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
          label={nativeSteamText("emulatorToastMuteShadPs4")}
          {...(native ? { description: nativeSteamText("emulatorToastMuteShadPs4Help") } : {})}
          checked={settings.allowShadPs4NotificationMute}
          onChange={allowShadPs4NotificationMute => {
            void saveDeckySettings({ ...readDeckySettings(), allowShadPs4NotificationMute });
          }}
        />
      </DeckyAppearanceSettingsRow>}
      <ConsoleToastSoundSettings key={console} native={native} source={console} preferences={preferences} save={saveConsolePreferences} />
    </>}
    {settings.emulatorToastMode !== "off" && <div data-ac-qam-settings-actions><ButtonItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
      layout="below"
      {...(previewError ? { description: <span role="alert">{nativeSteamText("emulatorToastPreviewFailed")}</span> } : {})}
      onClick={() => { void preview(); }}>
      {nativeSteamText("emulatorToastPreviewButton")}
    </ButtonItem></div>}
    {settings.emulatorToastMode === "ac" && <div data-ac-qam-settings-actions><ButtonItem
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
      layout="below" onClick={() => { void preview(true); }}>
      {nativeSteamText("emulatorToastPreviewCompletion")}
    </ButtonItem></div>}
  </div>;
}
