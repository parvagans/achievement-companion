import { useEffect, useState, useRef } from "react";
import { GamepadButton, type GamepadEvent } from "@decky/ui";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { subscribeAcPlayerRelations } from "./ac-cloud-players";
import { subscribeCloudAccess } from "./ac-cloud-sync";
import { watchCloudScore } from "./ac-cloud-score-refresh";
import { sprintLabels } from "./ac-sprint-labels";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

import { CommunityButton } from "./ac-community-player-controls";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, scrollDetailRegion } from "./decky-modal-scroll";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { AcLevel } from "./ac-level";
import { WeekendSprintBadge } from "./ac-sprint-badge";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { resolveSprintAwards, type SprintAward, type SprintUnlock } from "./ac-sprint-awards";

type EventData = {
  startsAt:number; endsAt:number; nextStartsAt:number; now:number; receivedAt?:number; target:number; goal:number;
  unlocks:number; communityUnlocks:number; players:number; finishers:number; rank:number;
  entries:Standing[]; more:boolean;
  providers:{provider:string;count:number}[]; items:SprintUnlock[];
};
type Standing = {id?:string|undefined;name:string;rank:number;count:number;self:boolean};
type SprintDetail = Standing & {level:number;items:SprintUnlock[];more:boolean;metadataPending?:true};
type RecordRow = {start:number;count:number;rank:number;total:number;goal:number;founder:boolean};
type TrophyCase = {played:number;finished:number;best:number;wins:number;founder:boolean;history:RecordRow[];before?:number};
const week=604800000;
const left = (s:EventData) => {
  const changeAt=s.now<s.startsAt ? s.startsAt : s.now<s.endsAt ? s.endsAt : s.nextStartsAt;
  return changeAt-s.now;
};
const sprintCacheTtl=30_000;
const sprintMetadataRetry=5_000;
const eventCache=createCloudProgressCache<EventData>(s=>Math.max(0,Math.min(60000,left(s))),24);
const detailCache=createCloudProgressCache<SprintDetail>(s=>s.metadataPending?sprintMetadataRetry:sprintCacheTtl,24);
const caseCache=createCloudProgressCache<TrophyCase>(()=>sprintCacheTtl,24);
const awardCache=createCloudProgressCache<(SprintAward|undefined)[]>(()=>sprintCacheTtl,24);
subscribeAcPlayerRelations(viewer=>{
  eventCache.invalidate(viewer);
  detailCache.invalidate(viewer);
  caseCache.invalidate(viewer);
  awardCache.invalidate(viewer);
});

