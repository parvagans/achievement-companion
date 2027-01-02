import { acDisplayName } from "./ac-player-name";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, scrollDetailRegion } from "./decky-modal-scroll";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { PlayerShowcase } from "./ac-player-showcase";
import { useOwnPlayerStats, usePublicPlayerStats } from "./ac-profile-stats";
import { AcPlayerStatsStrip } from "./ac-player-stats-strip";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Focusable, type GamepadEvent } from "@decky/ui";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";
import { requestCommunityPlayers, requestPlayers, type CloudPlayer, type PlayerCommand } from "./ac-cloud-players";
import { CommunityButton, communityPlayerStyles } from "./ac-community-player-controls";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { readNativeSteamLocale, nativeSteamText as t, type NativeSteamMessage } from "./native-localization";
import { communityLabels } from "./ac-community-labels";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

type Back = { current: (() => boolean) | undefined };
type Target = { id: string; name: string; self?: boolean; restricted?: boolean; manage?: () => void; level?: number | undefined };
type ProfileProps = { viewer: string; target: Target; close: () => void; back: Back; changed: () => void };

function OwnProfile({ viewer, target, back }: ProfileProps) {
  const stats = useOwnPlayerStats(viewer);
  return <div className="ac-community-player-details">
    <AcPlayerStatsStrip stats={stats} />
    <PlayerShowcase viewer={viewer} name={target.name} following={false} back={back}/>
  </div>;
}

function PeerProfile({ viewer, target, close, back, changed }: ProfileProps) {
  const [player,setPlayer] = useState<CloudPlayer|null>();
  const [revision,retry] = useState(0);
  useEffect(() => {
    let active = true;
    const request = target.restricted ? {action:"read" as const} : {action:"find" as const,query:target.id,stats:true as const};
    void requestCommunityPlayers(viewer, request).then(result=>{
      const match = result.player ?? result.players?.find(row=>row.id === target.id);
      if (active) setPlayer(match?.id===target.id ? match : null);
    }).catch(()=>{if(active)setPlayer(null);});
    return () => {active=false;};
  },[viewer,target.id,target.restricted,revision]);
  if (player === null) return <CommunityButton onSelect={()=>retry(n=>n+1)}>{t("acPlayersNotFound")} · {communityLabels[readNativeSteamLocale()].retry}</CommunityButton>;
  if (!player) return <small role="status">{t("qamChecking")}</small>;
  return <PlayerDetails player={player} viewer={viewer} name={acDisplayName(player)} back={back} manage={target.manage ? () => { close(); target.manage?.(); } : undefined}
    refresh={() => { changed(); close(); }}/>;
}

function Dialog(props:ProfileProps) {
  const {viewer,target,close}=props;
  const viewport = useRef<HTMLElement | null>(null);
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    if (viewport.current) viewport.current.scrollTop=0;
  },[target.id]);
  useLayoutEffect(() => {
    const dialog = surface.current?.closest("[role=dialog]");
    if (!dialog) return;
    const onDirection = (event: Event) => {
      if (!event.defaultPrevented) scrollDetailRegion(event as GamepadEvent, viewport.current);
    };
    dialog.addEventListener("vgp_ondirection", onDirection);
    return () => dialog.removeEventListener("vgp_ondirection", onDirection);
  },[]);
  useEffect(()=>{
    let active=true;
    function check(owner:string) {
      if(owner===viewer) void comparisonSyncEnabled(viewer).catch(()=>false).then(ok=>{
        if(active && (!ok || viewer!==readDeckySteamShortcutViewer())) close();
      });
    }
    const stop=subscribeCloudAccess(check);
    check(viewer);
    return ()=>{active=false;stop();};
  },[viewer,close]);
  return <DeckyModalScroll kind="achievement-details" viewportRef={viewport}>
    <div className="ac-community-social ac-match-host" data-ac-profile-dialog="" ref={surface}>
      <style>{communityPlayerStyles + profileStyles}</style>
      {target.self ? <OwnProfile {...props}/> : <PeerProfile {...props}/>}
    </div>
  </DeckyModalScroll>;
}

