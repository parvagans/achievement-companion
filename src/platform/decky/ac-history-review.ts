import { auditHistory } from "./ac-history-integrity";
import type { Verification } from "@core/ac-history-verification";

// Count event evidence, not current ownership. A reset followed by a new unlock is two events.
export async function reviewHistory(viewer: string) {
  const events = new Map<string, Verification | "imported">();
  let rejected = 0;
  // Compound keys visit unlock_events before verification in the same read snapshot.
  const audit = await auditHistory(viewer, ({ kind, key, data }, legacy) => {
    if (kind === "unlock_events" && (data?.type === "earned" || data?.type === "corrected")) {
      const status = data.verification;
      events.set(key, status === "flagged" ? "flagged" : legacy || data.origin === "imported" ? "imported"
        : status === "provider_verified" || status === "observed" ? status : "local");
    }
    if (kind !== "verification" || legacy) return;
    if (data?.verification === "flagged") {
      if (events.has(data.eventId)) events.set(data.eventId, "flagged");
      else rejected++;
    } else if (data?.verification === "provider_verified" && events.has(data.eventId)
      && events.get(data.eventId) !== "flagged") events.set(data.eventId, "provider_verified");
  });
  const counts = { local: 0, observed: 0, provider_verified: 0, imported: 0, flagged: rejected };
  for (const status of events.values()) counts[status]++;
  return { ...audit, counts };
}
