const listeners = new Set<(viewer: string) => void>();

export function cloudScoreChanged(viewer: string) {
  for (const listener of listeners) listener(viewer);
}

export function subscribeCloudScore(listener: (viewer: string) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// A list and its receipt can arrive in either order. Coalesce successful writes
// and keep at most one read in flight per visible view, even across a reset.
export function watchCloudScore(viewer: string, read: (active: () => boolean, initial: boolean) => Promise<number | void>) {
  let active = true;
  let reading = false;
  let queued = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function schedule(delay: number) {
    clearTimeout(timer);
    timer = setTimeout(() => void refresh(false), delay);
  }
  async function refresh(initial: boolean) {
    if (!active) return;
    reading = true;
    const remaining = await read(() => active, initial);
    reading = false;
    if (!active) return;
    if (queued) {
      queued = false;
      schedule(250);
    } else if (typeof remaining === "number") {
      // Reset according to the server clock, even when the Deck clock differs.
      schedule(Math.min(60_000, Math.max(0, remaining) + 250));
    }
  }
  function changed(owner: string) {
    if (owner !== viewer) return;
    if (reading) queued = true;
    else schedule(250);
  }
  const unsubscribe = subscribeCloudScore(changed);
  void refresh(true);
  return () => {
    active = false;
    clearTimeout(timer);
    unsubscribe();
  };
}
