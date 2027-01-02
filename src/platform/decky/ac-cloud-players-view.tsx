import { acDisplayName } from "./ac-player-name";
import { openPlayer } from "./ac-player-dialog";
import { usePublicPlayerStats } from "./ac-profile-stats";
import { AcPlayerStatsStrip } from "./ac-player-stats-strip";
import { WeekendSprintBadge } from "./ac-sprint-badge";
import { AcLevel } from "./ac-level";
import { useQuickAccessVisible } from "@decky/api";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { requestPlayers, type CloudPlayer, type PlayerCommand, type PlayerResult } from "./ac-cloud-players";
import { validAcName, type AcProfile } from "./ac-cloud-profile";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyTextField } from "./decky-text-field";
import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";

type Props = { viewer: string; theme: AchievementCompanionTheme; profile: AcProfile; onBack: () => void };
type ReportReason = Extract<PlayerCommand, { action: "report" }>["reason"];
type PlayerAction = "favorite" | "remove" | "block" | "unblock" | "mute" | "unmute";
type Action = PlayerAction | ReportReason | "find" | "search" | "safety" | "refresh" | "report" | `player-${string}`;
type ListPage = "ac-cloud-players" | "ac-cloud-find" | "ac-cloud-blocked";
type ListRoute = { page: ListPage; preferred?: Action };
type PlayerRoute = { page: "ac-cloud-player" | "ac-cloud-report"; from: ListPage; player: CloudPlayer; preferred?: Action };
type Route = ListRoute | PlayerRoute;

const reasons = {
  abuse: "acPlayersReportAbuse", impersonation: "acPlayersReportImpersonation",
  contact: "acPlayersReportContact", other: "acPlayersReportOther",
} as const satisfies Record<ReportReason, NativeSteamMessage>;

const errors = {
  unavailable: "acPlayersError", limited: "acPlayersLimited",
  duplicate: "acPlayersDuplicate", full: "acPlayersFull", restricted: "acPlayersRestricted",
} as const satisfies Record<NonNullable<PlayerResult["reason"]>, NativeSteamMessage>;

function readDirectory(result: PlayerResult): CloudPlayer[] {
  if (!result.players) throw new Error("Missing AC players list");
  return result.players;
}

