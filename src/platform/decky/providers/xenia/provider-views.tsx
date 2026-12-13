import { ButtonItem, Field, Focusable, GamepadButton, ToggleField, useQuickAccessVisible, type GamepadEvent } from "@decky/ui";
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import xbox360Sphere from "../../assets/achievement-badge/xbox-360-toast-sphere.png";
import ps3Wordmark from "../../assets/achievement-badge/ps3.svg";
import ps4Wordmark from "../../assets/achievement-badge/ps4.svg";
import { registerCompactProviderCancelCallback } from "../../decky-compact-cancel-bridge";
import { scrollDeckyFocusTargetIntoView } from "../../decky-focus-scroll";
import { nativeTrophyGradeIcon } from "../../decky-native-trophy-grade-icon";
import {
  DeckyQamBrowseArtwork, DeckyQamBrowseButton, DeckyQamBrowseHeader, DeckyQamBrowseStyles, moveDeckyQamBrowseRowFocus,
  restoreDeckyQamBrowseScrollAfterFocus,
} from "../../decky-qam-browse-ui";
import { DeckyQamDesignIcon } from "../../decky-qam-design-icon";
import { moveDeckyQamHomeFocus } from "../../decky-qam-home";
import { getDeckyQamProviderPalette } from "../../decky-qam-provider-palette";
import { DeckyQamInlineSync, DeckyQamLoadingMark, DeckyQamStateCard } from "../../decky-qam-states";
import { useDeckyResponsiveSurface } from "../../decky-responsive-surface";
import { findDeckyScrollContainerAncestor, TopAlignedScrollViewport } from "../../decky-scroll-viewport";
import { useDeckySettings } from "../../decky-settings";
import { requestDeckySteamGamepadFocusAfterMount } from "../../decky-steam-gamepad-focus";
import { formatNativeSteamNumber as number, formatNativeSteamPercent, nativeSteamText as t } from "../../native-localization";
import { DeckySettingsDropdown } from "../../decky-settings-dropdown";
import {
  getXeniaProviderGamerscore, useDeckyLocalEmulatorProvider, type LocalEmulatorProviderKind,
  type LocalEmulatorProviderResult, type LocalEmulatorTrophyCounts,
} from "./provider-state";

export { xbox360Sphere as XENIA_PROVIDER_ICON };

export const localEmulatorProviderPresentation = {
  xenia: { label: "Xenia", icon: xbox360Sphere },
  rpcs3: { label: "RPCS3", icon: ps3Wordmark },
  shadps4: { label: "shadPS4", icon: ps4Wordmark },
} as const satisfies Record<LocalEmulatorProviderKind, { label: string; icon: string }>;

export function DeckyLocalEmulatorProviderIcon({ kind, size = 24 }: {
  readonly kind: LocalEmulatorProviderKind; readonly size?: number;
}): JSX.Element {
  const { icon } = localEmulatorProviderPresentation[kind];
  return kind === "xenia" ? <img src={icon} width={size} height={size} alt="" style={{ objectFit: "contain" }} />
    : <span aria-hidden="true" style={{
        display: "block", flexShrink: 0, width: size, height: size, backgroundColor: "currentColor",
        mask: `url("${icon}") center / contain no-repeat`,
      }} />;
}

const noSelectAction = { [GamepadButton.OK]: null };
const trophyGrades = ["platinum", "gold", "silver", "bronze"] as const;

function profileStatus(kind: LocalEmulatorProviderKind, result: LocalEmulatorProviderResult | undefined): string | undefined {
  const values = { provider: localEmulatorProviderPresentation[kind].label };
  switch (result?.status) {
    case "no-shortcuts": return t(kind === "xenia" ? "xeniaProviderNoShortcut" : "localTrophyProviderNoShortcut", values);
    case "no-profile": return t(kind === "xenia" ? "xeniaProviderNoProfile" : "localTrophyProviderNoProfile", values);
    case "choose-profile": return t(kind === "xenia" ? "xeniaProviderChooseProfile" : "localTrophyProviderChooseProfile", values);
    case "unavailable": return t(kind === "xenia" ? "xeniaProviderReadError" : "localTrophyProviderReadError", values);
    default: return undefined;
  }
}

