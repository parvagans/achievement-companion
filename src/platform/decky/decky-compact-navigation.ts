import { useSyncExternalStore } from "react";
import type { ProviderId } from "@core/domain";
import type { SteamGamesFilter } from "./decky-steam-games-data";
import type { LocalEmulatorProviderKind } from "../../providers/local-emulators/profile";
import type { XboxNetworkProfileReturn } from "./providers/xbox-network/profile";
import type { PsnProfileReturn } from "./providers/playstation/profile";
import type { GogProfileReturn } from "./providers/gog/profile";

/**
 * Active-plugin-session navigation for Decky's compact/QAM surface. It deliberately
 * stores destinations only. Loading and transient UI remain component-local;
 * achievement list focus/scroll checkpoints live in their separate keyed page
 * state store. A recreated compact React tree reads this destination store
 * rather than falling back to the provider chooser. Closing the active plugin
 * (not merely hiding QAM) ends the session and restores the provider chooser.
 */
export interface DeckyCompactProviderDashboardDestination {
  readonly kind: "provider-dashboard";
  readonly providerId: ProviderId;
}

export interface DeckyCompactAllGamesDestination {
  readonly kind: "all-games";
  readonly providerId: "steam" | "retroachievements";
  readonly initialFilter?: SteamGamesFilter;
  readonly initialPlatform?: string;
}

export type DeckyCompactAchievementParent = "provider-dashboard" | "game" | "achievement-list" | "achievement-history";

export interface DeckyCompactHistoryDestination {
  readonly kind: "achievement-history";
  readonly providerId: ProviderId;
}

export interface DeckyCompactAchievementReturnDestination {
  readonly achievementId: string;
  readonly parent: DeckyCompactAchievementParent;
  readonly achievementListParent?: "game" | "provider-dashboard";
  readonly fromAllGames?: true;
  readonly returnToParentGame?: DeckyCompactGameDestination;
}

export interface DeckyCompactGameDestination {
  readonly kind: "game";
  readonly providerId: ProviderId;
  readonly gameId: string;
  /** Presentation metadata from the selected row; it is not a second state owner. */
  readonly gameTitle: string;
  readonly fromAllGames?: true;
  readonly returnToParentGame?: DeckyCompactGameDestination;
  /** Preserve the originating achievement detail when its game context is opened. */
  readonly returnToAchievement?: DeckyCompactAchievementReturnDestination;
  /** Preserve the originating achievement list when View Game is used from a modal. */
  readonly returnToAchievementList?: {
    readonly parent: "game" | "provider-dashboard";
    readonly fromAllGames?: true;
    readonly returnToParentGame?: DeckyCompactGameDestination;
  };
}

export interface DeckyCompactAchievementListDestination {
  readonly kind: "achievement-list";
  readonly providerId: ProviderId;
  readonly gameId: string;
  /** Presentation metadata from the selected game; it is not a second data owner. */
  readonly gameTitle: string;
  readonly parent: "game" | "provider-dashboard";
  readonly fromAllGames?: true;
  readonly returnToParentGame?: DeckyCompactGameDestination;
}

export interface DeckyCompactAchievementDestination {
  readonly kind: "achievement";
  readonly providerId: ProviderId;
  readonly gameId: string;
  readonly achievementId: string;
  readonly gameTitle: string;
  readonly parent: DeckyCompactAchievementParent;
  readonly achievementListParent?: "game" | "provider-dashboard";
  readonly fromAllGames?: true;
  readonly returnToParentGame?: DeckyCompactGameDestination;
}

export interface DeckyCompactSettingsDestination {
  readonly kind: "settings";
  readonly providerId: ProviderId;
}

export type DeckyNativeProviderMenuDestination = {
  readonly kind: "provider-menu";
  readonly page: "hub";
  readonly returnFocus?: "plugin-settings";
};

