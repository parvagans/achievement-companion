export const supportProviders = {
  steam: "Steam", retroachievements: "RetroAchievements", psn: "PlayStation Network", "xbox-network": "Xbox Network",
  gog: "GOG", xenia: "Xenia", rpcs3: "RPCS3", shadps4: "shadPS4", pcsx2: "PCSX2",
} as const;
type SupportProvider = keyof typeof supportProviders;
export const supportOutcomes = ["started", "succeeded", "cached", "skipped", "failed", "not-observed"] as const;
export type SupportOutcome = typeof supportOutcomes[number];
const captureLimit = 100;
const captureLifetimeMs = 180_000;
const safeDetails = new Set([
  "changed", "conflict", "created", "separate", "unconfirmed", "linked", "link-failed", "collection-failed", "batch", "stale", "muted", "matched",
  "ok", "ready", "choose-profile", "no-shortcuts", "provider-refresh", "library-scan", "cached-data", "backend-unavailable", "network", "timeout", "rate-limited", "not-found",
  "unavailable", "no-progress", "unauthorized", "disconnected", "reconnect", "cancelled", "invalid-authorization",
  "invalid-key", "forbidden", "invalid-response", "save-failed", "storage-error", "live-steam-viewer-unavailable",
  "invalid-request", "no-profile", "not-installed", "invalid-config", "unmatched", "unchanged", "disabled",
  "already-linked", "configured", "unsupported", "not-eligible", "duplicate", "queue-full", "no-results",
  "begin-sign-in", "finish-sign-in", "manual-sign-in", "cancel-sign-in", "status", "disconnect", "library", "play-history",
  "trophies", "search", "refresh", "history", "achievements", "connect", "begin-auth", "finish-auth", "oauth-begin", "oauth-finish",
  "modal-opened", "host-unavailable", "parent-ready", "browser-created", "waiting-for-bounds", "browser-retry",
  "browser-managed", "browser-direct", "popup-registered", "popup-unregistered", "page-loading", "window-title-ready",
  "navigation-started", "request-started", "page-secure", "page-loaded", "navigation-error", "callback-received",
  "callback-rejected", "browser-closed", "setup-timeout", "page-timeout", "sign-in-timeout", "browser-unavailable",
  "no-page", "excluded-source", "optical-disc", "no-shortcut-context", "existing-link", "conflicting-link",
  "recognized-launch", "other-provider", "needs-launch-metadata", "local-record-mismatch", "recognized-local-record",
  "steam-details-loaded", "recognized-steam-details",
  "unrecognized-launch", "metadata-loaded", "metadata-unavailable", "action-injected", "renderer-unsupported",
  "action-row-missing", "app-mismatch", "open", "close", "account-ready", "account-missing", "results", "empty",
  "invalid-results", "cache-hit", "request-joined", "projected", "projection-failed", "context-changed", "invalid-title", "saved",
  "pane-mounted", "first-row", "first-row-art", "style-ready", "hero-art", "observation-complete", "observation-ended", "long-tasks",
  "load-started", "load-slow", "load-aborted", "query-cache-unavailable", "query-not-published", "query-published", "detected", "display-accepted", "display-unavailable", "rejected",
  "playback-started", "playback-blocked",
]);
const safeOperations = new Set([
  "add-rom", "add-disc", "emulator-updates", "milestone",
  "provider-sync", "library-scan", "shortcut-match", "sign-in", "sign-in-browser", "link-save", "title-search",
  "trophy-sync", "achievement-open", "achievement-view", "native-publication", "profile-scan", "unlock", "toast", "toast-audio",
]);
const safeSurfaces = new Set(["library", "overlay", "play-bar", "qam", "steam-overlay"]);
const safeSites = new Set(["sony-authorization", "sony-sign-in", "callback", "other"]);

interface SupportEvent {
  readonly provider?: SupportProvider;
  readonly operation: string;
  readonly outcome: SupportOutcome;
  readonly detail?: string;
  readonly step?: string;
  readonly surface?: string;
  readonly site?: string;
  readonly durationMs?: number;
  readonly count?: number;
  readonly attemptNo?: number;
  readonly flags?: number;
  readonly at: number;
}
type SupportInput = Omit<SupportEvent, "at" | "provider"> & { readonly provider?: string };
interface ProviderDiagnosticResult {
  readonly last: SupportEvent;
  readonly lastLiveSuccessAt?: number;
  readonly lastFailure?: SupportEvent;
}

