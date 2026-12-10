import { Focusable, type GamepadEvent } from "@decky/ui";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ProviderId, RecentUnlock } from "@core/domain";
import { getDeckyAchievementHistoryStateForProviderEntryInitial, loadDeckyAchievementHistoryState } from "./decky-app-services";
import { registerCompactGameDetailCancelCallback } from "./decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetToTop } from "./decky-focus-scroll";
import { centerDeckyQamBrowseTarget, DeckyQamBrowseArtwork, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus, restoreDeckyQamBrowseScrollAfterFocus } from "./decky-qam-browse-ui";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { DeckyQamFailureState, DeckyQamListLoading, DeckyQamStateCard } from "./decky-qam-states";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { filterRetroAchievementsUnlocksByMode } from "./decky-retroachievements-compact-profile-model";
import { findDeckyScrollContainerAncestor } from "./decky-scroll-viewport";
import { useDeckySettings } from "./decky-settings";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { formatNativeSteamDate, nativeSteamText as t } from "./native-localization";

const pageSize = 24;
const checkpoints = new Map<ProviderId, { key: string; limit: number; scrollTop: number }>();

function getHistoryUnlockKey({ game, achievement, unlockedAt }: RecentUnlock): string {
  return JSON.stringify([game.gameId, achievement.achievementId, achievement.unlockMode, unlockedAt ?? achievement.unlockedAt]);
}

export function resetDeckyQamAchievementHistory(providerId?: ProviderId): void {
  if (providerId === undefined) checkpoints.clear();
  else checkpoints.delete(providerId);
}