export type DeckyCompactNavigationDestination =
  | { readonly kind: "provider-chooser"; readonly returnToProvider?: ProviderId }
  | { readonly kind: "ac-cloud"; readonly section?: "weekly" | "leaderboard" }
  | { readonly kind: "psn-profile"; readonly returnToGame?: PsnProfileReturn }
  | { readonly kind: "gog-profile"; readonly returnToGame?: GogProfileReturn }
  | {
      readonly kind: "xbox-network-profile";
      readonly returnToGame?: XboxNetworkProfileReturn;
    }
  | {
      readonly kind: "local-emulator-provider";
      readonly provider: LocalEmulatorProviderKind;
      readonly returnToGame?: { readonly titleId: string; readonly scrollTop: number };
    }
  | DeckyNativeProviderMenuDestination
  | DeckyCompactProviderDashboardDestination
  | DeckyCompactAllGamesDestination
  | DeckyCompactHistoryDestination
  | DeckyCompactGameDestination
  | DeckyCompactAchievementListDestination
  | DeckyCompactAchievementDestination
  | DeckyCompactSettingsDestination;

export function buildDeckyCompactAchievementModalGameDestination(
  origin: DeckyCompactNavigationDestination,
  target: {
    readonly providerId: ProviderId;
    readonly gameId: string;
    readonly gameTitle: string;
  },
): DeckyCompactGameDestination {
  const returnToAchievementList = origin.kind === "achievement-list"
    && origin.providerId === target.providerId
    && origin.gameId === target.gameId
    ? { parent: origin.parent, ...(origin.fromAllGames ? { fromAllGames: true as const } : {}),
      ...(origin.returnToParentGame ? { returnToParentGame: origin.returnToParentGame } : {}) }
    : undefined;
  return {
    kind: "game",
    ...target,
    ...(returnToAchievementList !== undefined ? { returnToAchievementList } : {}),
  };
}

const providerChooser: DeckyCompactNavigationDestination = { kind: "provider-chooser" };
let compactNavigation: DeckyCompactNavigationDestination = providerChooser;
const compactNavigationListeners = new Set<() => void>();

function notifyCompactNavigationListeners(): void {
  for (const listener of compactNavigationListeners) {
    listener();
  }
}

export function readDeckyCompactNavigation(): DeckyCompactNavigationDestination {
  return compactNavigation;
}

/** Observe an owned handoff without introducing another route/history store. */
export function subscribeDeckyCompactNavigation(listener: () => void): () => void {
  compactNavigationListeners.add(listener);
  return () => { compactNavigationListeners.delete(listener); };
}

export function setDeckyCompactNavigation(
  nextDestination: DeckyCompactNavigationDestination,
): void {
  compactNavigation = nextDestination;
  notifyCompactNavigationListeners();
}

export function resetDeckyCompactNavigation(): void {
  setDeckyCompactNavigation(providerChooser);
}

