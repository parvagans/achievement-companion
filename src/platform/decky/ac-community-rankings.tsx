import { acDisplayName } from "./ac-player-name";
import { openPlayer } from "./ac-player-dialog";
import { Rivals } from "./ac-community-rivals";
import { AcLevel } from "./ac-level";
import { Focusable } from "@decky/ui";
import { useState, useRef } from "react";
import {
  CommunityButton,
  CommunityNotice,
  CommunityPager,
  CommunityScopes,
  communityPlayerStyles,
  useCommunityScopeTriggers,
} from "./ac-community-player-controls";
import { boardScoreStyles, LeaderboardScore, LeaderboardScoring, useStandings } from "./ac-cloud-leaderboard-view";
import { communityLabels } from "./ac-community-labels";
import { readNativeSteamLocale, nativeSteamText as t } from "./native-localization";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import type { LeaderboardCommand } from "./ac-cloud-leaderboard";

export function CommunityRankings({ viewer }: { viewer: string }) {
  const { query, setQuery, result } = useStandings(viewer, true);
  const locale = readNativeSteamLocale();
  const labels = communityLabels[locale];
  const board = typeof result === "object" ? result : undefined;
  const [scoring, setScoring] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const lifetime = query.period === "lifetime";
  const scope = query.scope;
  const offset = query.offset;
  const first = board?.position ? Math.floor((board.position - 1) / 10) * 10 : undefined;
  const go = (offset: number, scope: LeaderboardCommand["scope"] = query.scope) => {
    setQuery({ ...query, scope, offset });
    requestDeckySteamGamepadFocusAfterMount(
      root.current?.querySelector<HTMLElement>("[data-ac-community-period][aria-selected=true]"),
    );
  };
  useCommunityScopeTriggers(root, scope, choice => go(0, choice));
  function selectPeriod(selectLifetime: boolean) {
    if (lifetime === selectLifetime) return;
    setQuery({ scope, offset: 0, ...(selectLifetime && { period: "lifetime" as const }) });
  }
  return (
    <div ref={root} className="ac-community-social" data-ac-community-rankings="">
      <style>{communityPlayerStyles + boardScoreStyles + rankingStyles}</style>
      <Focusable flow-children="grid" tabIndex={-1} className="ac-community-ranking-controls">
        <CommunityScopes
          value={scope}
          label={t("acRankingsTitle")}
          options={[
            { value: "community", label: labels.global },
            { value: "following", label: t("acPlayersFollowing") },
            { value: "friends", label: t("acPlayersFriends") },
          ]}
          onChange={(choice) => go(0, choice)}
        />
        <Focusable flow-children="left-right" tabIndex={-1} className="ac-community-ranking-actions">
          <Focusable role="tablist" aria-label={t("acBoardPeriodLabel")} flow-children="left-right"
            className="ac-community-periods" tabIndex={-1}>
            <CommunityButton role="tab" data-ac-community-period="lifetime"
              data-ac-community-entry={lifetime ? "" : undefined} aria-selected={lifetime} onSelect={() => selectPeriod(true)}>
              {t("acBoardLifetime")}
            </CommunityButton>
            <CommunityButton role="tab" data-ac-community-period="weekly"
              data-ac-community-entry={lifetime ? undefined : ""} aria-selected={!lifetime} onSelect={() => selectPeriod(false)}>
              {t("acBoardWeekly")}
            </CommunityButton>
          </Focusable>
          <CommunityButton aria-expanded={scoring} aria-label={t("acBoardScoringTitle")} title={t("acBoardScoringTitle")}
            onSelect={() => setScoring(value => !value)}>
            {labels.rankingXp}
            <DeckyQamDesignIcon name={scoring ? "chevron-up" : "chevron-down"} size="sm" />
          </CommunityButton>
        </Focusable>
      </Focusable>
      {scoring && <div className="ac-community-ranking-guide"><LeaderboardScoring board={board} /></div>}
      {board ? (
        <>
          <div role="status" className="ac-community-ranking-summary">
            <LeaderboardScore board={board} lifetime={lifetime} />
          </div>
          <Rivals key={scope + String(lifetime)} board={board} query={query} viewer={viewer}
            open={entry=>openPlayer(viewer,entry,root.current?.ownerDocument.activeElement as HTMLElement,()=>go(offset))}/>
          {board.total === 0 && <CommunityNotice>{t(lifetime ? "acBoardLifetimeNone" : "acBoardNone")}</CommunityNotice>}
          {first !== undefined && first !== offset && (
            <CommunityButton onSelect={() => go(first)}>{t("acBoardNear")}</CommunityButton>
          )}
          {offset > 10 && <CommunityButton onSelect={() => go(0)}>{t("acBoardTop")}</CommunityButton>}
          {board.entries.map((entry) => (
            <div key={entry.id} data-self={entry.self} className="ac-community-ranking-row">
              <CommunityButton
                className="ac-community-player-heading"
                aria-haspopup="dialog"
                onSelect={() => openPlayer(viewer,entry,root.current?.ownerDocument.activeElement as HTMLElement, () => go(offset))}
              >
                <span className="ac-community-ranking-position" data-rank={entry.rank}>
                  #{entry.rank}
                </span>
                <strong>{acDisplayName(entry)}</strong><AcLevel level={entry.level} />
                {entry.self && <small className="ac-community-ranking-you">{t("acBoardYou")}</small>}
                <span className="ac-community-player-badge ac-community-ranking-stats">
                  <b className="ac-board-points">{t("acBoardXp", { xp: entry.xp ?? entry.weeklyXp })}</b>
                </span>
              </CommunityButton>
            </div>
          ))}
          {board.total > 10 && (
            <CommunityPager
              previous={labels.previous}
              next={labels.next}
              disabled={false}
              label={String(offset / 10 + 1) + " / " + Math.ceil(board.total / 10)}
              onPrevious={offset ? () => go(offset - 10) : undefined}
              onNext={offset + 10 < board.total ? () => go(offset + 10) : undefined}
            />
          )}
        </>
      ) : result === "error" ? (
        <CommunityNotice onRetry={() => go(offset)} retryLabel={labels.retry}>
          {t("acBoardError")}
        </CommunityNotice>
      ) : (
        <CommunityNotice>{result === "disabled" ? t("acWeeklySync") : labels.loading}</CommunityNotice>
      )}
    </div>
  );
}

