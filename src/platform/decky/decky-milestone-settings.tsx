import { EMULATOR_TOAST_CONSOLES, type EmulatorToastConsole } from "@core/settings";
import { consoleLabels, ToastDropdown } from "./decky-emulator-toast-settings";
import { showEmulatorConsoleToast } from "./providers/emulator-toast-styles";
import type { ToastNotification } from "@decky/api";
import { ButtonItem, Field, PanelSection, ToggleField } from "@decky/ui";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NATIVE_QAM_FIELD_INDENT } from "./decky-native-provider-menu-button";
import { nativeSteamText as t } from "./native-localization";
import { milestoneSymbols, milestoneLabels } from "./decky-milestone-labels";
import { MilestoneTransferSettings } from "./decky-milestone-transfer-settings";
import { openMilestoneHistory } from "./decky-milestone-stats";
import { showSteamAchievement } from "./decky-steam-achievement-toast";
import { emptyMilestones, milestoneEnabled, milestoneKinds, milestoneRevision, milestoneWeek, setMilestoneEnabled,
  subscribeMilestones, type MilestoneKind } from "./decky-milestones";

const help = { first: "mileFirstHelp", rare: "mileRareHelp", ultra: "mileUltraHelp", personal: "milePersonalHelp", streak: "mileGoal" } as const;

function sampleArt(kind: MilestoneKind) {
  const { color, path, rule, facets, cut } = milestoneSymbols[kind];
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><defs><radialGradient id="a">'
    + '<stop stop-color="' + color + '"/><stop offset="1" stop-color="#0d1432"/></radialGradient></defs>'
    + '<rect width="36" height="36" fill="url(#a)"/><circle cx="18" cy="18" r="15" fill="none" stroke="#fff4"/>'
    + '<g transform="translate(6 6)"><path fill="' + color + '" fill-rule="' + (rule ?? "nonzero") + '" d="' + path + '"/>'
    + (facets ? '<path stroke="#10142b" stroke-width="1" fill="none" d="' + facets + '"/>' : "")
    + (cut ? '<path fill="#10142b" d="' + cut + '"/>' : "") + '</g></svg>');
}

function sample(kind: MilestoneKind) {
  return {
    kind, count: kind === "streak" ? 3 : kind === "personal" ? 500 : 1,
    rate: kind === "rare" ? 3.2 : kind === "ultra" ? 0.4 : undefined,
    title: t("steamToastSampleEarned"), game: t("steamToastSampleGame"),
  };
}

function sampleHistory() {
  const now = Date.now();
  openMilestoneHistory({
    ...emptyMilestones(), tracked: 500, run: 3, record: 5, week: milestoneWeek(now),
    recent: milestoneKinds.map((kind, i) => ({ ...sample(kind), provider: "steam", at: now - i * 86400000 })),
  });
}

export function DeckyMilestoneSettings() {
  useSyncExternalStore(subscribeMilestones, milestoneRevision);
  const [source, setSource] = useState<"steam" | EmulatorToastConsole>("steam");
  const active = useRef<ToastNotification>();
  const sequence = useRef(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => {
    sequence.current++;
    active.current?.dismiss();
  }, []);
  async function preview(kind: MilestoneKind) {
    const id = ++sequence.current;
    const current = () => sequence.current === id;
    active.current?.dismiss();
    active.current = undefined;
    setFailed(false);
    const example = sample(kind);
    try {
      const shown = source === "steam" ? await showSteamAchievement({
        ...example, art: sampleArt(kind), appId: 0, id: "preview", unlockedAt: 0, milestone: example, globalRate: example.rate,
        firstTotal: kind === "first" ? 48 : undefined,
      }, current, true) : await showEmulatorConsoleToast(source, {
        title: example.title, art: sampleArt(kind), milestone: example, globalRate: example.rate, completed: false,
        ...(source === "xenia" ? { gamerscore: 20 } : source === "pcsx2" ? { points: 10 } : { grade: "gold" as const }),
      }, current, "ac");
      if (!current()) shown?.dismiss();
      else {
        active.current = shown;
        setFailed(!shown);
      }
    } catch { if (current()) setFailed(true); }
  }
  return <PanelSection>
    <ToggleField label={t("mileEnable")} description={t("mileEnableHelp")} checked={milestoneEnabled()}
      indentLevel={NATIVE_QAM_FIELD_INDENT} onChange={value => { setMilestoneEnabled("all", value); }} />
    {milestoneEnabled() && <>
    <Field description={t("mileScope")} />
    <ButtonItem layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT} onClick={() => openMilestoneHistory()}>{t("mileHistory")}</ButtonItem>
    {milestoneKinds.map(kind => <ToggleField key={kind} label={t(milestoneLabels[kind])} description={t(help[kind])}
      indentLevel={NATIVE_QAM_FIELD_INDENT} checked={milestoneEnabled(kind)} onChange={value => { setMilestoneEnabled(kind, value); }} />)}
    <MilestoneTransferSettings />
    <Field description={t("mileDemo")} />
    <ToastDropdown native label="milePreviewSource" value={source} options={["steam", ...EMULATOR_TOAST_CONSOLES]}
      labels={{ steam: "steamToastStyleSteam", ...consoleLabels }} select={setSource} />
    {failed && <Field description={t("emulatorToastPreviewFailed")} />}
    {milestoneKinds.map(kind => <ButtonItem key={kind} layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT}
      onClick={() => { void preview(kind); }}>{t("milePreview", { name: t(milestoneLabels[kind]) })}</ButtonItem>)}
    <ButtonItem layout="below" indentLevel={NATIVE_QAM_FIELD_INDENT} onClick={sampleHistory}>
      {t("milePreview", { name: t("mileHistory") })}
    </ButtonItem>
    </>}
  </PanelSection>;
}
