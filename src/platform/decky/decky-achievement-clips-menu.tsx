import { openFilePicker, type FileSelectionType } from "@decky/api";
import { ButtonItem, DialogButton, DropdownItem, Focusable, Navigation } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import {
  ACHIEVEMENT_CLIP_AFTER_SECONDS, ACHIEVEMENT_CLIP_BEFORE_SECONDS, ACHIEVEMENT_CLIP_MODES, ACHIEVEMENT_CLIP_STORAGE_MB,
  type AchievementClipPreferences,
} from "@core/settings";
import { DeckyAchievementClipPlayer } from "./decky-achievement-clip-player";
import {
  deleteAchievementClip, exportAchievementClip, listAchievementClips, readAchievementClipStatus, readAchievementClipViewer,
  type AchievementClip,
} from "./decky-achievement-clips";
import { DeckyAppearanceSettingsDisclosure, DeckyAppearanceSettingsRow, renderAppearanceDropdownValue } from "./decky-appearance-settings-row";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { DeckyNativeProviderMenuButton, NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { DeckyQamProviderMenuRow } from "./decky-qam-provider-menu-row";
import { readDeckyAchievementClipSettingsExpanded, writeDeckyAchievementClipSettingsExpanded } from "./decky-provider-menu-session-state";
import { readDeckySettings, saveDeckySettings } from "./decky-settings";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { steamBackgroundRecordingIsOff } from "./decky-steam-recording";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

const storageLabel = (mb: number): string => mb < 1024
  ? `${formatNativeSteamNumber(mb)} MiB` : `${formatNativeSteamNumber(mb / 1024)} GiB`;
const secondsLabel = (seconds: number): string => t("clipsSeconds", { count: formatNativeSteamNumber(seconds) });
const selectFolder: FileSelectionType = 1;
const clipDialogWidth = "min(48rem, 76vw, calc(100vh + 4rem))";

function openSteamRecordingSettings(): void {
  Navigation.Navigate("/settings/gamerecording");
  Navigation.CloseSideMenus();
}

async function pickClipExportDirectory(document: Document): Promise<string | undefined> {
  const style = document.createElement("style");
  // Decky opens its picker in a sibling Steam modal. Its list reserves 60vh
  // before the path controls and confirmation footer are added.
  style.textContent = `
    .deckyFilePicker.deckyFilePicker {
      box-sizing: border-box;
      width: ${clipDialogWidth};
      max-width: 100%;
      max-height: calc(100vh - 8rem);
      overflow-y: auto;
    }
    .deckyFilePicker [style*="60vh"] {
      height: clamp(5rem, calc(100vh - 17rem), 60vh) !important;
    }
  `;
  document.head.append(style);
  try {
    return (await openFilePicker(selectFolder, "/home", false, true).catch(() => undefined))?.path;
  } finally {
    style.remove();
  }
}

function FilmIcon(): JSX.Element {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M7 4v16m10-16v16M3 9h4m-4 6h4m10-6h4m-4 6h4" />
  </svg>;
}

function ClipPreference<T extends string | number>({ native, label, value, options, optionLabel, onChange, hint }: {
  readonly native: boolean;
  readonly label: NativeSteamMessage;
  readonly value: T;
  readonly options: readonly T[];
  readonly optionLabel: (option: T) => string;
  readonly onChange: (value: T) => void;
  readonly hint?: string;
}): JSX.Element {
  const guard = useDeckyCompactDropdownPopupGuard();
  return <DeckyAppearanceSettingsRow native={native} hint={hint} wideControl={!native}>
    <DropdownItem label={t(label)} menuLabel={t(label)} layout="inline" childrenContainerWidth="max"
      {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : { renderButtonValue: renderAppearanceDropdownValue })}
      bottomSeparator={native ? "standard" : "none"} onMenuWillOpen={guard}
      selectedOption={value} rgOptions={options.map(data => ({ data, label: optionLabel(data) }))}
      onChange={({ data }) => {
        const selected = options.find(option => option === data);
        if (selected !== undefined && selected !== value) onChange(selected);
      }} />
  </DeckyAppearanceSettingsRow>;
}

