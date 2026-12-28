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

const pageSize = 12;
const pair = { display: "grid", gap: 10, gridTemplateColumns: "repeat(2, minmax(0, 1fr))" };
const stack = { display: "grid", gap: 8, minWidth: 0 };
type Props = { folder: string; files: string[]; viewer: string; onBack: () => void };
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

export function AcAddGameBatch({ folder, files, viewer, onBack }: Props) {
  const [selection, setSelection] = useState(() => new Set<string>());
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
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
  const filtered = query ? files.filter(name => name.toLowerCase().includes(query.trim().toLowerCase())) : files;
  const total = stage === "select" ? filtered.length : rows.length;
  const pages = Math.ceil(total / pageSize);
  const offset = page * pageSize;
  const active = () => alive.current && viewer === readDeckySteamShortcutViewer();

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; stop.current = true; };
  }, []);
  useEffect(() => requestDeckySteamGamepadFocusAfterMount(first.current), [stage, page, !!progress]);

  async function execute(task: () => Promise<void>) {
    if (!active() || running.current) return;
    running.current = true;
    stop.current = false;
    setError("");
    try { await task(); } catch { if (alive.current) setError(t("acAddGameFailed")); }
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
    const previous = new Map(rows.map(row => [row.file, row]));
    const entries = await runRomBatch(picked, ({ file }) => reviewRom(file, folder, viewer, previous.get(file)),
      () => active() && !stop.current, (index, file) => report(index, picked.length, file));
    if (!active() || stop.current) return;
    const systems = new Map(entries.flatMap(row => row.state === "ready"
      ? [[row.preview.prepared.system, row.preview.prepared.systemName] as const] : []));
    const [system] = systems;
    if (system && systems.size === 1) setCollection(c => c.option || c.name ? c : { ...c, name: collectionName(...system) });
    setRows(entries);
    setPage(0);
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
    setRows(final);
    setStage("done");
    setPage(0);
    await assign(final.flatMap(row => row.state === "added" ? [row.id] : []));
  }

  const pager = pages > 1 && <Focusable flow-children="row" style={pair}>
    <DialogButton disabled={!page} onClick={() => setPage(page - 1)}>‹ {page + 1} / {pages}</DialogButton>
    <DialogButton disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>{page + 1} / {pages} ›</DialogButton>
  </Focusable>;
  const count = stage === "select" ? selection.size : ready.length;
  const action = <DialogButton ref={stage === "select" && count ? first : undefined} disabled={!count || (stage === "review" && !!issue)}
    onClick={() => void execute(stage === "select" ? review : add)}>
    {t(stage === "select" ? "acBatchReview" : "acAddGameConfirm")} ({count})
  </DialogButton>;
  const back = <DialogButton ref={!count || stage !== "select" ? first : undefined} onClick={() => {
    if (running.current) return;
    if (stage === "review") { setPage(0); setStage("select"); setError(""); }
    else onBack();
  }}>{t(stage === "review" ? "acBatchEdit" : "acBatchBack")}</DialogButton>;

  return <div data-ac-add-game="" data-ac-rom-batch={stage} style={{ ...stack, overflowWrap: "anywhere", padding: "4px 2px" }}>
    {progress ? <>
      <div role="status">{progress}</div>
      <DialogButton ref={first} onClick={() => { stop.current = true; }}>{t("acBatchStop")}</DialogButton>
    </> : stage === "select" ? <>
      <strong>{folder} · {t("acBatchSelected", { count, total: files.length })}</strong>
      <Focusable flow-children="row" style={pair}>{back}{action}</Focusable>
      <DeckyTextField label={t("acBatchFilter")} value={query} onChange={event => {
        setQuery(event.currentTarget.value);
        setPage(0);
      }} />
      <Focusable flow-children="row" style={pair}>
        <DialogButton disabled={!filtered.length} onClick={() => setSelection(previous => new Set([...previous, ...filtered]))}>
          {t("acBatchAll")} ({filtered.length})
        </DialogButton>
        <DialogButton disabled={!count} onClick={() => setSelection(new Set())}>{t("acBatchClear")}</DialogButton>
      </Focusable>
      {pager}
      {filtered.slice(offset, offset + pageSize).map(file => <DialogButton key={file} aria-pressed={selection.has(file)}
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
      {pager}
      {rows.slice(offset, offset + pageSize).map(row => <Focusable key={row.file} tabIndex={0} {...{ focusable: true }} noFocusRing
        onGamepadFocus={() => setFocusedFile(row.file)} onGamepadBlur={() => setFocusedFile(undefined)}
        style={{ outline: focusedFile === row.file ? "2px solid currentColor" : undefined, outlineOffset: -2,
        padding: "8px 10px", background: "rgba(255,255,255,0.06)", borderRadius: 4, minWidth: 0,
      }}><ReviewRow item={row} update={update} /></Focusable>)}
    </>}
    {error && <div role="alert">{error}</div>}
  </div>;
}