const labels=()=>sprintLabels[readNativeSteamLocale()];
const date=(stamp:number)=>new Intl.DateTimeFormat(readNativeSteamLocale(),{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"}).format(stamp);
const utcStart=(stamp:number)=>new Intl.DateTimeFormat(readNativeSteamLocale(),{
  weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"UTC",timeZoneName:"short",
}).format(stamp);
const platforms:Record<string,string>={steam:"Steam",ra:"RetroAchievements",retroachievements:"RetroAchievements",psn:"PSN",
  xenia:"Xenia",rpcs3:"RPCS3",shadps4:"shadPS4","xbox-network":"Xbox Network",gog:"GOG"};
const platform=(key:string)=>platforms[key]??key;
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const playerId=(id:unknown):id is string=>typeof id==="string"&&/^AC-[A-F0-9]{20}$/.test(id);
function validUnlock(item:SprintUnlock, event:EventData, self:boolean) {
  return item && typeof item.provider==="string" && /^[a-z0-9-]{1,32}$/.test(item.provider)
    && ((item.game===undefined && item.achievement===undefined)
      || (typeof item.game==="string" && /^[A-Za-z0-9_.:-]{1,160}$/.test(item.game)
        && typeof item.achievement==="string" && /^[ -~]{1,160}$/.test(item.achievement)))
    && (item.steamArt===undefined || item.provider==="steam" && typeof item.steamArt==="string" && item.steamArt.length<=1024)
    && (item.steamName===undefined || item.provider==="steam" && typeof item.steamName==="string" && item.steamName.length<=512)
    && (item.steamGame===undefined || item.provider==="steam" && typeof item.steamGame==="string" && item.steamGame.length<=512)
    && (item.steamDescription===undefined || item.provider==="steam" && typeof item.steamDescription==="string" && item.steamDescription.length<=800)
    && (self ? integer(item.at) && item.at>=event.startsAt && item.at<event.endsAt
      && (item.hash===null || item.hash===undefined || typeof item.hash==="string" && /^[a-f0-9]{64}$/.test(item.hash))
      : item.at===undefined && item.hash===undefined);
}
function checkEvent(s:EventData) {
  if(!s || ![s.now,s.startsAt,s.endsAt,s.nextStartsAt,s.unlocks,s.rank,s.communityUnlocks,s.players,s.finishers].every(integer)
    || s.target!==5 || !integer(s.goal) || s.goal===0 || s.now>=s.nextStartsAt || s.endsAt-s.startsAt!==3*86400000
    || (s.now<s.startsAt && s.communityUnlocks!==0)
    || s.nextStartsAt-s.startsAt!==week || s.players>s.communityUnlocks || s.finishers>s.players || s.unlocks>s.communityUnlocks
    || !Array.isArray(s.entries) || s.entries.length>10 || typeof s.more!=="boolean"
    || !s.entries.every(p=>p&&(p.id===undefined||playerId(p.id))&&typeof p.name==="string"&&p.name.length<=24&&integer(p.count)&&integer(p.rank)&&typeof p.self==="boolean")
    || !Array.isArray(s.items) || s.items.length>5 || !s.items.every(a=>validUnlock(a,s,true))
    || !Array.isArray(s.providers) || !s.providers.every(p=>p&&typeof p.provider==="string"&&integer(p.count)))
    throw Error("Invalid sprint");
  return s;
}
async function request<T>(viewer:string,body:object) {
  if(readDeckySteamShortcutViewer()!==viewer)throw Error("Viewer changed");
  const response=await callDeckyBackendMethod<T & {ok:boolean}>("ac_cloud_request","sprint",viewer,body);
  if(!response?.ok||readDeckySteamShortcutViewer()!==viewer)throw Error("Unavailable");
  return response;
}
async function fetchEvent(viewer:string,offset=0) {
  return {...checkEvent(await request<EventData>(viewer,{action:"event",offset})),receivedAt:performance.now()};
}
async function fetchDetail(viewer:string,event:EventData,entry?:Standing,offset=0) {
  const id=entry?.self ? undefined : entry?.id;
  const detail=await request<SprintDetail>(viewer,{action:"detail",...(id&&{id}),start:event.startsAt,offset});
  if (!playerId(detail.id) || id && detail.id!==id || detail.self!==!id || typeof detail.name!=="string"
    || ![detail.level,detail.count,detail.rank].every(integer) || !Array.isArray(detail.items) || detail.items.length>10
    || typeof detail.more!=="boolean" || (detail.metadataPending!==undefined && detail.metadataPending!==true)
    || !detail.items.every(item=>validUnlock(item,event,detail.self))) {
    throw Error("Invalid Sprint detail");
  }
  return detail;
}
async function fetchCase(viewer:string,id?:string,before?:number) {
  const x=await request<TrophyCase>(viewer,{action:"case",...(id&&{id}),...(before&&{before})});
  if(![x.played,x.finished,x.best,x.wins].every(integer)||typeof x.founder!=="boolean"||!Array.isArray(x.history)
    || x.history.length>12||!x.history.every(h=>h&&[h.start,h.count,h.rank,h.total,h.goal].every(integer)&&h.rank>0&&h.goal>0&&h.count>0&&h.count<=h.total&&typeof h.founder==="boolean")
    || (x.before!==undefined&&(!integer(x.before)||x.before!==x.history.at(-1)?.start||x.before>=(before??Infinity))))throw Error("Invalid sprint case");
  return x;
}

function clock(ms:number) {
  const minutes=Math.max(0,Math.floor(Math.ceil(ms/1000)/60));
  return [Math.floor(minutes/60),minutes%60].map(n=>String(n).padStart(2,"0")).join(":");
}
function Medal({tier}:{tier:number}) {
  const color=["#df9f71","#c4e5f5","#ffcf69","#7de9ff"][tier];
  return <svg viewBox="0 0 42 46" width="32" height="35" aria-hidden="true" style={{flex:"none"}}>
    <path d="M7 2h11l12 22H19z" fill="#4189f1"/><path d="M35 2H24L12 24h11z" fill="#a88dff"/>
    <circle cx="21" cy="28" r="16" stroke={color} strokeWidth="2" fill="#112239"/>
    <circle cx="21" cy="28" r="13" fill={color} fillOpacity=".2"/>
    <path d="M21 17l3.2 7 7.8.8-5.8 5.4 1.6 7.5-6.8-4-6.8 4 1.6-7.5-5.8-5.4 7.8-.8z" fill={color}/>
  </svg>;
}
function SprintModalContent({viewer,close,children}:{viewer:string;close:()=>void;children:React.ReactNode}) {
  useEffect(()=>{
    const changed=(owner:string)=>{if(owner===viewer)close();};
    const stopAccess=subscribeCloudAccess(changed);
    const stopRelations=subscribeAcPlayerRelations(changed);
    return ()=>{stopAccess();stopRelations();};
  },[close,viewer]);
  return <>{children}</>;
}

function inspect(title:string,node:React.ReactNode,launcher:HTMLElement|null,options?:{ownsScroll:boolean}) {
  const viewer=readDeckySteamShortcutViewer();
  if(!viewer)return;
  openDeckyStandardModal({title,closeLabel:t("close"),viewportSafe:true,fitSteamContent:true,preserveCompactSession:true,
    onClose:()=>{if(launcher?.isConnected)requestDeckySteamGamepadFocusAfterMount(launcher);},
    renderContent:close=><SprintModalContent viewer={viewer} close={close}>{options?.ownsScroll ? node :
      <DeckyModalScroll kind="achievement-details"><div className="ac-sp-detail"><style>{styles}</style>{node}</div></DeckyModalScroll>}
    </SprintModalContent>});
}
function PlaceList({viewer,event}:{viewer:string;event:EventData}) {
  const l=labels();
  const [offset,setOffset]=useState(0);
  const [page,setPage]=useState(event);
  const [failed,setFailed]=useState(false);
  const [loading,setLoading]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!offset){setPage(event);setLoading(false);return;}
    let current=true;
    setLoading(true);
    void eventCache.read(viewer,()=>fetchEvent(viewer,offset),JSON.stringify([event.startsAt,offset])).then(next=>{
      if(!current)return;
      if(next.startsAt!==event.startsAt)throw Error("Sprint changed");
      setPage(next);
    }).catch(()=>{if(current)setFailed(true);}).finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[offset,event]);
  useEffect(()=>{const row=root.current?.querySelector<HTMLElement>('[role="button"]');if(row)return requestDeckySteamGamepadFocusAfterMount(row);},[page]);
  return <div ref={root} className="ac-sp-stack">
    {page.entries.map((p,i)=>{
      const row=<><b>#{p.rank}</b><strong>{p.name}{p.self&&p.name!==l.you?" · "+l.you:""}</strong><b>{p.count}</b></>;
      if (!p.id&&!p.self) return <div key={offset+i} className="ac-sp-row">{row}</div>;
      return <CommunityButton key={offset+i} onSelect={()=>inspect(p.name,<SprintAwards viewer={viewer} event={page} entry={p}/>,
        root.current?.ownerDocument.activeElement as HTMLElement|null,{ownsScroll:true})} className="ac-sp-row" data-self={p.self}>{row}</CommunityButton>;
    })}
    {!page.entries.length&&<p>{l.empty}</p>}
    {failed&&<small>{l.unavailable}</small>}
    {loading&&<small>{t("qamChecking")}</small>}
    <div className="ac-sp-actions">
      {offset>0&&<CommunityButton disabled={loading} onSelect={()=>{setFailed(false);setOffset(offset-10);}}>‹ {l.prev}</CommunityButton>}
      {page.more&&<CommunityButton disabled={loading} onSelect={()=>{setFailed(false);setOffset(offset+10);}}>{l.more} ›</CommunityButton>}
    </div>
  </div>;
}

