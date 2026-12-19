import { useContext, useLayoutEffect, type ReactElement, type ReactNode } from "react";
import { NativeAchievementUnlockTime } from "./decky-native-achievement-dates";
import type { NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { nativeRaAchievementSetFilter, type NativeRaAchievementToolbarTheme } from "./decky-native-ra-achievement-controls";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { isRetroAchievementsUnlockedInMode } from "./decky-retroachievements-unlock-mode";
import { formatNativeSteamNumber, nativeSteamText as t } from "./native-localization";

export interface NativeRaSetProgressHeroProps extends Omit<NativeRaAchievementHeroProps, "subsets"> {
  readonly subsets?: readonly NativeRaAchievementSet[] | undefined;
  readonly setsPending?: boolean | undefined;
}

export function areNativeRaAchievementSetsMastered(
  groups: readonly Pick<NativeRaAchievementSet, "model" | "projection">[],
): boolean {
  return groups.length > 0 && groups.every(({ model, projection }) => model.nTotal > 0 && model.nAchieved === model.nTotal
    && (projection.mode === "hardcore" || (projection.achievements.length === model.nTotal
      && projection.achievements.every(row => isRetroAchievementsUnlockedInMode(row, "hardcore")))));
}

export function NativeRaSetProgressHeroContent({ platform, logo, renderMastery, ...props }:
  NativeRaSetProgressHeroProps & NativeAchievementHeroView & {
    readonly platform: NativeRaAchievementToolbarTheme;
    readonly logo: ReactElement;
    readonly renderMastery: (models: readonly NativeSteamAchievements[]) => ReactNode;
  }): ReactElement {
  const setFilter = useContext(nativeRaAchievementSetFilter);
  const initializeBase = props.subsets?.length ? setFilter?.initializeBase : undefined;
  useLayoutEffect(() => { initializeBase?.(); }, [initializeBase]);

  const groups = [{ id: 0, name: t("baseTrophySet"), projection: props.projection, model: props.model }, ...(props.subsets ?? [])];
  const selected = groups.length > 1 ? groups.find(group => group.id === setFilter?.selectedId) : undefined;
  const rows = selected?.projection.achievements ?? groups.flatMap(({ projection }) => projection.achievements);
  let total = 0;
  let earned = 0;
  let pointsAvailable = rows.length > 0;
  for (const row of rows) {
    if (row.points === undefined) {
      pointsAvailable = false;
      break;
    }
    total += row.points;
    if (row.isUnlocked) earned += row.points;
  }

  const mastered = !props.setsPending && areNativeRaAchievementSetsMastered(groups);
  return <NativeRaAchievementHeroContent {...props} platform={platform} setFilter={setFilter} logo={logo}
    extraMetrics={<>
      {selected && <span className={`ac-${platform}-hero-scope`} title={selected.name}>{selected.name}</span>}
      {pointsAvailable && total > 0 && <span className={`ac-${platform}-hero-points`}>
        {t("points")} · {formatNativeSteamNumber(earned)} / {formatNativeSteamNumber(total)}
      </span>}
    </>}
    renderLatestDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />}
    bodyDecoration={mastered && renderMastery(groups.map(group => group.model))} />;
}
