import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { toolEvent } from "./ac-tool-diagnostics";
import { beginDeckyCompactPopup } from "./decky-compact-popup-state";
import { pickDeckyFolder } from "./decky-toast-audio-picker";
import { DialogButton, Focusable, GamepadButton, ToggleField, type GamepadEvent } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { DeckyModalScroll, DeckyModalTabs, scrollDetailRegion } from "./decky-modal-scroll";
import { DeckyQamDesignIcon } from "./decky-qam-design-icon";
import { DeckyQamProviderMenuRow } from "./decky-qam-provider-menu-row";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { nativeSteamText, readNativeSteamLocale } from "./native-localization";
import { updateText, type UpdateMessage } from "./ac-emulator-update-text";
import rpcs3 from "./assets/provider-icons/rpcs3.svg";
import shad from "./assets/provider-icons/shadps4.svg";
import xenia from "./assets/provider-icons/xenia.png";

type Row = {
  id: string; name: string; path: string; version: string; latest?: string; channel: string; status: UpdateMessage;
  games: number; cores: number; notes?: string; date?: string; size?: number; build?: string; review?: string;
  kind: string; manual?: boolean; hiddenUntil?: number; running?: boolean; notify: boolean; restore: string;
};
type BatchResult = { id: string; name: string; version: string; status: UpdateMessage; reason?: UpdateMessage };
type Status = {
  batch?: BatchResult[];
  rows: Row[]; background: boolean; nightly: boolean; busy: UpdateMessage | ""; error: UpdateMessage | "";
  activeName?: string; phase?: UpdateMessage | ""; queued: string; checked: number; progress: number;
  installLocation?: string; manualCount?: number; manualError?: "manualUnavailable" | "manualTooLarge" | "failed";
  history: { name: string; version: string; when: number; action: "installed" | "restored" }[];
};
type Back = MutableRefObject<() => boolean>;
const tabs = ["available", "installed", "history"] as const;
const badgeCount = (s: Status) => s.rows.filter(row => row.notify).length;
const request = (action: string, args: object = {}) => callDeckyBackendMethod<Status>("ac_emulator_updates", { action, ...args });
const stack = { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 } as const;
const rail = { display: "flex", gap: "6px", alignItems: "center", minWidth: 0 } as const;
const control = { flex: "1 0 auto", width: "auto", minWidth: 0, whiteSpace: "normal", lineHeight: 1.3, padding: "9px 5px" } as const;
const iconControl = { display: "grid", placeItems: "center", flex: "0 0 2.75rem", minWidth: 0, width: "2.75rem", padding: 0 } as const;
const packageOnly = (row: Row) => row.kind === "flatpak" && !!row.latest && row.version === row.latest;
const paired = { ...control, flex: "1 1 0", overflowWrap: "anywhere" } as const;
const help = { fontSize: "0.875rem", opacity: 0.86, overflowWrap: "anywhere", lineHeight: 1.4 } as const;

export function AcEmulatorUpdatesSetting({ native = false }: { native?: boolean } = {}) {
  const opener = useRef<HTMLElement | null>(null);
  const showing = useRef(false);
  const [count, setCount] = useState(0);
  const label = updateText(readNativeSteamLocale(), "title");
  useEffect(() => {
    let live = true;
    const poll = () => {
      if (showing.current || !opener.current?.getClientRects().length) return;
      void request("status").then(s => { if (live && !showing.current) setCount(badgeCount(s)); }).catch(() => undefined);
    };
    poll();
    const id = setInterval(poll, 15000);
    return () => { live = false; clearInterval(id); };
  }, []);
  const Action = native ? DeckyNativeProviderMenuButton : DeckyQamProviderMenuRow;
  return <Action label={count ? label + " (" + count + ")" : label}
    icon={<DeckyQamDesignIcon name="refresh-cw" />} elementRef={node => { opener.current = node; }}
    onSelect={() => {
      if (showing.current) return;
      showing.current = true;
      const back = { current: () => false };
      openDeckyStandardModal({
        title: updateText(readNativeSteamLocale(), "modalTitle"), closeLabel: nativeSteamText("close"), viewportSafe: true, fitSteamContent: true,
        preserveCompactSession: true, onBack: () => back.current(),
        renderContent: () => <UpdatePanel back={back} updateCount={setCount} />,
        onClose: () => { showing.current = false; requestDeckySteamGamepadFocusAfterMount(opener.current); },
      });
    }} />;
}