export function DeckyLocalEmulatorProviderSettings({ kind }: { readonly kind: LocalEmulatorProviderKind }): JSX.Element {
  const state = useDeckyLocalEmulatorProvider(kind, true);
  const refreshControl = useRef<HTMLDivElement>(null);
  const profiles = state.result && "profiles" in state.result ? state.result.profiles : [];
  const showProfiles = profiles.length > 1 || state.result?.status === "choose-profile" || state.selectedProfileId !== undefined;
  const profileOptions = ["auto", ...profiles.map(profile => profile.id)];
  const selected = state.selectedProfileId ?? "auto";
  const isXenia = kind === "xenia";
  const values = { provider: localEmulatorProviderPresentation[kind].label };
  const status = state.loading ? t(isXenia ? "xeniaProviderScanning" : "localTrophyProviderScanning", values) : profileStatus(kind, state.result);
  return <div data-ac-emulator-setup-fields={kind} data-ac-xenia-setup-fields={isXenia || undefined} style={{ display: "grid", gap: ".5rem", minWidth: 0 }}>
    <ToggleField label={t(isXenia ? "xeniaProviderEnable" : "localTrophyProviderEnable", values)}
      description={t(isXenia ? "xeniaProviderEnableHelp" : "localTrophyProviderEnableHelp", values)}
      checked={state.enabled} disabled={!state.canEnable} onChange={state.onEnableChange} />
    {state.saveFailed && <Field description={<span role="alert">{t("qamOperationFailed")}</span>} />}
    {state.enabled && <>
      {status && <Field description={<span role="status">{status}</span>} />}
      {showProfiles && profiles.length > 0 && <DeckySettingsDropdown label={t("xeniaProviderProfile")}
        value={profileOptions.includes(selected) ? selected : "auto"} options={profileOptions} disabled={state.loading}
        onChange={id => state.onSelectProfile(id === "auto" ? undefined : id)}
        formatOption={id => {
          if (id === "auto") return t("xeniaProviderAutomatic");
          const index = profiles.findIndex(profile => profile.id === id);
          const profile = profiles[index];
          if (profile?.name !== undefined) return profile.name;
          return profile?.gamesCount === undefined
            ? t("localTrophyProviderProfileName", { index: number(index + 1) })
            : t("xeniaProviderProfileName", { index: number(index + 1), games: number(profile.gamesCount) });
        }} />}
      {state.result?.status === "ready" && <DeckySettingsDropdown label={t("xeniaProviderRestoreGame")}
        value="" options={["", ...state.hiddenGames.map(game => game.titleId)]}
        disabled={state.hiddenGames.length === 0 || state.loading}
        formatOption={id => state.hiddenGames.find(game => game.titleId === id)?.title
          ?? t(state.hiddenGames.length === 0 ? "xeniaProviderNoHiddenGames" : "xeniaProviderChooseHiddenGame")}
        onChange={id => {
          if (id && state.onRestoreGame(id) && state.hiddenGames.length === 1) {
            requestDeckySteamGamepadFocusAfterMount(refreshControl.current?.querySelector<HTMLElement>("button, [role='button']"));
          }
        }} />}
      <div ref={refreshControl}>
        <ButtonItem layout="below" disabled={state.loading} onClick={state.onRefresh}>{t("qamRefreshProvider", values)}</ButtonItem>
      </div>
    </>}
  </div>;
}

export function DeckyXeniaProviderSettings(): JSX.Element {
  return <DeckyLocalEmulatorProviderSettings kind="xenia" />;
}

export function TrophyGradeTotals({ counts }: { readonly counts: LocalEmulatorTrophyCounts }): JSX.Element {
  return <div data-ac-qam-trophy-counts style={{ display: "flex", flexWrap: "wrap", gap: ".25rem .5rem" }}>
    {trophyGrades.map(grade => {
      const { src, alt } = nativeTrophyGradeIcon(grade);
      return <span key={grade} title={alt} style={{ display: "inline-flex", alignItems: "center", gap: ".125rem" }}>
        <img src={src} alt={alt} width="16" height="16" />
        {number(counts[grade])}
      </span>;
    })}
  </div>;
}

