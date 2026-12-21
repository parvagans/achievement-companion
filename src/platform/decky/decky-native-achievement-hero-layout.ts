import type { NativeAchievementLayoutPreference } from "@core/settings";

export type NativeAchievementHeroLayout = "compact" | "expanded";

const expandedWidth = 980;
const expandedHeight = 560;

/** GamepadUI scales its CSS viewport independently of the physical display. */
export function resolveNativeAchievementHeroLayout(
  width: number, height: number, preference: NativeAchievementLayoutPreference = "auto",
): NativeAchievementHeroLayout {
  if (preference !== "auto") return preference;
  return width >= expandedWidth && height >= expandedHeight ? "expanded" : "compact";
}

export function observeNativeAchievementHeroLayout(
  pane: HTMLElement,
  onChange: (layout: NativeAchievementHeroLayout) => void,
  preference: NativeAchievementLayoutPreference = "auto",
): () => void {
  if (preference !== "auto") {
    onChange(preference);
    return () => undefined;
  }
  const owner = pane.ownerDocument.defaultView;
  let current: NativeAchievementHeroLayout | undefined;
  const update = () => {
    // A handheld viewport cannot contain an expanded pane. Avoid a synchronous
    // layout read while the native page is still committing rows and the header.
    const compactViewport = owner !== null && (owner.innerWidth < expandedWidth || owner.innerHeight < expandedHeight);
    const layout = compactViewport ? "compact" : resolveNativeAchievementHeroLayout(pane.clientWidth, pane.clientHeight);
    if (layout === current) return;
    current = layout;
    onChange(layout);
  };
  // ResizeObserver measures the actual pane before paint. Avoid forcing
  // a second page layout while Steam is still mounting the list.
  if (owner && typeof owner.ResizeObserver === "function") {
    current = resolveNativeAchievementHeroLayout(owner.innerWidth, owner.innerHeight);
    onChange(current);
  } else update();
  if (owner === null) return () => undefined;
  const Resize = (owner as Window & typeof globalThis).ResizeObserver;
  const observer = Resize === undefined ? undefined : new Resize(update);
  observer?.observe(pane);
  owner.addEventListener("resize", update);
  return () => {
    observer?.disconnect();
    owner.removeEventListener("resize", update);
  };
}
