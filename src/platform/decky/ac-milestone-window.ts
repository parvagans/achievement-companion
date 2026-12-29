// External overlays do not report when their unlock disappears. Give them
// six seconds of quiet, restarting the window for every subsequent unlock.
export function milestoneWindow(busy = () => false) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const waiting: (() => void)[] = [];
  function schedule(delay: number) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (busy()) return schedule(500);
      waiting.shift()?.();
      if (waiting.length) schedule(6000);
    }, delay);
  }
  return {
    unlock(present?: () => void) {
      if (present) waiting.push(present);
      if (waiting.length) schedule(6000);
    },
    dispose() {
      clearTimeout(timer);
      waiting.length = 0;
    },
  };
}
