import { RaGameSummary } from "./ac-ra-game-summary";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import { useEffect, useMemo, useReducer, useState } from "react";
import { Focusable } from "@decky/ui";
import type { GameDetailSnapshot } from "@core/domain";
import { loadDeckyRetroAchievementsCommunityDetail } from "./decky-app-services";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { DeckyNativeRetroAchievementsCommunity, type NativeSteamCommunitySectionPrimitives } from "./decky-native-retroachievements-community";
import { buildNativeRetroAchievementsCommunityModels } from "./decky-native-retroachievements-community-model";
import { getDeckyRetroAchievementsDataCoordinator } from "./providers/retroachievements/backend-transport";
import { raCommunityRequests, readRaCommunityPresentation } from "./retroachievements-community-state";

export function DeckyRetroAchievementsCommunityResource({ projection, viewer, snapshot, primitives, achievementsAvailableSince }: {
  readonly viewer: string | undefined;
  readonly projection?: NativeRetroAchievementsProjection;
  readonly snapshot: GameDetailSnapshot;
  readonly primitives: NativeSteamCommunitySectionPrimitives;
  readonly achievementsAvailableSince?: string;
}): JSX.Element {
  const [attempt, setAttempt] = useState(0);
  const [, changed] = useReducer((value: number) => value + 1, 0);
  const resources = getDeckyRetroAchievementsDataCoordinator();
  useEffect(() => {
    const stops = raCommunityRequests(snapshot.game.gameId).map((request) => resources.subscribeResource(request, changed));
    return () => { for (const stop of stops) stop(); };
  }, [resources, snapshot.game.gameId]);
  const loader = useMemo(() => () => loadDeckyRetroAchievementsCommunityDetail(snapshot), [snapshot, attempt]);
  const state = useAsyncResourceState(loader, { status: "loading", isStale: false, isRefreshing: false });
  const shared = readRaCommunityPresentation(resources, snapshot, state.data?.game.communityStats ?? snapshot.game.communityStats);
  const loading = shared.pending || state.status === "idle" || state.status === "loading";
  const stats = loading && !shared.fresh && state.data === undefined ? undefined : shared.stats;
  const warning = !loading && (shared.degraded || (state.error !== undefined && !shared.fresh));
  const models = buildNativeRetroAchievementsCommunityModels({ stats,
    ...(achievementsAvailableSince !== undefined ? { achievementsAvailableSince } : {}),
  });
  const summary = projection && viewer && <RaGameSummary viewer={viewer} base={projection} community timings={stats} />;
  if (models !== undefined) return <>{summary}{warning ? <Focusable role="status">{t("communityRefreshFailed")}</Focusable> : null}<DeckyNativeRetroAchievementsCommunity models={models} primitives={primitives} /></>;
  const { Section, Body } = primitives;
  return <>{summary}<Section label="RetroAchievements" availableOffline showRule><Body>
    <Focusable role="status">{loading ? t("communityLoading") : (readNativeSteamLocale() === "en" ? state.error?.userMessage : undefined) ?? t("communityUnavailable")}</Focusable>
    {!loading ? <Focusable role="button" onActivate={() => setAttempt((value) => value + 1)}>{t("communityRetry")}</Focusable> : null}
  </Body></Section></>;
}
