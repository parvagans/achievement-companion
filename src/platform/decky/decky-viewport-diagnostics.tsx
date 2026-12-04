import { useLayoutEffect, useRef, type ReactElement } from "react";
import { readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";

const surfaces = {
  "library-game": { label: "Steam game page", priority: 1 },
  "my-achievements": { label: "My Achievements", priority: 2 },
  "full-screen": { label: "AC Full Screen", priority: 3 },
  "quick-access": { label: "AC Quick Access", priority: 6 },
  "in-game-overlay": { label: "Steam in-game Achievements", priority: 5 },
  "dialog": { label: "AC Dialog", priority: 7 },
} as const;

export type DeckyViewportSurface = keyof typeof surfaces;

function findScrollablePane(anchor: HTMLElement, owner: Window): HTMLElement | undefined {
  for (let parent = anchor.parentElement; parent !== null && parent !== anchor.ownerDocument.body; parent = parent.parentElement) {
    const { overflowY } = owner.getComputedStyle(parent);
    if (overflowY === "auto" || overflowY === "scroll") return parent;
  }
  return undefined;
}

export function readDeckyViewportDiagnostic(anchor: HTMLElement, surface: DeckyViewportSurface) {
  const owner = anchor.ownerDocument.defaultView;
  if (owner === null || anchor.parentElement === null) return undefined;
  const overlay = surface === "in-game-overlay" ? readNativeOverlayAchievementLayout(anchor) : undefined;
  const themedPane = surface === "my-achievements"
    ? anchor.closest<HTMLElement>(`[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`) ?? undefined : undefined;
  const measuredPane = overlay?.pane ?? themedPane ?? findScrollablePane(anchor, owner);
  const responsiveSurface = surface === "quick-access" ? "qam" : surface === "full-screen" ? "full-screen" : undefined;
  const responsive = responsiveSurface === undefined ? null
    : anchor.parentElement.querySelector<HTMLElement>(`[data-ac-responsive-surface="${responsiveSurface}"][data-ac-responsive-layout]`);
  const fullScreenContent = surface === "full-screen" ? responsive : null;
  const area = fullScreenContent ?? measuredPane ?? anchor.parentElement;
  const layout = responsive?.getAttribute("data-ac-responsive-layout")
    ?? (overlay?.scope ?? themedPane)?.querySelector("[data-ac-native-achievement-hero]")
    ?.getAttribute("data-layout") ?? (surface === "quick-access" || overlay !== undefined ? "compact" : undefined);
  const hardware = responsive?.getAttribute("data-ac-responsive-hardware");
  const dimensions = `Viewport ${owner.innerWidth} × ${owner.innerHeight} CSS px · Scale ${Number(owner.devicePixelRatio.toFixed(3))}×`;
  const areaLabel = fullScreenContent !== null || measuredPane === undefined ? "Content" : "Pane";
  const width = surface === "quick-access" && responsive !== null ? responsive.clientWidth : area.clientWidth;
  return {
    area,
    text: `${dimensions}\n${areaLabel} ${width} × ${area.clientHeight}${layout ? ` · Layout ${layout}` : ""}${hardware ? ` · Hardware ${hardware}` : ""}`,
  };
}

type MountedReadout = { output: HTMLOutputElement; priority: number };
const readouts = new WeakMap<Document, Set<MountedReadout>>();

function showActiveReadout(mounted: Set<MountedReadout>): void {
  let active: MountedReadout | undefined;
  for (const entry of mounted) {
    if (active === undefined || entry.priority >= active.priority) active = entry;
  }
  for (const entry of mounted) entry.output.hidden = entry !== active;
}

function mountReadout(anchor: HTMLElement, surface: DeckyViewportSurface, section?: string): (() => void) | undefined {
  const document = anchor.ownerDocument;
  const view = document.defaultView;
  const parent = anchor.parentElement;
  if (view === null || parent === null) return;
  const owner = view;
  const { label, priority } = surfaces[surface];
  const output = document.createElement("output");
  output.setAttribute("data-ac-viewport-readout", surface);
  output.setAttribute("aria-hidden", "true");
  Object.assign(output.style, {
    position: "fixed", right: "10px", bottom: "calc(var(--basicui-footer-height, 42px) + 6px)",
    zIndex: "2147483647", pointerEvents: "none", color: "#f0f7ff", background: "#0d1828",
    border: "1px solid #477898", borderRadius: "5px", padding: "5px 8px", maxWidth: "calc(100vw - 20px)",
    boxSizing: "border-box", font: "12px/1.35 system-ui, sans-serif",
    fontVariantNumeric: "tabular-nums", whiteSpace: "pre-line", overflowWrap: "anywhere",
  });
  document.body.append(output);
  const mounted = readouts.get(document) ?? new Set<MountedReadout>();
  const entry = { output, priority };
  readouts.set(document, mounted);
  mounted.add(entry);
  showActiveReadout(mounted);

  let frame: number | undefined;
  let lastArea: HTMLElement | undefined;
  const host = owner as Window & typeof globalThis;
  const resize = host.ResizeObserver === undefined ? undefined : new host.ResizeObserver(schedule);
  const changes = new host.MutationObserver(schedule);
  function schedule(): void {
    frame ??= owner.requestAnimationFrame(update);
  }
  function update(): void {
    frame = undefined;
    const value = readDeckyViewportDiagnostic(anchor, surface);
    if (value === undefined) return;
    if (value.area !== lastArea) {
      resize?.disconnect();
      resize?.observe(value.area);
      lastArea = value.area;
    }
    const text = `AC Viewport Test · ${label}${section ? ` · ${section}` : ""}\n${value.text}`;
    if (output.textContent !== text) output.textContent = text;
  }
  changes.observe(parent, { childList: true, subtree: true, attributes: true,
    attributeFilter: ["data-layout", "data-ac-responsive-layout", "data-ac-responsive-hardware", NATIVE_CONSOLE_ACHIEVEMENT_PAGE] });
  owner.addEventListener("resize", schedule);
  owner.visualViewport?.addEventListener("resize", schedule);
  update();
  return () => {
    changes.disconnect();
    resize?.disconnect();
    if (frame !== undefined) owner.cancelAnimationFrame(frame);
    owner.removeEventListener("resize", schedule);
    owner.visualViewport?.removeEventListener("resize", schedule);
    output.remove();
    mounted.delete(entry);
    showActiveReadout(mounted);
  };
}

export function DeckyViewportReadout({ surface, section }: {
  readonly surface: DeckyViewportSurface;
  readonly section?: string;
}): ReactElement {
  const anchor = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => anchor.current === null ? undefined : mountReadout(anchor.current, surface, section), [surface, section]);
  return <span ref={anchor} hidden aria-hidden="true" />;
}
