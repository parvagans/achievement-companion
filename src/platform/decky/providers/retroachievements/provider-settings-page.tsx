import { ButtonItem, DialogControlsSection, DialogControlsSectionHeader, Field } from "@decky/ui";
import { useState } from "react";
import {
  ACHIEVEMENT_COMPANION_COUNT_OPTIONS,
  ACTIVITY_CALENDAR_WEEK_OPTIONS,
  type AchievementCompanionSettings,
} from "@core/settings";
import { RETROACHIEVEMENTS_PROVIDER_ID } from "../../../../providers/retroachievements";
import { loadDeckyDashboardState } from "../../decky-app-services";
import { useDeckyGameOverviewPreferences } from "../../decky-game-overview-preferences";
import { readDeckySettings, saveDeckySettings, useDeckySettings } from "../../decky-settings";
import { DeckySettingsDropdown } from "../../decky-settings-dropdown";
import { formatQamDuration, nativeSteamText as t } from "../../native-localization";
import { clearDeckyRetroAchievementsAccountState, useDeckyProviderConfig, writeDeckyProviderConfig } from "./config";

type CountChanges = Partial<Pick<AchievementCompanionSettings, "recentAchievementsCount" | "recentlyPlayedCount">>;
type AsyncOperation = "idle" | "running" | "done" | "error";
const providerName = "RetroAchievements";