function sprintMedalTier(count:number,target:number,community:number,goal:number) {
  return count<target?0:community>=goal?2:1;
}

function SprintParticipantMedal({event,count,saved}:{event:EventData;count:number;saved?:RecordRow|undefined}) {
  const l=labels();
  if(!saved&&!count)return null;
  const tier=saved?sprintMedalTier(saved.count,event.target,saved.total,saved.goal)
    :sprintMedalTier(count,event.target,event.communityUnlocks,event.goal);
  const title=[l.bronze,l.silver,l.gold][tier];
  const metal=[l.bronzeMetal,l.silverMetal,l.goldMetal][tier];
  return <div className="ac-sp-participant-medal">
    <Medal tier={tier}/>
    <div>
      <small>{saved?l.savedMedal:l.currentMedal}</small>
      <strong>{metal} · {title}</strong>
      {!saved&&<small>{l.saveMedal}</small>}
      {saved?.rank===1&&<small className="ac-sp-gold">★ {l.winner}</small>}
    </div>
  </div>;
}

function SprintAwardMilestones({award,compact=false}:{award:SprintAward|undefined;compact?:boolean}) {
  if(!award)return null;
  const badges:{kind:MarkKind;label:string}[]=[];
  if(award.first)badges.push({kind:"first",label:t("mileFirst")});
  if(award.rate!==undefined&&award.rate>0&&award.rate<10){
    const ultra=award.rate<1;
    badges.push({kind:ultra?"ultra":"rare",label:t(ultra?"mileUltra":"mileRare")});
  }
  if(award.completed)badges.push({kind:"completed",label:t("milestoneCompleted")});
  if(!badges.length)return null;
  return <div className="ac-sp-milestones">
    {badges.map(({kind,label})=><span key={kind} data-ac-sprint-milestone={kind} style={{color:milestoneSymbols[kind].color}}
      role={compact?"img":undefined} aria-label={compact?label:undefined} title={compact?label:undefined}>
      <MilestoneSymbol kind={kind} size={15}/>{!compact&&label}
    </span>)}
  </div>;
}

function SprintAwardArtwork({icon}:{icon?:string|undefined}) {
  const [broken,setBroken]=useState(false);
  return icon&&!broken
    ? <img className="ac-sp-award-icon" src={icon} alt="" onError={()=>setBroken(true)}/>
    : <span className="ac-sp-award-icon ac-sp-award-placeholder" aria-hidden="true"><DeckyQamDesignIcon name="trophy" size="sm"/></span>;
}

