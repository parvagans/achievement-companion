import type { GameDetailSnapshot, NormalizedAchievement } from "@core/domain";
import type { RetroAchievementsAchievementMode } from "@core/settings";
import { buildAchievementStatus, formatCount, getAchievementDescriptionText, getMetricValue, parseMetricNumber } from "./decky-achievement-detail-helpers";
import { projectRetroAchievementsAchievements } from "./decky-retroachievements-achievement-data";
import { getSteamHuntersAchievementEnrichment, getSteamHuntersGameEnrichment } from "../../providers/steamhunters";
import { formatSteamHuntersPercentage, formatSteamHuntersPlayersUnlocked } from "./decky-steam-hunters-presentation";
import { formatNativeSteamDate, formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale, type NativeSteamMessage } from "./native-localization";
export interface DeckyAchievementModalMetric {
  readonly label: string;
  readonly value: string;
  readonly tone?: "positive" | "hardcore" | "softcore" | "muted" | "warning" | "danger";
  readonly icon?: "date" | "time" | "steam-hunters" | "community" | "players";
  readonly valueTone?: "points" | "retro-points";
  readonly progress?: { readonly percent: number; readonly hardcorePercent?: number };
}

export interface DeckyAchievementModalModel {
  readonly gameTitle: string;
  readonly title: string;
  readonly description: string;
  readonly artworkUrl?: string;
  readonly isUnlocked: boolean;
  readonly isSteamProvider: boolean;
  readonly status: string;
  readonly unlockHeading?: string;
  readonly metadata: readonly DeckyAchievementModalMetric[];
  readonly yourUnlockMetrics: readonly DeckyAchievementModalMetric[];
  readonly communityTitle: string;
  readonly communityMetrics: readonly DeckyAchievementModalMetric[];
}

function addMetric(metrics: DeckyAchievementModalMetric[], label: string, value: string | number | undefined, tone?: DeckyAchievementModalMetric["tone"]): void {
  if (value !== undefined && value !== "") {
    metrics.push({ label, value: typeof value === "number" ? formatCount(value) : value, ...(tone !== undefined ? { tone } : {}) });
  }
}

