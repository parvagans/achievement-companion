import { toaster } from "@decky/api";
import { recordSupportDiagnostic } from "../../decky-support-diagnostics";
import { ButtonItem, Field, Navigation, PanelSection, PanelSectionRow, ScrollPanel } from "@decky/ui";
import { useEffect, useState, type ReactElement } from "react";
import { getDeckyCredentialTextFieldMaskStyle } from "../../decky-credential-text-field";
import { deckyModalScrollNavigationProps } from "../../decky-modal-scroll";
import { openNativeSteamAchievements } from "../../decky-native-achievement-jump";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { DeckySettingsDropdown } from "../../decky-settings-dropdown";
import { DeckyTextField } from "../../decky-text-field";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "../../native-localization";
import {
  connectXboxNetworkAccount, disconnectXboxNetworkAccount, linkXboxNetworkTitle,
  loadXboxNetworkAccountStatus, readHiddenXboxNetworkTitles, readXboxNetworkAccount, readXboxNetworkBinding,
  refreshXboxNetworkAccount, refreshXboxNetworkBinding, searchXboxNetworkTitles, subscribeXboxNetworkAccount,
  setXboxNetworkTitleHidden, unlinkXboxNetworkTitle, type XboxNetworkShortcut, type XboxNetworkStatus,
  type XboxNetworkTitle,
} from "./library";

function statusMessage(status: XboxNetworkStatus, fallback: NativeSteamMessage): NativeSteamMessage {
  switch (status) {
    case "reconnect": return "xboxNetworkSessionExpired";
    case "disconnected": return "xboxNetworkNeedAccount";
    case "invalid-key": return "xboxNetworkInvalidKey";
    case "rate-limited": return "xboxNetworkRateLimited";
    case "forbidden": return "xboxNetworkAccessUnavailable";
    default: return fallback;
  }
}

export { XboxNetworkSymbol } from "./symbol";

export function XboxNetworkAccountControls({ closeAccountDialog }: {
  readonly closeAccountDialog: () => void;
}): ReactElement {
  const viewer = readDeckySteamShortcutViewer();
  return viewer === undefined
    ? <p role="status">{t("xboxNetworkConnectFailed")}</p>
    : <XboxNetworkAccountField key={viewer} viewer={viewer} closeAccountDialog={closeAccountDialog} />;
}

