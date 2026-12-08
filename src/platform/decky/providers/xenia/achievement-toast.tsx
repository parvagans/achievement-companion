import type { ToastNotification } from "@decky/api";
import { captureXeniaAchievementClip } from "../../decky-achievement-clips";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { nativeSteamText as t } from "../../native-localization";

import type { EmulatorToastMode } from "@core/settings";
import {
  isUInt32, selectFullSetUnlock, startEmulatorAchievementToasts,
  trackEmulatorUnlocks, type EmulatorUnlock,
} from "../emulator-achievement-toast";
import { showEmulatorConsoleToast } from "../emulator-toast-styles";

interface XeniaUnlock extends EmulatorUnlock {
  readonly id: number;
  readonly gamerscore: number;
}

export const trackXeniaUnlocks = trackEmulatorUnlocks<XeniaUnlock>;

function isUnlock(row: EmulatorUnlock): row is XeniaUnlock {
  return isUInt32(row.id) && isUInt32((row as Partial<XeniaUnlock>).gamerscore);
}

export function previewXeniaAchievementToast(): Promise<ToastNotification | undefined> {
  return showEmulatorConsoleToast("xenia", { title: t("emulatorToastSampleAchievement"), gamerscore: 20 },
    () => true, "ac", t("emulatorToastPreviewHeading"));
}

export function startXeniaAchievementToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: EmulatorToastMode = "ac", gameTitle?: () => string,
): () => void {
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "xenia", readRow: isUnlock,
    load: (viewer, launch) => callDeckyBackendMethod("get_xenia_achievement_toast_progress", {
      appid: String(appId), steamId64: viewer, launch,
    }),
    selectCompletion: selectFullSetUnlock,
    ...(mode === "off" ? {} : {
      show: (unlock: XeniaUnlock, isCurrent: () => boolean, completed: boolean) =>
        showEmulatorConsoleToast("xenia", { ...unlock, completed }, isCurrent, mode),
    }),
    ...(gameTitle === undefined ? {} : {
      onUnlock: (unlock: XeniaUnlock, viewer: string, completed: boolean, observedAt: number) => captureXeniaAchievementClip(viewer, {
        appId, achievementId: unlock.id, title: unlock.title, game: gameTitle(), gamerscore: unlock.gamerscore,
        unlockedAt: unlock.unlockedAt ? unlock.unlockedAt * 1_000 : observedAt, observedAt, completed, replayToast: mode === "ac",
      }),
    }),
  });
}