function CaseList({viewer,id,initial}:{viewer:string;id?:string|undefined;initial:TrophyCase}) {
  const l=labels();
  const [data,setData]=useState(initial);
  const [busy,setBusy]=useState(false);
  const [failed,setFailed]=useState(false);
  async function more(){
    if(!data.before||busy)return;
    setBusy(true);
    try {
      const before=data.before;
      const next=await caseCache.read(viewer,()=>fetchCase(viewer,id,before),JSON.stringify([id,before]));
      setData({...next,history:[...data.history,...next.history]});
    } catch {setFailed(true);}finally{setBusy(false);}
  }
  return <div className="ac-sp-stack">
    {data.founder&&<strong className="ac-sp-gold">★ {l.founding}</strong>}
    {!data.played&&<p>{l.none}</p>}
    {data.history.map(h=><CommunityButton key={h.start} className="ac-sp-line" onSelect={()=>inspect(date(h.start),<div className="ac-sp-stack">
      <strong>{l.progress} · {h.count} · #{h.rank}</strong>
      <p>{l.community} {h.total}/{h.goal}</p><p>{l.rules.replace("{goal}",String(h.goal))}</p>
    </div>,document.activeElement as HTMLElement|null)}>
      <Medal tier={sprintMedalTier(h.count,5,h.total,h.goal)}/>
      <div><strong>{h.count<5?l.bronze:h.total>=h.goal?l.gold:l.silver}</strong>
      <small>{date(h.start)} · #{h.rank} · {l.community} {h.total}/{h.goal}</small>
      {(h.rank===1||h.founder)&&<small className="ac-sp-gold">{[h.rank===1&&l.winner,h.founder&&l.founding].filter(Boolean).join(" · ")}</small>}</div>
      <b>{h.count}</b>
    </CommunityButton>)}
    {data.before&&<CommunityButton disabled={busy} onSelect={()=>void more()}>{failed?t("qamGamesRetry"):l.more}</CommunityButton>}
  </div>;
}

export function SprintCase({viewer,id,onRead}:{viewer:string;id?:string|undefined;onRead?:(data:TrophyCase)=>void}) {
  const l=labels();
  const button=useRef<HTMLDivElement>(null);
  const [result,setResult]=useState<TrophyCase>();
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>{
    let active=true;
    setResult(undefined);
    setError(false);
    void caseCache.read(viewer,()=>fetchCase(viewer,id),JSON.stringify([id,null])).then(x=>{if(active){setResult(x);onRead?.(x);}})
      .catch(()=>{if(active)setError(true);});
    return ()=>{active=false;};
  },[viewer,id,attempt,onRead]);
  return <CommunityButton ref={button} className="ac-sp-case" onSelect={()=>{
    if(error)retry(n=>n+1);
    else if(result)inspect(l.caseTitle,<CaseList viewer={viewer} id={id} initial={result}/>,button.current);
  }}>
    <style>{styles}</style>
    <Medal tier={result?.wins?3:result?.finished?2:0}/>
    <div><strong>{l.caseTitle} {result?.founder?" · ★ "+l.founding:""}</strong>
      <small>{error?t("qamGamesRetry"):!result?t("qamChecking"):!result.played?l.none:
        [l.played+" "+result.played,l.finishers+" "+result.finished,l.best+" "+result.best,l.winner+" ×"+result.wins].join("   ·   ")}</small>
    </div><b>›</b>
  </CommunityButton>;
}

