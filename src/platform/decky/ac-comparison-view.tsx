import { acDisplayName } from "./ac-player-name";
import { AcPlayerStatsStrip } from "./ac-player-stats-strip";
import { AcLevel } from "./ac-level";
import { errors, publish, rememberRaceGame } from "./ac-comparison-sync";
import { DialogButton } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { requestComparison } from "./ac-cloud-comparison";
import { requestPlayers, type CloudPlayer } from "./ac-cloud-players";
import { validAcName } from "./ac-cloud-profile";
import { comparisonSyncEnabled } from "./ac-cloud-sync";
import { comparisonRows, type LocalComparisonSet } from "./ac-comparison-set";
import { compareRows, type ComparisonPlayer } from "./decky-comparison-model";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { DeckyTextField } from "./decky-text-field";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

type Source = {
  game?: string;
  viewer: string;
  valid(): boolean;
  readSet(signal: AbortSignal): Promise<LocalComparisonSet>;
};
type Props = Source & {
  owner: Document;
  localOnly: boolean;
  navigation: { back: (() => boolean) | undefined };
  onSelection(selected: boolean): void;
  renderResult(name: string, comparison: ReturnType<typeof compareRows>, change: () => void, mode?: LocalComparisonSet["raMode"], race?: { peer: string; key: string; remaining: number }, level?: number): ReactNode;
};


const styles = `
  [data-ac-match] { display:grid; gap:6px; padding:4px; font-size:15px; line-height:1.3; overflow-wrap:anywhere; }
  [data-ac-match] button.DialogButton { min-width:0; width:100%; min-height:36px; margin:0; padding:6px 10px;
    font-size:15px; white-space:normal; line-height:1.25; }
  .ac-match-card { display:flex; flex-wrap:wrap; align-items:center; gap:4px 12px; padding:9px 12px;
    border-radius:6px; background:linear-gradient(100deg,#203f4b,#193348); color:#e4f6ff; }
  .ac-match-card strong { font-size:17px; }
  .ac-match-group { display:grid; min-width:0; gap:4px; }
  .ac-match-group > strong { color:#b6cadd; font-size:14px; }
  .ac-match-list { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%, 228px),1fr));
    gap:6px; min-width:0; }
  .ac-match-list button.DialogButton { display:flex; align-items:center; text-align:left; gap:9px; }
  .ac-match-list button.DialogButton::after { content:"›"; margin-left:auto; opacity:.72; }
  [data-ac-match] button.DialogButton.ac-match-action { width:auto; justify-self:start; max-width:100%;
    padding-inline:16px; }
`;



export async function publishOpenSet(source: Source, signal: AbortSignal) {
  const { viewer, valid } = source;
  if (signal.aborted || !valid() || !await comparisonSyncEnabled(viewer)) return;
  if (signal.aborted || !valid()) return;
  const set = await source.readSet(signal);
  if (!signal.aborted && valid()) {
    for (const item of [set,...set.alternatives ?? []]) rememberRaceGame(viewer,item.key,source.game);
    await publish(viewer, set, () => !signal.aborted && valid());
  }
}

