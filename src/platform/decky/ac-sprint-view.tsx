import { acDisplayName } from "./ac-player-name";
import { awardImageSources, fallbackAwardImages } from "./ac-award-artwork";
import { useEffect, useState, useRef, type CSSProperties } from "react";
import { Focusable, GamepadButton, type GamepadEvent } from "@decky/ui";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { subscribeAcPlayerRelations } from "./ac-cloud-players";
import { subscribeCloudAccess } from "./ac-cloud-sync";
import { watchCloudScore } from "./ac-cloud-score-refresh";
import { sprintLabels } from "./ac-sprint-labels";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

import { CommunityButton, CommunityScopes, communityPlayerStyles } from "./ac-community-player-controls";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll, scrollDetailRegion } from "./decky-modal-scroll";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { AcLevel } from "./ac-level";
import { trophyLibrary } from "./ac-matchup";
import { WeekendSprintBadge } from "./ac-sprint-badge";
import { Mark } from "./ac-milestone-mark";
import { medalCss } from "./ac-milestone-styles";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { milestoneSymbols, type MarkKind } from "./decky-milestone-labels";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyQamStateSkeleton } from "./ac-qam-state-skeleton";
import { qamStateStyles } from "./decky-qam-state-styles";
import { needsPsnAwardMetadata, resolveSprintAwards, type SprintAward, type SprintUnlock } from "./ac-sprint-awards";

type EventData = {
  startsAt:number; endsAt:number; nextStartsAt:number; now:number; receivedAt?:number; target:number; goal:number;
  unlocks:number; communityUnlocks:number; players:number; finishers:number; rank:number;
  entries:Standing[]; more:boolean;
  providers:{provider:string;count:number}[]; items:SprintUnlock[];
};
type Standing = {id?:string|undefined;name:string;rank:number;count:number;self:boolean;tied?:true};
type SprintDetail = Standing & {
  level:number;items:SprintUnlock[];more:boolean;metadataPending?:true;
  keys?:string[];observedCount?:number;
};
type EventActivity = {
  startsAt:number; endsAt:number; unlocks:number; rank:number; total:number;
  more?:boolean; tied?:true; entries:(Standing & {id:string})[]; providers:{provider:string;count:number;players?:number}[];
};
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
const activityCache=createCloudProgressCache<EventActivity>(s=>Math.max(0,Math.min(60000,s.endsAt-Date.now())));
const participantCacheTtl=5*60_000;
const detailCache=createCloudProgressCache<SprintDetail>(s=>s.metadataPending?sprintMetadataRetry:participantCacheTtl,24,{invalidateOnScore:false});
const caseCache=createCloudProgressCache<TrophyCase>(()=>participantCacheTtl,24,{invalidateOnScore:false});
const resolvedAwards=new WeakMap<SprintUnlock,{viewer:string;locale:string;award:SprintAward;expiresAt:number}>();
const awardCache=createCloudProgressCache<(SprintAward|undefined)[]>(()=>sprintCacheTtl,24);
subscribeAcPlayerRelations(viewer=>{
  eventCache.invalidate(viewer);
  activityCache.invalidate(viewer);
  detailCache.invalidate(viewer);
  caseCache.invalidate(viewer);
  awardCache.invalidate(viewer);
});

const labels=()=>sprintLabels[readNativeSteamLocale()];
function weeklyRank(rank:number,tied:boolean|undefined) {
  const value=new Intl.NumberFormat(readNativeSteamLocale()).format(rank);
  return tied?labels().tiedRank.replace("{rank}",value):"#"+value;
}
const date=(stamp:number)=>new Date(stamp).toLocaleDateString(undefined,{dateStyle:"medium"});
const localStart=(stamp:number)=>new Intl.DateTimeFormat(undefined,{
  weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZoneName:"short",
}).format(stamp);
const platforms:Record<string,string>={steam:"Steam",ra:"RetroAchievements",retroachievements:"RetroAchievements",psn:"PSN",
  xenia:"Xenia",rpcs3:"RPCS3",shadps4:"shadPS4","xbox-network":"Xbox Network",gog:"GOG"};
