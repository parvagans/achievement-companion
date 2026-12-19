import { tracePsnNativeDiagnostic } from "../../decky-psn-native-diagnostics";
import { getPsnTitleLinkPlatforms, psnTitleKey, readPsnTrophyStyle } from "../../../../providers/playstation/model";
import { toaster } from "@decky/api";
import { ButtonItem, Navigation, PanelSection, PanelSectionRow, ScrollPanel, ToggleField } from "@decky/ui";
import { useEffect, useState, type ReactElement } from "react";
import { openNativeSteamAchievements } from "../../decky-native-achievement-jump";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { getDeckyCredentialTextFieldMaskStyle } from "../../decky-credential-text-field";
import { DeckyTextField } from "../../decky-text-field";
import { DeckySettingsDropdown } from "../../decky-settings-dropdown";
import playStationLogo from "../../assets/achievement-badge/playstation.svg";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "../../native-localization";
import {
  canAddPsnTrophySet, connectPsnWithToken, disconnectPsnAccount, loadPsnAccountStatus, psnNeedsReconnect, readPsnAccount,
  readHiddenPsnTitles, setPsnTitleHidden, readPsnBinding, readPsnBoundTitles, readPreviousPsnTitle, reloadPsnProgress, removePsnBinding, removePsnTrophySet, savePsnBinding, searchPsnTitles,
  setPsnBindingPlatform, subscribePsnAccount, type PsnShortcut, type PsnTitle,
} from "./library";

const matchScrollProps = {
  style: { minHeight: 0, maxHeight: "clamp(100px, calc(100dvh - 290px), 360px)" },
  "flow-children": "column",
  scrollPaddingTop: 8,
  scrollPaddingBottom: 8,
};

export function PsnPlayStationSymbol({ size = 23 }: { readonly size?: number }): ReactElement {
  return <span aria-hidden="true" data-ac-psn-symbol="true" style={{
    display: "inline-block", width: size, height: size, flexShrink: 0,
    backgroundColor: "currentColor", mask: `url("${playStationLogo}") center / contain no-repeat`,
  }} />;
}

const manualPages = {
  playstation: "https://store.playstation.com/",
  token: "https://ca.account.sony.com/api/v1/ssocookie",
} as const;
let manualSignInReturn: { readonly viewer: string; readonly expiresAt: number } | undefined;

interface PsnAccountControlsProps {
  readonly closeAccountDialog: () => void;
}

export function PsnAccountControls(props: PsnAccountControlsProps): ReactElement {
  const viewer = readDeckySteamShortcutViewer();
  return viewer === undefined
    ? <p role="status">{t("psnConnectFailed")}</p>
    : <PsnAccountField key={viewer} viewer={viewer} {...props} />;
}

