import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { toolEvent } from "./ac-tool-diagnostics";
import { AcAddDisc } from "./ac-add-disc";
import { acAssignCollection, acCollectionIssue } from "./ac-add-game-collections";
import { AcCollectionFields } from "./ac-add-game-fields";
import { AcAddGameBatch, type RomFolder } from "./ac-add-game-batch";
import { checkRomMatch, collectionName, createRomShortcut, prepareRom, type Core, type Preview,
  type RaCheck, type Ready, type SystemChoice } from "./ac-add-game-shortcuts";
import { acResumeLibraryFocus } from "./ac-add-game-focus";
import { DialogButton, DropdownItem, Focusable, Navigation } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { DECKY_GAME_PAGE_ACHIEVEMENT_LIBRARY_ROUTE_PREFIX } from "./decky-game-page-achievement-route";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { DeckyQamProviderMenuRow } from "./decky-qam-provider-menu-row";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t } from "./native-localization";

function RomMatch({ check, busy, browse, button }: {
  check: RaCheck; busy: boolean; browse: React.ReactNode; button: React.RefObject<HTMLDivElement>;
}) {
  const [copied, setCopied] = useState<boolean>();
  const { match, hash } = check;
  if (match === "matched") return <><div>{t("acAddGameMatched")}</div>{browse}</>;

  async function copyHash(value: string) {
    try {
      const clipboard = button.current?.ownerDocument.defaultView?.navigator.clipboard;
      if (!clipboard) throw new Error("Clipboard unavailable");
      await clipboard.writeText(value);
      setCopied(true);
    } catch { setCopied(false); }
  }

  return <>
    <div>{t(match === "unmatched" ? "acAddGameUnmatched" : "acAddGameRaUnavailable")}</div>
    {hash ? <>
      <div>{t("acAddGameHashHelp")}</div>
      <Focusable flow-children="row" style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
        <DialogButton ref={button} disabled={busy} onClick={() => void copyHash(hash)}>
          {t(copied ? "acAddGameHashCopied" : "acAddGameCopyHash")}
        </DialogButton>
        {browse}
      </Focusable>
      {copied === false && <div role="status" style={{ overflowWrap: "anywhere" }}>
        {t("acAddGameHashCopyFailed")} {hash}
      </div>}
    </> : browse}
  </>;
}

export function AcAddGameSetting({ disc = false, native = false }: { disc?: boolean; native?: boolean } = {}) {
  const Content = disc ? AcAddDisc : AddGame;
  const label = t(disc ? "acAddDisc" : "acAddGame");
  const opener = useRef<HTMLElement | null>(null);
  const Action = native ? DeckyNativeProviderMenuButton : DeckyQamProviderMenuRow;
  return <Action label={label} icon={<span aria-hidden="true">+</span>}
    elementRef={element => { opener.current = element; }}
    onSelect={() => {
      let destination: { route: string; owner: Window | null } | undefined;
      const back = { current: () => false };
      openDeckyStandardModal({
        title: t("acExperimentalTitle", { name: label }), closeLabel: t("close"), viewportSafe: true, fitSteamContent: true,
        preserveCompactSession: true, onBack: () => back.current(),
        renderContent: close => <DeckyModalScroll kind="plugin-settings">
          <Content back={back} onViewInLibrary={(id, owner) => {
            destination = { route: DECKY_GAME_PAGE_ACHIEVEMENT_LIBRARY_ROUTE_PREFIX + id, owner };
            close();
          }} />
        </DeckyModalScroll>,
        onClose: () => {
          // Restoring the opener can reactivate Quick Access over the new game page.
          if (!destination) {
            requestDeckySteamGamepadFocusAfterMount(opener.current);
            return;
          }
          Navigation.CloseSideMenus();
          Navigation.Navigate(destination.route);
          if (destination.owner) acResumeLibraryFocus(destination.owner, destination.route);
        },
      });
    }} />;
}

