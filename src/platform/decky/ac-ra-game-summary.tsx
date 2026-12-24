import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { readLibraryOption, subscribeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import type { GameCommunityStats } from "@core/domain";
import { loadDeckyRaGameTimings } from "./decky-app-services";
import { formatRetroAchievementsCommunityDuration } from "./decky-retroachievements-community-stats-data";
import { comparisonSets } from "./decky-comparison-model";
import { globalPercentage } from "./decky-native-steam-achievement-conversion";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import { formatNativeSteamNumber as number, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import { GameStatsStrip, type Stats } from "./ac-steam-hunters-strip";

interface Props {
  base: NativeRetroAchievementsProjection;
  subsets?: readonly NativeRaAchievementSet[];
  selected?: number;
  showRates?: boolean;
  community?: boolean;
  timings?: GameCommunityStats | undefined;
}

// Use the same verified rows, set selection and unlock mode as the native list.
// Each subset has its own player population, even in the All view.
export function raGameStats(sets: readonly NativeRetroAchievementsProjection[], showRates: boolean) {
  const rows: Stats = [];
  const details: Stats = [];
  const counts: Record<"progression" | "win-condition" | "missable", [number, number]> = {
    progression: [0, 0], "win-condition": [0, 0], missable: [0, 0],
  };
  let points = 0, possible = 0, earned = 0, total = 0, rated = 0, rare = 0;
  let rarest: { title: string; rate: number } | undefined;
  for (const set of sets) {
    for (const row of set.achievements) {
      total++;
      const won = Number(row.isUnlocked);
      earned += won;
      if (row.points !== undefined && Number.isFinite(row.points) && row.points >= 0) {
        possible += row.points;
        points += won * row.points;
      }
      if (row.classification) {
        const bucket = counts[row.classification];
        bucket[0] += won;
        bucket[1]++;
      }
      if (!showRates || !won) continue;
      const rate = globalPercentage(row, set.mode, set.totalPlayers);
      if (rate === undefined || rate <= 0) continue;
      rated++;
      if (rate < 10) rare++;
      if (!rarest || rate < rarest.rate) rarest = { title: row.title, rate };
    }
  }
  const add = (label: string, value: number, max: number) => {
    if (max) rows.push([label, number(value) + " / " + number(max)]);
  };
  add(t("points"), points, possible);
  add(t("progression"), ...counts.progression);
  if (rated && rated === earned) rows.push([t("raRareEarned"), number(rare)]);
  if (rarest && rated === earned) {
    const rate = rarest.rate < 0.05 ? "<" + formatNativeSteamPercent(0.001) : formatNativeSteamPercent(rarest.rate / 100);
    rows.push([t("activityRarest"), rate]);
    details.push([t("activityRarest"), rarest.title + " · " + rate]);
  }
  add(t("winCondition"), ...counts["win-condition"]);
  add(t("missable"), ...counts.missable);
  if (total) details.unshift([t("activityUnlocked"), number(earned) + " / " + number(total)]);
  return { rows, details };
}

const units = { days: "durationDays", hours: "durationHours", minutes: "durationMinutes" } as const;

export function raMedianRows(stats: GameCommunityStats | undefined, mode: NativeRetroAchievementsProjection["mode"]) {
  const rows: Stats = [];
  if (!stats) return rows;
  function add(label: string, seconds: number | undefined, samples: number | undefined, hardcore: boolean) {
    if (samples === undefined || samples < 5) return;
    const value = formatRetroAchievementsCommunityDuration(seconds, (count, unit) => t(units[unit], { count }));
    const suffix = mode === "both" ? " · " + t(hardcore ? "emulatorToastHardcore" : "emulatorToastSoftcore") : "";
    if (value) rows.push([label + suffix, value]);
  }
  if (mode !== "softcore") {
    add(t("shMedian100"), stats.medianMasterySeconds, stats.masteredSamples, true);
    add(t("raMedianBeat"), stats.medianBeatSeconds, stats.beatenHardcoreSamples, true);
  }
  if (mode !== "hardcore") {
    add(t("shMedian100"), stats.medianCompletionSeconds, stats.completedSamples, false);
    add(t("raMedianBeat"), stats.medianBeatSoftcoreSeconds, stats.beatenSamples, false);
  }
  return rows;
}

export function RaGameSummary({ viewer, ...props }: Props & { viewer: string }) {
  const read = () => readLibraryOption(viewer, "raGameStats");
  const enabled = useSyncExternalStore(subscribeNativeGlobalStatsPreference, read, read);
  return enabled ? <EnabledRaSummary {...props} /> : null;
}

function EnabledRaSummary({ base, subsets, selected, showRates = true, community, timings }: Props) {
  const locale = readNativeSteamLocale();
  const sets = useMemo(() => comparisonSets(base, subsets ?? [], selected), [base, subsets, selected]);
  const stats = useMemo(() => raGameStats(sets, showRates), [sets, showRates, locale]);
  const single = sets.length === 1 ? sets[0] : undefined;
  const id = community ? undefined : single?.raGameId;
  const [loaded, setLoaded] = useState<{ id: string; stats: GameCommunityStats }>();
  useEffect(() => {
    if (!id) return;
    let active = true;
    const timer = setTimeout(() => {
      void loadDeckyRaGameTimings(id).then(value => {
        if (active && value) setLoaded({ id, stats: value });
      }).catch(() => undefined);
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [id]);
  const samples = timings ?? (loaded && loaded.id === id ? loaded.stats : single?.communityStats);
  const medians = single ? raMedianRows(samples, single.mode) : [];
  const metrics = [...medians, ...stats.rows];
  if (!metrics.length) return null;
  const mode = base.mode === "both" ? t("bothModes") : base.mode === "hardcore" ? t("emulatorToastHardcore") : t("emulatorToastSoftcore");
  return <GameStatsStrip title="RetroAchievements" section={t("qamAchievementMode") + " · " + mode}
    game={metrics.filter(([label]) => label !== t("activityRarest"))} metrics={metrics} personal={stats.details} personalTitle={t("details")} />;
}