function FindPlayer({ viewer, owner, valid, select }: Pick<Props, "viewer" | "owner" | "valid"> & {
  select(player: ComparisonPlayer & { level?: number | undefined }): void;
}) {
  const [query, setQuery] = useState("");
  const [match, setMatch] = useState<CloudPlayer>();
  const [message, setMessage] = useState<NativeSteamMessage>();
  const [busy, setBusy] = useState(false);
  const current = useRef(0);
  const field = useRef<HTMLDivElement>(null);
  const action = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const hide = () => { if (owner.hidden) { current.current++; setBusy(false); setMatch(undefined); } };
    owner.addEventListener("visibilitychange", hide);
    return () => { current.current++; owner.removeEventListener("visibilitychange", hide); };
  }, [owner]);
  useLayoutEffect(() => requestDeckySteamGamepadFocusAfterMount(
    match ? action.current : field.current?.querySelector("input") ?? null
  ), [match]);

  async function submit() {
    if (busy || !valid() || owner.hidden) return;
    const value = query.trim();
    if (!validAcName(value) && !/^AC-[A-F0-9]{20}$/i.test(value)) return setMessage("acPlayersInvalidLookup");
    const token = ++current.current;
    const live = () => token === current.current && valid() && !owner.hidden;
    setBusy(true);
    setMessage(undefined);
    try {
      if (!await comparisonSyncEnabled(viewer)) { if (live()) setMessage("acCmpDisabled"); return; }
      if (!live()) return;
      if (match && match.relation !== "none") return select({ id: match.id, level: match.level, name: acDisplayName(match) });
      const response = await requestPlayers(viewer, match
        ? { action: "favorite", id: match.id } : { action: "find", query: value, stats: true });
      if (!live()) return;
      if (response.reason === "limited") return setMessage("acPlayersLimited");
      if (response.reason === "full") return setMessage("acPlayersFull");
      if (match) {
        if (response.updated) return select({ id: match.id, level: match.level, name: acDisplayName(match) });
        setMatch(undefined);
        return setMessage("acCmpUnavailable");
      }
      const found = response.player;
      if (!found || found.relation === "blocked") return setMessage("acPlayersNotFound");
      if (found.muted) return setMessage("acCmpMuted");
      setMatch(found);
    } catch { if (live()) setMessage("acCmpOffline"); }
    finally { if (live()) setBusy(false); }
  }
  return <DeckyModalScroll kind="achievement-details">
    <style>{styles}</style>
    <div data-ac-match="find">
      <div ref={field}>
        <DeckyTextField value={query} label={t("acPlayersFindInput")} autoComplete="off" autoCorrect="off"
          onChange={event => {
            current.current++; setBusy(false); setMessage(undefined);
            setMatch(undefined); setQuery(event.currentTarget.value);
          }} />
      </div>
      {match && <div className="ac-match-card">
        <strong>{acDisplayName(match)}</strong><AcLevel level={match.level} />
        <AcPlayerStatsStrip stats={match.stats} />
      </div>}
      {message && <div role="status">{t(message)}</div>}
      <DialogButton className="ac-match-action" ref={action} onClick={() => void submit()} aria-disabled={busy}>
        {t(busy ? "qamChecking" : !match ? "acPlayersSearch" : match.relation === "none" ? "acPlayersFollow" : "cmpButton")}
      </DialogButton>
    </div>
  </DeckyModalScroll>;
}

