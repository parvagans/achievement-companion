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

export async function pickMilestonePath(restore: boolean, start = "/home"): Promise<string | undefined> {
  const release = retainDeckyDocumentStyles(findSP()?.document ?? document, "milestone-picker", pickerLayout);
  try {
    const folder: FileSelectionType = 1;
    return (await openFilePicker(restore ? selectSingleFile : folder, start, restore, true, undefined,
      restore ? ["json"] : undefined, false, false).catch(() => undefined))?.path;
  } finally { release(); }
}

export async function pickDeckyToastAudio(): Promise<string | undefined> {
  // Decky opens its file picker in the main Steam overlay, like our settings dialog.
  const releaseStyles = retainDeckyDocumentStyles(findSP()?.document ?? document, "toast-audio-picker", pickerLayout);
  try {
    const file = await openFilePicker(
      selectSingleFile, "/home", true, true, undefined, ["mp3", "wav", "ogg"], false, false,
    ).catch(() => undefined);
    return file?.path;
  } finally {
    releaseStyles();
  }
}
