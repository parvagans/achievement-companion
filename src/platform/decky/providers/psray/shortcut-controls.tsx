import { ButtonItem, PanelSection, PanelSectionRow, ScrollPanel, TextField } from "@decky/ui";
import { useState, type CSSProperties, type ReactElement } from "react";
import { DeckyCompactPillActionItem } from "../../decky-compact-pill-action-item";
import { openNativeSteamAchievements } from "../../decky-native-achievement-jump";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { achievementCompanionQamTheme as qamTheme } from "../../decky-qam-theme";
import playStationLogo from "../../assets/achievement-badge/playstation.svg";
import { readDeckySteamShortcutViewer } from "../../decky-steam-shortcut-metadata";
import { formatNativeSteamNumber, nativeSteamText as t, type NativeSteamMessage } from "../../native-localization";
import {
  isPsRayOnlineId, readPsRayBinding, readPsRayDefaultOnlineId, removePsRayBinding,
  savePsRayBinding, savePsRayDefaultOnlineId, searchPsRayTitles,
  type PsRayShortcut, type PsRayTitle,
} from "./library";

const matchScrollProps = {
  style: { minHeight: 0, maxHeight: "clamp(100px, calc(100dvh - 290px), 360px)" },
  "flow-children": "column",
  scrollPaddingTop: 8,
  scrollPaddingBottom: 8,
};

export function PsRayPlayStationSymbol({ size = 23 }: { readonly size?: number }): ReactElement {
  return <span aria-hidden="true" data-ac-psn-symbol="true" style={{
    display: "inline-block", width: size, height: size, flexShrink: 0,
    backgroundColor: "currentColor", mask: `url("${playStationLogo}") center / contain no-repeat`,
  }} />;
}

interface PsRayAccountDropdownProps {
  readonly native: boolean;
  readonly renderDisclosure: (label: string, expanded: boolean, onToggle: () => void) => ReactElement;
  readonly cardStyle?: CSSProperties | undefined;
}

export function PsRayAccountDropdown(props: PsRayAccountDropdownProps): ReactElement | null {
  const viewer = readDeckySteamShortcutViewer();
  return viewer === undefined ? null : <PsRayAccountField key={viewer} viewer={viewer} {...props} />;
}

function PsRayAccountField({ viewer, native, renderDisclosure, cardStyle }: PsRayAccountDropdownProps & { readonly viewer: string }): ReactElement {
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState(() => readPsRayDefaultOnlineId(viewer) ?? "");
  const [onlineId, setOnlineId] = useState(saved);
  const [message, setMessage] = useState<NativeSteamMessage>();

  const save = () => {
    if (readDeckySteamShortcutViewer() !== viewer || !savePsRayDefaultOnlineId(viewer, onlineId)) {
      setMessage("psnIdSaveFailed");
      return;
    }
    const updated = readPsRayDefaultOnlineId(viewer) ?? "";
    setSaved(updated);
    setOnlineId(updated);
    setMessage(updated === "" ? "psnIdCleared" : "psnIdSaved");
  };

  const saveDisabled = onlineId.trim() === saved || (onlineId.trim() !== "" && !isPsRayOnlineId(onlineId));
  return <div style={{ width: "100%", minWidth: 0 }}>
    {renderDisclosure(t("psnOnlineId"), expanded, () => setExpanded(value => !value))}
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
      <PanelSectionRow>
        <TextField label={t("psnOnlineId")} description={t("psnIdHelp")} value={onlineId}
          onChange={event => { setOnlineId(event.currentTarget.value); setMessage(undefined); }} />
      </PanelSectionRow>
      <PanelSectionRow>
        {native ? <ButtonItem layout="below" disabled={saveDisabled} onClick={save}>{t("psnSaveId")}</ButtonItem>
          : <DeckyCompactPillActionItem label={t("psnSaveId")} emphasis="primary" stretch disabled={saveDisabled} onClick={save} />}
      </PanelSectionRow>
      {message && <PanelSectionRow><div role="status">{t(message)}</div></PanelSectionRow>}
    </div>}
  </div>;
}

