import type { UpdateState } from "../../update/update-types";
import { nativeSteamText as t, type NativeSteamLocale } from "./native-localization";

export function getDeckyUpdateStatusText(state: UpdateState, locale?: NativeSteamLocale): string | undefined {
  if (locale !== undefined) {
    if (state.status === "checking") return t("qamChecking", undefined, locale);
    if (state.status === "downloading") return t("qamDownloading", undefined, locale);
    if (state.status === "verifying") return t("qamVerifying", undefined, locale);
    if (state.status === "installing") return t("qamInstalling", undefined, locale);
    if (state.status === "error") return t("qamUpdateError", undefined, locale);
    if (state.status === "unsupported") return t("qamUpdateUnsupported", undefined, locale);
    if (state.status === "upToDate") return t(state.installResult === "complete" ? "qamUpdateInstalled" : "qamUpToDate", undefined, locale);
    if (state.status === "updateAvailable" && state.installResult === "prompted") return t("qamUpdateConfirm", undefined, locale);
    return undefined;
  }
  if (state.status === "checking") return "Checking…";
  if (state.status === "downloading") return "Downloading…";
  if (state.status === "verifying") return "Verifying…";
  if (state.status === "installing") return "Installing…";
  if (state.status === "updateAvailable") return undefined;
  return state.message;
}