function XboxNetworkAccountField({ viewer, closeAccountDialog }: {
  readonly viewer: string;
  readonly closeAccountDialog: () => void;
}): ReactElement {
  const [account, setAccount] = useState(() => readXboxNetworkAccount(viewer));
  const [apiKey, setApiKey] = useState("");
  const [message, setMessage] = useState<NativeSteamMessage>();
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(() => readHiddenXboxNetworkTitles(viewer));

  useEffect(() => {
    const unsubscribe = subscribeXboxNetworkAccount(changedViewer => {
      if (changedViewer === viewer) {
        setAccount(readXboxNetworkAccount(viewer));
        setHidden(readHiddenXboxNetworkTitles(viewer));
      }
    });
    let active = true;
    void loadXboxNetworkAccountStatus(viewer).then(status => {
      if (active && status === "reconnect") setMessage("xboxNetworkSessionExpired");
    });
    return () => { active = false; unsubscribe(); };
  }, [viewer]);

  async function updateAccount(action: "connect" | "disconnect" | "refresh"): Promise<void> {
    if (busy || readDeckySteamShortcutViewer() !== viewer) return;
    if (action === "connect" && !apiKey.trim()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      if (action === "disconnect") {
        const removed = await disconnectXboxNetworkAccount(viewer);
        setApiKey("");
        setMessage(removed ? "xboxNetworkDisconnected" : "xboxNetworkConnectFailed");
        return;
      }
      const status = action === "connect"
        ? await connectXboxNetworkAccount(viewer, apiKey) : await refreshXboxNetworkAccount(viewer);
      if (action === "connect" && status === "ok") setApiKey("");
      setMessage(status === "ok" ? (action === "connect" ? "xboxNetworkConnected" : "xboxNetworkUpdated")
        : statusMessage(status, "xboxNetworkConnectFailed"));
    } finally { setBusy(false); }
  }

  function openOpenXbl(): void {
    if (busy || readDeckySteamShortcutViewer() !== viewer) return;
    closeAccountDialog();
    // Let Steam release the dialog before asking it to select the browser window.
    requestAnimationFrame(() => {
      try { Navigation.NavigateToExternalWeb("https://xbl.io/login"); }
      catch { toaster.toast({ title: t("xboxNetworkProvider"), body: t("xboxNetworkBrowserFailed") }); }
    });
  }

  return <div data-ac-qam-xbox-network-account style={{ display: "grid", gap: ".5rem", minWidth: 0 }}>
    {account && <Field label={account.gamertag} description={account.gamerscore === undefined ? undefined
      : `${t("xeniaGamerscore")} · ${formatNativeSteamNumber(account.gamerscore)} G`} />}
    <ButtonItem layout="below" description={t("xboxNetworkKeyHelp")} disabled={busy} onClick={openOpenXbl}>
      {t("xboxNetworkOpenDashboard")}
    </ButtonItem>
    <DeckyTextField label={t("xboxNetworkApiKey")} bIsPassword value={apiKey} disabled={busy} style={getDeckyCredentialTextFieldMaskStyle()}
      autoComplete="off" autoCorrect="off" spellCheck={false} onChange={event => setApiKey(event.currentTarget.value)} />
    <ButtonItem layout="below" disabled={busy || !apiKey.trim()} onClick={() => void updateAccount("connect")}>
      {t("xboxNetworkSaveKey")}
    </ButtonItem>
    {account && <>
      <ButtonItem layout="below" disabled={busy} onClick={() => void updateAccount("refresh")}>
        {t("xboxNetworkRefreshAccount")}
      </ButtonItem>
      <DeckySettingsDropdown label={t("xeniaProviderRestoreGame")} value="" options={["", ...hidden.map(game => game.id)]}
        disabled={busy || hidden.length === 0} onChange={id => {
          const title = hidden.find(game => game.id === id);
          if (title !== undefined && setXboxNetworkTitleHidden(viewer, title, false)) setHidden(readHiddenXboxNetworkTitles(viewer));
        }} formatOption={id => hidden.find(game => game.id === id)?.title
          ?? t(hidden.length === 0 ? "xeniaProviderNoHiddenGames" : "xeniaProviderChooseHiddenGame")} />
      <ButtonItem layout="below" disabled={busy} description={t("xboxNetworkDisconnectHelp")}
        onClick={() => void updateAccount("disconnect")}>{t("xboxNetworkDisconnect")}</ButtonItem>
    </>}
    {(busy || message) && <Field description={<span role="status">
      {busy ? t("xboxNetworkChecking") : message === undefined ? null : t(message)}
    </span>} />}
  </div>;
}