function PsnAccountField({ viewer, closeAccountDialog }: PsnAccountControlsProps & {
  readonly viewer: string;
}): ReactElement {
  const [account, setAccount] = useState(() => readPsnAccount(viewer));
  const [hidden, setHidden] = useState(() => readHiddenPsnTitles(viewer));
  const [expired, setExpired] = useState(() => psnNeedsReconnect(viewer));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<NativeSteamMessage>();
  const [showManual, setShowManual] = useState(() =>
    manualSignInReturn?.viewer === viewer && manualSignInReturn.expiresAt > Date.now());
  const [token, setToken] = useState("");
  const showTokenForm = account === undefined || expired || showManual;

  useEffect(() => subscribePsnAccount(changedViewer => {
    if (changedViewer !== viewer) return;
    setAccount(readPsnAccount(viewer));
    setHidden(readHiddenPsnTitles(viewer));
    setExpired(psnNeedsReconnect(viewer));
  }), [viewer]);

  useEffect(() => { void loadPsnAccountStatus(viewer); }, [viewer]);

  function openManualPage(page: keyof typeof manualPages): void {
    if (busy || readDeckySteamShortcutViewer() !== viewer) return;
    manualSignInReturn = { viewer, expiresAt: Date.now() + 15 * 60_000 };
    setToken("");
    closeAccountDialog();
    // Steam otherwise opens the page underneath the native provider dialog.
    requestAnimationFrame(() => {
      if (readDeckySteamShortcutViewer() !== viewer) return;
      try { Navigation.NavigateToExternalWeb(manualPages[page]); }
      catch { toaster.toast({ title: "PlayStation", body: t("psnConnectFailed") }); }
    });
  }

  async function connectManually() {
    if (busy || readDeckySteamShortcutViewer() !== viewer || !/^[A-Za-z0-9_-]{64}$/u.test(token.trim())) return;
    setBusy(true);
    setMessage(undefined);
    setToken("");
    try {
      const result = await connectPsnWithToken(viewer, token);
      if (readDeckySteamShortcutViewer() !== viewer) return;
      if (result === "ok") {
        if (manualSignInReturn?.viewer === viewer) manualSignInReturn = undefined;
        setShowManual(false);
      }
      setMessage(result === "ok" ? "psnManualConnected"
        : result === "invalid-authorization" ? "psnManualInvalid" : "psnConnectFailed");
    } finally { setBusy(false); }
  }

  async function disconnect() {
    if (busy || readDeckySteamShortcutViewer() !== viewer) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const removed = await disconnectPsnAccount(viewer);
      if (removed && manualSignInReturn?.viewer === viewer) manualSignInReturn = undefined;
      setMessage(removed ? "psnDisconnected" : "psnConnectFailed");
    } finally { setBusy(false); }
  }

  return <div data-ac-qam-psn-account style={{ width: "100%", minWidth: 0 }}>
    {account && <PanelSectionRow>
      <div>{t("psnOnlineId")} · <strong>{account.onlineId}</strong></div>
    </PanelSectionRow>}
    {expired && <PanelSectionRow><div role="status">{t("psnSessionExpired")}</div></PanelSectionRow>}
    {account && !expired && <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={() => {
      if (showManual && manualSignInReturn?.viewer === viewer) manualSignInReturn = undefined;
      setShowManual(!showManual);
      setToken("");
      setMessage(undefined);
    }}>{t(showManual ? "psnManualClose" : "psnManualSignIn")}</ButtonItem></PanelSectionRow>}
    {showTokenForm && <>
      <PanelSectionRow><p style={{ margin: 0 }}>{t("psnManualHelp")}</p></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={busy}
        onClick={() => openManualPage("playstation")}>{t("psnManualOpenSony")}</ButtonItem></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={busy}
        onClick={() => openManualPage("token")}>{t("psnManualOpenToken")}</ButtonItem></PanelSectionRow>
      <PanelSectionRow><DeckyTextField label={t("psnManualToken")} bIsPassword value={token} disabled={busy}
        autoComplete="off" autoCorrect="off" spellCheck={false} style={getDeckyCredentialTextFieldMaskStyle()} onChange={event => setToken(event.currentTarget.value.slice(0, 128))} /></PanelSectionRow>
      <PanelSectionRow><ButtonItem layout="below" disabled={busy || !/^[A-Za-z0-9_-]{64}$/u.test(token.trim())}
        onClick={() => void connectManually()}>{t("psnManualConnect")}</ButtonItem></PanelSectionRow>
    </>}
    {account && hidden.length > 0 && <PanelSectionRow>
      <DeckySettingsDropdown label={t("xeniaProviderRestoreGame")} value="" options={["", ...hidden.map(game => game.id)]}
        disabled={busy} formatOption={id => hidden.find(game => game.id === id)?.title ?? t("xeniaProviderChooseHiddenGame")}
        onChange={id => {
          const game = hidden.find(title => title.id === id);
          if (game !== undefined && setPsnTitleHidden(viewer, game, false)) setHidden(readHiddenPsnTitles(viewer));
        }} />
    </PanelSectionRow>}
    {account && <PanelSectionRow><ButtonItem layout="below" disabled={busy} description={t("psnDisconnectHelp")}
      onClick={() => void disconnect()}>{t("psnDisconnect")}</ButtonItem></PanelSectionRow>}
    {(busy || message) && <PanelSectionRow><div role="status">{t(busy ? "psnChecking" : message!)}</div></PanelSectionRow>}
  </div>;
}

function psnConsoleOptions(title: PsnTitle): readonly string[] {
  const platforms = getPsnTitleLinkPlatforms(title);
  return platforms.length > 1 && platforms.some(selectedPlatform => readPsnTrophyStyle({ ...title, selectedPlatform })) ? platforms : [];
}

