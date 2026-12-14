import type { ReactElement, ReactNode } from "react";
import { NativeAchievementHero, NativeAchievementHeroLatest, NativeAchievementHeroPlaytime, latestNativeHeroUnlock,
  type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NativeAchievementHeroSets } from "./decky-native-achievement-hero-sets";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import type { NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { formatNativeSteamPercent, nativeSteamText as t } from "./native-localization";

export interface NativeRaAchievementHeroProps {
  readonly projection: NativeRetroAchievementsProjection;
  readonly model: NativeSteamAchievements;
  readonly subsets?: readonly NativeSteamAchievementSet[] | undefined;
  readonly steamDetails?: NativeAchievementHeroSteamDetails | undefined;
}

export function NativeRaAchievementHeroContent({ platform, logo, extraMetrics, projection, model, subsets, steamDetails, host, layout, hardware }: NativeRaAchievementHeroProps & NativeAchievementHeroView & {
  readonly platform: "ps1" | "ps2" | "n64" | "snes" | "nes" | "gba" | "gamecube";
  readonly logo: ReactElement;
  readonly extraMetrics?: ReactNode;
}): ReactElement {
  const sets = subsets?.length ? [{ id: 0, name: t("baseTrophySet"), model }, ...subsets] : [];
  const models = sets.length ? sets.map(set => set.model) : [model];
  const earned = models.reduce((sum, group) => sum + group.nAchieved, 0);
  const total = models.reduce((sum, group) => sum + group.nTotal, 0);
  const percent = formatNativeSteamPercent(total > 0 ? earned / total : 0);
  const latest = layout === "expanded" ? latestNativeHeroUnlock(models) : undefined;
  const { mode } = projection;
  return <NativeAchievementHero platform={platform} layout={layout} hardware={hardware}
    title={projection.title?.trim() || host.title} label={t("achievements")}
    artwork={host.artwork ?? projection.boxArtImageUrl} artworkIsPortrait={host.portrait}
    portraitArtwork={steamDetails?.portraitArtwork}
    metadata={steamDetails?.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
    logo={logo}
    progress={{ earned, total, label: t("achievementProgress", { earned, total }), percent }}
    metrics={<><span className={`ac-${platform}-hero-mode`}>RetroAchievements{mode === "both" ? "" : mode === "hardcore" ? " · Hardcore" : " · Softcore"}</span>{extraMetrics}</>}
    latest={latest && <NativeAchievementHeroLatest row={latest} label={t("latestAchievement")} />}>
    {sets.length > 0 && <NativeAchievementHeroSets kind="achievement" sets={sets} pane={host.pane} />}
  </NativeAchievementHero>;
}
