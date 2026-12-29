import type { GamePageAchievementBadgeSize } from "@core/settings";
import type { DeckyGamePageAchievementBadgeVariant } from "./decky-game-page-achievement-badge-presentation";

export const MINIMAL_GAME_PAGE_BADGE_DIMENSIONS = {
  small: { width: 188, height: 44, font: 13, providerIcon: 18, statusIcon: 20, gap: 7, padding: 10 },
  medium: { width: 208, height: 48, font: 14, providerIcon: 20, statusIcon: 22, gap: 8, padding: 11 },
  large: { width: 228, height: 52, font: 15, providerIcon: 23, statusIcon: 25, gap: 9, padding: 12 },
} as const;

export type MinimalGamePageBadgeDimensions =
  (typeof MINIMAL_GAME_PAGE_BADGE_DIMENSIONS)[GamePageAchievementBadgeSize];

export type MinimalGamePageBadgeStatusIcon = "crown-laurel" | "flag" | undefined;

export function resolveMinimalGamePageBadgeStatusIcon(
  variant: DeckyGamePageAchievementBadgeVariant,
): MinimalGamePageBadgeStatusIcon {
  if (variant === "mastered" || variant === "perfected") return "crown-laurel";
  if (variant === "beaten") return "flag";
  return undefined;
}
