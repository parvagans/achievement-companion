import { nativeSteamText as t, type NativeSteamMessage } from "./native-localization";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { getDeckyAccountRevision } from "./decky-account-revision";
import { deckyDiagnosticLogger } from "./decky-diagnostic-logger";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

export type DeckyOpticalDiscMatch =
  | { readonly status: "ready"; readonly title: string; readonly proof: string; readonly savedTitle?: string }
  | { readonly status: "unavailable"; readonly message: string; readonly savedTitle?: string };

const listeners = new Set<(appId: number) => void>();

type OpticalShortcutDetails = { readonly strShortcutExe?: string; readonly strShortcutLaunchOptions?: string };
type OpticalShortcutProvider = "retroachievements" | "rpcs3";

function readShortcutCommand(details: OpticalShortcutDetails | undefined) {
  const command = details?.strShortcutExe ?? "";
  const options = details?.strShortcutLaunchOptions ?? "";
  const exe = command.trim().match(/^(?:"([^"]+)"|'([^']+)'|(\S+))/u);
  const name = (exe?.[1] ?? exe?.[2] ?? exe?.[3])?.split(/[\\/]/u).at(-1);
  const args = [command.slice(exe?.[0]?.length ?? 0), options].join(" ");
  return { name, args };
}

function isPcsx2Command({ name, args }: ReturnType<typeof readShortcutCommand>): boolean {
  return /^pcsx2(?:[-_][a-z0-9._-]+|\.(?:sh|appimage))?$/iu.test(name ?? "")
    || (name?.toLowerCase() === "flatpak" && /(?:^|\s)net\.pcsx2\.PCSX2(?=$|\s)/u.test(args));
}

export function isDeckyPcsx2Shortcut(details: OpticalShortcutDetails | undefined): boolean {
  return isPcsx2Command(readShortcutCommand(details));
}

