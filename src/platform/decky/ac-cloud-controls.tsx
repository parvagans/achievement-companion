import { useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { AcCloudAccountView, AcCloudPrivacyNotice } from "./ac-cloud-account-view";
import { useAcCloudPanel, type CloudAction } from "./ac-cloud-panel";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { AcCloudProfileView } from "./ac-cloud-profile-view";
import { AcCloudPlayersView } from "./ac-cloud-players-view";
import { AcCloudWeeklyView } from "./ac-cloud-weekly-view";
import { AcCloudLeaderboardView } from "./ac-cloud-leaderboard-view";
import type { AcProfile } from "./ac-cloud-profile";
import { historySettings } from "./ac-history-settings";
import { HistoryControls } from "./ac-history-view";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Props = { section?: "weekly" | "leaderboard" | undefined; viewer: string | undefined; theme: AchievementCompanionTheme; onBack: () => void };
type Confirmation = "disconnect" | "import";
type Subpage = "data" | "account" | "notice";
type Row = AcCloudRow<CloudAction | Subpage | "profile" | "players">;
type Page = "home" | Subpage | { returned: Subpage } | { profile: AcProfile; editing: boolean }
  | { profile: AcProfile; players: boolean };

export function AcCloudControls(props: Props) {
  const [page, setPage] = useState<Page>("home");
  if (props.section === "leaderboard" && props.viewer) {
    return <AcCloudLeaderboardView key={props.viewer} viewer={props.viewer} theme={props.theme}
      onBack={props.onBack} />;
  }
  if (props.section === "weekly" && props.viewer) {
    return <AcCloudWeeklyView key={props.viewer} viewer={props.viewer} theme={props.theme}
      onBack={props.onBack} />;
  }
  if (page === "data" && props.viewer) {
    return <HistoryControls viewer={props.viewer} theme={props.theme} onBack={() => setPage({ returned: "data" })} />;
  }
  if (page === "account" && props.viewer) {
    return <AcCloudAccountView viewer={props.viewer} theme={props.theme} onBack={() => setPage({ returned: "account" })} />;
  }
  if (page === "notice") {
    return <AcCloudPrivacyNotice theme={props.theme} onBack={() => setPage({ returned: "notice" })} />;
  }
  const profile = typeof page === "object" && "profile" in page ? page.profile : undefined;
  if (profile && typeof page === "object" && "editing" in page && page.editing && props.viewer) {
    return <AcCloudProfileView viewer={props.viewer} theme={props.theme} profile={profile}
      onBack={profile => setPage({ profile, editing: false })} />;
  }
  if (profile && typeof page === "object" && "players" in page && page.players && props.viewer) {
    return <AcCloudPlayersView key={props.viewer + profile.id} viewer={props.viewer} theme={props.theme} profile={profile}
      onBack={() => setPage({ profile, players: false })} />;
  }
  const restore = typeof page !== "object" ? undefined : "returned" in page ? page.returned
    : "players" in page ? "players" : undefined;
  return <CloudOverview {...props} restore={restore}
    onNavigate={setPage} previous={profile}
    onPlayers={profile => setPage({ profile, players: true })}
    onProfile={profile => setPage({ profile, editing: true })} />;
}

// Remount after subpages so recording and connection status are current.
function CloudOverview({ viewer, theme, onBack, onNavigate, restore, previous, onProfile, onPlayers }: Props & {
  onNavigate: (page: Subpage) => void;
  restore: Subpage | "players" | undefined;
  onPlayers: (profile: AcProfile) => void;
  previous: AcProfile | undefined;
  onProfile: (profile: AcProfile) => void;
}) {
  const { connection, state, importing, busy, problem, apply, profile, profileError, retryProfile } = useAcCloudPanel(viewer);
  const player = profile === undefined ? previous : profile;
  const [confirm, setConfirm] = useState<Confirmation>();
  const connected = connection === "connected";
  const waiting = connection === "pending";
  const loading = connection === "loading" && !!viewer;
  const recording = !!viewer && historySettings(viewer).enabled;
  const rows: Row[] = [];
  if (viewer && !loading) {
    if (connected && state) {
      if (state.enabled && profileError) {
        rows.push({ action: "profile", icon: "refresh-cw", label: t("acProfileRetry"), hint: t("acProfileError") });
      } else if (state.enabled && player) {
        rows.push({ action: "profile", icon: "user-round", label: t("acProfileTitle"), level: player.level,
          hint: player.name ?? (player.prompted ? t("acProfileChoose") : t("acProfileOptional")) });
        rows.push({ action: "players", icon: "search", label: t("acPlayersTitle") });
      } else if (state.enabled && profile === undefined) {
        rows.push({ action: "profile", icon: "user-round", label: t("acProfileTitle"), hint: t("qamChecking"), disabled: true });
      }
      if (recording || state.enabled) {
        rows.push({ action: state.enabled ? "pause" : "enable", label: t("acCloudEnable"),
          checked: state.enabled, hint: state.enabled ? undefined : t("acCloudConsent") });
      }
      if (state.enabled) {
        rows.push({ action: "sync", icon: "refresh-cw", label: busy === "sync" ? t("acCloudSyncing") : t("acCloudSyncNow") });
      }
      if (importing) {
        rows.push({ action: "stopImport", label: t("acCloudImportStop"), hint: t("acCloudImportStopHelp") });
      } else if (state.enabled && (!recording || !state.importing)) {
        rows.push({ action: "import", icon: "clock",
          label: confirm === "import" ? t("acCloudConfirmImport") : t("acCloudImport"),
          hint: t("acCloudImportHelp") });
      }
    } else if (connection === "unavailable") {
      rows.push({ action: "check", label: t("acCloudRetry"), icon: "refresh-cw" });
      if (state?.enabled) rows.push({ action: "pause", checked: true, label: t("acCloudEnable") });
      if (importing) rows.push({ action: "stopImport", label: t("acCloudImportStop"), hint: t("acCloudImportStopHelp") });
    } else {
      if (waiting) rows.push({ action: "check", label: t("acCloudCheck"), icon: "refresh-cw" });
      rows.push({ action: "signIn", icon: "user-round", label: waiting ? t("acCloudRestart") : t("acCloudJoin"),
        hint: t("acCloudJoinHelp") });
    }
  }
  if (connected && viewer) {
    rows.push({ action: "account", icon: "lock", label: t("acCloudAccount") });
  } else {
    rows.push({ action: "notice", icon: "lock", label: t("acCloudPrivacyNotice") });
  }
  if (viewer) {
    rows.push({ action: "data", icon: "settings", label: t("acCloudData") });
    if (connected || waiting) {
      rows.push({ action: "disconnect", label: confirm === "disconnect" ? t("acCloudConfirmDisconnect") : t("acCloudDisconnect"),
        hint: confirm === "disconnect" ? t("acCloudDisconnectHelp") : undefined });
    }
  }

  function select(action: Row["action"]) {
    if (action === "data" || action === "account" || action === "notice") {
      return onNavigate(action);
    }
    if (busy) return;
    if (action === "players") {
      if (player) onPlayers(player);
      return;
    }
    if (action === "profile") {
      if (profileError) void retryProfile();
      else if (player) onProfile(player);
      return;
    }
    if ((action === "disconnect" || action === "import") && confirm !== action) {
      setConfirm(action);
      return;
    }
    setConfirm(undefined);
    void apply(action);
  }

  const returned = restore === "account" && !connected && !loading ? "notice" : restore;
  const preferred = rows.some(row => row.action === returned) ? returned
    : previous && connected && rows.some(row => row.action === "profile") ? "profile" : undefined;
  const locale = readNativeSteamLocale();
  const status = !viewer ? t("historyLogin") : loading ? t("qamChecking") : waiting ? t("acCloudPending")
    : connection === "disconnected" ? t(state?.enabled ? "acCloudSignedOut" : "acCloudHelp") : undefined;
  return <AcCloudPage page="ac-cloud" theme={theme} rows={rows} busy={!!busy} pending={confirm}
    loading={loading} preferred={preferred}
    onSelect={select} onDismiss={() => setConfirm(undefined)} onBack={onBack}>
    <h2 className="ac-cloud-title ac-cloud-overview-title">
      <DeckyQamDesignIcon name="settings" />{t("acCloudTitle")} · {t("qamSettings")}
    </h2>
    <div className="ac-cloud-overview-status" role="status">
      {status}
      {!recording && connection === "disconnected" && viewer && <div>{t("acCloudJoinHistoryOff")}</div>}
      {state && (connected || connection === "unavailable") && <>
        <div className="ac-cloud-counts">
          <span><strong>{state.synced.toLocaleString(locale)}</strong> {t("acCloudSynced")}</span>
          <span><strong>{state.pending.toLocaleString(locale)}</strong> {t("acCloudWaiting")}</span>
        </div>
        {state.lastSync && <div>{t("acCloudLastSync", { date: new Date(state.lastSync).toLocaleString(
          undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) })}</div>}
        {importing && <div>{t("acCloudImportProgress", { count: state.importing?.eligible ?? 0 })}</div>}
        {state.importing?.complete && state.importing.eligible > 0 && <div>{t("acCloudImportDone", { count: state.importing.eligible })}</div>}
        {!recording && <div>{t("acCloudNoHistory", { tab: t("acCloudData") })}</div>}
      </>}
    </div>
    {problem && <div role="alert">{t("acCloudError")}</div>}
  </AcCloudPage>;
}
