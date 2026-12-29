import { acConsoleNames } from "./ac-add-game-collections";
import { callDeckyBackendMethod } from "./decky-backend-bridge";
import { acPreviewRomMatch, acRememberRomSystem } from "./decky-game-page-achievement-summary";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

export type Core = { id: string; label: string; exe: string; options: string };
export type Ready = { status: "ready"; name: string; path: string; exe: string; directory: string; system: string; systemName: string; cores: Core[]; revision: string; hash?: string };
export type SystemChoice = { id: string; label: string };
export type Prepared = Ready | { status: "duplicate"; hash?: string; appId: number; system: string; systemName: string }
  | { status: "choose-system"; systems: SystemChoice[] }
  | { status: "emulator-unavailable"; systemName?: string }
  | { status: "unsupported" | "unavailable" };
export const collectionName = (system: string, label: string) =>
  (acConsoleNames as Record<string, string>)[system] ?? label;
export type Preview = { prepared: Ready; title: string };
export type RaCheck = { match: "matched" | "unmatched" | "unavailable"; hash: string | undefined };

type PendingShortcut = {
  id?: number;
  phase: "adding" | "uncertain" | "confirmed";
  plan: Ready;
  options: string;
  title: string;
};
const pending = new Map<string, PendingShortcut>();
const unquotePath = (path?: string) => path?.replace(/^"(.*)"$/u, "$1");
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
type SteamApps = typeof globalThis.SteamClient.Apps;
type ShortcutDetails = { unAppID?: number; strShortcutExe?: string; strShortcutStartDir?: string; strShortcutLaunchOptions?: string; strLaunchOptions?: string };

type ShortcutOverview = { appid: number; display_name?: string; BIsShortcut(): boolean };
type Library = {
  GetAllApps?(): Iterable<ShortcutOverview>;
  allApps?: Iterable<ShortcutOverview>;
  GetAppOverviewByAppID(id: number): ShortcutOverview | undefined;
};

const normalizeTitle = (title: string) => title.normalize("NFKC").trim().toLowerCase();

// Steam can have unsaved changes that are still missing from shortcuts.vdf.
function shortcutSnapshot() {
  const library = (globalThis as { appStore?: Library }).appStore;
  const apps = library?.GetAllApps?.() ?? library?.allApps;
  if (!library || !apps) throw new Error("Steam library unavailable");
  const ids = new Set<number>();
  const titles = new Set<string>();
  for (const app of apps) {
    if ((app.appid >>> 0) < 0x80000000 && !app.BIsShortcut?.()) continue;
    ids.add(app.appid >>> 0);
    if (app.display_name) titles.add(normalizeTitle(app.display_name));
  }
  return { library, ids, titles };
}

function separateTitle(title: string, system: string, used: Set<string>) {
  for (let i = 1; i <= used.size + 1; i++) {
    const suffix = i === 1 ? ` (${system})` : ` (${system} ${i})`;
    const candidate = title.slice(0, 128 - suffix.length).trimEnd() + suffix;
    if (!used.has(normalizeTitle(candidate))) return candidate;
  }
  throw new Error("No available shortcut name");
}

async function acConfirmShortcut(apps: SteamApps, library: Library, viewer: string, id: number,
  plan: Ready, options: string, title: string, configure = true) {
  const overview = () => library.GetAppOverviewByAppID(id);
  for (let attempt = 0; attempt < 12 && !overview(); attempt++) await delay(100);
  const app = overview();
  if (!app?.BIsShortcut?.() || app.appid !== id || viewer !== readDeckySteamShortcutViewer() ||
      (globalThis as { appStore?: Library }).appStore !== library) return false;
  if (configure) {
    apps.SetShortcutName(id, title);
    apps.SetShortcutStartDir(id, unquotePath(plan.directory) ?? plan.directory);
    if (typeof apps.SetAppLaunchOptions === "function") apps.SetAppLaunchOptions(id, options);
    else apps.SetShortcutLaunchOptions(id, options);
  }
  return new Promise<boolean>(resolve => {
    let detailsMatch = false;
    let subscription: ReturnType<SteamApps["RegisterForAppDetails"]> | undefined;
    function finish(ok: boolean) {
      clearInterval(poll);
      clearTimeout(timeout);
      queueMicrotask(() => subscription?.unregister());
      resolve(ok);
    }
    const poll = setInterval(() => {
      if (viewer !== readDeckySteamShortcutViewer() || (globalThis as { appStore?: Library }).appStore !== library) finish(false);
      else if (detailsMatch && overview()?.display_name === title) finish(true);
    }, 75);
    const timeout = setTimeout(() => finish(false), 3500);
    try {
      subscription = apps.RegisterForAppDetails(id, value => {
        const details = value as ShortcutDetails;
        detailsMatch = details.unAppID === id && unquotePath(details.strShortcutExe) === unquotePath(plan.exe) &&
          unquotePath(details.strShortcutStartDir) === unquotePath(plan.directory) &&
          (details.strLaunchOptions || details.strShortcutLaunchOptions) === options;
      });
    } catch { finish(false); }
  });
}

export function prepareRom(path: string, viewer: string, includeHash: boolean, system = "") {
  return callDeckyBackendMethod<Prepared>("ac_prepare_add_game", { path, viewer, includeHash, system });
}

