import { isSupportCaptureActive, providerRequestOutcome, recordSupportDiagnostic, type SupportOutcome } from "./decky-support-diagnostics";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { DECKY_PSN_NATIVE_DIAGNOSTICS } from "./decky-psn-native-diagnostics-build";

type PsnNativeStage = "shortcut" | "play-bar" | "match-dialog" | "psn-request" | "search" | "trophies" | "link-save"
  | "psn-browser" | "psn-network-probe" | "achievement-open" | "achievement-view";

interface DiagnosticFields {
  readonly appId?: number | undefined;
  readonly count?: number | undefined;
  readonly durationMs?: number;
  readonly flags?: number;
  readonly surface?: "library" | "overlay" | "play-bar" | "qam";
  readonly platform?: "PS3" | "PS4" | "PS5" | undefined;
  readonly operation?: string;
  readonly width?: number;
  readonly height?: number;
  readonly scalePercent?: number;
  readonly errorCode?: number | undefined;
  readonly attemptNo?: number;
  readonly site?: "sony-authorization" | "sony-sign-in" | "callback" | "other" | undefined;
}

const seen = new Set<string>();
let recorded = 0;

export function tracePsnNativeDiagnostic(stage: PsnNativeStage, outcome: string, fields: DiagnosticFields = {}, dedupe = false): void {
  if ((stage === "psn-request" || isSupportCaptureActive()) && stage !== "psn-network-probe") {
    const signIn = fields.operation !== undefined && /(?:sign-in|disconnect)/u.test(fields.operation);
    const operation = stage === "psn-request" ? (signIn ? "sign-in" : "provider-sync")
      : stage === "psn-browser" ? "sign-in-browser" : stage === "link-save" ? "link-save"
      : stage === "trophies" ? "trophy-sync" : stage === "search" ? "title-search"
      : stage.startsWith("achievement-") ? stage : "shortcut-match";
    const result: SupportOutcome = stage === "psn-request" ? providerRequestOutcome(outcome)
      : /(?:unavailable|timeout|rejected|failed|unsupported|missing|invalid)/u.test(outcome) ? "failed"
      : outcome === "navigation-error" ? fields.errorCode === -3 ? "skipped" : "failed"
      : outcome === "cache-hit" ? "cached"
      : /^(?:saved|projected|page-loaded|callback-received|results|action-injected|recognized-launch|recognized-local-record|recognized-steam-details|.*-ready|first-row(?:-art)?|hero-art)$/u.test(outcome)
        ? "succeeded" : outcome === "empty" || outcome === "disconnected" || outcome === "browser-closed" ? "skipped"
        : outcome.startsWith("observation-") ? fields.flags === 15 ? "succeeded" : "not-observed" : "started";
    const { surface, durationMs, count, site, attemptNo, flags } = fields;
    const provider = stage === "achievement-view" || stage === "achievement-open" ? undefined : "psn";
    const sync = stage === "psn-request" && fields.operation !== "status" && fields.operation !== "begin-sign-in" &&
      fields.operation !== "cancel-sign-in" && fields.operation !== "disconnect" && fields.operation !== "search";
    queueMicrotask(() => recordSupportDiagnostic(
      { ...(provider === undefined ? {} : { provider }), operation, outcome: result, detail: outcome,
        ...(fields.operation === undefined ? {} : { step: fields.operation }),
        ...(surface === undefined ? {} : { surface }), ...(durationMs === undefined ? {} : { durationMs }),
        ...(count === undefined ? {} : { count }), ...(site === undefined ? {} : { site }),
        ...(attemptNo === undefined ? {} : { attemptNo }), ...(flags === undefined ? {} : { flags }) },
      sync, false,
    ));
  }
  if (!DECKY_PSN_NATIVE_DIAGNOSTICS || recorded >= 1500) return;
  if (dedupe) {
    const key = JSON.stringify([stage, outcome, fields]);
    if (seen.has(key)) return;
    if (seen.size >= 256) seen.clear();
    seen.add(key);
  }
  recorded++;
  // Steam calls some of these points from render. Do not start a Decky request there.
  queueMicrotask(() => {
    void callDeckyBackendMethod("record_psn_native_diagnostic", { stage, outcome, ...fields }).catch(() => undefined);
  });
}

