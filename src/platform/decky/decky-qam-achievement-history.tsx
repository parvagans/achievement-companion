import { Focusable } from "@decky/ui";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ProviderId, RecentUnlock } from "@core/domain";
import { getDeckyAchievementHistoryStateForProviderEntryInitial, loadDeckyAchievementHistoryState } from "./decky-app-services";
import { registerCompactGameDetailCancelCallback } from "./decky-compact-cancel-bridge";
import { centerDeckyQamBrowseTarget, DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus } from "./decky-qam-browse-ui";
import { getDeckyQamProviderPalette } from "./decky-qam-provider-palette";
import { DeckyQamFailureState, DeckyQamListLoading, DeckyQamStateCard } from "./decky-qam-states";
import { useDeckyResponsiveSurface } from "./decky-responsive-surface";
import { useDeckySettings } from "./decky-settings";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { useAsyncResourceState } from "./useAsyncResourceState";
import { formatNativeSteamDate, nativeSteamText as t } from "./native-localization";

const pageSize = 24;
const checkpoints = new Map<ProviderId, { key: string; limit: number }>();

export function resetDeckyQamAchievementHistory(providerId?: ProviderId): void {
  if (providerId === undefined) checkpoints.clear();
  else checkpoints.delete(providerId);
}

export function DeckyQamAchievementHistory({ providerId, onBack, onAchievement }: {
  readonly providerId: ProviderId;
  readonly onBack: () => void;
  readonly onAchievement: (game: RecentUnlock["game"], achievementId: string) => void;
}): JSX.Element {
  const { theme } = useDeckySettings();
  const root = useRef<HTMLDivElement | null>(null);
  const responsiveRef = useDeckyResponsiveSurface("qam", root);
  const saved = useRef(checkpoints.get(providerId));
  const target = useRef<HTMLDivElement | null>(null);
  const entered = useRef(false);
  const [limit, setLimit] = useState(saved.current?.limit ?? pageSize);
  const [revision, retry] = useState(0);
  const [initial] = useState(() => getDeckyAchievementHistoryStateForProviderEntryInitial(providerId));
  const load = useMemo(() => () => loadDeckyAchievementHistoryState(providerId, { forceRefresh: revision > 0 }), [providerId, revision]);
  const resource = useAsyncResourceState(load, initial, true);
  const entries = resource.data?.entries;
  const visibleEntries = entries?.slice(0, limit);
  const focusIndex = visibleEntries?.findIndex(({ game, achievement }) =>
    saved.current?.key === `${game.gameId}:${achievement.achievementId}`) ?? -1;
  const provider = providerId === "steam" ? "Steam" : "RetroAchievements";
  useLayoutEffect(() => registerCompactGameDetailCancelCallback(root.current, onBack), [onBack]);
  useLayoutEffect(() => {
    if (entered.current || !target.current) return;
    entered.current = true;
    return requestDeckySteamGamepadFocusAfterMount(target.current);
  }, [entries]);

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
      : <Focusable data-ac-qam-browse-rows flow-children="column" tabIndex={-1} noFocusRing>
        {visibleEntries?.map(({ game, achievement, unlockedAt }, index) => {
          const key = `${game.gameId}:${achievement.achievementId}`;
          const open = () => {
            checkpoints.set(providerId, { key, limit });
            onAchievement(game, achievement.achievementId);
          };
          return <Focusable key={key} role="button" tabIndex={0} noFocusRing data-ac-qam-browse-row data-ac-qam-centered-row
            ref={node => { if (index === Math.max(0, focusIndex)) target.current = node; }}
            onClick={open} onActivate={open} onGamepadDirection={moveDeckyQamBrowseRowFocus}
            onGamepadFocus={event => {
              const row = event.currentTarget as HTMLElement | null;
              if (row) centerDeckyQamBrowseTarget(row);
            }}>
            <DeckyQamBrowseArtwork src={achievement.badgeImageUrl} />
            <span data-ac-qam-browse-copy><strong>{achievement.title}</strong>
              <span>{game.title}{unlockedAt === undefined ? "" : ` · ${formatNativeSteamDate(new Date(unlockedAt), { dateStyle: "medium" })}`}</span>
            </span>
          </Focusable>;
        })}
        {limit < entries.length && <DeckyQamBrowseButton onSelect={() => setLimit(value => value + pageSize)}>{t("qamStatsMore")}</DeckyQamBrowseButton>}
      </Focusable>}
  </Focusable>;
}