const platform=(key:string)=>platforms[key]??key;
const integer=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const playerId=(id:unknown):id is string=>typeof id==="string"&&/^AC-[A-F0-9]{20}$/.test(id);
function validAwardDisplay(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const display=value as Record<string,unknown>;
  const limits:Record<string,number>={name:256,game:256,description:800,icon:2048};
  return typeof display["name"]==="string" && !!display["name"].trim()
    && Object.entries(display).every(([key,field])=>key==="rate"
      ? typeof field==="number" && field>0 && field<=100
      : Object.hasOwn(limits,key) && typeof field==="string" && field.length<=limits[key]!);
}
function validUnlock(item:SprintUnlock, event:Pick<EventData,"startsAt"|"endsAt">, self:boolean) {
  return item && typeof item.provider==="string" && /^[a-z0-9-]{1,32}$/.test(item.provider)
    && ((item.game===undefined && item.achievement===undefined)
      || (typeof item.game==="string" && /^[A-Za-z0-9_.:-]{1,160}$/.test(item.game)
        && typeof item.achievement==="string" && /^[ -~]{1,160}$/.test(item.achievement)))
    && (item.steamArt===undefined || item.provider==="steam" && typeof item.steamArt==="string" && item.steamArt.length<=1024)
    && (item.steamName===undefined || item.provider==="steam" && typeof item.steamName==="string" && item.steamName.length<=512)
    && (item.steamGame===undefined || item.provider==="steam" && typeof item.steamGame==="string" && item.steamGame.length<=512)
    && (item.steamDescription===undefined || item.provider==="steam" && typeof item.steamDescription==="string" && item.steamDescription.length<=800)
    && (item.display===undefined || item.provider!=="steam" && validAwardDisplay(item.display))
    && (item.psnDisplay===undefined || item.provider==="psn" && validAwardDisplay(item.psnDisplay))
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
async function fetchDetail(viewer:string,event:Pick<EventData,"startsAt"|"endsAt">,entry?:Standing,offset=0,weekly=false,provider?:string,previous?:SprintDetail|null) {
  const id=entry?.self ? undefined : entry?.id;
  const previousItems=new Map(previous?.keys?.map((key,index)=>[key,previous.items[index]]));
  const detail=await request<Omit<SprintDetail,"items"> & {items:(SprintUnlock|string)[]}>(viewer,{
    action:weekly?"weekly_detail":"detail",...(id&&{id}),start:event.startsAt,offset,pageSize:100,
    ...(provider&&{provider}),...(previous!==undefined&&{known:[...previousItems.keys()]}),
  });
  if (!playerId(detail.id) || id && detail.id!==id || detail.self!==!id || typeof detail.name!=="string"
    || ![detail.level,detail.count,detail.rank].every(integer) || !Array.isArray(detail.items) || detail.items.length>100
    || typeof detail.more!=="boolean" || (detail.metadataPending!==undefined && detail.metadataPending!==true)
    || (detail.keys!==undefined && (!Array.isArray(detail.keys) || detail.keys.length!==detail.items.length
      || detail.keys.some(key=>typeof key!=="string"||!/^[a-f0-9]{32}$/u.test(key))))) {
    throw Error("Invalid Sprint detail");
  }
  const items=detail.items.map((row,index)=>typeof row==="string"
    ? detail.keys?.[index]===row ? previousItems.get(row) : undefined : row);
  if (!items.every((item):item is SprintUnlock=>item!==undefined&&validUnlock(item,event,detail.self))) {
    throw Error("Invalid Sprint detail");
  }
  return {...detail,items};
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

function inspect(title:string,node:React.ReactNode,launcher:HTMLElement|null,options?:{
  ownsScroll?:boolean; action?: {label:string;run():void};
}) {
  const viewer=readDeckySteamShortcutViewer();
  if(!viewer)return;
  let actionSelected=false;
  openDeckyStandardModal({title,closeLabel:t("close"),viewportSafe:true,fitSteamContent:true,preserveCompactSession:true,
    onClose:()=>{
      if(actionSelected)options?.action?.run();
      else if(launcher?.isConnected)requestDeckySteamGamepadFocusAfterMount(launcher);
    },
    renderContent:close=><SprintModalContent viewer={viewer} close={close}>{options?.ownsScroll ? node :
      <DeckyModalScroll kind="achievement-details"><div className="ac-sp-detail"><style>{styles}{medalCss}</style>
        {node}{options?.action&&<CommunityButton onSelect={()=>{actionSelected=true;close();}}>{options.action.label}</CommunityButton>}
      </div></DeckyModalScroll>}
    </SprintModalContent>});
}
function PlaceList({viewer,event,openPlayer}:{viewer:string;event:EventData;openPlayer:OpenEventPlayer}) {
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
      const row=<><b>#{p.rank}</b><strong>{acDisplayName(p)}{p.self&&p.name!==l.you?" · "+l.you:""}</strong><b>{p.count}</b></>;
      if (!p.id&&!p.self) return <div key={offset+i} className="ac-sp-row">{row}</div>;
      return <CommunityButton key={p.id??offset+i} onSelect={()=>{
        const cached=eventCache.peek(viewer,offset?JSON.stringify([event.startsAt,offset]):"");
        const latest=cached?.startsAt===page.startsAt?cached:page;
        const entry=latest.entries.find(candidate=>p.id?candidate.id===p.id:candidate.self)??p;
        inspect(acDisplayName(entry),<SprintAwards viewer={viewer} event={latest} entry={entry}
          onProfile={()=>{if(entry.id)openPlayer({...entry,id:entry.id},root.current?.ownerDocument.activeElement as HTMLElement|null);}}/>,
          root.current?.ownerDocument.activeElement as HTMLElement|null,{ownsScroll:true});
      }} className="ac-sp-row" data-self={p.self}>{row}</CommunityButton>;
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

function sprintAwardRarity(rate?:number):"rare"|"ultra"|undefined {
  if(rate===undefined||!(rate>0&&rate<10))return undefined;
  return rate<1?"ultra":"rare";
}

function SprintAwardMilestones({award,compact=false}:{award:SprintAward|undefined;compact?:boolean}) {
  if(!award)return null;
  const badges:{kind:MarkKind;label:string}[]=[];
  if(award.first)badges.push({kind:"first",label:t("mileFirst")});
  const rarity=sprintAwardRarity(award.rate);
  if(rarity)badges.push({kind:rarity,label:t(rarity==="ultra"?"mileUltra":"mileRare")});
  if(award.completed)badges.push({kind:"completed",label:t("milestoneCompleted")});
  if(!badges.length)return null;
  return <div className="ac-sp-milestones">
    {badges.map(({kind,label})=><span key={kind} data-ac-sprint-milestone={kind} style={{color:milestoneSymbols[kind].color}}
      role={compact?"img":undefined} aria-label={compact?label:undefined} title={compact?label:undefined}>
      <MilestoneSymbol kind={kind} size={15}/>{!compact&&label}
    </span>)}
  </div>;
}

function SprintAwardArtwork({icon,backup,app,provider="steam",kind,size=36}:{
  icon?:string|undefined;backup?:string|undefined;app?:string|undefined;provider?:string;
  kind?:MarkKind|undefined;size?:number;
}) {
  const [attempt,setAttempt]=useState(0);
  const [inline,setInline]=useState<string>();
  const sources=awardImageSources(provider,app,icon,backup);
  const missing=attempt===sources.length;
  useEffect(()=>{
    if(!missing)return;
    let active=true;
    void fallbackAwardImages(provider,awardImageSources(provider,app,icon,backup)).then(value=>{
      if(active&&value)setInline(value);
    });
    return ()=>{active=false;};
  },[provider,app,icon,backup,missing]);
  const source=sources[attempt]??(missing?inline:undefined);
  const nextImage=()=>setAttempt(n=>n+1);
  if(kind)return <Mark kind={kind} size={size} art={source} game onArtError={nextImage}/>;
  return source
    ? <img className="ac-sp-award-icon" src={source} alt="" onError={nextImage}/>
    : <span className="ac-sp-award-placeholder ac-sp-award-icon" aria-hidden="true"><DeckyQamDesignIcon name="trophy" size="sm"/></span>;
}

function AchievementAwardDetails({award,artwork,title,info,percent,theme}:{
  award:SprintAward; artwork:Parameters<typeof SprintAwardArtwork>[0]; title:string;
  info:string; percent:string|undefined; theme:CSSProperties|undefined;
}) {
  const l=labels();
  return <div className="ac-sp-stack ac-sp-award-detail" data-ac-award-mark={artwork.kind} style={theme}>
    <div className="ac-sp-award-summary">
      <SprintAwardArtwork {...artwork} size={48}/><div><strong>{title}</strong><small>{info}</small></div>
    </div>
    {award.description&&<p className="ac-sp-achievement-description">{award.description}</p>}
    <p className="ac-sp-award-rate">{percent ? l.rarity.replace("{rate}",percent) : l.unknownRarity}</p>
    <SprintAwardMilestones award={award}/>
  </div>;
}

export function openPinnedAward(title:string,award:SprintAward,item:SprintUnlock|undefined,launcher:HTMLElement|null,
  action?:{label:string;run():void}) {
  const locale=readNativeSteamLocale();
  const kind:MarkKind|undefined=sprintAwardRarity(award.rate)??(award.completed?"completed":award.first?"first":undefined);
  const theme=kind?{ "--mk":milestoneSymbols[kind].color } as CSSProperties:undefined;
  const fractional=award.rate!==undefined&&award.rate>0&&award.rate<.01;
  const percent=award.rate===undefined?undefined:(fractional?"<":"")+
    ((fractional ? .01 : award.rate)/100).toLocaleString(locale,{style:"percent",maximumFractionDigits:2});
  const info=[award.game,item?.provider ? platform(item.provider) : undefined,
    item?.at===undefined ? undefined : new Date(item.at).toLocaleString(locale,{dateStyle:"medium",timeStyle:"short"})]
    .filter(Boolean).join(" · ");
  const artwork={icon:award.icon,backup:award.backupIcon,app:item?.game,kind,...(item?.provider&&{provider:item.provider})};
  inspect(title,award.name || award.completed
    ? <AchievementAwardDetails award={award} artwork={artwork} title={title} info={info} percent={percent} theme={theme}/>
    : <p>{labels().unknownDetails}</p>,launcher,action?{action}:undefined);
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

function SprintAwards({viewer,event,entry,onProfile,provider}:{viewer:string;event:EventData|EventActivity;entry?:Standing;onProfile?:()=>void;provider?:string|undefined}) {
  const sprint="target" in event ? event : undefined;
  const l=labels();
  const self=!entry||entry.self;
  const [detail,setDetail]=useState<SprintDetail>();
  const [offset,setOffset]=useState(0);
  const [attempt,retry]=useState(0);
  const [failed,setFailed]=useState(false);
  const [loading,setLoading]=useState(true);
  const [awardState,setAwardState]=useState<{items:SprintUnlock[];values:(SprintAward|undefined)[]}>();
  const [trophyCase,setTrophyCase]=useState<TrophyCase>();
  const items=detail?.items??(self&&sprint?sprint.items:noUnlocks);
  const awards=awardState?.items===items?awardState.values:[];
  const count=detail?.count??entry?.count??event.unlocks;
  const rank=detail?.rank??entry?.rank??event.rank;
  const saved=sprint&&sprint.now>=sprint.endsAt?trophyCase?.history.find(row=>row.start===event.startsAt):undefined;
  const root=useRef<HTMLDivElement>(null);
  const initialFocus=useRef(false);
  const retriedPages=useRef(new Set<string>());
  const refreshFirstPage=useRef(false);
  useEffect(()=>{
    let current=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const pageKey=JSON.stringify([event.startsAt,sprint?sprint.now>=sprint.endsAt:"weekly",self?null:entry?.id,offset,provider]);
    const observed=entry?.count??event.unlocks;
    const readPage=()=>{
      const previous=detailCache.retained(viewer,pageKey);
      const countChanged=previous!==undefined && previous.count!==observed && previous.observedCount!==observed;
      const refresh=countChanged||(!offset&&refreshFirstPage.current);
      if(!offset)refreshFirstPage.current=false;
      return detailCache.read(viewer,async()=>({
        ...await fetchDetail(viewer,event,entry,offset,!sprint,provider,previous??null),
        observedCount:observed,
      }),pageKey,refresh);
    };
    const applyPage=(next:SprintDetail)=>{
      if(!current)return;
      if(offset&&detail&&next.count!==detail.count){
        refreshFirstPage.current=true;
        setOffset(0);
        return;
      }
      setDetail(previous=>{
        if(!offset||!previous)return next;
        const {keys,...page}=next;
        return {...page,items:[...previous.items.slice(0,offset),...page.items],
          ...(previous.keys&&keys&&{keys:[...previous.keys.slice(0,offset),...keys]})};
      });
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
  },[viewer,event,entry,offset,attempt,self,sprint,provider]);
  useEffect(()=>{
    let current=true;
    if(!items.length){setAwardState(undefined);return;}
    const setAwards=(values:(SprintAward|undefined)[])=>setAwardState({items,values});
    const locale=readNativeSteamLocale();
    const scope=JSON.stringify([self,locale,items]);
    const cached=awardCache.peek(viewer,scope);
    const reused=items.map(item=>{
      const record=resolvedAwards.get(item);
      return record?.viewer===viewer&&record.locale===locale&&record.expiresAt>Date.now()?record.award:undefined;
    });
    setAwards(cached??reused);
    if(!cached)void awardCache.read(viewer,async()=>{
      const resolved=[...reused];
      if(resolved.some(award=>award===undefined)) {
        await resolveSprintAwards(viewer,items,self,()=>readDeckySteamShortcutViewer()===viewer,(index,award)=>{
          resolved[index]=award;
          const item=items[index];
          if(item&&award.name) {
            const partialPsn=item.provider==="psn"&&needsPsnAwardMetadata(award);
            resolvedAwards.set(item,{viewer,locale,award,expiresAt:partialPsn?Date.now()+60_000:Infinity});
          }
          if(current)setAwards([...resolved]);
        },reused);
      }
      return resolved;
    },scope).then(resolved=>{if(current)setAwards(resolved);}).catch(()=>{if(current)setAwards(reused.map(award=>award??{}));});
    return ()=>{current=false;};
  },[viewer,items,self]);
  useEffect(()=>{
    if(initialFocus.current||loading)return;
    const first=root.current?.querySelector<HTMLElement>('[role="button"]');
    if(first){
      initialFocus.current=true;
      return requestDeckySteamGamepadFocusAfterMount(first);
    }
  },[items,loading,awards]);
  return <div className="ac-sp-detail ac-sp-participant">
    <style>{styles}{medalCss}{qamStateStyles}</style>
    <div className="ac-sp-participant-header">
      <div className="ac-sp-between">
        <strong>{self?l.progress:l.participantUnlocks} · {count}{self&&sprint&&"/"+sprint.target}
          {rank>0&&" · "+(sprint?"#"+rank:weeklyRank(rank,detail ? detail.tied : entry?.tied))}</strong>
        {entry&&<AcLevel level={detail?.level}/>}
        {onProfile&&<CommunityButton className="ac-sp-profile-link" onSelect={onProfile}>{l.viewProfile} ›</CommunityButton>}
      </div>
      {sprint&&<SprintParticipantMedal event={sprint} count={count} saved={saved}/>}
    </div>
    <DeckyModalScroll kind="achievement-details"><div ref={root} className="ac-sp-stack">
      {sprint&&count>=sprint.target&&<WeekendSprintBadge/>}
      {items.map((item,index)=>{
        const award=awards[index];
        if(!award)return null;
        const time=self&&item.at!==undefined?new Date(item.at).toLocaleString(undefined,{
          dateStyle:"medium",timeStyle:"short",
        }):undefined;
        const rarity=sprintAwardRarity(award.rate);
        const kind:MarkKind|undefined=rarity??(award.completed?"completed":award.first?"first":undefined);
        const theme=kind?{ "--mk":milestoneSymbols[kind].color } as CSSProperties:undefined;
        const fractional=award.rate!==undefined&&award.rate>0&&award.rate<.01;
        const percent=award.rate===undefined?undefined:(fractional?"<":"")+
          ((fractional ? .01 : award.rate)/100).toLocaleString(readNativeSteamLocale(),{
            style:"percent",maximumFractionDigits:2,
          });
        const title=award.name||l.unknownDetails;
        const info=[award.game,platform(item.provider),time].filter(Boolean).join(" · ");
        const artwork={ icon:award.icon, backup:award.backupIcon, app:item.game, provider:item.provider, kind };
        const artworkKey=JSON.stringify([item.provider,item.game,award.icon,award.backupIcon]);
        const key=detail?.keys?.[index];
        return <CommunityButton className="ac-sp-line ac-sp-award" data-ac-award-mark={kind}
          style={theme} key={key&&detail?.keys?.lastIndexOf(key)===index?key:index}
          onSelect={()=>inspect(title,<AchievementAwardDetails award={award} artwork={artwork} title={title}
            info={info} percent={percent} theme={theme}/>,root.current?.ownerDocument.activeElement as HTMLElement|null)}>
          <SprintAwardArtwork key={artworkKey} {...artwork}/>
          <div><strong>{title}</strong><small>{info}</small>
            <SprintAwardMilestones award={award} compact/>
          </div>
          <b>{percent??"›"}</b>
        </CommunityButton>;
      })}
      {(loading||items.some((_,index)=>!awards[index]))&&<div className="ac-sp-load-state">
        <DeckyQamStateSkeleton label={t("qamStateLoadingAchievements")} rows={Math.min(5,Math.max(1,count-awards.filter(Boolean).length))}/>
      </div>}
      {failed&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{l.unavailable} · {t("qamGamesRetry")}</CommunityButton>}
      {!failed&&detail?.more&&<CommunityButton disabled={loading} onSelect={()=>setOffset(n=>n+100)}>{l.more}</CommunityButton>}
      {sprint&&self&&count<sprint.target&&<p>{l.goal}</p>}
      {sprint&&(entry||sprint.now>=sprint.endsAt)&&<SprintCase viewer={viewer} id={self?undefined:entry?.id} onRead={setTrophyCase}/>}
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

async function fetchEventActivity(viewer:string,event:ActivityEvent,filter?:{provider:string;start:number;offset:number}) {
  const x=await request<EventActivity>(viewer,{action:event==="weekly"?"weekly_activity":"monthly_completions",...filter});
  const days=(x.endsAt-x.startsAt)/86400000;
  const validWindow=event==="weekly" ? days===7 : Number.isInteger(days)&&days>=28&&days<=31;
  if (filter&&(x.startsAt!==filter.start || typeof x.more!=="boolean" || !Array.isArray(x.providers) || x.providers.some(p=>p.provider!==filter.provider))
    || ![x.startsAt,x.endsAt,x.unlocks,x.rank,x.total].every(integer)
    || !validWindow || x.unlocks>x.total
    || !Array.isArray(x.entries) || x.entries.length>10
    || !x.entries.every(row=>row&&playerId(row.id)&&typeof row.name==="string"&&row.name.length<=24
      &&integer(row.count)&&integer(row.rank)&&typeof row.self==="boolean")
    || !Array.isArray(x.providers) || !x.providers.every(row=>row&&typeof row.provider==="string"&&integer(row.count)&&(row.players===undefined||integer(row.players)))) {
    throw Error("Invalid event activity");
  }
  return x;
}

type OpenEventPlayer=(player:Standing & {id:string},launcher:HTMLElement|null)=>void;

type CompletionItem={provider:string;title?:string;app?:string;at?:number};
type CompletionDetail=Standing & {level:number;more:boolean;items:CompletionItem[]};

async function fetchCompletionDetail(viewer:string,activity:EventActivity,entry:Standing & {id:string},offset:number,provider?:string) {
  const detail=await request<CompletionDetail>(viewer,{action:"monthly_detail",id:entry.id,start:activity.startsAt,offset,pageSize:100,...(provider&&{provider})});
  if (detail.id!==entry.id || detail.self!==entry.self || typeof detail.name!=="string"
    || ![detail.level,detail.count,detail.rank].every(integer)
    || typeof detail.more!=="boolean" || !Array.isArray(detail.items) || detail.items.length>100
    || !detail.items.every(item=>item&&/^[a-z0-9-]{1,32}$/.test(item.provider)
      && (item.title===undefined || typeof item.title==="string"&&item.title.length<=256)
      && (item.app===undefined || item.provider==="steam"&&/^[1-9]\d{0,9}$/.test(item.app))
      && (detail.self ? integer(item.at)&&item.at>=activity.startsAt&&item.at<activity.endsAt : item.at===undefined))) {
    throw Error("Invalid monthly completion detail");
  }
  return detail;
}

const completionCache=createCloudProgressCache<CompletionDetail>(()=>30000);
subscribeAcPlayerRelations(completionCache.invalidate);

function CompletionAwards({viewer,activity,entry,onProfile,provider}:{
  viewer:string;activity:EventActivity;entry:Standing & {id:string};onProfile:()=>void;provider?:string|undefined;
}) {
  const l=labels();
  const [detail,setDetail]=useState<CompletionDetail>();
  const [offset,setOffset]=useState(0);
  const [attempt,retry]=useState(0);
  const [loading,setLoading]=useState(true);
  const [failed,setFailed]=useState(false);
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    let current=true;
    setLoading(true);
    setFailed(false);
    void completionCache.read(viewer,()=>fetchCompletionDetail(viewer,activity,entry,offset,provider),
      JSON.stringify([activity.startsAt,entry.id,offset,provider]))
      .then(next=>{if(current)setDetail(previous=>offset&&previous
        ? {...next,items:[...previous.items.slice(0,offset),...next.items]} : next);})
      .catch(()=>{if(current)setFailed(true);})
      .finally(()=>{if(current)setLoading(false);});
    return ()=>{current=false;};
  },[viewer,activity,entry,offset,attempt,provider]);
  useEffect(()=>{
    if(loading||offset)return;
    const row=root.current?.querySelector<HTMLElement>('[tabindex="0"]');
    if(row)return requestDeckySteamGamepadFocusAfterMount(row);
  },[loading,offset]);
  const library=detail?.items.some(item=>item.app)?trophyLibrary(readNativeSteamLocale()):[];
  return <div className="ac-sp-detail ac-sp-participant">
    <style>{styles}</style>
    <div className="ac-sp-participant-header ac-sp-between">
      <strong>{l.monthlyCompletionist} · {detail?.count??entry.count} · #{detail?.rank??entry.rank}</strong>
      <AcLevel level={detail?.level}/>
      <CommunityButton className="ac-sp-profile-link" onSelect={onProfile}>{l.viewProfile} ›</CommunityButton>
    </div>
    <DeckyModalScroll kind="achievement-details"><div ref={root} className="ac-sp-stack">
      {detail?.items.map((item,index)=><Focusable key={index} role="group" tabIndex={0} {...{focusable:true}} className="ac-sp-week-section">
        <strong>{item.title || library.find(game=>game.id===Number(item.app))?.name || l.completedSet.replace("{n}",String(index+1))}</strong>
        <small>{[platform(item.provider),item.at===undefined?undefined:new Date(item.at).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})].filter(Boolean).join(" · ")}</small>
      </Focusable>)}
      {loading&&<small role="status">{t("qamChecking")}</small>}
      {failed&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{t("qamGamesRetry")}</CommunityButton>}
      {!failed&&detail?.more&&<CommunityButton disabled={loading} onSelect={()=>setOffset(n=>n+100)}>{l.more}</CommunityButton>}
    </div></DeckyModalScroll>
  </div>;
}

type EventPlayerRow=EventActivity["entries"][number];
type ShowEventPlayer=(entry:EventPlayerRow,launcher:HTMLElement|null,provider?:string)=>void;

function PlatformPlayers({activity,viewer,event,provider,showPlayer}:{
  activity:EventActivity;viewer:string;event:ActivityEvent;provider:string;showPlayer:ShowEventPlayer;
}) {
  const l=labels();
  const root=useRef<HTMLDivElement>(null);
  const [offset,setOffset]=useState(0);
  const [attempt,retry]=useState(0);
  const [page,setPage]=useState<EventActivity>();
  const [error,setError]=useState(false);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    let active=true;
    const filter={provider,start:activity.startsAt,offset};
    setLoading(true);
    setError(false);
    void activityCache.read(viewer,()=>fetchEventActivity(viewer,event,filter),JSON.stringify([event,filter]))
      .then(result=>{if(active)setPage(previous=>offset&&previous
        ? {...result,entries:[...previous.entries.slice(0,offset),...result.entries]}:result);})
      .catch(()=>{if(active)setError(true);})
      .finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[activity,viewer,event,provider,offset,attempt]);
  useEffect(()=>{
    if(loading)return;
    const row=root.current?.querySelectorAll<HTMLElement>('[role="button"]')[offset];
    if(row)return requestDeckySteamGamepadFocusAfterMount(row);
  },[loading,offset]);
  return <div ref={root} className="ac-sp-stack">
    <strong>{event==="weekly"?l.weeklyUnlocks:l.monthlyCompletionist} · {page?.total??activity.providers.find(p=>p.provider===provider)?.count}</strong>
    {page?.entries.map(p=><CommunityButton key={p.id} className="ac-sp-week-section ac-sp-row" aria-haspopup="dialog"
      data-ac-weekly-rank={event==="weekly"?"":undefined}
      onSelect={()=>showPlayer(p,root.current?.ownerDocument.activeElement as HTMLElement|null,provider)}>
      <b>{event==="weekly"?weeklyRank(p.rank,p.tied):"#"+p.rank}</b><strong>{acDisplayName(p)}{p.self&&p.name!==l.you?" · "+l.you:""}</strong><b>{p.count} ›</b>
    </CommunityButton>)}
    {loading&&!page&&<div className="ac-sp-load-state"><style>{qamStateStyles}</style>
      <DeckyQamStateSkeleton label={t("qamChecking")} rows={3}/>
    </div>}
    {!loading&&!error&&!page?.entries.length&&<small>{l.empty}</small>}
    {error&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{t("qamGamesRetry")}</CommunityButton>}
    {!error&&page?.more&&<CommunityButton disabled={loading} onSelect={()=>setOffset(n=>n+10)}>{l.more}</CommunityButton>}
  </div>;
}

function PlatformStatistics({activity,viewer,event,showPlayer}:{
  activity:EventActivity;viewer:string;event:ActivityEvent;showPlayer:ShowEventPlayer;
}) {
  const l=labels();
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const row=root.current?.querySelector<HTMLElement>('[tabindex="0"]');
    if(row)return requestDeckySteamGamepadFocusAfterMount(row);
  },[]);
  return <div ref={root} className="ac-sp-stack">
    <small>{date(activity.startsAt)} – {date(activity.endsAt-1)}</small>
    {activity.providers.map(p=>{
      const share=activity.total>0?p.count/activity.total:0;
      const percent=share.toLocaleString(readNativeSteamLocale(),{style:"percent",maximumFractionDigits:1});
      return <CommunityButton key={p.provider} className="ac-sp-week-section ac-sp-platform-stat" aria-haspopup="dialog"
        onSelect={()=>inspect(platform(p.provider),<PlatformPlayers activity={activity} viewer={viewer} event={event}
          provider={p.provider} showPlayer={showPlayer}/>,root.current?.ownerDocument.activeElement as HTMLElement|null)}>
        <strong className="ac-sp-platform-stat-name">{platform(p.provider)}</strong>
        <div className="ac-sp-platform-stat-facts">
          {p.players!==undefined&&<small>{l.players} · {p.players}</small>}
          <b>{p.count} · {percent}</b>
        </div>
        <progress value={p.count} max={activity.total||1} aria-label={platform(p.provider)}/>
      </CommunityButton>;
    })}
  </div>;
}

