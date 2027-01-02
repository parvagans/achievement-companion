import { acDisplayName } from "./ac-player-name";
import { openPlayer } from "./ac-player-dialog";
import { communityLabels } from "./ac-community-labels";
import { CommunityScopes, communityPlayerStyles, onCommunityScopeTrigger } from "./ac-community-player-controls";
import { AcLevel } from "./ac-level";
import { useQuickAccessVisible } from "@decky/api";
import { useEffect, useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { requestLeaderboard, type Leaderboard, type LeaderboardCommand, type LeaderboardEntry } from "./ac-cloud-leaderboard";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { subscribeAcPlayerRelations } from "./ac-cloud-players";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";
import { subscribeCloudScore, watchCloudScore } from "./ac-cloud-score-refresh";
import { AcCloudWeeklyView } from "./ac-cloud-weekly-view";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Props = { viewer: string; theme: AchievementCompanionTheme; onBack: () => void };
type Scope = LeaderboardCommand["scope"];
type RankingPeriod = "lifetime" | "weekly";
type Action = RankingPeriod | "retry" | "previous" | "more" | "top" | "near" | "goals" | "scoring" | `place-${number}`;
type Query = Omit<LeaderboardCommand, "action">;
type Result = Leaderboard | "error" | "disabled";
const pageSize = 10;
const weekMs = 7 * 86400000;
const xpPerLevel = 250;
const cacheTtlMs = 60_000;
const maxCachedPages = 36;
type CachedStandings = { board: Leaderboard; expiresAt: number };
type CacheEntry = {
  viewer: string;
  request: Promise<CachedStandings | undefined>;
  value?: CachedStandings;
};
const standingsCache = new Map<string, CacheEntry>();

function cacheKey(viewer: string, query: Query) {
  return JSON.stringify([viewer, query.period ?? "weekly", query.scope, query.offset]);
}

function invalidateStandings(viewer: string) {
  standingsCache.forEach((entry, key) => {
    if (entry.viewer === viewer) standingsCache.delete(key);
  });
}

subscribeCloudScore(invalidateStandings);
subscribeCloudAccess(invalidateStandings);
subscribeAcPlayerRelations(invalidateStandings);

function cachedPage(viewer: string, query: Query) {
  const page = standingsCache.get(cacheKey(viewer, query))?.value;
  return page && page.expiresAt > Date.now() ? page.board : undefined;
}

export function readPage(viewer: string, query: Query, initial: boolean): Promise<CachedStandings | undefined> {
  const key = cacheKey(viewer, query);
  const known = standingsCache.get(key);
  if (known && (!known.value || (initial && known.value.expiresAt > Date.now()))) return known.request;

  const entry: CacheEntry = {
    viewer,
    request: requestLeaderboard(viewer, { action: "read", ...query }).then(board => {
      if (standingsCache.get(key) !== entry) return undefined;
      const untilReset = query.period === "lifetime" ? cacheTtlMs : board.start + weekMs - board.now;
      const result = { board, expiresAt: Date.now() + Math.min(cacheTtlMs, untilReset) };
      entry.value = result;
      if (standingsCache.size > maxCachedPages) {
        const oldest = Array.from(standingsCache).find(([id, page]) => id !== key && page.value);
        if (oldest) standingsCache.delete(oldest[0]);
      }
      return result;
    }, error => {
      if (standingsCache.get(key) !== entry) return undefined;
      standingsCache.delete(key);
      throw error;
    }),
  };
  standingsCache.set(key, entry);
  return entry.request;
}

export function useStandings(viewer: string, visible: boolean) {
  const [query, setQuery] = useState<Query>({ scope: "community", offset: 0, period: "lifetime" });
  const [response, setResponse] = useState<{ viewer: string; query: Query; result: Result }>();
  const [visibilityRevision, setVisibilityRevision] = useState(0);
  useEffect(() => {
    if (!visible) return;
    function change(owner: string) {
      if (owner !== viewer) return;
      setResponse(undefined);
      setVisibilityRevision(value => value + 1);
    }
    const stopAccess = subscribeCloudAccess(change);
    const stopRelations = subscribeAcPlayerRelations(change);
    return () => { stopAccess(); stopRelations(); };
  }, [viewer, visible]);
  useEffect(() => {
    if (!visible) {
      setResponse(undefined);
      return;
    }
    return watchCloudScore(viewer, async (active, initial) => {
      try {
        const enabled = await comparisonSyncEnabled(viewer);
        if (!active()) return;
        if (!enabled) {
          invalidateStandings(viewer);
          return setResponse({ viewer, query, result: "disabled" });
        }
        const page = await readPage(viewer, query, initial);
        if (!active() || !page) return;
        const { board, expiresAt } = page;
        // A block or a smaller field after reset can invalidate the last page.
        if (query.offset && query.offset >= board.total) {
          setQuery({ ...query, offset: 0 });
          return;
        }
        setResponse({ viewer, query, result: board });
        return expiresAt - Date.now();
      } catch {
        if (active()) setResponse({ viewer, query, result: "error" });
      }
    });
  }, [viewer, visible, query, visibilityRevision]);
  const result = response?.query === query && response.viewer === viewer ? response.result : cachedPage(viewer, query);
  return { query, setQuery, result: visible ? result : undefined };
}

function Standing({ entry }: { entry: LeaderboardEntry }) {
  return <div className="ac-board-standing" data-self={entry.self}>
    <span className="ac-board-rank" data-rank={entry.rank}>#{entry.rank}</span>
    <strong>{acDisplayName(entry)}{entry.self && <small>{t("acBoardYou")}</small>}</strong>
    <span className="ac-board-entry-stats">
      <AcLevel level={entry.level} />
      <b className="ac-board-points">{t("acBoardXp", { xp: entry.xp ?? entry.weeklyXp })}</b>
    </span>
  </div>;
}

export function LeaderboardScore({ board, lifetime = false }: { board: Leaderboard; lifetime?: boolean }) {
  const date = new Date(board.start + weekMs).toLocaleString(undefined, {
    weekday: "short", hour: "numeric", minute: "2-digit",
  });
  const xp = board.xp % xpPerLevel;
  const nextLevel = t("acBoardNextLevel", { xp, target: xpPerLevel });
  return <div className="ac-board-score">
    <div className="ac-board-line ac-board-week">
      <b className="ac-board-points">{lifetime ? t("acBoardLifetimeXp", { xp: board.xp }) : t("acBoardWeekXp", { xp: board.weeklyXp })}</b>
      <strong>{board.rank ? t("acBoardPlace", { rank: board.rank, total: board.total }) : t("acBoardUnranked")}</strong>
    </div>
    {!lifetime && <div className="ac-board-line ac-board-period">
      <small>{t("acBoardWeekProgress", { unlocks: board.unlocks, goals: board.points })}</small>
      <small>{t("acWeeklyReset", { date })}</small>
    </div>}
    <div className="ac-board-xp">
      <div className="ac-board-line">
        <strong className="ac-board-level">{t("acBoardLevel", { level: board.level })}</strong>
        <span>{nextLevel}</span>
      </div>
      <div className="ac-board-track" role="progressbar" aria-valuenow={xp} aria-valuemax={xpPerLevel}
        aria-valuemin={0} aria-label={nextLevel}>
        <span style={{ width: `${xp * 100 / xpPerLevel}%` }} />
      </div>
    </div>
  </div>;
}

export function LeaderboardScoring({ board }: { board?: Leaderboard | undefined }) {
  return <div className="ac-board-scoring">
    {board && <div>
      <strong>{t("acBoardScoringBreakdown", {
        unlocks: board.unlocks, goals: board.points, milestones: board.milestones, xp: board.weeklyXp,
      })}</strong>
      <div>{t("acBoardScoringProviders", { count: board.providers })}</div>
    </div>}
    <div>{t("acBoardScoring")}</div>
  </div>;
}

export function AcCloudLeaderboardView({ viewer, theme, onBack }: Props) {
  const visible = useQuickAccessVisible();
  const [goals, setGoals] = useState<"open" | "returned">();
  const [scoring, setScoring] = useState(false);
  const { query, setQuery, result } = useStandings(viewer, visible && goals !== "open");
  if (goals === "open") {
    return <AcCloudWeeklyView viewer={viewer} theme={theme} onBack={() => setGoals("returned")} />;
  }
  const { scope, offset } = query;
  const lifetime = query.period === "lifetime";
  const board = typeof result === "object" ? result : undefined;
  const labels = communityLabels[readNativeSteamLocale()];
  const rows: AcCloudRow<Action>[] = [];
  const ownPage = board?.position ? Math.floor((board.position - 1) / pageSize) * pageSize : undefined;
  if (board) {
    rows.push({ action: "scoring", icon: scoring ? "chevron-up" : "chevron-down", label: t("acBoardScoringTitle"),
      expanded: scoring, hint: scoring ? <LeaderboardScoring board={board} /> : undefined });
    if (ownPage !== undefined && offset !== ownPage) rows.push({ action: "near", icon: "target", label: t("acBoardNear") });
    if (offset > pageSize) rows.push({ action: "top", icon: "chevron-up", label: t("acBoardTop") });
    if (offset) rows.push({ action: "previous", icon: "chevron-up", label: t("acBoardPrevious") });
    board.entries.forEach((entry, index) => rows.push({
      action: `place-${offset + index + 1}`, label: acDisplayName(entry), content: <Standing entry={entry} />,
    }));
    if (offset + pageSize < board.total) rows.push({ action: "more", icon: "chevron-down", label: t("acBoardMore") });
    const solo = scope === "friends" && board.position > 0 && board.total === 1;
    const note = solo ? <><strong>{t("acBoardNoFriends")}</strong> {t("acBoardFriendsHelp")}</>
      : board.total === 0 ? t(lifetime ? "acBoardLifetimeNone" : "acBoardNone") : undefined;
    rows.push({ action: "goals", icon: "medal", label: t("acWeeklyTitle"),
      before: note && <div className="ac-board-note">{note}</div> });
  } else if (result === "error") {
    rows.push({ action: "retry", icon: "refresh-cw", label: t("qamGamesRetry") });
  }
  function selectScope(next: Scope) {
    if (scope !== next || offset !== 0 || result === "error") setQuery({ ...query, scope: next, offset: 0 });
  }
  function select(action: Action) {
    if (action.startsWith("place-")) {
      const row = board?.entries[Number(action.slice(6)) - offset - 1];
      if (row) openPlayer(viewer,row, globalThis.document?.activeElement as HTMLElement, () => setQuery({...query}));
      return;
    }
    if (action === "goals") return setGoals("open");
    setGoals(undefined);
    if (action === "lifetime" || action === "weekly") {
      if ((action === "lifetime") !== lifetime) {
        setQuery({ scope, offset: 0, ...(action === "lifetime" && { period: action }) });
      }
    } else if (action === "scoring") setScoring(value => !value);
    else if (action === "retry") setQuery({ ...query });
    else if (action === "near" && ownPage !== undefined) setQuery({ ...query, offset: ownPage });
    else if (action === "top") setQuery({ ...query, offset: 0 });
    else if (action === "previous") setQuery({ ...query, offset: Math.max(0, offset - pageSize) });
    else if (action === "more") setQuery({ ...query, offset: offset + pageSize });
  }
  return <AcCloudPage<Action> key={scope + ":" + offset} page="ac-cloud-leaderboard" theme={theme}
    scopeTriggers={event => onCommunityScopeTrigger(event, scope, selectScope)}
    rows={rows} busy={false} pending={undefined} loading={!result && goals === "returned"}
    preferred={goals === "returned" && board ? "goals" : undefined}
    tabs={[
      { action: "lifetime", label: t("acBoardLifetime"), selected: lifetime },
      { action: "weekly", label: t("acBoardWeekly"), selected: !lifetime },
    ]} tabLabel={t("acBoardPeriodLabel")}
    afterTabs={<div role="status" className="ac-board-status ac-board-summary">
      {board ? <LeaderboardScore board={board} lifetime={lifetime} /> : result === "error" ? t("acBoardError")
        : result === "disabled" ? t("acWeeklySync") : t("acBoardLoad")}
    </div>}
    onBack={onBack} onSelect={select} onDismiss={() => {}}>
    <style>{boardScoreStyles + communityPlayerStyles + styles}</style>
    <h2 className="ac-cloud-title ac-cloud-overview-title"><DeckyQamDesignIcon name="trophy" />{t("acRankingsTitle")}</h2>
    <CommunityScopes
      value={scope}
      label={t("acRankingsTitle")}
      options={[
        { value: "community", label: labels.global },
        { value: "following", label: t("acPlayersFollowing") },
        { value: "friends", label: t("acBoardFriends") },
      ]}
      onChange={selectScope}
    />
  </AcCloudPage>;
}

export const boardScoreStyles = `
  .ac-board-score { display:grid; grid-template-columns:minmax(0,1fr); gap:.3rem; min-width:0; }
  .ac-board-line {
    display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between;
    gap:.15rem .65rem; font-variant-numeric:tabular-nums;
  }
  .ac-board-period { font-size:.95em; }
  .ac-board-week strong { color:white; }
  .ac-board-week b { font-size:1.16em; }
  .ac-board-points { color:#82f6d5; white-space:nowrap; font-variant-numeric:tabular-nums; }
  .ac-board-xp {
    display:grid; grid-template-columns:minmax(0,1fr); gap:.25rem; padding:.35rem .5rem; border-radius:.45rem;
    background:#101a3c66; font-size:.88em;
  }
  .ac-board-level { color:#e4d7ff; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .ac-board-score .ac-board-line > * { min-width:0; max-width:100%; white-space:normal; overflow-wrap:anywhere; }
  .ac-board-track { height:4px; background:#ffffff36; border-radius:4px; overflow:hidden; }
  .ac-board-track span { display:block; height:100%; background:#bd9fff; border-radius:inherit; }
  .ac-board-scoring { display:grid; gap:.3rem; }
  .ac-board-scoring strong { font-variant-numeric:tabular-nums; }
`;

const styles = `
  [data-ac-cloud-controls="ac-cloud-leaderboard"] { gap:.5rem; }
  [data-ac-cloud-controls="ac-cloud-leaderboard"] header {
    padding:.65rem .8rem; color:#d5e6f4; background:linear-gradient(115deg,#113e52,#272750);
  }
  [data-ac-cloud-controls="ac-cloud-leaderboard"] h2 { color:white; }
  .ac-board-status { display:grid; min-height:3.3rem; }
  [data-ac-cloud-controls="ac-cloud-leaderboard"] [data-ac-cloud-action] {
    box-sizing:border-box; display:grid; align-items:center; grid-template-columns:minmax(0,1fr);
    padding:.5rem .7rem; font-size:.94rem; min-height:44px;
  }
  [data-ac-cloud-controls="ac-cloud-leaderboard"] .ac-cloud-tabs {
    display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.3rem;
  }
  .ac-board-summary { padding:.65rem .8rem; border:1px solid var(--ac-provider-line); border-radius:1rem;
    color:var(--ac-provider-ink-soft); background:var(--ac-provider-surface); font-size:.9rem; }
  .ac-cloud-tabs [role=tab] {
    min-width:0; overflow-wrap:anywhere;
    text-align:center; font-weight:600; background:var(--ac-provider-raised); border-radius:.85rem;
  }
  .ac-cloud-tabs [aria-selected=true] { background:#245674; color:white; }
  .ac-board-standing { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:.6rem; }
  .ac-board-standing strong { font-weight:600; overflow-wrap:anywhere; }
  .ac-board-standing strong small { display:inline-block; padding-inline-start:.35rem; font-size:.78rem; }
  .ac-board-standing[data-self=true] strong { color:var(--ac-provider-success); }
  .ac-board-entry-stats { display:grid; text-align:end; font-size:.85em; }
  .ac-board-entry-stats small { font-size:inherit; }
  .ac-board-entry-stats,.ac-board-rank { font-variant-numeric:tabular-nums; }
  .ac-board-rank { font-weight:700; font-size:.9rem; min-width:1.8rem; padding:.2rem; border-radius:.45rem; text-align:center; background:#8995ae30; }
  .ac-board-rank[data-rank="1"] { background:#ffdb84; color:#543302; }
  .ac-board-rank[data-rank="2"] { background:#ceddee; color:#233751; }
  .ac-board-rank[data-rank="3"] { background:#eeb795; color:#562e18; }
  .ac-board-note {
    padding:.55rem .75rem; background:var(--ac-provider-surface);
    color:var(--ac-provider-ink-soft); font-size:.85rem;
  }
`;