export function DeckyAchievementClipSettings({ preferences, native = false }: {
  readonly preferences: AchievementClipPreferences;
  readonly native?: boolean;
}): JSX.Element {
  const modeLabels = { off: "emulatorToastOff", all: "clipsAll", completion: "clipsCompletion" } as const;
  function change<K extends keyof AchievementClipPreferences>(key: K, value: AchievementClipPreferences[K]): void {
    const settings = readDeckySettings();
    void saveDeckySettings({ ...settings, achievementClips: { ...settings.achievementClips, [key]: value } });
  }
  return <DeckyAppearanceSettingsDisclosure label={t("clipsSettings")} native={native}
    {...(!native ? { renderDisclosure: (expanded: boolean, toggle: () => void) => <DeckyQamProviderMenuRow
      label={t("qamSettings")} ariaLabel={t("clipsSettings")} expanded={expanded} onSelect={toggle}
      icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
        strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 17h16" /><circle cx="9" cy="7" r="2" /><circle cx="15" cy="17" r="2" /></svg>}
    /> } : {})}
    readExpanded={readDeckyAchievementClipSettingsExpanded} writeExpanded={writeDeckyAchievementClipSettingsExpanded}>
    <ClipPreference native={native} label="clipsMode" value={preferences.mode} options={ACHIEVEMENT_CLIP_MODES}
      hint={t("clipsHelp")} optionLabel={value => t(modeLabels[value])} onChange={value => change("mode", value)} />
    {preferences.mode !== "off" && <>
      <ClipPreference native={native} label="clipsBefore" value={preferences.beforeSeconds} options={ACHIEVEMENT_CLIP_BEFORE_SECONDS}
        optionLabel={secondsLabel} onChange={value => change("beforeSeconds", value)} />
      <ClipPreference native={native} label="clipsAfter" value={preferences.afterSeconds} options={ACHIEVEMENT_CLIP_AFTER_SECONDS}
        optionLabel={secondsLabel} onChange={value => change("afterSeconds", value)} />
      <ClipPreference native={native} label="clipsLimit" value={preferences.storageMb} options={ACHIEVEMENT_CLIP_STORAGE_MB}
        optionLabel={storageLabel} onChange={value => change("storageMb", value)} />
      <div data-ac-qam-settings-actions><ButtonItem
        {...(native ? { indentLevel: NATIVE_QAM_FIELD_INDENT } : {})}
        layout="below" onClick={openSteamRecordingSettings}
        {...(steamBackgroundRecordingIsOff() ? { description: <span role="status">{t("clipsRecordingOff")}</span> } : {})}>
        {t("clipsOpenRecording")}
      </ButtonItem></div>
    </>}
  </DeckyAppearanceSettingsDisclosure>;
}

const statusMessage = {
  "no-recording": "clipsNoRecording", full: "clipsStorageFull", failed: "clipsSaveFailed",
} as const;