function EventActivityView({viewer,event,openPlayer}:{viewer:string;event:ActivityEvent;openPlayer:OpenEventPlayer}) {
  const monthly=event==="completionist";
  const l=labels();
  const [activity,setActivity]=useState(activityCache.peek(viewer,event));
  const content=useRef<HTMLDivElement>(null);
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  useEffect(()=>subscribeAcPlayerRelations(owner=>{
    if(owner===viewer){setActivity(undefined);retry(n=>n+1);}
  }),[viewer]);
  useEffect(()=>watchCloudScore(viewer,async active=>{
    try {
      const current=await activityCache.read(viewer,()=>fetchEventActivity(viewer,event),event);
      if(!active()||readDeckySteamShortcutViewer()!==viewer)return;
      setActivity(current);
      setError(false);
      return activityCache.timeLeft(viewer,event);
    } catch {
      if(active())setError(true);
      return 60000;
    }
  }),[viewer,attempt,event]);
  const showHeader=()=>{
    const viewport=content.current&&findDeckyScrollContainerAncestor(content.current);
    if(viewport)viewport.scrollTop=0;
  };
  useEffect(()=>{
    const root=content.current;
    if(!root)return;
    const reveal=(input:Event)=>{
      const direction=input as GamepadEvent;
      if(direction.defaultPrevented || direction.detail.button!==GamepadButton.DIR_UP ||
        !(direction.target as Element|null)?.closest("[data-ac-community-entry]"))return;
      scrollDetailRegion(direction,findDeckyScrollContainerAncestor(root));
    };
    root.addEventListener("vgp_ondirection",reveal,true);
    return ()=>root.removeEventListener("vgp_ondirection",reveal,true);
  },[]);
  const showPlayer:ShowEventPlayer=(player,launcher,provider)=>{
    if(!activity)return;
    const onProfile=()=>openPlayer(player,launcher?.ownerDocument.activeElement as HTMLElement|null);
    const detail=monthly?<CompletionAwards viewer={viewer} activity={activity} entry={player} provider={provider} onProfile={onProfile}/>
      :<SprintAwards viewer={viewer} event={activity} entry={player} provider={provider} onProfile={onProfile}/>;
    const title=acDisplayName(player);
    inspect(provider?title+" · "+platform(provider):title,detail,launcher,{ownsScroll:true});
  };
  const title=monthly?l.monthlyCompletionist:l.weeklyUnlocks;
  const standingsTitle=monthly?l.monthlyTop:l.weeklyTop;
  const numbers=new Intl.NumberFormat(readNativeSteamLocale());
  return <div className="ac-sp ac-sp-activity" ref={content}>
    <style>{qamStateStyles}</style>
    <Focusable role="group" tabIndex={0} {...{focusable:true}} className="ac-sp-week-section ac-sp-hero ac-sp-activity-summary"
      onGamepadFocus={showHeader} data-ac-community-entry="">
      <div className="ac-sp-between"><strong>{title}</strong>
        {activity&&<small>{date(activity.startsAt)} – {date(activity.endsAt-1)}</small>}</div>
      {activity ? <dl className="ac-sp-activity-metrics">
        <div><dt>{monthly?l.yourCompletions:l.progress}</dt><dd>{numbers.format(activity.unlocks)}</dd></div>
        <div><dt>{monthly?l.communityCompletions:l.community}</dt><dd>{numbers.format(activity.total)}</dd></div>
        <div><dt>{t("acBoardNear")}</dt><dd>{activity.rank?(monthly?"#"+numbers.format(activity.rank):weeklyRank(activity.rank,activity.tied)):"—"}</dd></div>
      </dl> : !error&&<div className="ac-sp-load-state"><DeckyQamStateSkeleton label={t("acBoardLoad")} rows={1}/></div>}
    </Focusable>
    {activity&&<>
      {activity.total===0&&<p className="ac-sp-week-section ac-sp-activity-empty">{monthly?l.noCompletions:l.empty}</p>}
      {!!activity.providers.length&&<CommunityButton className="ac-sp-week-section ac-sp-activity-platforms" aria-haspopup="dialog"
        onSelect={()=>inspect(l.topPlatforms,<PlatformStatistics activity={activity} viewer={viewer} event={event} showPlayer={showPlayer}/>,
          content.current?.ownerDocument.activeElement as HTMLElement|null)}>
        <div className="ac-sp-between"><strong>{l.topPlatforms}</strong><b aria-hidden="true">›</b></div>
        <div className="ac-sp-activity-platform-list">
          {activity.providers.slice(0,3).map(p=><span key={p.provider}>
            <strong>{platform(p.provider)}</strong><b>{numbers.format(p.count)}</b>
          </span>)}
        </div>
      </CommunityButton>}
      {!!activity.entries.length&&<section aria-label={standingsTitle} className="ac-sp-activity-standings"
        data-ac-weekly={monthly?undefined:""}>
        <strong className="ac-sp-activity-standings-title">{standingsTitle}</strong>
        {activity.entries.map(p=><CommunityButton key={p.id} aria-haspopup="dialog"
          className="ac-sp-row ac-sp-week-section ac-sp-activity-player" data-self={p.self}
          onSelect={()=>showPlayer(p,content.current?.ownerDocument.activeElement as HTMLElement|null)}>
          <span className="ac-sp-activity-rank">{monthly?"#"+numbers.format(p.rank):weeklyRank(p.rank,p.tied)}</span>
          <strong>{acDisplayName(p)}{p.self&&p.name!==l.you?" · "+l.you:""}</strong>
          <b>{numbers.format(p.count)}</b><span aria-hidden="true">›</span>
        </CommunityButton>)}
      </section>}
    </>}
    {error&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{t("qamGamesRetry")}</CommunityButton>}
  </div>;
}