function SprintAwards({viewer,event,entry}:{viewer:string;event:EventData;entry?:Standing}) {
  const l=labels();
  const self=!entry||entry.self;
  const [detail,setDetail]=useState<SprintDetail>();
  const [offset,setOffset]=useState(0);
  const [attempt,retry]=useState(0);
  const [failed,setFailed]=useState(false);
  const [loading,setLoading]=useState(true);
  const [awards,setAwards]=useState<(SprintAward | undefined)[]>([]);
  const [trophyCase,setTrophyCase]=useState<TrophyCase>();
  const items=detail?.items??(self?event.items:noUnlocks);
  const count=detail?.count??entry?.count??event.unlocks;
  const rank=detail?.rank??entry?.rank??event.rank;
  const saved=event.now>=event.endsAt?trophyCase?.history.find(row=>row.start===event.startsAt):undefined;
  const root=useRef<HTMLDivElement>(null);
  const initialFocus=useRef(false);
  const retriedPages=useRef(new Set<string>());
  useEffect(()=>{
    let current=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const pageKey=JSON.stringify([event.startsAt,event.now>=event.endsAt,self?null:entry?.id,offset]);
    const readPage=()=>detailCache.read(viewer,()=>fetchDetail(viewer,event,entry,offset),pageKey);
    const applyPage=(next:SprintDetail)=>{
      if(current)setDetail(previous=>offset&&previous
        ? {...next,items:[...previous.items.slice(0,offset),...next.items]} : next);
    };
    setLoading(true);
    setFailed(false);
    void readPage().then(next=>{
      if(!current)return;
      applyPage(next);
      if(next.metadataPending&&!retriedPages.current.has(pageKey)){
        retriedPages.current.add(pageKey);
        timer=setTimeout(()=>{
          if(current)void readPage().then(applyPage).catch(()=>undefined);
        },sprintMetadataRetry);
      }
    }).catch(()=>{if(current)setFailed(true);}).finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;clearTimeout(timer);};
  },[viewer,event,entry,offset,attempt,self]);
  useEffect(()=>{
    let current=true;
    if(!items.length){setAwards([]);return;}
    const scope=JSON.stringify([self,readNativeSteamLocale(),items]);
    const cached=awardCache.peek(viewer,scope);
    setAwards(cached??[]);
    if(!cached)void awardCache.read(viewer,async()=>{
      const resolved:(SprintAward|undefined)[]=[];
      await resolveSprintAwards(viewer,items,self,()=>readDeckySteamShortcutViewer()===viewer,(index,award)=>{
        resolved[index]=award;
        if(current)setAwards([...resolved]);
      });
      return resolved;
    },scope).then(resolved=>{if(current)setAwards(resolved);}).catch(()=>undefined);
    return ()=>{current=false;};
  },[viewer,items,self]);
  useEffect(()=>{
    if(initialFocus.current||loading)return;
    const first=root.current?.querySelector<HTMLElement>('[role="button"]');
    if(first){
      initialFocus.current=true;
      return requestDeckySteamGamepadFocusAfterMount(first);
    }
  },[items,loading]);
  return <div className="ac-sp-detail ac-sp-participant">
    <style>{styles}</style>
    <div className="ac-sp-participant-header">
      <div className="ac-sp-between">
        <strong>{self?l.progress:l.participantUnlocks} · {count}{self&&"/"+event.target}{rank>0&&" · #"+rank}</strong>
        {entry&&<AcLevel level={detail?.level}/>}
      </div>
      <SprintParticipantMedal event={event} count={count} saved={saved}/>
    </div>
    <DeckyModalScroll kind="achievement-details"><div ref={root} className="ac-sp-stack">
      {count>=event.target&&<WeekendSprintBadge/>}
      {items.map((item,index)=>{
        const award=awards[index];
        const time=self&&item.at!==undefined?new Date(item.at).toLocaleString(readNativeSteamLocale(),{
          month:"short",day:"numeric",hour:"2-digit",minute:"2-digit",
        }):undefined;
        const percent=award?.rate===undefined?undefined:(award.rate/100).toLocaleString(readNativeSteamLocale(),{
          style:"percent",maximumFractionDigits:2,
        });
        const title=award?.name||l.unknownUnlock.replace("{platform}",platform(item.provider)).replace("{n}",String(index+1));
        const info=[award?.game,platform(item.provider),time].filter(Boolean).join(" · ");
        const art=<SprintAwardArtwork key={award?.icon} icon={award?.icon}/>;
        return <CommunityButton className="ac-sp-line ac-sp-award" key={index} onSelect={()=>inspect(title,<div className="ac-sp-stack">
          <div className="ac-sp-award-summary">{art}<div><strong>{title}</strong><small>{info}</small></div></div>
          {award?.description&&<p className="ac-sp-achievement-description">{award.description}</p>}
          <p>{percent ? l.rarity.replace("{rate}",percent) : l.unknownRarity}</p>
          <SprintAwardMilestones award={award}/>
          {!award?.name&&<small>{l.unknownDetails}</small>}
        </div>,root.current?.ownerDocument.activeElement as HTMLElement|null)}>
          {art}
          <div><strong>{title}</strong><small>{info}</small>
            <SprintAwardMilestones award={award} compact/>
          </div>
          <b>{percent??"›"}</b>
        </CommunityButton>;
      })}
      {loading&&<small>{t("qamChecking")}</small>}
      {failed&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{l.unavailable} · {t("qamGamesRetry")}</CommunityButton>}
      {!failed&&detail?.more&&<CommunityButton disabled={loading} onSelect={()=>setOffset(n=>n+10)}>{l.more}</CommunityButton>}
      {self&&count<event.target&&<p>{l.goal}</p>}
      {(entry||event.now>=event.endsAt)&&<SprintCase viewer={viewer} id={self?undefined:entry?.id} onRead={setTrophyCase}/>}
    </div></DeckyModalScroll>
  </div>;
}
const noUnlocks:SprintUnlock[]=[];


function Countdown({event}:{event:EventData}) {
  const [origin]=useState(()=>event.receivedAt??performance.now());
  const [elapsed,tick]=useState(()=>performance.now()-origin);
  useEffect(()=>{
    const timer=setInterval(()=>tick(performance.now()-origin),1000);
    return ()=>clearInterval(timer);
  },[origin]);
  const l=labels();
  const waiting=event.now<event.startsAt || event.now>=event.endsAt;
  return <span className="ac-sp-clock"><span>{waiting?l.startsIn:l.left}</span>
    <b>{clock(left(event)-elapsed)}:{String(Math.max(0,Math.ceil((left(event)-elapsed)/1000))%60).padStart(2,"0")}</b>
  </span>;
}

