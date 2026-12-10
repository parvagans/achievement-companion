import { ButtonItem, DialogControlsSection, DialogControlsSectionHeader, Field, ToggleField } from "@decky/ui";
import { useState } from "react";
import { ACHIEVEMENT_COMPANION_COUNT_OPTIONS, ACTIVITY_CALENDAR_WEEK_OPTIONS } from "@core/settings";
import { STEAM_PROVIDER_ID, type SteamProviderConfig } from "../../../../providers/steam/config";
import { loadDeckyDashboardState, refreshDeckySteamHuntersProfileState } from "../../decky-app-services";
import { clearDeckyDashboardSnapshot } from "../../decky-dashboard-snapshot-cache";
import { DeckySettingsDropdown } from "../../decky-settings-dropdown";
import { isDeckySteamHuntersPersonalDataEnabled, readDeckySettings, saveDeckySettings, useDeckySettings } from "../../decky-settings";
import { startSteamFullLibraryScan, useSteamFullLibraryScanState } from "../../decky-steam-full-library-scan-state";
import { clearDeckySteamGameDetailCache } from "../../decky-steam-game-detail-cache";
import { formatNativeSteamDate, formatQamDuration, nativeSteamText as t } from "../../native-localization";
import { removeDeckyStorageTextsByPrefix } from "../../storage";
import {
  clearDeckySteamLibraryAchievementScanSummary,
  clearDeckySteamProviderConfig,
  readDeckyProviderConfig,
  useDeckyProviderConfig,
  useDeckySteamLibraryAchievementScanSummary,
  writeValidatedDeckySteamProviderConfig,
} from "./config";

type SteamOperation = "idle" | "saving-count" | "refreshing" | "refreshed" | "hunters-refreshed" | "cleared" | "resetting" | "reset" | "error";
type CountChanges = Partial<Pick<SteamProviderConfig, "recentAchievementsCount" | "recentlyPlayedCount">>;

