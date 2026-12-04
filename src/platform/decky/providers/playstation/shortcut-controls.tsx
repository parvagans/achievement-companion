import { ButtonItem, Navigation, PanelSection, PanelSectionRow, ScrollPanel, TextField } from "@decky/ui";
import { useEffect, useState, type CSSProperties, type ReactElement } from "react";
import { DeckyCompactPillActionItem } from "../../decky-compact-pill-action-item";
import { openNativeSteamAchievements } from "../../decky-native-achievement-jump";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { achievementCompanionQamTheme as qamTheme } from "../../decky-qam-theme";
import playStationLogo from "../../assets/achievement-badge/playstation.svg";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "../../native-localization";
import {
  connectPsnAccount, disconnectPsnAccount, loadPsnAccountStatus, psnNeedsReconnect, readPsnAccount,
  readPsnBinding, readPreviousPsnTitle, reloadPsnProgress, removePsnBinding, savePsnBinding, searchPsnTitles,
  subscribePsnAccount, type PsnShortcut, type PsnTitle,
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

interface PsnAccountDropdownProps {
  readonly native: boolean;
  readonly renderDisclosure: (label: string, expanded: boolean, onToggle: () => void) => ReactElement;
  readonly cardStyle?: CSSProperties | undefined;
}

export function PsnAccountDropdown(props: PsnAccountDropdownProps): ReactElement | null {
  const viewer = readDeckySteamShortcutViewer();
  return viewer === undefined ? null : <PsnAccountField key={viewer} viewer={viewer} {...props} />;
}

export function parsePsnToken(input: string): string | undefined {
  let token: unknown = input.trim();
  if (input.trimStart().startsWith("{")) {
    try { token = JSON.parse(input)?.npsso; }
    catch { return undefined; }
  }
  return typeof token === "string" && /^[A-Za-z0-9_-]{64}$/u.test(token) ? token : undefined;
}

function PsnAccountField({ viewer, native, renderDisclosure, cardStyle }: PsnAccountDropdownProps & { readonly viewer: string }): ReactElement {
  const [expanded, setExpanded] = useState(false);
  const [account, setAccount] = useState(() => readPsnAccount(viewer));
  const [expired, setExpired] = useState(() => psnNeedsReconnect(viewer));
  const [showSetup, setShowSetup] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<NativeSteamMessage>();
  const token = parsePsnToken(input);

  useEffect(() => subscribePsnAccount(changedViewer => {
    if (changedViewer !== viewer) return;
    setAccount(readPsnAccount(viewer));
    setExpired(psnNeedsReconnect(viewer));
  }), [viewer]);

  useEffect(() => {
    if (expanded) void loadPsnAccountStatus(viewer);
  }, [expanded, viewer]);

  async function connect() {
    if (!token || busy || readDeckySteamShortcutViewer() !== viewer) return;
    setBusy(true);
    setInput("");
    setMessage(undefined);
    try {
      const result = await connectPsnAccount(viewer, token);
      setMessage(result === "ok" ? "psnConnected" : result === "invalid-token" ? "psnTokenRejected" : "psnConnectFailed");
      if (result === "ok") setShowSetup(false);
    } finally { setBusy(false); }
  }

  async function disconnect() {
    if (busy || readDeckySteamShortcutViewer() !== viewer) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const removed = await disconnectPsnAccount(viewer);
      setMessage(removed ? "psnDisconnected" : "psnConnectFailed");
    } finally { setBusy(false); }
  }

  return <div style={{ width: "100%", minWidth: 0 }}>
    {renderDisclosure(t("psnTrophies"), expanded, () => {
      if (expanded) setInput("");
      setExpanded(value => !value);
    })}
    {expanded && <div style={cardStyle} data-ac-qam-psn-account={native ? "steam" : "themed"}>
      {!native && <style>{`
        [data-ac-qam-psn-account="themed"] input {
          background: ${qamTheme.surface.compactRow};
          border-radius: ${qamTheme.radius.small}px;
          color: ${qamTheme.color.textPrimary};
          box-shadow: inset 0 0 0 1px ${qamTheme.color.borderSubtle};
        }
        [data-ac-qam-psn-account="themed"] input:is(.gpfocus,:focus-visible) {
          box-shadow: inset 0 0 0 1px ${qamTheme.focus.compactBorder};
        }
      `}</style>}
      {account && <PanelSectionRow>
        <div>{t("psnOnlineId")} · {account.onlineId}</div>
      </PanelSectionRow>}
      {expired && <PanelSectionRow><div role="status">{t("psnSessionExpired")}</div></PanelSectionRow>}
      {account === undefined || expired || showSetup ? <>
        <PanelSectionRow><ButtonItem layout="below" disabled={busy}
          onClick={() => Navigation.NavigateToExternalWeb("https://www.playstation.com/")}>{t("psnSignIn")}</ButtonItem></PanelSectionRow>
        <PanelSectionRow><ButtonItem layout="below" disabled={busy}
          onClick={() => Navigation.NavigateToExternalWeb("https://ca.account.sony.com/api/v1/ssocookie")}>{t("psnGetToken")}</ButtonItem></PanelSectionRow>
        <PanelSectionRow>
          <TextField label={t("psnToken")} description={t("psnTokenHelp")} value={input} bIsPassword disabled={busy}
            onChange={event => { setInput(event.currentTarget.value); setMessage(undefined); }} />
        </PanelSectionRow>
        <PanelSectionRow>
          {native ? <ButtonItem layout="below" disabled={busy || token === undefined} onClick={() => void connect()}>{t("psnConnect")}</ButtonItem>
            : <DeckyCompactPillActionItem label={t("psnConnect")} emphasis="primary" stretch disabled={busy || token === undefined} onClick={() => void connect()} />}
        </PanelSectionRow>
      </> : <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={() => { setShowSetup(true); setMessage(undefined); }}>
        {t("psnReconnect")}
      </ButtonItem></PanelSectionRow>}
      {account && <PanelSectionRow><ButtonItem layout="below" disabled={busy} description={t("psnDisconnectHelp")}
        onClick={() => void disconnect()}>{t("psnDisconnect")}</ButtonItem></PanelSectionRow>}
      {(busy || message) && <PanelSectionRow><div role="status">{t(busy ? "psnChecking" : message!)}</div></PanelSectionRow>}
    </div>}
  </div>;
}

