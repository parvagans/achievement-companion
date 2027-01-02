import { SprintCase, openPinnedAward } from "./ac-sprint-view";
import { resolveSprintAwards, type SprintAward, type SprintUnlock } from "./ac-sprint-awards";
import { MilestoneSymbol } from "./ac-milestone-symbol";
import { Focusable } from "@decky/ui";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { trophyLibrary, loadTrophyGame, fillSteamTrophyRates, fillHistoryTrophyRates, preferCompleteSharedGames, trophyRate, rememberSet, localRows, matchup, pinTrophy, readHistoryTrophies, recoverShowcaseSets, restoreShowcaseSet, type GameScore, type HistoryTrophy, type Matchup, type Trophy } from "./ac-matchup";
import { publish, rememberRaceGame, titles } from "./ac-comparison-sync";
import type { LocalComparisonSet } from "./ac-comparison-set";
import { compareRows } from "./decky-comparison-model";
import { ComparisonHeading, ComparisonScrollEnd as ScrollEnd, ResultPanel } from "./ac-comparison-results";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { requestComparison } from "./ac-cloud-comparison";
import { playerLabels } from "./ac-community-text";
import { CommunityButton } from "./ac-community-player-controls";
import { formatNativeSteamPercent, readNativeSteamLocale, nativeSteamText as t } from "./native-localization";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { DeckyTextField } from "./decky-text-field";
import { communityLabels } from "./ac-community-labels";

function normalizedSearch(value:string, locale:string) {
  return value.toLocaleLowerCase(locale).normalize("NFD").replace(/\p{M}/gu,"").trim();
}
function matchesSearch(query: string, value: string, locale: string) {
  const haystack = normalizedSearch(value, locale);
  return query.split(/\s+/u).every(word => haystack.includes(word));
}
function trophyTier(rate?:number) {
  return rate === undefined ? undefined : rate < 1 ? "ultra" : rate < 5 ? "very-rare" : rate < 10 ? "rare" : undefined;
}
const platformLabels: Readonly<Record<string, string>> = {
  steam: "Steam", retroachievements: "RetroAchievements", psn: "PSN", "xbox-network": "Xbox Network",
  xenia: "Xenia", shadps4: "shadPS4", rpcs3: "RPCS3", gog: "GOG",
};

function TrophyRate({ rate, locale }: { rate: number | undefined; locale: ReturnType<typeof readNativeSteamLocale> }) {
  if (rate === undefined) return null;
  const fraction = rate / 100;
  const label = rate < .1
    ? new Intl.NumberFormat(locale,{style:"percent",maximumSignificantDigits:2}).format(fraction)
    : formatNativeSteamPercent(fraction,locale);
  return <span className="ac-trophy-rate" data-rarity={trophyTier(rate)}>{label}</span>;
}

type Props = {
  viewer: string; id?: string | undefined; name: string; badge?: boolean | undefined;
  level?: number | undefined; friend?: boolean | undefined; following: boolean;
  back: { current: (() => boolean) | undefined };
};

// Temporarily pause shared game browsing on player profiles. Owners still
// browse their own sets to pin trophies. My Achievements handles peer comparisons.
const profileComparisonsEnabled = false;

function ProfileComparison({ viewer, close, ...props }: Parameters<typeof ResultPanel>[0] & { close(): void }) {
  useEffect(() => {
    let active = true;
    const check = () => {
      void comparisonSyncEnabled(viewer).catch(() => false).then(enabled => {
        if (active && (!enabled || readDeckySteamShortcutViewer() !== viewer)) close();
      });
    };
    const stop = subscribeCloudAccess(check);
    const timer = setInterval(() => {
      if (readDeckySteamShortcutViewer() !== viewer) close();
    }, 1000);
    check();
    return () => { active = false; stop(); clearInterval(timer); };
  }, [viewer, close]);
  return <ResultPanel {...props} viewer={viewer} />;
}

