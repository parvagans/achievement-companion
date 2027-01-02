import { acDisplayName } from "./ac-player-name";
import { Focusable } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t } from "./native-localization";

type Race = { id: string; peer: string; name: string; key: string; out: boolean; target: number;
  mine: number; theirs: number; expires: number };
type Response = { ok: boolean; races?: Race[]; reason?: string };
const raceCache = createCloudProgressCache<Response>(result => result.ok && Array.isArray(result.races) ? 15_000 : 0);
type Match = { peer: string; key: string; remaining: number };
type Command = { action: "raceList" } | { action: "raceInvite"; id: string; key: string }
  | { action: "raceAccept" | "raceDismiss" | "raceRematch"; id: string };

const styles = `
.ac-race {display:flex;align-items:center;gap:7px;flex:none;min-width:0;background:linear-gradient(110deg,#3b3269,#174165);
  color:white;border-radius:8px;padding:7px 10px;font-size:14px;line-height:1.26;margin:3px 4px 5px}
.ac-race-info {flex:1;min-width:0;overflow-wrap:anywhere}
.ac-race-info small {display:block;font-size:13px;color:#d9e8ff}
.ac-race-btn {background:#ffffff24;border-radius:5px;padding:7px 10px;font-weight:600;cursor:pointer}
.ac-race-btn.gpfocus,.ac-race-btn:focus,.ac-race-btn:hover {background:#dbf5ff;color:#122444;outline:2px solid #fff;outline-offset:1px}
`;

// Titles can be custom shortcut names. Only keep a bounded local display cache.
import { titles } from "./ac-comparison-sync";

export function RacePanel({ viewer, match }: { viewer: string; match?: Match }) {
  const [snapshot, setRows] = useState<{ viewer: string; races: Race[] }>();
  const rows = snapshot?.viewer === viewer ? snapshot.races : raceCache.peek(viewer)?.races;
  const [error,setError]=useState("");
  const request=useRef(0);
  const busy=useRef(false);
  async function send(command: Command) {
    const writing=command.action!=="raceList";
    if (busy.current || readDeckySteamShortcutViewer()!==viewer) return;
    if (writing) busy.current=true;
    const seq=++request.current;
    try {
      const fetch = () => callDeckyBackendMethod<Response>("ac_cloud_request", "comparison", viewer, command);
      const result = writing ? await fetch() : await raceCache.read(viewer, fetch);
      if (request.current!==seq || readDeckySteamShortcutViewer()!==viewer) return;
      if (!result?.ok || !Array.isArray(result.races)) {
        setError(t(result?.reason==="empty"?"raceEmpty":"raceUnavailable"));
        return;
      }
      setError("");
      if (writing) {
        raceCache.invalidate(viewer);
        void raceCache.read(viewer, () => Promise.resolve(result));
      }
      setRows({ viewer, races: result.races });
    } catch { if (seq===request.current) setError(t("raceUnavailable")); }
    finally { if (writing) busy.current=false; }
  }
  useEffect(()=>{
    const refresh=()=>void send({action:"raceList"});
    refresh();
    const timer=window.setInterval(refresh,15000);
    return ()=>{ ++request.current; window.clearInterval(timer); };
  },[viewer]);
  function button(label:string,command:Command) {
    const go=()=>void send(command);
    return <Focusable className="ac-race-btn" role="button" tabIndex={0} noFocusRing
      onOKActionDescription={label} onActivate={go} onClick={go}>{label}</Focusable>;
  }
  const visible=rows?.filter(r=>!match || (match.peer===r.peer && match.key===r.key));
  const names=titles(viewer);
  return <>
    <style>{styles}</style>
    {error && <div role="status">{error}</div>}
    {visible?.length===0 && <div className="ac-race">
      <div className="ac-race-info"><b>{t("raceTitle")}{match && " · "+t("cmpNeither")+" "+Math.min(3,match.remaining)}</b>
        <small>{!match?t("raceStart"):match.remaining?t("raceRules"):t("raceEmpty")}</small>
      </div>
      {match && match.remaining>0 && button(t("raceInvite"),{action:"raceInvite",id:match.peer,key:match.key})}
    </div>}
    {visible?.map(r=>{
      const done=r.target>0 && Math.max(r.mine,r.theirs)>=r.target;
      const waiting=r.target===0;
      const peerName=acDisplayName({ id:r.peer, name:r.name });
      const status=waiting?t(r.out?"raceSent":"raceIncoming"):done?t(r.mine>=r.target?"raceWon":"raceLost"):t("raceTitle");
      const time=new Date(r.expires).toLocaleString(undefined,{weekday:"short",hour:"2-digit",minute:"2-digit"});
      return <div key={r.id} className="ac-race">
        <div className="ac-race-info">
          <b>{status}{!match && " · "+(names[r.key] || t("cmpTitle"))+" · "+peerName}</b>
          {!waiting && <strong> · {t("cmpYou")} {r.mine}/{r.target} · {peerName} {r.theirs}/{r.target}</strong>}
          {!done && <small>{t("raceRules")} · ⏱ {time}</small>}
        </div>
        {waiting && !r.out && button(t("raceAccept"),{action:"raceAccept",id:r.id})}
        {done && button(t("raceRematch"),{action:"raceRematch",id:r.id})}
        {waiting && button(t(r.out?"raceCancel":"raceDecline"),{action:"raceDismiss",id:r.id})}
      </div>;
    })}
  </>;
}