export function WeekendSprintView({viewer}:{viewer:string}) {
  const l=labels();
  const [event,setEvent]=useState<EventData|undefined>(eventCache.peek(viewer));
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  const buttons=useRef<HTMLDivElement>(null);
  const eventReady=event!==undefined;
  useEffect(()=>{
    const root=buttons.current;
    if(!root)return;
    const reveal=(event:Event)=>{
      const direction=event as GamepadEvent;
      if(direction.defaultPrevented||direction.detail.button!==GamepadButton.DIR_UP||
        !(direction.target as Element|null)?.closest("[data-ac-sprint-focus]"))return;
      scrollDetailRegion(direction,findDeckyScrollContainerAncestor(root));
    };
    root.addEventListener("vgp_ondirection",reveal,true);
    return ()=>root.removeEventListener("vgp_ondirection",reveal,true);
  },[eventReady]);
  const showHeader=()=>{
    const root=buttons.current;
    const viewport=root&&findDeckyScrollContainerAncestor(root);
    if(viewport&&viewport.scrollTop>0)viewport.scrollTop=0;
  };
  useEffect(()=>subscribeAcPlayerRelations(owner=>{
    if(owner===viewer){setEvent(undefined);retry(n=>n+1);}
  }),[viewer]);
  useEffect(()=>watchCloudScore(viewer,async (active)=>{
    try{
      const value=await eventCache.read(viewer,()=>fetchEvent(viewer));
      if(!active()||readDeckySteamShortcutViewer()!==viewer)return;
      setEvent(value);setError(false);
      return eventCache.timeLeft(viewer);
    }catch{if(active())setError(true);return 60000;}
  }),[attempt,viewer]);
  if(!event)return error?<CommunityButton data-ac-sprint-focus="" onSelect={()=>retry(n=>n+1)}>{l.unavailable} · {t("qamGamesRetry")}</CommunityButton>:<small>{t("qamChecking")}</small>;
  const upcoming=event.now<event.startsAt;
  const ended=event.now>=event.endsAt;
  const met=event.communityUnlocks>=event.goal;
  const done=event.unlocks>=event.target;
  const open=(title:string,node:React.ReactNode,options?:{ownsScroll:boolean})=>
    inspect(title,node,buttons.current?.ownerDocument.activeElement as HTMLElement|null,options);
  return <div className="ac-sp" ref={buttons}>
    <style>{styles}</style>
    {upcoming || ended ? <section className="ac-sp-hero ac-sp-kickoff">
      <strong>{upcoming?l.title:l.next}</strong>
      <Countdown key={event.now} event={event}/>
      <small>{utcStart(upcoming?event.startsAt:event.nextStartsAt)}</small>
      <div className="ac-sp-kickoff-goal"><span>{l.community}</span><b>{event.goal}</b></div>
    </section> : <div className="ac-sp-top">
      <strong>{l.title}</strong>
      <Countdown key={event.now} event={event}/>
    </div>}
    {!upcoming&&<>
    {ended&&<strong className="ac-sp-recap">{l.ended}</strong>}
    <section className="ac-sp-hero">
      <div className="ac-sp-total"><span>{l.community}</span><b>{event.communityUnlocks} / {event.goal}</b></div>
      <div className="ac-sp-track"><div style={{width:Math.min(100,event.communityUnlocks*100/event.goal)+"%"}}/></div>
      <div className="ac-sp-total"><span>{event.players} {l.players.toLowerCase()} · {event.finishers} {l.finishers.toLowerCase()}</span>
        <strong>{met?l.met:ended?l.ended:!event.communityUnlocks?l.first:l.leftGoal.replace("{n}",String(event.goal-event.communityUnlocks))}</strong></div>
    </section>
    <CommunityButton data-ac-sprint-focus="" onGamepadFocus={showHeader} className="ac-sp-own" onSelect={()=>open(l.progress,<SprintAwards viewer={viewer} event={event}/>,{ownsScroll:true})}>
      <div><strong>{l.progress} · {event.unlocks}/{event.target}</strong>
        <small>{done?l.earned:l.five}{event.rank?" · #"+event.rank:""}</small></div>
      <span className="ac-sp-steps">{Array.from({length:5},(_,i)=><b key={i} data-earned={event.unlocks>i}>{event.unlocks>i?"✓":i+1}</b>)}</span>
      <b>›</b>
    </CommunityButton>
    <CommunityButton className="ac-sp-standings" onSelect={()=>open(l.players,<PlaceList viewer={viewer} event={event}/>)}>
      <span className="ac-sp-between"><strong>{l.players}</strong><span>{l.all} ›</span></span>
      {event.entries.slice(0,3).map((p,i)=><span className="ac-sp-row" key={i} data-self={p.self}>
        <b>#{p.rank}</b><strong>{p.name}{p.self&&p.name!==l.you?" · "+l.you:""}</strong><b>{p.count}</b>
      </span>)}
      {!event.entries.length&&<small>{l.empty}</small>}
    </CommunityButton>
    </>}
    <CommunityButton data-ac-sprint-focus={upcoming?"":undefined} onGamepadFocus={upcoming?showHeader:undefined} className="ac-sp-line" onSelect={()=>open(l.activity,<div className="ac-sp-stack">
      <p>{l.rules.replace("{goal}",String(event.goal))}</p>
      {event.providers.map(row=><div key={row.provider} className="ac-sp-between"><strong>{platform(row.provider)}</strong><b>{row.count}</b></div>)}
      <small>{date(event.startsAt)} – {date(event.endsAt-1)} UTC</small>
      <small>{l.next} · {date(event.nextStartsAt)}</small>
    </div>)}>
      <div><strong>{l.activity}</strong>
        <small>{event.providers.slice(0,3).map(p=>platform(p.provider)+" "+p.count).join(" · ")||l.goal}</small></div><b>›</b>
    </CommunityButton>
    <SprintCase viewer={viewer}/>
    {error&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{l.unavailable} · {t("qamGamesRetry")}</CommunityButton>}
  </div>;
}