function ReleaseNotes({ text }: { text: string }) {
  const viewport = useRef<HTMLElement | null>(null);
  const reader = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Steam places focus on the footer in read-only dialogs.
    const dialog = reader.current?.closest("[role='dialog']");
    if (!dialog) return;
    const scroll = (event: Event) => {
      if (!event.defaultPrevented) scrollDetailRegion(event as GamepadEvent, viewport.current);
    };
    dialog.addEventListener("vgp_ondirection", scroll, { capture: true });
    return () => dialog.removeEventListener("vgp_ondirection", scroll, { capture: true });
  }, []);
  return <DeckyModalScroll viewportRef={viewport}>
    <div ref={reader} data-ac-emulator-notes=""
      style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 1.5, padding: "0 6px 8px" }}>
      {text}
    </div>
  </DeckyModalScroll>;
}

function UpdatePanel({ back, updateCount }: { back: Back; updateCount: (n: number) => void }) {
  const locale = readNativeSteamLocale();
  const t = (key: UpdateMessage) => updateText(locale, key);
  const time = (stamp: number) => new Date(stamp * 1000).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  const [data, setData] = useState<Status>();
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState<Row>();
  const [settings, setSettings] = useState(false);
  const [locationPending, setLocationPending] = useState(false);
  const locationTask = useRef(false);
  const restoreLocationFocus = useRef(false);
  const locationButton = useRef<HTMLDivElement>(null);
  const [confirm, setConfirm] = useState<"install" | "queue" | "restore">();
  const [review, setReview] = useState<Row[]>();
  const [excluded, setExcluded] = useState(new Set<string>());
  const selectedUpdates = review?.filter(r => !excluded.has(r.id)) ?? [];
  const updateAllButton = useRef<HTMLDivElement>(null);
  const [failures, setFailures] = useState(0);
  const failed = failures > 0;
  const notesButton = useRef<HTMLDivElement>(null);
  const activeTab = useRef<HTMLDivElement | null>(null);
  const returnRow = useRef("");
  const buttons = useRef(new Map<string, HTMLDivElement>());
  const detailFocus = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const mounted = useRef(false);
  const row = selected && (data?.rows.find(r => r.id === selected.id) ?? (data?.busy ? selected : undefined));
  const busy = Boolean(data?.busy);
  const batch = data?.batch ?? [];
  const waiting = batch.some(entry => entry.status === "waiting");
  const locked = busy || Boolean(data?.queued) || waiting || locationPending;
  const index = batch.findIndex(entry => entry.status === "installing");
  const reviewing = !!review;
  const hasSummary = batch.length > 0;
  const initialReview = useRef(false);
  const detail = selected !== undefined;
  const chooseTab = (next: number) => {
    returnRow.current = "";
    setTab((next + tabs.length) % tabs.length);
  };

  function send(action: string, args?: object) {
    const n = ++generation.current;
    return request(action, args).then(result => {
      if (!mounted.current || generation.current !== n) return;
      setFailures(0);
      if (!result.busy && (result.checked !== data?.checked || result.error !== data?.error)) {
        toolEvent("emulator-updates", result.error ? "failed" : "batch", { count: badgeCount(result), total: result.rows.length });
      }
      setData(result);
      updateCount(badgeCount(result));
      if (action === "status" && !result.busy && !result.queued && !result.error &&
        (!result.checked || Date.now() / 1000 - result.checked > 900)) send("check");
    }).catch(() => {
      if (mounted.current && generation.current === n) setFailures(count => count + 1);
    });
  }

  useEffect(() => {
    mounted.current = true;
    send("status");
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (locationPending) return;
    if (!busy && !waiting && !data?.queued && !failed) {
      const expiration = Math.min(...(data?.rows.flatMap(r => r.hiddenUntil ? [r.hiddenUntil] : []) ?? []));
      if (!Number.isFinite(expiration)) return;
      const timer = setTimeout(() => send("status"), Math.max(1000, expiration * 1000 - Date.now() + 100));
      return () => clearTimeout(timer);
    }
    const scheduled = generation.current;
    const timer = setTimeout(() => {
      if (mounted.current && scheduled === generation.current) send("status");
    }, failed ? Math.min(30000, failures * 5000) : busy ? 700 : 2500);
    return () => clearTimeout(timer);
  }, [data, failures, busy, waiting, locationPending]);
  useEffect(() => {
    const returning = initialReview.current && !reviewing;
    initialReview.current = reviewing;
    const target = settings || detail || reviewing ? detailFocus.current
      : returning && updateAllButton.current ? updateAllButton.current : buttons.current.get(returnRow.current) ?? activeTab.current;
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [detail, settings, tab, confirm, reviewing]);
  back.current = () => {
    if (locationTask.current) return true;
    if (confirm) setConfirm(undefined);
    else if (reviewing) setReview(undefined);
    else if (settings) setSettings(false);
    else if (detail) setSelected(undefined);
    else return false;
    return true;
  };

  useLayoutEffect(() => {
    if (locationPending || !restoreLocationFocus.current) return;
    restoreLocationFocus.current = false;
    return requestDeckySteamGamepadFocusAfterMount(locationButton.current ?? activeTab.current);
  }, [locationPending]);

  async function editInstallLocation(forget = false) {
    if (!data || locked || locationTask.current) return;
    locationTask.current = true;
    setLocationPending(true);

    try {
      if (forget) {
        await send("forgetInstallLocation");
        return;
      }

      const releasePopup = beginDeckyCompactPopup();
      let path: string | undefined;
      try {
        const start = data.manualError === "manualUnavailable" ? "/home" : data.installLocation || "/home";
        path = await pickDeckyFolder(start);
      } finally {
        releasePopup();
      }
      if (path && mounted.current) await send("setInstallLocation", { path });
    } catch {
      if (mounted.current) setFailures(count => count + 1);
    } finally {
      locationTask.current = false;
      if (mounted.current) {
        restoreLocationFocus.current = true;
        setLocationPending(false);
      }
    }
  }

  const action = (name: string) => {
    if (!row || locked) return;
    send(name, { id: row.id, review: name === "restore" ? row.restore : row.review });
    setConfirm(undefined);
    if (["skip", "later", "undoSkip", "queue"].includes(name)) setSelected(undefined);
  };
  const error = failed ? "offline" : data?.error;
  const available = data?.rows.filter(r => r.notify) ?? [];
  const rows = tab === 0 ? available : data?.rows ?? [];
  const missingInstall = data !== undefined && data.rows.length === 0 && !busy;
  const channel = (r: Row) => r.channel === "nightly" ? t("nightlyLabel") : r.channel === "stable" ? t("stable") : "";
  const displayVersion = (r: Row, value: string | undefined) =>
    r.name === "shadPS4" && value && /^[a-f0-9]{12,64}$/i.test(value) ? value.slice(0, 10) : value;
  const version = (r: Row) => [channel(r), displayVersion(r, r.version)].filter(Boolean).join(" · ");
  const versionSummary = row && [version(row), packageOnly(row) ? t("packageUpdate") : displayVersion(row, row.latest)].filter(Boolean).join(" → ");
  const hasOffer = Boolean(row?.build && row.review);
  const manualAppImage = row?.manual === true && (row.kind === "appimage" || row.kind === "rpcs3");
  const blockedHelp = row?.status === "pinned" ? "pinnedHelp" : row?.status === "unsupported" ? "unsupportedHelp"
    : row?.status === "unverified" ? "unverifiedHelp" : undefined;
  const phase = data?.phase || data?.busy;
  const percent = phase === "downloading" ? data?.progress : undefined;
  const check = () => { if (!locked && !detail && !reviewing && !settings) send("check"); };
  const openSettings = () => { if (!detail && !reviewing && !settings) setSettings(true); };
  return <Focusable flow-children="column" tabIndex={-1} noFocusRing style={{ ...stack, minHeight: 0, flex: 1 }}
    {...(!detail && !reviewing && !settings ? {
      onSecondaryActionDescription: t("check"), onSecondaryButton: check,
      onOptionsActionDescription: t("settings"), onOptionsButton: openSettings,
    } : {})}
    onButtonDown={event => {
      const button = event.detail.button;
      if (detail || reviewing || settings || ![GamepadButton.BUMPER_LEFT, GamepadButton.BUMPER_RIGHT].includes(button)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.detail.is_repeat) chooseTab(tab + (button === GamepadButton.BUMPER_LEFT ? -1 : 1));
    }}>
    {!detail && !reviewing && !settings && <DeckyModalTabs label={t("title")}
      tabs={tabs.map((id, i) => ({ id, label: t(id) + (i === 0 && available.length ? " (" + available.length + ")" : "") }))}
      actions={<>
        <DialogButton aria-label={t("check")} style={iconControl} disabled={locked} onClick={check}>
          <DeckyQamDesignIcon name="refresh-cw" />
        </DialogButton>
        <DialogButton aria-label={t("settings")} style={iconControl} onClick={openSettings}>
          <DeckyQamDesignIcon name="settings" />
        </DialogButton>
      </>}
      active={tabs[tab]} onSelect={id => chooseTab(tabs.indexOf(id))} onFocusTab={id => chooseTab(tabs.indexOf(id))}
      setButton={(id, button) => { if (id === tabs[tab]) activeTab.current = button; }} />}
    {error && <div role="alert" style={help}>{t(error)}</div>}
    {failed && <DialogButton onClick={() => send("status")}>{t("check")}</DialogButton>}
    {data?.queued ? <DialogButton disabled={busy} onClick={() => send("cancel", { id: data.queued })} style={{ ...control, flex: "none" }}>
      {data.rows.find(r => r.id === data.queued)?.name} · {t("waiting")} — {t("cancel")}
    </DialogButton> : data?.busy && phase && <div role="status" style={{ ...help, flex: "none" }}>
      {index >= 0 && <strong>{index + 1} / {batch.length} · </strong>}
      {data.activeName && data.busy !== "checking" ? data.activeName + " · " : ""}{t(phase)}{percent !== undefined ? " " + percent + "%" : ""}
      {(data.busy === "installing" || data.busy === "restoring") &&
        <progress aria-label={t(phase)} max={100} value={percent}
          style={{ display: "block", width: "100%", height: 10, accentColor: "#38bbff" }} />}
    </div>}
    <DeckyModalScroll kind="plugin-settings">
      <div style={{ ...stack, padding: "3px 2px" }}>
        {review ? <>
          <DialogButton ref={detailFocus} style={control} onClick={() => back.current()}>{t("back")}</DialogButton>
          <div style={help}>{t("batchHelp")}</div>
          {review.map(r => <DialogButton key={r.id} aria-pressed={!excluded.has(r.id)} style={{ ...control, textAlign: "left", paddingInline: 12 }}
            onClick={() => setExcluded(previous => {
              const next = new Set(previous);
              if (!next.delete(r.id)) next.add(r.id);
              return next;
            })}>
            <span style={rail}>
              <span>{excluded.has(r.id) ? "☐" : "☑"}</span>
              <span style={{ flex: 1 }}>{r.name} · {displayVersion(r, r.version)} {packageOnly(r) ? "· " + t("packageUpdate") : "→ " + displayVersion(r, r.latest)}</span>
              {r.running && <span style={help}>{t("waiting")}</span>}
              {!!r.size && <span>{(r.size / 1048576).toLocaleString(locale, { maximumFractionDigits: 1 })} MiB</span>}
            </span>
          </DialogButton>)}
          <DialogButton style={control} disabled={locked || !selectedUpdates.length} onClick={() => {
            send("installBatch", { choices: selectedUpdates.map(({ id, review }) => ({ id, review })) });
            setReview(undefined);
          }}>{t("approveBatch")} ({selectedUpdates.length})</DialogButton>
        </> : settings ? <>
          <DialogButton ref={detailFocus} onClick={() => back.current()}>{t("back")}</DialogButton>
          {(["background", "nightly"] as const).map(key => <ToggleField key={key} label={t(key)}
            description={t(key === "background" ? "backgroundHelp" : "nightlyHelp")}
            checked={Boolean(data?.[key])} disabled={!data || locked}
            onChange={value => void send(key, { value })} />)}
          <div style={stack}>
            <strong>{t("installLocation")}</strong>
            <div style={help}>{t("installLocationHelp")}</div>
            {data?.installLocation && <div style={help}>
              {data.installLocation}
              {data.manualCount !== undefined && <div>{t("manualCount")} · {data.manualCount.toLocaleString(locale)}</div>}
            </div>}
            {data?.manualError && <div role="alert" style={help}>{t(data.manualError)}</div>}
            <Focusable flow-children="row" tabIndex={-1} style={rail}>
              <DialogButton ref={locationButton} style={paired} disabled={!data || locked}
                onClick={() => void editInstallLocation()}>
                {t(data?.installLocation ? "changeInstallLocation" : "chooseInstallLocation")}
              </DialogButton>
              {data?.installLocation && <DialogButton style={paired} disabled={locked}
                onClick={() => void editInstallLocation(true)}>{t("forgetInstallLocation")}</DialogButton>}
            </Focusable>
          </div>
        </> : detail ? <>
          <DialogButton ref={detailFocus} onClick={() => back.current()} style={control}>{t("back")} · {selected.name}</DialogButton>
          {!row && <div>{t("changed")}</div>}
          {row && <>
            <strong>{versionSummary || t(row.status)}</strong>
            {!!row.hiddenUntil && <div>{t("until")} · {time(row.hiddenUntil)}</div>}
            <div style={help}>{row.path}</div>
            <div style={help}>{[t("games") + " " + row.games, row.cores ? t("cores") + " " + row.cores : "",
              row.date, row.size ? (row.size / 1048576).toLocaleString(locale, { maximumFractionDigits: 1 }) + " MiB" : ""].filter(Boolean).join(" · ")}</div>
            {confirm ? <>
              <div style={help}>{t(manualAppImage && confirm !== "restore" ? "manualReplace" : "shared")}</div>
              <DialogButton disabled={locked || (confirm === "restore" ? !row.restore || row.restore !== selected.restore : !row.review || row.review !== selected.review)}
                onClick={() => action(confirm)} style={control}>{t("confirm")} · {t(confirm)}</DialogButton>
            </> : <>
              {hasOffer ? <>
                {manualAppImage && <div style={help}>{t("manualReplace")}</div>}
                <DialogButton ref={notesButton} onClick={() => openDeckyStandardModal({
                  title: [t("notes"), row.name, row.latest].filter(Boolean).join(" · "),
                  closeLabel: nativeSteamText("close"), viewportSafe: true, fitSteamContent: true,
                  preserveCompactSession: true,
                  renderContent: () => <ReleaseNotes text={row.notes?.trim() || t(packageOnly(row) ? "packageHelp" : "noNotes")} />,
                  onClose: () => { requestDeckySteamGamepadFocusAfterMount(notesButton.current); },
                })}>{t("notes")}</DialogButton>
                <DialogButton style={control} disabled={locked} onClick={() => setConfirm(row.running ? "queue" : "install")}>
                  {t(row.running ? "queue" : "install")}
                </DialogButton>
                {row.notify ? <Focusable flow-children="row" style={rail}>
                  <DialogButton style={paired} disabled={locked} onClick={() => action("later")}>{t("later")}</DialogButton>
                  <DialogButton style={paired} disabled={locked} onClick={() => action("skip")}>{t("skip")}</DialogButton>
                </Focusable> : <DialogButton disabled={locked} onClick={() => action("undoSkip")}>{t("undoSkip")}</DialogButton>}
              </> : <>
                {versionSummary && <div>{t(row.status)}</div>}
                {blockedHelp && <div style={help}>{t(blockedHelp)}</div>}
              </>}
              {row.restore && <DialogButton disabled={locked} style={control} onClick={() => setConfirm("restore")}>{t("restore")}</DialogButton>}
            </>}
          </>}
        </> : tab === 2 ? <>
          {!data?.history.length && <div style={help}>{t("noHistory")}</div>}
          {data?.history.map((event, i) => <Focusable key={i} tabIndex={0} style={{ padding: 8 }}>
            <strong>{event.name} · {event.version}</strong><div style={help}>{t(event.action)} · {time(event.when)}</div>
          </Focusable>)}
        </> : <>
          {tab === 0 && hasSummary && <>
            <strong>{t("batchResult")}</strong>
            {batch.map(entry => <Focusable key={entry.id} tabIndex={0} style={help}>
              {entry.name} · {entry.version} · {t(entry.status)}{entry.reason && " · " + t(entry.reason)}
            </Focusable>)}
            <DialogButton disabled={busy} style={control} onClick={() => send(waiting ? "cancelBatch" : "dismissBatch")}>
              {t(waiting ? "stopWaiting" : "done")}
            </DialogButton>
          </>}
          {tab === 0 && !hasSummary && available.length > 1 && <DialogButton ref={updateAllButton} style={control}
            disabled={locked} onClick={() => { setExcluded(new Set()); setReview(available); }}>
            {t("updateAll")} ({available.length})
          </DialogButton>}
          {data && !hasSummary && !busy && !rows.length && !error && <div style={help}>{t(data.rows.length ? "none" : "empty")}</div>}
          {missingInstall && !hasSummary && <>
            <div style={help}>{t("installLocationHelp")}</div>
            {data.manualError && <div role="alert" style={help}>{t(data.manualError)}</div>}
            <DialogButton ref={locationButton} style={control} disabled={locked} onClick={() => void editInstallLocation()}>
              {t(data.installLocation ? "changeInstallLocation" : "chooseInstallLocation")}
            </DialogButton>
          </>}
          {!(tab === 0 && hasSummary) && rows.map(r => {
            const icon = r.name === "shadPS4" ? shad : r.name === "RPCS3" ? rpcs3 : r.name === "Xenia" ? xenia : undefined;
            return <DialogButton key={r.id} ref={node => { if (node) buttons.current.set(r.id, node); else buttons.current.delete(r.id); }}
              style={{ ...control, flex: "none", padding: "10px", textAlign: "left" }}
              onClick={() => { returnRow.current = r.id; setSelected(r); }}>
              <span style={rail}>
                {icon ? <img alt="" src={icon} width={32} height={32} style={{ objectFit: "contain" }} /> : <DeckyQamDesignIcon name="gamepad-2" />}
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.name}
                  <span style={{ ...help, display: "block" }}>{version(r)}</span>
                </span>
                <span style={{ ...help, maxWidth: "44%", textAlign: "right" }}>{r.hiddenUntil ? t("until") + " · " + time(r.hiddenUntil)
                  : packageOnly(r) ? t("packageUpdate") : [t(r.build ? "alert" : r.status), displayVersion(r, r.latest)].filter(Boolean).join(" ")}</span>
              </span>
            </DialogButton>;
          })}
        </>}
      </div>
    </DeckyModalScroll>
    {!detail && !reviewing && !settings && <>
      {Boolean(data?.checked) && <div style={help}>{t("checked")} · {time(data!.checked)}</div>}
    </>}
  </Focusable>;
}
