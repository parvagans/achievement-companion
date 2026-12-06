export type NativeAchievementHeroLayout = "compact" | "expanded";

/** GamepadUI scales its CSS viewport independently of the physical display. */
export function resolveNativeAchievementHeroLayout(width: number, height: number): NativeAchievementHeroLayout {
  return width >= 980 && height >= 560 ? "expanded" : "compact";
}

export function observeNativeAchievementHeroLayout(
  pane: HTMLElement,
  onChange: (layout: NativeAchievementHeroLayout) => void,
): () => void {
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