export function DeckyQamProviderProfileCard({ kind, name, earned, total, games, trophyCounts, icon }: {
  readonly kind: LocalEmulatorProviderKind | "xbox-network" | "psn" | "gog";
  readonly name: string | undefined;
  readonly earned?: number | undefined;
  readonly total?: number | undefined;
  readonly games?: number | undefined;
  readonly trophyCounts?: LocalEmulatorTrophyCounts | undefined;
  readonly icon?: ReactNode;
}): JSX.Element {
  const isXenia = kind === "xenia";
  const gamerscore = isXenia || kind === "xbox-network";
  const progress = earned !== undefined && total !== undefined ? { fraction: total > 0 ? earned / total : 0, incomplete: earned < total } : undefined;
  const percentage = progress === undefined ? undefined : formatNativeSteamPercent(progress.incomplete ? Math.min(progress.fraction, .999) : progress.fraction);
  return <section data-ac-xenia-gamerscore={isXenia || undefined} data-ac-emulator-profile-card={kind}
    aria-label={t(gamerscore ? "xeniaProviderTotalGamerscore" : kind === "gog" ? "achievements" : "localTrophyProviderTotal")}
    style={{
      display: "grid", gridTemplateColumns: "3.25rem minmax(0, 1fr)", gap: ".625rem", alignItems: "center",
      padding: ".75rem", borderRadius: ".875rem",
      border: "1px solid var(--ac-provider-line)",
      background: "var(--ac-provider-raised)",
    }}>
    <div style={{
      display: "grid", placeItems: "center", width: "3.25rem", height: "3.25rem",
      borderRadius: ".75rem", background: "var(--ac-provider-surface)",
    }}>
      {icon ?? (kind === "psn" || kind === "gog" ? null
        : <DeckyLocalEmulatorProviderIcon kind={kind === "xbox-network" ? "xenia" : kind} size={40} />)}
    </div>
    <div style={{ display: "grid", gap: ".3rem", minWidth: 0 }}>
      <strong title={name} dir="auto" style={{
        fontSize: ".875rem", whiteSpace: "nowrap", textOverflow: "ellipsis", overflow: "hidden",
      }}>{name ?? t("xeniaProviderProfile")}</strong>
      {earned !== undefined && <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: ".2rem .5rem" }}>
        <strong style={{ fontSize: "1.125rem", overflowWrap: "anywhere", fontVariantNumeric: "tabular-nums" }}>
          {number(earned)}{total !== undefined && ` / ${number(total)}`}{gamerscore && " G"}
        </strong>
        {percentage !== undefined && <span style={{ fontSize: ".8125rem", fontWeight: 700, color: "var(--ac-provider-success)" }}>{percentage}</span>}
      </div>}
      {progress !== undefined && <div aria-hidden="true" style={{
        height: ".25rem", background: "var(--ac-provider-ground)", borderRadius: "1rem", overflow: "hidden",
      }}>
        <div style={{ width: `${progress.fraction * 100}%`, height: "100%", background: "var(--ac-provider-success)" }} />
      </div>}
      {trophyCounts !== undefined && <TrophyGradeTotals counts={trophyCounts} />}
      {games !== undefined && <span style={{ fontSize: ".8125rem", color: "var(--ac-provider-ink-soft)" }}>
        {t("xeniaProviderGamesTracked")}: {number(games)}
      </span>}
    </div>
  </section>;
}

interface LocalEmulatorProviderOverviewProps {
  readonly state: ReturnType<typeof useDeckyLocalEmulatorProvider>;
  readonly onSettings: (restoreFocus: () => void) => void;
  readonly onBack: () => void;
  readonly onOpenAchievements?: (shortcutAppId: string, titleId: string, scrollTop: number) => boolean | Promise<boolean>;
  readonly restoreFocusTitleId?: string | undefined;
  readonly restoreFocusScrollTop?: number | undefined;
  readonly onFocusRestored?: (() => void) | undefined;
}

