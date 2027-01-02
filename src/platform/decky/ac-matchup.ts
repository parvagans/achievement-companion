import { requestComparison } from "./ac-cloud-comparison";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { subscribeAcPlayerRelations, validAcPlayerId } from "./ac-cloud-players";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";
import { subscribeCloudScore } from "./ac-cloud-score-refresh";
import { readPersonalProgress } from "./ac-unlock-ledger";
import { cloudHistoryHash, openLedger } from "./ac-history-db";
import type { HistoryRow } from "./ac-cloud-evidence";
import type { LocalComparisonSet } from "./ac-comparison-set";
import type { SprintUnlock } from "./ac-sprint-awards";

export type GameScore = [key: string, total: number, mine: number, theirs: number];
export type Trophy = [key: string, total: number, award: number, slot: number];

export function preferCompleteSharedGames(games: GameScore[], titles: Readonly<Record<string, string>>) {
  const families = new Map<string, GameScore[]>();
  for (const game of games) {
    const title = titles[game[0]];
    if (!title) continue;
    const baseTitle = title.replace(/\s*\[Subset[^\]]*\]$/u, "");
    const family = families.get(baseTitle) ?? [];
    family.push(game);
    families.set(baseTitle, family);
  }
  const components = new Set<GameScore>();
  for (const [title, family] of families) {
    if (family.length < 3) continue;
    const full = family.reduce((largest, game) => game[1] > largest[1] ? game : largest);
    if (titles[full[0]] !== title) continue;
    const parts = family.filter(game => game !== full);
    // Keep distinct sets unless their sizes and both players' progress all
    // reconcile with the full set already in the list.
    if ([1, 2, 3].every(index => parts.reduce((sum, game) => sum + game[index as 1 | 2 | 3], 0) === full[index as 1 | 2 | 3])) {
      for (const part of parts) components.add(part);
    }
  }
  return games.filter(game => !components.has(game));
}
export type MatchupCursor = [updatedAt:number,key:string,total:number];
export type Matchup = {
  self: boolean; myXp: number; myGoals: number; xp: number; goals: number;
  games: GameScore[]; pins: Trophy[]; pinAwards?: (SprintUnlock & {slot: number})[]; next?: MatchupCursor;
};

type Command = { action: "matchup"; id?: string; after?:MatchupCursor } | { action:"missingSets"; id:string; keys:string[] } | { action: "pin"; key: string; total: number; slot: number; award: number };
async function request(viewer: string, body: Command) {
  const current = () => readDeckySteamShortcutViewer() === viewer;
  if (!current() || !await comparisonSyncEnabled(viewer) || !current()) throw Error("AC access changed");
  const result = await callDeckyBackendMethod<Matchup & {ok: boolean; reason?: string; updated?: boolean; sets?: [string,number][]}>(
    "ac_cloud_request", "comparison", viewer, body);
  if (!current() || !result?.ok || result.reason || !await comparisonSyncEnabled(viewer)) throw Error("Profile unavailable");
  return result;
}

const matchups = new Map<string,{viewer:string; expiresAt:number; pending:Promise<Matchup>}>();
function invalidateMatchups(viewer:string) {
  for (const [key,entry] of matchups) {
    if (entry.viewer === viewer) matchups.delete(key);
  }
}
subscribeCloudAccess(invalidateMatchups);
subscribeCloudScore(invalidateMatchups);
subscribeAcPlayerRelations(invalidateMatchups);

export async function matchup(viewer: string, id?: string, after?:MatchupCursor, reload = false) {
  if (id !== undefined && !validAcPlayerId(id)) throw Error("Invalid player");
  if (readDeckySteamShortcutViewer() !== viewer || !await comparisonSyncEnabled(viewer)
    || readDeckySteamShortcutViewer() !== viewer) throw Error("AC access changed");
  const key = JSON.stringify([viewer,id,after]);
  const cached = matchups.get(key);
  if (cached && (cached.expiresAt === Infinity || (!reload && cached.expiresAt > Date.now()))) return cached.pending;
  const entry = {
    viewer, expiresAt:Infinity,
    pending:request(viewer, {action:"matchup",...(id && {id}),...(after && {after})}).then(data => {
      if (data.self !== !id || !Array.isArray(data.games) || !Array.isArray(data.pins)) throw Error("Invalid matchup");
      if (matchups.get(key) !== entry) throw Error("AC profile changed");
      entry.expiresAt = Date.now()+30_000;
      return data;
    }).catch(error => {
      if (matchups.get(key) === entry) matchups.delete(key);
      throw error;
    }),
  };
  if (matchups.size >= 32) matchups.delete(matchups.keys().next().value!);
  matchups.set(key,entry);
  return entry.pending;
}

