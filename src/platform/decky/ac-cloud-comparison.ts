import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

const reasons = ["unavailable", "limited", "missing", "disabled"] as const;
const peerId = /^AC-[A-F0-9]{20}$/;
const setKey = /^[a-f0-9]{64}$/;
const maxTotal = 8192;

export type ComparisonCommand = { key: string; total: number } & (
  { action: "publish"; bits: string } | { action: "read"; id: string }
);

export type ComparisonResult = { reason: typeof reasons[number] } | { updated: true } | { bits: string };

function hasKeys(value: object, keys: string[]) {
  const actual = Object.keys(value);
  return actual.length === keys.length && keys.every(key => actual.includes(key));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function validBits(value: unknown, total: number): value is string {
  return typeof value === "string" && value.length === total && !/[^01]/.test(value);
}

function normalizeCommand(command: ComparisonCommand): ComparisonCommand {
  if (isRecord(command)) {
    const { action, key, total } = command;
    if (typeof key === "string" && key.length === 64 && setKey.test(key)
      && Number.isSafeInteger(total) && total >= 1 && total <= maxTotal) {
      if (action === "publish" && hasKeys(command, ["action", "key", "total", "bits"]) && validBits(command.bits, total)) {
        return { action, key, total, bits: command.bits };
      }
      if (action === "read" && hasKeys(command, ["action", "id", "key", "total"])
        && typeof command.id === "string" && command.id.length === 23 && peerId.test(command.id)) {
        return { action, id: command.id, key, total };
      }
    }
  }
  throw new Error("Invalid AC comparison request");
}

export async function requestComparison(viewer: string, command: ComparisonCommand): Promise<ComparisonResult> {
  const assertViewer = () => {
    if (!viewer || readDeckySteamShortcutViewer() !== viewer) throw new Error("AC account changed");
  };
  assertViewer();
  const request = normalizeCommand(command);
  const response = await callDeckyBackendMethod<unknown>("ac_cloud_request", "comparison", viewer, request);
  assertViewer();

  if (!isRecord(response) || response["ok"] !== true) throw new Error("AC comparison unavailable");
  const { reason: responseReason, updated, bits } = response;
  if ("reason" in response) {
    const reason = reasons.find(candidate => candidate === responseReason);
    if (reason) return { reason };
  } else if (request.action === "publish") {
    if (updated === true) return { updated: true };
  } else if (validBits(bits, request.total)) {
    return { bits };
  }
  throw new Error("Invalid AC comparison response");
}
