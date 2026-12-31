import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { steamActivityActor } from "./decky-native-retroachievements-activity-model";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

export type AcPlayerStats = { unlocks: number; completions: number; streak: number };
export type AcProfile = { id: string; name: string | null; prompted: boolean; revision: number; level?: number; sprintBadge?: true; stats?: AcPlayerStats };
type Request = { action: "read"; stats?: true } | { action: "ensure" | "later" } | { action: "rename"; name: string; revision: number };
type Result = { profile: AcProfile | null; reason?: undefined }
  | { reason: "blocked" | "invalid" | "taken" }
  | { reason: "limited"; retryAt: number }
  | { reason: "stale"; profile: AcProfile | null };

export function steamDisplayName(viewer: string) {
  const store = (globalThis as { friendStore?: Parameters<typeof steamActivityActor>[0] }).friendStore;
  const actor = steamActivityActor(store, viewer);
  return "actorName" in actor && typeof actor.actorName === "string" ? actor.actorName : undefined;
}

export function validAcName(name: string) {
  return name.length >= 2 && name.length <= 20 && !/[^a-zA-Z0-9_]/.test(name) && /[a-zA-Z]/.test(name);
}

export function validAcPlayerStats(value: unknown): value is AcPlayerStats {
  if (!value || typeof value !== "object" || Object.keys(value).length !== 3) return false;
  const stats = value as Record<string, unknown>;
  return [stats["unlocks"], stats["completions"], stats["streak"]].every(count =>
    typeof count === "number" && Number.isSafeInteger(count) && count >= 0);
}

export async function requestAcProfile(viewer: string, request: Request): Promise<Result> {
  const changed = () => readDeckySteamShortcutViewer() !== viewer;
  if (changed()) throw new Error("AC account changed");
  const response = await callDeckyBackendMethod<{
    ok?: boolean; reason?: string; retryAt?: number; profile?: AcProfile | null;
  }>("ac_cloud_request", "profile", viewer, request);
  if (!response?.ok || changed()) throw new Error("AC profile unavailable");
  const { reason, profile, retryAt } = response;
  if (reason === "invalid" || reason === "blocked" || reason === "taken") return { reason };
  if (reason === "limited" && typeof retryAt === "number" && Number.isSafeInteger(retryAt)) return { reason, retryAt };
  if (reason !== undefined && reason !== "stale") throw new Error("Unknown AC profile response");
  if (profile !== null && (!profile || typeof profile.id !== "string" || !/^AC-[A-F0-9]{20}$/.test(profile.id)
    || !(profile.name === null || (typeof profile.name === "string" && validAcName(profile.name)))
    || (profile.level !== undefined && (!Number.isSafeInteger(profile.level) || profile.level < 1 || profile.level > 1 + Math.floor(Number.MAX_SAFE_INTEGER / 250)))
    || (profile.sprintBadge !== undefined && profile.sprintBadge !== true)
    || (profile.stats !== undefined && !validAcPlayerStats(profile.stats))
    || !Number.isSafeInteger(profile.revision) || profile.revision < 0 || typeof profile.prompted !== "boolean")) {
    throw new Error("Invalid AC profile response");
  }
  return reason ? { reason, profile } : { profile };
}
