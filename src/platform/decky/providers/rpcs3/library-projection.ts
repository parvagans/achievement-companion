import {
  loadDeckyRpcs3NativeProjection,
  type DeckyRpcs3IncompleteProgress,
  type DeckyRpcs3NativeProjection,
  type DeckyRpcs3TrophyNotice,
} from "./native-projection";

interface LibraryScope {
  readonly appId: number;
  readonly identity: string;
  readonly viewer: string;
  readonly opticalDisc?: boolean;
  readonly isCurrent: () => boolean;
}

type LibraryStatus = "pending" | "ready" | "unavailable" | DeckyRpcs3TrophyNotice | DeckyRpcs3IncompleteProgress;

interface LibraryEntry extends LibraryScope {
  status: LibraryStatus;
  projection?: DeckyRpcs3NativeProjection;
  retryTimer?: ReturnType<typeof setTimeout>;
}

// Registration can take a few minutes. Only check while the same library page
// is open and RPCS3 explicitly reports that the trophy folder is missing.
const initializationRetryDelays = [10_000, 30_000, 60_000, 120_000, 120_000];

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

/** A hint for trying the backend. Only the backend can verify a shortcut and local trophy owner. */
export function isDeckyRpcs3ShortcutCandidate(details: {
  readonly strShortcutExe?: string;
  readonly strShortcutLaunchOptions?: string;
}): boolean {
  const command = details.strShortcutExe?.trim();
  const executable = command?.match(/^(?:"([^"]+)"|'([^']+)'|(\S+))/u);
  const name = (executable?.[1] ?? executable?.[2] ?? executable?.[3])?.split(/[\\/]/u).at(-1);
  if (name === undefined) return false;
  if (/^rpcs3(?:\.sh|(?:[-_][a-z0-9._-]+)?\.appimage)?$/iu.test(name)) return true;
  if (name.toLowerCase() !== "flatpak") return false;
  const args = [command?.slice(executable?.[0]?.length ?? 0), details.strShortcutLaunchOptions].join(" ");
  return /(?:^|\s)net\.rpcs3\.RPCS3(?:$|\s)/u.test(args);
}

function readCurrent(appId: number): LibraryEntry | undefined {
  return current?.appId === appId && current.isCurrent() ? current : undefined;
}

export function readDeckyRpcs3LibraryStatus(appId: number): LibraryStatus | undefined {
  return readCurrent(appId)?.status;
}

export function readDeckyRpcs3LibraryProjection(appId: number): DeckyRpcs3NativeProjection | undefined {
  return readCurrent(appId)?.projection;
}

export function subscribeDeckyRpcs3LibraryProjection(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function clearDeckyRpcs3LibraryProjection(): void {
  if (current === undefined) return;
  clearTimeout(current.retryTimer);
  current = undefined;
  notify();
}

/** Keep one verified library visit in memory. Stale Steam viewers and edited shortcuts cannot publish. */
export function loadDeckyRpcs3LibraryProjection(
  scope: LibraryScope,
  onReady: (projection: DeckyRpcs3NativeProjection) => void,
  preparedProjection?: DeckyRpcs3NativeProjection,
  hydratePrepared?: () => Promise<DeckyRpcs3NativeProjection | undefined>,
): void {
  if (preparedProjection !== undefined && !scope.isCurrent()) return;
  if (current?.appId === scope.appId && current.identity === scope.identity
    && current.viewer === scope.viewer && current.isCurrent()
    && (preparedProjection === undefined || current.status === "ready")) return;

  clearTimeout(current?.retryTimer);
  if (preparedProjection !== undefined) {
    const entry: LibraryEntry = { ...scope, status: "ready", projection: preparedProjection };
    current = entry;
    notify();
    queueMicrotask(async () => {
      if (current !== entry || !entry.isCurrent()) return;
      onReady(preparedProjection);
      if (hydratePrepared === undefined) return;
      const projection = await Promise.resolve().then(hydratePrepared).catch(() => undefined);
      if (current !== entry || !entry.isCurrent() || projection?.setId !== preparedProjection.setId) return;
      entry.projection = projection;
      notify();
      onReady(projection);
    });
    return;
  }
  const entry: LibraryEntry = { ...scope, status: "pending" };
  current = entry;
  notify();

  let retryIndex = 0;
  const settle = (result: Awaited<ReturnType<typeof loadDeckyRpcs3NativeProjection>>): void => {
    if (current !== entry) return;
    if (!entry.isCurrent()) {
      clearDeckyRpcs3LibraryProjection();
      return;
    }
    if (typeof result === "object" && "model" in result) {
      entry.projection = result;
      entry.status = "ready";
      notify();
      onReady(result);
      return;
    }
    entry.status = result ?? "unavailable";
    notify();
    if (result === "needs-initialization" || result === "needs-collection-initialization") {
      const delay = initializationRetryDelays[retryIndex++];
      if (delay !== undefined) {
        entry.retryTimer = setTimeout(() => {
          delete entry.retryTimer;
          if (current === entry && entry.isCurrent()) refresh();
        }, delay);
      }
    }
  };
  const refresh = () => {
    void loadDeckyRpcs3NativeProjection(scope.appId, scope.viewer, scope.opticalDisc === true).then(settle, () => settle(undefined));
  };
  refresh();
}