function PsRayTitleMatchDialog({ shortcut, isCurrent, close }: {
  readonly shortcut: PsRayShortcut;
  readonly isCurrent: () => boolean;
  readonly close: () => void;
}): ReactElement {
  const [binding, setBinding] = useState(() => readPsRayBinding(shortcut.appId, shortcut.viewer));
  const [title, setTitle] = useState(binding?.title ?? shortcut.title);
  const [results, setResults] = useState<readonly PsRayTitle[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const onlineId = readPsRayDefaultOnlineId(shortcut.viewer) ?? binding?.onlineId;

  async function search() {
    if (busy || !isCurrent()) return;
    setBusy(true);
    setResults([]);
    setMessage(undefined);
    try {
      const matches = await searchPsRayTitles(title);
      if (!isCurrent()) return;
      setResults(matches);
      if (matches.length === 0) setMessage(t("psnNoSets"));
    } catch { if (isCurrent()) setMessage(t("psnSearchFailed")); }
    finally { if (isCurrent()) setBusy(false); }
  }

  async function save(set: PsRayTitle, playerId: string | undefined) {
    if (busy || playerId === undefined || !isCurrent()) return;
    setBusy(true);
    setMessage(undefined);
    try {
      const result = await savePsRayBinding(shortcut, set, playerId, isCurrent);
      if (!isCurrent()) return;
      if (typeof result === "object") {
        setBinding(readPsRayBinding(shortcut.appId, shortcut.viewer));
        setResults([]);
        setMessage(t("playStationTrophiesEarned", {
          earned: formatNativeSteamNumber(result.model.nAchieved), total: formatNativeSteamNumber(result.model.nTotal),
        }));
      } else {
        setMessage(t(result === "no-public-progress" ? "psnNoProgress" : result === "save-failed" ? "psnLinkFailed" : "psnLoadFailed"));
      }
    } finally { if (isCurrent()) setBusy(false); }
  }

  function unlink() {
    if (!isCurrent() || !removePsRayBinding(shortcut)) {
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
        <div>{onlineId === undefined ? t("psnNeedId") : <>{t("psnOnlineId")} · {onlineId}</>}</div>
      </PanelSectionRow>
      {binding && <>
        <PanelSectionRow><div>{t("psnLinkedTitle", { title: binding.title })}</div></PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={busy} onClick={() => void save(binding, binding.onlineId)}>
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
        <ButtonItem layout="below" disabled={busy || !title.trim() || onlineId === undefined} onClick={() => void search()}>
          {t("psnFindSets")}
        </ButtonItem>
      </PanelSectionRow>
      {results.flatMap(set => (set.platforms.includes("PS5") && set.platforms.length > 1
        ? set.platforms : [undefined]).map(platform => <PanelSectionRow key={`${set.setId}:${platform ?? ""}`}>
        <ButtonItem layout="below" disabled={busy} description={[...(platform ? [platform] : set.platforms), set.npwr].join(" · ")}
          onClick={() => void save(platform === undefined ? set : { ...set, selectedPlatform: platform }, onlineId)}>
          {platform === undefined ? set.title : `${set.title} (${platform})`}
        </ButtonItem>
      </PanelSectionRow>))}
      {(busy || message) && <PanelSectionRow><div role="status">{busy ? t("psnChecking") : message}</div></PanelSectionRow>}
      {binding && <PanelSectionRow><ButtonItem layout="below" disabled={busy} onClick={unlink}>{t("psnUnlink")}</ButtonItem></PanelSectionRow>}
    </PanelSection>
  </ScrollPanel>;
}

export function openPsRayTitleMatch(
  shortcut: PsRayShortcut,
  readShortcut: () => PsRayShortcut | undefined,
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
      return <PsRayTitleMatchDialog shortcut={shortcut} close={close} isCurrent={() => {
        const current = readShortcut();
        return !closed && current?.appId === shortcut.appId && current.viewer === shortcut.viewer;
      }} />;
    },
  });
  return dismiss;
}