export function PlayerShowcase({viewer,id,name,level,friend,following,back}: Props) {
  const locale = readNativeSteamLocale();
  const l = playerLabels(locale);
  const labels = communityLabels[locale];
  const [data,setData] = useState<Matchup>();
  const [error,setError] = useState(false);
  const [page,setPage] = useState<GameScore>();
  const [slot,setSlot] = useState<number>();
  const [trophies, setTrophies] = useState<HistoryTrophy[]>();
  const [historyRates, setHistoryRates] = useState<Record<string, number>>({});
  const [pinDetails, setPinDetails] = useState<{profile:Matchup; awards:Readonly<Record<number,SprintAward>>}>();
  const [library, setLibrary] = useState(false);
  const [selected, setSelected] = useState<{name: string; set: LocalComparisonSet}>();
  const [libraryIssue, setLibraryIssue] = useState("");
  const previousLimit = useRef(40);
  const request = useRef(0);
  const readingTitle = useRef(false);
  const [search, setSearch] = useState("");
  const [awardSearch, setAwardSearch] = useState("");
  const [busy,setBusy] = useState(false);
  const operation = useRef(false);
  const readingGames = useRef(false);
  const [limit, setLimit] = useState(40);
  const [revision,reload] = useState(0);
  const [,refreshTrophies] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const restore = useRef<string>("");
  const names = useMemo(() => titles(viewer),[viewer,data]);
  const title = (key: string) => names[key] ?? l.games;
  const apps = useMemo(() => slot !== undefined && !id ? trophyLibrary(locale) : [], [slot,id,locale]);
  const query = normalizedSearch(search,locale);
  const hits = (query: string, value: string) => matchesSearch(query, value, locale);
  const matches = apps.filter(app => hits(query,app.name));
  const history = useMemo(() => trophies?.filter(row => matchesSearch(query, row.game + " " + row.name, locale)), [trophies, query, locale]);
  const historyRate = (row: HistoryTrophy) => row.rate ?? historyRates[row.key];
  const rankedHistory = history?.slice().sort((a,b) => Number(hits(query,b.name)) - Number(hits(query,a.name))
    || (historyRate(a) ?? 101) - (historyRate(b) ?? 101) || a.name.localeCompare(b.name,locale));
  const home = () => { setLibrary(false); setLibraryIssue(""); setSelected(undefined); setSlot(undefined); setPage(undefined); setLimit(40); setError(false); };
  useEffect(() => {
    let active = true;
    void matchup(viewer,id,undefined,revision > 0).then(async value => {
      if (!active) return;
      setData(value);
      if (profileComparisonsEnabled && id && following && await recoverShowcaseSets(viewer,id,titles(viewer),()=>active).catch(()=>false) && active) {
        const updated=await matchup(viewer,id,undefined,true);
        if (active) setData(updated);
      }
    })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  },[viewer,id,revision,following]);
  useEffect(() => {
    if (!data?.pins.length) return;
    const pins = data.pins.filter(pin => pin[2] === -3).flatMap(([hash,,,slot]) => {
      const reference = data.pinAwards?.find(award => award.slot === slot);
      const recorded = !id && trophies?.find(row => row.key === hash);
      const provider = reference?.provider || (recorded && recorded.provider);
      if (!provider) return [];
      const item: SprintUnlock = { ...reference, provider, ...(!id && {hash}) };
      return [{slot,item}];
    });
    if (!pins.length) return;
    let active = true;
    const update = (slot:number, award:SprintAward) => {
      if (active) setPinDetails(previous => ({
        profile:data,awards:{ ...(previous?.profile===data && previous.awards),[slot]:award },
      }));
    };
    void resolveSprintAwards(viewer,pins.map(pin=>pin.item),!id,()=>active,(index,award)=>{
      update(pins[index]!.slot,award);
    }).catch(() => {
      for (const {slot,item} of pins) update(slot,item.display ?? {});
    });
    return () => {active=false;};
  },[viewer,id,data,trophies]);
  useEffect(() => {
    if (id || trophies || (slot === undefined && !data?.pins.some(pin => pin[2] === -3))) return;
    let active = true;
    void readHistoryTrophies(viewer, () => active).then(items => {
      if (active) setTrophies(items.sort((a,b) => a.game.localeCompare(b.game) || a.name.localeCompare(b.name)));
    }).catch(() => {if (active) setTrophies([]);});
    return () => {active = false;};
  },[viewer,id,slot,trophies,data]);
  useEffect(() => {
    if (id || !trophies) return;
    let active = true;
    const pinned = new Set(data?.pins.filter(pin => pin[2] === -3).map(pin => pin[0]));
    const targets = trophies.filter(row => pinned.has(row.key));
    if (slot !== undefined && !library) {
      const matching = history?.slice(0, limit).filter(row => row.steam && row.rate === undefined) ?? [];
      targets.push(...matching.slice(0, 8));
    }
    if (!targets.length) return;
    const current = () => active && readDeckySteamShortcutViewer() === viewer;
    const timer = setTimeout(() => {
      void fillHistoryTrophyRates(targets, current).then(rates => {
        if (current() && Object.keys(rates).length) setHistoryRates(previous => ({...previous, ...rates}));
      }).catch(() => undefined);
    }, query ? 250 : 0);
    return () => {active = false; clearTimeout(timer);};
  }, [viewer, id, trophies, data, query, slot, library, history, limit]);
  useEffect(() => {
    if (!data) return;
    let active = true;
    const valid = () => active && readDeckySteamShortcutViewer() === viewer;
    void (async () => {
      for (const [key,total,award] of data.pins) {
        const name = names[key];
        if (!valid()) return;
        const cached = localRows(viewer,key)?.[award];
        if (award >= -1 && name && (!cached?.provider || (award >= 0 && !cached.rate))
          && await restoreShowcaseSet(viewer,name,key,total,valid,false,Math.max(0,award)) && valid()) {
          refreshTrophies(value => value+1);
        }
      }
    })().catch(() => undefined);
    return () => {active = false;};
  },[viewer,id,data,names]);
  useLayoutEffect(() => {
    back.current = () => {
      if (!page && slot === undefined) return false;
      if (busy) {
        if (readingTitle.current) {
          request.current++;
          readingTitle.current = false;
          operation.current = false;
          setBusy(false);
        }
        return true;
      }
      if (library && !page) { setLibrary(false); setLibraryIssue(""); restore.current="library"; return true; }
      setSelected(undefined);
      if (page && slot !== undefined) { setPage(undefined); setLimit(previousLimit.current); setError(false); }
      else home();
      return true;
    };
    return () => { back.current = undefined; };
  });
  const stage = page?.[0] ?? (slot === undefined ? "home" : library ? "library" : "picker");
  useLayoutEffect(() => {
    const node = root.current;
    if (!node || !data) return;
    if (stage === "home" && !restore.current) {
      const summary=node.querySelector<HTMLElement>(".ac-profile-summary");
      if (summary) return requestDeckySteamGamepadFocusAfterMount(summary);
    }
    const target = node.querySelector<HTMLElement>('[data-item="' + restore.current + '"]') ??
      node.querySelector<HTMLElement>("[data-ac-trophy-search] input, .ac-community-control");
    if (target) return requestDeckySteamGamepadFocusAfterMount(target);
  },[stage,!!data,id]);
  async function browse(app: {id:number;name:string}) {
    if (operation.current || slot === undefined || id) return;
    const token = ++request.current;
    const current = () => token === request.current && !!root.current && readDeckySteamShortcutViewer() === viewer;
    readingTitle.current = operation.current = true;
    previousLimit.current = limit;
    restore.current = "app" + app.id;
    setBusy(true);
    setError(false);
    setLibraryIssue("");
    try {
      const set = await loadTrophyGame(viewer,app.id,current);
      if (!current()) return;
      if (!set) throw Error("Set unavailable");
      if (!set.count) { setLibraryIssue(l.none); return; }
      rememberSet(viewer,set);
      setAwardSearch("");
      setSelected({name:app.name,set});
      void fillSteamTrophyRates(app.id,set).then(updated => {
        if (updated === set || !current()) return;
        rememberSet(viewer,updated);
        setSelected(previous => previous?.set === set ? {...previous,set:updated} : previous);
      }).catch(() => undefined);
      setPage([set.key,set.total,set.count,0]);
      setLimit(40);
    } catch {
      if (current()) setLibraryIssue(t("acTrophyGameUnavailable"));
    } finally {
      if (token === request.current) {
        readingTitle.current = operation.current = false;
        if (root.current) setBusy(false);
      }
    }
  }
  async function save(pin: Trophy) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      if (selected && selected.set.key === pin[0]) {
        const current = () => !!root.current && readDeckySteamShortcutViewer() === viewer;
        const { key, total, bits, count, rows } = selected.set;
        const set = { key, total, bits, count, rows };
        if (!current() || !await comparisonSyncEnabled(viewer) || !current() || await publish(viewer,set,current) || !current()) throw Error("Set unavailable");
        rememberRaceGame(viewer,set.key,selected.name);
      }
      await pinTrophy(viewer,pin);
      restore.current = "slot" + pin[3];
      setData(await matchup(viewer));
      home();
    } catch { setError(true); }
    finally { operation.current = false; setBusy(false); }
  }
  async function open(game: GameScore) {
    if (operation.current || (id && !profileComparisonsEnabled)) return;
    const [key,total] = game;
    previousLimit.current = limit;
    restore.current = key;
    setError(false);
    operation.current = true;
    setBusy(true);
    try {
      if (!await restoreShowcaseSet(viewer,title(key),key,total,() => !!root.current, !!id)) {
        throw Error("Set unavailable");
      }
      if (!root.current) return;
      if (!id) { setAwardSearch(""); setPage(game); setLimit(40); return; }
      const peer = await requestComparison(viewer, { action: "read", id, key, total });
      const launcher = root.current?.querySelector<HTMLElement>('[data-item="' + key + '"]');
      if (!launcher || readDeckySteamShortcutViewer() !== viewer) return;
      const rows = localRows(viewer, key);
      if (!("bits" in peer) || !rows || peer.bits.length !== rows.length || /[^01]/u.test(peer.bits)) {
        throw Error("Set unavailable");
      }
      const scored = rows.every(item => Number.isInteger(item.points));
      const own = rows.map((row, index) => ({
        strID: String(index),
        strName: row.name,
        strDescription: row.description ?? "",
        strImage: row.icon,
        bHidden: row.hidden ?? !row.name,
        bAchieved: row.earned,
        rtUnlocked: 0,
        points: scored ? row.points : undefined,
        trophyGrade: row.grade,
      }));
      const result = compareRows(own, own.map((row, index) => ({
        ...row, bAchieved: peer.bits[index] === "1",
      })), false);
      openDeckyStandardModal({
        title: t("cmpTitle"), closeLabel: t("close"), viewportSafe: true, fitSteamContent: true, wide: true,
        preserveCompactSession: true,
        renderTitle: close => <ComparisonHeading game={title(key)} back={close} />,
        renderContent: close => <ProfileComparison close={close} viewer={viewer} shared continuous
          name={name} level={level} mode={rows[0]?.mode} xbox={rows.some(row => row.xbox)}
          race={friend ? { peer: id, key, remaining: result.groups.neither.length } : undefined} result={result} />,
        onClose: () => {
          if (launcher.isConnected) requestDeckySteamGamepadFocusAfterMount(launcher);
        },
      });
    } catch { setError(true); }
    finally { operation.current = false; setBusy(false); }
  }
  if (!data) return error ? <CommunityButton onSelect={() => {setError(false);reload(n=>n+1);}}>{labels.retry}</CommunityButton>
    : <small role="status">{labels.loading}</small>;
  const slots = [0,1,2].map(n => data.pins.find(pin => pin[3] === n));
  const groups = new Set<string>();
  const visibleGames = data.games.filter(([key,total,mine,peer]) => {
    const title = names[key];
    if (!id && (!title || !mine || !localRows(viewer,key))) return false;
    const tag = JSON.stringify([title ?? key,total,mine,peer]);
    if (groups.has(tag)) return false;
    groups.add(tag);
    return true;
  });
  const games = id ? preferCompleteSharedGames(visibleGames, names) : visibleGames;
  const gap = data.xp - data.myXp;
  async function loadMoreGames() {
    if (!data?.next || readingGames.current) return;
    readingGames.current = true;
    try {
      const more = await matchup(viewer,id,data.next);
      if (!root.current) return;
      setData(current => {
        if (!current || current.next !== data.next) return current;
        const byKey = new Map([...current.games,...more.games].map(game => [game[0]+":"+game[1],game]));
        return {...more,games:[...byKey.values()]};
      });
    } catch {setError(true);}
    finally {readingGames.current=false;}
  }
  const gameRows = () => games.length ? games.map((game,index) => {
    const [key,total,me,peer] = game;
    return <CommunityButton key={key} data-item={key}
      onGamepadFocus={data.next && index >= games.length - 6 ? () => void loadMoreGames() : undefined}
      onSelect={() => void open(game)}>
      <strong>{title(key)}</strong>
      <span className="ac-match-count">{me}/{total}{id && <> · <b>{peer}/{total}</b></>} ›</span>
    </CommunityButton>;
  }) : <small>{id && !following ? l.follow : l.empty} · {l.open}</small>;
  function trophyChoices([key,total]: GameScore) {
    const rows = localRows(viewer,key);
    if (!rows || rows.length !== total || slot === undefined) return <small>{l.open}</small>;
    const earned = rows.map((row,index) => ({row,index})).filter(({row}) => row.earned);
    const filter = normalizedSearch(awardSearch,locale);
    const visible = earned.filter(({row}) => hits(filter,row.name))
      .sort((a,b) => (trophyRate(a.row.rate) ?? 101) - (trophyRate(b.row.rate) ?? 101)
        || a.row.name.localeCompare(b.row.name,locale));
    return <>
      <div data-ac-trophy-search="">
        <DeckyTextField aria-label={t("acTrophySearch")} placeholder={t("acTrophySearch")} value={awardSearch} bShowClearAction
          onChange={event => {setAwardSearch(event.currentTarget.value);setLimit(40);}}/>
      </div>
      {!filter && earned.length === total && <CommunityButton onSelect={() => void save([key,total,-1,slot])}>
        ♛ {l.completion} · {total}/{total}
      </CommunityButton>}
      {!visible.length && <small>{filter ? t("acTrophyNoMatch") : l.none}</small>}
      {visible.slice(0,limit).map(({row,index},position) => <CommunityButton key={index}
        onGamepadFocus={position === limit-6 && limit < visible.length ? () => setLimit(n => n+40) : undefined}
        data-rarity={trophyTier(trophyRate(row.rate))}
        onSelect={() => void save([key,total,index,slot])}>
        {row.icon && <img width={32} height={32} src={row.icon} alt="" />}
        <strong>{row.name || l.achievement + " #" + (index+1)}</strong>
        <span className="ac-match-count"><TrophyRate rate={trophyRate(row.rate)} locale={locale}/></span>
      </CommunityButton>)}
      {visible.length > limit && <ScrollEnd key={limit} onReach={() => setLimit(n => n+40)} />}
    </>;
  }
  return <Focusable tabIndex={-1} flow-children="vertical" className="ac-match" ref={root}>
    {error && <small role="alert">{!page && restore.current && !localRows(viewer,restore.current) ? l.open : labels.unavailable}</small>}
    {page ? <><strong>{selected?.name ?? title(page[0])}</strong>{trophyChoices(page)}</> :
    slot !== undefined ? <><strong>{l.pin} · {slot+1}/3</strong>
      {slots[slot] && <CommunityButton onSelect={()=>void save([slots[slot]![0],slots[slot]![1],-2,slot])}>{l.unpin}</CommunityButton>}
      <div data-ac-trophy-search="">
        <DeckyTextField aria-label={t("acTrophySearchAll")} placeholder={t("acTrophySearchAll")} value={search} bShowClearAction
          onChange={event => {setSearch(event.currentTarget.value);setLimit(40);setLibraryIssue("");}}/>
      </div>
      <CommunityButton data-item="library" onSelect={() => {
        if (busy) return;
        restore.current="library";
        if (library) setSearch("");
        setLibrary(!library);
        setLimit(40);
        setLibraryIssue("");
      }}>
        <strong>{library ? l.back : t("acTrophyLibrary")}</strong>
        <span className="ac-match-count">{library ? l.achievement : matches.length} ›</span>
      </CommunityButton>
      {query && !matches.length && !library && !history?.length && trophies && <small>{t("qamGamesEmpty")}</small>}
      {!library && <>
      {trophies === undefined && <small role="status">{labels.loading}</small>}
      {rankedHistory?.slice(0,limit).map((row,position) => <CommunityButton key={row.key}
          onGamepadFocus={position === limit-6 ? () => setLimit(n => n+40) : undefined}
          data-rarity={trophyTier(historyRate(row))}
          onSelect={() => void save([row.key,1,-3,slot])}>
          <div className="ac-showcase-choice"><strong>{row.name}</strong>
            <small>{[row.game, row.provider && platformLabels[row.provider]].filter(Boolean).join(" · ")}</small></div>
          <span className="ac-match-count"><TrophyRate rate={historyRate(row)} locale={locale}/></span>
        </CommunityButton>)}
      {(history?.length ?? 0)>limit && <ScrollEnd key={limit} onReach={()=>setLimit(n=>n+40)}/>}
      </>}
      {library || query ? <>
        {!matches.length && library && <small>{t("qamGamesEmpty")}</small>}
        {matches.slice(0,limit).map((app,index) => <CommunityButton key={app.id} data-item={"app"+app.id}
          onSelect={()=>void browse(app)}
          onGamepadFocus={index===limit-6 && matches.length>limit ? ()=>setLimit(n=>n+40) : undefined}>
          <div className="ac-showcase-choice"><strong>{app.name}</strong>
            {libraryIssue && restore.current==="app"+app.id && <small role="status">{libraryIssue}</small>}
          </div>
          <span className="ac-match-count">{busy && restore.current==="app"+app.id ? labels.loading : "›"}</span>
        </CommunityButton>)}
        {matches.length>limit && <ScrollEnd key={"apps"+limit} onReach={()=>setLimit(n=>n+40)}/>}
      </> : null}
      {!library && <>
      {!query && games.length > 0 && gameRows()}
      {!query && data.next && <ScrollEnd key={data.next.join(":")} onReach={()=>void loadMoreGames()}/>}
      </>}
    </> :
    <>
      <Focusable className="ac-match-week ac-profile-summary" tabIndex={0} {...{focusable:true}}>
        <strong>{l.week}</strong><span>XP</span><span>{l.goals}</span>
        {id && <><b>{l.you}</b><b>{data.myXp}</b><b>{data.myGoals}/3</b></>}
        <strong>{name}</strong><b>{data.xp}</b><b>{data.goals}/3</b>
        {id && <small>{!gap ? l.tied : gap > 0
          ? `+${gap} XP · ${Math.ceil(gap/10)} × ${l.each} ${l.tie}`
          : `${l.you} +${-gap} XP`}</small>}
      </Focusable>
      {profileComparisonsEnabled && id && <><strong>{l.duel} · {games.length}{data.next ? "+" : ""} {l.shared}</strong>
        {gameRows()}
        {data.next && <ScrollEnd key={data.next.join(":")} onReach={()=>void loadMoreGames()}/>}
      </>}
      <strong>{l.caseTitle} {data.pins.length}/3</strong>
      <Focusable flow-children="left-right" tabIndex={-1} className="ac-trophies">
        {slots.map((pin,i)=>{
          const setRows = pin && localRows(viewer,pin[0]);
          const item = pin && setRows?.[pin[2]];
          const recorded = pin?.[2] === -3 ? trophies?.find(row => row.key === pin[0]) : undefined;
          const reference = pin && data.pinAwards?.find(award=>award.slot===i);
          const details = pinDetails?.profile===data ? pinDetails.awards[i] : undefined;
          const rate = details?.rate ?? (recorded ? historyRate(recorded) : trophyRate(item?.rate));
          const provider = reference?.provider ?? recorded?.provider ?? setRows?.[0]?.provider;
          const game = pin && (details?.game || recorded?.game || names[pin[0]]);
          const platform = provider && platformLabels[provider];
          const milestone = pin?.[2]===-1 ? "completed" : rate !== undefined && rate<1 ? "ultra"
            : rate !== undefined && rate<10 ? "rare" : details?.completed ? "completed" : details?.first ? "first" : undefined;
          const icon = details?.icon || item?.icon;
          const awardName = details?.name || recorded?.name || item?.name;
          const title = pin?.[2]===-1 ? l.completion : awardName || l.achievement;
          const edit = () => {restore.current="slot"+i;setSearch("");setSlot(i);setLimit(40);};
          const openPin = () => {
            const launcher = root.current?.querySelector<HTMLElement>('[data-item="slot'+i+'"]') ?? null;
            const unlock: SprintUnlock | undefined = provider ? {
              ...reference,provider,...(recorded?.at && {at:recorded.at}),
            } : undefined;
            openPinnedAward(title,{...details,game,name:awardName,icon,rate,
              description:details?.description || item?.description,completed:pin?.[2]===-1 || details?.completed},
              unlock,launcher,id?undefined:{label:l.pin,run:edit});
          };
          const content = pin ? <>
            <span className="ac-pin-emblem">
              {icon ? <img src={icon} width={34} height={34} alt="" /> : !milestone && <b>★</b>}
              {milestone && <span title={t(milestone==="completed"?"mileFinishLabel":milestone==="ultra"?"mileUltra":milestone==="first"?"mileFirst":"mileRare")}>
                <MilestoneSymbol kind={milestone} size={icon?17:28}/>
              </span>}
            </span>
            <strong>{reference && !details && !awardName ? labels.loading : title}</strong>
            {game && <small className="ac-pin-game" title={game}>{game}</small>}
            {platform && <small className="ac-pin-platform">{platform}</small>}
            <TrophyRate rate={rate} locale={locale}/>
          </> : <>＋ {l.pin}</>;
          return pin || !id ? <CommunityButton key={i} data-rarity={trophyTier(rate)} data-item={"slot"+i}
            disabled={!!reference && !details && !awardName} onSelect={pin?openPin:edit}>{content}</CommunityButton> : null;
        })}
      </Focusable>
      <SprintCase viewer={viewer} id={id}/>
      {!data.pins.length && (id ? <small>{l.noPins}</small> : <small>{t("acTrophyLibrary")}</small>)}
    </>}
    {busy && <small role="status">{labels.loading}</small>}
  </Focusable>;
}
