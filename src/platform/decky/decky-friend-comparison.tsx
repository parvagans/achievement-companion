import { nativeSteamTrophyGrade } from "./native-localization";
import type { networkComparison } from "./ac-network-comparison";
import { formatNativeAchievementUnlockTime, useAchievementDateLocale } from "./decky-native-achievement-dates";
import { MilestoneGate, openMilestoneHistory } from "./decky-milestone-stats";
import { emptyMilestones } from "./decky-milestones";
import { steamGameMilestones } from "./decky-steam-game-milestones";
import { DialogButton, Focusable } from "@decky/ui";
import { readLibraryOption, subscribeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import { useSyncExternalStore, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckyProviderConfigs } from "./providers/provider-config-store";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { DeckyTextField } from "./decky-text-field";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { isAchievementPinned, pinAchievement, unpinAchievement } from "./decky-game-overview-preferences";
import type { NativeAchievementPinTarget, NativeAchievementRow } from "./decky-native-achievement-actions";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { compareRows, filters, loadFollowing, raRows, steamRows, type ComparisonFilter, type ComparisonPlayer, type ComparedRow } from "./decky-comparison-model";
import { nativeSteamText as t, formatNativeSteamPercent } from "./native-localization";

type Result = ReturnType<typeof compareRows>;
interface Scope {
  subscribe?(listener: () => void): () => void;
  network?: ReturnType<typeof networkComparison>;
  appId: number;
  viewer: string;
  sets: NativeRetroAchievementsProjection[];
  reveal: boolean;
  steamSchema: unknown;
  selectedSet: number | undefined;
  current(): boolean;
  resolve(row: NativeAchievementRow): NativeAchievementPinTarget | undefined;
}
interface SteamFriends {
  friendStore?: {
    currentUserSteamID?: { ConvertTo64BitString(): string };
    allFriends?: readonly { display_name: string; steamid64: string }[];
  };
  SteamClient?: { Apps: {
    GetMyAchievementsForApp(appId: string): Promise<Parameters<typeof steamRows>[0]>;
    GetFriendAchievementsForApp(appId: string, id: string): Promise<Parameters<typeof steamRows>[0]>;
  } };
}

function comparisonSource(scope: Scope) {
  const { sets, viewer, reveal, network } = scope;
  const app = String(scope.appId);
  const steam = globalThis as SteamFriends;
  const ra = sets[0];
  const username = ra && readDeckyProviderConfigs().retroAchievements?.username;
  function valid() {
    return scope.current() && steam.friendStore?.currentUserSteamID?.ConvertTo64BitString() === viewer
      && (!ra || Boolean(username && readDeckyProviderConfigs().retroAchievements?.username === username));
  }
  async function request(args: Record<string, unknown>) {
    if (!valid()) throw Error("Session changed");
    const result = await callDeckyBackendMethod<unknown>("compare_ra_achievements", { viewer: username, ...args });
    if (result == null || !valid()) throw Error("Comparison unavailable");
    return result;
  }
  async function friends(signal: AbortSignal, more = false) {
    if (!valid()) throw Error("Session changed");
    if (network) return network.friends(signal, valid, more);
    if (!ra) return (steam.friendStore?.allFriends ?? [])
      .filter(f => f.steamid64 !== viewer && /^\d{17}$/.test(f.steamid64) && f.display_name)
      .map(f => ({ id: f.steamid64, name: f.display_name }));
    return loadFollowing(offset => request({ action: "following", offset }), signal);
  }
  async function compare(player: ComparisonPlayer, signal: AbortSignal) {
    if (!valid()) throw Error("Session changed");
    if (network) return network.compare(player, signal, valid);
    if (!ra) {
      const apps = steam.SteamClient!.Apps;
      const [own, peer] = await Promise.all([apps.GetMyAchievementsForApp(app), apps.GetFriendAchievementsForApp(app, player.id)]);
      if (!valid()) throw Error("Session changed");
      return compareRows(steamRows(own, scope.steamSchema, scope.selectedSet), steamRows(peer, scope.steamSchema, scope.selectedSet), reveal);
    }
    const theirs = [];
    for (const set of sets) {
      signal.throwIfAborted();
      const response = await request({ action: "game", game: set.raGameId, user: player.id });
      theirs.push(...raRows(set, response));
    }
    return compareRows(sets.flatMap(set => raRows(set)), theirs, reveal);
  }
  return { friends, compare, valid, scope, ra, network };
}

type Source = ReturnType<typeof comparisonSource>;
const ellipsis: CSSProperties = { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const accents = ["#9be065", "#6bd5ff"] as const;

function Progress({ name, count, points, result, color, xbox }: {
  name: string; count: number; points: number; result: Result; color: string; xbox: boolean;
}) {
  return <div style={{ flex: 1, minWidth: 0 }}>
    <div style={{ display: "flex", gap: 6, alignItems: "baseline" }}>
      <b style={{ ...ellipsis, flex: 1 }}>{name}</b>
      <span>{count} / {result.total}</span>
      <b style={{ color }}>{formatNativeSteamPercent(count / result.total)}</b>
    </div>
    <div style={{ height: 6, borderRadius: 4, overflow: "hidden", background: "#080f1c99", marginTop: 6 }}>
      <div style={{ width: count * 100 / result.total + "%", height: "100%", background: color }} />
    </div>
    {result.possible > 0 && <div style={{ fontSize: 13, marginTop: 3 }}>{t(xbox ? "xeniaGamerscore" : "points")} · {points} / {result.possible}</div>}
  </div>;
}

function comparisonClock(locale?: string) {
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", second: "2-digit" });
  return {
    date: (time: number) => formatNativeAchievementUnlockTime(time, locale, undefined, true),
    time: (time: number) => clock.format(time * 1000),
  };
}

function Status({ earned, time, color, clock }: { earned: boolean; time: number; color: string; clock: ReturnType<typeof comparisonClock> }) {
  const date = earned && clock.date(time);
  return <span style={{ textAlign: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
    <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: earned ? color : "inherit" }}>
      {earned ? "✓" : "—"} {date}
    </span>
    {date ? <time dateTime={new Date(time * 1000).toISOString()}>{clock.time(time)}</time>
      : t(earned ? "qamHomeUnlocked" : "qamGamesLocked")}
  </span>;
}

const columns: CSSProperties = { display: "grid", gridTemplateColumns: "minmax(0,1fr) repeat(2, 17%)", padding: "5px 9px", gap: 6, alignItems: "center" };
function Achievement({ source, row, more, clock }: { clock: ReturnType<typeof comparisonClock>; source: Source; row: ComparedRow; more: (() => void) | undefined }) {
  const { mine, friend } = row;
  const target = !mine.bAchieved ? source.scope.resolve(mine) : undefined;
  const [pinned, setPinned] = useState(() => !!target && isAchievementPinned(target, target.achievementId));
  function toggle() {
    if (!target || !source.valid()) return;
    const live = source.scope.resolve(mine);
    if (!live || live.gameId !== target.gameId || live.accountId !== target.accountId || live.mode !== target.mode) return;
    if (isAchievementPinned(live, live.achievementId)) unpinAchievement(live, live.achievementId);
    else pinAchievement(live, live.achievementId, live.mode);
    setPinned(isAchievementPinned(live, live.achievementId));
  }
  return <Focusable tabIndex={0} noFocusRing {...{ focusable: true }} onGamepadFocus={() => more?.()} role={target ? "button" : "group"} data-ac-comparison-row=""
    {...(target ? { onClick: toggle, onActivate: toggle, onOKActionDescription: t(pinned ? "unpin" : "pin") } : {})}
    style={{ ...columns, borderRadius: 5, marginBottom: 5, minHeight: 54, background: "#ffffff12", fontSize: 15 }}>
    <div style={{ display: "flex", gap: 9, alignItems: "center", overflowWrap: "anywhere", minWidth: 0 }}>
      {mine.strImage && <img width={42} height={42} loading="lazy" src={mine.strImage} alt="" style={{ borderRadius: 4, flex: "none", filter: mine.bAchieved ? undefined : "grayscale(1)" }} />}
      <div><b>{mine.trophyGrade && nativeSteamTrophyGrade(mine.trophyGrade) + " · "}{mine.strName || t("hiddenAchievement")}</b>
        {pinned && <strong style={{ color: accents[0] }}> · {t("pinned")}</strong>}
        {mine.strDescription && <div style={{ fontSize: 13, opacity: .88 }}>{mine.strDescription}</div>}</div>
    </div>
    <Status clock={clock} earned={mine.bAchieved} time={mine.rtUnlocked} color={accents[0]} />
    <Status clock={clock} {...friend} color={accents[1]} />
  </Focusable>;
}

function ResultPanel({ source, result, name, change }: { source: Source; result: Result; name: string; change(): void }) {
  const [filter, setFilter] = useState<ComparisonFilter>(() => filters.find(k => result.groups[k].length > 0) ?? "theirs");
  const [limit, setLimit] = useState(40);
  const rows = result.groups[filter];
  const { locale, readLocale } = useAchievementDateLocale();
  const clock = useMemo(() => comparisonClock(locale), [locale]);
  const active = useRef<HTMLDivElement | null>(null);
  useEffect(() => requestDeckySteamGamepadFocusAfterMount(active.current), []);
  const select = (k: ComparisonFilter) => { if (filter !== k) { setFilter(k); setLimit(40); } };
  const labels = { theirs: t("cmpTheirs"), mine: t("cmpMine"), both: t("cmpBoth"), neither: t("cmpNeither") };
  return <>
    <div style={{ display: "flex", gap: 22, padding: "6px 12px", marginBottom: 6, flex: "none", borderRadius: 7, fontSize: 16,
      background: "linear-gradient(112deg,#32493b,#182e42 65%,#214862)" }}>
      <Progress xbox={source.network?.provider === "xbox-network"} name={t("cmpYou")} color={accents[0]} count={result.mine} points={result.myPoints} result={result} />
      <Progress xbox={source.network?.provider === "xbox-network"} name={name} color={accents[1]} count={result.theirs} points={result.theirPoints} result={result} />
    </div>
    <DeckyModalTabs label={t("cmpTitle")} tabs={filters.map(id => ({ id, label: labels[id] + " (" + result.groups[id].length + ")" }))}
      active={filter} onSelect={select} onFocusTab={select} setButton={(k, node) => { if (k === filter && node) active.current = node; }} />
    <style>{`
      [data-ac-comparison-row].gpfocus, [data-ac-comparison-row]:hover {
        box-shadow: inset 0 0 0 2px #c3ebff;
        background: linear-gradient(110deg,#325775,#253e50) !important;
      }
      [data-ac-compare-switch].gpfocus { color: white; background: #35566d; }
    `}</style>
    <div ref={readLocale} style={{ ...columns, paddingBlock: 0, marginBottom: 4, fontSize: 14, flex: "none" }}>
      <Focusable data-ac-compare-switch="" tabIndex={0} role="button" onClick={change} onActivate={change}
        onOKActionDescription={t("cmpSwitch")} style={{ justifySelf: "start", cursor: "pointer", padding: "3px 6px", borderRadius: 3 }}>
        {t("cmpSwitch")} ▾
      </Focusable>
      <b style={{ textAlign: "center", color: accents[0] }}>{t("cmpYou")}</b>
      <b style={{ ...ellipsis, textAlign: "center", color: accents[1] }}>{name}</b>
    </div>
    <DeckyModalScroll key={filter} kind="achievement-details">
      {rows.length === 0 && <div>{t("qamStateNoAchievementFilter")}</div>}
      {rows.slice(0, limit).map((row, i) => <Achievement key={row.mine.strID} row={row} source={source} clock={clock}
        more={i === limit - 5 && limit < rows.length ? () => setLimit(n => n + 40) : undefined} />)}
      {rows.length > limit && <DialogButton onClick={() => setLimit(limit + 40)}>{t("qamStatsMore")}</DialogButton>}
    </DeckyModalScroll>
  </>;
}

// The Steam modal is a separate React root. A provider unlink or account
// change must also unmount cached names/results when no request is in flight.
function Compare({ source }: { source: Source }) {
  const [expired, expire] = useState(false);
  useEffect(() => {
    if (expired || !source.network) return;
    const check = () => { if (!source.valid()) expire(true); };
    const unsubscribe = source.scope.subscribe?.(check);
    // Steam account changes can occur outside the achievement store.
    const timer = setInterval(check, 1000);
    window.addEventListener("focus", check);
    return () => {
      unsubscribe?.();
      clearInterval(timer);
      window.removeEventListener("focus", check);
    };
  }, [source, expired]);
  if (expired || (source.network && !source.valid())) return <p role="status">{t("cmpUnavailable")}</p>;
  return <CompareSession source={source} />;
}

function CompareSession({ source }: { source: Source }) {
  const [players, setPlayers] = useState<ComparisonPlayer[]>();
  const more = useRef(false);
  const [search, setSearch] = useState("");
  const [player, setPlayer] = useState<ComparisonPlayer>();
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState(false);
  const [attempt, retry] = useState(0);
  const first = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setError(false);
    if (!player && players) return;
    const load = async () => {
      if (player) {
        const data = await source.compare(player, signal);
        if (!signal.aborted) setResult(data);
      } else {
        const list = await source.friends(signal, more.current);
        if (signal.aborted) return;
        setPlayers(list.sort((a, b) => a.name.localeCompare(b.name)));
        if (list.length === 1 && !source.network?.hasMore() && !more.current) setPlayer(list[0]);
      }
    };
    void load().catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [player, players, attempt, source]);
  useEffect(() => {
    if ((!player && players) || error) return requestDeckySteamGamepadFocusAfterMount(first.current);
    return undefined;
  }, [players, player, error]);
  const change = () => { setPlayer(undefined); setResult(undefined); setError(false); setSearch(""); };
  if (error) return <>
    <p>{t(source.network && player ? "cmpNoSharedData" : "cmpUnavailable")}</p>
    <DialogButton ref={first} onClick={() => retry(n => n + 1)}>{t("qamGamesRetry")}</DialogButton>
    {player && <DialogButton onClick={change}>{t("cmpSwitch")}</DialogButton>}
  </>;
  if (!players || (player && !result)) return <div>{t("qamStateLoadingAchievements")}</div>;
  if (result && player) return <ResultPanel source={source} name={player.name} result={result} change={change} />;
  const matches = players.filter(p => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return <>
    <div style={{ fontSize: 15, marginBottom: 6 }}>{t(source.ra ? "cmpFollowing" : source.network?.provider === "psn" ? "cmpPsn" : source.network ? "cmpXbox" : "cmpSteam")}</div>
    {(players.length > 8 || source.ra) && <DeckyTextField value={search} onChange={event => setSearch(event.currentTarget.value)}
      placeholder={t(source.ra ? "cmpEnter" : "cmpSwitch")} />}
    <DeckyModalScroll kind="achievement-details">
      {matches.map((p, index) => <DialogButton key={p.id} ref={index === 0 ? first : undefined}
        style={{ marginTop: 5 }} onClick={() => setPlayer(p)}>{p.name}</DialogButton>)}
      {!matches.length && <div style={{ marginBlock: 8 }}>
        {t(!players.length && source.network?.hadFriends() ? "cmpProfilesHidden" : "cmpEmpty")}
      </div>}
      {source.network?.hasMore() && <DialogButton ref={!matches.length ? first : undefined} onClick={() => {
        more.current = true;
        setPlayers(undefined);
      }}>{t("mileMore")}</DialogButton>}
      {source.ra && /^[a-zA-Z0-9_.-]{1,64}$/.test(search.trim()) && !matches.some(p => p.name.toLowerCase() === search.trim().toLowerCase()) &&
        <DialogButton onClick={() => setPlayer({ id: search.trim(), name: search.trim() })}>{t("cmpButton")} · {search.trim()}</DialogButton>}
    </DeckyModalScroll>
  </>;
}

function GameMilestonesButton({ scope, style }: { scope: Scope; style: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  async function open() {
    const origin = ref.current;
    const runtime = globalThis as SteamFriends;
    const valid = () => origin?.isConnected && scope.current()
      && runtime.friendStore?.currentUserSteamID?.ConvertTo64BitString() === scope.viewer;
    if (!origin || busy.current || !valid()) return;
    busy.current = true;
    const restore = () => {
      busy.current = false;
      if (origin.isConnected) requestDeckySteamGamepadFocusAfterMount(origin);
    };
    try {
      const sets = scope.sets;
      const rows = sets.length ? sets.flatMap(set => raRows(set).map(row => ({
        ...row, strID: set.raGameId + ":" + row.strID,
      }))) : steamRows(await runtime.SteamClient!.Apps.GetMyAchievementsForApp(String(scope.appId)),
        scope.steamSchema, scope.selectedSet);
      if (!valid()) { busy.current = false; return; }
      const result = steamGameMilestones({ result: 1, data: { rgAchievements: rows } },
        sets.length ? "retroachievements" : "steam");
      openMilestoneHistory({ ...emptyMilestones(), recent: result?.recent ?? [] }, restore, t("mileGame"));
    } catch {
      if (!valid()) { busy.current = false; return; }
      openDeckyStandardModal({ title: t("mileGame"), closeLabel: t("close"), viewportSafe: true,
        renderContent: () => <div>{t("cmpUnavailable")}</div>, onClose: restore });
    }
  }
  return <DialogButton ref={ref} data-ac-game-history="" aria-label={t("mileGame")}
    onClick={() => void open()} onOKActionDescription={t("mileGame")} style={style}>{t("milestones")}</DialogButton>;
}

export function FriendComparisonButton({ scope, banner }: { scope: Scope; banner?: (shown: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);
  const readEnabled = () => readLibraryOption(scope.viewer, "comparisons");
  const enabled = useSyncExternalStore(subscribeNativeGlobalStatsPreference, readEnabled, readEnabled);
  useLayoutEffect(() => {
    if (!banner) return;
    banner(true);
    return () => banner(false);
  }, [banner]);
  function open() {
    const origin = ref.current;
    if (!origin || opened.current || !scope.current()) return;
    const source = comparisonSource(scope);
    const mode = source.ra?.mode;
    const subtitle = source.ra ? " · " + (mode === "hardcore" ? t("emulatorToastHardcore") : mode === "softcore" ? t("emulatorToastSoftcore") : t("qamBoth")) : "";
    opened.current = true;
    openDeckyStandardModal({
      title: t("cmpTitle") + subtitle, closeLabel: t("close"), viewportSafe: true, fitSteamContent: true, wide: true,
      renderContent: () => <Compare source={source} />,
      onClose: () => {
        opened.current = false;
        if (origin.isConnected) requestDeckySteamGamepadFocusAfterMount(origin);
      },
    });
  }
  const style: CSSProperties = { display: "inline-flex", alignItems: "center", justifyContent: "center", gap: ".4em",
      fontSize: banner ? ".8125rem" : ".875rem", lineHeight: "1.0625rem", padding: "0 .7em", minWidth: 0, borderRadius: 2,
      height: banner ? "2.25rem" : "1.85rem", width: "auto", flex: "none", whiteSpace: "nowrap" };
  return <>
    {!scope.network && <MilestoneGate><GameMilestonesButton scope={scope} style={style} /></MilestoneGate>}
    {enabled && <DialogButton ref={ref} data-ac-compare={banner ? "banner" : "toolbar"} aria-label={t("cmpTitle")}
      onClick={open} onOKActionDescription={t("cmpTitle")} style={style}>
    <svg width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="9" cy="8" r="4" /><path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4a4 4 0 0 1 0 8m2 2c3 1 4 3 4 6" />
    </svg>{t(banner ? "cmpHeadToHead" : "cmpButton")}
    </DialogButton>}
  </>;
}
