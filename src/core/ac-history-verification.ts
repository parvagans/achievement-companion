import type { MilestoneUnlock } from "./ac-milestone-model";

export type HistoryChange = "earned" | "reset" | "revoked" | "corrected";
export type Verification = "local" | "observed" | "provider_verified" | "flagged";
export type VerificationFlag = "invalid-time" | "invalid-total" | "invalid-position" | "completion-mismatch"
  | "position-regression" | "timestamp-conflict";
const online = new Set(["steam", "retroachievements", "psn", "xbox-network", "gog"]);

// Only a matching account's independently confirmed award can corroborate an unlock.
// A local game with community rarity data still has a local unlock source.
export function confirmedBy(event: MilestoneUnlock) {
  const h = event.history;
  if (!h || h.estimated || !online.has(event.provider) || h.verifiedBy !== event.provider || !h.release) return;
  if (event.provider === "steam") return h.release === String(event.appId) ? "steam" : undefined;
  if (!h.account || h.account === "local") return;
  if (event.provider === "retroachievements" && h.mode !== "hardcore" && h.mode !== "softcore") return;
  return event.provider;
}

export function evidence(event: MilestoneUnlock, flags: VerificationFlag[]) {
  const origin = event.history?.origin === "live" ? "live" : "refresh";
  const verifiedBy = flags.length ? undefined : confirmedBy(event);
  const verification: Verification = flags.length ? "flagged" : verifiedBy ? "provider_verified"
    : origin === "live" ? "observed" : "local";
  return { origin, verification, flags, verifiedBy };
}

export function historyFlags(event: MilestoneUnlock, now: number, type: HistoryChange = "earned") {
  const flags: VerificationFlag[] = [];
  if (!Number.isSafeInteger(event.at) || event.at <= 0 || event.at > now + 1500) flags.push("invalid-time");
  const { earned, total } = event.history ?? {};
  if (total !== undefined && (!Number.isSafeInteger(total) || total < 1)) flags.push("invalid-total");
  if (earned !== undefined && (!Number.isSafeInteger(earned) || earned < (type === "earned" || type === "corrected" ? 1 : 0)
    || (total !== undefined && earned > total))) flags.push("invalid-position");
  if (event.completed && earned !== undefined && total !== undefined && earned !== total) flags.push("completion-mismatch");
  return flags;
}
