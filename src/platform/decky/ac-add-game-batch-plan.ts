import { checkRomMatch, createRomShortcut, prepareRom, type Preview, type RaCheck, type SystemChoice } from "./ac-add-game-shortcuts";
import { nativeSteamText as t } from "./native-localization";

type FileEntry = { file: string };
export type BatchEntry = FileEntry & (
  | { state: "ready"; preview: Preview; check: RaCheck; coreId: string }
  | { state: "choose"; systems: SystemChoice[] }
  | { state: "skipped"; reason: string }
  | { state: "added"; title: string; id: number }
);

// A second review rechecks the launcher and file without replacing the user's
// system or core. A missing core must never silently select another emulator.
export async function reviewRom(file: string, folder: string, viewer: string, previous?: BatchEntry): Promise<BatchEntry> {
  if (previous?.state !== "ready" || previous.file !== file) return inspectRom(file, folder, viewer);
  const next = await inspectRom(file, folder, viewer, previous.preview.prepared.system);
  if (next.state !== "ready") return next;
  if (!next.preview.prepared.cores.some(core => core.id === previous.coreId)) {
    return { file, state: "skipped", reason: t("acAddGameCoreMissing") + " " + next.preview.prepared.systemName };
  }
  return { ...next, coreId: previous.coreId };
}

export async function inspectRom(file: string, folder: string, viewer: string, system?: string): Promise<BatchEntry> {
  const plan = await prepareRom(folder.replace(/\/+$/u, "") + "/" + file, viewer, true, system);
  switch (plan.status) {
    case "ready": {
      const { check, title } = await checkRomMatch(plan);
      return { file, state: "ready", preview: { prepared: plan, title: title ?? plan.name }, coreId: plan.cores[0]!.id, check };
    }
    case "choose-system": return { file, state: "choose", systems: plan.systems };
    case "duplicate": return { file, state: "skipped", reason: t("acAddGameDuplicate") };
    case "emulator-unavailable": return { file, state: "skipped", reason: plan.systemName
      ? t("acAddGameCoreMissing") + " " + plan.systemName : t("acAddGameEmulator") };
    default: return { file, state: "skipped", reason: t("acAddGameFile") };
  }
}

export async function importRom(row: BatchEntry, viewer: string, active: () => boolean): Promise<BatchEntry> {
  if (row.state !== "ready") return row;
  const { path, system } = row.preview.prepared;
  const plan = await prepareRom(path, viewer, false, system);
  if (!active()) return row;
  if (plan.status === "ready") {
    const result = await createRomShortcut(viewer, row.preview, row.coreId, plan, active);
    switch (result.status) {
      case "created": return { file: row.file, state: "added", id: result.id, title: row.preview.title };
      case "cancelled": return row;
      case "unconfirmed": return { file: row.file, state: "skipped", reason: t("acAddGameUnconfirmed") };
      case "conflict": return { file: row.file, state: "skipped", reason: t("acAddGameConflict") };
      case "separate": return { file: row.file, state: "skipped", reason: t("acBatchConflict") };
      case "duplicate": return { file: row.file, state: "skipped", reason: t("acAddGameDuplicate") };
    }
  }
  return { file: row.file, state: "skipped", reason: t(plan.status === "duplicate" ? "acAddGameDuplicate" : "acAddGameChanged") };
}

// One operation at a time keeps the hash helper and Steam's shortcuts store serialized.
// Stop at file boundaries so a shortcut already returned by Steam is fully configured.
export async function runRomBatch<T extends FileEntry>(items: readonly T[], task: (item: T) => Promise<BatchEntry>,
  active: () => boolean, progress: (index: number, file: string) => void) {
  const results: BatchEntry[] = [];
  for (const item of items) {
    if (!active()) break;
    progress(results.length + 1, item.file);
    try { results.push(await task(item)); }
    catch { results.push({ file: item.file, state: "skipped", reason: t("acAddGameFailed") }); }
  }
  return results;
}