export type HistoryTrophy = {
  at?: number;
  key: string; game: string; name: string; rate?: number | undefined; provider?: string | undefined;
  steam?: { appId: number; achievementId: string };
};
export async function readHistoryTrophies(viewer: string, active: () => boolean): Promise<HistoryTrophy[]> {
  const db = await openLedger();
  const trophies: HistoryTrophy[] = [];
  let after = "";
  const result = <T,>(query:IDBRequest<T>) => new Promise<T>((resolve,reject) => {
    query.onsuccess = () => resolve(query.result);
    query.onerror = () => reject(query.error);
  });
  try {
    while (active()) {
      const records=db.transaction("ac_history").objectStore("ac_history");
      const owners=await result(records.getAll(IDBKeyRange.bound([viewer,"unlocks",after],[viewer,"unlocks",[]],true,true),128)) as HistoryRow[];
      const entries=await Promise.all(owners.map(async owner => {
        if (owner.data["earned"] !== true || typeof owner.data["eventId"] !== "string") return;
        const fact=await result(records.get([viewer,"unlock_events",owner.data["eventId"]])) as HistoryRow | undefined;
        if (!fact || typeof fact.data["release"] !== "string" || typeof fact.data["achievement"] !== "string") return;
        const [game,achievement]=await Promise.all([
          result(records.get([viewer,"game_releases",fact.data["release"]])) as Promise<HistoryRow|undefined>,
          result(records.get([viewer,"achievements",fact.data["achievement"]])) as Promise<HistoryRow|undefined>,
        ]);
        if (typeof game?.data["game"] !== "string" || typeof achievement?.data["title"] !== "string") return;
        const observed = fact.data["rate"];
        const provider = fact.data["provider"];
        const initialRate = observed && typeof observed === "object" && "rate" in observed ? observed.rate : undefined;
        const appId = game.data["appId"];
        const achievementId = achievement.data["id"];
        const steam = fact.data["provider"] === "steam" && typeof appId === "number"
          && Number.isSafeInteger(appId) && appId > 0 && typeof achievementId === "string" && achievementId
          ? { appId, achievementId } : undefined;
        return { at: Number(fact.data["at"]), provider: typeof provider === "string" ? provider : undefined, key:cloudHistoryHash(owner.key), game:game.data["game"], name:achievement.data["title"],
          rate:trophyRate(initialRate) ?? trophyRate(owner.data["latestRate"]), ...(steam && {steam}) };
      }));
      for (const entry of entries) if (entry) trophies.push(entry);
      if (owners.length < 128) break;
      after=owners.at(-1)!.key;
    }
  } finally {db.close();}
  return trophies;
}

export async function pinTrophy(viewer: string, [key,total,award,slot]: Trophy) {
  const result = await request(viewer, {action:"pin",key,total,award,slot});
  if (!result.updated) throw Error("Pin unavailable");
  invalidateMatchups(viewer);
}

type App = {
  appid:number; display_name?:string; app_type?:number; minutes_playtime_forever?:number;
};
type Entry = App | readonly [number,App];
function libraryApps() {
  const store = (globalThis as {appStore?:{GetAllApps?():Iterable<Entry>;allApps?:Iterable<Entry>}}).appStore;
  const apps = new Map<number,App>();
  for (const entry of Array.from(store?.GetAllApps?.() ?? store?.allApps ?? [])) {
    const app = (Array.isArray(entry) ? entry[1] : entry) as App;
    if (app?.display_name?.trim() && Number.isSafeInteger(app.appid) && app.appid > 0) apps.set(app.appid,app);
  }
  return Array.from(apps.values());
}

export function trophyLibrary(locale:string) {
  return libraryApps().filter(app => app.app_type === 1 || app.app_type === 1073741824)
    .map(app => ({id:app.appid, name:app.display_name!.trim(), played:app.minutes_playtime_forever ?? 0}))
    .sort((a,b) => b.played-a.played || a.name.localeCompare(b.name,locale) || a.id-b.id);
}