export function DeckyRetroAchievementsProviderSettingsPage({ onRebuildSubsetIndex }: {
  readonly onRebuildSubsetIndex: () => Promise<void> | void;
}): JSX.Element {
  const config = useDeckyProviderConfig(RETROACHIEVEMENTS_PROVIDER_ID);
  const settings = useDeckySettings();
  const overviewPreferences = useDeckyGameOverviewPreferences(RETROACHIEVEMENTS_PROVIDER_ID, "");
  const [refreshOperation, setRefreshOperation] = useState<AsyncOperation>("idle");
  const [rebuildOperation, setRebuildOperation] = useState<AsyncOperation>("idle");
  const [signOutOperation, setSignOutOperation] = useState<AsyncOperation>("idle");
  const [countOperation, setCountOperation] = useState<AsyncOperation>("idle");
  const [signOutArmed, setSignOutArmed] = useState(false);
  const recentAchievementsCount = config?.recentAchievementsCount ?? settings.recentAchievementsCount;
  const recentlyPlayedCount = config?.recentlyPlayedCount ?? settings.recentlyPlayedCount;

  const saveCounts = async (changes: CountChanges): Promise<void> => {
    if (countOperation === "running") return;
    setCountOperation("running");
    try {
      if (config?.hasApiKey && !await writeDeckyProviderConfig({
        username: config.username,
        recentAchievementsCount: changes.recentAchievementsCount ?? recentAchievementsCount,
        recentlyPlayedCount: changes.recentlyPlayedCount ?? recentlyPlayedCount,
      }, "")) {
        setCountOperation("error");
        return;
      }
      await saveDeckySettings({ ...readDeckySettings(), ...changes });
      setCountOperation("done");
    } catch {
      setCountOperation("error");
    }
  };
  const refresh = async (): Promise<void> => {
    setRefreshOperation("running");
    try {
      const state = await loadDeckyDashboardState(RETROACHIEVEMENTS_PROVIDER_ID, { forceRefresh: true });
      setRefreshOperation(state.data !== undefined && state.error === undefined ? "done" : "error");
    } catch {
      setRefreshOperation("error");
    }
  };
  const rebuild = async (): Promise<void> => {
    setRebuildOperation("running");
    try {
      await onRebuildSubsetIndex();
      setRebuildOperation("done");
    } catch {
      setRebuildOperation("error");
    }
  };
  const signOut = async (): Promise<void> => {
    if (!signOutArmed) { setSignOutArmed(true); return; }
    setSignOutOperation("running");
    try {
      setSignOutOperation(await clearDeckyRetroAchievementsAccountState() ? "done" : "error");
    } catch {
      setSignOutOperation("error");
    } finally {
      setSignOutArmed(false);
    }
  };

  return <>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamProfile")}</DialogControlsSectionHeader>
      <Field description={t("qamRaProfileHelp")} />
      <DeckySettingsDropdown label={t("qamRankDisplay")} value={settings.retroAchievementsRankDisplay}
        options={["site", "casual"] as const} formatOption={(rank) => t(rank === "site" ? "qamSiteRank" : "qamCasualRank")}
        onChange={(retroAchievementsRankDisplay) => { void saveDeckySettings({ ...readDeckySettings(), retroAchievementsRankDisplay }); }} />
      <DeckySettingsDropdown label={t("qamAchievementMode")} value={settings.retroAchievementsAchievementMode}
        options={["hardcore", "softcore", "both"] as const} formatOption={(mode) => mode === "hardcore" ? "Hardcore" : mode === "softcore" ? "Softcore" : t("qamBoth")}
        onChange={(retroAchievementsAchievementMode) => { void saveDeckySettings({ ...readDeckySettings(), retroAchievementsAchievementMode }); }} />
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamHomeAllGames")}</DialogControlsSectionHeader>
      <DeckySettingsDropdown label={t("qamGameGoal")} description={t("qamGameGoalHelp")}
        value={overviewPreferences.globalRetroAchievementsGoal} options={["beat", "master"] as const}
        formatOption={(goal) => t(goal === "beat" ? "qamBeat" : "qamMaster")}
        onChange={overviewPreferences.setGlobalRetroAchievementsGoal} />
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamActivity")}</DialogControlsSectionHeader>
      <DeckySettingsDropdown label={t("qamRecentActivity")} description={t("qamRecentCountHelp")}
        value={recentAchievementsCount} options={ACHIEVEMENT_COMPANION_COUNT_OPTIONS} disabled={countOperation === "running"}
        onChange={(count) => { void saveCounts({ recentAchievementsCount: count }); }} />
      <DeckySettingsDropdown label={t("qamRecentlyPlayed")} description={t("qamPlayedCountHelp")}
        value={recentlyPlayedCount} options={ACHIEVEMENT_COMPANION_COUNT_OPTIONS} disabled={countOperation === "running"}
        onChange={(count) => { void saveCounts({ recentlyPlayedCount: count }); }} />
      <DeckySettingsDropdown label={t("qamCalendar")} description={t("qamCompactCalendarHelp")}
        value={settings.retroAchievementsCompactActivityCalendarWeeks} options={ACTIVITY_CALENDAR_WEEK_OPTIONS}
        formatOption={(weeks) => formatQamDuration(weeks, "week")} onChange={(retroAchievementsCompactActivityCalendarWeeks) => {
          void saveDeckySettings({ ...readDeckySettings(), retroAchievementsCompactActivityCalendarWeeks });
        }} />
      {countOperation === "error" && <div role="status"><Field description={t("qamOperationFailed")} /></div>}
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamDataSync")}</DialogControlsSectionHeader>
      <ButtonItem layout="below" disabled={refreshOperation === "running" || config?.hasApiKey !== true}
        {...(config?.hasApiKey !== true ? { description: t("qamRefreshNeedsKey") } : {})} onClick={() => { void refresh(); }}>
        {refreshOperation === "error" ? t("qamRaRefreshFailed") : t(refreshOperation === "running" ? "qamRefreshingProvider"
          : refreshOperation === "done" ? "qamProviderRefreshed" : "qamRefreshProvider", { provider: providerName })}
      </ButtonItem>
      <ButtonItem layout="below" disabled={rebuildOperation === "running"}
        description={t(rebuildOperation === "done" ? "qamSubsetReady" : rebuildOperation === "error" ? "qamSubsetFailed" : "qamSubsetHelp")}
        onClick={() => { void rebuild(); }}>{t(rebuildOperation === "running" ? "qamSubsetPreparing" : "qamSubsetRecheck")}</ButtonItem>
    </DialogControlsSection>
    <DialogControlsSection>
      <DialogControlsSectionHeader>{t("qamDangerZone")}</DialogControlsSectionHeader>
      <ButtonItem layout="below" disabled={signOutOperation === "running" || config === undefined}
        description={t(signOutOperation === "done" ? "qamSignedOut" : signOutOperation === "error" ? "qamSignOutFailed" : "qamSignOutHelp")}
        onClick={() => { void signOut(); }}>
        {t(signOutOperation === "running" ? "qamSigningOut" : signOutArmed ? "qamSignOutAgain" : "qamRaSignOut")}
      </ButtonItem>
    </DialogControlsSection>
  </>;
}
