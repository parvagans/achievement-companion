import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { endAcCloudSessions } from "./ac-cloud-sync";

export type AccountCommand = { action: "read" | "stopAll" | "beginDelete" | "cancelDelete" | "delete" | "export" }
  | { action: "revoke"; device: string };
export type AcCloudDevice = {
  id: string; current: boolean; expiresAt: number; access: "sync" | "import" | "off";
};
export type AccountResult = {
  devices?: AcCloudDevice[]; moreDevices?: boolean; deletion?: "pending" | "verified" | "none";
  signInUrl?: string; path?: string; count?: number; revoked?: boolean;
};

function validDevice(device: AcCloudDevice) {
  return device && typeof device.id === "string" && /^[a-f0-9]{16}$/.test(device.id)
    && typeof device.current === "boolean" && Number.isSafeInteger(device.expiresAt)
    && device.expiresAt > 0 && device.expiresAt <= 8.64e15 && ["sync", "import", "off"].includes(device.access);
}

export async function accountRequest(viewer: string, command: AccountCommand): Promise<AccountResult> {
  const assertViewer = () => {
    if (readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  };
  assertViewer();
  if (command.action === "stopAll" || command.action === "delete") {
    await endAcCloudSessions(viewer, command.action, assertViewer);
    assertViewer();
    return { revoked: true };
  }
  const value = await callDeckyBackendMethod<AccountResult & { ok: boolean; updated?: boolean }>(
    "ac_cloud_request", "account", viewer, command);
  assertViewer();
  if (!value?.ok) throw new Error("AC account unavailable");
  switch (command.action) {
    case "read":
      if (Array.isArray(value.devices) && value.devices.length <= 32 && value.devices.every(validDevice)
        && value.devices.filter(device => device.current).length === 1
        && new Set(value.devices.map(device => device.id)).size === value.devices.length
        && typeof value.moreDevices === "boolean" && ["pending", "verified", "none"].includes(value.deletion ?? "")) {
        return value;
      }
      break;
    case "export":
      if (typeof value.path === "string" && value.path.length && Number.isSafeInteger(value.count) && value.count! >= 0) return value;
      break;
    case "revoke":
      if (value.revoked === true) return value;
      break;
    case "cancelDelete":
      if (value.deletion === "none") return value;
      break;
    case "beginDelete": {
      if (value.deletion === "verified") return value;
      if (!value.signInUrl) break;
      const url = new URL(value.signInUrl);
      if (url.origin === "https://steamcommunity.com" && url.pathname === "/openid/login" && !url.username && !url.password) return value;
      break;
    }
  }
  throw new Error("Invalid AC account response");
}
