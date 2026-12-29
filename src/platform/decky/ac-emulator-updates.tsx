import { DialogButton, Focusable, GamepadButton, ToggleField } from "@decky/ui";
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { DeckyModalScroll, DeckyModalTabs } from "./decky-modal-scroll";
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
  running?: boolean; notify: boolean; restore: string;
};
type Status = {
  rows: Row[]; background: boolean; nightly: boolean; busy: UpdateMessage | ""; error: UpdateMessage | "";
  queued: string; checked: number; progress: number;
  history: { name: string; version: string; when: number; action: "installed" | "restored" }[];
};
type Back = MutableRefObject<() => boolean>;
const tabs = ["available", "installed", "history"] as const;
const badgeCount = (s: Status) => s.rows.filter(row => row.notify).length;
const request = (action: string, args: object = {}) => callDeckyBackendMethod<Status>("ac_emulator_updates", { action, ...args });
const stack = { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 } as const;
const rail = { display: "flex", gap: "6px", alignItems: "center", minWidth: 0 } as const;
const control = { flex: "1 0 auto", width: "auto", minWidth: 0, whiteSpace: "normal", lineHeight: 1.3, padding: "9px 5px" } as const;
const paired = { ...control, flex: "1 1 0", overflowWrap: "anywhere" } as const;
const help = { fontSize: "0.875rem", opacity: 0.86, overflowWrap: "anywhere", lineHeight: 1.4 } as const;

export function AcEmulatorUpdatesSetting() {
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
  return <DeckyQamProviderMenuRow label={count ? label + " (" + count + ")" : label}
    icon={<DeckyQamDesignIcon name="refresh-cw" />} elementRef={node => { opener.current = node; }}
    onSelect={() => {
      if (showing.current) return;
      showing.current = true;
      const back = { current: () => false };
      openDeckyStandardModal({
        title: label, closeLabel: nativeSteamText("close"), viewportSafe: true, fitSteamContent: true,
        preserveCompactSession: true, onBack: () => back.current(),
        renderContent: () => <UpdatePanel back={back} updateCount={setCount} />,
        onClose: () => { showing.current = false; requestDeckySteamGamepadFocusAfterMount(opener.current); },
      });
    }} />;
}

