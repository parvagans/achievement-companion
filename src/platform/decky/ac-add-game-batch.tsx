import { toolEvent } from "./ac-tool-diagnostics";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { DialogButton, DropdownItem, Focusable } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { acAssignCollection, acCollectionIssue, type AcCollectionChoice } from "./ac-add-game-collections";
import { AcCollectionFields } from "./ac-add-game-fields";
import { type BatchEntry, importRom, inspectRom, reviewRom, runRomBatch } from "./ac-add-game-batch-plan";
import { collectionName } from "./ac-add-game-shortcuts";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { DeckyTextField } from "./decky-text-field";
import { nativeSteamText as t } from "./native-localization";

const pair = { display: "grid", gap: 10, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" };
const stack = { display: "grid", gap: 8, minWidth: 0 };
export type RomFolder = { folder: string; files: string[]; folders: string[]; parent: string | null };
type Props = {
  onSingle: (path: string) => Promise<void>;
  listing: RomFolder; viewer: string; onBack: () => void; onFolder: (next: RomFolder) => void;
  backRef: { current: () => boolean };
};
type Stage = "select" | "review" | "done";
type ReadyEntry = Extract<BatchEntry, { state: "ready" }>;

function ReviewRow({ item, update }: { item: BatchEntry; update: (entry: BatchEntry) => void }) {
  const guard = useDeckyCompactDropdownPopupGuard();
  const [copied, setCopied] = useState<boolean>();
  const button = useRef<HTMLDivElement>(null);
  if (item.state === "skipped") return <div><strong>{item.file}</strong> · {item.reason}</div>;
  if (item.state === "added") return <div>✓ {item.title}</div>;
  if (item.state === "choose") return <>
    <strong>{item.file}</strong>
    <DropdownItem label={t("acAddGameSystem")} menuLabel={t("acAddGameSystem")} layout="inline"
      childrenContainerWidth="max" selectedOption="" onMenuWillOpen={guard}
      rgOptions={[{ data: "", label: "—" }, ...item.systems.map(({ id, label }) => ({ data: id, label }))]}
      onChange={({ data }) => { if (data) update({ ...item, systems: item.systems.filter(s => s.id === data) }); }} />
  </>;
  const { preview, check } = item;
  const { cores, systemName } = preview.prepared;
  const hash = check.hash;
  return <div style={stack}>
    <strong>{preview.title}</strong>
    <div>{item.file} · {systemName}{cores.length === 1 && " · " + cores[0]!.label}</div>
    {cores.length > 1 && <DropdownItem label={t("acAddGameCore")} menuLabel={t("acAddGameCore")} layout="inline"
      childrenContainerWidth="max" selectedOption={item.coreId} onMenuWillOpen={guard}
      rgOptions={cores.map(({ id, label }) => ({ data: id, label }))}
      onChange={({ data }) => update({ ...item, coreId: data })} />}
    {check.match !== "matched" && <>
      <div>{t(check.match === "unmatched" ? "acAddGameUnmatched" : "acAddGameRaUnavailable")}</div>
      {hash && <DialogButton ref={button} onClick={async () => {
        try {
          const clipboard = button.current?.ownerDocument.defaultView?.navigator.clipboard;
          if (!clipboard) throw new Error();
          await clipboard.writeText(hash);
          setCopied(true);
        } catch { setCopied(false); }
      }}>{t(copied ? "acAddGameHashCopied" : "acAddGameCopyHash")}</DialogButton>}
      {copied === false && <div>{t("acAddGameHashCopyFailed")} {hash}</div>}
    </>}
  </div>;
}

export function AcAddGameBatch({ listing, viewer, onBack, onFolder, backRef, onSingle }: Props) {
  const { folder, files, folders, parent } = listing;
  const [selection, setSelection] = useState(() => new Set<string>());
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [focusedFile, setFocusedFile] = useState<string>();
  const [stage, setStage] = useState<Stage>("select");
  const [rows, setRows] = useState<BatchEntry[]>([]);
  const [collection, setCollection] = useState<AcCollectionChoice>({ option: "", name: "" });
  const [membership, setMembership] = useState("");
  const [collectionFailed, setCollectionFailed] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const first = useRef<HTMLDivElement>(null);
  const alive = useRef(false);
  const running = useRef(false);
  const stop = useRef(false);
  const issue = acCollectionIssue(collection);
  const ready = rows.filter((item): item is ReadyEntry => item.state === "ready");
  const added = rows.flatMap(row => row.state === "added" ? [row.id] : []);
  const term = query.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(term);
  const filtered = term ? files.filter(matches) : files;
  const directories = term ? folders.filter(matches) : folders;
  const history = useRef<{ folder: string; child: string; query: string; selection: Set<string> }[]>([]);
  const returnTo = useRef<string>();
  const top = useRef<HTMLDivElement>(null);
  const rowFocus = useRef<HTMLDivElement>(null);
  const active = () => alive.current && viewer === readDeckySteamShortcutViewer();

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; stop.current = true; };
  }, []);
  useEffect(() => {
    if (loading) return;
    return requestDeckySteamGamepadFocusAfterMount(rowFocus.current ?? first.current ?? top.current);
  }, [stage, folder, loading, !!progress]);

  async function navigate(path: string, child?: string) {
    if (running.current || !active()) return;
    running.current = true;
    setLoading(true);
    setError("");
    try {
      const next = await callDeckyBackendMethod<RomFolder | null>("ac_browse_roms", path);
      if (!active()) return;
      if (!next) return setError(t("acAddGameFailed"));
      const previous = child === undefined ? history.current.pop() : undefined;
      if (child) history.current.push({ folder, child, query, selection });
      returnTo.current = previous?.child;
      setQuery(previous?.query ?? "");
      setSelection(new Set(next.files.filter(file => previous?.selection.has(file))));
      setRows([]);
      setCollection({ option: "", name: "" });
      onFolder(next);
    } catch {
      if (active()) setError(t("acAddGameFailed"));
    } finally {
      running.current = false;
      if (alive.current) setLoading(false);
    }
  }

  function goBack() {
    if (running.current) { stop.current = true; return; }
    if (stage === "review") { setStage("select"); setError(""); return; }
    const previous = history.current.at(-1);
    if (stage === "select" && previous) void navigate(previous.folder);
    else onBack();
  }
  useEffect(() => {
    backRef.current = () => { goBack(); return true; };
    return () => { backRef.current = () => false; };
  });

  async function execute(task: () => Promise<void>) {
    if (!active() || running.current) return;
    running.current = true;
    stop.current = false;
    setError("");
    try { await task(); } catch { toolEvent("add-rom", "failed"); if (alive.current) setError(t("acAddGameFailed")); }
    finally {
      running.current = false;
      if (alive.current) setProgress("");
    }
  }

  function report(index: number, count: number, file: string) {
    if (active()) setProgress(index + " / " + count + " · " + file);
  }

  async function review() {
    const picked = files.filter(file => selection.has(file)).map(file => ({ file }));
    if (!picked.length) return;
    if (picked.length === 1) return onSingle(folder + "/" + picked[0]!.file);
    const previous = new Map(rows.map(row => [row.file, row]));
    const entries = await runRomBatch(picked, ({ file }) => reviewRom(file, folder, viewer, previous.get(file)),
      () => active() && !stop.current, (index, file) => report(index, picked.length, file));
    if (!active() || stop.current) return;
    const systems = new Map(entries.flatMap(row => row.state === "ready"
      ? [[row.preview.prepared.system, row.preview.prepared.systemName] as const] : []));
    const [system] = systems;
    if (system && systems.size === 1) setCollection(c => c.option || c.name ? c : { ...c, name: collectionName(...system) });
    setRows(entries);
    setStage("review");
  }

  function update(entry: BatchEntry) {
    if (running.current) return;
    if (entry.state === "choose") {
      void execute(async () => {
        report(1, 1, entry.file);
        const row = await inspectRom(entry.file, folder, viewer, entry.systems[0]!.id);
        if (active()) setRows(list => list.map(old => old.file === entry.file ? row : old));
      });
    } else setRows(list => list.map(old => old.file === entry.file ? entry : old));
  }

  async function assign(ids: number[]) {
    if (!active() || !ids.length || !collection.option) return;
    try {
      const title = await acAssignCollection(ids, collection);
      if (active()) setMembership(title);
    } catch {
      if (active()) {
        setCollectionFailed(true);
        setError(t("acBatchCollectionFailed"));
      }
    }
  }

  async function add() {
    if (!ready.length || issue) return;
    const results = await runRomBatch(ready, row => importRom(row, viewer, active),
      () => active() && !stop.current, (index, file) => report(index, ready.length, file));
    if (!active()) return;
    const byName = new Map(results.map(row => [row.file, row]));
    const final = rows.map(row => byName.get(row.file) ?? (row.state === "ready" || row.state === "choose"
      ? { file: row.file, state: "skipped" as const, reason: t("acBatchSkipped") } : row));
    toolEvent("add-rom", "batch", { count: final.filter(row => row.state === "added").length, total: final.length });
    setRows(final);
    setStage("done");
    await assign(final.flatMap(row => row.state === "added" ? [row.id] : []));
  }

  const count = stage === "select" ? selection.size : ready.length;
  const action = <DialogButton ref={stage === "select" && count ? first : undefined} disabled={!count || (stage === "review" && !!issue)}
    onClick={() => void execute(stage === "select" ? review : add)}>
    {t(stage === "select" ? "acBatchReview" : "acAddGameConfirm")} ({count})
  </DialogButton>;
  const back = <DialogButton ref={stage === "select" ? top : first} onClick={goBack}>{t(stage === "review" ? "acBatchEdit" : "acBatchBack")}</DialogButton>;

  return <Focusable flow-children="column" tabIndex={-1} noFocusRing
    {...(!loading && !progress && stage === "select" ? {
      onOptionsActionDescription: t("qamGoToTop"),
      onOptionsButton: () => {
        requestDeckySteamGamepadFocusAfterMount(top.current);
        top.current?.parentElement?.previousElementSibling?.scrollIntoView({ block: "nearest" });
      },
    } : {})}
    data-ac-add-game="" data-ac-rom-batch={stage} style={{ ...stack, overflowWrap: "anywhere", padding: "4px 2px" }}>
    {loading ? <div role="status">{t("acAddGameBusy")}</div> : progress ? <>
      <div role="status">{progress}</div>
      <DialogButton ref={first} onClick={() => { stop.current = true; }}>{t("acBatchStop")}</DialogButton>
    </> : stage === "select" ? <>
      <strong>{folder} {files.length > 0 && "· " + t("acBatchSelected", { count, total: files.length })}</strong>
      <Focusable flow-children="row" style={pair}>{back}{parent && <DialogButton
        onClick={() => void navigate(history.current.at(-1)?.folder ?? parent)}>↑ {t("acBatchParent")}</DialogButton>}</Focusable>
      <DeckyTextField label={t("acBatchFilter")} value={query} onChange={event => {
        returnTo.current = undefined;
        setQuery(event.currentTarget.value);
      }} />
      {!!files.length && <Focusable flow-children="row" style={{ ...pair, gridTemplateColumns: "repeat(3,minmax(0,1fr))" }}>
        <DialogButton disabled={!filtered.length} onClick={() => setSelection(previous => new Set([...previous, ...filtered]))}>
          {t("acBatchAll")} ({filtered.length})
        </DialogButton>
        <DialogButton disabled={!count} onClick={() => setSelection(new Set())}>{t("acBatchClear")}</DialogButton>
        {action}
      </Focusable>}
      {!directories.length && !filtered.length && <div role="status">{t("acBatchEmpty")}</div>}
      {directories.map(name => <DialogButton key={name}
        ref={name === (returnTo.current ?? (!filtered.length ? directories[0] : undefined)) ? rowFocus : undefined}
        style={{ textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", height: "auto" }}
        onClick={() => void navigate(folder === "/" ? name : folder + "/" + name, name)}>
        <span style={{ float: "right" }}>›</span>{name}
      </DialogButton>)}
      {filtered.map(file => <DialogButton key={file} ref={!returnTo.current && file === filtered[0] ? rowFocus : undefined} aria-pressed={selection.has(file)}
        style={{ textAlign: "left", whiteSpace: "normal", overflowWrap: "anywhere", height: "auto" }}
        onClick={() => setSelection(previous => {
          const next = new Set(previous);
          if (!next.delete(file)) next.add(file);
          return next;
        })}>{selection.has(file) ? "☑ " : "☐ "}{file}</DialogButton>)}
      {!!count && <DialogButton onClick={() => void execute(review)}>{t("acBatchReview")} ({count})</DialogButton>}
    </> : <>
      {stage === "review" ? <>
        <div>{t("acBatchSummary", { count, total: rows.length })}</div>
        <AcCollectionFields collection={collection} setCollection={setCollection} busy={false} />
        <Focusable flow-children="row" style={pair}>{back}{action}</Focusable>
      </> : <>
        <strong role="status">{t("acBatchResult", { count: added.length, total: rows.length })}</strong>
        {membership && <div>{t("acCollectionAdded")} {membership}</div>}
        {added.length > 0 && !membership && collectionFailed && <>
          <AcCollectionFields collection={collection} setCollection={setCollection} busy={false} />
          <DialogButton disabled={!collection.option || !!issue} onClick={() => void execute(() => assign(added))}>{t("acCollectionAdd")}</DialogButton>
        </>}
        {back}
      </>}
      {rows.map(row => <Focusable key={row.file} tabIndex={0} {...{ focusable: true }} noFocusRing
        onGamepadFocus={() => setFocusedFile(row.file)} onGamepadBlur={() => setFocusedFile(undefined)}
        style={{ outline: focusedFile === row.file ? "2px solid currentColor" : undefined, outlineOffset: -2,
        padding: "8px 10px", background: "rgba(255,255,255,0.06)", borderRadius: 4, minWidth: 0,
      }}><ReviewRow item={row} update={update} /></Focusable>)}
    </>}
    {error && <div role="alert">{error}</div>}
  </Focusable>;
}
