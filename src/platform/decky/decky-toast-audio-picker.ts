import { openFilePicker, type FileSelectionType } from "@decky/api";
import { findSP } from "@decky/ui";
import { retainDeckyDocumentStyles } from "./decky-document-styles";
import { getDeckySteamModalFrameLayout } from "./decky-standard-modal";

// Decky declares FILE as an ambient const enum with no runtime export.
const selectSingleFile: FileSelectionType = 0;
const pickerBody = ".DialogBody.deckyFilePicker";
const pickerPath = `> .DialogContent_InnerWidth > [role="dialog"] > ${pickerBody}`;
const pickerFrame = `.DialogContent:has(${pickerPath})`;
// Decky gives the scrolling list a 60vh inline height before adding its controls.
const pickerList = '[style*="60vh"]';
const pickerLayout = `${getDeckySteamModalFrameLayout(pickerPath)}
  ${pickerFrame} {
    width: min(780px, calc(100% - 32px));
    min-width: 0;
  }
  ${pickerFrame} ${pickerBody} {
    display: flex;
    flex-direction: column;
    flex: 1 1 0%;
    min-width: 0;
    overflow-y: auto;
  }
  ${pickerFrame} ${pickerBody} > :has(> ${pickerList}) {
    display: flex;
    flex-direction: column;
    flex: 1 1 0%;
    min-height: 48px;
  }
  ${pickerFrame} ${pickerBody} > :not(:has(> ${pickerList})) {
    flex-shrink: 0;
  }
  ${pickerFrame} ${pickerBody} ${pickerList} {
    flex: 1 1 0%;
    height: auto !important;
    min-height: 0;
    overflow-y: auto !important;
    overflow-x: hidden !important;
  }
`;

const romPickerLayout = pickerLayout + `
  ${pickerFrame} ${pickerBody} ${pickerList} {
    padding: 3px 4px;
    scroll-padding-block: 4px;
    box-sizing: border-box;
  }
  ${pickerFrame} ${pickerBody} ${pickerList} > button.DialogButton {
    flex: none;
    border-radius: 6px !important;
    padding: 7px 12px !important;
    scroll-margin-block: 3px;
  }
  ${pickerFrame} ${pickerBody} ${pickerList} > button.DialogButton:is(.gpfocus,:focus-visible) {
    background: #204760 !important;
    color: #fff !important;
    box-shadow: inset 0 0 0 2px #c7f3ff !important;
    transform: none !important;
  }
  ${pickerFrame} ${pickerBody} ${pickerList} > button.DialogButton > div:last-child {
    opacity: .88 !important;
    font-size: 13px !important;
    margin-top: 3px !important;
  }
`;

export async function pickMilestonePath(restore: boolean, start = "/home"): Promise<string | undefined> {
  return pickDeckyPath(restore, start, "milestone-picker");
}

export function pickDeckyFolder(start = "/home"): Promise<string | undefined> {
  return pickDeckyPath(false, start, "ac-folder-picker");
}

async function pickDeckyPath(restore: boolean, start: string, styleKey: string) {
  const release = retainDeckyDocumentStyles(findSP()?.document ?? document, styleKey, pickerLayout);
  try {
    const folder: FileSelectionType = 1;
    return (await openFilePicker(restore ? selectSingleFile : folder, start, restore, true, undefined,
      restore ? ["json"] : undefined, false, false).catch(() => undefined))?.path;
  } finally { release(); }
}

export async function pickDeckySingleFile(start: string, extensions: readonly string[], rom = false): Promise<string | undefined> {
  // Decky opens its file picker in the main Steam overlay, like our settings dialog.
  const releaseStyles = retainDeckyDocumentStyles(findSP()?.document ?? document, "ac-single-file-picker", rom ? romPickerLayout : pickerLayout);
  try {
    const file = await openFilePicker(
      selectSingleFile, start, true, true, undefined, [...extensions], false, false,
    ).catch(() => undefined);
    return file?.path;
  } finally {
    releaseStyles();
  }
}

export function pickDeckyToastAudio(): Promise<string | undefined> {
  return pickDeckySingleFile("/home", ["mp3", "wav", "ogg"]);
}
