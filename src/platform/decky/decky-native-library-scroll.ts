// At handheld widths Blink invalidates the entire Gamepad tree on each
// virtual row insertion for a desktop sale-page :has() rule. Suspend only
// that inactive block while AC owns a Library pane, including overlapping routes.
const owners = new WeakMap<Document, { count: number; restore(): void }>();
const condition = "screen and (width <= 910px)";
const prefix = "html.responsive:not(.GamepadMode) .PaginationPillsPage ";

function desktopSaleBlock(doc: Document): MediaList | undefined {
  for (const sheet of Array.from(doc.styleSheets)) {
    if (!sheet.href?.startsWith("https://steamloopback.host/css/") || sheet.disabled) continue;
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        if (rule.type !== 4) continue;
        const { media, cssRules } = rule as CSSMediaRule;
        if (media.mediaText !== condition || cssRules.length !== 4) continue;
        const selectors = Array.from(cssRules, r => (r as CSSStyleRule).selectorText);
        if (selectors.every(s => s?.split(",").every(part => part.trim().startsWith(prefix)))
          && selectors.some(s => s.includes(".SaleSectionLabelCtn > :has("))) return media;
      }
    } catch { /* Steam may expose a read-only or inaccessible sheet. */ }
  }
  return undefined;
}

function guardSaleBlock(doc: Document): (() => void) | undefined {
  if (!doc?.styleSheets || !doc.defaultView?.matchMedia?.(condition).matches) return;
  let entry = owners.get(doc);
  if (!entry) {
    if (!doc.querySelector(".BasicUI.GamepadMode") || doc.querySelector("html.responsive, .PaginationPillsPage")) return;
    const media = desktopSaleBlock(doc);
    if (!media) return;
    try { media.mediaText = "not all"; } catch { return; }
    entry = { count: 0, restore() {
      if (media.mediaText === "not all") media.mediaText = condition;
    } };
    owners.set(doc, entry);
  }
  const lease = entry;
  lease.count++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--lease.count === 0) {
      owners.delete(doc);
      lease.restore();
    }
  };
}

// A Steam separator for an unrelated list invalidates every [data-index]
// sibling on focus. Keep both local hover/focus selectors. Match the complete
// adjacent-row expression without relying on a particular CSS chunk hash.
const separators = new WeakMap<Document, { count: number; restore(): void }>();
function guardAdjacentRows(doc: Document): (() => void) | undefined {
  let entry = separators.get(doc);
  if (!entry) {
    for (const sheet of Array.from(doc.styleSheets)) {
      if (!sheet.href?.startsWith("https://steamloopback.host/css/") || sheet.disabled) continue;
      try {
        if (sheet.cssRules.length > 128) continue;
        for (const rule of Array.from(sheet.cssRules)) {
          if (rule.type !== 1) continue;
          const style = rule as CSSStyleRule;
          const original = style.selectorText;
          const match = /^(\.[\w-]+):hover (\.[\w-]+) > :first-child, /u.exec(original);
          if (!match) continue;
          const [, item, content] = match;
          const local = [item + ":hover ", item + ":focus-within "].map(s => s + content + " > :first-child").join(", ");
          const adjacent = "+ [data-index] " + item;
          if (original !== local + ", [data-index]:has(" + adjacent + ":hover, " + adjacent + ":focus-within) "
            + content + " > :first-child" || doc.querySelector(item!)) continue;
          style.selectorText = local;
          entry = { count: 0, restore() {
            if (style.selectorText === local) style.selectorText = original;
          } };
          separators.set(doc, entry);
          break;
        }
      } catch { /* Leave inaccessible stylesheets alone. */ }
      if (entry) break;
    }
  }
  if (!entry) return;
  const lease = entry;
  lease.count++;
  return () => {
    if (--lease.count === 0) {
      separators.delete(doc);
      lease.restore();
    }
  };
}

export function guardNativeLibraryScroll(doc: Document): (() => void) | undefined {
  if (!doc?.styleSheets) return;
  const sale = guardSaleBlock(doc);
  const rows = guardAdjacentRows(doc);
  if (!sale && !rows) return;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    rows?.();
    sale?.();
  };
}