export function openPlayer(viewer:string,target:Target,launcher?:HTMLElement|null,refresh?:()=>void) {
  target = { ...target, name: acDisplayName(target) };
  const back:Back={current:undefined};
  let changed=false;
  openDeckyStandardModal({
    title:target.name,closeLabel:t("close"),viewportSafe:true,fitSteamContent:true,
    preserveCompactSession:true,stabilizeCloseFocus:true,onBack:()=>back.current?.() ?? false,
    onClose:()=>{
      if(changed) refresh?.();
      if(launcher?.isConnected) requestDeckySteamGamepadFocusAfterMount(launcher);
    },
    renderContent:close=><Dialog viewer={viewer} target={target} close={close} back={back} changed={()=>{changed=true;}}/>,
  });
}
type ReportReason = Extract<PlayerCommand, { action: "report" }>["reason"];
const reports = {
  abuse: "acPlayersReportAbuse",
  impersonation: "acPlayersReportImpersonation",
  contact: "acPlayersReportContact",
  other: "acPlayersReportOther",
} as const;

export function PlayerDetails({
  viewer,
  player,
  refresh,
  name,
  back,
  manage,
}: {
  viewer: string;
  player: CloudPlayer;
  refresh: () => void;
  name: string;
  back: Back;
  manage?: (()=>void) | undefined;
}) {
  const stats = usePublicPlayerStats(viewer, player, false);
  const controls = useRef<HTMLDivElement>(null);
  const [settings, toggle] = useState(false);
  const [confirm, setConfirm] = useState<"block" | "report">();
  const [notice, setNotice] = useState<NativeSteamMessage>();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  useEffect(() => {
    const first = controls.current?.querySelector<HTMLElement>(".ac-community-control");
    if (first) return requestDeckySteamGamepadFocusAfterMount(first);
  }, [settings, confirm]);
  useEffect(() => {
    const previous = back.current;
    if (!confirm && !settings) return;
    back.current = () => {
      if (confirm) setConfirm(undefined); else toggle(false);
      return true;
    };
    return () => { back.current = previous; };
  },[confirm,settings,back]);
  const perform = async (command: PlayerCommand) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      const response = await requestPlayers(viewer, command);
      if (!response.updated) {
        setNotice(
          response.reason === "limited"
            ? "acPlayersLimited"
            : response.reason === "full"
              ? "acPlayersFull"
              : response.reason === "duplicate"
                ? "acPlayersDuplicate"
                : "acPlayersError",
        );
        return;
      }
      if (command.action === "report") {
        setNotice("acPlayersReportSent");
        setConfirm(undefined);
        return;
      }
      refresh();
    } catch {
      setNotice("acPlayersError");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const id = player.id;
  const block = player.relation === "blocked";
  const follow = player.relation !== "none";
  const op = (label: NativeSteamMessage, fn: () => void) => (
    <CommunityButton key={label} disabled={busy} onSelect={fn}>
      {t(label)}
    </CommunityButton>
  );
  return (
    <div className="ac-community-player-details">
      <AcPlayerStatsStrip stats={stats} />

      {notice && <div role="status">{t(notice)}</div>}
      {confirm === "report" && <small>{t("acPlayersReportHint")}</small>}
      <Focusable
        tabIndex={-1}
        flow-children="grid"
        ref={controls} className="ac-community-player-actions"
        data-report={confirm === "report"} data-options={settings}
      >
        {confirm === "report" ? (
          (Object.keys(reports) as ReportReason[]).map((reason) =>
            op(reports[reason], () => void perform({ action: "report", name: player.name!, id, reason })),
          )
        ) : confirm === "block" ? (
          op("acPlayersConfirm", () => void perform({ action: "block", id }))
        ) : block ? (
          op("acPlayersUnblock", () => void perform({ action: "unblock", id }))
        ) : (
          <>
            {!settings && op(
              follow ? "acPlayersUnfollow" : "acPlayersFollow",
              () => void perform({ action: follow ? "remove" : "favorite", id }),
            )}
            <CommunityButton aria-label={t("acPlayersSafety")} aria-expanded={settings}
              onSelect={manage ?? (() => toggle(!settings))}><DeckyQamDesignIcon name="settings" size="sm" /></CommunityButton>
            {settings && op("acPlayersBlock", () => setConfirm("block"))}
            {settings && (follow || player.muted) &&
              op(
                player.muted ? "acPlayersUnmute" : "acPlayersMute",
                () => void perform({ action: player.muted ? "unmute" : "mute", id }),
              )}
            {settings && player.name && notice !== "acPlayersReportSent" && op("acPlayersReport", () => setConfirm("report"))}
          </>
        )}
        {confirm && op("acAddGameCancel", () => setConfirm(undefined))}
      </Focusable>
      {!settings && !confirm && !block && !player.muted && <PlayerShowcase viewer={viewer} id={id} name={name} badge={player.sprintBadge} level={player.level} friend={player.relation === "friend"} following={follow} back={back} />}
    </div>
  );
}


