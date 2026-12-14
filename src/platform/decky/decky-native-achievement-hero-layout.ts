import type { NativeAchievementLayoutPreference } from "@core/settings";

export type NativeAchievementHeroLayout = "compact" | "expanded";

/** GamepadUI scales its CSS viewport independently of the physical display. */
export function resolveNativeAchievementHeroLayout(
  width: number, height: number, preference: NativeAchievementLayoutPreference = "auto",
): NativeAchievementHeroLayout {
  if (preference !== "auto") return preference;
  return width >= 980 && height >= 560 ? "expanded" : "compact";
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
    const layout = resolveNativeAchievementHeroLayout(pane.clientWidth, pane.clientHeight);
    if (layout === current) return;
    current = layout;
    onChange(layout);
  };
  update();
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