export function DeckySteamProviderSettingsPage({ onOpenExternalUrl }: {
  readonly onOpenExternalUrl: (url: string) => void;
}): JSX.Element {
  const config = useDeckyProviderConfig(STEAM_PROVIDER_ID);
  const scan = useDeckySteamLibraryAchievementScanSummary(STEAM_PROVIDER_ID);
  const scanState = useSteamFullLibraryScanState();
  const settings = useDeckySettings();
  const [operation, setOperation] = useState<SteamOperation>("idle");
  const [resetArmed, setResetArmed] = useState(false);
  const connected = config?.hasApiKey === true;
  const busy = operation === "saving-count" || operation === "refreshing" || operation === "resetting" || scanState === "scanning";
  const providerName = settings.steamHuntersPersonalDataEnabled && config?.steamId64.trim()
    ? t("qamSteamAndSteamHunters") : "Steam";
  const scanTimestamp = new Date(scan?.scannedAt ?? Number.NaN);
  const scanTime = Number.isFinite(scanTimestamp.getTime())
    ? formatNativeSteamDate(scanTimestamp, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : t("qamNever");

  const saveCounts = async (changes: CountChanges): Promise<void> => {
    const current = readDeckyProviderConfig(STEAM_PROVIDER_ID);
    if (current === undefined || operation === "saving-count") return;
    setOperation("saving-count");
    try {
      const { saved } = await writeValidatedDeckySteamProviderConfig({
        steamId64: current.steamId64,
        language: current.language,
        recentAchievementsCount: changes.recentAchievementsCount ?? current.recentAchievementsCount,
        recentlyPlayedCount: changes.recentlyPlayedCount ?? current.recentlyPlayedCount,
      }, "");
      setOperation(saved ? "idle" : "error");
    } catch {
      setOperation("error");
    }
  };
  const refresh = async (): Promise<void> => {
    setResetArmed(false);
    setOperation("refreshing");
    const steamId64 = config?.steamId64.trim();
    const refreshHunters = isDeckySteamHuntersPersonalDataEnabled() && Boolean(steamId64);
    try {
      const [dashboard, hunters] = await Promise.all([
        loadDeckyDashboardState(STEAM_PROVIDER_ID, { forceRefresh: true }),
        refreshHunters && steamId64 !== undefined ? refreshDeckySteamHuntersProfileState(steamId64).catch(() => undefined) : undefined,
      ]);
      setOperation(dashboard.data === undefined || dashboard.error !== undefined ? "error"
        : hunters?.data !== undefined ? "hunters-refreshed" : "refreshed");
    } catch {
      setOperation("error");
    }
  };
  const clearCache = (): void => {
    clearDeckyDashboardSnapshot(STEAM_PROVIDER_ID);
    clearDeckySteamGameDetailCache();
    clearDeckySteamLibraryAchievementScanSummary();
    removeDeckyStorageTextsByPrefix("achievement-companion:decky:recent-achievements:steam:");
    setResetArmed(false);
    setOperation("cleared");
  };
  const reset = async (): Promise<void> => {
    if (!resetArmed) { setResetArmed(true); return; }
    if (busy) return;
    clearCache();
    setOperation("resetting");
    try {
      setOperation(await clearDeckySteamProviderConfig() ? "reset" : "error");
    } catch {
      setOperation("error");
    }
  };
  const message = operation === "refreshed" || operation === "hunters-refreshed"
    ? t("qamProviderRefreshed", { provider: operation === "refreshed" ? "Steam" : t("qamSteamAndSteamHunters") })
    : operation === "cleared" ? t("qamSteamCacheCleared")
      : operation === "reset" ? t("qamSteamReset") : operation === "error" ? t("qamOperationFailed") : undefined;

  return <>
    <DialogControlsSection>
      <DialogControlsSectionHeader>SteamHunters</DialogControlsSectionHeader>
      <ToggleField label={t("qamSteamHuntersPersonalData")} description={t("qamSteamHuntersPersonalDataHelp")}
        checked={settings.steamHuntersPersonalDataEnabled} onChange={(steamHuntersPersonalDataEnabled) => {
          void saveDeckySettings({ ...readDeckySettings(), steamHuntersPersonalDataEnabled });
        }} />
      <ButtonItem layout="below" description={t("qamSteamHuntersOpenHelp")}
        onClick={() => onOpenExternalUrl("https://steamhunters.com/")}>{t("qamSteamHuntersOpen")}</ButtonItem>
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamActivity")}</DialogControlsSectionHeader>
      {!connected && <Field description={t("qamSteamCompactConnect")} />}
      <DeckySettingsDropdown label={t("qamRecentActivity")} description={t("qamRecentCountHelp")}
        value={config?.recentAchievementsCount ?? settings.recentAchievementsCount} options={ACHIEVEMENT_COMPANION_COUNT_OPTIONS}
        disabled={!connected || operation === "saving-count"} onChange={(recentAchievementsCount) => { void saveCounts({ recentAchievementsCount }); }} />
      <DeckySettingsDropdown label={t("qamRecentlyPlayed")} description={t("qamPlayedCountHelp")}
        value={config?.recentlyPlayedCount ?? settings.recentlyPlayedCount} options={ACHIEVEMENT_COMPANION_COUNT_OPTIONS}
        disabled={!connected || operation === "saving-count"} onChange={(recentlyPlayedCount) => { void saveCounts({ recentlyPlayedCount }); }} />
      <DeckySettingsDropdown label={t("qamCalendar")} description={t("qamCompactCalendarHelp")}
        value={settings.steamCompactActivityCalendarWeeks} options={ACTIVITY_CALENDAR_WEEK_OPTIONS}
        formatOption={(weeks) => formatQamDuration(weeks, "week")} onChange={(steamCompactActivityCalendarWeeks) => {
          void saveDeckySettings({ ...readDeckySettings(), steamCompactActivityCalendarWeeks });
        }} />
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamDataSync")}</DialogControlsSectionHeader>
      <ButtonItem layout="below" disabled={busy || !connected} onClick={() => { void refresh(); }}>
        {t(operation === "refreshing" ? "qamRefreshingProvider" : "qamRefreshProvider", { provider: providerName })}
      </ButtonItem>
      <ButtonItem layout="below" disabled={busy || !connected} description={scanState === "scanning" ? t("qamScanning") : scanTime}
        onClick={() => { setResetArmed(false); void startSteamFullLibraryScan(); }}>
        {t(scanState === "scanning" ? "qamFullScanRunning" : "qamFullScan")}
      </ButtonItem>
      <ButtonItem layout="below" disabled={busy} description={t("qamClearSteamCacheHelp")} onClick={clearCache}>{t("qamClearCache")}</ButtonItem>
      {message !== undefined && <div role="status"><Field description={message} /></div>}
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamDangerZone")}</DialogControlsSectionHeader>
      <ButtonItem layout="below" disabled={busy} description={t("qamResetSteamHelp")} onClick={() => { void reset(); }}>
        {t(operation === "resetting" ? "qamResettingSteam" : resetArmed ? "qamResetSteamAgain" : "qamResetSteam")}
      </ButtonItem>
    </DialogControlsSection>
  </>;
}
