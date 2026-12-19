import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ButtonItem, Focusable } from "@decky/ui";
import { APP_VERSION } from "../../generated/version";
import { DECKY_PSN_NATIVE_DIAGNOSTICS } from "./decky-psn-native-diagnostics-build";
import { useDeckySettings } from "./decky-settings";
import { formatSupportDiagnostic, readSupportDiagnostics, startSupportCapture, stopSupportCapture, subscribeSupportDiagnostics,
  supportProviders, type SupportOutcome } from "./decky-support-diagnostics";
import { readSupportViewportCapture, readSupportViewports, setSupportViewportCapture, subscribeSupportViewports,
  supportViewportSurfaces } from "./decky-viewport-diagnostics";
import { loadDeckySteamHardware, type DeckySteamHardware } from "./decky-steam-hardware";
import { nativeSteamText as t } from "./native-localization";

type DiagnosticsRuntime = {
  readonly SteamClient?: {
    readonly System?: { readonly GetSystemInfo?: () => unknown };
  };
  readonly DeckyPluginLoader?: {
    readonly deckyState?: { readonly _versionInfo?: { readonly current?: unknown } };
  };
};

const systemNames = {
  "steam-deck-lcd": "Steam Deck LCD",
  "steam-deck-oled": "Steam Deck OLED",
  "steam-machine": "Steam Machine",
} as const;

const deviceLabels = {
  "steamos-handheld": "qamDiagnosticsHandheld",
  "steamos-computer": "qamDiagnosticsComputer",
  unknown: "qamDiagnosticsNotAvailable",
} as const;

function formatDevice(kind: DeckySteamHardware["kind"]): string {
  return kind in systemNames
    ? systemNames[kind as keyof typeof systemNames]
    : t(deviceLabels[kind as keyof typeof deviceLabels]);
}

function versionString(value: unknown): string | undefined {
  if (typeof value === "number") return Number.isSafeInteger(value) && value > 0 ? String(value) : undefined;
  if (typeof value !== "string") return undefined;
  const version = value.trim();
  return /^v?\d+(?:\.\d+)*(?:[-+._][a-z0-9]+)*$/iu.test(version) && version.length <= 48 ? version : undefined;
}

async function readSteamVersions(runtime: DiagnosticsRuntime): Promise<{ steamOS?: string; steam?: string }> {
  try {
    const info = await runtime.SteamClient?.System?.GetSystemInfo?.();
    if (typeof info !== "object" || info === null) return {};
    const { sOSName, sOSVersionId, sOSBuildId, nSteamVersion } = info as Record<string, unknown>;
    const isSteamOS = typeof sOSName === "string" && /^SteamOS\b/iu.test(sOSName);
    const version = isSteamOS ? versionString(sOSVersionId) : undefined;
    const build = isSteamOS ? versionString(sOSBuildId) : undefined;
    const steamOS = version !== undefined && build !== undefined && version !== build
      ? [version, build].join(" · ") : version ?? build;
    const steam = versionString(nSteamVersion);
    return { ...(steamOS === undefined ? {} : { steamOS }), ...(steam === undefined ? {} : { steam }) };
  } catch {
    return {};
  }
}

function readViewport(owner: Window) {
  return {
    width: Math.round(owner.visualViewport?.width ?? owner.innerWidth),
    height: Math.round(owner.visualViewport?.height ?? owner.innerHeight),
    ratio: Number(owner.devicePixelRatio.toFixed(2)),
    screenWidth: owner.screen.width,
    screenHeight: owner.screen.height,
  };
}

const surfaceLabels = {
  "quick-access": "qamDiagnosticsSurfaceQam",
  "my-achievements": "qamDiagnosticsSurfaceLibrary",
  "in-game-overlay": "qamDiagnosticsSurfaceInGame",
  dialog: "qamDiagnosticsSurfaceDialog",
} as const;