/** The compact store owns one destination, not a second history stack. */
export function getDeckyCompactParentDestination(
  destination: DeckyCompactNavigationDestination,
): DeckyCompactNavigationDestination | undefined {
  switch (destination.kind) {
    case "provider-chooser":
      return undefined;
    case "provider-dashboard":
      return { kind: "provider-chooser", returnToProvider: destination.providerId };
    case "provider-menu":
    case "ac-cloud":
    case "xbox-network-profile":
    case "gog-profile":
    case "psn-profile":
    case "local-emulator-provider":
      return providerChooser;
    case "settings":
    case "all-games":
    case "achievement-history":
      return { kind: "provider-dashboard", providerId: destination.providerId };
    case "game":
      if (destination.returnToParentGame !== undefined) return destination.returnToParentGame;
      if (destination.returnToAchievement !== undefined) {
        return {
          kind: "achievement",
          providerId: destination.providerId,
          gameId: destination.gameId,
          gameTitle: destination.gameTitle,
          achievementId: destination.returnToAchievement.achievementId,
          parent: destination.returnToAchievement.parent,
          ...(destination.returnToAchievement.achievementListParent !== undefined
            ? { achievementListParent: destination.returnToAchievement.achievementListParent }
            : {}),
          ...(destination.returnToAchievement.fromAllGames ? { fromAllGames: true } : {}),
          ...(destination.returnToAchievement.returnToParentGame ? { returnToParentGame: destination.returnToAchievement.returnToParentGame } : {}),
        };
      }
      if (destination.returnToAchievementList !== undefined) {
        return {
          kind: "achievement-list",
          providerId: destination.providerId,
          gameId: destination.gameId,
          gameTitle: destination.gameTitle,
          parent: destination.returnToAchievementList.parent,
          ...(destination.returnToAchievementList.fromAllGames ? { fromAllGames: true } : {}),
          ...(destination.returnToAchievementList.returnToParentGame ? { returnToParentGame: destination.returnToAchievementList.returnToParentGame } : {}),
        };
      }
      if (destination.fromAllGames && (destination.providerId === "steam" || destination.providerId === "retroachievements")) {
        return { kind: "all-games", providerId: destination.providerId };
      }
      return { kind: "provider-dashboard", providerId: destination.providerId };
    case "achievement-list":
      return destination.parent === "provider-dashboard"
        ? { kind: "provider-dashboard", providerId: destination.providerId }
        : {
          kind: "game",
          providerId: destination.providerId,
          gameId: destination.gameId,
          gameTitle: destination.gameTitle,
          ...(destination.fromAllGames ? { fromAllGames: true } : {}),
          ...(destination.returnToParentGame ? { returnToParentGame: destination.returnToParentGame } : {}),
        };
    case "achievement":
      if (destination.parent === "provider-dashboard") {
        return { kind: "provider-dashboard", providerId: destination.providerId };
      }
      if (destination.parent === "achievement-list") {
        return {
          kind: "achievement-list",
          providerId: destination.providerId,
          gameId: destination.gameId,
          gameTitle: destination.gameTitle,
          parent: destination.achievementListParent ?? "game",
          ...(destination.fromAllGames ? { fromAllGames: true } : {}),
          ...(destination.returnToParentGame ? { returnToParentGame: destination.returnToParentGame } : {}),
        };
      }
      if (destination.parent === "achievement-history") {
        return { kind: "achievement-history", providerId: destination.providerId };
      }
      return {
        kind: "game",
        providerId: destination.providerId,
        gameId: destination.gameId,
        gameTitle: destination.gameTitle,
        ...(destination.fromAllGames ? { fromAllGames: true } : {}),
        ...(destination.returnToParentGame ? { returnToParentGame: destination.returnToParentGame } : {}),
      };
  }
}

/** Ignore callbacks retained by a destination that has already been left. */
export function returnFromDeckyCompactDestination(
  destination: DeckyCompactNavigationDestination,
): void {
  if (compactNavigation !== destination) {
    return;
  }
  const parent = getDeckyCompactParentDestination(destination);
  if (parent !== undefined) {
    setDeckyCompactNavigation(parent);
  }
}

export function shouldRequestDeckyCompactDashboardFocusRestore(
  previous: DeckyCompactNavigationDestination,
  current: DeckyCompactNavigationDestination,
): boolean {
  return current.kind === "provider-dashboard"
    && (previous.kind === "all-games" || previous.kind === "game" || previous.kind === "achievement-history"
      || (previous.kind === "achievement-list" || previous.kind === "achievement") && previous.parent === "provider-dashboard")
    && previous.providerId === current.providerId;
}

export function shouldRequestDeckyCompactGameFocusRestore(
  previous: DeckyCompactNavigationDestination,
  current: DeckyCompactNavigationDestination,
): boolean {
  return (previous.kind === "achievement-list" || previous.kind === "achievement")
    && previous.parent === "game"
    && current.kind === "game"
    && previous.providerId === current.providerId
    && previous.gameId === current.gameId;
}

export function useDeckyCompactNavigation(): DeckyCompactNavigationDestination {
  return useSyncExternalStore(
    (listener) => {
      compactNavigationListeners.add(listener);
      return () => compactNavigationListeners.delete(listener);
    },
    readDeckyCompactNavigation,
    readDeckyCompactNavigation,
  );
}

/** Test-only lifecycle reset; production dismount should use resetDeckyCompactNavigation. */
export function resetDeckyCompactNavigationForTests(): void {
  compactNavigation = providerChooser;
  compactNavigationListeners.clear();
}