const rankingStyles = `
  .ac-community-social .ac-rival {width:100%;display:flex;justify-content:flex-start;background:linear-gradient(110deg,#403265,#164763);gap:10px}
  .ac-community-social .ac-rival.ac-community-control-focused {color:#132535;background:#d8ecff}
  .ac-community-social .ac-rival.ac-community-control-focused b {color:#132535}
  .ac-rival small {font-size:.9em;white-space:normal;text-align:start}
  .ac-rival strong {min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ac-rival b {flex:none;margin-inline-start:auto;color:#ffdf91}
  .ac-rival.ac-community-control-focused b {color:inherit}
  .ac-community-ranking-controls { display:flex; align-items:stretch; justify-content:space-between; gap:8px; min-width:0; }
  .ac-community-ranking-controls .ac-community-scopes,
  .ac-community-ranking-actions, .ac-community-periods {
    display:flex; flex:0 1 auto; align-items:stretch; min-width:0; flex-wrap:nowrap; gap:4px;
  }
  [data-ac-community-rankings] .ac-community-ranking-controls .ac-community-control {
    padding:4px; gap:4px; font-size:.84em; line-height:1.12; white-space:normal; overflow-wrap:anywhere;
  }
  .ac-community-ranking-controls :is(kbd,svg) { flex:none; }
  .ac-community-ranking-actions { gap:6px; }
  .ac-community-periods [aria-selected=true]:not(.ac-community-control-focused) { border-color:#9171da; background:#503882; color:#fff; }
  .ac-community-ranking-summary .ac-board-score { grid-column:1 / -1; color:#d5e6f4; }
  .ac-community-ranking-stats { display:flex; flex:none; align-items:baseline; gap:.6rem; white-space:nowrap; }
  .ac-community-ranking-stats small { font-size:inherit; }
  .ac-community-ranking-guide { margin:2px 6px; color:#c3d6ef; font-size:.84em; line-height:1.4; }
`;
