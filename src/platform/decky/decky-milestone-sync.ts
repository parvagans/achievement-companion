import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";
import { mergeMilestones } from "./decky-milestone-merge";
import { milestoneEnabled, readMilestones, saveMilestoneHistory, subscribeMilestones, type MilestoneState } from "./decky-milestones";

type Options = { device: string; folder: string; enabled: boolean };
type Result = { ok: boolean; states?: MilestoneState[]; name?: string; published?: boolean };
type Status = { message: "mileBusy" | "mileFailed" | "mileSynced" | "mileSaved" | "mileRestored"; detail?: string };
const key = (viewer: string) => "achievement-companion:milestone-sync:" + viewer;
const statuses = new Map<string, Status>();
const listeners = new Set<() => void>();
export function subscribeTransfer(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const transferStatus = (viewer: string) => statuses.get(viewer);
function status(viewer: string, value: Status) {
  statuses.set(viewer, value);
  listeners.forEach(listener => listener());
}
export function syncOptions(viewer: string): Options | undefined {
  try {
    const saved = JSON.parse(readDeckyStorageText(key(viewer)) ?? "null");
    if (typeof saved?.device === "string" && /^[a-f0-9]{32}$/u.test(saved.device)
        && typeof saved.folder === "string" && saved.folder.startsWith("/") && typeof saved.enabled === "boolean") return saved;
  } catch { /* Corrupt preferences must never enable sync. */ }
  return undefined;
}

function deviceId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, "0")).join("");
}

export function configureSync(viewer: string, folder: string, enabled: boolean) {
  if (!folder || viewer !== readDeckySteamShortcutViewer()) return;
  const device = syncOptions(viewer)?.device ?? deviceId();
  if (!writeDeckyStorageTextPreservingExisting(key(viewer), JSON.stringify({ folder, enabled, device }))) {
    status(viewer, { message: "mileFailed" });
    return;
  }
  statuses.delete(viewer);
  listeners.forEach(listener => listener());
  if (enabled) void transferMilestones(viewer, "sync", folder);
}

const busy = new Set<string>();
let generation = 0;
export async function transferMilestones(viewer: string, action: "sync" | "backup" | "restore", path: string) {
  const options = syncOptions(viewer);
  const automatic = action === "sync";
  const epoch = generation;
  const current = () => {
    if (epoch !== generation || viewer !== readDeckySteamShortcutViewer() || !milestoneEnabled()) return false;
    const active = syncOptions(viewer);
    return !automatic || (active?.enabled && active.folder === path && active.device === options?.device);
  };
  if (busy.has(viewer) || !current()) return;
  busy.add(viewer);
  const device = options?.device ?? deviceId();
  const send = async (operation: string, history: MilestoneState) => {
    const result = await callDeckyBackendMethod<Result>("transfer_milestones", operation, viewer, path, device, history);
    if (!result?.ok) throw Error("Transfer unavailable");
    return result;
  };
  try {
    if (!automatic || !transferStatus(viewer)) status(viewer, { message: "mileBusy" });
    const before = readMilestones(viewer);
    // Validate local progress before exporting it to another device.
    mergeMilestones([before]);
    const result = await send(action, before);
    if (!current()) return;
    if (action === "backup") {
      status(viewer, { message: "mileSaved", detail: path + "/" + result.name });
      return;
    }
    if (!result.states || (!automatic && result.states.length !== 1)) throw Error("Missing history");
    // Include local unlocks that arrived while Decky was reading the folder.
    const local = readMilestones(viewer);
    const merged = result.states.length ? mergeMilestones([local, ...result.states]) : local;
    if (result.states.length && !saveMilestoneHistory(viewer, merged)) throw Error("History not saved");
    if (automatic && (!result.published || JSON.stringify(merged) !== JSON.stringify(before))) await send("publish", merged);
    if (current()) status(viewer, automatic ? { message: "mileSynced", detail: new Date().toLocaleTimeString() }
      : { message: "mileRestored" });
  } catch {
    if (current()) status(viewer, { message: "mileFailed" });
  } finally { busy.delete(viewer); }
}

export function startMilestoneSync() {
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    const viewer = readDeckySteamShortcutViewer();
    if (!viewer || !milestoneEnabled()) return;
    const options = syncOptions(viewer);
    if (options?.enabled) void transferMilestones(viewer, "sync", options.folder);
  };
  const unsubscribe = subscribeMilestones(() => {
    clearTimeout(timer);
    timer = setTimeout(tick, 1500);
  });
  const interval = setInterval(tick, 60000);
  tick();
  return () => { generation++; unsubscribe(); clearTimeout(timer); clearInterval(interval); };
}
