import { subscribeCloudAccess } from "./ac-cloud-sync";
import { subscribeCloudScore } from "./ac-cloud-score-refresh";

type Entry<T> = {
  value?: T;
  expiresAt: number;
  pending?: Promise<T>;
};

// Keep recently viewed progress in memory. Device data and permissions remain
// authoritative. An unlock or access change invalidates only its own account.
export function createCloudProgressCache<T>(ttl: (value: T) => number) {
  const entries = new Map<string, Entry<T>>();
  const invalidate = (viewer: string) => { entries.delete(viewer); };
  subscribeCloudAccess(invalidate);
  subscribeCloudScore(invalidate);

  function peek(viewer: string) {
    const entry = entries.get(viewer);
    return entry && entry.expiresAt > Date.now() ? entry.value : undefined;
  }

  function read(viewer: string, fetch: () => Promise<T>): Promise<T> {
    const cached = peek(viewer);
    if (cached !== undefined) return Promise.resolve(cached);
    const pending = entries.get(viewer)?.pending;
    if (pending) return pending;
    const entry: Entry<T> = { expiresAt: 0 };
    if (!entries.has(viewer) && entries.size >= 8) {
      const oldest = entries.keys().next().value;
      if (oldest !== undefined) entries.delete(oldest);
    }
    entries.set(viewer, entry);
    entry.pending = Promise.resolve().then(fetch).then(value => {
      if (entries.get(viewer) === entry) {
        entry.value = value;
        entry.expiresAt = Date.now() + ttl(value);
      }
      return value;
    }).finally(() => {
      if (entries.get(viewer) === entry) delete entry.pending;
    });
    return entry.pending;
  }

  const timeLeft = (viewer: string) => Math.max(0, (entries.get(viewer)?.expiresAt ?? 0) - Date.now());
  return { peek, read, invalidate, timeLeft };
}