export function AcComparisonView(props: Props) {
  const { viewer, valid, localOnly, onSelection, owner, navigation, readSet } = props;
  const [picked, setPicked] = useState<ComparisonPlayer & { level?: number | undefined; relation?: "favorite" | "friend" }>();
  const [finding, setFinding] = useState(false);
  const [players, setPlayers] = useState<(ComparisonPlayer & { level?: number | undefined; relation: "favorite" | "friend" })[]>();
  const [result, setResult] = useState<{ key: string; rows: ReturnType<typeof compareRows>; mode: LocalComparisonSet["raMode"] }>();
  const [problem, setProblem] = useState<NativeSteamMessage>();
  const [attempt, retry] = useState(0);
  const first = useRef<HTMLDivElement | null>(null);
  const restore = useRef<string>();
  const leave = () => {
    restore.current = finding ? "find" : picked?.id;
    setFinding(false);
    setPlayers(undefined);
    setProblem(undefined);
    setResult(undefined);
    setPicked(undefined);
  };
  useLayoutEffect(() => {
    onSelection(!!picked || finding);
    navigation.back = () => {
      if (!picked && !finding) return false;
      leave();
      return true;
    };
    return () => { navigation.back = undefined; };
  }, [picked, finding, onSelection, navigation]);

  useEffect(() => {
    if (finding) return;
    const controller = new AbortController();
    const { signal } = controller;
    let running = false, epoch = 0;
    let local: LocalComparisonSet | undefined;
    async function refresh() {
      if (running || owner.hidden || signal.aborted) return;
      running = true;
      const request = ++epoch;
      const live = () => !signal.aborted && epoch === request && valid() && !owner.hidden;
      const fail = (message: NativeSteamMessage) => {
        if (live()) { setResult(undefined); setProblem(message); }
      };
      try {
        if (!await comparisonSyncEnabled(viewer)) return fail("acCmpDisabled");
        if (!live()) return;
        if (!picked) {
          const directory = await requestPlayers(viewer, { action: "read" });
          if (!live()) return;
          if (!directory.players) return fail("acCmpOffline");
          setProblem(undefined);
          setPlayers(directory.players.flatMap(p =>
            !p.muted && (p.relation === "favorite" || p.relation === "friend")
              ? [{ id: p.id, name: acDisplayName(p), level: p.level, relation: p.relation }] : []
          ).sort((a,b) => a.relation === b.relation ? a.name.localeCompare(b.name) : a.relation === "favorite" ? -1 : 1));
          return;
        }
        // Recheck the device and following status on every read. A refresh never sends
        // the selected player's data, unlock times, titles or provider credentials.
        if (!local) {
          local = await readSet(signal).catch(() => undefined);
          if (!live()) return;
          if (!local) return fail("acCmpNoSet");
          const error = await publish(viewer, local, live);
          if (error) { local = undefined; return fail(error); }
        }
        if (!live()) return;
        for (const set of [local, ...local.alternatives ?? []]) {
          const { key, total, bits } = set;
          const peer = await requestComparison(viewer, { action: "read", id: picked.id, key, total });
          if (!live()) return;
          if ("reason" in peer) {
            if (peer.reason === "missing") continue;
            return fail(errors[peer.reason]);
          }
          if (!("bits" in peer)) return fail("acCmpUnavailable");
          const rows = compareRows(comparisonRows(set, bits), comparisonRows(set, peer.bits), false);
          setProblem(undefined);
          rememberRaceGame(viewer,key,props.game);
          setResult({ key, rows, mode: set.raMode });
          return;
        }
        fail("acCmpMissing");
      } catch {
        fail(picked ? "acCmpUnavailable" : "acCmpOffline");
      } finally { if (request === epoch) running = false; }
    }
    function visibility() {
      if (owner.hidden) {
        ++epoch;
        running = false;
        local = undefined;
        setResult(undefined);
        setPlayers(undefined);
        setProblem(undefined);
      } else void refresh();
    }
    setProblem(undefined);
    setResult(undefined);
    setPlayers(undefined);
    void refresh();
    const timer = picked ? window.setInterval(refresh, 30000) : undefined;
    owner.defaultView?.addEventListener("focus", refresh);
    owner.addEventListener("visibilitychange", visibility);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      owner.defaultView?.removeEventListener("focus", refresh);
      owner.removeEventListener("visibilitychange", visibility);
    };
  }, [owner, viewer, valid, readSet, picked, finding, attempt]);

  useLayoutEffect(() => {
    if ((!players && !problem) || (!localOnly && !picked && !restore.current)) return;
    restore.current = undefined;
    return requestDeckySteamGamepadFocusAfterMount(first.current);
  }, [players, problem, picked, localOnly]);

  if (finding) return <FindPlayer viewer={viewer} owner={owner} valid={valid}
    select={player => { setFinding(false); setPicked(player); }} />;
  if (picked && result && !owner.hidden) return <>{props.renderResult(picked.name, result.rows, leave, result.mode,
    picked.relation==="friend"
      ? {peer:picked.id,key:result.key,remaining:result.rows.groups.neither.length} : undefined, picked.level)}</>;
  if (!problem && (picked || !players)) return <div role="status">{t("qamChecking")}</div>;
  const target = restore.current === "find" ? undefined : players?.find(p => p.id === restore.current) ?? players?.[0];
  return <DeckyModalScroll kind="achievement-details">
    <style>{styles}</style>
    <div data-ac-match={picked ? "player" : "players"}>
      {(problem || !players?.length) && <div className="ac-match-card">
        {picked && <strong>{picked.name} <AcLevel level={picked.level} /></strong>}
        <div role="status">{t(problem ?? "acCmpEmpty")}</div>
      </div>}
      {!problem && players && (["favorite", "friend"] as const).map(relation => {
        const group = players.filter(p => p.relation === relation);
        if (!group.length) return null;
        const label = t(relation === "favorite" ? "acPlayersFollowing" : "acPlayersFriends");
        return <div key={relation} role="group" aria-label={label} className="ac-match-group">
          <strong>{label}</strong>
          <div className="ac-match-list">
            {group.map(p => <DialogButton key={p.id} ref={target === p ? first : undefined}
              onClick={() => setPicked(p)}><span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.name}</span><AcLevel level={p.level} /></DialogButton>)}
          </div>
        </div>;
      })}
      {!problem && !picked && <DialogButton className="ac-match-action" ref={!target ? first : undefined}
        onClick={() => setFinding(true)}>{t("acPlayersFind")}</DialogButton>}
      {problem && <DialogButton className="ac-match-action" ref={first} onClick={() => {
        restore.current = picked?.id ?? "refresh";
        retry(n => n + 1);
      }}>{t("acCmpRefresh")}</DialogButton>}
    </div>
  </DeckyModalScroll>;
}