function PsnTitleMatchDialog({ shortcut, isCurrent, close }: {
  readonly shortcut: PsnShortcut;
  readonly isCurrent: () => boolean;
  readonly close: () => void;
}): ReactElement {
  const [binding, setBinding] = useState(() => readPsnBinding(shortcut.appId, shortcut.viewer));
  const [title, setTitle] = useState(binding?.title ?? readPreviousPsnTitle(shortcut)?.title ?? shortcut.title);
  const [results, setResults] = useState<readonly PsnTitle[]>([]);
  const [append, setAppend] = useState(false);
  const [linked, setLinked] = useState(() => readPsnBoundTitles(shortcut.appId, shortcut.viewer));
  const linkedKeys = new Set(linked.map(psnTitleKey));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [account, setAccount] = useState(() => readPsnAccount(shortcut.viewer));
  const consoles = binding === undefined ? [] : psnConsoleOptions(binding);

  useEffect(() => {
    const viewer = shortcut.viewer;
    const syncAccount = () => {
      setAccount(readPsnAccount(viewer));
      const current = readPsnBinding(shortcut.appId, viewer);
      setBinding(current);
      setLinked(readPsnBoundTitles(shortcut.appId, viewer));
      if (current === undefined) setAppend(false);
    };
    const unsubscribe = subscribePsnAccount(changedViewer => {
      if (changedViewer === viewer) syncAccount();
    });
    syncAccount();
    void loadPsnAccountStatus(viewer);
    return unsubscribe;
  }, [shortcut.appId, shortcut.viewer]);
  useEffect(() => {
    tracePsnNativeDiagnostic("match-dialog", account === undefined ? "account-missing" : "account-ready",
      { appId: shortcut.appId, surface: "play-bar" }, true);
  }, [account, shortcut.appId]);

  function chooseConsole(platform: string): void {
    if (!platform || busy || binding === undefined || !isCurrent()) return;
    const updated = setPsnBindingPlatform(shortcut, binding, platform, isCurrent);
    if (updated === undefined) {
      setMessage(t("psnLinkFailed"));
      return;
    }
    setBinding(updated);
    setResults([]);
    setMessage(undefined);
  }

  async function search() {
    if (busy || !isCurrent()) return;
    setBusy(true);
    setResults([]);
    setMessage(undefined);
    try {
      const matches = await searchPsnTitles(shortcut, title);
      if (!isCurrent()) return;
      if (typeof matches === "string") {
        setMessage(t(matches === "reconnect" ? "psnSessionExpired" : matches === "disconnected" ? "psnNeedAccount" : "psnSearchFailed"));
      } else {
        setResults(matches);
        if (matches.length === 0) setMessage(t("psnNoSets"));
      }
    } finally { if (isCurrent()) setBusy(false); }
  }

  async function save(set?: PsnTitle) {
    if (busy || account === undefined || !isCurrent()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = set === undefined ? await reloadPsnProgress(shortcut.appId, shortcut.viewer, isCurrent)
        : await savePsnBinding(shortcut, set, isCurrent, append && binding !== undefined);
      if (!isCurrent()) return;
      if (typeof result === "object") {
        setBinding(readPsnBinding(shortcut.appId, shortcut.viewer));
        setLinked(readPsnBoundTitles(shortcut.appId, shortcut.viewer));
        setResults([]);
        setMessage(t("playStationTrophiesEarned", {
          earned: formatNativeSteamNumber(result.model.nAchieved), total: formatNativeSteamNumber(result.model.nTotal),
        }));
      } else {
        setMessage(t(result === "no-progress" ? "psnNoProgress" : result === "reconnect" ? "psnSessionExpired"
          : result === "disconnected" ? "psnNeedAccount" : result === "save-failed" ? "psnLinkFailed" : "psnLoadFailed"));
      }
    } finally { if (isCurrent()) setBusy(false); }
  }

  function unlink() {
    if (!isCurrent() || !removePsnBinding(shortcut)) {
      setMessage(t("psnUnlinkFailed"));
      return;
    }
    setBinding(undefined);
    setLinked([]);
    setAppend(false);
    setResults([]);
    setMessage(t("psnUnlinked"));
  }

  return <ScrollPanel {...matchScrollProps} data-ac-psn-title-match="true">
    <PanelSection>
      <PanelSectionRow>
        <div>{account === undefined ? t("psnNeedAccount") : <>{t("psnOnlineId")} · {account.onlineId}</>}</div>
      </PanelSectionRow>
      {binding && <>
        {linked.length <= 1 ? <PanelSectionRow><div>{t("psnLinkedTitle", { title: binding.title })}</div></PanelSectionRow>
          : linked.map(set => <PanelSectionRow key={psnTitleKey(set)}>
            <ButtonItem layout="below" description={set.title} disabled={busy || account === undefined} onClick={() => {
              if (!isCurrent() || !removePsnTrophySet(shortcut, psnTitleKey(set))) {
                setMessage(t("psnUnlinkFailed"));
                return;
              }
              setBinding(readPsnBinding(shortcut.appId, shortcut.viewer));
              setLinked(readPsnBoundTitles(shortcut.appId, shortcut.viewer));
              setMessage(undefined);
            }}>{t("psnRemoveSet")}</ButtonItem>
          </PanelSectionRow>)}
        {consoles.length > 0 && linked.length <= 1 && <PanelSectionRow>
          <DeckySettingsDropdown label={t("qamGamesPlatform")} value={binding.selectedPlatform ?? ""}
            options={binding.selectedPlatform === undefined ? ["", ...consoles] : consoles}
            formatOption={platform => platform === "" ? t("psnChooseConsole") : platform === "PSVITA" ? t("psnProfileVita") : platform}
            disabled={busy || account === undefined} onChange={chooseConsole} />
        </PanelSectionRow>}
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} description={t("psnRefreshHelp")} onClick={() => void save()}>
            {t("psnRefresh")}
          </ButtonItem>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => {
            if (!isCurrent()) return;
            close();
            openNativeSteamAchievements({ appId: shortcut.appId, surface: "play-bar", originKey: "psn" });
          }}>{t("myAchievements")}</ButtonItem>
        </PanelSectionRow>
      </>}
      {binding !== undefined && readPsnTrophyStyle(binding) !== undefined && <PanelSectionRow>
        <ToggleField label={t("psnAppendSet")} checked={append} disabled={busy || account === undefined} onChange={setAppend} />
      </PanelSectionRow>}
      <PanelSectionRow>
        <DeckyTextField label={t("psnGameTitle")} value={title} disabled={busy}
          onChange={event => { setTitle(event.currentTarget.value); setResults([]); setMessage(undefined); }} />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={busy || !title.trim() || account === undefined} onClick={() => void search()}>
          {t("psnFindSets")}
        </ButtonItem>
      </PanelSectionRow>
      {results.flatMap(set => {
        const options = psnConsoleOptions(set);
        const platforms = options.length > 0 ? options : [undefined];
        return platforms.map(platform => {
          const candidate = platform === undefined ? set : { ...set, selectedPlatform: platform };
          const alreadyLinked = linkedKeys.has(psnTitleKey(set));
          const compatible = binding !== undefined && canAddPsnTrophySet(binding, candidate);
          const description = [(platform ?? set.platforms.join(", ")), set.npwr,
            append && alreadyLinked ? t("psnLinkedTitle", { title: set.title })
              : append && !compatible ? t("psnSameConsoleSets") : undefined].filter(Boolean).join(" · ");
          return <PanelSectionRow key={`${psnTitleKey(set)}:${platform ?? ""}`}>
            <ButtonItem layout="below" disabled={busy || (append && (alreadyLinked || !compatible))}
              description={description} onClick={() => void save(candidate)}>
              {platform === undefined ? set.title : `${set.title} (${platform})`}
            </ButtonItem>
          </PanelSectionRow>;
        });
      })}
      {(busy || message) && <PanelSectionRow><div role="status">{busy ? t("psnChecking") : message}</div></PanelSectionRow>}
      {binding && <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={unlink}>{t("psnUnlink")}</ButtonItem></PanelSectionRow>}
    </PanelSection>
  </ScrollPanel>;
}

export function openPsnTitleMatch(
  shortcut: PsnShortcut,
  readShortcut: () => PsnShortcut | undefined,
  onClose: () => void,
  parent?: EventTarget,
): (() => void) | undefined {
  let dismiss: (() => void) | undefined;
  let closed = false;
  tracePsnNativeDiagnostic("match-dialog", "open", { appId: shortcut.appId, surface: "play-bar" });
  openDeckyStandardModal({
    title: t("psnTrophies"),
    closeLabel: t("close"),
    parent,
    viewportSafe: true,
    onClose: () => {
      closed = true;
      tracePsnNativeDiagnostic("match-dialog", "close", { appId: shortcut.appId, surface: "play-bar" });
      onClose();
    },
    renderContent: close => {
      dismiss = close;
      return <PsnTitleMatchDialog shortcut={shortcut} close={close} isCurrent={() => {
        const current = readShortcut();
        return !closed && current?.appId === shortcut.appId && current.viewer === shortcut.viewer;
      }} />;
    },
  });
  return dismiss;
}
