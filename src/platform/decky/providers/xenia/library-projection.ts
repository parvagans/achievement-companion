import { loadDeckyXeniaNativeProjection, type DeckyXeniaNativeProjection, type DeckyXeniaNotice } from "./native-projection";

interface LibraryScope {
  readonly appId: number;
  readonly identity: string;
  readonly viewer: string;
  readonly isCurrent: () => boolean;
}

type LibrarySnapshot = DeckyXeniaNativeProjection | DeckyXeniaNotice | "pending" | "unavailable";

interface LibraryEntry extends LibraryScope {
  snapshot: LibrarySnapshot;
}

let current: LibraryEntry | undefined;
const listeners = new Set<() => void>();
let notificationQueued = false;

function notify(): void {
  if (notificationQueued) return;
  notificationQueued = true;
  queueMicrotask(() => {
    notificationQueued = false;
    for (const listener of listeners) listener();
  });
}

function firstToken(command: unknown): { readonly value: string; readonly remaining: string } | undefined {
  if (typeof command !== "string") return undefined;
  const match = /^\s*(?:"([^"]+)"|'([^']+)'|([^\s"']+))(?=\s|$)/u.exec(command);
  if (match === null) return undefined;
  const value = match[1] ?? match[2] ?? match[3];
  return value === undefined ? undefined : { value, remaining: command.slice(match[0].length) };
}

function isEmuDeckXeniaLauncher(path: string): boolean {
  return path.startsWith("/") && path.endsWith("/Emulation/tools/launchers/xenia.sh");
}

/** Only the backend can establish the shortcut's game identity and the local profile owner. */
export function isDeckyXeniaShortcutCandidate(details: {
  readonly strShortcutExe?: string;
  readonly strShortcutLaunchOptions?: string;
}): boolean {
  const launcher = firstToken(details.strShortcutExe ?? "");
  if (launcher === undefined) return false;
  if (isEmuDeckXeniaLauncher(launcher.value)) return true;
  if (launcher.value !== "/usr/bin/bash" && launcher.value !== "/bin/bash") return false;
  const script = firstToken(`${launcher.remaining} ${details.strShortcutLaunchOptions ?? ""}`)?.value;
  return script !== undefined && isEmuDeckXeniaLauncher(script);
}

export function readDeckyXeniaLibrarySnapshot(appId: number): LibrarySnapshot | undefined {
  return current?.appId === appId && current.isCurrent() ? current.snapshot : undefined;
}

export function readDeckyXeniaLibraryProjection(appId: number): DeckyXeniaNativeProjection | undefined {
  const snapshot = readDeckyXeniaLibrarySnapshot(appId);
  return typeof snapshot === "object" ? snapshot : undefined;
}

export function subscribeDeckyXeniaLibraryProjection(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function clearDeckyXeniaLibraryProjection(): void {
  if (current === undefined) return;
  current = undefined;
  notify();
}

export function loadDeckyXeniaLibraryProjection(
  scope: LibraryScope,
  onReady: (projection: DeckyXeniaNativeProjection) => void,
): void {
  if (current?.appId === scope.appId && current.identity === scope.identity
    && current.viewer === scope.viewer && current.isCurrent()) return;

  const entry: LibraryEntry = { ...scope, snapshot: "pending" };
  current = entry;
  notify();
  let notice: DeckyXeniaNotice | undefined;
  void loadDeckyXeniaNativeProjection(scope.appId, scope.viewer, result => { notice = result; }).then((projection) => {
    if (current !== entry) return;
    if (!entry.isCurrent()) {
      clearDeckyXeniaLibraryProjection();
      return;
    }
    entry.snapshot = projection ?? notice ?? "unavailable";
    notify();
    if (projection !== undefined) onReady(projection);
  });
}
