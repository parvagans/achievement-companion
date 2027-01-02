import { acDisplayName } from "./ac-player-name";
import { useEffect, useState } from "react";
import type { Leaderboard, LeaderboardCommand, LeaderboardEntry } from "./ac-cloud-leaderboard";
import { readPage } from "./ac-cloud-leaderboard-view";
import { CommunityButton } from "./ac-community-player-controls";
import { playerLabels } from "./ac-community-text";
import { readNativeSteamLocale } from "./native-localization";

type Query = Omit<LeaderboardCommand,"action">;

export function rivalTarget(board: Leaderboard, lifetime: boolean) {
  // Position disambiguates tied ranks. A tie is a race for the next point.
  if (!board.total || (board.total === 1 && board.position)) return;
  const target = board.position > 1 ? board.position - 1 : board.position === 1 ? 2 : board.total;
  return { offset: Math.floor((target - 1) / 10) * 10, index: (target - 1) % 10,
    score: lifetime ? board.xp : board.weeklyXp, behind: board.position === 1 };
}

export function Rivals({viewer, board, query, open}: {
  viewer: string; board: Leaderboard; query: Query; open: (entry: LeaderboardEntry) => void;
}) {
  const lifetime = query.period === "lifetime";
  const target = rivalTarget(board,lifetime);
  const [other, setOther] = useState<{board: Leaderboard; entry: LeaderboardEntry}>();
  const offset = target?.offset;
  useEffect(() => {
    if (offset === undefined || offset === query.offset) return;
    let active = true;
    void readPage(viewer,{...query,offset},true).then(result => {
      const row = result?.board.entries[target!.index];
      if (active && row && result?.board.start === board.start && result.board.position === board.position)
        setOther({board,entry:row});
    }).catch(() => undefined);
    return () => { active = false; };
  },[viewer,board,query,offset]);
  if (!target) return null;
  const rival = offset === query.offset ? board.entries[target.index] : other?.board === board ? other.entry : undefined;
  if (!rival || rival.self) return null;
  const l = playerLabels(readNativeSteamLocale());
  const gap = Math.abs((rival.xp ?? rival.weeklyXp) - target.score);
  return <CommunityButton className="ac-rival" onSelect={() => open(rival)}>
    <small>{l.rivals} · {gap ? target.behind ? l.chasing : l.ahead : l.tied}</small>
    <strong>{acDisplayName(rival)}</strong><b>{gap} XP ›</b>
  </CommunityButton>;
}
