import { useQuickAccessVisible } from "@decky/api";
import { useEffect, useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { comparisonSyncEnabled } from "./ac-cloud-sync";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { watchCloudScore } from "./ac-cloud-score-refresh";
import { requestWeekly, type WeeklyBoard, type WeeklyGoal, type WeeklyWeek } from "./ac-cloud-weekly";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Props = { viewer: string; theme: AchievementCompanionTheme; onBack: () => void };
type Action = WeeklyGoal["kind"] | "switch-week" | "retry";
type Result = WeeklyBoard | "disabled" | "error";
const weekMs = 7 * 86400000;
const weeklyCache = createCloudProgressCache<WeeklyBoard>(board => Math.max(0, Math.min(60_000, board.weeks[0].start + weekMs - board.now)));
const icons = { unlocks: "trophy", days: "star", bestDay: "target", sprint: "clock", providers: "gamepad-2" } as const;

export function goalLabel(goal: WeeklyGoal) {
  const count = goal.target;
  switch (goal.kind) {
    case "unlocks": return t("acWeeklyUnlocks", { count });
    case "days": return t("acWeeklyDays", { count });
    case "bestDay": return t("acWeeklyBestDay", { count });
    case "sprint": return t("acWeeklySprint", { minutes: goal.minutes });
    case "providers": return t("acWeeklyProviders");
  }
}

function goalsDone(week: WeeklyWeek) {
  return week.goals.filter(goal => goal.progress >= goal.target).length;
}

export function WeekSummary({ week, past }: { week: WeeklyWeek; past: boolean }) {
  const done = goalsDone(week);
  const locale = readNativeSteamLocale();
  const end = week.start + weekMs;
  const date = (time: number) => new Date(time).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const period = past ? `${date(week.start)} – ${date(end - 1)} UTC` : t("acWeeklyReset", {
    date: new Date(end).toLocaleString(locale, { weekday: "short", hour: "numeric", minute: "2-digit" }),
  });
  return <>
    <div className="ac-weekly-line">
      <strong>{done >= 3 ? t("acWeeklyWon") : past ? t("acWeeklySummary", { done }) : t("acWeeklyGoal")}</strong>
      <b>{t("acWeeklyPoint", { count: Math.min(3, done) })}</b>
    </div>
    <div className="ac-weekly-track" aria-hidden="true">
      {[1, 2, 3].map(n => <span key={n} data-filled={done >= n} />)}
    </div>
    <div>{period}</div>
  </>;
}

export function useWeeklyChallenges(viewer: string, visible: boolean) {
  const [response, setResponse] = useState<{ viewer: string; result: Result }>();
  const cached = visible ? weeklyCache.peek(viewer) : undefined;
  const result = visible && response?.viewer === viewer ? response.result : cached;
  const [past, setPast] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!visible) return;
    return watchCloudScore(viewer, async (active, initial) => {
      const save = (result: Result) => setResponse({ viewer, result });
      try {
        const enabled = await comparisonSyncEnabled(viewer);
        if (!active()) return;
        if (!enabled) return save("disabled");
        if (!initial) weeklyCache.invalidate(viewer);
        const board = await weeklyCache.read(viewer, () => requestWeekly(viewer));
        if (!active()) return;
        save(board);
        return weeklyCache.timeLeft(viewer);
      } catch {
        if (active()) save("error");
      }
    });
  }, [viewer, visible, attempt]);

  const board = visible && typeof result === "object" ? result : undefined;
  const week = board?.weeks[past ? 1 : 0];
  return { board, week, past, result, switchWeek: () => setPast(value => !value), retry: () => { weeklyCache.invalidate(viewer); setAttempt(value => value + 1); } };
}

export function AcCloudWeeklyView({ viewer, theme, onBack }: Props) {
  const { board, week, past, result, switchWeek, retry } = useWeeklyChallenges(viewer, useQuickAccessVisible());
  const rows: AcCloudRow<Action>[] = [];
  if (board && week) {
    for (const goal of week.goals) {
      rows.push({ action: goal.kind, label: goalLabel(goal), readOnly: true,
        icon: goal.progress >= goal.target ? "circle-check" : icons[goal.kind],
        meter: { value: goal.progress, max: goal.target } });
    }
    const other = board.weeks[past ? 0 : 1];
    rows.push({ action: "switch-week", icon: "clock",
      label: `${t(past ? "acWeeklyCurrent" : "acWeeklyPast")} · ${t("acWeeklySummary", { done: goalsDone(other) })}`,
      before: <div className="ac-weekly-info">{t("acWeeklyPrivate")}<br />{t("acWeeklyUtc")}</div> });
  } else if (result === "error") {
    rows.push({ action: "retry", label: t("qamGamesRetry"), icon: "refresh-cw" });
  }
  return <AcCloudPage key={week?.start ?? String(result)} page="ac-cloud-weekly" theme={theme}
    rows={rows} busy={false} loading={!result} pending={undefined} onBack={onBack} onDismiss={() => {}}
    onSelect={action => {
      if (action === "switch-week") switchWeek();
      if (action === "retry") retry();
    }}>
    <style>{weeklyStyles}</style>
    <h2 className="ac-cloud-title ac-cloud-overview-title">
      <DeckyQamDesignIcon name="medal" />{t(past ? "acWeeklyPast" : "acWeeklyTitle")}
    </h2>
    <div role="status" className="ac-weekly-status">
      {week ? <WeekSummary week={week} past={past} /> : result === "disabled" ? t("acWeeklySync")
        : result === "error" ? t("acWeeklyError") : t("qamChecking")}
    </div>
  </AcCloudPage>;
}

export const weeklyStyles = `
  [data-ac-cloud-controls="ac-cloud-weekly"] { gap:.5rem; }
  [data-ac-cloud-controls="ac-cloud-weekly"] header {
    padding:.65rem .8rem; color:#d5e6f4; background:linear-gradient(115deg,#113e52,#272750);
  }
  [data-ac-cloud-controls="ac-cloud-weekly"] h2 { color:white; }
  .ac-weekly-status { display:grid; gap:.3rem; }
  .ac-weekly-line { display:flex; align-items:center; justify-content:space-between; gap:.4rem; }
  .ac-weekly-line b { flex:none; color:#82f6d5; font-variant-numeric:tabular-nums; }
  .ac-weekly-track { display:flex; gap:4px; }
  .ac-weekly-track span { flex:1; height:5px; background:#ffffff36; border-radius:4px; }
  .ac-weekly-track [data-filled=true] { background:#72f1cf; }
  [data-ac-cloud-controls="ac-cloud-weekly"] [data-ac-cloud-action] {
    display:flex; flex-direction:column; justify-content:center; box-sizing:border-box;
    padding:.48rem .7rem; font-size:.94rem; min-height:44px;
  }
  .ac-cloud-score { flex:none; margin-inline-start:auto; font-variant-numeric:tabular-nums; font-size:.9rem; }
  .ac-cloud-meter { margin-top:.3rem; border-radius:4px; height:3px; background:color-mix(in srgb,currentColor 18%,transparent); }
  .ac-cloud-meter div { height:100%; background:var(--ac-provider-success); border-radius:inherit; }
  [data-ac-cloud-action]:is(.gpfocus,:focus) .ac-cloud-meter div { background:currentColor; }
  .ac-weekly-info { padding:.45rem .7rem; font-size:.82rem; color:var(--ac-provider-ink-soft); background:var(--ac-provider-surface); }
`;