const styles=`
.ac-sp-detail.ac-sp-participant{flex:1;min-height:0}
.ac-sp-participant-header{display:grid;flex:none;gap:6px;padding:0 5px}
.ac-sp .ac-community-control,.ac-sp-detail .ac-community-control,.ac-sp-case.ac-community-control{width:100%;text-align:left;justify-content:space-between}
.ac-sp .ac-community-control:is(:focus,.gpfocus,.ac-community-control-focused),.ac-sp-detail .ac-community-control:is(:focus,.gpfocus,.ac-community-control-focused),.ac-sp-case.ac-community-control:is(:focus,.gpfocus,.ac-community-control-focused){background:#214c69;color:white;box-shadow:inset 0 0 0 2px #a5eaff}
.ac-sp-achievement-description{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
.ac-sp-participant-medal{font-size:clamp(12px,1vw,15px);line-height:1.22;display:flex;align-items:center;gap:6px;padding:4px 8px;border:1px solid #6be4fd45;border-radius:8px;background:#10293d}
.ac-sp-participant-medal>div{min-width:0;overflow-wrap:anywhere}
.ac-sp-participant-medal strong,.ac-sp-participant-medal small{display:block}
.ac-sp-participant-medal strong{line-height:1.12}
.ac-sp-participant-medal small{font-size:clamp(11px,.8vw,12px);line-height:1.15}
.ac-sp-award-icon{width:36px;height:36px;flex:none;object-fit:contain}
.ac-sp-award-placeholder{display:grid;place-items:center;border-radius:6px;background:#142639;color:#cadce9}
.ac-sp-milestones{display:flex;flex-wrap:wrap;gap:4px;max-width:100%;margin-top:4px;font-size:.81em}
.ac-sp-milestones>span{display:inline-flex;align-items:center;gap:4px;min-width:0;padding:2px 6px;border-radius:5px;background:#101b2c;box-shadow:inset 0 0 0 1px #ffffff38;line-height:1.2;overflow-wrap:anywhere}
.ac-sp-milestones svg{flex:none}
.ac-sp-award>div{flex:1;min-width:0;overflow-wrap:anywhere}
.ac-sp-award>b{flex:none}
.ac-sp-award-summary{display:flex;align-items:center;gap:8px;overflow-wrap:anywhere}
.ac-sp-award-summary small{display:block}
.ac-sp-line>div,.ac-sp-case>div{display:flex;flex-direction:column;align-items:flex-start}
.ac-sp .ac-sp-standings.ac-community-control{display:flex;flex-direction:column;align-items:stretch}
.ac-sp-detail .ac-sp-row.ac-community-control{display:grid}
.ac-sp .ac-sp-steps b{flex:none}
.ac-sp .ac-sp-own{min-width:0;flex-wrap:wrap}
.ac-sp .ac-sp-own>div{flex:1 1 124px;min-width:0}
.ac-sp .ac-sp-steps{flex:none}
.ac-sp .ac-sp-steps b[data-earned=true]{font-size:0}
.ac-sp .ac-sp-steps b[data-earned=true]::before{content:"";width:11px;height:6px;border:solid currentColor;border-width:0 0 2px 2px;transform:rotate(-45deg) translateY(-1px)}
.ac-sp-detail .ac-sp-stack .ac-community-control{min-height:44px}
.ac-sp-detail .ac-sp-stack .ac-community-control strong{white-space:normal}
.ac-sp .ac-sp-top strong{overflow-wrap:anywhere}
.ac-sp .ac-sp-row strong,.ac-sp-detail .ac-sp-row strong{min-width:0;white-space:normal;overflow-wrap:anywhere;line-height:1.28}


.ac-sp,.ac-sp-stack,.ac-sp-detail{display:flex;flex-direction:column;min-width:0;gap:7px;line-height:1.24;font-size:clamp(14px,1.3vw,18px);padding:3px 5px}
.ac-sp-top,.ac-sp-total,.ac-sp-between{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap}
.ac-sp-top strong{font-size:1.18em;letter-spacing:-.02em}
.ac-sp-clock{display:flex;align-items:center;gap:6px;color:#c1d9e8;font-size:.92em}
.ac-sp-clock b{color:#ffdc94;letter-spacing:.04em;font-variant-numeric:tabular-nums}
.ac-sp-hero{position:relative;overflow:hidden;background:radial-gradient(ellipse at 92% 10%,#823f864d,transparent 58%),linear-gradient(115deg,#113e52,#202e57);padding:10px 14px;border:1px solid #6be4fd5c;border-radius:9px}
.ac-sp-hero:before{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(115deg,transparent 0 15px,#99f8ff06 16px 21px)}
.ac-sp-kickoff{display:grid;grid-template-columns:1fr auto;align-items:end;gap:6px 12px;padding:13px 15px}
.ac-sp-kickoff>strong{font-size:clamp(16px,2.2vw,25px);grid-column:1/-1}
.ac-sp-kickoff .ac-sp-clock{display:grid;justify-items:start;gap:2px;grid-column:1/-1}
.ac-sp-kickoff .ac-sp-clock b{display:block;font-size:clamp(29px,5.6vw,52px);line-height:1.04;letter-spacing:.025em}
.ac-sp-kickoff>small{font-size:.87em;color:#d4e5ef}
.ac-sp-kickoff-goal{display:flex;align-items:baseline;gap:7px;line-height:1.2;color:#d4e5ef;text-align:right;font-size:.85em}
.ac-sp-kickoff-goal b{color:#9ff4f8;font-size:1.45em}
.ac-sp-recap{margin:5px 0 0;color:#d4e5ef}
.ac-sp-total b{font-size:1.32em;color:#9ff4f8;font-variant-numeric:tabular-nums}
.ac-sp-total:last-child{font-size:.9em;color:#d4e5ef}
.ac-sp-total strong,.ac-sp-gold{color:#ffe09b}
.ac-sp-track{height:9px;border-radius:12px;background:#0d192c;margin:7px 0;overflow:hidden}
.ac-sp-track div{height:100%;border-radius:inherit;background:linear-gradient(90deg,#4fb4fa,#7ff1d7);box-shadow:0 0 9px #67d9ff}
.ac-sp .ac-community-control,.ac-sp-detail .ac-community-control,.ac-sp-case.ac-community-control{display:flex;align-items:center;gap:9px;
  min-width:0;min-height:36px;border-radius:7px;padding:8px 11px;background:#223649;color:#f1f8ff;box-sizing:border-box;font-size:1em}
.ac-sp .ac-community-control:is(:focus,.gpfocus,:hover),.ac-sp-detail .ac-community-control:is(:focus,.gpfocus,:hover),.ac-sp-case.ac-community-control:is(:focus,.gpfocus,:hover){background:#214c69;color:white;box-shadow:inset 0 0 0 2px #a5eaff}
.ac-sp-case>div,.ac-sp-line>div,.ac-sp-own>div{min-width:0;flex:1}
.ac-sp-case small,.ac-sp-line small,.ac-sp-own small,.ac-sp-standings small{display:block;color:#cadce9;white-space:normal;overflow-wrap:anywhere;line-height:1.25;margin-top:3px}
.ac-sp-case.ac-community-control{background:linear-gradient(110deg,#3b3355,#203a58);font-size:.96em}
.ac-sp-steps,.ac-sp-actions{display:flex;gap:5px}
.ac-sp-steps b{box-sizing:border-box;font-size:14px;line-height:1;display:grid;place-items:center;background:#142639;border:1px solid #607993;color:#b9ccdc;border-radius:5px;width:26px;height:26px}
.ac-sp-steps b[data-earned=true]{color:#ffda8a;background:#564029;border-color:#ffc672}
.ac-sp .ac-sp-standings{display:grid;grid-template-columns:minmax(0,1fr);gap:3px}
.ac-sp-standings .ac-sp-between span{font-size:.91em;color:#98dafa}
.ac-sp-row,.ac-sp-detail .ac-sp-row{display:grid;grid-template-columns:3.3em minmax(0,1fr) auto;align-items:center;gap:4px;padding-block:2px;font-variant-numeric:tabular-nums}
.ac-sp-row strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-sp-row b:first-child{color:#ffda8a}
.ac-sp-row[data-self=true] strong{color:#88f5e1}
.ac-sp-detail {padding:5px 8px;overflow-wrap:anywhere}
.ac-sp-actions>*{flex:1}
@media(max-height:620px){.ac-sp{gap:5px}.ac-sp .ac-community-control{padding:6px 10px}.ac-sp-hero{padding:7px 11px}}
`;