export function DeckyLocalEmulatorProviderOverview({
  kind, state, onSettings, onBack, onOpenAchievements, restoreFocusTitleId, restoreFocusScrollTop, onFocusRestored,
}: LocalEmulatorProviderOverviewProps & {
  readonly kind: LocalEmulatorProviderKind;
}): JSX.Element {
  const surface = useRef<HTMLDivElement>(null);
  const layoutRef = useDeckyResponsiveSurface("qam", surface);
  const settings = useRef<HTMLDivElement | null>(null);
  const firstGame = useRef<HTMLDivElement | null>(null);
  const restoreRow = useRef<HTMLDivElement | null>(null);
  const restoredTitleId = useRef<string>();
  const openingAchievements = useRef(false);
  const [openingTitleId, setOpeningTitleId] = useState<string>();
  const [navigationFailed, setNavigationFailed] = useState(false);
  const isQuickAccessVisible = useQuickAccessVisible();
  const theme = useDeckySettings().theme;
  const profile = state.result?.status === "ready" ? state.result : undefined;
  const hiddenTitles = new Set(state.hiddenGames.map(game => game.titleId));
  const games = profile?.games.filter(game => !hiddenTitles.has(game.titleId));
  const restoreGameReady = restoreFocusTitleId !== undefined && games?.some(game => game.titleId === restoreFocusTitleId) === true;
  const restoreSettings = restoreFocusTitleId !== undefined && !restoreGameReady
    && (!state.enabled || (state.result !== undefined && !state.loading));
  const profileName = profile?.profiles.find(candidate => candidate.id === profile.profileId)?.name;
  const status = profileStatus(kind, state.result);
  const allGamesHidden = profile !== undefined && profile.games.length > 0 && games?.length === 0;
  const gameRowsAreReadOnly = onOpenAchievements === undefined || !games?.some(game => game.shortcutAppId !== undefined);
  const hideLabel = t("xeniaProviderHideGame");
  const isXenia = kind === "xenia";
  const { label } = localEmulatorProviderPresentation[kind];
  const values = { provider: label };
  const trophies = { platinum: 0, gold: 0, silver: 0, bronze: 0 };
  let trophiesEarned = 0;
  let trophiesAvailable = 0;
  for (const game of games ?? []) {
    if ("trophyCounts" in game) {
      trophiesEarned += game.unlocked;
      trophiesAvailable += game.totalAchievements;
      for (const grade of trophyGrades) trophies[grade] += game.trophyCounts[grade];
    }
  }

  const hideGame = (event: GamepadEvent, titleId: string): void => {
    event.preventDefault();
    event.stopPropagation();
    if (event.detail.is_repeat) return;
    const row = event.currentTarget as HTMLElement;
    const target = row.nextElementSibling ?? row.previousElementSibling ?? settings.current;
    if (state.onHideGame(titleId)) requestDeckySteamGamepadFocusAfterMount(target as HTMLElement | null);
  };

  const openAchievements = async (shortcutAppId: string, titleId: string, target: HTMLElement | null): Promise<void> => {
    if (onOpenAchievements === undefined || openingAchievements.current) return;
    openingAchievements.current = true;
    setOpeningTitleId(titleId);
    setNavigationFailed(false);
    try {
      const scrollTop = target === null ? 0 : findDeckyScrollContainerAncestor(target)?.scrollTop ?? 0;
      if (!await onOpenAchievements(shortcutAppId, titleId, scrollTop)) setNavigationFailed(true);
    } catch {
      setNavigationFailed(true);
    } finally {
      openingAchievements.current = false;
      setOpeningTitleId(undefined);
    }
  };

  const finishRestore = (target: HTMLElement, restoringGame: boolean): void => {
    if (!isQuickAccessVisible || restoreFocusTitleId === undefined || restoredTitleId.current === restoreFocusTitleId) return;
    restoredTitleId.current = restoreFocusTitleId;
    if (restoringGame) {
      if (restoreFocusScrollTop === undefined) scrollDeckyFocusTargetIntoView(target);
      else restoreDeckyQamBrowseScrollAfterFocus(target, restoreFocusScrollTop);
    }
    onFocusRestored?.();
  };

  useLayoutEffect(() => registerCompactProviderCancelCallback(surface.current, onBack), [onBack]);
  useLayoutEffect(() => {
    if (restoreFocusTitleId === undefined) return requestDeckySteamGamepadFocusAfterMount(settings.current);
  }, []);
  useLayoutEffect(() => {
    if (restoreFocusTitleId === undefined) {
      restoredTitleId.current = undefined;
      return;
    }
    if (!isQuickAccessVisible || restoredTitleId.current === restoreFocusTitleId) return;
    const target = restoreGameReady ? restoreRow.current : restoreSettings ? settings.current : null;
    if (target?.matches(".gpfocus")) {
      finishRestore(target, restoreGameReady);
      return;
    }
    if (target !== null) return requestDeckySteamGamepadFocusAfterMount(target, 12);
  }, [isQuickAccessVisible, restoreFocusTitleId, restoreFocusScrollTop, restoreGameReady, restoreSettings, onFocusRestored]);

  return <TopAlignedScrollViewport scrollKey={`${kind}-provider`}>
    <Focusable ref={layoutRef} tabIndex={-1} flow-children="column" onCancel={onBack} data-ac-qam-browse
      data-ac-qam-local-emulator-provider={kind} data-ac-qam-xenia-provider={isXenia || undefined} {...{ focusable: false }}
      style={getDeckyQamProviderPalette(theme === "ac-steam-decky" ? "ac-blue" : theme)}>
      <DeckyQamBrowseStyles />
      <DeckyQamBrowseHeader eyebrow={label} title={t(isXenia ? "xeniaProviderTotalGamerscore" : "localTrophyProviderTotal")}>
        <DeckyQamBrowseButton preferredFocus={restoreFocusTitleId === undefined || restoreSettings} aria-label={t("qamSettings")}
          elementRef={element => { settings.current = element; }}
          onGamepadFocus={event => { if (restoreSettings) finishRestore(event.currentTarget as HTMLElement, false); }}
          onOKActionDescription={t("qamSettings")} onGamepadDirection={event => {
            if (event.detail.button === GamepadButton.DIR_DOWN) moveDeckyQamHomeFocus(event, firstGame.current);
          }}
          onSelect={() => onSettings(() => requestDeckySteamGamepadFocusAfterMount(settings.current))}>
          <DeckyQamDesignIcon name="settings" />
        </DeckyQamBrowseButton>
      </DeckyQamBrowseHeader>
      {(state.saveFailed || navigationFailed) && <DeckyQamStateCard inline kind="error" title={t("qamOperationFailed")} />}
      {games !== undefined ? <>
        <DeckyQamProviderProfileCard kind={kind} name={profileName} games={games.length}
          {...(isXenia ? getXeniaProviderGamerscore(games.filter(game => "earned" in game))
            : { earned: trophiesEarned, total: trophiesAvailable, trophyCounts: trophies })} />
        {games.length === 0 ? <DeckyQamStateCard kind="empty"
          title={t(allGamesHidden ? "xeniaProviderAllGamesHidden" : isXenia ? "xeniaProviderNoGames" : "localTrophyProviderNoGames")}
          description={allGamesHidden ? t(isXenia ? "xeniaProviderRestoreGamesHelp" : "localTrophyProviderRestoreGamesHelp", values) : undefined} /> :
          <Focusable tabIndex={-1} flow-children="column" role={gameRowsAreReadOnly ? "list" : undefined} data-ac-qam-browse-rows {...{ focusable: false }}>
            {games.map((game, index) => {
              const { shortcutAppId } = game;
              const isRestoreRow = game.titleId === restoreFocusTitleId;
              const activate = shortcutAppId !== undefined && onOpenAchievements !== undefined
                ? (event?: { currentTarget: EventTarget | null }) => {
                    void openAchievements(shortcutAppId, game.titleId, (event?.currentTarget ?? null) as HTMLElement | null);
                  }
                : undefined;
              return <Focusable key={game.titleId} tabIndex={0} role={activate ? "button" : gameRowsAreReadOnly ? "listitem" : undefined} noFocusRing
                preferredFocus={isRestoreRow}
                ref={index === 0 || isRestoreRow ? element => {
                  if (index === 0) firstGame.current = element;
                  if (isRestoreRow) restoreRow.current = element;
                } : undefined}
                {...{ focusable: true }}
                {...(activate === undefined ? { actionDescriptionMap: noSelectAction } : {
                  onOKActionDescription: t("myAchievements"), onActivate: activate, onClick: activate,
                  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    event.stopPropagation();
                    if (!event.repeat) activate(event);
                  },
                })}
                onSecondaryActionDescription={hideLabel} onSecondaryButton={event => hideGame(event, game.titleId)}
                style={{ cursor: activate === undefined ? "default" : "pointer", alignItems: "center" }}
                data-ac-qam-browse-row onGamepadDirection={moveDeckyQamBrowseRowFocus}
                onGamepadFocus={event => {
                  const target = event.currentTarget as HTMLElement;
                  if (isRestoreRow && restoredTitleId.current !== restoreFocusTitleId) finishRestore(target, true);
                  else scrollDeckyFocusTargetIntoView(target);
                }}>
                <DeckyQamBrowseArtwork src={game.iconUrl} />
                <div data-ac-qam-browse-copy>
                  <strong style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{game.title}</strong>
                  {"earned" in game && <span>{number(game.earned)} / {number(game.total)} G</span>}
                  {openingTitleId === game.titleId
                    ? <DeckyQamInlineSync title={t("qamStateLoadingAchievements")} />
                    : <span>{t(isXenia ? "xeniaProviderGameAchievements" : "localTrophyProviderGameTrophies",
                      { unlocked: number(game.unlocked), total: number(game.totalAchievements) })}</span>}
                </div>
              </Focusable>;
            })}
          </Focusable>}
      </> : state.loading || state.result === undefined ? <DeckyQamLoadingMark title={t(isXenia ? "xeniaProviderScanning" : "localTrophyProviderScanning", values)} />
        : status && <DeckyQamStateCard kind={state.result.status === "unavailable" ? "error" : "empty"} title={status} />}
    </Focusable>
  </TopAlignedScrollViewport>;
}

export function DeckyXeniaProviderOverview(props: LocalEmulatorProviderOverviewProps): JSX.Element {
  return <DeckyLocalEmulatorProviderOverview kind="xenia" {...props} />;
}