export function AcCloudPlayersView({ viewer, theme, profile, onBack }: Props) {
  const [route, setRoute] = useState<Route>({ page: "ac-cloud-players" });
  const [directory, setDirectory] = useState<CloudPlayer[]>();
  const [query, setQuery] = useState("");
  const [confirm, setConfirm] = useState<Action>();
  const [operation, setOperation] = useState<PlayerCommand["action"]>();
  const [feedback, setFeedback] = useState<NativeSteamMessage>();
  const [reported, setReported] = useState(false);
  const active = useRef(false);
  const mounted = useRef(false);
  const visibilityEpoch = useRef(0);
  const needsRead = useRef(true);
  const visible = useQuickAccessVisible();
  const busy = operation !== undefined;

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function showProfile(peer:CloudPlayer, from:"ac-cloud-players"|"ac-cloud-find") {
    const manage = () => setRoute({page:"ac-cloud-player",player:peer,from});
    if (peer.relation === "blocked" || peer.muted) return manage();
    openPlayer(viewer,{id:peer.id,name:acDisplayName(peer), manage},
      globalThis.document?.activeElement as HTMLElement, () => { needsRead.current=true; setDirectory(undefined); });
  }

  const run = useCallback(async (command: PlayerCommand) => {
    if (active.current || !mounted.current) return;
    const epoch = visibilityEpoch.current;
    const currentView = () => mounted.current && epoch === visibilityEpoch.current;
    active.current = true;
    setOperation(command.action);
    setConfirm(undefined);
    setFeedback(undefined);
    try {
      const result = await requestPlayers(viewer, command);
      if (!currentView()) return;
      if (result.reason) {
        if (command.action === "read") setDirectory(undefined);
        setFeedback(command.action === "find" && result.reason === "unavailable"
          ? "acPlayersNotFound" : errors[result.reason]);
        return;
      }
      if (command.action === "read") {
        setDirectory(readDirectory(result));
        return;
      }
      if (command.action === "find") {
        if (!result.player) throw new Error("Missing AC player lookup result");
        showProfile(result.player,"ac-cloud-find");
        return;
      }
      if (!result.updated) throw new Error("Missing AC player update result");
      if (command.action === "report") {
        setReported(true);
        return;
      }

      // Reload both lists after a write since following can become mutual.
      let updated: CloudPlayer[] | undefined;
      try { updated = readDirectory(await requestPlayers(viewer, { action: "read" })); }
      finally {
        if (currentView()) {
          setDirectory(updated);
          setRoute(current => {
            if (!("player" in current)) return current;
            const player = updated?.find(item => item.id === current.player.id);
            if (!player || player.relation === "blocked" || command.action === "unblock"
              || (current.from === "ac-cloud-blocked" && !player.muted)) {
              return { page: current.from, preferred: current.from === "ac-cloud-find" ? "search" :
                current.from === "ac-cloud-players" ? "find" : `player-${current.player.id}` };
            }
            return { ...current, player };
          });
          setFeedback(updated ? "acPlayersUpdated" : "acPlayersError");
        }
      }
    } catch {
      if (currentView()) {
        if (command.action === "read") setDirectory(undefined);
        setFeedback("acPlayersError");
      }
    } finally {
      active.current = false;
      if (mounted.current) setOperation(undefined);
    }
  }, [viewer]);

  useEffect(() => {
    if (visible) return;
    // Drop the current lookup and previews as soon as the menu closes.
    visibilityEpoch.current++;
    needsRead.current = true;
    setRoute({ page: "ac-cloud-players" });
    setDirectory(undefined);
    setQuery("");
    setConfirm(undefined);
    setFeedback(undefined);
    setReported(false);
  }, [visible]);

  useEffect(() => {
    if (visible && !busy && needsRead.current) {
      needsRead.current = false;
      void run({ action: "read" });
    }
  }, [busy, run, visible]);

  function navigate(next: Route) {
    setFeedback(undefined);
    setReported(false);
    setConfirm(undefined);
    setRoute(next);
  }

  const { page } = route;
  const player = "player" in route ? route.player : undefined;
  const stats = usePublicPlayerStats(viewer, page === "ac-cloud-player" ? player : undefined, visible);
  const players = directory ?? [];
  const rows: AcCloudRow<Action>[] = [];

  function confirmRow(action: Action, label: NativeSteamMessage, preview: string) {
    rows.push({ action, label: t(confirm === action ? "acPlayersConfirm" : label),
      hint: confirm === action ? preview : undefined });
  }

  function playerRows(list: CloudPlayer[], group: NativeSteamMessage) {
    rows.push(...list.map((item, index): AcCloudRow<Action> => ({
      action: `player-${item.id}`, label: acDisplayName(item), level: item.level,
      icon: "user-round",
      ...(index === 0 && { group: t(group) }),
    })));
  }

  let title = t("acPlayersTitle");
  let summary: string | undefined;
  switch (page) {
    case "ac-cloud-players":
      rows.push({ action: "find", label: t("acPlayersFind"), icon: "search" });
      playerRows(players.filter(item => item.relation === "favorite"), "acPlayersFollowing");
      playerRows(players.filter(item => item.relation === "friend"), "acPlayersFriends");
      rows.push({ action: "safety", label: t("acPlayersSafety"), icon: "lock" });
      if (!directory && feedback) rows.push({ action: "refresh", label: t("acPlayersRefresh"), icon: "refresh-cw" });
      break;
    case "ac-cloud-find":
      title = t("acPlayersFind");
      rows.push({ action: "search", label: t("acPlayersSearch"), icon: "search", before:
        <div className="ac-profile-editor">
          <DeckyTextField label={t("acPlayersFindInput")} value={query} disabled={busy}
            autoComplete="off" autoCorrect="off" bShowClearAction
            onChange={event => { setQuery(event.currentTarget.value); setFeedback(undefined); }} />
        </div> });
      break;
    case "ac-cloud-blocked":
      title = t("acPlayersSafety");
      playerRows(players.filter(item => item.relation === "blocked"), "acPlayersBlocked");
      playerRows(players.filter(item => item.muted && item.relation !== "blocked"), "acPlayersMuted");
      if (directory && !rows.length) summary = t("acPlayersNoSafety");
      rows.push({ action: "refresh", label: t("acPlayersRefresh"), icon: "refresh-cw" });
      break;
    case "ac-cloud-player":
      if (!player) break;
      title = acDisplayName(player);
      if (player.relation === "blocked") {
        rows.push({ action: "unblock", label: t("acPlayersUnblock") });
        break;
      }
      if (player.relation === "none") rows.push({ action: "favorite", label: t("acPlayersFollow") });
      else rows.push({ action: "remove", label: t("acPlayersUnfollow") });
      if (player.muted) rows.push({ action: "unmute", label: t("acPlayersUnmute") });
      else if (player.relation !== "none") rows.push({ action: "mute", label: t("acPlayersMute") });
      if (player.name) rows.push({ action: "report", label: t("acPlayersReport") });
      confirmRow("block", "acPlayersBlock", t("acPlayersBlockHint"));
      break;
    case "ac-cloud-report":
      title = t("acPlayersReport");
      if (!reported) {
        summary = t("acPlayersReportHint");
        for (const reason of Object.keys(reasons) as ReportReason[]) {
          confirmRow(reason, reasons[reason], t(reasons[reason]));
        }
      }
      break;
  }

  const loading = (page === "ac-cloud-players" || page === "ac-cloud-blocked") && !directory && !feedback;
  const preferred = loading ? undefined : route.preferred && rows.some(row => row.action === route.preferred)
    ? route.preferred : rows.find(row => !row.disabled)?.action;
  function select(action: Action) {
    if (active.current) return;
    setFeedback(undefined);
    if (action.startsWith("player-")) {
      const item = players.find(item => action === `player-${item.id}`);
      if (item && (route.page === "ac-cloud-players" || route.page === "ac-cloud-blocked")) {
        if (route.page === "ac-cloud-blocked") navigate({page:"ac-cloud-player",from:route.page,player:item});
        else showProfile(item,route.page);
      }
      return;
    }
    switch (action) {
      case "find": navigate({ page: "ac-cloud-find" }); return;
      case "safety": navigate({ page: "ac-cloud-blocked" }); return;
      case "report":
        if ("player" in route && route.player.name) navigate({ ...route, page: "ac-cloud-report" });
        return;
      case "refresh": void run({ action: "read" }); return;
      case "search": {
        const value = query.trim();
        if (!/^AC-[A-F0-9]{20}$/i.test(value) && !validAcName(value)) setFeedback("acPlayersInvalidLookup");
        else void run({ action: "find", query: value, stats: true });
        return;
      }

      case "abuse": case "impersonation": case "contact": case "other":
        if (page !== "ac-cloud-report" || !player?.name || reported) return;
        if (confirm !== action) setConfirm(action);
        else void run({ action: "report", id: player.id, name: player.name, reason: action });
        return;
      case "favorite":
        if (player?.relation === "none") void run({ action, id: player.id });
        return;
      case "block":
        if (!player) return;
        if (confirm !== action) { setConfirm(action); return; }
        void run({ action, id: player.id });
        return;
      case "remove": case "unblock": case "mute": case "unmute":
        if (player) void run({ action, id: player.id });
    }
  }

  function back() {
    if (confirm) { setConfirm(undefined); return; }
    if ("player" in route) {
      if (page === "ac-cloud-report") navigate({ ...route, page: "ac-cloud-player", preferred: "report" });
      else navigate({ page: route.from, preferred: route.from === "ac-cloud-find" ? "search" : `player-${route.player.id}` });
    } else if (page === "ac-cloud-players") onBack();
    else navigate({ page: "ac-cloud-players", preferred: page === "ac-cloud-find" ? "find" : "safety" });
  }

  const pageKey = reported ? "reported" : player ? `${page}-${player.relation}-${player.muted}` : page;
  return <AcCloudPage key={pageKey} page={page} theme={theme} rows={rows}
    focusInput={page === "ac-cloud-find" && !route.preferred}
    preferred={reported ? "back" : preferred} loading={loading}
    pending={confirm} busy={busy} backDisabled={busy && operation !== "read"}
    onSelect={select} onDismiss={() => setConfirm(undefined)} onBack={back}>
    <div className="ac-cloud-title"><DeckyQamDesignIcon name="user-round" /><strong>{title}</strong><AcLevel level={player?.level} /></div>
    <AcPlayerStatsStrip stats={stats} />
    {player?.sprintBadge && <WeekendSprintBadge />}
    {page === "ac-cloud-players" && <>
      <div className="ac-profile-id">{t("acPlayersCode")}<span>{profile.id}</span></div>
      {directory && !players.some(item => item.relation === "friend" || item.relation === "favorite")
        && <div>{t("acCmpEmpty")}</div>}
    </>}
    {page === "ac-cloud-report" && player && <div className="ac-profile-name">{player.name} · {player.id}</div>}
    {summary && <div>{summary}</div>}
    {busy && <div role="status">{t("qamChecking")}</div>}
    {feedback && <div role="status">{t(feedback)}</div>}
    {reported && <div role="status">{t("acPlayersReportSent")}</div>}
  </AcCloudPage>;
}
