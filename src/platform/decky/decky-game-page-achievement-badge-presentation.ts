import { almostLeft } from "./ac-completion-progress";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import type { GamePageAchievementSummary } from "./decky-game-page-achievement-summary";

export type DeckyGamePageAchievementBadgeVariant =
  | "perfected"
  | "beaten"
  | "mastered"
  | "in-progress"
  | "loading";

export type DeckyGamePageAchievementBadgeProvider = "steam" | "retroachievements" | "rpcs3" | "xenia" | "shadps4" | "ps3" | "ps4" | "ps5" | "psn" | "gog" | "xbox-network";

export interface DeckyGamePageAchievementBadgePresentation {
  readonly ariaLabel: string;
  readonly provider?: DeckyGamePageAchievementBadgeProvider;
  readonly variant: DeckyGamePageAchievementBadgeVariant;
  readonly statusLabel: string;
  readonly almost?: boolean;
  readonly countLabel: string;
  readonly progress: number;
}

export function almostBadge(earned: number, total: number, locale = readNativeSteamLocale()) {
  const count = almostLeft(earned, total);
  if (!count) return undefined;
  const text = t("almostLeft", { count }, locale);
  return { text, label: text.toLocaleUpperCase(locale) };
}

function clampProgress(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function resolveDeckyGamePageAchievementBadgePresentation(
  summary: GamePageAchievementSummary | undefined,
): DeckyGamePageAchievementBadgePresentation | undefined {
  if (summary === undefined || summary.status === "loading") {
    return {
      ariaLabel: t("badgeWaitAccessible"),
      ...(summary?.provider !== undefined ? { provider: summary.provider } : {}),
      variant: "loading",
      statusLabel: t("badgeWait"),
      countLabel: "-- / --",
      progress: 0.18,
    };
  }

  if (summary.status !== "ready") {
    return undefined;
  }

  if (summary.provider === "retroachievements" && summary.completionStatus === undefined) {
    return {
      ariaLabel: t("badgeWaitAccessible"),
      provider: "retroachievements",
      variant: "loading",
      statusLabel: t("badgeWait"),
      countLabel: "-- / --",
      progress: 0.18,
    };
  }

  const provider = summary.provider;
  const progress = summary.total > 0 ? clampProgress(summary.earned / summary.total) : 0;
  const countLabel = `${String(summary.earned)} / ${String(summary.total)}`;

  if (provider === "steam" && summary.total > 0 && summary.earned >= summary.total) {
    return {
      ariaLabel: t("badgeAccessible", { id: summary.appId, status: t("perfected"), count: countLabel }),
      provider,
      variant: "perfected",
      statusLabel: t("badgePerfected"),
      countLabel,
      progress: 1,
    };
  }

  if (provider === "retroachievements" && summary.completionStatus === "mastered") {
    return {
      ariaLabel: t("badgeAccessible", { id: summary.appId, status: t("mastered"), count: countLabel }),
      provider,
      variant: "mastered",
      statusLabel: t("badgeMastered"),
      countLabel,
      progress: 1,
    };
  }

  if (provider === "retroachievements" && summary.completionStatus === "beaten") {
    return {
      ariaLabel: t("badgeAccessible", { id: summary.appId, status: t("beaten"), count: countLabel }),
      provider,
      variant: "beaten",
      statusLabel: t("badgeBeaten"),
      countLabel,
      progress,
    };
  }

  const left = almostBadge(summary.earned, summary.total);
  return {
    ariaLabel: t("badgeAccessible", { id: summary.appId, status: left?.text ?? t("inProgress"), count: countLabel }),
    provider,
    variant: "in-progress",
    statusLabel: left?.label ?? t("badgeProgress"),
    ...(left && { almost: true }),
    countLabel,
    progress,
  };
}
