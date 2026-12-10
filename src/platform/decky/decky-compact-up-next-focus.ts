import type { DeckyCompactUpNextControl } from "./decky-compact-up-next-card";

/** Resolve a vanished control/game to the surviving list action without resetting other sections. */
export function shouldRestoreCompactUpNextToAchievements(
  saved: { readonly kind: string; readonly gameId?: string; readonly control?: DeckyCompactUpNextControl },
  gameId: string,
  unavailableControls: readonly DeckyCompactUpNextControl[],
): boolean {
  return saved.kind === "up-next" && (saved.gameId !== gameId
    || saved.control !== undefined && unavailableControls.includes(saved.control));
}