interface SupportDiagnostics {
  readonly providers: Partial<Record<SupportProvider, ProviderDiagnosticResult>>;
  readonly capture: "idle" | "recording" | "stopped" | "timed-out" | "full";
  readonly events: readonly SupportEvent[];
}
let state: SupportDiagnostics = { providers: {}, capture: "idle", events: [] };
let captureTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

export function subscribeSupportDiagnostics(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function readSupportDiagnostics(): SupportDiagnostics { return state; }
export function isSupportCaptureActive(): boolean { return state.capture === "recording"; }

function publish(next: SupportDiagnostics): void {
  state = next;
  listeners.forEach(listener => listener());
}
function endCapture(reason: "stopped" | "timed-out" | "full"): void {
  if (!isSupportCaptureActive()) return;
  clearTimeout(captureTimer);
  captureTimer = undefined;
  publish({ ...state, capture: reason });
}
export function startSupportCapture(): void {
  clearTimeout(captureTimer);
  captureTimer = setTimeout(() => endCapture("timed-out"), captureLifetimeMs);
  publish({ ...state, capture: "recording", events: [] });
}
export function stopSupportCapture(): void { endCapture("stopped"); }

function known(provider: string | undefined): SupportProvider | undefined {
  const name = provider === "playstation" ? "psn" : provider;
  return name !== undefined && Object.hasOwn(supportProviders, name) ? name as SupportProvider : undefined;
}
function bounded(key: "durationMs" | "count" | "attemptNo" | "flags", value: number | undefined, max: number) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? { [key]: Math.round(value) } : {};
}

export function recordSupportDiagnostic(input: SupportInput, updateProvider = false, verifiedLive = false): void {
  if (!isSupportCaptureActive() && !updateProvider) return;
  const provider = known(input.provider);
  if (!safeOperations.has(input.operation) || !supportOutcomes.includes(input.outcome) || (input.provider !== undefined && provider === undefined)) return;
  const event: SupportEvent = {
    ...(provider === undefined ? {} : { provider }),
    operation: input.operation, outcome: input.outcome, at: Date.now(),
    ...(input.detail !== undefined && safeDetails.has(input.detail) ? { detail: input.detail } : {}),
    ...(input.step !== undefined && safeDetails.has(input.step) ? { step: input.step } : {}),
    ...(input.surface !== undefined && safeSurfaces.has(input.surface) ? { surface: input.surface } : {}),
    ...(input.site !== undefined && safeSites.has(input.site) ? { site: input.site } : {}),
    ...bounded("durationMs", input.durationMs, 600_000), ...bounded("count", input.count, 100_000),
    ...bounded("attemptNo", input.attemptNo, 10), ...bounded("flags", input.flags, 65535),
  };
  let providers = state.providers;
  if (updateProvider && provider !== undefined && (event.outcome === "succeeded" || event.outcome === "cached" || event.outcome === "failed" || event.outcome === "skipped")) {
    providers = { ...providers, [provider]: {
      ...providers[provider], last: event,
      ...(verifiedLive && event.outcome === "succeeded" ? { lastLiveSuccessAt: event.at } : {}),
      ...(event.outcome === "failed" ? { lastFailure: event } : {}),
    } };
  }
  let events = state.events;
  if (isSupportCaptureActive()) {
    const previous = events.at(-1);
    const { at: _at, ...fields } = event;
    if (previous === undefined || JSON.stringify({ ...previous, at: undefined }) !== JSON.stringify(fields)) events = [...events, event];
  }
  if (providers !== state.providers || events !== state.events) publish({ ...state, providers, events });
  if (state.events.length === captureLimit) endCapture("full");
}

export function providerRequestOutcome(status: string): SupportOutcome {
  if (status === "ok" || status === "ready") return "succeeded";
  if (["disabled", "cancelled", "disconnected", "no-progress", "not-found", "unmatched", "no-profile", "no-shortcuts", "choose-profile"].includes(status)) return "skipped";
  return "failed";
}

export function formatSupportDiagnostic(event: SupportEvent): string {
  return [
    new Date(event.at).toISOString(), event.provider === undefined ? "Steam UI" : supportProviders[event.provider],
    event.operation, event.step, event.outcome, event.detail, event.surface, event.site,
    event.attemptNo === undefined ? undefined : `attempt ${event.attemptNo}`,
    event.durationMs === undefined ? undefined : `${event.durationMs} ms`,
    event.count === undefined ? undefined : `count ${event.count}`,
    event.flags === undefined ? undefined : `flags ${event.flags}`,
  ].filter(Boolean).join(" · ");
}
