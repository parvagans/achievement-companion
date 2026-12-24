import { SteamHuntersStrip } from "./ac-steam-hunters-strip";
import type { ReactElement } from "react";
import { DialogButton, Navigation } from "@decky/ui";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import type { ReadSteamProgress } from "./decky-steam-library-achievements";
import type { SteamHuntersApp } from "../../providers/steamhunters";
import { readLibraryOption, subscribeNativeGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { useDeckySettings } from "./decky-settings";
import { nativeSteamText as t } from "./native-localization";
import { estimateSteamMinutesLeft, steamHuntersRows, steamHuntersPersonalRows } from "./decky-steam-hunters-presentation";

export function useSteamHuntersApp(appId: number | undefined, initial?: SteamHuntersApp): SteamHuntersApp | undefined {
  const [loaded, setLoaded] = useState<SteamHuntersApp>();
  const valid = appId !== undefined && Number.isSafeInteger(appId) && appId > 0 && appId < 0x80000000;
  const fromSnapshot = valid && initial?.appId === appId ? initial : undefined;
  useEffect(() => {
    if (!valid || fromSnapshot) return;
    let active = true;
    void import("./decky-app-services").then(services => active ? services.loadDeckySteamHuntersApp(appId) : undefined)
      .then(app => { if (active) setLoaded(app); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [appId, valid, fromSnapshot]);
  return fromSnapshot ?? (valid && loaded?.appId === appId ? loaded : undefined);
}

function useSummaryPreference(viewer: string, option: "steamHunters" | "steamHuntersProfile") {
  const read = () => readLibraryOption(viewer, option);
  return useSyncExternalStore(subscribeNativeGlobalStatsPreference, read, read);
}

export function readSteamGameMinutes(id: number, viewer: string | undefined, fallback?: number) {
  if (!viewer || readDeckySteamShortcutViewer() !== viewer) return fallback;
  const { appStore } = globalThis as {
    appStore?: { GetAppOverviewByAppID?(id: number): { appid: number; minutes_playtime_forever?: number } | undefined };
  };
  try {
    const overview = appStore?.GetAppOverviewByAppID?.(id);
    const minutes = overview?.minutes_playtime_forever;
    if (overview?.appid === id && minutes !== undefined && Number.isSafeInteger(minutes) && minutes > 0) {
      // The Web API and the local client can include different recent sessions.
      return Math.max(minutes, fallback ?? 0);
    }
  } catch { /* The Steam overview may not be available yet. */ }
  return fallback;
}

// Read the current user's full game locally, independent of filters or a
// SteamHunters profile. No extra network requests on page entry or scroll.
function useSteamMinutesLeft(app: SteamHuntersApp | undefined, viewer: string) {
  const { appDetailsStore } = globalThis as {
    appDetailsStore?: {
      GetAchievements?(id: number): { nAchieved?: number; nTotal?: number } | undefined;
      RegisterForAppData?(id: number, listener: () => void): { unregister(): void } | undefined;
    };
  };
  const id = app?.appId;
  const subscribe = useCallback((listener: () => void) => {
    if (id !== undefined && readDeckySteamShortcutViewer() === viewer) {
      try {
        const sub = appDetailsStore?.RegisterForAppData?.(id, listener);
        if (sub) return () => sub.unregister();
      } catch { /* Older clients may only expose a snapshot. */ }
    }
    return () => {};
  }, [appDetailsStore, id, viewer]);
  const read = () => {
    if (id === undefined) return undefined;
    const played = readSteamGameMinutes(id, viewer);
    if (!played) return undefined;
    try {
      const progress = appDetailsStore?.GetAchievements?.(id);
      return estimateSteamMinutesLeft(app, played, progress?.nAchieved, progress?.nTotal);
    } catch { return undefined; }
  };
  return useSyncExternalStore(subscribe, read, read);
}

interface SummaryProps {
  appId: number;
  viewer: string;
  compact?: boolean;
  readProgress?: ReadSteamProgress | undefined;
}

export function SteamHuntersSummary({ appId, viewer, readProgress, compact }: SummaryProps) {
  const game = useSummaryPreference(viewer, "steamHunters");
  const personal = useSummaryPreference(viewer, "steamHuntersProfile");
  const { steamHuntersPersonalDataEnabled } = useDeckySettings();
  const app = useSteamHuntersApp(game ? appId : undefined);
  const remaining = useSteamMinutesLeft(app, viewer);
  const gameRows = steamHuntersRows(app, true, undefined, remaining);
  const render = (rows: PersonalStats) => compact
    ? <SteamHuntersStrip game={gameRows} personal={rows} sync={close => <SyncPrompt close={close} />} />
    : <>
      <SummaryRow title="SteamHunters" rows={gameRows} />
      {rows === null ? <SyncPrompt /> : <SummaryRow title={t("libraryHuntersPersonal")} rows={rows} />}
    </>;
  return personal && steamHuntersPersonalDataEnabled
    ? <PersonalGameRow key={viewer + ":" + appId} viewer={viewer} appId={appId} readProgress={readProgress} render={render} />
    : render([]);
}

type PersonalStats = [string, string][] | null;
function PersonalGameRow({ viewer, appId, readProgress, render }: SummaryProps & { render: (rows: PersonalStats) => ReactElement }) {
  const [rows, setRows] = useState<[string, string][] | null>([]);
  useEffect(() => {
    if (!Number.isSafeInteger(appId) || appId <= 0 || appId >= 0x80000000 || readDeckySteamShortcutViewer() !== viewer) return;
    let active = true;
    const current = () => active && readDeckySteamShortcutViewer() === viewer;
    void import("./decky-app-services").then(async services => {
      if (!current()) return;
      const { status, data } = await services.loadDeckySteamHuntersProfileState(viewer);
      if (!current() || status !== "success") return;
      if (!data) return setRows(null);
      if (data.steamId !== viewer) return;
      const { SteamClient } = globalThis as { SteamClient?: { Apps?: { GetMyAchievementsForApp?(id: string): Promise<unknown> } } };
      if (!SteamClient?.Apps?.GetMyAchievementsForApp) return;
      const [game, own] = await Promise.all([
        services.loadDeckySteamHuntersGameData(appId),
        readProgress ? readProgress() : SteamClient.Apps.GetMyAchievementsForApp(String(appId)),
      ]);
      if (current() && game?.app.appId === appId) setRows(steamHuntersPersonalRows(game, own));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [viewer, appId, readProgress]);
  return render(rows);
}

function SyncPrompt({ close }: { close?: () => void }) {
  const site = "steamhunters.com";
  const [before, after] = t("libraryHuntersSync", {
    site, profile: t("libraryHuntersPersonal"), settings: t("qamPluginSettings"), theme: t("qamTheme"),
  }).split(site);
  return <div data-ac-hunters-sync="" style={{
    padding: "5px 12px", color: "#cedce6", fontSize: 14, lineHeight: 1.35,
    background: "rgba(16, 30, 43, .9)", borderRadius: 4, margin: "4px 0",
  }}>
    <style>{`
      [data-ac-hunters-sync] button.DialogButton {
        display: inline-flex; align-items: center; vertical-align: middle;
        width: auto; min-width: 0; min-height: 28px; padding: 2px 6px;
        font: inherit; font-weight: 600; white-space: nowrap; border-radius: 4px;
        background: #204864; color: #a4dfff; text-decoration: underline;
      }
      [data-ac-hunters-sync] button.DialogButton:is(.gpfocus, :focus-visible, :hover) {
        background: #e4f7ff; color: #102437;
      }
    `}</style>
    {before}<DialogButton onClick={() => { close?.(); Navigation.NavigateToExternalWeb(`https://${site}/`); }}>{site}</DialogButton>{after}
  </div>;
}

function SummaryRow({ title, rows }: { title: string; rows: [string, string][] }) {
  if (!rows.length) return null;
  return <div data-ac-steamhunters-summary="" style={{
    display: "flex", flexWrap: "wrap", alignItems: "center", gap: "5px 12px", flexShrink: 0,
    padding: "8px 12px", margin: "6px 0", borderRadius: 4, borderLeft: "3px solid #66c0f4",
    background: "linear-gradient(105deg, #19374b, #142433)", fontSize: 14, lineHeight: 1.3,
    fontVariantNumeric: "tabular-nums", color: "#b9d1e2",
  }}>
    <strong style={{ color: "#83d1ff" }}>{title}</strong>
    {rows.map(([label, value]) => <span key={label} style={{ flex: "1 0 auto", whiteSpace: "nowrap" }}>
      {label} <strong style={{ color: "#fff", marginLeft: 4 }}>{value}</strong>
    </span>)}
  </div>;
}