const communityEvents=["sprint","weekly","completionist"] as const;
type CommunityEvent=typeof communityEvents[number];
type ActivityEvent=Exclude<CommunityEvent,"sprint">;

export function CommunityEventView({viewer,openPlayer}:{viewer:string;openPlayer:OpenEventPlayer}) {
  const l=labels();
  const [selected,select]=useState<CommunityEvent>("sprint");
  const titles={sprint:l.title,weekly:l.weeklyUnlocks,completionist:l.monthlyCompletionist};
  const root=useRef<HTMLDivElement>(null);
  const focusEvent=useRef(false);
  useEffect(()=>{
    const panel=root.current?.closest("[data-ac-community]");
    if(!panel)return;
    const onTrigger=(input:Event)=>{
      const event=input as GamepadEvent;
      const {button,is_repeat}=event.detail;
      const direction=button===GamepadButton.TRIGGER_LEFT?-1:button===GamepadButton.TRIGGER_RIGHT?1:0;
      if(!direction||event.defaultPrevented)return;
      event.preventDefault();
      event.stopPropagation();
      if(is_repeat)return;
      focusEvent.current=true;
      select(current=>communityEvents[(communityEvents.indexOf(current)+direction+communityEvents.length)%communityEvents.length]!);
      playDeckySteamNavigationSound(panel.ownerDocument);
    };
    panel.addEventListener("vgp_onbuttondown",onTrigger,true);
    return ()=>panel.removeEventListener("vgp_onbuttondown",onTrigger,true);
  },[]);
  useEffect(()=>{
    if(!focusEvent.current)return;
    focusEvent.current=false;
    const viewport=root.current&&findDeckyScrollContainerAncestor(root.current);
    if(viewport)viewport.scrollTop=0;
    const entry=root.current?.querySelector<HTMLElement>("[data-ac-community-entry], [data-ac-sprint-focus]");
    return requestDeckySteamGamepadFocusAfterMount(entry ?? root.current);
  },[selected]);
  return <Focusable ref={root} className="ac-sp-event" tabIndex={-1} flow-children="column">
    <style>{communityPlayerStyles}{styles}</style>
    <div className="ac-community-scopes-fluid">
      <CommunityScopes value={selected} label={l.tab} onChange={select}
        options={communityEvents.map(value=>({value,label:titles[value]}))}/>
    </div>
    {selected==="sprint"?<SprintView viewer={viewer} openPlayer={openPlayer}/>:<EventActivityView key={selected} viewer={viewer} event={selected} openPlayer={openPlayer}/>}
  </Focusable>;
}

