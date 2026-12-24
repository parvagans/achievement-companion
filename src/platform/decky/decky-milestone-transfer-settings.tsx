import { ButtonItem, Field, ToggleField } from "@decky/ui";
import { useSyncExternalStore } from "react";
import { pickMilestonePath } from "./decky-toast-audio-picker";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t } from "./native-localization";
import { NATIVE_QAM_FIELD_INDENT as indent } from "./decky-native-provider-menu-button";
import { configureSync, subscribeTransfer, syncOptions, transferMilestones, transferStatus } from "./decky-milestone-sync";

export function MilestoneTransferSettings() {
  const viewer = readDeckySteamShortcutViewer() ?? "";
  const status = useSyncExternalStore(subscribeTransfer, () => transferStatus(viewer), () => undefined);
  const folder = useSyncExternalStore(subscribeTransfer, () => syncOptions(viewer)?.folder, () => undefined);
  const enabled = useSyncExternalStore(subscribeTransfer, () => syncOptions(viewer)?.enabled ?? false, () => false);
  if (!viewer) return null;
  const choose = async (operation: "folder" | "backup" | "restore", enable = enabled) => {
    const path = await pickMilestonePath(operation === "restore", folder);
    if (!path) return;
    if (operation === "folder") configureSync(viewer, path, enable);
    else await transferMilestones(viewer, operation, path);
  };
  return <>
    <ToggleField label={t("mileSync")} description={t("mileSyncHelp")} checked={enabled} indentLevel={indent}
      onChange={value => folder ? configureSync(viewer, folder, value) : void choose("folder", value)} />
    {folder && <ButtonItem layout="below" indentLevel={indent} onClick={() => void choose("folder")}>{t("mileFolder")}</ButtonItem>}
    {folder && <Field description={<span style={{ overflowWrap: "anywhere" }}>{folder}</span>} />}
    {enabled && folder && <ButtonItem layout="below" indentLevel={indent} onClick={() => void transferMilestones(viewer, "sync", folder)}>{t("mileNow")}</ButtonItem>}
    <Field description={t("mileBackupHelp")} />
    <ButtonItem layout="below" indentLevel={indent} onClick={() => void choose("backup")}>{t("mileBackup")}</ButtonItem>
    <ButtonItem layout="below" indentLevel={indent} onClick={() => void choose("restore")}>{t("mileRestore")}</ButtonItem>
    {status && <Field description={<span role="status" style={{ overflowWrap: "anywhere" }}>{t(status.message)} {status.detail}</span>} />}
  </>;
}