function validCount(value: number | undefined): number | undefined {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function countMetric(achievement: NormalizedAchievement, key: string): number | undefined {
  return validCount(parseMetricNumber(achievement.metrics, key));
}

function validPercentage(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value >= 0 && value <= 100 ? value : undefined;
}

function meaningfulGroupName(name: string | undefined, gameTitle: string): string | undefined {
  const trimmed = name?.trim();
  const normalized = trimmed?.toLocaleLowerCase().replace(/[\s_-]+/gu, " ");
  if (!trimmed || normalized === "base game" || normalized === "basegame" || normalized === "base"
    || normalized === gameTitle.trim().toLocaleLowerCase().replace(/[\s_-]+/gu, " ")) return undefined;
  return trimmed;
}

/** A provider-sourced view model shared by QAM and saved-link openings. */
export function buildDeckyAchievementModalModel(
  snapshot: GameDetailSnapshot,
  achievementId: string,
  mode: RetroAchievementsAchievementMode,
  fallbackDescription?: string,
): DeckyAchievementModalModel | undefined {
  return buildAchievementDetailModel(snapshot, achievementId, mode, "modal", fallbackDescription);
}

export function buildDeckyQamAchievementModel(
  snapshot: GameDetailSnapshot,
  achievementId: string,
  mode: RetroAchievementsAchievementMode,
): DeckyAchievementModalModel | undefined {
  return buildAchievementDetailModel(snapshot, achievementId, mode, "qam");
}

function buildAchievementDetailModel(
  snapshot: GameDetailSnapshot,
  achievementId: string,
  mode: RetroAchievementsAchievementMode,
  surface: "modal" | "qam",
  fallbackDescription?: string,
): DeckyAchievementModalModel | undefined {
  const qam = surface === "qam";
  const locale = qam ? readNativeSteamLocale() : "en";
  const message = (key: NativeSteamMessage): string => t(key, undefined, locale);
  const count = (value: number): string => qam ? formatNativeSteamNumber(value, locale) : formatCount(value);
  const steamRate = (value: number): string => qam ? formatNativeSteamPercent(value / 100, locale) : formatSteamHuntersPercentage(value);
  const isSteamProvider = snapshot.game.providerId === "steam";
  const projectedAchievement = projectRetroAchievementsAchievements(snapshot, mode)
    .find((entry) => entry.achievementId === achievementId);
  if (projectedAchievement === undefined) return undefined;
  const selectedModeTimestamp = mode === "hardcore" ? projectedAchievement.hardcoreUnlockedAt
    : mode === "softcore" ? projectedAchievement.softcoreUnlockedAt : undefined;
  // A real timestamp for the selected mode is stronger evidence than the list's
  // highest-mode projection, which can hide a prior Softcore unlock.
  const achievement = !isSteamProvider && mode !== "both" && selectedModeTimestamp !== undefined
    ? { ...projectedAchievement, isUnlocked: true, unlockMode: mode, unlockedAt: selectedModeTimestamp }
    : projectedAchievement;

  const yourUnlockMetrics: DeckyAchievementModalMetric[] = [];
  const metadata: DeckyAchievementModalMetric[] = [];
  const status = buildAchievementStatus(achievement).value;
  let unlockHeading = message(achievement.isUnlocked ? "qamHomeUnlocked" : "qamGamesLocked");
  let unlockedAt = achievement.unlockedAt;
  if (!isSteamProvider) {
    // In Both, Hardcore takes precedence: RA also records its timestamp in the
    // Softcore field. That is one earned unlock, not two different modes.
    const earnedMode = achievement.unlockMode ?? (achievement.hardcoreUnlockedAt !== undefined ? "hardcore"
      : achievement.softcoreUnlockedAt !== undefined ? "softcore" : undefined);
    const displayedMode = achievement.isUnlocked ? earnedMode : mode === "both" ? undefined : mode;
    if (displayedMode !== undefined) unlockHeading += ` · ${message(displayedMode === "hardcore" ? "emulatorToastHardcore" : "emulatorToastSoftcore")}`;
    const source = snapshot.achievements.find((entry) => entry.achievementId === achievementId)!;
    const recordedDate = earnedMode === "hardcore" ? achievement.hardcoreUnlockedAt
      : earnedMode === "softcore" ? achievement.softcoreUnlockedAt : undefined;
    unlockedAt = recordedDate ?? achievement.unlockedAt ?? (source.unlockMode === earnedMode ? source.unlockedAt : undefined);
    if (achievement.classification !== undefined) {
      addMetric(metadata, message("type"), message(achievement.classification === "win-condition" ? "winCondition"
        : achievement.classification === "missable" ? "missable" : "progression"));
    }
    addMetric(metadata, message("author"), getMetricValue(achievement.metrics, "author"));
  }
  const unlockDate = unlockedAt === undefined ? undefined : new Date(unlockedAt);
  if (achievement.isUnlocked && unlockDate !== undefined && Number.isFinite(unlockDate.getTime())) {
    const value = qam ? formatNativeSteamDate(unlockDate, {
      year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }, locale) : unlockDate.toLocaleString();
    yourUnlockMetrics.push({ label: message("detailUnlockedOn"), value, icon: "date" });
  } else {
    addMetric(yourUnlockMetrics, qam ? message("detailYourUnlock") : "Your unlock",
      message(achievement.isUnlocked ? "detailDateNotRecorded" : "detailNotYetUnlocked"), "muted");
  }

  const communityMetrics: DeckyAchievementModalMetric[] = [];
  let communityTitle = "RetroAchievements";
  if (isSteamProvider) {
    const enrichment = getSteamHuntersGameEnrichment(snapshot);
    const hunter = getSteamHuntersAchievementEnrichment(snapshot, achievementId);
    if (hunter?.points !== undefined) communityMetrics.push({ label: message(qam ? "qamAchievementSteamHuntersPoints" : "points"), value: count(hunter.points), icon: "steam-hunters" });
    const qualifiedRate = validPercentage(hunter?.localPercentage);
    const qualifiedPlayers = validCount(enrichment?.app.playersQualifiedCount);
    if (qualifiedRate !== undefined) {
      communityMetrics.push({ label: message(qam ? "qualifiedUnlockRate" : "community"), value: steamRate(qualifiedRate), icon: "community" });
      if (qualifiedPlayers !== undefined && qualifiedPlayers > 0) {
        const value = qam ? `${count(Math.round(qualifiedPlayers * qualifiedRate / 100))} / ${count(qualifiedPlayers)}`
          : formatSteamHuntersPlayersUnlocked(qualifiedRate, qualifiedPlayers);
        communityMetrics.push({ label: message("playersUnlocked"), value, icon: "players" });
      }
    } else if (qam && qualifiedPlayers !== undefined && qualifiedPlayers > 0) {
      communityMetrics.push({ label: message("qamAchievementSteamHuntersPlayers"), value: count(qualifiedPlayers), icon: "players" });
    }
    const obtainability = hunter?.obtainability;
    const exceptionalObtainability = obtainability !== undefined && obtainability !== "unknown" && obtainability !== "obtainable";
    const hasHuntersMetrics = communityMetrics.length > 0 || exceptionalObtainability;
    const globalPercent = validPercentage(parseMetricNumber(achievement.metrics, "global-percent"))
      ?? (qam ? validPercentage(hunter?.steamPercentage) : undefined);
    // Keep Steam's global population explicitly separate from the qualified
    // SteamHunters population, even when their percentages happen to match.
    if (globalPercent !== undefined) communityMetrics.push({ label: qam ? message("steamUnlockRate") : "Steam global", value: steamRate(globalPercent), icon: "community" });
    if (exceptionalObtainability) {
      const restriction = obtainability === "unobtainable" ? "unobtainable" : obtainability === "conditionally-obtainable"
        ? "detailConditional" : "detailBrokenButObtainable";
      addMetric(communityMetrics, message("obtainability"), message(restriction), obtainability === "unobtainable" ? "danger" : "warning");
    }
    communityTitle = hasHuntersMetrics ? globalPercent !== undefined ? "SteamHunters · Steam" : "SteamHunters" : "Steam";
    const group = enrichment?.achievementGroupsBySteamAchievementId[achievementId];
    addMetric(metadata, message(group?.dlcAppName !== undefined ? "detailDlc" : "group"), meaningfulGroupName(group?.dlcAppName ?? group?.name, snapshot.game.title));
  } else {
    const totalUnlockCount = countMetric(achievement, "unlocked-count");
    const totalPlayers = validCount(parseMetricNumber(snapshot.game.metrics, "total-players", "Total Players"));
    if (achievement.points !== undefined) communityMetrics.push({ label: message("points"), value: count(achievement.points), valueTone: "points" });
    const retroPoints = getMetricValue(achievement.metrics, "true-ratio");
    if (retroPoints !== undefined) communityMetrics.push({ label: "RetroPoints", value: retroPoints, valueTone: "retro-points" });
    const hardcore = countMetric(achievement, "hardcore-unlocked-count");
    const softcoreOnly = countMetric(achievement, "softcore-unlocked-count");
    if (totalUnlockCount !== undefined) {
      const rate = totalPlayers !== undefined && totalPlayers > 0 ? validPercentage(totalUnlockCount / totalPlayers * 100) : undefined;
      if (rate !== undefined) {
        const value = qam ? new Intl.NumberFormat(locale, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(rate / 100) : `${rate.toFixed(2)}%`;
        communityMetrics.push({ label: message(qam ? "unlockRate" : "community"), value, icon: "community",
          progress: { percent: rate, ...(hardcore !== undefined && hardcore <= totalUnlockCount ? { hardcorePercent: hardcore / totalPlayers! * 100 } : {}) } });
      }
      communityMetrics.push({ label: message("playersUnlocked"), value: count(totalUnlockCount), icon: "players" });
    }
    if (hardcore !== undefined && (totalUnlockCount === undefined || hardcore <= totalUnlockCount)) communityMetrics.push({ label: message("hardcoreUnlocks"), value: count(hardcore), icon: "players", tone: "hardcore" });
    if (softcoreOnly !== undefined && (totalUnlockCount === undefined || softcoreOnly <= totalUnlockCount)) communityMetrics.push({ label: message("softcoreOnly"), value: count(softcoreOnly), icon: "players", tone: "softcore" });
  }

  return {
    gameTitle: snapshot.game.title,
    title: achievement.title,
    description: getAchievementDescriptionText(achievement.description ?? fallbackDescription),
    ...(achievement.badgeImageUrl !== undefined ? { artworkUrl: achievement.badgeImageUrl } : {}),
    isUnlocked: achievement.isUnlocked,
    isSteamProvider,
    status,
    unlockHeading,
    metadata,
    yourUnlockMetrics,
    communityTitle,
    communityMetrics,
  };
}

