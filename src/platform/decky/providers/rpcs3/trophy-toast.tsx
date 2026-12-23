import type { EmulatorToastMode } from "@core/settings";
import { callDeckyBackendMethod } from "../../decky-backend-bridge";
import { nativeSteamText as t } from "../../native-localization";
import {
  isEmulatorTrophyUnlock, selectTrophyCollectionCompletion, startEmulatorAchievementToasts,
} from "../emulator-achievement-toast";
import { showEmulatorConsoleToast } from "../emulator-toast-styles";

export function previewRpcs3TrophyToast() {
  return showEmulatorConsoleToast("rpcs3", { title: t("emulatorToastSampleTrophy"), grade: "silver", globalRate: 6.4 },
    () => true, "ac", t("emulatorToastPreviewHeading"));
}

export function startRpcs3TrophyToasts(
  appId: number, currentViewer: () => string | undefined, allowFirstSnapshot: boolean,
  mode: Exclude<EmulatorToastMode, "off">, opticalDisc: boolean,
): () => void {
  return startEmulatorAchievementToasts({
    appId, currentViewer, allowFirstSnapshot, providerId: "rpcs3", readRow: isEmulatorTrophyUnlock,
    load: (viewer, _launch, revision) => callDeckyBackendMethod("get_rpcs3_achievement_toast_progress", {
      appid: String(appId), steamId64: viewer, useSavedDiscMatch: opticalDisc, revision: revision ?? "",
    }),
    selectCompletion: selectTrophyCollectionCompletion,
    show: (unlock, isCurrent, completed) => showEmulatorConsoleToast("rpcs3", { ...unlock, art: unlock.iconUrl, completed }, isCurrent, mode),
  });
}