function Gallery({ close, back }: {
  readonly close: () => void;
  readonly back: MutableRefObject<(() => boolean) | undefined>;
}): JSX.Element {
  const [viewer] = useState(readAchievementClipViewer);
  const [clips, setClips] = useState<readonly AchievementClip[]>();
  const [unavailable, setUnavailable] = useState(false);
  const [selected, setSelected] = useState<AchievementClip>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [operation, setOperation] = useState<"delete" | "export">();
  const [message, setMessage] = useState<NativeSteamMessage>();
  const [refresh, setRefresh] = useState(0);
  const tiles = useRef(new Map<string, HTMLDivElement>());
  const lastTile = useRef<string>();
  const shouldRestore = useRef(false);
  const enteredGallery = useRef(false);
  const cancelDeleteButton = useRef<HTMLDivElement>(null);
  const gallery = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const rows = viewer === undefined ? undefined : await listAchievementClips(viewer);
        if (active) {
          setClips(rows);
          setUnavailable(rows === undefined);
        }
      } catch {
        if (active) setUnavailable(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [viewer, refresh]);

  function returnToGallery(): boolean {
    if (selected === undefined) return false;
    if (confirmingDelete) {
      setConfirmingDelete(false);
      setMessage(undefined);
      return true;
    }
    shouldRestore.current = true;
    setSelected(undefined);
    setMessage(undefined);
    return true;
  }
  useLayoutEffect(() => {
    back.current = returnToGallery;
    return () => { back.current = undefined; };
  }, [selected, confirmingDelete]);
  useLayoutEffect(() => {
    if (confirmingDelete) return requestDeckySteamGamepadFocusAfterMount(cancelDeleteButton.current);
  }, [confirmingDelete]);
  useLayoutEffect(() => {
    if (selected !== undefined || !clips?.length || (enteredGallery.current && !shouldRestore.current)) return;
    enteredGallery.current = true;
    shouldRestore.current = false;
    const previousTile = lastTile.current ? tiles.current.get(lastTile.current) : undefined;
    return requestDeckySteamGamepadFocusAfterMount(previousTile ?? tiles.current.values().next().value);
  }, [selected, clips]);

  async function exportMp4(clip: AchievementClip): Promise<void> {
    const ownerDocument = gallery.current?.ownerDocument;
    if (viewer === undefined || operation !== undefined || ownerDocument === undefined) return;
    setOperation("export");
    setMessage(undefined);
    const releasePopup = beginDeckyCompactPopup();
    try {
      const directory = await pickClipExportDirectory(ownerDocument);
      if (directory) {
        setMessage(await exportAchievementClip(viewer, clip.id, directory) ? "clipsExportDone" : "clipsActionFailed");
      }
    } catch { setMessage("clipsActionFailed"); }
    finally { releasePopup(); setOperation(undefined); }
  }

  async function deleteSelectedClip(clip: AchievementClip): Promise<void> {
    if (viewer === undefined || operation !== undefined) return;
    setOperation("delete");
    setMessage(undefined);
    try {
      if (!await deleteAchievementClip(viewer, clip.id)) { setMessage("clipsActionFailed"); return; }
      shouldRestore.current = true;
      setClips(rows => rows?.filter(row => row.id !== clip.id));
      setConfirmingDelete(false);
      setSelected(undefined);
      setRefresh(value => value + 1);
    } catch { setMessage("clipsActionFailed"); }
    finally { setOperation(undefined); }
  }

  const used = (clips ?? []).reduce((bytes, clip) => bytes + clip.bytes, 0) / 1_048_576;
  const status = viewer === undefined ? undefined : readAchievementClipStatus(viewer);
  const steamRecordingOff = readDeckySettings().achievementClips.mode !== "off" && steamBackgroundRecordingIsOff();
  return <div ref={gallery} data-ac-clip-gallery style={{ width: clipDialogWidth, maxWidth: "100%" }}>
    <div hidden={selected !== undefined}>
      {steamRecordingOff && <p role="status">{t("clipsRecordingOff")}</p>}
      {status && !(steamRecordingOff && status === "no-recording") && <p role="status">{t(statusMessage[status])}</p>}
      {(steamRecordingOff || status === "no-recording") && <DialogButton focusable
        onClick={() => { close(); openSteamRecordingSettings(); }}>{t("clipsOpenRecording")}</DialogButton>}
      {unavailable ? <p>{t("clipsUnavailable")}</p> : clips === undefined ? <p>{t("clipsLoading")}</p>
        : clips.length === 0 ? <p>{t("clipsEmpty")}</p> : <>
          <div style={{ marginBottom: 8, fontSize: ".85em" }}>{t("clipsUsed", {
            used: `${formatNativeSteamNumber(Math.ceil(used))} MiB`, limit: storageLabel(readDeckySettings().achievementClips.storageMb),
          })}</div>
          <Focusable flow-children="grid" style={{ maxHeight: "47vh", overflowY: "auto", padding: 4, display: "grid",
            gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {clips.map((clip, index) => <DialogButton key={clip.id} focusable preferredFocus={index === 0}
              ref={element => { if (element) tiles.current.set(clip.id, element); else tiles.current.delete(clip.id); }}
              onOKActionDescription={t("clipsPlay")} onClick={() => { lastTile.current = clip.id; setSelected(clip); }}
              style={{ display: "block", minWidth: 0, textAlign: "start", whiteSpace: "normal", padding: 6 }}>
              <div style={{ aspectRatio: "16 / 9", width: "100%", overflow: "hidden", background: "#111827", display: "grid", placeItems: "center" }}>
                {clip.thumbnail ? <img alt="" src={clip.thumbnail} loading="lazy"
                  style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <FilmIcon />}
              </div>
              <div style={{ marginTop: 4, fontWeight: 600, overflowWrap: "anywhere" }}>{clip.title}</div>
              <div style={{ fontSize: ".8em", opacity: .8, overflowWrap: "anywhere" }}>{clip.game}</div>
              <div style={{ fontSize: ".8em", opacity: .8 }}>{formatNativeSteamNumber(clip.gamerscore)} G
                {" · "}{secondsLabel(Math.round(clip.durationMs / 1_000))}</div>
            </DialogButton>)}
          </Focusable>
        </>}
    </div>
    {selected && <>
      <div style={{ marginBottom: 4, fontWeight: 600, overflowWrap: "anywhere" }}>{selected.title}</div>
      {confirmingDelete ? <Focusable flow-children="column" data-ac-clip-delete-confirmation>
        <p>{t("clipsDeleteQuestion")}</p>
        <DialogButton ref={cancelDeleteButton} preferredFocus focusable onClick={returnToGallery}>{t("qamCancel")}</DialogButton>
        <DialogButton focusable disabled={operation !== undefined}
          onClick={() => { void deleteSelectedClip(selected); }}>{t("clipsDelete")}</DialogButton>
      </Focusable> : <DeckyAchievementClipPlayer clip={selected} close={close} back={returnToGallery} actions={<>
        <DialogButton focusable disabled={operation !== undefined} onClick={() => { void exportMp4(selected); }}>{t("clipsExport")}</DialogButton>
        <DialogButton focusable disabled={operation !== undefined} onClick={() => { setMessage(undefined); setConfirmingDelete(true); }}>
          {t("clipsDelete")}
        </DialogButton>
      </>} />}
      {message && <div role="status">{t(message)}</div>}
    </>}
  </div>;
}

export function DeckyAchievementClipsButton({ native = false }: { readonly native?: boolean }): JSX.Element {
  const launcher = useRef<HTMLElement | null>(null);
  function open(origin: HTMLElement): void {
    const back: MutableRefObject<(() => boolean) | undefined> = { current: undefined };
    openDeckyStandardModal({
      title: t("clipsTitle"), closeLabel: t("close"), viewportSafe: true, preserveCompactSession: true,
      onBack: () => back.current?.() ?? false,
      onClose: () => { requestDeckySteamGamepadFocusAfterMount(origin); },
      renderContent: close => <Gallery close={close} back={back} />,
    });
  }
  return native ? <DeckyNativeProviderMenuButton label={t("clipsTitle")} icon={<FilmIcon />} onSelect={open} />
    : <DeckyQamProviderMenuRow label={t("clipsOpenLibrary")} icon={<FilmIcon />}
      elementRef={element => { launcher.current = element; }} onSelect={() => { if (launcher.current) open(launcher.current); }} />;
}
