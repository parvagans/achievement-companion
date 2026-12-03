import { useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useNativeGamePageSurfaceVisible } from "./decky-native-game-page-visibility";
import { DeckyNativeUpNextPreviewCard } from "./decky-native-up-next-preview-card";
import type { GameDetailSnapshot } from "@core/domain";
import { useDeckySettings } from "./decky-settings";
import { useDeckyGameOverviewPreferences } from "./decky-game-overview-preferences";
import { useDeckyProviderConfigs } from "./providers/provider-config-store";
import { getDeckyAccountRevision, subscribeDeckyAccountRevision } from "./decky-account-revision";
import { loadDeckyGameDetailState } from "./decky-app-services";
import { buildDeckyCompactUpNextModel } from "./decky-compact-up-next-model";
import { loadDeckyCompactGameState, loadDeckyCompactRecommendationGameState, readDeckyCompactGameState, readDeckyCompactRecommendationGameState } from "./decky-compact-session-resources";
import { readDeckySteamGameDetailState } from "./decky-steam-game-detail-cache";
import { subscribeDeckyGameDetailPublication } from "./decky-game-detail-publication";
import { getDeckyRetroAchievementsDataCoordinator, getDeckyRetroAchievementsGameResourceRevision, isDeckyRetroAchievementsGameResourceFresh } from "./providers/retroachievements/backend-transport";
import { createNativeUpNextPreviewSession, nativeUpNextPresentation, shouldShowNativeUpNextPreview, type NativeUpNextIdentity } from "./decky-native-up-next-preview-model";
import { useNativeBadgeCompanionPlacement } from "./decky-native-badge-companion-placement";

export function DeckyNativeUpNextPreview({ identity, appId, badge, focused, hovered, onTargetChange, onOpenTarget }: {
  readonly identity: NativeUpNextIdentity;
  readonly appId: string;
  readonly badge: HTMLElement;
  readonly focused: boolean;
  readonly hovered: boolean;
  readonly onTargetChange: (id: string | undefined) => void;
  readonly onOpenTarget?: ((id: string) => void) | undefined;
}): JSX.Element | null {
  const settings = useDeckySettings();
  const configs = useDeckyProviderConfigs();
  const { providerId, gameId } = identity;
  const accountId = providerId === "steam" ? configs.steam?.steamId64 : configs.retroAchievements?.username.toLowerCase();
  const accountRevision = useSyncExternalStore(subscribeDeckyAccountRevision, () => getDeckyAccountRevision(providerId), () => 0);
  const key = JSON.stringify([appId, providerId, gameId, accountId, accountRevision]);
  const preferences = useDeckyGameOverviewPreferences(providerId, gameId);
  const pageVisible = useNativeGamePageSurfaceVisible(badge, appId);
  const presentation = nativeUpNextPresentation(settings.gamePageUpNextDescription, focused, hovered);
  const active = accountId !== undefined && shouldShowNativeUpNextPreview(settings.gamePageUpNextPreview, focused, hovered,
    { pageVisible, badgeEnabled: settings.showGamePageAchievementBadge });
  const [loaded, setLoaded] = useState<{ key: string; snapshot: GameDetailSnapshot }>();
  const session = useMemo(() => createNativeUpNextPreviewSession({
    read: () => providerId === "retroachievements" ? readDeckyCompactRecommendationGameState(gameId) ?? readDeckyCompactGameState(providerId, gameId)
      : readDeckyCompactGameState(providerId, gameId) ?? readDeckySteamGameDetailState(gameId),
    load: () => {
      const loader = () => loadDeckyGameDetailState(providerId, gameId, { forceRefresh: false, recommendationOnly: true, entryPoint: "native-up-next-preview" });
      return providerId === "retroachievements" ? loadDeckyCompactRecommendationGameState(gameId, loader) : loadDeckyCompactGameState(providerId, gameId, loader);
    },
  }), [key]);
  const matches = (snapshot: GameDetailSnapshot): boolean => snapshot.game.providerId === providerId && snapshot.game.gameId === gameId;
  useEffect(() => {
    if (!active) return;
    let current = true;
    const cached = session.read()?.data;
    if (cached !== undefined && matches(cached)) setLoaded({ key, snapshot: cached });
    void session.load().then((state) => {
      if (current && accountRevision === getDeckyAccountRevision(providerId) && state.data !== undefined && matches(state.data)) setLoaded({ key, snapshot: state.data });
    }).catch(() => undefined);
    return () => { current = false; };
  }, [active, session]);
  useEffect(() => {
    if (accountId === undefined || settings.gamePageUpNextPreview === "hidden") return;
    let current = true;
    const unsubscribe = subscribeDeckyGameDetailPublication((snapshot) => {
      if (current && matches(snapshot) && accountRevision === getDeckyAccountRevision(providerId)) setLoaded({ key, snapshot });
    });
    let revision = providerId === "retroachievements" ? getDeckyRetroAchievementsGameResourceRevision(gameId) : undefined;
    const unsubscribeCanonical = providerId !== "retroachievements" ? undefined : getDeckyRetroAchievementsDataCoordinator().subscribeResource({ path: "API_GetGameInfoAndUserProgress.php", query: { g: gameId, a: 1 } }, () => {
      const next = getDeckyRetroAchievementsGameResourceRevision(gameId);
      if (!current || !session.requested() || next === undefined || next === revision || !isDeckyRetroAchievementsGameResourceFresh(gameId)) return;
      revision = next;
      // A published fresh revision is reconstructed locally through the canonical owner.
      void loadDeckyCompactRecommendationGameState(gameId, () => loadDeckyGameDetailState(providerId, gameId, { forceRefresh: false, recommendationOnly: true, entryPoint: "native-up-next-revision" })).then((state) => {
        if (current && accountRevision === getDeckyAccountRevision(providerId) && state.data !== undefined && matches(state.data)) setLoaded({ key, snapshot: state.data });
      }).catch(() => undefined);
    });
    return () => { current = false; unsubscribe(); unsubscribeCanonical?.(); };
  }, [key, settings.gamePageUpNextPreview === "hidden"]);
  const snapshot = loaded?.key === key ? loaded.snapshot : undefined;
  const target = useMemo(() => snapshot === undefined ? undefined : buildDeckyCompactUpNextModel({ snapshot, pinnedAchievement: preferences.pinnedAchievement,
    steamPinIds: preferences.steamPinIds,
    hiddenAchievementIds: preferences.hiddenAchievementIds, goal: preferences.retroAchievementsGoal, achievementMode: settings.retroAchievementsAchievementMode }).suggestions[0],
  [snapshot, preferences.pinnedAchievement, preferences.steamPinIds, preferences.hiddenAchievementIds, preferences.retroAchievementsGoal, settings.retroAchievementsAchievementMode]);
  const { cardRef, placement } = useNativeBadgeCompanionPlacement(badge, active && target !== undefined, target?.achievement, presentation);
  const targetId = active && target !== undefined
    ? (providerId === "retroachievements" ? "ra:" : "") + target.achievement.achievementId : undefined;
  useLayoutEffect(() => {
    onTargetChange(targetId);
    return () => { onTargetChange(undefined); };
  }, [targetId, onTargetChange]);
  if (!active || target === undefined) return null;
  return <DeckyNativeUpNextPreviewCard target={target} presentation={presentation} elementRef={(element) => { cardRef.current = element; }}
    onClick={targetId === undefined || onOpenTarget === undefined ? undefined : () => onOpenTarget(targetId)}
    style={{ position: "absolute", left: placement?.left ?? 0, top: placement?.top ?? 0,
      visibility: placement === undefined ? "hidden" : "visible" }} />;
}
