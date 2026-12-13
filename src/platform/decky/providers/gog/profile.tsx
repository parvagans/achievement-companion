import { Focusable, GamepadButton, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import gogLogo from "../../assets/achievement-badge/gog.svg";
import { registerCompactProviderCancelCallback } from "../../decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetIntoView, scrollDeckyFocusTargetToTop } from "../../decky-focus-scroll";
import {
  DeckyQamBrowseArtwork, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus,
  restoreDeckyQamBrowseScrollAfterFocus,
} from "../../decky-qam-browse-ui";
import { getDeckyQamProviderPalette } from "../../decky-qam-provider-palette";
import { DeckyQamInlineSync, DeckyQamStateCard } from "../../decky-qam-states";
import { useDeckyResponsiveSurface } from "../../decky-responsive-surface";
import { findDeckyScrollContainerAncestor, TopAlignedScrollViewport } from "../../decky-scroll-viewport";
import { useDeckySettings } from "../../decky-settings";
import { requestDeckySteamGamepadFocusAfterMount, takeDeckySteamGamepadFocus } from "../../decky-steam-gamepad-focus";
import { formatNativeSteamNumber as number, nativeSteamText as t } from "../../native-localization";
import { DeckyQamProviderProfileCard } from "../xenia/provider-views";
import { loadGogQuickAccessLibrary, type GogQuickAccessLibrary, type GogShortcut } from "./library";

export interface GogProfileReturn {
  readonly appId: number;
  readonly scrollTop: number;
}

export function useGogQuickAccessLibrary(viewer: string | undefined, active: boolean): GogQuickAccessLibrary | undefined {
  const visible = useQuickAccessVisible();
  const [snapshot, setSnapshot] = useState<{ viewer: string; library: GogQuickAccessLibrary }>();
  useEffect(() => {
    if (viewer === undefined || !visible) return;
    let current = true;
    const refresh = () => {
      void loadGogQuickAccessLibrary(viewer).then(library => {
        if (current && library !== undefined) setSnapshot({ viewer, library });
      });
    };
    refresh();
    const timer = active ? setInterval(refresh, 10_000) : undefined;
    return () => { current = false; if (timer !== undefined) clearInterval(timer); };
  }, [viewer, active, visible]);
  return snapshot?.viewer === viewer ? snapshot?.library : undefined;
}

function progressForTrackedGames(games: readonly GogShortcut[]): { earned?: number; total?: number } {
  const counted = new Map<string, { earned: number; total: number }>();
  let earned = 0;
  let total = 0;
  for (const game of games) {
    if (game.earned === undefined || game.total === undefined) return {};
    const previous = counted.get(game.titleId);
    if (previous !== undefined) {
      if (previous.earned !== game.earned || previous.total !== game.total) return {};
      continue;
    }
    counted.set(game.titleId, { earned: game.earned, total: game.total });
    earned += game.earned;
    total += game.total;
  }
  return total > 0 ? { earned, total } : {};
}

export function DeckyGogProfile({ games, profile, restore, onFocusRestored, onBack, onOpenAchievements }: GogQuickAccessLibrary & {
  readonly restore?: GogProfileReturn | undefined;
  readonly onFocusRestored: () => void;
  readonly onBack: () => void;
  readonly onOpenAchievements: (game: GogShortcut, checkpoint: GogProfileReturn) => Promise<boolean>;
}): JSX.Element {
  const surface = useRef<HTMLDivElement>(null);
  const layout = useDeckyResponsiveSurface("qam", surface);
  const returned = useRef<HTMLDivElement>(null);
  const visible = useQuickAccessVisible();
  const [opening, setOpening] = useState<number>();
  const openingRef = useRef(false);
  const [error, setError] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string>();
  const theme = useDeckySettings().theme;
  const rows = "[data-ac-qam-browse-row]";
  const missingCheckpoint = restore !== undefined && !games.some(game => game.appId === restore.appId);
  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, onBack), [onBack]);
  useLayoutEffect(() => {
    if (restore !== undefined && visible) return requestDeckySteamGamepadFocusAfterMount(
      returned.current ?? surface.current?.querySelector<HTMLElement>(rows),
    );
  }, [restore, visible, games.length]);

  async function open(game: GogShortcut, target: HTMLElement): Promise<void> {
    if (openingRef.current) return;
    openingRef.current = true;
    setOpening(game.appId);
    setError(false);
    try {
      const scrollTop = findDeckyScrollContainerAncestor(target)?.scrollTop ?? 0;
      if (!await onOpenAchievements(game, { appId: game.appId, scrollTop })) setError(true);
    } catch { setError(true); }
    finally { openingRef.current = false; setOpening(undefined); }
  }

  function goToTop(event: GamepadEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const target = surface.current?.querySelector<HTMLElement>(rows);
    if (event.detail.is_repeat || target === null || target === undefined) return;
    if (!target.matches(".gpfocus") && !takeDeckySteamGamepadFocus(target)) return;
    scrollDeckyFocusTargetToTop(target, () => target.matches(".gpfocus"), findDeckyScrollContainerAncestor(target));
  }
  const selectHint = t("myAchievements");
  const avatar = profile?.avatarUrl !== failedAvatarUrl ? profile?.avatarUrl : undefined;
  const trackedGames = new Set(games.map(game => game.titleId)).size;
  const progress = profile === undefined ? {} : progressForTrackedGames(games);
  return <TopAlignedScrollViewport scrollKey="gog-provider">
    <Focusable ref={layout} flow-children="column" tabIndex={-1} data-ac-qam-browse data-ac-qam-gog-profile
      {...{ focusable: false }} onCancel={onBack} onOptionsActionDescription={t("qamGoToTop")} onOptionsButton={goToTop}
      style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-blue" : theme)}>
      <DeckyQamBrowseStyles />
      <DeckyQamBrowseHeader eyebrow="GOG" title={t("qamHomeTitle")} />
      {games.length > 0 && <DeckyQamProviderProfileCard kind="gog" name={profile?.name} games={trackedGames} {...progress}
        icon={<img src={avatar ?? gogLogo} alt="" width={40} height={40} referrerPolicy="no-referrer"
          style={{ objectFit: avatar === undefined ? "contain" : "cover", borderRadius: ".45rem" }}
          onError={avatar === undefined ? undefined : () => setFailedAvatarUrl(avatar)} />} />}
      {error && <DeckyQamStateCard kind="error" title={t("detailUnavailable")} description={t("gogHeroicSyncHint")} inline />}
      {!error && games.some(game => game.total === undefined) && <p data-ac-qam-browse-label>{t("gogHeroicSyncHint")}</p>}
      {games.length === 0 && <DeckyQamStateCard kind="empty" title={t("qamGamesEmpty")} inline />}
      {games.length > 0 && <Focusable tabIndex={-1} flow-children="column" data-ac-qam-browse-rows {...{ focusable: false }}>
        {games.map((game, index) => {
          const canOpen = game.total !== undefined && game.total > 0;
          const activate = (event: { currentTarget: EventTarget | null }) => {
            if (event.currentTarget) void open(game, event.currentTarget as HTMLElement);
          };
          return <Focusable key={game.appId} tabIndex={0} noFocusRing {...{ focusable: true }} data-ac-qam-browse-row data-ac-qam-grow
            ref={restore?.appId === game.appId ? returned : undefined} preferredFocus={restore?.appId === game.appId || (index === 0 && !restore)}
            {...(canOpen ? { role: "button", onActivate: activate, onClick: activate, onOKActionDescription: selectHint }
              : { actionDescriptionMap: { [GamepadButton.OK]: null } })}
            onGamepadDirection={moveDeckyQamBrowseRowFocus} onGamepadFocus={(event: GamepadEvent) => {
              const target = event.currentTarget as HTMLElement;
              if (restore?.appId === game.appId) {
                restoreDeckyQamBrowseScrollAfterFocus(target, restore.scrollTop);
                onFocusRestored();
              } else {
                if (missingCheckpoint) onFocusRestored();
                scrollDeckyFocusTargetIntoView(target);
              }
            }}>
            <DeckyQamBrowseArtwork src={game.artworkUrl} />
            <div data-ac-qam-browse-copy>
              <strong>{game.title}</strong>
              {opening === game.appId ? <DeckyQamInlineSync title={t("qamStateLoadingAchievements")} />
                : game.total === undefined || game.earned === undefined ? null
                  : <span>{game.total === 0 ? t("qamGamesNoAchievements")
                    : t("xeniaProviderGameAchievements", { unlocked: number(game.earned), total: number(game.total) })}</span>}
            </div>
          </Focusable>;
        })}
      </Focusable>}
    </Focusable>
  </TopAlignedScrollViewport>;
}