export function probeDeckyPsnBrowserNetwork(): void {
  if (!DECKY_PSN_NATIVE_DIAGNOSTICS) return;
  tracePsnNativeDiagnostic("psn-network-probe", "dispatched", { surface: "qam" });
  void callDeckyBackendMethod("run_psn_browser_network_diagnostic").catch(() => {
    tracePsnNativeDiagnostic("psn-network-probe", "dispatch-failed", { surface: "qam" });
  });
}

const playStationPlatforms = { ps3: "PS3", ps4: "PS4", ps5: "PS5" } as const;

export function observePsnNativeAchievementLoad(pane: HTMLElement, appId: number, overlay: boolean): () => void {
  const view = pane.ownerDocument.defaultView;
  if (view === null) return () => undefined;
  const started = view.performance.now();
  const scope = (overlay ? pane.parentElement : undefined) ?? pane;
  const fields = { appId, surface: overlay ? "overlay" : "library",
    width: view.innerWidth, height: view.innerHeight, scalePercent: Math.round(view.devicePixelRatio * 100) } as const;
  const startedEvent = () => ({ ...fields, durationMs: view.performance.now() - started });
  let flags = 0;
  let frame: number | undefined;
  let timeout: number | undefined;
  let finished = false;
  let longTasks = 0;
  let longestTask = 0;
  const taskObserver = view.PerformanceObserver?.supportedEntryTypes.includes("longtask")
    ? new view.PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.startTime < started) continue;
        longTasks++;
        longestTask = Math.max(longestTask, entry.duration);
      }
    }) : undefined;
  taskObserver?.observe({ type: "longtask" });

  const finish = (outcome: "observation-complete" | "observation-ended") => {
    if (finished) return;
    finished = true;
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    view.clearTimeout(timeout);
    observer.disconnect();
    taskObserver?.disconnect();
    scope.removeEventListener("load", schedule, true);
    tracePsnNativeDiagnostic("achievement-view", outcome, { ...startedEvent(), flags });
    tracePsnNativeDiagnostic("achievement-view", "long-tasks", { ...fields, count: longTasks, durationMs: longestTask });
  };
  const measure = () => {
    frame = undefined;
    const row = pane.querySelector("[data-tableindex], [data-ac-native-locked-achievement]");
    if (row !== null && (flags & 1) === 0) {
      flags |= 1;
      tracePsnNativeDiagnostic("achievement-view", "first-row", startedEvent());
    }
    const rowImage = row?.querySelector("img");
    if (rowImage?.naturalWidth && (flags & 2) === 0) {
      flags |= 2;
      tracePsnNativeDiagnostic("achievement-view", "first-row-art", startedEvent());
    }
    const hero = scope.querySelector("[data-ac-native-achievement-hero]");
    if (hero !== null && (flags & 4) === 0) {
      flags |= 4;
      const style = hero.getAttribute("data-ac-native-achievement-hero") as keyof typeof playStationPlatforms;
      tracePsnNativeDiagnostic("achievement-view", "style-ready", { ...startedEvent(), platform: playStationPlatforms[style] });
    }
    const heroImage = hero?.getAttribute("data-ac-native-achievement-hero") === "steam"
      ? hero.querySelector<HTMLImageElement>(".ac-steam-achievement-title-art:not([hidden]) img")
      : hero?.querySelector<HTMLImageElement>(".ac-native-hero-art");
    if (heroImage?.naturalWidth && (flags & 8) === 0) {
      flags |= 8;
      tracePsnNativeDiagnostic("achievement-view", "hero-art", startedEvent());
    }
    if (flags === 15) {
      observer.disconnect();
      scope.removeEventListener("load", schedule, true);
    }
  };
  function schedule(): void {
    if (!finished && frame === undefined) frame = view?.requestAnimationFrame(measure);
  }
  const observer = new view.MutationObserver(schedule);
  observer.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "src"] });
  scope.addEventListener("load", schedule, true);
  tracePsnNativeDiagnostic("achievement-view", "pane-mounted", fields);
  timeout = view.setTimeout(() => finish("observation-complete"), 10_000);
  schedule();
  return () => finish("observation-ended");
}
