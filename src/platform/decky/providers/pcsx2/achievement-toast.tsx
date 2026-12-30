import { readDeckyProviderConfigs } from "../provider-config-store";
import { globalPercentage } from "../../decky-native-steam-achievement-conversion";
import type { EmulatorToastMode } from "@core/settings";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import type { NativeRetroAchievementsProjection } from "../../decky-native-retroachievements-projection";
import { nativeSteamText as t } from "../../native-localization";
import {
  startEmulatorAchievementToasts, type EmulatorUnlock,
} from "../emulator-achievement-toast";
import { showEmulatorConsoleToast } from "../emulator-toast-styles";
import { trackPcsx2Completion, type Pcsx2Unlock } from "./achievement-completion";

function isPcsx2Unlock(unlock: EmulatorUnlock): unlock is Pcsx2Unlock {
  const { id, achievementId, gameId, mode } = unlock as Partial<Pcsx2Unlock>;
  return typeof achievementId === "string" && /^\d{1,10}$/u.test(achievementId)
    && typeof gameId === "string" && /^\d{1,10}$/u.test(gameId)
    && (mode === "hardcore" || mode === "softcore") && id === `${gameId}:${achievementId}:${mode}`;
}

export function previewPcsx2AchievementToast() {
  return showEmulatorConsoleToast("pcsx2", { title: t("emulatorToastSampleAchievement"), points: 10, raMode: "hardcore" },
    () => true, "ac", t("emulatorToastPreviewHeading"));
}

export function startPcsx2AchievementToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: Exclude<EmulatorToastMode, "off">, readProjection: () => NativeRetroAchievementsProjection | undefined,
): () => void {
  const trackCompletion = trackPcsx2Completion();
  const observed = new Set<string>();
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "pcsx2", readRow: isPcsx2Unlock,
    async load(viewer, launch) {
      const result = await callDeckyBackendMethod<{ status?: string; achievements?: Pcsx2Unlock[] }>(
        "get_pcsx2_achievement_toast_progress", { appid: String(appId), steamId64: viewer, launch },
      );
      if (result?.status !== "ready" || !Array.isArray(result.achievements)) return result;
      const game = readProjection();
      if (game === undefined) return { status: "unavailable" };
      return { ...result, achievements: result.achievements.filter(row => row?.gameId === game.raGameId) };
    },
    selectCompletion: (snapshot, fresh, viewer) => trackCompletion(`${viewer}:${snapshot.source}`, readProjection(), fresh),
    milestoneDetails(unlock, viewer) {
      const game = readProjection();
      if (game?.raGameId !== unlock.gameId) return;
      const achievement = game.achievements.find(row => row.achievementId === unlock.achievementId);
      if (!achievement || achievement.gameId !== unlock.gameId || achievement.providerId !== "retroachievements") return;
      const key = viewer + ":" + unlock.gameId;
      const firstInSession = !observed.has(key);
      observed.add(key);
      return {
        id: unlock.achievementId,
        history: { release: game.raGameId, mode: unlock.mode, points: achievement.points,
          account: readDeckyProviderConfigs().retroAchievements?.username.toLowerCase(), total: game.achievements.length },
        first: firstInSession && game.detailSnapshot?.reportedAchievementCount === game.achievements.length
          && !game.achievements.some(row => row.isUnlocked && row !== achievement),
        rate: achievement && globalPercentage(achievement, unlock.mode, game.totalPlayers),
      };
    },
    show(unlock, isCurrent, completed) {
      const game = readProjection();
      if (game?.raGameId !== unlock.gameId) return Promise.resolve(undefined);
      const achievement = game.achievements.find(row => row.achievementId === unlock.achievementId);
      const badge = achievement?.badgeImageUrl;
      const art = badge !== undefined && /^https:\/\/(?:i|media)\.retroachievements\.org\/Badge\/[A-Za-z0-9_-]+\.png$/iu.test(badge)
        ? badge : undefined;
      return showEmulatorConsoleToast("pcsx2", {
        milestone: unlock.milestone, title: achievement?.title || unlock.title, art, points: achievement?.points,
        globalRate: achievement && globalPercentage(achievement, unlock.mode, game.totalPlayers),
        raMode: completed && game.mode === "both" ? undefined : unlock.mode, completed,
      }, isCurrent, mode);
    },
  });
}