export function getDeckyOpticalDiscShortcutProvider(details: OpticalShortcutDetails | undefined): OpticalShortcutProvider | undefined {
  const command = readShortcutCommand(details);
  const { name, args } = command;
  const canonicalDrive = /(?:^|[ "'\t])\/dev\/sr[0-9]{1,4}(?=$|[ "'\t])/u.test(args);
  const flatpak = name?.toLowerCase() === "flatpak";
  if (isPcsx2Command(command)) {
    const alias = /(?:^|[ "'\t])\/dev\/(?:(?:cdrom|cdrw|dvd|dvdrw)[0-9]{0,4}|disk\/by-(?:id|path)\/[a-zA-Z0-9._:+-]{1,255})(?=$|[ "'\t])/u.test(args);
    return canonicalDrive || alias ? "retroachievements" : undefined;
  }
  const rpcs3 = /^rpcs3(?:[-_][a-z0-9._-]+|\.(?:sh|appimage))?$/iu.test(name ?? "")
    || (flatpak && /(?:^|\s)net\.rpcs3\.RPCS3(?=$|\s)/u.test(args));
  return canonicalDrive && rpcs3 ? "rpcs3" : undefined;
}

export function isDeckyOpticalDiscShortcut(details: OpticalShortcutDetails): boolean {
  return getDeckyOpticalDiscShortcutProvider(details) !== undefined;
}

export async function verifyDeckyPs2DiscLaunch(appId: number, steamId64: string): Promise<string | undefined> {
  const result = await callDeckyBackendMethod<{ status?: string; romHash?: string }>("optical_disc_match", {
    appId: String(appId), operation: "verify-ps2-launch", steamId64,
  });
  if (result?.status !== "verified" || typeof result.romHash !== "string" || !/^[a-f0-9]{32}$/u.test(result.romHash)) return undefined;
  const { findDeckyPs2DiscMatch } = await import("./decky-game-page-achievement-summary");
  return (await findDeckyPs2DiscMatch(result.romHash))?.gameId;
}

export function subscribeDeckyOpticalDiscMatch(listener: (appId: number) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export async function getDiscTitle(identity: unknown): Promise<string | undefined> {
  if (typeof identity !== "object" || identity === null) return undefined;
  const record = identity as Record<string, unknown>;
  if (typeof record["title"] === "string" && record["title"].trim() !== "") return record["title"];
  const hash = record["romHash"];
  if (typeof hash !== "string" || !/^[a-f0-9]{32}$/u.test(hash)) return undefined;
  try {
    const { findDeckyPs2DiscMatch } = await import("./decky-game-page-achievement-summary");
    return (await findDeckyPs2DiscMatch(hash))?.title;
  } catch {
    return undefined;
  }
}

export const discReadMessages = new Map<string, NativeSteamMessage>([
  ["steam-account-unavailable", "discAccount"],
  ["shortcut-unrecognized", "discShortcut"],
  ["shortcut-changed", "discShortcutChanged"],
  ["drive-not-found", "discDriveMissing"],
  ["drive-changed", "discDriveChanged"],
  ["drive-access-denied", "discDriveDenied"],
  ["invalid-optical-device", "discDriveInvalid"],
  ["drive-busy", "discDriveBusy"],
  ["drive-unreadable", "discDriveUnreadable"],
  ["disc-empty", "discEmpty"],
  ["disc-unreadable", "discPs3Unreadable"],
  ["ps3-disc-layout-unverified", "discPs3Layout"],
  ["ps3-disc-key-unavailable", "discPs3KeyMissing"],
  ["ps3-disc-key-unverified", "discPs3KeyInvalid"],
  ["ps3-disc-sfo-unverified", "discPs3Metadata"],
  ["ps3-disc-boot-unverified", "discPs3Boot"],
  ["ps3-disc-trophy-pack-unverified", "discPs3Trophies"],
  ["ps3-disc-read-timeout", "discPs3Timeout"],
  ["ambiguous-trophy-set", "discPs3MultipleSets"],
  ["ps3-trophy-set-unavailable", "discPs3NoSet"],
  ["native-helper-missing", "discPs2HelperMissing"],
  ["native-helper-not-executable", "discPs2HelperInvalid"],
  ["native-helper-timeout", "discPs2Timeout"],
]);

export async function readDeckyOpticalDiscMatch(appId: string): Promise<DeckyOpticalDiscMatch> {
  const account = getDeckyAccountRevision("retroachievements");
  const steamId64 = readDeckySteamShortcutViewer();
  let response: Record<string, unknown> | undefined;
  try {
    response = await callDeckyBackendMethod<Record<string, unknown> | undefined>("optical_disc_match", {
      appId, operation: "probe", ...(steamId64 !== undefined ? { steamId64 } : {}),
    });
  } catch {
    void deckyDiagnosticLogger.record({
      event: "resource_refresh_failed", resource: "optical-disc-probe", entryPoint: "native-game-page", appId, errorKind: "backend-call-failed",
    });
    return { status: "unavailable", message: t("discReaderUnavailable") };
  }
  const [title, saved] = await Promise.all([getDiscTitle(response?.["identity"]), getDiscTitle(response?.["saved"])]);
  if (steamId64 !== readDeckySteamShortcutViewer()) {
    return { status: "unavailable", message: t("discSteamChanged") };
  }
  if (account !== getDeckyAccountRevision("retroachievements")) {
    return { status: "unavailable", message: t("discRaChanged") };
  }
  const savedTitle = saved ?? (response?.["saved"] ? t("discSaved") : undefined);
  const extra = savedTitle === undefined ? {} : { savedTitle };
  const proof = response?.["proof"];
  if (response?.["status"] === "verified" && title !== undefined && typeof proof === "string") {
    return { status: "ready", title, proof, ...extra };
  }
  const reason = response?.["reason"];
  const message = typeof reason === "string" ? discReadMessages.get(reason) : undefined;
  return { status: "unavailable", ...extra,
    message: response?.["status"] === "verified"
      ? t("discPs2NoMatch")
      : t(message ?? "discNoMatch"),
  };
}

// Steam may publish a new shortcut to the library before writing shortcuts.vdf.
export async function linkNewDisc(id: number, viewer: string, identity: unknown): Promise<boolean> {
  const appId = String(id);
  for (const delay of [0, 300, 700, 1500]) {
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    if (viewer !== readDeckySteamShortcutViewer()) return false;
    const result = await callDeckyBackendMethod<{ status: string; reason?: string; proof?: string; saved?: unknown }>(
      "optical_disc_match", { operation: "probe", appId, steamId64: viewer, expectedIdentity: identity });
    if (result?.reason === "shortcut-unrecognized") continue;
    if (result?.status !== "verified" || !result.proof || result.saved || viewer !== readDeckySteamShortcutViewer()) return false;
    await saveDeckyOpticalDiscMatch(appId, { proof: result.proof });
    return true;
  }
  return false;
}

export async function saveDeckyOpticalDiscMatch(
  appId: string,
  match: { readonly proof: string },
): Promise<void> {
  const steamId64 = readDeckySteamShortcutViewer();
  const response = await callDeckyBackendMethod<{ readonly status?: string }>("optical_disc_match", {
    appId, operation: "save", proof: match.proof, ...(steamId64 !== undefined ? { steamId64 } : {}),
  });
  if (response?.status !== "saved") throw new Error("Could not save the disc match. Read the disc and try again.");
  for (const listener of listeners) listener(Number(appId));
}

export async function clearDeckyOpticalDiscMatch(appId: string): Promise<void> {
  const steamId64 = readDeckySteamShortcutViewer();
  const response = await callDeckyBackendMethod<{ readonly status?: string }>("optical_disc_match", {
    appId, operation: "clear", ...(steamId64 !== undefined ? { steamId64 } : {}),
  });
  if (response?.status !== "cleared") throw new Error("Could not clear the disc match.");
  for (const listener of listeners) listener(Number(appId));
}