const outcomeLabels: Record<SupportOutcome, Parameters<typeof t>[0]> = {
  started: "qamDiagnosticsStarted", succeeded: "qamDiagnosticsSucceeded", cached: "qamDiagnosticsCached",
  skipped: "qamDiagnosticsSkipped", failed: "qamDiagnosticsFailed", "not-observed": "qamDiagnosticsNotObserved",
};

export function DeckyDiagnosticsSettings(): JSX.Element {
  const panel = useRef<HTMLDListElement>(null);
  const capturing = useSyncExternalStore(subscribeSupportViewports, readSupportViewportCapture, readSupportViewportCapture);
  const measurements = useSyncExternalStore(subscribeSupportViewports, readSupportViewports, readSupportViewports);
  const support = useSyncExternalStore(subscribeSupportDiagnostics, readSupportDiagnostics, readSupportDiagnostics);
  const capturingAttempt = support.capture === "recording";
  const { theme, nativeSteamLanguage, nativeAchievementLayout } = useDeckySettings();
  const [copyStatus, setCopyStatus] = useState<"qamDiagnosticsCopied" | "qamDiagnosticsCopyFailed">();
  const [hardware, setHardware] = useState<DeckySteamHardware>();
  const [versions, setVersions] = useState<Awaited<ReturnType<typeof readSteamVersions>>>({});
  const [viewport, setViewport] = useState<ReturnType<typeof readViewport>>();
  const [loaderVersion, setLoaderVersion] = useState<string>();
  useEffect(() => {
    let active = true;
    const owner = panel.current?.ownerDocument.defaultView;
    const updateViewport = () => { if (owner != null) setViewport(readViewport(owner)); };
    updateViewport();
    owner?.addEventListener("resize", updateViewport);
    owner?.visualViewport?.addEventListener("resize", updateViewport);
    const runtime = globalThis as DiagnosticsRuntime;
    setLoaderVersion(versionString(runtime.DeckyPluginLoader?.deckyState?._versionInfo?.current));
    void loadDeckySteamHardware().then(result => { if (active) setHardware(result); });
    void readSteamVersions(runtime).then(result => { if (active) setVersions(result); });
    return () => {
      active = false;
      owner?.removeEventListener("resize", updateViewport);
      owner?.visualViewport?.removeEventListener("resize", updateViewport);
    };
  }, []);
  const available = (value: string | undefined) => value ?? t("qamDiagnosticsNotAvailable");
  const rows: readonly (readonly [string, string])[] = [
    [t("qamDiagnosticsDevice"), formatDevice(hardware?.kind ?? "unknown")],
    ["Achievement Companion", APP_VERSION],
    [t("qamDiagnosticsBuild"), t(DECKY_PSN_NATIVE_DIAGNOSTICS ? "qamDiagnosticsBuildPsn" : "qamDiagnosticsBuildStandard")],
    ["SteamOS", available(versions.steamOS)],
    [t("qamDiagnosticsSteamClient"), available(versions.steam)],
    ["Decky Loader", available(loaderVersion)],
    [t("qamDiagnosticsViewport"), available(viewport === undefined ? undefined : t("qamDiagnosticsViewportValue", viewport))],
    [t("qamDiagnosticsDisplay"), available(viewport === undefined ? undefined : t("qamDiagnosticsViewportValue", {
      width: viewport.screenWidth, height: viewport.screenHeight, ratio: viewport.ratio,
    }))],
    [t("qamTheme"), theme],
    [t("nativeAchievementLayout"), nativeAchievementLayout],
    [t("qamLanguage"), nativeSteamLanguage],
  ];
  const surfaceRows = supportViewportSurfaces.map(surface => {
    const value = measurements[surface];
    const parts = value === undefined ? [t("qamDiagnosticsNotAvailable")] : [
      value.area, value.viewport,
      value.contentWidth === undefined ? undefined : `Content width ${value.contentWidth} CSS px`,
      value.scrollHeight === undefined ? undefined : `Scroll height ${value.scrollHeight} CSS px`,
      value.layout === undefined ? undefined : `Layout ${value.layout}`,
      value.style === undefined ? undefined : `Style ${value.style}`,
    ];
    return [t(surfaceLabels[surface]), parts.filter(Boolean).join(" · ")] as const;
  });
  const providerRows = (Object.keys(supportProviders) as (keyof typeof supportProviders)[]).flatMap(provider => {
    const result = support.providers[provider];
    if (result === undefined) return [];
    const when = new Date(result.last.at).toLocaleTimeString();
    return [[supportProviders[provider], `${t(outcomeLabels[result.last.outcome])} · ${when} · ${result.last.detail ?? result.last.operation}`] as const];
  });
  const captureSummary = support.capture === "idle" ? undefined
    : t(capturingAttempt ? "qamDiagnosticsAttemptRecording" : "qamDiagnosticsAttemptFinished", { count: support.events.length });
  async function copySupportInfo() {
    try {
      const clipboard = panel.current?.ownerDocument.defaultView?.navigator.clipboard;
      if (clipboard === undefined) { setCopyStatus("qamDiagnosticsCopyFailed"); return; }
      const current = readSupportDiagnostics();
      const lastResults = (Object.keys(supportProviders) as (keyof typeof supportProviders)[]).flatMap(provider => {
        const result = current.providers[provider];
        return result === undefined ? [`${supportProviders[provider]} · not-observed`] : [
          formatSupportDiagnostic(result.last),
          ...(result.lastLiveSuccessAt === undefined ? [] : [`${supportProviders[provider]} · Last live success ${new Date(result.lastLiveSuccessAt).toISOString()}`]),
          ...(result.lastFailure === undefined || result.last === result.lastFailure ? [] : [`Previous failure · ${formatSupportDiagnostic(result.lastFailure)}`]),
        ];
      });
      const lines = [...rows, ...surfaceRows].map(([label, value]) => `${label}: ${value}`);
      lines.push("", t("qamDiagnosticsProviderResults"), ...lastResults);
      if (current.capture !== "idle") lines.push("", `Capture · ${current.capture}`, ...current.events.map(formatSupportDiagnostic));
      await clipboard.writeText(lines.join("\n"));
      setCopyStatus("qamDiagnosticsCopied");
    } catch { setCopyStatus("qamDiagnosticsCopyFailed"); }
  }

  return <Focusable flow-children="column" data-ac-diagnostics-settings>
    <dl ref={panel} style={{ margin: 0, marginBlockEnd: "0.5rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 16rem), 1fr))",
      columnGap: "1rem" }}>
      {[...(providerRows.length > 0 ? providerRows : [[t("qamDiagnosticsProviderResults"), t("qamDiagnosticsNotObserved")] as const]),
        ...surfaceRows, ...rows].map(([label, value]) => <div key={label} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between",
        alignItems: "baseline", gap: "0.25rem 1rem", padding: "0.35rem 0.5rem", borderBottom: "1px solid #ffffff20" }}>
        <dt>{label}</dt>
        <dd style={{ margin: 0, overflowWrap: "anywhere", textAlign: "end", color: "var(--gpColor-MediumGrey, #b8c5d3)" }}>{value}</dd>
      </div>)}
    </dl>
    <ButtonItem layout="below" onClick={() => void copySupportInfo()}>{t("qamDiagnosticsCopy")}</ButtonItem>
    {copyStatus && <div role="status">{t(copyStatus)}</div>}
    <ButtonItem layout="below" description={t("qamDiagnosticsAttemptHelp")} onClick={capturingAttempt ? stopSupportCapture : startSupportCapture}>
      {t(capturingAttempt ? "qamDiagnosticsStopAttempt" : "qamDiagnosticsStartAttempt")}
    </ButtonItem>
    {captureSummary && <div>{captureSummary}</div>}
    <ButtonItem layout="below" description={t("qamDiagnosticsCaptureHelp")} onClick={() => setSupportViewportCapture(!capturing)}>
      {t(capturing ? "qamDiagnosticsStopCapture" : "qamDiagnosticsStartCapture")}
    </ButtonItem>
  </Focusable>;
}