function PsnTitleMatchDialog({ shortcut, isCurrent, close }: {
  readonly shortcut: PsnShortcut;
  readonly isCurrent: () => boolean;
  readonly close: () => void;
}): ReactElement {
  const [binding, setBinding] = useState(() => readPsnBinding(shortcut.appId, shortcut.viewer));
  const [title, setTitle] = useState(binding?.title ?? readPreviousPsnTitle(shortcut)?.title ?? shortcut.title);
  const [results, setResults] = useState<readonly PsnTitle[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const account = readPsnAccount(shortcut.viewer);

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
        : await savePsnBinding(shortcut, set, isCurrent);
      if (!isCurrent()) return;
      if (typeof result === "object") {
        setBinding(readPsnBinding(shortcut.appId, shortcut.viewer));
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
    setResults([]);
    setMessage(t("psnUnlinked"));
  }

  return <ScrollPanel {...matchScrollProps} data-ac-psn-title-match="true">
    <PanelSection>
      <PanelSectionRow>
        <div>{account === undefined ? t("psnNeedAccount") : <>{t("psnOnlineId")} · {account.onlineId}</>}</div>
      </PanelSectionRow>
      {binding && <>
        <PanelSectionRow><div>{t("psnLinkedTitle", { title: binding.title })}</div></PanelSectionRow>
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
      <PanelSectionRow>
        <TextField label={t("psnGameTitle")} value={title} disabled={busy}
          onChange={event => { setTitle(event.currentTarget.value); setResults([]); setMessage(undefined); }} />
      </PanelSectionRow>
      <PanelSectionRow>
        <ButtonItem layout="below" disabled={busy || !title.trim() || account === undefined} onClick={() => void search()}>
          {t("psnFindSets")}
        </ButtonItem>
      </PanelSectionRow>
      {results.flatMap(set => (set.platforms.includes("PS5") && set.platforms.length > 1
        ? set.platforms : [undefined]).map(platform => <PanelSectionRow key={`${set.npwr}:${set.service}:${platform ?? ""}`}>
        <ButtonItem layout="below" disabled={busy} description={[...(platform ? [platform] : set.platforms), set.npwr].join(" · ")}
          onClick={() => void save(platform === undefined ? set : { ...set, selectedPlatform: platform })}>
          {platform === undefined ? set.title : `${set.title} (${platform})`}
        </ButtonItem>
      </PanelSectionRow>))}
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
  openDeckyStandardModal({
    title: t("psnTrophies"),
    closeLabel: t("close"),
    parent,
    viewportSafe: true,
    onClose: () => { closed = true; onClose(); },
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