function XboxNetworkTitleMatchDialog({ shortcut, isCurrent, close }: {
  readonly shortcut: XboxNetworkShortcut;
  readonly isCurrent: () => boolean;
  readonly close: () => void;
}): ReactElement {
  const [binding, setBinding] = useState(() => readXboxNetworkBinding(shortcut.appId, shortcut.viewer));
  const [title, setTitle] = useState(binding?.title ?? shortcut.title);
  const [results, setResults] = useState<readonly XboxNetworkTitle[]>([]);
  const [account, setAccount] = useState(() => readXboxNetworkAccount(shortcut.viewer));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  useEffect(() => subscribeXboxNetworkAccount((viewer, identityChanged, reauthenticated) => {
    if (viewer !== shortcut.viewer) return;
    setAccount(readXboxNetworkAccount(viewer));
    if (identityChanged || reauthenticated) {
      setBinding(readXboxNetworkBinding(shortcut.appId, viewer));
      setResults([]);
    }
  }), [shortcut.appId, shortcut.viewer]);

  async function search(): Promise<void> {
    if (busy || account === undefined || !title.trim() || !isCurrent()) return;
    setBusy(true);
    setMessage(undefined);
    setResults([]);
    try {
      const matches = await searchXboxNetworkTitles(shortcut, title);
      if (!isCurrent()) return;
      recordSupportDiagnostic({ provider: "xbox-network", operation: "title-search", surface: "play-bar",
        outcome: typeof matches === "string" ? "failed" : matches.length === 0 ? "skipped" : "succeeded",
        detail: typeof matches === "string" ? matches : matches.length === 0 ? "empty" : "results",
        ...(typeof matches === "string" ? {} : { count: matches.length }) });
      if (typeof matches === "string") {
        setMessage(t(statusMessage(matches, "xboxNetworkSearchFailed")));
      } else {
        setResults(matches);
        if (matches.length === 0) setMessage(t("xboxNetworkNoTitles"));
      }
    } finally { if (isCurrent()) setBusy(false); }
  }

  async function save(match?: XboxNetworkTitle): Promise<void> {
    if (busy || account === undefined || !isCurrent()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = match === undefined ? await refreshXboxNetworkBinding(shortcut.appId, shortcut.viewer, isCurrent)
        : await linkXboxNetworkTitle(shortcut, match, isCurrent);
      if (!isCurrent()) return;
      recordSupportDiagnostic({ provider: "xbox-network", operation: match === undefined ? "trophy-sync" : "link-save",
        outcome: typeof result === "string" ? "failed" : "succeeded", surface: "play-bar",
        detail: typeof result === "string" ? result : match === undefined ? "projected" : "saved" });
      if (typeof result === "string") {
        const fallback = result === "save-failed" ? "xboxNetworkLinkFailed" : "xboxNetworkLoadFailed";
        setMessage(t(statusMessage(result, fallback)));
      } else {
        setBinding(readXboxNetworkBinding(shortcut.appId, shortcut.viewer));
        setResults([]);
        setMessage(t("achievementProgress", { earned: result.model.nAchieved, total: result.model.nTotal }));
      }
    } finally { if (isCurrent()) setBusy(false); }
  }

  function unlink(): void {
    if (!isCurrent() || !unlinkXboxNetworkTitle(shortcut)) {
      setMessage(t("xboxNetworkUnlinkFailed"));
      return;
    }
    setBinding(undefined);
    setResults([]);
    setMessage(t("xboxNetworkUnlinked"));
  }

  return <ScrollPanel {...deckyModalScrollNavigationProps} data-ac-modal-scroll="provider-title-match"
    data-ac-xbox-network-title-match {...{ style: { minHeight: 0, flex: "var(--ac-modal-scroll-flex, 0 1 auto)",
      maxHeight: "var(--ac-modal-scroll-max-height, clamp(100px, calc(100dvh - 290px), 360px))" } }}>
    <PanelSection>
      <PanelSectionRow><div>{account === undefined ? t("xboxNetworkNeedAccount") : account.gamertag}</div></PanelSectionRow>
      {binding && <>
        <PanelSectionRow><div>{t("xboxNetworkLinkedTitle", { title: binding.title })}</div></PanelSectionRow>
        <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={() => void save()}>
          {t("xboxNetworkRefreshAchievements")}
        </ButtonItem></PanelSectionRow>
        <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={() => {
          if (!isCurrent()) return;
          close();
          openNativeSteamAchievements({ appId: shortcut.appId, surface: "play-bar", originKey: "xbox-network" });
        }}>{t("myAchievements")}</ButtonItem></PanelSectionRow>
      </>}
      <PanelSectionRow><DeckyTextField label={t("xboxNetworkGameTitle")} value={title} disabled={busy || account === undefined}
        onChange={event => { setTitle(event.currentTarget.value); setResults([]); setMessage(undefined); }} /></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={busy || !title.trim() || account === undefined}
        onClick={() => void search()}>{t("xboxNetworkFindTitles")}</ButtonItem></PanelSectionRow>
      {results.map(match => <PanelSectionRow key={match.id}>
        <ButtonItem layout="below" disabled={busy} description={match.platforms.join(" · ") || undefined}
          onClick={() => void save(match)}>{match.title}</ButtonItem>
      </PanelSectionRow>)}
      {(busy || message) && <PanelSectionRow><div role="status">{busy ? t("xboxNetworkChecking") : message}</div></PanelSectionRow>}
      {binding && <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={unlink}>
        {t("xboxNetworkUnlink")}
      </ButtonItem></PanelSectionRow>}
    </PanelSection>
  </ScrollPanel>;
}

export function openXboxNetworkTitleMatch(
  shortcut: XboxNetworkShortcut,
  readShortcut: () => XboxNetworkShortcut | undefined,
  onClose: () => void,
  parent?: EventTarget,
): (() => void) | undefined {
  let dismiss: (() => void) | undefined;
  let closed = false;
  openDeckyStandardModal({
    title: t("xboxNetworkAchievements"), closeLabel: t("close"), parent, viewportSafe: true, fitSteamContent: true,
    onClose: () => { closed = true; onClose(); },
    renderContent: close => {
      dismiss = close;
      return <XboxNetworkTitleMatchDialog shortcut={shortcut} close={close} isCurrent={() => {
        const current = readShortcut();
        return !closed && current?.appId === shortcut.appId && current.viewer === shortcut.viewer;
      }} />;
    },
  });
  return dismiss;
}
