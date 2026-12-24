import { DialogButton, Focusable, PanelSectionRow, ToggleField } from "@decky/ui";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";
import { readLibraryOption, subscribeNativeGlobalStatsPreference, writeLibraryOption } from "./decky-native-achievement-global-stats";
import { hasActiveDeckyCompactPopup } from "./decky-compact-popup-state";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { openDeckyStandardModal } from "./decky-standard-modal";
import { DeckyModalScroll } from "./decky-modal-scroll";
import { requestDeckySteamGamepadFocusAfterMount } from "./decky-steam-gamepad-focus";
import { applyPreset, deferPresetPrompt, fields, presetChanges, presetPromptDue, presets,
  presetValues, readPresetSnapshot, isDefaultPresetSetup, type Preset } from "./ac-settings-presets";

const titles = { minimal: "presetMinimal", standard: "presetStandard", enthusiast: "presetEnthusiast",
  custom: "presetCustom", restore: "presetUndo" } as const;
const descriptions = { minimal: "presetMinimalHelp", standard: "presetStandardHelp", enthusiast: "presetEnthusiastHelp",
  restore: "presetUndoHelp" } as const;
const labels: Record<typeof fields[number], NativeSteamMessage> = {
  badge: "qamBadgeTab", pages: "qamGamePageStyles", styles: "qamAchievementStyles", rates: "showGlobalStats",
  metadata: "librarySteamMetadata", raGameStats: "libraryRaStats", steamHunters: "librarySteamHunters", steamHuntersProfile: "libraryHuntersPersonal",
  comparisons: "cmpTitle", summaries: "activitySession", milestones: "milestones", backdrop: "steamToastBackdrop",
};
const group: CSSProperties = { display: "flex", gap: 8, minWidth: 0 };
const button: CSSProperties = { flex: "1 1 0", minWidth: 0, margin: 0, padding: "8px 6px", whiteSpace: "normal" };

