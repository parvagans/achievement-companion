import { readDeckyStorageText, writeDeckyStorageText } from "./storage";

const minute = 60_000;
const fortnight = 14 * 24 * 60 * minute;
type Interval = [start: number, end: number];

export interface ShortcutTime {
  readonly total: number;
  readonly recent: number;
  readonly since?: number;
}

export function recentShortcutMinutes(history: readonly Interval[], now: number): number {
  return Math.floor(history.reduce((sum, [start, end]) =>
    sum + Math.max(0, Math.min(end, now) - Math.max(start, now - fortnight)), 0) / minute);
}

export function recordShortcutInterval(history: Interval[], start: number, end: number, elapsed: number): number {
  // A frozen renderer or a suspended Deck must never turn hours asleep into playtime.
  if (end <= start || elapsed <= 0 || elapsed > 45_000 || Math.abs(end - start - elapsed) > 2000) return 0;
  const last = history.at(-1);
  if (last && last[1] >= start) last[1] = Math.max(last[1], end);
  else history.push([start, end]);
  while (history.length && history[0]![1] <= end - fortnight) history.shift();
  return end - start;
}

function loadIntervals(key: string, now: number): Interval[] {
  try {
    const saved: unknown = JSON.parse(readDeckyStorageText(key) ?? "[]");
    if (Array.isArray(saved)) return saved.filter((pair): pair is Interval => Array.isArray(pair)
      && pair.length === 2 && pair.every(Number.isSafeInteger) && pair[0] < pair[1]
      && pair[1] <= now && pair[1] > now - fortnight);
  } catch { /* Ignore damaged local history. */ }
  return [];
}

interface Runtime {
  viewer(): string | undefined;
  isShortcut(id: number): boolean;
  getPlaytime(id: number): Promise<{ nPlaytimeForever?: number } | undefined> | undefined;
}

type Listener = (value: ShortcutTime | undefined) => void;

interface Entry {
  key: string;
  history: Interval[];
  total: number;
  pending?: Promise<void>;
  listeners: Set<Listener>;
  active?: { wall: number; clock: number; duration: number; baseline: number };
}

export function createShortcutPlaytime(runtime: Runtime) {
  const entries = new Map<number, Entry>();
  let viewer: string | undefined;
  let since = 0;
  let suspended = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  function account() {
    const next = runtime.viewer();
    if (next === viewer) return viewer;
    for (const entry of entries.values()) {
      if (entry.active) writeDeckyStorageText(entry.key, JSON.stringify(entry.history));
      entry.listeners.forEach(listener => listener(undefined));
    }
    entries.clear();
    viewer = next;
    if (viewer) {
      const key = "ac-shortcut-time-start:" + viewer;
      const saved = Number(readDeckyStorageText(key));
      since = Number.isSafeInteger(saved) && saved > 0 && saved <= Date.now() ? saved : Date.now();
      if (since !== saved) writeDeckyStorageText(key, String(since));
    }
    return viewer;
  }

  function get(id: number) {
    if (!account() || !runtime.isShortcut(id)) return;
    let entry = entries.get(id);
    if (!entry) {
      const key = `ac-shortcut-time:${viewer}:${id}`;
      entry = { key, history: loadIntervals(key, Date.now()), total: 0, listeners: new Set() };
      entries.set(id, entry);
    }
    return entry;
  }

  function publish(entry: Entry) {
    const now = Date.now();
    const recent = recentShortcutMinutes(entry.history, now);
    const total = Math.max(entry.total, recent, entry.active
      ? entry.active.baseline + Math.floor(entry.active.duration / minute) : 0);
    const value = total > 0 ? { total, recent, ...(since > now - fortnight ? { since } : {}) } : undefined;
    entry.listeners.forEach(listener => listener(value));
  }

  function refresh(id: number, entry: Entry) {
    if (entry.pending) return;
    // Steam currently echoes lifetime minutes in the shortcut two-week field.
    entry.pending = Promise.resolve().then(() => runtime.getPlaytime(id)).then(result => {
      if (!result || entries.get(id) !== entry || viewer !== runtime.viewer()) return;
      const total = result.nPlaytimeForever;
      if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) return;
      entry.total = Math.max(entry.total, total);
      if (entry.active) entry.active.baseline = Math.max(entry.active.baseline, total - Math.floor(entry.active.duration / minute));
      publish(entry);
    }).catch(() => undefined).finally(() => { delete entry.pending; });
  }

  function checkpoint(entry: Entry, flush = false) {
    const run = entry.active;
    if (!run) return;
    const wall = Date.now();
    const clock = performance.now();
    const previous = Math.floor(run.duration / minute);
    if (!suspended) {
      run.duration += recordShortcutInterval(entry.history, run.wall, wall, clock - run.clock);
    }
    run.wall = wall;
    run.clock = clock;
    if (flush || previous !== Math.floor(run.duration / minute)) {
      writeDeckyStorageText(entry.key, JSON.stringify(entry.history));
      publish(entry);
    }
  }

  function schedule() {
    if ([...entries.values()].some(entry => entry.active)) {
      timer ??= setInterval(() => {
        account();
        for (const entry of entries.values()) checkpoint(entry);
        schedule();
      }, 15_000);
    } else {
      clearInterval(timer);
      timer = undefined;
    }
  }

  account();
  return {
    lastSession(id: number): readonly Interval[] {
      const entry = get(id);
      if (!entry || entry.active) return [];
      const last = entry.history.at(-1);
      const cutoff = Date.now() - fortnight;
      if (!last || last[1] <= cutoff) return [];
      // Older versions saved the intervals but no launch boundary. Use only
      // the last continuous stretch in that case, never the entire fortnight.
      const start = Number(readDeckyStorageText(entry.key + ":last-start"));
      if (!Number.isSafeInteger(start) || start <= 0) return [last];
      if (start >= last[1]) return [];
      return entry.history.filter(([, end]) => end > start && end > cutoff)
        .map(([from, to]): Interval => [Math.max(start, from), to]);
    },
    watch(id: number, listener: Listener) {
      const entry = get(id);
      if (!entry) return () => {};
      entry.listeners.add(listener);
      publish(entry);
      refresh(id, entry);
      return () => { entry.listeners.delete(listener); };
    },
    running(id: number, running: boolean) {
      const entry = running ? get(id) : entries.get(id);
      if (!entry || Boolean(entry.active) === running) return;
      if (running) {
        const started = Date.now();
        // Save the boundary before the first checkpoint so a client restart
        // cannot merge two separate sessions into one recap.
        writeDeckyStorageText(entry.key + ":last-start", String(started));
        entry.active = { wall: started, clock: performance.now(), duration: 0, baseline: entry.total };
      } else {
        checkpoint(entry, true);
        entry.total = Math.max(entry.total, entry.active!.baseline + Math.floor(entry.active!.duration / minute));
        delete entry.active;
      }
      refresh(id, entry);
      schedule();
    },
    suspend(value: boolean) {
      if (value === suspended) return;
      for (const entry of entries.values()) checkpoint(entry, true);
      suspended = value;
    },
    dispose() {
      clearInterval(timer);
      for (const entry of entries.values()) checkpoint(entry, true);
      entries.clear();
    },
  };
}

export type ShortcutPlaytime = ReturnType<typeof createShortcutPlaytime>;