type LoadSet = (viewer: string, appId: number, provider: string, key?: string, total?: number) => Promise<LocalComparisonSet | undefined>;
let loadSet: LoadSet | undefined;
export function registerShowcaseLoader(load: LoadSet) {
  loadSet = load;
  return () => { if (loadSet === load) loadSet = undefined; };
}

// A trophy pick can start with a game never opened by AC. Resolve only the
// selected title and leave publishing to the explicit pin action.
export async function loadTrophyGame(viewer:string, appId:number, active:()=>boolean) {
  if (!loadSet || !active() || !await comparisonSyncEnabled(viewer) || !active()) return;
  const set = await loadSet(viewer,appId,"auto");
  if (set && active()) return set;
}

export async function restoreShowcaseSet(viewer: string, game: string, key: string, total: number,
  active: () => boolean, refreshLabels = false, trophyIndex?:number) {
  const cached = localRows(viewer,key);
  const complete = cached?.length === total;
  if (complete && (trophyIndex === undefined
    ? !refreshLabels || cached.every(row => row.description !== undefined)
    : cached[trophyIndex]?.rate !== undefined && cached[trophyIndex]?.provider)) return true;
  if (!loadSet || !active()) return complete;
  const load: LoadSet = loadSet;
  const candidates = new Map<number,string>();
  const baseTitle = game.replace(/\s*\[Subset[^\]]*\]$/u,"");
  async function tryCandidates() {
    for (const [appId,provider] of candidates) {
      if (!active()) return false;
      const set = await load(viewer,appId,provider,key,total).catch(() => undefined);
      if (set?.key === key && set.total === total && active()) {
        const refreshed = trophyIndex === undefined ? set : await fillSteamTrophyRates(appId,set);
        if (!active()) return false;
        rememberSet(viewer,refreshed);
        return true;
      }
    }
    return false;
  }
  for (const app of libraryApps()) {
    if (app.display_name === baseTitle) candidates.set(app.appid,"auto");
  }
  if (await tryCandidates()) return true;
  const tried = new Set(candidates.keys());
  candidates.clear();
  if (!active()) return false;
  await readPersonalProgress(viewer,row => {
    if ((row.game === game || row.game === baseTitle) && row.appId && !tried.has(row.appId)) {
      candidates.set(row.appId,row.provider);
    }
  },active).catch(() => undefined);
  return await tryCandidates() || complete;
}

const lastRecovery = new Map<string,number>();
export async function recoverShowcaseSets(viewer:string,id:string,names:Record<string,string>,active:()=>boolean) {
  const requestKey = viewer+":"+id;
  if ((lastRecovery.get(requestKey) ?? 0)>Date.now()) return false;
  const keys=Object.keys(names).filter(key=>/^[a-f0-9]{64}$/.test(key)).slice(-128);
  if (!keys.length) return false;
  lastRecovery.set(requestKey,Date.now()+60_000);
  while (lastRecovery.size>24) lastRecovery.delete(lastRecovery.keys().next().value!);
  const response=await request(viewer,{action:"missingSets",id,keys});
  let changed=false;
  for (const [key,total] of response.sets ?? []) {
    if (!active()) break;
    try {
      if (!await restoreShowcaseSet(viewer,names[key]!,key,total,active) || !active()
        || !await comparisonSyncEnabled(viewer)) continue;
      const bits=localRows(viewer,key)?.map(row=>row.earned?"1":"0").join("");
      if (!bits || !active()) continue;
      const published=await requestComparison(viewer,{action:"publish",key,total,bits});
      if ("updated" in published) changed=true;
    } catch { /* One offline provider doesn't hide the other games. */ }
  }
  return changed;
}

// Peer data stays out of storage. Keep the labels of sets loaded locally so the
// profile can open Compare without loading a provider or uploading shortcut titles.
export function trophyRate(value:unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= 100 ? value : undefined;
}

const steamTrophyRates = new Map<number,Promise<Readonly<Record<string,number>>>>();
async function getSteamTrophyRates(appId:number) {
  let request=steamTrophyRates.get(appId);
  if (!request) {
    request=callDeckyBackendMethod<Readonly<Record<string,number>>>("ac_steam_trophy_rates",appId).catch(()=>({}));
    if (steamTrophyRates.size>=24) steamTrophyRates.delete(steamTrophyRates.keys().next().value!);
    steamTrophyRates.set(appId,request);
  }
  const rates=await request;
  if (!rates || !Object.keys(rates).length) {
    if (steamTrophyRates.get(appId) === request) steamTrophyRates.delete(appId);
    return undefined;
  }
  return rates;
}