export function PresetPanel({ viewer, close }: { viewer: string; close?: () => void }) {
  const [current, setCurrent] = useState(() => readPresetSnapshot(viewer));
  const [choice, setChoice] = useState<Preset | "restore">(!current || current.selected === "custom" ? "standard" : current.selected);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);
  const apply = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => close ? requestDeckySteamGamepadFocusAfterMount(first.current) : undefined, [close]);
  useLayoutEffect(() => {
    if (!returnFocus.current) return;
    returnFocus.current = false;
    return requestDeckySteamGamepadFocusAfterMount(first.current);
  }, [current]);
  if (!current) return <div role="alert">
    <p>{t("presetFailed")}</p>
    <DialogButton ref={first} onClick={() => {
      const updated = readPresetSnapshot(viewer);
      if (!updated) return;
      setChoice(updated.selected === "custom" ? "standard" : updated.selected);
      returnFocus.current = true;
      setCurrent(updated);
    }}>{t("qamGamesRetry")}</DialogButton>
  </div>;
  const defaultSetup = current.selected === "custom" && isDefaultPresetSetup(current.values);
  const target = choice === "restore" ? current.previous?.values : presetValues(choice);
  const changes = target ? presetChanges(current.values, target) : [];
  const mixedRates = changes.includes("rates") && new Set(Object.values(target!.rates)).size > 1;
  const preview = (enabled: boolean) => changes.filter(field =>
    field === "rates" ? !mixedRates && target!.rates["*"] === enabled : target![field] === enabled
  ).map(field => t(labels[field])).join(" · ");
  const on = preview(true);
  const off = preview(false);
  async function commit() {
    if (!current || busy || !target || choice === current.selected) return;
    setBusy(true);
    try {
      const result = await applyPreset(viewer, choice, current.values);
      if (result && close) { close(); return; }
      const updated = readPresetSnapshot(viewer);
      returnFocus.current = result;
      setCurrent(updated);
      setFailed(!result);
      if (result && updated) {
        if (choice === "restore") setChoice(updated.selected === "custom" ? "standard" : updated.selected);
      }
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <div data-ac-presets="" style={{ display: "grid", gap: 10, padding: "4px 2px", fontSize: 15, lineHeight: 1.35 }}>
    <div style={{ ...group, justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap" }}>
      <strong style={{ fontSize: 18 }}>{t("presetTitle")}</strong>
      <span data-ac-current-preset="">{t("presetCurrent", { name: defaultSetup ? t("presetDefaults") : t(titles[current.selected]) })}</span>
    </div>
    {close && <div>{t(defaultSetup ? "presetStart" : "presetWelcome")}</div>}
    <Focusable role="group" flow-children="left-right" noFocusRing tabIndex={-1} style={group}>
      {presets.map(id => {
        const select = () => { setChoice(id); setFailed(false); };
        return <DialogButton key={id} ref={id === (current.selected === "custom" ? "standard" : current.selected) ? first : undefined}
          data-ac-preset={id} aria-pressed={choice === id} onGamepadFocus={select}
          style={{ ...button, boxShadow: choice === id ? "inset 0 -3px currentColor" : undefined }}
          onClick={() => { select(); if (id !== current.selected) requestDeckySteamGamepadFocusAfterMount(apply.current); }}>
          {t(titles[id])}
        </DialogButton>;
      })}
    </Focusable>
    <div aria-live="polite" style={{ background: "rgba(0,0,0,.2)", padding: "10px 12px", display: "grid", gap: 6 }}>
      <strong>{t(descriptions[choice])}</strong>
      {on && <div><b style={{ color: "#9ce5cd" }}>{t("presetOn")}</b> {on}</div>}
      {off && <div><b style={{ color: "#ffcab1" }}>{t("presetOff")}</b> {off}</div>}
      {mixedRates && <div>{t("presetRates")}</div>}
      {!changes.length && <div>{t("presetSame")}</div>}
      {choice === "enthusiast" && <div>{t("presetOptional")}</div>}
    </div>
    <div style={{ fontSize: 14, color: "#c5d3df" }}>{t("presetPreserve")}</div>
    {failed && <div role="alert">{t("presetFailed")}</div>}
    <Focusable flow-children="left-right" noFocusRing tabIndex={-1} style={group}>
      <DialogButton ref={apply} data-ac-preset-apply="" style={button} disabled={busy || current.selected === choice}
        onClick={() => void commit()}>{choice === "restore" ? t("restore") :
          current.selected === choice ? t("presetActive") : t("presetApply", { name: t(titles[choice]) })}</DialogButton>
      {!!current.previous && choice !== "restore" && <DialogButton data-ac-preset-undo="" style={button} disabled={busy}
        onClick={() => { setChoice("restore"); requestDeckySteamGamepadFocusAfterMount(apply.current); }}>{t("presetUndo")}</DialogButton>}
    </Focusable>
  </div>;
}

export function PresetLibraryFields({ viewer }: { viewer: string }) {
  const comparisons = useSyncExternalStore(subscribeNativeGlobalStatsPreference, () => readLibraryOption(viewer, "comparisons"));
  const summaries = useSyncExternalStore(subscribeNativeGlobalStatsPreference, () => readLibraryOption(viewer, "summaries"));
  return <>
    <PanelSectionRow><ToggleField label={t("cmpTitle")} description={t("presetCompareHelp")} checked={comparisons}
      highlightOnFocus onChange={value => writeLibraryOption(viewer, "comparisons", value)} /></PanelSectionRow>
    <PanelSectionRow><ToggleField label={t("activitySession")} description={t("presetSummaryHelp")} checked={summaries}
      highlightOnFocus onChange={value => writeLibraryOption(viewer, "summaries", value)} /></PanelSectionRow>
  </>;
}

// Decky mounts the plugin pane only while it is visible. Don't interrupt a game
// on startup, or open a second dialog over a restored settings session.
let showing = false;
export function usePresetWelcome(viewer: string | undefined) {
  useEffect(() => {
    if (!viewer || showing || !presetPromptDue(viewer)) return;
    const timer = setTimeout(() => {
      if (showing || hasActiveDeckyCompactPopup() || viewer !== readDeckySteamShortcutViewer() || !presetPromptDue(viewer)) return;
      showing = true;
      const origin = document.querySelector<HTMLElement>(".gpfocus");
      try {
        openDeckyStandardModal({
          title: "Achievement Companion", closeLabel: t("presetLater"), viewportSafe: true, wide: true,
          fitSteamContent: true, preserveCompactSession: true,
          renderContent: close => <DeckyModalScroll kind="plugin-settings"><PresetPanel viewer={viewer} close={close} /></DeckyModalScroll>,
          onClose: () => {
            showing = false;
            deferPresetPrompt(viewer);
            if (origin?.isConnected) requestDeckySteamGamepadFocusAfterMount(origin);
          },
        });
      } catch { showing = false; }
    }, 350);
    return () => clearTimeout(timer);
  }, [viewer]);
}
