import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
import { isSupportCaptureActive, subscribeSupportDiagnostics } from "./decky-support-diagnostics";
import { DECKY_VIEWPORT_DIAGNOSTICS } from "./decky-viewport-diagnostics-build";
import { readNativeOverlayAchievementLayout } from "./decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";

const surfaces = {
  "library-game": { label: "Steam game page", priority: 1 },
  "my-achievements": { label: "My Achievements", priority: 2 },
  "quick-access": { label: "AC Quick Access", priority: 6 },
  "in-game-overlay": { label: "Steam in-game Achievements", priority: 5 },
  "dialog": { label: "AC Dialog", priority: 7 },
} as const;

export type DeckyViewportSurface = keyof typeof surfaces;

export const supportViewportSurfaces = ["quick-access", "my-achievements", "in-game-overlay", "dialog"] as const;
type SupportViewportSurface = typeof supportViewportSurfaces[number];

type SupportViewport = {
  readonly viewport: string;
  readonly area: string;
  readonly contentWidth?: number;
  readonly scrollHeight?: number;
  readonly layout?: string;
  readonly style?: string;
};

let capturing = false;
let supportViewports: Partial<Record<SupportViewportSurface, SupportViewport>> = {};
const supportListeners = new Set<() => void>();

export function subscribeSupportViewports(listener: () => void): () => void {
  supportListeners.add(listener);
  return () => { supportListeners.delete(listener); };
}
export function readSupportViewportCapture(): boolean { return capturing; }
export function readSupportViewports() { return supportViewports; }

export function setSupportViewportCapture(enabled: boolean): void {
  if (capturing === enabled) return;
  capturing = enabled;
  if (enabled) supportViewports = {};
  supportListeners.forEach(listener => listener());
}

function readCombinedCapture(): boolean { return capturing || isSupportCaptureActive(); }
function subscribeCombinedCapture(listener: () => void): () => void {
  const size = subscribeSupportViewports(listener);
  const attempt = subscribeSupportDiagnostics(listener);
  return () => { size(); attempt(); };
}

function saveSupportViewport(surface: DeckyViewportSurface, result: ReturnType<typeof readDeckyViewportDiagnostic>): void {
  if (!readCombinedCapture() || surface === "library-game" || result === undefined) return;
  const { snapshot, area } = result;
  const owner = area.ownerDocument?.defaultView;
  if (area.clientWidth < 2 || area.clientHeight < 2 || !owner || owner.innerWidth < 2 || owner.innerHeight < 2) return;
  if (JSON.stringify(supportViewports[surface]) === JSON.stringify(snapshot)) return;
  supportViewports = { ...supportViewports, [surface]: snapshot };
  supportListeners.forEach(listener => listener());
}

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
  const responsiveSurface = surface === "quick-access" ? "qam" : undefined;
  const responsive = responsiveSurface === undefined ? null
    : anchor.parentElement.querySelector<HTMLElement>(`[data-ac-responsive-surface="${responsiveSurface}"][data-ac-responsive-layout]`);
  const area = measuredPane ?? anchor.parentElement;
  const layout = responsive?.getAttribute("data-ac-responsive-layout")
    ?? (overlay?.scope ?? themedPane)?.querySelector("[data-ac-native-achievement-hero]")
    ?.getAttribute("data-layout") ?? (surface === "quick-access" || overlay !== undefined ? "compact" : undefined);
  const hardware = responsive?.getAttribute("data-ac-responsive-hardware");
  const style = (overlay?.scope ?? themedPane)?.getAttribute?.(NATIVE_CONSOLE_ACHIEVEMENT_PAGE);
  const dimensions = `Viewport ${owner.innerWidth} × ${owner.innerHeight} CSS px · Scale ${Number(owner.devicePixelRatio.toFixed(3))}×`;
  const areaLabel = measuredPane === undefined ? "Content" : "Pane";
  const width = surface === "quick-access" && responsive !== null ? responsive.clientWidth : area.clientWidth;
  return {
    area,
    snapshot: {
      viewport: `Viewport ${Number((owner.visualViewport?.width ?? owner.innerWidth).toFixed(1))} × ${Number((owner.visualViewport?.height ?? owner.innerHeight).toFixed(1))} CSS px · DPR ${Number(owner.devicePixelRatio.toFixed(3))}`,
      area: `${areaLabel} ${area.clientWidth} × ${area.clientHeight}`,
      ...(responsive == null ? {} : { contentWidth: responsive.clientWidth }),
      ...(area.scrollHeight > 0 ? { scrollHeight: area.scrollHeight } : {}),
      ...(layout === undefined ? {} : { layout }),
      ...(style == null ? {} : { style }),
    } satisfies SupportViewport,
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

function mountReadout(anchor: HTMLElement, surface: DeckyViewportSurface, section: string | undefined, showOverlay: boolean): (() => void) | undefined {
  const document = anchor.ownerDocument;
  const view = document.defaultView;
  const parent = anchor.parentElement;
  if (view === null || parent === null) return;
  const owner = view;
  const { label, priority } = surfaces[surface];
  const overlay = showOverlay ? (() => {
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
    return { output, mounted, entry };
  })() : undefined;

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
    if (surface !== "dialog" || !parent?.querySelector('[data-ac-modal-scroll="plugin-settings"]')) {
      saveSupportViewport(surface, value);
    }
    if (overlay === undefined) return;
    const { output } = overlay;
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
    if (overlay !== undefined) {
      overlay.output.remove();
      overlay.mounted.delete(overlay.entry);
      showActiveReadout(overlay.mounted);
    }
  };
}

export function DeckyViewportReadout({ surface, section, liveOverlay = DECKY_VIEWPORT_DIAGNOSTICS }: {
  readonly surface: DeckyViewportSurface;
  readonly section?: string;
  readonly liveOverlay?: boolean;
}): ReactElement | null {
  const capture = useSyncExternalStore(subscribeCombinedCapture, readCombinedCapture, readCombinedCapture);
  const anchor = useRef<HTMLSpanElement>(null);
  const enabled = capture || liveOverlay;
  useLayoutEffect(() => anchor.current === null || !enabled ? undefined
    : mountReadout(anchor.current, surface, section, liveOverlay), [surface, section, enabled, liveOverlay]);
  return enabled ? <span ref={anchor} hidden aria-hidden="true" /> : null;
}