export async function fillHistoryTrophyRates(rows: HistoryTrophy[], active: () => boolean) {
  const games = new Map<number, HistoryTrophy[]>();
  for (const row of rows) {
    if (row.rate !== undefined || !row.steam) continue;
    const pending = games.get(row.steam.appId) ?? [];
    pending.push(row);
    games.set(row.steam.appId, pending);
  }
  const found: Record<string,number> = {};
  for (const [appId, pending] of games) {
    if (!active()) break;
    const rates = await getSteamTrophyRates(appId);
    for (const row of pending) {
      const rate = trophyRate(rates?.[row.steam!.achievementId]);
      if (rate !== undefined) found[row.key] = rate;
    }
  }
  return found;
}

export async function fillSteamTrophyRates(appId:number,set:LocalComparisonSet) {
  if (!libraryApps().some(app => app.appid === appId && app.app_type === 1)
    || !set.rows.some(row => row.bAchieved && trophyRate(row.flAchieved) === undefined)) return set;
  const rates = await getSteamTrophyRates(appId);
  if (!rates) return set;
  return {...set,rows:set.rows.map(row => {
    const rate=trophyRate(rates[row.strID]);
    return rate === undefined ? row : {...row,flAchieved:rate};
  })};
}

type Labels = {
  provider?: string | undefined;
  name: string; icon: string; earned: boolean; rate?: number | undefined;
  description?: string; hidden?: boolean; points?: number | undefined;
  grade?: LocalComparisonSet["rows"][number]["trophyGrade"];
  mode?: LocalComparisonSet["raMode"];
  xbox?: boolean;
};
const games = new Map<string, Labels[]>();
const readStoredRows = (viewer:string) => {
  try {
    const data = JSON.parse(localStorage.getItem("ac-showcase-sets:"+viewer) ?? "{}");
    return (data && typeof data==="object" && !Array.isArray(data) ? data : {}) as Record<string,Labels[]>;
  } catch { return {}; }
};

subscribeCloudAccess(viewer => {
  for (const id of games.keys()) if (id.startsWith(viewer + ":")) games.delete(id);
});
export function rememberSet(viewer: string, set: LocalComparisonSet) {
  const id = viewer + ":" + set.key;
  games.delete(id);
  games.set(id, set.rows.map(row => ({
    name: row.bHidden && !row.bAchieved ? "" : row.strName,
    icon: row.bHidden && !row.bAchieved ? "" : row.strImage,
    earned: row.bAchieved,
    rate: trophyRate(row.flAchieved),
    description: row.bHidden && !row.bAchieved ? "" : row.strDescription,
    hidden: row.bHidden,
    points: row.points,
    grade: row.trophyGrade,
    provider: set.provider,
    mode: set.raMode,
    xbox: /^(xenia|xbox[-_]network|xbl):/u.test(row.strID),
  })));
  try {
    const cache=readStoredRows(viewer);
    const rows=games.get(id)!;
    const trimmed = rows.map(row => ({
        ...row,
        name: row.name.slice(0, 200),
        icon: row.icon.length <= 350 ? row.icon : "",
        description: row.description?.slice(0, 500) ?? "",
      }));
    if (JSON.stringify(cache[set.key]) !== JSON.stringify(trimmed)) {
      delete cache[set.key];
      cache[set.key]=trimmed;
      const entries=Object.entries(cache);
      let bytes = 0;
      const keep=[];
      for (const entry of entries.reverse()) {
        bytes += JSON.stringify(entry).length;
        if (bytes > 1_000_000) break;
        keep.push(entry);
      }
      localStorage.setItem("ac-showcase-sets:"+viewer,JSON.stringify(Object.fromEntries(keep.reverse())));
    }
  } catch { /* Storage restrictions can fall back to the in-memory set. */ }
  let count = 0;
  for (const [key,rows] of [...games].reverse()) {
    count += rows.length;
    if (count > 16000 || (games.size > 128 && games.keys().next().value === key)) games.delete(key);
  }
}
export function localRows(viewer: string, key: string) {
  const id = viewer+":"+key;
  if (!games.has(id)) {
    const rows = readStoredRows(viewer)[key];
    if (Array.isArray(rows)) games.set(id,rows);
  }
  return games.get(id);
}
