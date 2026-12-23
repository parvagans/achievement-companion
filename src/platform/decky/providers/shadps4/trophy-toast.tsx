import type { EmulatorToastMode } from "@core/settings";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { nativeSteamText as t } from "../../native-localization";
import {
  isEmulatorTrophyUnlock,
  selectTrophyCollectionCompletion, startEmulatorAchievementToasts,
} from "../emulator-achievement-toast";
import { showEmulatorConsoleToast } from "../emulator-toast-styles";

export function previewShadPs4TrophyToast() {
  return showEmulatorConsoleToast("shadps4", { title: t("emulatorToastSampleTrophy"), grade: "silver", globalRate: 6.4 },
    () => true, "ac", t("emulatorToastPreviewHeading"));
}

export function startShadPs4TrophyToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: Exclude<EmulatorToastMode, "off">,
): () => void {
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "shadps4", readRow: isEmulatorTrophyUnlock,
    load: (viewer, _launch, revision) => callDeckyBackendMethod("get_shadps4_achievement_toast_progress", {
      appid: String(appId), steamId64: viewer, revision: revision ?? "",
    }),
    selectCompletion: selectTrophyCollectionCompletion,
    show: (unlock, isCurrent, completed) => showEmulatorConsoleToast("shadps4", { ...unlock, art: unlock.iconUrl, completed }, isCurrent, mode),
  });
}
