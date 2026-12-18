interface NativeAchievementRowObservation {
  readonly selector: string;
  readonly rowAttributes: readonly string[];
  readonly contentAttributes?: readonly string[];
  readonly characterData?: boolean;
  readonly ignoreMutation?: (record: MutationRecord) => boolean;
}

/** Batch only the virtual rows touched by Steam's committed DOM changes. */
export function observeChangedNativeAchievementRows(
  pane: HTMLElement,
  options: NativeAchievementRowObservation,
  reconcile: (rows?: ReadonlySet<HTMLElement>) => void,
): { scheduleFull: () => void; stop: () => void } {
  const owner = pane.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (owner === null) return { scheduleFull: () => undefined, stop: () => undefined };
  const { selector, rowAttributes, contentAttributes = [], characterData = false, ignoreMutation } = options;
  const pending = new Set<HTMLElement>();
  let full = false;
  let frame: number | undefined;
  const schedule = () => {
    frame ??= owner.requestAnimationFrame(() => {
      frame = undefined;
      const rows = full ? undefined : new Set(pending);
      pending.clear();
      full = false;
      reconcile(rows);
    });
  };
  const scheduleFull = () => {
    full = true;
    schedule();
  };

  const addAffected = (node: Node, includeDescendants = false) => {
    const element = node.nodeType === 1 ? node as Element : node.parentElement;
    const row = element?.closest<HTMLElement>(selector);
    if (row !== undefined && row !== null) pending.add(row);
    if (includeDescendants && node.nodeType === 1 && element?.firstElementChild != null) {
      for (const child of element.querySelectorAll<HTMLElement>(selector)) pending.add(child);
    }
  };
  const observer = new owner.MutationObserver(records => {
    for (const record of records) {
      if (ignoreMutation?.(record)) continue;
      // A recycled element can lose the row attribute before this batch runs.
      if (record.attributeName !== null && rowAttributes.includes(record.attributeName)) pending.add(record.target as HTMLElement);
      addAffected(record.target);
      if (record.type === "childList") {
        for (const added of record.addedNodes) addAffected(added, true);
        for (const removed of record.removedNodes) addAffected(removed, true);
      }
    }
    if (pending.size > 0) schedule();
  });
  observer.observe(pane, { childList: true, subtree: true, characterData,
    attributes: true, attributeFilter: [...rowAttributes, ...contentAttributes] });
  reconcile();
  return {
    scheduleFull,
    stop: () => {
      observer.disconnect();
      if (frame !== undefined) owner.cancelAnimationFrame(frame);
      pending.clear();
    },
  };
}