function AddGame({ onViewInLibrary, back }: { back: { current: () => boolean }; onViewInLibrary: (id: number, owner: Window | null) => void }) {
  const guard = useDeckyCompactDropdownPopupGuard();
  const lastFolder = useRef<string | undefined>(undefined);
  const [batch, setBatch] = useState<RomFolder>();
  const browseRef = useRef<HTMLDivElement>(null);
  const [coreId, setCoreId] = useState<Core["id"]>();
  const viewer = useRef(readDeckySteamShortcutViewer()).current;
  const alive = useRef(false);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [choice, setChoice] = useState<{ path: string; systems: SystemChoice[] }>();
  const systemButton = useRef<HTMLDivElement>(null);
  const [raCheck, setRaCheck] = useState<RaCheck>();
  const [preview, setPreview] = useState<Preview>();
  const [separate, setSeparate] = useState<string>();
  const cancelButton = useRef<HTMLDivElement>(null);
  const [appId, setAppId] = useState<number>();
  const [message, setMessage] = useState<string>();
  const [collection, setCollection] = useState({ option: "", name: "" });
  const [assigned, setAssigned] = useState<string>();
  const collectionIssue = assigned ? undefined : acCollectionIssue(collection);
  const [created, setCreated] = useState(false);
  const hashButton = useRef<HTMLDivElement>(null);
  const previewButton = useRef<HTMLDivElement>(null);
  const libraryButton = useRef<HTMLDivElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    if (busy) return undefined;
    if (separate) return requestDeckySteamGamepadFocusAfterMount(cancelButton.current);
    if (choice) return requestDeckySteamGamepadFocusAfterMount(systemButton.current);
    if (hashButton.current) return requestDeckySteamGamepadFocusAfterMount(hashButton.current);
    if (appId !== undefined) return requestDeckySteamGamepadFocusAfterMount(libraryButton.current);
    if (preview !== undefined) return requestDeckySteamGamepadFocusAfterMount(previewButton.current);
    return requestDeckySteamGamepadFocusAfterMount(browseRef.current);
  }, [appId, choice, preview, busy, separate]);

  async function run(task: () => Promise<void>) {
    if (!viewer || busyRef.current || viewer !== readDeckySteamShortcutViewer()) return;
    busyRef.current = true;
    setBusy(true);
    setMessage(undefined);
    try { await task(); } catch { toolEvent("add-rom", "failed"); if (alive.current) setMessage(t("acAddGameFailed")); }
    finally {
      busyRef.current = false;
      if (alive.current) setBusy(false);
    }
  }

  async function assign(id: number) {
    if (!collection.option || viewer !== readDeckySteamShortcutViewer()) return;
    try {
      const title = await acAssignCollection(id, collection);
      if (alive.current && viewer === readDeckySteamShortcutViewer()) setAssigned(title);
    } catch {
      toolEvent("add-rom", "collection-failed");
      if (alive.current) setMessage(t("acCollectionFailed"));
    }
  }

  async function checkRom(plan: { systemName: string; hash?: string }) {
    const { check, title } = await checkRomMatch(plan);
    if (alive.current && viewer === readDeckySteamShortcutViewer()) {
      toolEvent("add-rom", check.match);
      setRaCheck(check);
    }
    return title;
  }

  async function prepare(path: string, includeHash: boolean, systemId = ""): Promise<Ready | undefined> {
    if (!viewer) return;
    const plan = await prepareRom(path, viewer, includeHash, systemId);
    if (!alive.current || viewer !== readDeckySteamShortcutViewer()) return undefined;
    if (plan.status === "ready") {
      if (!plan.cores?.length) throw new Error("Missing emulator");
      setChoice(undefined);
      return plan;
    }
    setPreview(undefined);
    if (plan.status === "choose-system") {
      setChoice({ path, systems: plan.systems });
    } else if (plan.status === "duplicate") {
      setChoice(undefined);
      if (includeHash) {
        setCollection({ option: "", name: collectionName(plan.system, plan.systemName) });
        await checkRom(plan);
        if (!alive.current || viewer !== readDeckySteamShortcutViewer()) return undefined;
      }
      setAppId(plan.appId);
      setCreated(false);
      setMessage(t("acAddGameDuplicate"));
    } else {
      const system = plan.status === "emulator-unavailable" && plan.systemName;
      setMessage(system ? t("acAddGameCoreMissing") + " " + system
        : t(plan.status === "emulator-unavailable" ? "acAddGameEmulator" : "acAddGameFile"));
    }
    return undefined;
  }

  async function pick() {
    await run(async () => {
      const start = lastFolder.current ?? await callDeckyBackendMethod<string>("ac_add_game_start").catch(() => "/");
      const browse = (path: string) => callDeckyBackendMethod<RomFolder | null>("ac_browse_roms", path);
      const listing = await browse(start).catch(() => null) ?? await browse("/");
      if (!alive.current || viewer !== readDeckySteamShortcutViewer()) return;
      if (!listing) return setMessage(t("acAddGameFailed"));
      lastFolder.current = listing.folder;
      setBatch(listing);
    });
  }

  async function reviewSingle(path: string) {
    await run(async () => {
      setBatch(undefined);
      setChoice(undefined);
      setPreview(undefined);
      setAppId(undefined);
      setAssigned(undefined);
      setRaCheck(undefined);
      setCollection({ option: "", name: "" });
      lastFolder.current = path.slice(0, path.lastIndexOf("/")) || "/home";
      await identify(path);
    });
  }

  async function identify(path: string, system?: string) {
    const plan = await prepare(path, true, system);
    if (!plan) return;
    const match = await checkRom(plan);
    if (!alive.current || viewer !== readDeckySteamShortcutViewer()) return;
    setCollection({ option: "", name: collectionName(plan.system, plan.systemName) });
    setCoreId(plan.cores[0]!.id);
    setPreview({ prepared: plan, title: match ?? plan.name });
  }

  async function add() {
    if (!viewer || !preview || collectionIssue) return;
    setSeparate(undefined);
    await run(async () => {
      const original = preview.prepared;
      const plan = await prepare(original.path, false, original.system);
      if (!plan) return;
      const result = await createRomShortcut(viewer, preview, coreId, plan,
        () => alive.current && viewer === readDeckySteamShortcutViewer(), separate);
      if (!alive.current || viewer !== readDeckySteamShortcutViewer()) return;
      toolEvent("add-rom", result.status);
      if (result.status === "separate") return setSeparate(result.title);
      if (result.status === "unconfirmed") return setMessage(t("acAddGameUnconfirmed"));
      if (result.status === "cancelled") return;
      setPreview(undefined);
      if (result.status === "changed") return setMessage(t("acAddGameChanged"));
      if (result.status === "conflict") return setMessage(t("acAddGameConflict"));
      if (!("id" in result)) return;
      setCreated(result.status === "created");
      setAppId(result.id);
      if (result.status === "duplicate") return setMessage(t("acAddGameDuplicate"));
      await assign(result.id);
    });
  }

  if (batch && viewer) return <AcAddGameBatch listing={batch} onSingle={reviewSingle} backRef={back} viewer={viewer}
    onFolder={next => { lastFolder.current = next.folder === "/" ? undefined : next.folder; setBatch(next); }} onBack={() => {
    setBatch(undefined);
    requestAnimationFrame(() => requestDeckySteamGamepadFocusAfterMount(browseRef.current));
  }} />;

  if (separate) return <div data-ac-add-game="" style={{ display: "grid", gap: 10, padding: "4px 2px" }}>
    <div role="alert" style={{ overflowWrap: "anywhere" }}>{t("acAddGameNameTaken")}<br /><strong>{separate}</strong></div>
    <DialogButton ref={cancelButton} disabled={busy} onClick={() => setSeparate(undefined)}>{t("acAddGameCancel")}</DialogButton>
    <DialogButton disabled={busy} onClick={() => void add()}>{t("acAddGameSeparate")}</DialogButton>
  </div>;

  const browseButton = <DialogButton ref={browseRef} disabled={busy || !viewer} onClick={() => void pick()}>
    {t(busy ? "acAddGameBusy" : "acAddGameBrowse")}
  </DialogButton>;

  return <div data-ac-add-game="" style={{ display: "grid", gap: 10, padding: "4px 2px" }}>
    {choice && <>
      <strong>{t("acAddGameSystem")}</strong>
      {choice.systems.map(({ id, label }, index) => <DialogButton key={id}
        ref={index === 0 ? systemButton : undefined} disabled={busy}
        onClick={() => void run(() => identify(choice.path, id))}>{label}</DialogButton>)}
    </>}
    {!choice && !preview && !message && appId === undefined && <div>{t("acAddGameHelp")}</div>}
    {!!message && <div role="status">{message}</div>}
    {created && appId !== undefined && <div role="status">{t("acAddGameSuccess")}</div>}
    {preview && <div style={{ overflowWrap: "anywhere" }}>
      <strong>{preview.title}</strong>
      <div>{preview.prepared.systemName}{preview.prepared.cores.length === 1 ? " · " + preview.prepared.cores[0]!.label : ""}</div>
    </div>}
    {raCheck && (preview || appId !== undefined)
      ? <RomMatch key={raCheck.hash} check={raCheck} busy={busy} button={hashButton} browse={browseButton} />
      : browseButton}
    {preview && preview.prepared.cores.length > 1 && <DropdownItem
      label={t("acAddGameCore")} menuLabel={t("acAddGameCore")} layout="inline" childrenContainerWidth="max"
      selectedOption={coreId} onMenuWillOpen={guard} disabled={busy}
      rgOptions={preview.prepared.cores.map(({ id, label }) => ({ data: id, label }))}
      onChange={({ data }) => {
        const selected = preview.prepared.cores.find(core => core.id === data);
        if (selected && !busyRef.current) setCoreId(selected.id);
      }} />}
    {(preview || appId !== undefined) && !assigned && <>
      <AcCollectionFields collection={collection} setCollection={setCollection} busy={busy} />
      {appId !== undefined && collection.option && <DialogButton disabled={busy || !!collectionIssue}
        onClick={() => { if (!collectionIssue) void run(() => assign(appId)); }}>{t("acCollectionAdd")}</DialogButton>}
    </>}
    {assigned && <div role="status" style={{ overflowWrap: "anywhere" }}>{t("acCollectionAdded")} {assigned}</div>}
    {preview && <DialogButton ref={previewButton} disabled={busy || !!collectionIssue} onClick={() => void add()}>{t("acAddGameConfirm")}</DialogButton>}
    {appId !== undefined && <DialogButton ref={libraryButton} disabled={busy} onClick={() => {
      if (viewer !== readDeckySteamShortcutViewer()) return;
      onViewInLibrary(appId, libraryButton.current?.ownerDocument.defaultView ?? null);
    }}>{t("acAddGameOpen")}</DialogButton>}
  </div>;
}