const profileStyles = `
.ac-match-host {font-size:clamp(14px,1.3vw,18px);container-type:inline-size}
.ac-match-host .ac-community-player-details{min-width:0;grid-template-columns:minmax(0,1fr)}
.ac-match-host .ac-match .ac-community-control:is(:focus-visible,.gpfocus,.ac-community-control-focused) {color:#121e2c;background:#eef7ff}
.ac-match-host .ac-match .ac-community-control:focus small {color:inherit}
.ac-match-host { width:calc(100% - 12px);max-width:100%;margin:5px auto;min-width:0; }
.ac-match-host .ac-community-player-details { border:0; padding:6px; gap:6px; }
.ac-match-host .ac-community-player-actions[data-report=false][data-options=false] {grid-template-columns: minmax(0,1fr) auto}
.ac-match-host .ac-community-control {min-width:0;max-width:100%;overflow-wrap:anywhere;white-space:normal;scroll-margin-block:6px}
.ac-match-host .ac-community-player-actions>.ac-community-control {justify-content:center;text-align:center}
.ac-match {display:grid;min-width:0;gap:6px;grid-template-columns:minmax(0,1fr);padding:3px}
.ac-match .ac-community-control {min-height:37px;padding:6px 10px}
.ac-match strong,.ac-match-week b,.ac-trophies small {overflow:hidden;white-space:nowrap;min-width:0;text-overflow:ellipsis;max-width:100%}
.ac-match-count {margin-inline-start:auto;flex:none;font-variant-numeric:tabular-nums}
.ac-match-week {display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:4px 16px;align-items:center;
background:linear-gradient(110deg,#213c58,#213055);border-radius:8px;padding:9px 12px;font-variant-numeric:tabular-nums}
.ac-match-week :is(span,b) {text-align:end}
.ac-profile-summary.gpfocus {outline:2px solid #a9d8ff;outline-offset:-2px}
.ac-match-week span {font-size:.87em;color:#bbd9f8}
.ac-match-week small {grid-column:1/-1}
.ac-match-week strong {color:#ace6ff}
.ac-trophies {display:grid;gap:6px;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch}
.ac-trophies>:is(div,.ac-community-control) {display:flex;flex-direction:column;justify-content:center;align-items:center;
min-width:0;gap:3px;padding:7px;background:linear-gradient(135deg,#3b3465,#1e4058);border-radius:7px;font-size:.92em}
.ac-trophies b {color:#ffdc81}
.ac-trophies .ac-pin-game,.ac-trophies strong {display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  white-space:normal;overflow-wrap:anywhere;line-height:1.2;text-align:center;max-width:100%;overflow:hidden}
.ac-pin-emblem{display:grid;place-items:center;position:relative;min-height:34px}
.ac-pin-emblem img+span{position:absolute;bottom:-3px;right:-7px;background:#0e1a2e;border-radius:50%;padding:2px;box-shadow:0 0 0 1px var(--ac-trophy-glow,#94c8ed)}
.ac-trophies .ac-pin-platform {color:#b4dbff;font-weight:600;font-size:.81em}
.ac-trophy-rate {font-size:.84em;font-weight:700;font-variant-numeric:tabular-nums;padding:2px 6px;border-radius:4px;background:#102537;color:#d4e5f4;white-space:nowrap}
.ac-match [data-rarity=rare] {--ac-trophy-glow:#72ceff}
.ac-match [data-rarity=very-rare] {--ac-trophy-glow:#cd9cff}
.ac-match [data-rarity=ultra] {--ac-trophy-glow:#ffd184}
.ac-trophies > [data-rarity] {box-shadow:inset 0 0 0 1px var(--ac-trophy-glow), inset 0 0 19px color-mix(in srgb,var(--ac-trophy-glow) 23%,transparent)}
.ac-trophy-rate[data-rarity] {color:var(--ac-trophy-glow)}
.ac-showcase-choice {display:grid;min-width:0;text-align:start;gap:2px}
.ac-match img {object-fit:contain;flex:none;border-radius:4px}
@container (max-width:440px) {
  .ac-match-host .ac-trophies {grid-template-columns: minmax(0,1fr)}
  .ac-match-host .ac-match-week {gap:4px 8px;padding:7px;}
  .ac-match-host .ac-match-count {font-size:12px;white-space:normal;}
}
`;
