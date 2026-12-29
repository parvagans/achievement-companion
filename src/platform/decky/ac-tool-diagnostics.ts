import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { recordSupportDiagnostic } from "./decky-support-diagnostics";

export function toolEvent(operation: "add-rom" | "add-disc" | "emulator-updates" | "milestone", detail: string,
  counts: { count?: number; total?: number; delaySeconds?: number } = {}) {
  const outcome = ["failed", "unconfirmed", "link-failed", "collection-failed", "display-unavailable"].includes(detail)
    ? "failed" : ["cancelled", "duplicate", "conflict", "muted", "stale", "separate", "changed"].includes(detail)
      ? "skipped" : detail === "detected" ? "started" : "succeeded";
  recordSupportDiagnostic({ operation, outcome, detail, count: counts.count ?? 0 });
  void callDeckyBackendMethod("ac_tool_event", { operation, outcome: detail, ...counts }).catch(() => undefined);
}
