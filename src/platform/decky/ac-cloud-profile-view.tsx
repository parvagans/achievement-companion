import { useOwnPlayerStats } from "./ac-profile-stats";
import { AcPlayerStatsStrip } from "./ac-player-stats-strip";
import { WeekendSprintBadge } from "./ac-sprint-badge";
import { AcLevel } from "./ac-level";
import { useRef, useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { requestAcProfile, steamDisplayName, validAcName, type AcProfile } from "./ac-cloud-profile";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyTextField } from "./decky-text-field";
import { nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Action = "steam" | "save" | "later";
type Props = {
  viewer: string;
  theme: AchievementCompanionTheme;
  profile: AcProfile;
  onBack: (profile: AcProfile) => void;
};

export function AcCloudProfileView({ viewer, theme, profile, onBack }: Props) {
  const [current, setCurrent] = useState(profile);
  const stats = useOwnPlayerStats(viewer, current.stats);
  const [name, setName] = useState(profile.name ?? "");
  const [message, setMessage] = useState<{ action: Action; text: string }>();
  const [busy, setBusy] = useState(false);
  const active = useRef(false);

  function edit(value: string) {
    setName(value);
    setMessage(undefined);
  }
  async function select(action: Action) {
    if (active.current) return;
    const show = (text: string) => setMessage({ action, text });
    if (action === "steam") {
      const display = steamDisplayName(viewer);
      if (!display) return show(t("acProfileSteamUnavailable"));
      edit(display);
      if (!validAcName(display)) show(t("acProfileInvalid"));
      return;
    }
    if (action === "save" && !validAcName(name)) return show(t("acProfileInvalid"));
    active.current = true;
    setBusy(true);
    show("…");
    try {
      const result = await requestAcProfile(viewer, action === "later" ? { action } :
        { action: "rename", name, revision: current.revision });
      switch (result.reason) {
        case "invalid": return show(t("acProfileInvalid"));
        case "taken": return show(t("acProfileTaken"));
        case "blocked": return show(t("acProfileBlocked"));
        case "limited": return show(t("acProfileLimited", { time: new Date(result.retryAt).toLocaleTimeString(
          readNativeSteamLocale(), { hour: "numeric", minute: "2-digit", second: "2-digit" }) }));
        case "stale":
          if (result.profile?.id === current.id) setCurrent(result.profile);
          return show(t("acProfileStale"));
      }
      if (!result.profile || result.profile.id !== current.id) return show(t("acProfileError"));
      if (action === "later") return onBack(result.profile);
      setCurrent(result.profile);
      setName(result.profile.name ?? "");
      show(t("acProfileSaved"));
    } catch { show(t("acProfileError")); }
    finally { active.current = false; setBusy(false); }
  }

  const rows: AcCloudRow<Action>[] = [
    { action: "steam", icon: "user-round", label: t("acProfileSteam") },
    { action: "save", label: t("acProfileSave"), before:
      <div className="ac-profile-editor">
        <DeckyTextField label={t("acProfileName")} value={name} disabled={busy}
          autoComplete="off" autoCorrect="off" bShowClearAction
          onChange={event => edit(event.currentTarget.value)} />
        <div className="ac-profile-rules">{t("acProfileRules")}</div>
      </div> },
  ];
  if (!current.prompted) rows.push({ action: "later", label: t("acProfileLater") });
  for (const row of rows) if (row.action === message?.action) row.result = message.text;
  return <AcCloudPage page="ac-cloud-profile" theme={theme} rows={rows} busy={busy} pending={undefined}
    onSelect={select} onDismiss={() => {}} onBack={() => onBack(current)}>
    <div className="ac-cloud-title">
      <DeckyQamDesignIcon name="user-round" /><strong>{current.name || t("acProfileTitle")}</strong><AcLevel level={current.level} />
    </div>
    <AcPlayerStatsStrip stats={stats} />
    {current.sprintBadge && <WeekendSprintBadge />}
    <div className="ac-profile-id">{t("acProfileId")}<span>{current.id}</span></div>
  </AcCloudPage>;
}