function UpdatePanel({ back, updateCount }: { back: Back; updateCount: (n: number) => void }) {
  const locale = readNativeSteamLocale();
  const t = (key: UpdateMessage) => updateText(locale, key);
  const time = (stamp: number) => new Date(stamp * 1000).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
  const [data, setData] = useState<Status>();
  const [tab, setTab] = useState(0);
  const [selected, setSelected] = useState<Row>();
  const [settings, setSettings] = useState(false);
  const [confirm, setConfirm] = useState<"install" | "queue" | "restore">();
  const [failures, setFailures] = useState(0);
  const failed = failures > 0;
  const [expanded, setExpanded] = useState(false);
  const activeTab = useRef<HTMLDivElement | null>(null);
  const returnRow = useRef("");
  const buttons = useRef(new Map<string, HTMLDivElement>());
  const detailFocus = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const mounted = useRef(false);
  const row = selected && (data?.rows.find(r => r.id === selected.id) ?? (data?.busy ? selected : undefined));
  const busy = Boolean(data?.busy);
  const locked = busy || Boolean(data?.queued);
  const detail = selected !== undefined;
  const chooseTab = (next: number) => {
    returnRow.current = "";
    setTab((next + tabs.length) % tabs.length);
  };

  function send(action: string, args?: object) {
    const n = ++generation.current;
    void request(action, args).then(result => {
      if (!mounted.current || generation.current !== n) return;
      setFailures(0);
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
    if (!busy && !data?.queued && !failed) return;
    const scheduled = generation.current;
    const timer = setTimeout(() => {
      if (mounted.current && scheduled === generation.current) send("status");
    }, failed ? Math.min(30000, failures * 5000) : busy ? 700 : 2500);
    return () => clearTimeout(timer);
  }, [data, failures, busy]);
  useEffect(() => {
    const target = settings || detail ? detailFocus.current : buttons.current.get(returnRow.current) ?? activeTab.current;
    return requestDeckySteamGamepadFocusAfterMount(target);
  }, [detail, settings, tab, confirm]);
  back.current = () => {
    if (confirm) setConfirm(undefined);
    else if (settings) setSettings(false);
    else if (expanded) setExpanded(false);
    else if (detail) setSelected(undefined);
    else return false;
    return true;
  };

  const action = (name: string) => {
    if (!row || locked) return;
    send(name, { id: row.id, review: name === "restore" ? row.restore : row.review });
    setConfirm(undefined);
    if (["skip", "later", "undoSkip", "queue"].includes(name)) setSelected(undefined);
  };
  const error = failed ? "offline" : data?.error;
  const available = data?.rows.filter(r => r.notify) ?? [];
  const rows = tab === 0 ? available : data?.rows ?? [];
  const channel = (r: Row) => r.channel === "nightly" ? t("nightlyLabel") : r.channel === "stable" ? t("stable") : "";
  const version = (r: Row) => [channel(r), r.version].filter(Boolean).join(" · ");
  const check = () => { if (!locked && !detail && !settings) send("check"); };
  const openSettings = () => { if (!detail && !settings) setSettings(true); };
  return <Focusable flow-children="column" tabIndex={-1} noFocusRing style={{ ...stack, minHeight: 0, flex: 1 }}
    {...(!detail && !settings ? {
      onSecondaryActionDescription: t("check"), onSecondaryButton: check,
      onOptionsActionDescription: t("settings"), onOptionsButton: openSettings,
    } : {})}
    onButtonDown={event => {
      const button = event.detail.button;
      if (detail || settings || ![GamepadButton.BUMPER_LEFT, GamepadButton.BUMPER_RIGHT].includes(button)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.detail.is_repeat) chooseTab(tab + (button === GamepadButton.BUMPER_LEFT ? -1 : 1));
    }}>
    {!detail && !settings && <DeckyModalTabs label={t("title")}
      tabs={tabs.map((id, i) => ({ id, label: t(id) + (i === 0 && available.length ? " (" + available.length + ")" : "") }))}
      active={tabs[tab]} onSelect={id => chooseTab(tabs.indexOf(id))} onFocusTab={id => chooseTab(tabs.indexOf(id))}
      setButton={(id, button) => { if (id === tabs[tab]) activeTab.current = button; }} />}
    {error && <div role="alert" style={help}>{t(error)}</div>}
    {failed && <DialogButton onClick={() => send("status")}>{t("check")}</DialogButton>}
    {data?.queued ? <DialogButton disabled={busy} onClick={() => send("cancel", { id: data.queued })} style={{ ...control, flex: "none" }}>
      {data.rows.find(r => r.id === data.queued)?.name} · {t("waiting")} — {t("cancel")}
    </DialogButton> : data?.busy && <div role="status" style={help}>{t(data.busy)} {data.busy === "installing" && data.progress ? data.progress + "%" : ""}</div>}
    <DeckyModalScroll kind="plugin-settings">
      <div style={{ ...stack, padding: "3px 2px" }}>
        {settings ? <>
          <DialogButton ref={detailFocus} onClick={() => back.current()}>{t("back")}</DialogButton>
          {(["background", "nightly"] as const).map(key => <ToggleField key={key} label={t(key)}
            description={t(key === "background" ? "backgroundHelp" : "nightlyHelp")}
            checked={Boolean(data?.[key])} disabled={!data || locked}
            onChange={value => send(key, { value })} />)}
        </> : detail ? <>
          <DialogButton ref={detailFocus} onClick={() => back.current()} style={control}>{t("back")} · {selected.name}</DialogButton>
          {!row && <div>{t("changed")}</div>}
          {row && <>
            <strong>{[version(row), row.latest].filter(Boolean).join(" → ") || t(row.status)}</strong>
            <div style={help}>{row.path}</div>
            <div style={help}>{[t("games") + " " + row.games, row.cores ? t("cores") + " " + row.cores : "",
              row.date, row.size ? (row.size / 1048576).toLocaleString(locale, { maximumFractionDigits: 1 }) + " MiB" : ""].filter(Boolean).join(" · ")}</div>
            {confirm ? <>
              <div>{t("shared")}</div>
              <DialogButton disabled={locked || (confirm === "restore" ? !row.restore || row.restore !== selected.restore : !row.review || row.review !== selected.review)}
                onClick={() => action(confirm)} style={control}>{t("confirm")} · {t(confirm)}</DialogButton>
            </> : <>
              {row.build ? <>
                <DialogButton onClick={() => setExpanded(!expanded)}>{t("notes")} {expanded ? "▴" : "▾"}</DialogButton>
                {expanded && ((row.notes || t("noNotes")).match(/[\s\S]{1,275}(?:\s|$)|[\s\S]{1,275}/g) ?? []).map((part, i) =>
                  <Focusable key={i} tabIndex={0} style={{ ...help, whiteSpace: "pre-wrap", padding: 5 }}>{part.trim()}</Focusable>)}
                <DialogButton style={control} disabled={locked} onClick={() => setConfirm(row.running ? "queue" : "install")}>
                  {t(row.running ? "queue" : "install")}
                </DialogButton>
                {row.notify ? <Focusable flow-children="row" style={rail}>
                  <DialogButton style={paired} disabled={locked} onClick={() => action("later")}>{t("later")}</DialogButton>
                  <DialogButton style={paired} disabled={locked} onClick={() => action("skip")}>{t("skip")}</DialogButton>
                </Focusable> : <DialogButton disabled={locked} onClick={() => action("undoSkip")}>{t("undoSkip")}</DialogButton>}
              </> : <div>{t(row.status)}</div>}
              {row.restore && <DialogButton disabled={locked} style={control} onClick={() => setConfirm("restore")}>{t("restore")}</DialogButton>}
            </>}
          </>}
        </> : tab === 2 ? <>
          {!data?.history.length && <div style={help}>{t("noHistory")}</div>}
          {data?.history.map((event, i) => <Focusable key={i} tabIndex={0} style={{ padding: 8 }}>
            <strong>{event.name} · {event.version}</strong><div style={help}>{t(event.action)} · {time(event.when)}</div>
          </Focusable>)}
        </> : <>
          {data && !busy && !rows.length && !error && <div style={help}>{t(data.rows.length ? "none" : "empty")}</div>}
          {rows.map(r => {
            const icon = r.name === "shadPS4" ? shad : r.name === "RPCS3" ? rpcs3 : r.name === "Xenia" ? xenia : undefined;
            return <DialogButton key={r.id} ref={node => { if (node) buttons.current.set(r.id, node); else buttons.current.delete(r.id); }}
              style={{ ...control, flex: "none", padding: "10px", textAlign: "left" }}
              onClick={() => { returnRow.current = r.id; setSelected(r); }}>
              <span style={rail}>
                {icon ? <img alt="" src={icon} width={32} height={32} style={{ objectFit: "contain" }} /> : <DeckyQamDesignIcon name="gamepad-2" />}
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.name}
                  <span style={{ ...help, display: "block" }}>{version(r)}</span>
                </span>
                <span style={{ ...help, maxWidth: "44%", textAlign: "right" }}>{t(r.build ? "alert" : r.status)} {r.latest}</span>
              </span>
            </DialogButton>;
          })}
        </>}
      </div>
    </DeckyModalScroll>
    {!detail && !settings && <>
      {Boolean(data?.checked) && <div style={help}>{t("checked")} · {time(data!.checked)}</div>}
      <Focusable flow-children="row" style={rail}>
        <DialogButton style={paired} disabled={locked} onClick={check}>{t("check")}</DialogButton>
        <DialogButton style={paired} onClick={openSettings}>{t("settings")}</DialogButton>
      </Focusable>
    </>}
  </Focusable>;
}