export async function checkRomMatch(plan: { systemName: string; hash?: string }) {
  const match = plan.hash ? await acPreviewRomMatch(plan.systemName, plan.hash).catch(() => undefined) : undefined;
  const check: RaCheck = { hash: plan.hash, match: match === undefined ? "unavailable" : match === null ? "unmatched" : "matched" };
  return { check, title: match?.title };
}

export type AddResult = { status: "created" | "duplicate"; id: number }
  | { status: "separate"; title: string }
  | { status: "unconfirmed" | "changed" | "conflict" | "cancelled" };

// Both import paths revalidate the ROM and core, then check Steam's live library before any write.
export async function createRomShortcut(viewer: string, preview: Preview, coreId: string | undefined,
  plan: Ready, active: () => boolean, separate?: string): Promise<AddResult> {
  const original = preview.prepared;
  const core = plan.cores.find(choice => choice.id === coreId);
  const selected = original.cores.find(choice => choice.id === coreId);
  if (!core || core.options !== selected?.options || plan.system !== original.system ||
      plan.revision !== original.revision || core.exe !== selected.exe || plan.path !== original.path) {
    return { status: "changed" };
  }
  const key = JSON.stringify([viewer, plan.path]);
  const { library, ids, titles } = shortcutSnapshot();
  const apps = globalThis.SteamClient?.Apps;
  if (typeof apps?.AddShortcut !== "function") throw new Error("Steam AddShortcut is unavailable");
  const previous = pending.get(key);
  if (previous) {
    if (previous.phase === "adding" || previous.id === undefined || !active()) return { status: "unconfirmed" };
    const id = previous.id;
    if (ids.has(id) || library.GetAppOverviewByAppID(id)) {
      // Steam can publish the details after a timeout. Read them again, never replay the setters.
      if (previous.phase !== "confirmed") {
        const matches = await acConfirmShortcut(apps, library, viewer, id, previous.plan, previous.options, previous.title, false);
        if (!matches || !active() || viewer !== readDeckySteamShortcutViewer()) return { status: "unconfirmed" };
        previous.phase = "confirmed";
        if (!previous.plan.path.startsWith("disc:")) acRememberRomSystem(viewer, id, previous.plan.exe, previous.options, previous.plan.systemName);
      }
      return { status: "duplicate", id };
    }
    if (previous.phase !== "confirmed") return { status: "unconfirmed" };
    pending.delete(key);
  }

  const title = titles.has(normalizeTitle(preview.title))
    ? separateTitle(preview.title, plan.systemName, titles) : preview.title;
  if (title !== preview.title && title !== separate) {
    return { status: "separate", title };
  }
  if (!active() || viewer !== readDeckySteamShortcutViewer()) return { status: "cancelled" };
  // Protect IDs returned in this session even if Steam has not refreshed its app list yet.
  for (const shortcut of pending.values()) if (shortcut.id !== undefined) ids.add(shortcut.id);
  const entry: PendingShortcut = { phase: "adding", plan: { ...plan, exe: core.exe }, options: core.options, title };
  pending.set(key, entry);
  try {
    const id = await requestShortcut(apps, library, viewer, title, core.exe, ids, key, entry);
    if (id === undefined) return { status: "unconfirmed" };
    if (ids.has(id)) {
      pending.delete(key);
      return { status: "conflict" };
    }
    entry.id = id;
    if (viewer !== readDeckySteamShortcutViewer()) return { status: "unconfirmed" };
    const confirmed = await acConfirmShortcut(apps, library, viewer, id, entry.plan, core.options, title);
    if (!confirmed || viewer !== readDeckySteamShortcutViewer()) return { status: "unconfirmed" };
    entry.phase = "confirmed";
    if (!plan.path.startsWith("disc:")) acRememberRomSystem(viewer, id, core.exe, core.options, plan.systemName);
    return { status: "created", id };
  } catch {
    return { status: "unconfirmed" };
  } finally {
    if (entry.id !== undefined && entry.phase === "adding") entry.phase = "uncertain";
  }
}

// A hung call must not stop a batch. Keep the reservation until the original
// call settles. A late reply can only be used for a read-only confirmation.
async function requestShortcut(apps: SteamApps, library: Library, viewer: string, title: string, exe: string,
  ids: ReadonlySet<number>, key: string, entry: PendingShortcut) {
  let timedOut = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const create = async () => {
    try {
      const raw = await apps.AddShortcut(title, unquotePath(exe) ?? exe, "", "");
      if (!Number.isInteger(raw) || raw < -0x80000000 || raw > 0xffffffff || (raw >>> 0) < 0x80000000) {
        throw Error("Invalid shortcut ID");
      }
      const id = raw >>> 0;
      if (!timedOut) return id;
      if (!ids.has(id)) entry.id = id;
    } catch {
      // Rejection alone does not establish that the store was untouched.
      await delay(350);
      if (viewer !== readDeckySteamShortcutViewer()) return undefined;
      const snapshot = shortcutSnapshot();
      if (snapshot.library !== library) return undefined;
      const additions = Array.from(snapshot.ids).filter(id => !ids.has(id));
      if (!additions.length && pending.get(key) === entry) pending.delete(key);
      if (additions.length === 1) entry.id = additions[0]!;
    }
    entry.phase = "uncertain";
    return undefined;
  };
  const timeout = new Promise<undefined>(resolve => {
    timer = setTimeout(() => { timedOut = true; resolve(undefined); }, 5000);
  });
  return Promise.race([create(), timeout]).finally(() => clearTimeout(timer));
}
