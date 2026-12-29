import { toolEvent } from "./ac-tool-diagnostics";
import { DialogButton, DropdownItem } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { acAssignCollection, acCollectionIssue } from "./ac-add-game-collections";
import { AcCollectionFields } from "./ac-add-game-fields";
import { createRomShortcut, type Ready } from "./ac-add-game-shortcuts";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { discReadMessages, getDiscTitle, linkNewDisc } from "./decky-optical-disc-match";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t } from "./native-localization";

type Disc = Ready & { identity: { serial?: string; romHash?: string } };
type Result = Disc | { status: "duplicate"; appId: number } |
  { status: "unavailable" | "emulator-unavailable"; reason?: string };

export function AcAddDisc({ onViewInLibrary }: { onViewInLibrary: (id: number, owner: Window | null) => void }) {
  const guard = useDeckyCompactDropdownPopupGuard();
  const viewer = useRef(readDeckySteamShortcutViewer()).current;
  const [drives, setDrives] = useState<string[]>([]);
  const [drive, setDrive] = useState("");
  const [system, setSystem] = useState("ps2");
  const [preview, setPreview] = useState<{ prepared: Disc; title: string }>();
  const [collection, setCollection] = useState({ option: "", name: "" });
  const [message, setMessage] = useState("");
  const [separate, setSeparate] = useState("");
  const [busy, setBusy] = useState(false);
  const [app, setApp] = useState<number>();
  const [linked, setLinked] = useState<boolean>();
  const button = useRef<HTMLDivElement>(null);
  const alive = useRef(false);
  const working = useRef(false);
  const active = () => alive.current && !!viewer && viewer === readDeckySteamShortcutViewer();
  async function run(task: () => Promise<void>) {
    if (working.current) return;
    if (!active()) return setMessage(t("discAccount"));
    working.current = true;
    setBusy(true);
    setMessage("");
    try { await task(); }
    catch { if (alive.current) setMessage(t("discReaderUnavailable")); }
    finally {
      working.current = false;
      if (alive.current) {
        setBusy(false);
        if (!active()) setMessage(t("discSteamChanged"));
      }
    }
  }
  function detect() {
    void run(async () => {
      const result = await callDeckyBackendMethod<{ drives?: string[] }>("ac_add_disc", { operation: "list", viewer });
      if (!active()) return;
      const available = result?.drives ?? [];
      setDrives(available);
      setDrive(available[0] ?? "");
      if (!available.length) setMessage(t("acDiscNoDrive"));
    });
  }
  useEffect(() => {
    alive.current = true;
    detect();
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (!busy) return requestDeckySteamGamepadFocusAfterMount(button.current);
    return undefined;
  }, [busy, preview, separate, app]);

  async function read() {
    if (!viewer) return;
    const result = await callDeckyBackendMethod<Result>("ac_add_disc", { operation: "read", viewer, drive, system });
    if (!active()) return;
    setSeparate("");
    if (result.status !== "ready") {
      setPreview(undefined);
      if (result.status === "duplicate") {
        setApp(result.appId);
        return setMessage(t("acDiscExists"));
      }
      if (result.status === "emulator-unavailable") {
        return setMessage(t("acAddGameCoreMissing") + (system === "ps2" ? " PCSX2" : " RPCS3"));
      }
      return setMessage(t(discReadMessages.get(result.reason ?? "") ?? "discReadFailed"));
    }
    if (!preview) {
      const title = (await getDiscTitle(result.identity))?.trim();
      if (!active()) return;
      if (!title) return setMessage(t("discPs2NoMatch"));
      setCollection({ option: "", name: result.systemName });
      return setPreview({ prepared: result, title });
    }
    const added = await createRomShortcut(viewer, preview, system, result, active, separate);
    if (!active()) return;
    toolEvent("add-disc", added.status);
    if (added.status === "separate") return setSeparate(added.title);
    setPreview(undefined);
    if (!("id" in added)) {
      return setMessage(t(added.status === "changed" ? "discDriveChanged" :
        added.status === "conflict" ? "acAddGameConflict" : "acAddGameUnconfirmed"));
    }
    setApp(added.id);
    if (added.status === "duplicate") return setMessage(t("acDiscExists"));
    const saved = await linkNewDisc(added.id, viewer, result.identity).catch(() => false);
    if (!active()) return;
    toolEvent("add-disc", saved ? "linked" : "link-failed");
    setLinked(saved);
    if (collection.option) {
      try { await acAssignCollection(added.id, collection); }
      catch { toolEvent("add-disc", "collection-failed"); if (active()) setMessage(t("acCollectionFailed")); }
    }
  }

  return <div data-ac-add-disc="" style={{ display: "grid", gap: 10, padding: "4px 2px", overflowWrap: "anywhere" }}>
    {message && <div role="status">{message}</div>}
    {busy && <div role="status">{t(drive ? "discReading" : "acAddGameBusy")}</div>}
    {app !== undefined ? <>
      {linked !== undefined && <div role="status">{t(linked ? "acDiscSaved" : "acDiscRetry")}</div>}
      <DialogButton disabled={busy} ref={button} onClick={() => {
        if (active()) onViewInLibrary(app, button.current?.ownerDocument.defaultView ?? null);
      }}>{t("acAddGameOpen")}</DialogButton>
    </> : separate ? <>
      <div>{t("acDiscSeparate")} <strong>{separate}</strong></div>
      <DialogButton ref={button} disabled={busy} onClick={() => setSeparate("")}>{t("acAddGameCancel")}</DialogButton>
      <DialogButton disabled={busy} onClick={() => void run(read)}>{t("acAddGameSeparate")}</DialogButton>
    </> : preview ? <>
      <strong>{preview.title}</strong>
      <div>{preview.prepared.systemName} · {drive} · {preview.prepared.identity.serial ?? "RetroAchievements"}</div>
      <div>{preview.prepared.exe}</div>
      <AcCollectionFields collection={collection} setCollection={setCollection} busy={busy} />
      <DialogButton ref={button} disabled={busy || !!acCollectionIssue(collection)}
        onClick={() => void run(read)}>{t("acAddGameConfirm")}</DialogButton>
      <DialogButton disabled={busy} onClick={() => setPreview(undefined)}>{t("acAddGameCancel")}</DialogButton>
    </> : <>
      {drive && <>
        <div>{t("acDiscHelp")}</div>
        <DropdownItem label={t("acDiscSystem")} selectedOption={system} onMenuWillOpen={guard} disabled={busy}
          rgOptions={[{ data: "ps2", label: "PlayStation 2" }, { data: "ps3", label: "PlayStation 3" }]}
          onChange={({ data }) => { setSystem(data); setMessage(""); }} />
        <DropdownItem label={t("acDiscDrive")} selectedOption={drive} onMenuWillOpen={guard} disabled={busy}
          rgOptions={drives.map(data => ({ data, label: data }))}
          onChange={({ data }) => { setDrive(data); setMessage(""); }} />
        <DialogButton ref={button} disabled={busy} onClick={() => void run(read)}>{t("readDisc")}</DialogButton>
      </>}
      <DialogButton ref={drive ? undefined : button} disabled={busy} onClick={detect}>{t("acDiscScan")}</DialogButton>
    </>}
  </div>;
}
