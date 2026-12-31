import { ComparisonHeading, ResultPanel } from "./ac-comparison-results";
import type { networkComparison } from "./ac-network-comparison";
import { comparisonSet, consoleComparisonSet, retroComparisonSet, verifySteamSet, type ComparisonProjection } from "./ac-comparison-set";
import { AcComparisonView, publishOpenSet } from "./ac-comparison-view";
import { MilestoneGate, openMilestoneHistory } from "./decky-milestone-stats";
import { emptyMilestones } from "./decky-milestones";
import { steamGameMilestones } from "./decky-steam-game-milestones";
import { DialogButton } from "@decky/ui";
import { readLibraryOption, subscribeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import { useSyncExternalStore, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckyProviderConfigs } from "./providers/provider-config-store";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
import { DeckyTextField } from "./decky-text-field";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import type { NativeAchievementPinTarget, NativeAchievementRow } from "./decky-native-achievement-actions";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { compareRows, loadFollowing, raRows, steamRows, type ComparisonPlayer } from "./decky-comparison-model";
import { nativeSteamText as t } from "./native-localization";

type Result = ReturnType<typeof compareRows>;
interface Scope {
  subscribe?(listener: () => void): () => void;
  network?: ReturnType<typeof networkComparison>;
  console?: { provider: string; read(): ComparisonProjection | undefined };
  readSets?(): NativeRetroAchievementsProjection[];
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
  appStore?: { GetAppOverviewByAppID?(appId: number): { display_name?: string } | undefined };
  friendStore?: {
    currentUserSteamID?: { ConvertTo64BitString(): string };
    allFriends?: readonly { display_name: string; steamid64: string }[];
  };
  SteamClient?: { Apps: {
    GetMyAchievementsForApp(appId: string): Promise<Parameters<typeof steamRows>[0]>;
    GetFriendAchievementsForApp(appId: string, id: string): Promise<Parameters<typeof steamRows>[0]>;
  } };
}

function comparisonSource(scope: Scope, owner?: Document) {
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
  async function localSet(signal: AbortSignal) {
    signal.throwIfAborted();
    if (!valid()) throw Error("Session changed");
    if (ra) return retroComparisonSet(scope.readSets?.() ?? sets, ra.mode);
    if (scope.console) {
      const projection = scope.console.read();
      if (!projection) throw Error("Missing progress");
      const provider = scope.console.provider;
      if (network?.provider === "xbox-network") {
        const { title, rows } = await network.completeXbox(signal, valid);
        return comparisonSet(provider, title, "standard", rows);
      }
      return consoleComparisonSet(provider, projection, scope.selectedSet, network?.psnBase);
    }
    const own = await steam.SteamClient!.Apps.GetMyAchievementsForApp(app);
    if (!valid()) throw Error("Session changed");
    const rows = steamRows(own, scope.steamSchema, scope.selectedSet);
    verifySteamSet(scope.steamSchema, scope.selectedSet, rows);
    return comparisonSet("steam", app, "standard", rows);
  }
  const game = ra?.title || steam.appStore?.GetAppOverviewByAppID?.(scope.appId)?.display_name || "";
  return { friends, compare, valid, scope, ra, network, game, localSet, owner, back: undefined as (() => boolean) | undefined };
}

type Source = ReturnType<typeof comparisonSource>;
// The Steam modal is a separate React root. A provider unlink or account
// change must also unmount cached names/results when no request is in flight.
function Compare({ source }: { source: Source }) {
  const [expired, expire] = useState(false);
  useEffect(() => {
    if (expired) return;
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
  if (expired || !source.valid()) return <p role="status">{t("cmpUnavailable")}</p>;
  return <CompareSession source={source} />;
}

function CompareSession({ source }: { source: Source }) {
  const localOnly = !!source.scope.console && !source.network;
  const [cloud, setCloud] = useState(localOnly);
  const [selected, setSelected] = useState(false);
  const tab = useRef<HTMLDivElement | null>(null);
  const mode = cloud ? "players" : "friends";
  useLayoutEffect(() => !selected && !localOnly ? requestDeckySteamGamepadFocusAfterMount(tab.current) : undefined,
    [selected, localOnly]);
  return <>
    {!localOnly && !selected && <DeckyModalTabs label={t("cmpTitle")}
      tabs={[{ id: "friends", label: t("acCmpFriends") }, { id: "players", label: t("acPlayersTitle") }]}
      active={mode} setButton={(id, node) => { if (id === mode && node) tab.current = node; }}
      onSelect={id => setCloud(id === "players")} onFocusTab={id => setCloud(id === "players")} />}
    {cloud ? <AcComparisonView game={source.game} owner={source.owner ?? document} viewer={source.scope.viewer} readSet={source.localSet} valid={source.valid}
      navigation={source} onSelection={setSelected} localOnly={localOnly}
      renderResult={(name, result, change, mode, race, level) =>
        <ResultPanel viewer={source.scope.viewer} xbox={source.network?.provider === "xbox-network" || source.scope.console?.provider === "xenia"} resolve={source.scope.resolve} valid={source.valid} name={name} result={result} change={change} mode={mode} race={race} level={level} shared />} />
      : <ProviderCompare source={source} onSelection={setSelected} />}
  </>;
}

function ProviderCompare({ source, onSelection }: { source: Source; onSelection(selected: boolean): void }) {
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
      }
    };
    void load().catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [player, players, attempt, source]);
  useEffect(() => {
    if (error && player) return requestDeckySteamGamepadFocusAfterMount(first.current);
    return undefined;
  }, [players, player, error]);
  const change = () => { setPlayer(undefined); setResult(undefined); setError(false); setSearch(""); };
  useLayoutEffect(() => {
    onSelection(!!player);
    source.back = () => {
      if (!player) return false;
      change();
      return true;
    };
    return () => { source.back = undefined; };
  }, [source, player, onSelection]);
  if (error) return <>
    <p>{t(source.network && player ? "cmpNoSharedData" : "cmpUnavailable")}</p>
    <DialogButton ref={first} onClick={() => retry(n => n + 1)}>{t("qamGamesRetry")}</DialogButton>
  </>;
  if (!players || (player && !result)) return <div>{t("qamStateLoadingAchievements")}</div>;
  if (result && player) return <ResultPanel viewer={source.scope.viewer} xbox={source.network?.provider === "xbox-network" || source.scope.console?.provider === "xenia"} resolve={source.scope.resolve} valid={source.valid} name={player.name} result={result} change={change} mode={source.ra?.mode} />;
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
  const latest = useRef(scope);
  latest.current = scope;
  const mode = scope.sets[0]?.mode;
  // Publish once the current page settles. This also covers a player who never
  // opens Compare. No network lookups run for private-only or offline accounts.
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const sync = () => {
      const current = latest.current;
      if (!ref.current?.isConnected || !current.current()) return;
      const source = comparisonSource(current);
      void publishOpenSet({ game: source.game, viewer: current.viewer, valid: source.valid, readSet: source.localSet },
        controller.signal).catch(() => { /* An explicit comparison retries and reports errors. */ });
    };
    const timer = window.setTimeout(sync, 900);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [enabled, scope.viewer, scope.appId, scope.selectedSet, scope.console?.provider, mode]);
  useLayoutEffect(() => {
    if (!banner) return;
    banner(true);
    return () => banner(false);
  }, [banner]);
  function open() {
    const origin = ref.current;
    if (!origin || opened.current || !scope.current()) return;
    const source = comparisonSource(scope, origin.ownerDocument);
    opened.current = true;
    openDeckyStandardModal({
      title: t("cmpTitle"), closeLabel: t("close"), viewportSafe: true, fitSteamContent: true, wide: true,
      renderTitle: close => <ComparisonHeading game={source.game} back={() => { if (!source.back?.()) close(); }} />,
      renderContent: () => <Compare source={source} />,
      onBack: () => source.back?.() ?? false,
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
    {!scope.network && !scope.console && <MilestoneGate><GameMilestonesButton scope={scope} style={style} /></MilestoneGate>}
    {enabled && <DialogButton ref={ref} data-ac-compare={banner ? "banner" : "toolbar"} aria-label={t("cmpTitle")}
      onClick={open} onOKActionDescription={t("cmpTitle")} style={style}>
    <svg width="1.15em" height="1.15em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="9" cy="8" r="4" /><path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 4a4 4 0 0 1 0 8m2 2c3 1 4 3 4 6" />
    </svg>{t(banner ? "cmpHeadToHead" : "cmpButton")}
    </DialogButton>}
  </>;
}
