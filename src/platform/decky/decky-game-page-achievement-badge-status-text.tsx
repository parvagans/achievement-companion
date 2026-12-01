import { useLayoutEffect, useRef, type CSSProperties } from "react";

// Reserve the full text column horizontally while allowing accents and shadows above or below it.
export const badgeStatusTextSlotStyle: CSSProperties = {
  minWidth: 0,
  whiteSpace: "nowrap",
  clipPath: "inset(-3px 0 -3px 0)",
};

export function DeckyGamePageBadgeStatusText({ label, preferredScale = 1 }: {
  readonly label: string;
  readonly preferredScale?: number;
}): JSX.Element {
  const labelRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const text = labelRef.current;
    const slot = text?.parentElement;
    if (!text || !slot) return;

    const fit = (): void => {
      if (text.offsetWidth === 0 || slot.clientWidth < 2) return;
      // Measure CSS widths before any ancestor or label transforms. Use one
      // pixel of slack for integer width rounding and glyph overhang.
      const scale = Math.min(preferredScale, (slot.clientWidth - 1) / text.offsetWidth);
      const transform = scale === 1 ? "" : `scaleX(${scale})`;
      if (text.style.transform !== transform) text.style.transform = transform;
    };

    fit();
    const Observer = slot.ownerDocument.defaultView?.ResizeObserver;
    if (!Observer) return;
    const observer = new Observer(fit);
    observer.observe(slot);
    observer.observe(text);
    return () => observer.disconnect();
  }, [label, preferredScale]);

  return <span ref={labelRef} style={{
    display: "inline-block",
    width: "max-content",
    transformOrigin: "left center",
    ...(preferredScale === 1 ? {} : { transform: `scaleX(${preferredScale})` }),
  }}>{label}</span>;
}
