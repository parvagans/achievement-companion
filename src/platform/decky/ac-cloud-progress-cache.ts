import { subscribeCloudAccess } from "./ac-cloud-sync";
import { subscribeCloudScore } from "./ac-cloud-score-refresh";

type Entry<T> = {
  viewer: string;
  value?: T;
  expiresAt: number;
  pending?: Promise<T>;
};

// Keep recently viewed progress in memory. Device data and permissions remain
// authoritative. An unlock or access change invalidates only its own account.
export function createCloudProgressCache<T>(
  ttl: (value: T) => number, maxEntries = 8, options: { invalidateOnScore?: boolean } = {},
) {
  const entries = new Map<string, Entry<T>>();
  const keyFor = (viewer: string, scope: string) => JSON.stringify([viewer, scope]);
  const invalidate = (viewer: string) => {
    for (const [key, entry] of entries) if (entry.viewer === viewer) entries.delete(key);
  };
  subscribeCloudAccess(invalidate);
  if (options.invalidateOnScore !== false) subscribeCloudScore(invalidate);

  function peek(viewer: string, scope = "") {
    const entry = entries.get(keyFor(viewer, scope));
    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  function retained(viewer: string, scope = "") {
    return entries.get(keyFor(viewer, scope))?.value;
  }

  function read(viewer: string, fetch: () => Promise<T>, scope = "", refresh = false): Promise<T> {
    const key = keyFor(viewer, scope);
    const cached = peek(viewer, scope);
    if (!refresh && cached !== undefined) return Promise.resolve(cached);
    const pending = entries.get(key)?.pending;
    if (pending) return pending;
    const entry: Entry<T> = { viewer, expiresAt: 0 };
    if (!entries.has(key) && entries.size >= maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    entries.set(key, entry);
    entry.pending = Promise.resolve().then(fetch).then(value => {
      if (entries.get(key) === entry) {
        entry.value = value;
        entry.expiresAt = Date.now() + ttl(value);
      }
      return value;
    }, error => {
      if (entries.get(key) === entry) entries.delete(key);
      throw error;
    }).finally(() => {
      if (entries.get(key) === entry) delete entry.pending;
    });
    return entry.pending;
  }

  const timeLeft = (viewer: string, scope = "") => Math.max(0, (entries.get(keyFor(viewer, scope))?.expiresAt ?? 0) - Date.now());
  return { peek, retained, read, invalidate, timeLeft };
}