export function DeckyQamAchievementHistory({ providerId, onBack, onAchievement }: {
  readonly providerId: ProviderId;
  readonly onBack: () => void;
  readonly onAchievement: (game: RecentUnlock["game"], achievementId: string) => void;
}): JSX.Element {
  const { theme, retroAchievementsAchievementMode } = useDeckySettings();
  const root = useRef<HTMLDivElement | null>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const saved = useRef(checkpoints.get(providerId));
  const target = useRef<HTMLDivElement | null>(null);
  const firstRow = useRef<HTMLDivElement | null>(null);
  const endOfBatch = useRef<HTMLDivElement>(null);
  const entered = useRef(false);
  const cancelInitialFocus = useRef<() => void>();
  const restoreScrollTop = useRef<number>();
  const [limit, setLimit] = useState(saved.current?.limit ?? pageSize);
  const [revision, retry] = useState(0);
  const [initial] = useState(() => getDeckyAchievementHistoryStateForProviderEntryInitial(providerId));
  const load = useMemo(() => () => loadDeckyAchievementHistoryState(providerId, { forceRefresh: revision > 0 }), [providerId, revision]);
  const resource = useAsyncResourceState(load, initial, true);
  const entries = useMemo(() => {
    const history = resource.data?.entries;
    return history !== undefined && providerId === "retroachievements"
      ? filterRetroAchievementsUnlocksByMode(history, retroAchievementsAchievementMode) : history;
  }, [providerId, resource.data?.entries, retroAchievementsAchievementMode]);
  const focusIndex = useMemo(() => {
    const key = saved.current?.key;
    return key === undefined ? -1 : entries?.findIndex(unlock => key === getHistoryUnlockKey(unlock)) ?? -1;
  }, [entries]);
  const rowCount = entries?.length ?? 0;
  const visibleCount = Math.min(rowCount, Math.max(limit, focusIndex + 1));
  const extendHistory = useCallback(() => {
    if (visibleCount >= rowCount) return;
    setLimit(current => current > visibleCount ? current : Math.min(visibleCount + pageSize, rowCount));
  }, [rowCount, visibleCount]);
  const provider = providerId === "steam" ? "Steam" : "RetroAchievements";
  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, onBack), [onBack]);
  useLayoutEffect(() => {
    const row = target.current;
    if (entered.current || row === null) return;
    entered.current = true;
    if (focusIndex >= 0 && saved.current !== undefined) {
      const pane = findDeckyScrollContainerAncestor(row);
      restoreScrollTop.current = saved.current.scrollTop;
      if (pane !== null) pane.scrollTop = saved.current.scrollTop;
    }
    cancelInitialFocus.current = requestDeckySteamGamepadFocusAfterMount(row);
  }, [entries, focusIndex]);
  useLayoutEffect(() => () => cancelInitialFocus.current?.(), []);
  useLayoutEffect(() => {
    const marker = endOfBatch.current;
    const Observer = marker?.ownerDocument.defaultView?.IntersectionObserver;
    if (!marker || !Observer) return;
    const observer = new Observer(changes => {
      if (changes.some(change => change.isIntersecting)) extendHistory();
    }, { root: findDeckyScrollContainerAncestor(marker), rootMargin: "0px 0px 160px" });
    observer.observe(marker);
    return () => observer.disconnect();
  }, [extendHistory]);
  const goToTop = (event: GamepadEvent): void => {
    const row = firstRow.current;
    if (row === null || (!row.matches(".gpfocus") && !takeDeckySteamGamepadFocus(row))) return;
    scrollDeckyFocusTargetToTop(row, () => row.matches(".gpfocus"), findDeckyScrollContainerAncestor(row));
    event.preventDefault();
    event.stopPropagation();
  };

  return <Focusable ref={responsiveRef} flow-children="column" tabIndex={-1} noFocusRing
    data-ac-qam-browse data-ac-qam-achievement-history={providerId}
    style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-steam" : theme)}>
    <DeckyQamBrowseStyles />
    <DeckyQamBrowseHeader eyebrow={provider} title={t("qamHomeAchievementHistory")} />
    {resource.error !== undefined && <DeckyQamFailureState provider={provider} error={resource.error}
      cached={entries !== undefined} onRetry={() => retry(current => current + 1)} onBack={onBack} />}
    {entries === undefined ? resource.error === undefined ? <DeckyQamListLoading label={t("qamStateLoadingAchievements")} /> : null
      : entries.length === 0 ? <DeckyQamStateCard kind="empty" title={t("qamHomeNoUnlocks")}
        focusAction={resource.error === undefined} action={resource.error === undefined ? { label: t("qamGamesBack"), onSelect: onBack } : undefined} />
      : <Focusable data-ac-qam-browse-rows flow-children="column" tabIndex={-1} noFocusRing
        onOptionsActionDescription={t("qamGoToTop")} onOptionsButton={goToTop}>
        {entries.slice(0, visibleCount).map((unlock, index) => {
          const { game, achievement } = unlock;
          const unlockedAt = unlock.unlockedAt ?? achievement.unlockedAt;
          const key = getHistoryUnlockKey(unlock);
          const open = () => {
            const pane = root.current === null ? null : findDeckyScrollContainerAncestor(root.current);
            checkpoints.set(providerId, { key, limit: visibleCount, scrollTop: pane?.scrollTop ?? 0 });
            onAchievement(game, achievement.achievementId);
          };
          return <Focusable key={key} role="button" tabIndex={0} noFocusRing data-ac-qam-browse-row data-ac-qam-centered-row
            ref={node => {
              if (index === 0) firstRow.current = node;
              if (index === Math.max(0, focusIndex)) target.current = node;
            }}
            onClick={open} onActivate={open} onGamepadDirection={moveDeckyQamBrowseRowFocus}
            onGamepadFocus={event => {
              const row = event.currentTarget as HTMLElement | null;
              if (!row) return;
              if (index === focusIndex && restoreScrollTop.current !== undefined) {
                restoreDeckyQamBrowseScrollAfterFocus(row, restoreScrollTop.current);
                restoreScrollTop.current = undefined;
              } else {
                centerDeckyQamBrowseTarget(row);
              }
              if (index >= visibleCount - 4) extendHistory();
            }}>
            <DeckyQamBrowseArtwork src={achievement.badgeImageUrl} />
            <span data-ac-qam-browse-copy><strong>{achievement.title}</strong>
              <span>{game.title}{unlockedAt === undefined ? "" : ` · ${formatNativeSteamDate(new Date(unlockedAt), { dateStyle: "medium" })}`}</span>
            </span>
          </Focusable>;
        })}
        {visibleCount < rowCount && <div ref={endOfBatch} aria-hidden="true" style={{ height: 1 }} />}
      </Focusable>}
  </Focusable>;
}
