import { useQuickAccessVisible } from "@decky/api";
import { Navigation } from "@decky/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AchievementCompanionTheme } from "@core/settings";
import { accountRequest, type AccountCommand, type AccountResult, type AcCloudDevice } from "./ac-cloud-account";
import { AcCloudPage, type AcCloudRow } from "./ac-cloud-page";
import { useDeckyCompactDropdownPopupGuard } from "./decky-compact-dropdown-popup-guard";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { formatNativeSteamDate, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

type Props = { theme: AchievementCompanionTheme; onBack: () => void };
type Action = "notice" | "refresh" | "export" | "stopAll" | "delete" | `device-${string}`;
type Confirmation = "stopAll" | `device-${string}`;

const accessText = {
  sync: "acCloudAccountAccessSync",
  import: "acCloudAccountAccessImport",
  off: "acCloudAccountAccessOff",
} as const;

export function AcCloudPrivacyNotice({ theme, onBack }: Props) {
  const rows = [
    { action: "purpose", label: t("acCloudPrivacyPurposeTitle"), hint: t("acCloudPrivacyPurpose") },
    { action: "fields", label: t("acCloudPrivacyFieldsTitle"), hint: t("acCloudPrivacyFields") },
    { action: "visibility", label: t("acCloudPrivacyVisibilityTitle"), hint: t("acCloudPrivacyVisibility") },
    { action: "comparisons", label: t("acCloudPrivacyComparisonTitle"), hint: t("acCloudPrivacyComparison") },
    { action: "leaderboard-info", label: t("acBoardTitle"), hint: t("acBoardInfo") },
    { action: "processors", label: t("acCloudPrivacyProcessorsTitle"), hint: t("acCloudPrivacyProcessors") },
    { action: "retention", label: t("acCloudPrivacyRetentionTitle"), hint: t("acCloudPrivacyRetention") },
    { action: "contact", label: t("acCloudPrivacyContactTitle"),
      hint: t("acCloudPrivacyContact", { email: "achievement-companion@proton.me" }) },
  ].map(row => ({ ...row, readOnly: true }));
  return <AcCloudPage page="ac-cloud-privacy" theme={theme} rows={rows}
    busy={false} pending={undefined} onSelect={() => {}} onDismiss={() => {}} onBack={onBack}>
    <div className="ac-cloud-title">
      <DeckyQamDesignIcon name="lock" /><strong>{t("acCloudPrivacyNotice")}</strong>
    </div>
  </AcCloudPage>;
}

export function AcCloudAccountView({ viewer, theme, onBack }: Props & { viewer: string }) {
  const [page, setPage] = useState<"account" | "notice" | "delete">("account");
  const [preferred, setPreferred] = useState<Action>();
  const [confirm, setConfirm] = useState<Confirmation>();
  const [account, setAccount] = useState<AccountResult>();
  const [operation, setOperation] = useState<AccountCommand["action"]>();
  const busy = operation !== undefined;
  const blockBack = busy && operation !== "read" && operation !== "export";
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState<{ action: "revoke" | "export" | "cancelDelete"; text: string }>();
  const [ended, setEnded] = useState<"stopAll" | "delete">();
  const [removed, setRemoved] = useState(0);
  const mounted = useRef(false);
  const active = useRef(false);
  const visible = useQuickAccessVisible();
  const openBrowser = useDeckyCompactDropdownPopupGuard();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const run = useCallback(async (command: AccountCommand) => {
    if (active.current || !mounted.current) return;
    active.current = true;
    setOperation(command.action);
    setFailed(false);
    if (command.action !== "read") setMessage(undefined);
    try {
      const result = await accountRequest(viewer, command);
      if (!mounted.current) return;
      switch (command.action) {
        case "read":
          setAccount(result);
          if (result.deletion === "pending" || result.deletion === "verified") {
            setPage(current => current === "notice" ? current : "delete");
          }
          break;
        case "revoke": {
          setPreferred("refresh");
          setRemoved(count => count + 1);
          setMessage({ action: "revoke", text: t("acCloudAccountRevoked") });
          setAccount(current => ({ ...current, devices: current?.devices?.filter(device => device.id !== command.device) ?? [] }));
          const updated = await accountRequest(viewer, { action: "read" });
          if (mounted.current) setAccount(updated);
          break;
        }
        case "export":
          if (result.count === undefined || result.path === undefined) throw new Error("Missing export result");
          setMessage({ action: "export", text: t("acCloudAccountExported", { count: result.count, path: result.path }) });
          break;
        case "beginDelete": {
          if (result.deletion === "verified") {
            setAccount(current => ({ ...current, deletion: "verified" }));
            break;
          }
          const url = result.signInUrl;
          if (!url) throw new Error("Missing Steam verification URL");
          setAccount(current => ({ ...current, deletion: "pending" }));
          openBrowser(() => {
            Navigation.CloseSideMenus();
            requestAnimationFrame(() => Navigation.NavigateToExternalWeb(url));
          });
          break;
        }
        case "cancelDelete":
          setAccount(current => ({ ...current, deletion: "none" }));
          setPreferred("delete");
          setPage("account");
          setMessage({ action: "cancelDelete", text: t("acCloudAccountDeleteCanceled") });
          break;
        case "stopAll":
        case "delete":
          setEnded(command.action);
          break;
      }
    } catch {
      if (mounted.current) {
        setFailed(true);
        // Offline users can still leave this screen. A pending check expires
        // on the server and never erases anything by itself.
        if (command.action === "cancelDelete") setPage("account");
        if (command.action === "export") setMessage({ action: "export", text: t("acCloudAccountError") });
      }
    } finally {
      active.current = false;
      if (mounted.current) setOperation(undefined);
    }
  }, [openBrowser, viewer]);

  useEffect(() => {
    if (visible && !ended) void run({ action: "read" });
  }, [run, visible, ended]);

  const deletion = account?.deletion ?? "none";
  const verifying = deletion !== "none";
  const feedback = <>
    {busy && <div role="status">{t("qamChecking")}</div>}
    {message && message.action !== "export" && <div role="status">{message.text}</div>}
    {failed && <div role="alert">{t("acCloudAccountError")}</div>}
  </>;

  if (ended) {
    return <AcCloudPage key={ended} page="ac-cloud-account" theme={theme} rows={[]}
      busy={false} pending={undefined} onSelect={() => {}} onDismiss={() => {}} onBack={onBack}>
      <div className="ac-cloud-title">
        <DeckyQamDesignIcon name="circle-check" /><strong>{t("acCloudAccount")}</strong>
      </div>
      <div role="status">{t(ended === "stopAll" ? "acCloudAccountStopped" : "acCloudAccountDeleted")}</div>
    </AcCloudPage>;
  }

  if (page === "notice") {
    return <AcCloudPrivacyNotice theme={theme} onBack={() => {
      setPreferred("notice");
      setPage(verifying ? "delete" : "account");
    }} />;
  }

  if (page === "delete") {
    const rows: AcCloudRow<"verify" | "check" | "erase" | "cancelDelete">[] = deletion === "verified"
      ? [{ action: "erase", icon: "triangle-alert", label: t("acCloudAccountConfirmDelete") }]
      : deletion === "pending"
        ? [{ action: "check", icon: "refresh-cw", label: t("acCloudAccountCheckDelete") }]
        : [{ action: "verify", icon: "lock", label: t("acCloudAccountVerifyDelete") }];

    if (verifying) rows.push({ action: "cancelDelete", label: t("acCloudAccountCancelDelete") });

    return <AcCloudPage key={deletion} page="ac-cloud-delete" theme={theme} rows={rows}
      busy={busy} pending={undefined} backDisabled={blockBack} preferred={deletion === "verified" ? "cancelDelete" : undefined}
      onSelect={action => {
        if (action === "cancelDelete" && verifying) void run({ action: "cancelDelete" });
        if (action === "verify" && deletion === "none") void run({ action: "beginDelete" });
        if (action === "check" && deletion === "pending") void run({ action: "read" });
        if (action === "erase" && deletion === "verified") void run({ action: "delete" });
      }}
      onDismiss={() => {}} onBack={() => {
        if (active.current) {
          if (!blockBack) onBack();
          return;
        }
        // A browser Back event can reach the QAM. Cancel only on explicit selection.
        setFailed(false);
        setPreferred("delete");
        setPage("account");
      }}>
      <div className="ac-cloud-title">
        <DeckyQamDesignIcon name="triangle-alert" /><strong>{t("acCloudAccountDelete")}</strong>
      </div>
      <div>{t("acCloudAccountDeleteHelp")}</div>
      {verifying && <div role="status">
        {t(deletion === "verified" ? "acCloudAccountDeleteVerified" : "acCloudAccountDeletePending")}
      </div>}
      {feedback}
    </AcCloudPage>;
  }

  const rows: AcCloudRow<Action>[] = [
    { action: "notice", icon: "lock", label: t("acCloudPrivacyNotice") },
    { action: "refresh", icon: "refresh-cw", label: t(account ? "acCloudAccountRefresh" : "acCloudRetry") },
  ];

  function deviceRow(device: AcCloudDevice, index: number): AcCloudRow<Action> {
    const action = `device-${device.id}` as const;
    const id = device.id.slice(0, 8);
    const date = formatNativeSteamDate(new Date(device.expiresAt),
      { year: "numeric", month: "short", day: "numeric" }, readNativeSteamLocale());
    const details = t("acCloudAccountDeviceDetails", { date, access: t(accessText[device.access]) });
    const label = device.current ? "acCloudAccountThisDevice"
      : confirm === action ? "acCloudAccountRevoke" : "acCloudAccountOtherDevice";
    return {
      action, label: t(label, { id }), icon: device.current ? "gamepad-2" : "user-round",
      hint: device.current || confirm === action ? details : details + " Ã‚Â· " + t("acCloudAccountRevokeHint"),
      readOnly: device.current,
      ...(index === 0 && { group: t("acCloudAccountDevices") }),
    };
  }

  if (account) {
    rows.push(...(account.devices ?? []).map(deviceRow),
      { action: "export", label: t("acCloudAccountExport"), hint: t("acCloudAccountExportHelp"),
        ...(operation === "export" ? { result: t("qamChecking") } : message?.action === "export" && { result: message.text }) },
      { action: "stopAll", label: t(confirm === "stopAll" ? "acCloudAccountConfirmStopAll" : "acCloudAccountStopAll"),
        hint: t("acCloudAccountStopAllHelp") },
      { action: "delete", icon: "triangle-alert", label: t(deletion === "verified" ? "acCloudAccountConfirmDelete" : deletion === "pending" ? "acCloudAccountCheckDelete" : "acCloudAccountDelete") });
  }

  function select(action: Action) {
    if (active.current) return;
    switch (action) {
      case "notice": setPage("notice"); return;
      case "refresh": void run({ action: "read" }); return;
      case "export": void run({ action }); return;
      case "delete":
        setFailed(false);
        setMessage(undefined);
        setPage("delete");
        if (account?.deletion === "pending") void run({ action: "read" });
        return;
      default:
        if (confirm !== action) {
          setConfirm(action);
          return;
        }
        setConfirm(undefined);
        if (action === "stopAll") void run({ action });
        else void run({ action: "revoke", device: action.slice("device-".length) });
    }
  }

  return <AcCloudPage key={removed} page="ac-cloud-account" theme={theme} rows={rows}
    busy={busy} preferred={preferred} pending={confirm} backDisabled={blockBack} onSelect={select}
    onDismiss={() => setConfirm(undefined)} onBack={onBack}>
    <div className="ac-cloud-title">
      <DeckyQamDesignIcon name="lock" /><strong>{t("acCloudAccount")}</strong>
    </div>
    {account?.moreDevices && <div>{t("acCloudAccountMoreDevices")}</div>}
    {account && !account.devices?.length && <div>{t("acCloudAccountNoDevices")}</div>}
    {feedback}
  </AcCloudPage>;
}