function SprintView({viewer,openPlayer}:{viewer:string;openPlayer:OpenEventPlayer}) {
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
  const standings=<CommunityButton className="ac-sp-standings" data-ac-sprint-focus={ended?"":undefined}
      onGamepadFocus={ended?showHeader:undefined} onSelect={()=>open(l.players,<PlaceList viewer={viewer} event={event} openPlayer={openPlayer}/>)}>
      <span className="ac-sp-between"><strong>{ended?l.topPlayers:l.players}</strong><span>{l.all} ›</span></span>
      {event.entries.slice(0,3).map((p,i)=><span className="ac-sp-row" key={i} data-self={p.self}>
        <b data-podium={ended&&p.rank<=3?p.rank:undefined}>#{p.rank}</b><strong>{acDisplayName(p)}{p.self&&p.name!==l.you?" · "+l.you:""}</strong><b>{p.count}</b>
      </span>)}
      {!event.entries.length&&<small>{l.empty}</small>}
    </CommunityButton>;
  return <div className="ac-sp" ref={buttons}>
    {upcoming ? <section className="ac-sp-hero ac-sp-kickoff">
      <strong>{l.title}</strong>
      <Countdown key={event.now} event={event}/>
      <small>{localStart(event.startsAt)}</small>
      <div className="ac-sp-kickoff-goal"><span>{l.community}</span><b>{event.goal}</b></div>
    </section> : <div className="ac-sp-top">
      <strong>{ended?l.recap:l.title}</strong>
      {ended&&<small>{date(event.startsAt)} – {date(event.endsAt-1)}</small>}
      {!ended&&<Countdown key={event.now} event={event}/>}
    </div>}
    {!upcoming&&<>
    {ended&&standings}
    <section className="ac-sp-hero">
      <div className="ac-sp-total"><span>{l.community}</span><b>{event.communityUnlocks} / {event.goal}</b></div>
      <div className="ac-sp-track"><div style={{width:Math.min(100,event.communityUnlocks*100/event.goal)+"%"}}/></div>
      <div className="ac-sp-total"><span>{event.players} {l.players.toLowerCase()} · {event.finishers} {l.finishers.toLowerCase()}</span>
        <strong>{met?l.met:ended?l.ended:!event.communityUnlocks?l.first:l.leftGoal.replace("{n}",String(event.goal-event.communityUnlocks))}</strong></div>
    </section>
    <CommunityButton data-ac-sprint-focus={ended?undefined:""} onGamepadFocus={ended?undefined:showHeader} className="ac-sp-own" onSelect={()=>open(l.progress,<SprintAwards viewer={viewer} event={event}/>,{ownsScroll:true})}>
      <div><strong>{l.progress} · {event.unlocks}/{event.target}</strong>
        <small>{done?l.earned:l.five}{event.rank?" · #"+event.rank:""}</small></div>
      <span className="ac-sp-steps">{Array.from({length:5},(_,i)=><b key={i} data-earned={event.unlocks>i}>{event.unlocks>i?"✓":i+1}</b>)}</span>
      <b>›</b>
    </CommunityButton>
    {!ended&&standings}
    </>}
    <CommunityButton data-ac-sprint-focus={upcoming?"":undefined} onGamepadFocus={upcoming?showHeader:undefined} className="ac-sp-line" onSelect={()=>open(l.activity,<div className="ac-sp-stack">
      <p>{l.rules.replace("{goal}",String(event.goal))}</p>
      {event.providers.map(row=><div key={row.provider} className="ac-sp-between"><strong>{platform(row.provider)}</strong><b>{row.count}</b></div>)}
      <small>{date(event.startsAt)} – {date(event.endsAt-1)}</small>
      <small>{l.next} · {date(event.nextStartsAt)}</small>
    </div>)}>
      <div><strong>{l.activity}</strong>
        <small>{event.providers.slice(0,3).map(p=>platform(p.provider)+" "+p.count).join(" · ")||l.goal}</small></div><b>›</b>
    </CommunityButton>
    <SprintCase viewer={viewer}/>
    {ended&&<section className="ac-sp-top ac-sp-next">
      <div><strong>{l.next}</strong><small>{localStart(event.nextStartsAt)}</small></div>
      <Countdown key={event.now} event={event}/>
    </section>}
    {error&&<CommunityButton onSelect={()=>retry(n=>n+1)}>{l.unavailable} · {t("qamGamesRetry")}</CommunityButton>}
  </div>;
}

