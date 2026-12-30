import { reviewHistory } from "./ac-history-review";
import type { AchievementCompanionTheme } from "@core/settings";
import { DeckyQamProviderGroup } from "./decky-qam-provider-menu-row";
import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { useState } from "react";
import { ButtonItem, Field, ToggleField } from "@decky/ui";
import { nativeSteamText as t } from "./native-localization";
import { historySettings, storeHistorySettings, type HistorySettings } from "./ac-history-settings";
import { startHistory, tickSessions } from "./ac-history";
import { transferHistory } from "./ac-history-transfer";

export function HistoryNotice({ viewer, palette, restore }: {
  viewer: string; palette: AchievementCompanionTheme; restore: () => void;
}) {
  const [closed, close] = useState(false);
  const settings = historySettings(viewer);
  if (closed || settings.disclosed || !settings.enabled) return null;
  return <DeckyQamProviderGroup label={t("historyHeading")} palette={palette}>
    <div data-ac-history-notice style={{ padding: "10px 12px 6px", color: "var(--ac-provider-ink, inherit)" }}>
      <div style={{ fontSize: "0.91rem", lineHeight: 1.35 }}>{t("historyNotice")}</div>
      <div style={{ fontSize: "0.82rem", lineHeight: 1.4, marginBlock: "4px 8px", opacity: 0.85 }}>
        {t("qamPluginSettings")} → {t("historyTab")}
      </div>
      <DeckyNativeProviderMenuButton label={t("historyDismiss")} onSelect={() => {
        try {
          storeHistorySettings(viewer, { ...historySettings(viewer), disclosed: true });
          close(true);
          restore();
        } catch { /* Leave the notice visible if the preference cannot be saved. */ }
      }} />
    </div>
  </DeckyQamProviderGroup>;
}

type Action = Parameters<typeof transferHistory>[1] | "audit";
const help = { audit: "historyAuditHelp", size: "historySizeHelp", export: "historyBackupHelp", restore: "historyRestoreHelp", delete: "historyDeleteHelp" } as const;
const labels = { audit: "historyAudit", size: "historySize", export: "historyExport", restore: "historyRestore", delete: "historyDelete" } as const;

export function HistoryControls({ viewer }: { viewer: string }) {
  const [prefs, setPrefs] = useState(() => historySettings(viewer));
  const [pending, confirm] = useState<Action>();
  const [status, report] = useState("");
  const [last, setLast] = useState<Action>();
  const [busy, setBusy] = useState(false);
  function change(next: HistorySettings) {
    storeHistorySettings(viewer, { ...next, disclosed: true });
    if (!next.sessions || !next.enabled) tickSessions("stop", viewer);
    setPrefs(next);
    if (next.enabled) void startHistory(viewer);
  }
  async function run(action: Action) {
    if (busy) return;
    if (action !== "size" && action !== "audit" && pending !== action) { confirm(action); report(""); return; }
    confirm(undefined);
    setLast(action);
    setBusy(true);
    report("…");
    try {
      if (action === "delete" || action === "restore") {
        change({ ...prefs, sessions: false, enabled: false });
      }
      if (action === "audit") {
        const { checked, flagged, legacy, counts } = await reviewHistory(viewer);
        report(flagged ? t("historyMismatch", { checked, flagged }) : t("historyChecked", {
          checked, legacy, local: counts.local, observed: counts.observed, verified: counts.provider_verified,
          imported: counts.imported, flagged: counts.flagged,
        }));
        return;
      }
      const result = await transferHistory(viewer, action);
      if (action === "delete") change({ ...prefs, sessions: false, enabled: false, start: Date.now(), since: Date.now() });
      report(action === "size" ? t("historyBytes", { count: result.count, size: (result.bytes / 1024).toFixed(1) })
        : t("historyDone") + ("name" in result ? " " + result.name : ""));
    } catch { report(t("historyError")); }
    finally { setBusy(false); }
  }
  function update(patch: Partial<HistorySettings>) {
    confirm(undefined);
    report("");
    setLast(undefined);
    try { change({ ...prefs, ...patch }); } catch { report(t("historyError")); }
  }
  return <>
    <div style={{ padding: "8px 10px", lineHeight: 1.35 }}>
      <strong>{t("historyHeading")}</strong>
      <div style={{ fontSize: "0.9rem", marginTop: 4 }}>{t("historyHelp")}</div>
      <div style={{ fontSize: "0.82rem", opacity: 0.8, marginTop: 5 }}>
        {t("historyStart", { date: new Date(prefs.start).toLocaleDateString() })}
      </div>
    </div>
    <ToggleField label={t("historyRecord")} description={t("historyRecordHelp")} checked={prefs.enabled} disabled={busy} highlightOnFocus
      onChange={enabled => update({ enabled, since: Date.now(), sessions: false })} />
    <ToggleField label={t("historySessions")} description={t("historySessionsHelp")} checked={prefs.sessions} disabled={busy || !prefs.enabled}
      highlightOnFocus onChange={sessions => update({ sessions })} />
    <div style={{ padding: "12px 10px 4px", fontWeight: 600 }}>{t("historyManage")}</div>
    {(["size", "audit", "export", "restore", "delete"] as const).map(action =>
      <div key={action}
        onBlur={() => confirm(current => current === action ? undefined : current)}>
        <ButtonItem layout="below" description={last === action && status ? status : t(help[action])}
          disabled={busy} onClick={() => void run(action)}>
          {pending === action ? t("historyConfirm") + " · " : ""}{t(labels[action])}
        </ButtonItem>
      </div>)}
    {!last && status && <Field description={status} />}
  </>;
}