const styles=`
.ac-sp-event{display:grid;gap:8px;min-width:0}
.ac-sp-event>.ac-community-scopes-fluid{position:sticky;top:0;z-index:2;background:#101b2a;padding:3px 0}
.ac-sp-event [data-ac-community-entry],.ac-sp-event .ac-sp-week-section,.ac-sp-event .ac-sp-line{scroll-margin-top:54px}
.ac-sp-week-section:is(:focus,.gpfocus){box-shadow:inset 0 0 0 2px #a5eaff}
.ac-sp-week-section{display:grid;gap:4px;padding:7px 10px;border-radius:8px;background:#10293d}
.ac-sp-week-section.ac-sp-row.ac-community-control{grid-template-columns:45px minmax(0,1fr) auto}
.ac-sp-week-section.ac-community-control{display:grid;text-align:left;width:100%;justify-content:stretch}
.ac-sp-week-section progress{width:100%;accent-color:#a5eaff}
.ac-sp-week-section[data-self=true]{color:#a5eaff}
.ac-sp-detail.ac-sp-participant{flex:1;min-height:0}
.ac-sp-load-state{--ac-provider-line:#355a71;--ac-provider-surface:#182c3f}
.ac-sp-participant-header .ac-sp-profile-link.ac-community-control{flex:none;width:auto;margin-left:auto;min-height:28px;padding:4px 10px;font-size:.88em}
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
.ac-sp-award>b{flex:none;font-variant-numeric:tabular-nums}
.ac-sp-detail .ac-sp-award[data-ac-award-mark],.ac-sp-award-detail[data-ac-award-mark]{
  background:linear-gradient(105deg,color-mix(in srgb,var(--mk) 24%,#112739),#112739 62%);
  border:1px solid color-mix(in srgb,var(--mk) 38%,transparent)
}
.ac-sp-award-detail[data-ac-award-mark]{padding:12px;border-radius:8px}
.ac-sp-award:is([data-ac-award-mark="rare"],[data-ac-award-mark="ultra"])>b,
.ac-sp-award-detail:is([data-ac-award-mark="rare"],[data-ac-award-mark="ultra"])>.ac-sp-award-rate{color:var(--mk)}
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
.ac-sp-next{padding:7px 10px;border-top:1px solid #6be4fd45}
.ac-sp-next small{display:block;color:#d4e5ef}
.ac-sp-standings [data-podium="1"]{color:#ffdc81}
.ac-sp-standings [data-podium="2"]{color:#cdeaff}
.ac-sp-standings [data-podium="3"]{color:#ffc19d}
.ac-sp-total b{font-size:1.32em;color:#9ff4f8;font-variant-numeric:tabular-nums}
.ac-sp-total:last-child{font-size:.9em;color:#d4e5ef}
.ac-sp-total strong,.ac-sp-gold{color:#ffe09b}
.ac-sp-track{height:9px;border-radius:12px;background:#0d192c;margin:7px 0;overflow:hidden}
.ac-sp-track div{height:100%;border-radius:inherit;background:linear-gradient(90deg,#4fb4fa,#7ff1d7);box-shadow:0 0 9px #67d9ff}
.ac-sp .ac-community-control,.ac-sp-detail .ac-community-control,.ac-sp-case.ac-community-control{display:flex;align-items:center;gap:9px;
  min-width:0;min-height:36px;border-radius:7px;padding:8px 11px;background:#223649;color:#f1f8ff;box-sizing:border-box;font-size:1em}
.ac-sp .ac-community-control:is(:focus,.gpfocus,:hover),.ac-sp-detail .ac-community-control:is(:focus,.gpfocus,:hover),.ac-sp-case.ac-community-control:is(:focus,.gpfocus,:hover){background:#214c69;color:white;box-shadow:inset 0 0 0 2px #a5eaff}
.ac-sp .ac-sp-week-section.ac-community-control,.ac-sp-detail .ac-sp-week-section.ac-community-control{display:grid;gap:4px}
.ac-sp-activity .ac-sp-activity-summary{gap:7px}
.ac-sp-activity-summary .ac-sp-between>strong{font-size:1.04em}
.ac-sp-activity-summary small{color:#d4e5ef}
.ac-sp-activity-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:0}
.ac-sp-activity-metrics>div{display:grid;align-content:space-between;gap:3px;padding:5px 8px;border-radius:6px;background:#102338a6}
.ac-sp-activity-metrics dt{font-size:.84em;color:#d4e5ef;overflow-wrap:anywhere}
.ac-sp-activity-metrics dd{min-width:0;margin:0;color:#a6f2f3;font-weight:700;font-size:1.24em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.ac-sp-activity-empty{margin:0;color:#d4e5ef}
.ac-sp .ac-sp-activity-platforms.ac-community-control{grid-template-columns:minmax(0,1fr);gap:6px}
.ac-sp .ac-sp-activity-platforms:where(:not(:focus,.gpfocus,:hover,.ac-community-control-focused)){background:#172e45}
.ac-sp-activity-platform-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(155px,100%),1fr));gap:5px}
.ac-sp-activity-platform-list>span{display:flex;align-items:baseline;justify-content:space-between;gap:6px;
  min-width:0;padding:5px 7px;border-radius:5px;background:#ffffff0b}
.ac-sp-activity-platform-list strong{min-width:0;font-size:.88em;overflow-wrap:anywhere}
.ac-sp-activity-platform-list b{color:#a6f2f3;font-size:.92em;font-variant-numeric:tabular-nums}
.ac-sp-activity-standings{display:grid;min-width:0;gap:4px}
.ac-sp-activity-standings-title{padding:3px 4px;color:#d4e5ef;font-size:.93em}
.ac-sp .ac-sp-week-section.ac-sp-activity-player.ac-community-control{
  grid-template-columns:2.6em minmax(0,1fr) auto 10px;gap:9px;min-height:39px}
.ac-sp [data-ac-weekly] .ac-sp-week-section.ac-sp-activity-player.ac-community-control{
  grid-template-columns:6.25em minmax(0,1fr) auto 10px}
.ac-sp-activity-player .ac-sp-activity-rank{min-width:0;text-align:center;padding:3px 2px;border-radius:5px;
  color:#ffdf97;background:#ffffff0c;font-size:.84em;font-weight:700}
.ac-sp-activity-player>b{text-align:right;font-size:.95em}
.ac-sp-activity-player>span:last-child{color:#b4cadf;text-align:right}
.ac-sp-platform-stat{grid-template-columns:minmax(0,1fr)}
.ac-sp-platform-stat-name{min-width:0;font-size:.94em;overflow-wrap:anywhere}
.ac-sp-platform-stat-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(132px,100%),1fr));
  align-items:baseline;gap:4px 8px;font-variant-numeric:tabular-nums}
.ac-sp-platform-stat-facts small{min-width:0;overflow-wrap:anywhere}
.ac-sp-platform-stat-facts b{justify-self:end;font-size:.89em;white-space:nowrap}
.ac-sp-platform-stat progress{height:8px}
.ac-sp-case>div,.ac-sp-line>div,.ac-sp-own>div{min-width:0;flex:1}
.ac-sp-case small,.ac-sp-line small,.ac-sp-own small,.ac-sp-standings small{display:block;color:#cadce9;white-space:normal;overflow-wrap:anywhere;line-height:1.25;margin-top:3px}
.ac-sp-case.ac-community-control{background:linear-gradient(110deg,#3b3355,#203a58);font-size:.96em}
.ac-sp-steps,.ac-sp-actions{display:flex;gap:5px}
.ac-sp-steps b{box-sizing:border-box;font-size:14px;line-height:1;display:grid;place-items:center;background:#142639;border:1px solid #607993;color:#b9ccdc;border-radius:5px;width:26px;height:26px}
.ac-sp-steps b[data-earned=true]{color:#ffda8a;background:#564029;border-color:#ffc672}
.ac-sp .ac-sp-standings{display:grid;grid-template-columns:minmax(0,1fr);gap:3px}
.ac-sp-standings .ac-sp-between span{font-size:.91em;color:#98dafa}
.ac-sp-row,.ac-sp-detail .ac-sp-row{display:grid;grid-template-columns:3.3em minmax(0,1fr) auto;align-items:center;gap:4px;padding-block:2px;font-variant-numeric:tabular-nums}
.ac-sp-detail .ac-sp-row[data-ac-weekly-rank]{grid-template-columns:6.25em minmax(0,1fr) auto}
.ac-sp-row strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ac-sp-row b:first-child{color:#ffda8a}
.ac-sp-row[data-self=true] strong{color:#88f5e1}
.ac-sp-detail {padding:5px 8px;overflow-wrap:anywhere}
.ac-sp-actions>*{flex:1}
@media(max-height:620px){.ac-sp{gap:5px}.ac-sp .ac-community-control{padding:6px 10px}.ac-sp-hero{padding:7px 11px}}
`;
