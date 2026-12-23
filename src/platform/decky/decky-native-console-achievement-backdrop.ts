import { retroBackdrops } from "./decky-native-rail-themes";
import { bladesBackdrop } from "./providers/xenia/blades-backdrop";
import { ps2Towers, ps3Wave, ps4Wave, ps5Lights } from "./decky-playstation-backdrops";
import { guardNativeLibraryScroll } from "./decky-native-library-scroll";
export const NATIVE_CONSOLE_ACHIEVEMENT_PAGE = "data-ac-console-achievement-page";
export const NATIVE_LIBRARY_ACHIEVEMENT_HERO_ACTIVE = "data-ac-native-library-achievement-hero-active";
export const NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY = "data-ac-console-achievement-overlay";
const frameMarker = "data-ac-console-achievement-frame";
const nativeBackdropMarker = "data-ac-console-achievement-native-backdrop";
const headerClearance = "--ac-console-library-header-clearance";
export type ConsoleAchievementStyle = "ps1" | "ps2" | "ps3" | "ps4" | "ps5" | "blades" | "n64" | "nes" | "snes" | "gba" | "gb" | "psp" | "nds" | "genesis" | "dreamcast" | "gbc" | "gamecube" | "wii" | "xbox-network" | "gog" | "steam";
const owners = new WeakMap<Element, HTMLElement>();

// Artwork and hero effects mount together. Reuse the scroll parent during
// this commit only, before Steam can replace its layout on the next turn.
const mountingPanes = new WeakSet<HTMLElement>();
export function findNativeConsoleAchievementPane(anchor: HTMLElement): HTMLElement | undefined {
  const { body, defaultView } = anchor.ownerDocument;
  if (defaultView === null || !anchor.isConnected) return undefined;
  for (let parent = anchor.parentElement; parent && parent !== body; parent = parent.parentElement) {
    if (mountingPanes.has(parent)) return parent;
    // Steam's achievement column declares its scrolling and icon sizing
    // inline. Reading those declarations avoids forcing style resolution
    // while the list mounts. Other layouts still use the computed fallback.
    const style = parent.style;
    if (style?.getPropertyValue?.("--overflow").trim() === "auto"
      && style.getPropertyValue("--direction").trim() === "column"
      && style.getPropertyValue("--icon-size").trim()) return parent;
  }
  for (let pane = anchor.parentElement; pane !== null && pane !== body; pane = pane.parentElement) {
    const { overflowY } = defaultView.getComputedStyle(pane);
    if (overflowY === "auto" || overflowY === "scroll") {
      const match = pane;
      mountingPanes.add(match);
      queueMicrotask(() => mountingPanes.delete(match));
      return match;
    }
  }
  return undefined;
}

export function attachNativeConsoleAchievementPage(anchor: HTMLElement, platform: ConsoleAchievementStyle,
  overlayScope?: HTMLElement, layoutPane?: HTMLElement,
): (() => void) | undefined {
  const { defaultView } = anchor.ownerDocument;
  if (defaultView === null || !anchor.isConnected) return;
  const attach = (scope: HTMLElement) => {
    const candidate = scope.parentElement?.parentElement;
    const frame = overlayScope === undefined && candidate?.matches('#Main [style*="--gamepad-page-content-max-width:"]')
      ? candidate : undefined;
    const previousLayer = frame === undefined ? null : scope.parentElement?.previousElementSibling;
    let nativeBackdrop: Element | undefined;
    // Steam's repeat cadence can outrun its smooth scroll. Keep the current
    // virtual row mounted until Steam resolves the next one; leave focus,
    // input propagation and the navigation sound entirely to Steam.
    const followRepeat = (event: Event) => {
      const detail = (event as CustomEvent<{ button: number; is_repeat: boolean }>).detail;
      const up = 9, down = 10; // Decky GamepadButton.DIR_UP / DIR_DOWN
      if (!detail?.is_repeat || (detail.button !== up && detail.button !== down)) return;
      const target = event.target as Element | null;
      const row = target?.closest?.("[data-tableindex]")?.closest("[data-index]");
      if (row && scope.contains(row)) row.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    };
    scope.addEventListener?.("vgp_ondirection", followRepeat, true);
    const releaseScroll = guardNativeLibraryScroll(anchor.ownerDocument);
    let stopMeasuring: (() => void) | undefined;
    if (frame !== undefined) {
      owners.set(frame, anchor);
      const steamUi = frame.closest(".BasicUI");
      const measure = () => {
        if (owners.get(frame) !== anchor || !anchor.isConnected) return;
        if (steamUi === null) return;
        const height = defaultView.getComputedStyle(frame).getPropertyValue("--basicui-header-height").trim();
        if (!/^\d+(?:\.\d+)?px$/u.test(height)) {
          frame.style.removeProperty(headerClearance);
          return;
        }
        // The route slides into view. Its transformed bounds include that
        // temporary displacement, while layout offsets keep the final inset.
        let top = 0;
        let node: Element | null = frame;
        while (node instanceof defaultView.HTMLElement && node !== steamUi) {
          top += node.offsetTop;
          node = node.offsetParent;
        }
        if (node !== steamUi) top = frame.getBoundingClientRect().top - steamUi.getBoundingClientRect().top;
        const value = `${Math.max(0, Number.parseFloat(height) - Math.max(0, top))}px`;
        if (frame.style.getPropertyValue(headerClearance) !== value) frame.style.setProperty(headerClearance, value);
      };
      frame.setAttribute(frameMarker, platform);
      // Let Steam finish mounting the rows before reading layout. The CSS
      // header fallback covers the interval before the first measurement.
      const initialize = () => {
        if (owners.get(frame) !== anchor || !anchor.isConnected) return;
        const backdrop = previousLayer != null && previousLayer === frame.firstElementChild
          && defaultView.getComputedStyle(previousLayer).position === "absolute" ? previousLayer : undefined;
        measure();
        if (backdrop) {
          nativeBackdrop = backdrop;
          owners.set(backdrop, anchor);
          backdrop.setAttribute(nativeBackdropMarker, "");
        }
      };
      const pending = defaultView.requestAnimationFrame?.(initialize);
      if (pending === undefined) initialize();
      defaultView.addEventListener?.("resize", measure);
      stopMeasuring = () => {
        if (pending !== undefined) defaultView.cancelAnimationFrame(pending);
        defaultView.removeEventListener?.("resize", measure);
      };
    }
    owners.set(scope, anchor);
    scope.setAttribute(NATIVE_CONSOLE_ACHIEVEMENT_PAGE, platform);
    if (overlayScope !== undefined) scope.setAttribute(NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY, "");
    else scope.removeAttribute(NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY);
    return () => {
      scope.removeEventListener?.("vgp_ondirection", followRepeat, true);
      releaseScroll?.();
      stopMeasuring?.();
      if (nativeBackdrop !== undefined && owners.get(nativeBackdrop) === anchor) {
        owners.delete(nativeBackdrop);
        nativeBackdrop.removeAttribute(nativeBackdropMarker);
      }
      if (frame !== undefined && owners.get(frame) === anchor) {
        owners.delete(frame);
        frame.style.removeProperty(headerClearance);
        frame.removeAttribute(frameMarker);
      }
      if (owners.get(scope) !== anchor) return;
      owners.delete(scope);
      scope.removeAttribute(NATIVE_CONSOLE_ACHIEVEMENT_PAGE);
      scope.removeAttribute(NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY);
    };
  };
  if (overlayScope !== undefined) return overlayScope.contains(anchor) ? attach(overlayScope) : undefined;
  const pane = layoutPane ?? findNativeConsoleAchievementPane(anchor);
  return pane === undefined ? undefined : attach(pane);
}

const pane = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`;
const overlay = `[${NATIVE_CONSOLE_ACHIEVEMENT_OVERLAY}]`;
const themedPage = `[${frameMarker}]`;
const paintedHeader = `var(${headerClearance}, var(--basicui-header-height, 40px))`;
const theme = (console: ConsoleAchievementStyle) =>
  `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="${console}"], [${frameMarker}="${console}"]`;

// Steam places its hero art behind a z-index: 1 wrapper containing the scroll pane.
// Paint between those layers, including behind the top bar, and leave scrolling to Steam.
export const NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS = `
${pane}, ${themedPage}::after {
  background-color: var(--ac-console-backdrop-color);
  background-image: var(--ac-console-backdrop-image);
  background-repeat: no-repeat;
}
#Main ${themedPage} {
  padding-block-start: var(${headerClearance}, var(--basicui-header-height, revert-layer));
}
/* Keep Steam's backdrop and its raised fade in one layer beneath the console artwork. */
${themedPage} > [${nativeBackdropMarker}] {
  z-index: 0;
}
${themedPage}::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-image:
    linear-gradient(to bottom,
      var(--ac-console-header-color) ${paintedHeader},
      transparent calc(${paintedHeader} + 32px)),
    var(--ac-console-backdrop-image);
}
${themedPage} > * > ${pane}:not(${overlay}) {
  background: none;
}
/* Steam's library scroll pane has its own large inset above the original header. */
#Main ${themedPage} > * > ${pane}[${NATIVE_LIBRARY_ACHIEVEMENT_HERO_ACTIVE}]:not(${overlay}) {
  padding-block-start: var(--spacing-2, 8px);
}
${theme("ps1")} {
  --ac-console-header-color: #070d2f;
  --ac-console-backdrop-color: #060b28;
  --ac-console-backdrop-image:
    ${retroBackdrops.ps1};
}
${theme("ps2")} {
  --ac-console-header-color: #020411;
  --ac-console-backdrop-color: #020411;
  --ac-console-backdrop-image: ${ps2Towers};
}
${theme("ps3")} {
  --ac-console-header-color: #030c20;
  --ac-console-backdrop-color: #030c20;
  --ac-console-backdrop-image: ${ps3Wave};
}
${theme("ps4")} {
  --ac-console-header-color: #001442;
  --ac-console-backdrop-color: #00237a;
  --ac-console-backdrop-image: ${ps4Wave};
}
${theme("blades")} {
  --ac-console-header-color: #111a1d;
  --ac-console-backdrop-color: #111a1d;
  --ac-console-backdrop-image: ${bladesBackdrop};
}
${theme("ps5")} {
  --ac-console-header-color: #05070d;
  --ac-console-backdrop-color: #05070d;
  --ac-console-backdrop-image: ${ps5Lights};
}
${theme("n64")} {
  --ac-console-header-color: #202225;
  --ac-console-backdrop-color: #1b1d1f;
  --ac-console-backdrop-image:
    radial-gradient(ellipse at 50% 0%, #42474752, transparent 55%),
    linear-gradient(180deg, #2c2f31, #1f2123 37%, #181a1c);
}
[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="n64"]${overlay} {
  --ac-console-backdrop-image: linear-gradient(180deg, #242729, #1b1d1f 65%);
}
${theme("snes")} {
  --ac-console-header-color: #17152b;
  --ac-console-backdrop-color: #100e1d;
  --ac-console-backdrop-image:
    ${retroBackdrops.snes};
}
${theme("gb")} {
  --ac-console-header-color: #34343d;
  --ac-console-backdrop-color: #202127;
  --ac-console-backdrop-image: ${retroBackdrops.gb};
}
${theme("dreamcast")} {
  --ac-console-header-color: #203b55;
  --ac-console-backdrop-color: #102037;
  --ac-console-backdrop-image:
    ${retroBackdrops.dreamcast};
}
${theme("genesis")} {
  --ac-console-header-color: #202127;
  --ac-console-backdrop-color: #111116;
  --ac-console-backdrop-image:
    ${retroBackdrops.genesis};
}
${theme("nds")} {
  --ac-console-header-color: #263648;
  --ac-console-backdrop-color: #141f2d;
  --ac-console-backdrop-image:
    ${retroBackdrops.nds};
}
${theme("psp")} {
  --ac-console-header-color: #10233c;
  --ac-console-backdrop-color: #08111e;
  --ac-console-backdrop-image:
    ${retroBackdrops.psp};
}
${theme("gbc")} {
  --ac-console-header-color: #39265c;
  --ac-console-backdrop-color: #160f29;
  --ac-console-backdrop-image:
    ${retroBackdrops.gbc};
}
${theme("gba")} {
  --ac-console-header-color: #242455;
  --ac-console-backdrop-color: #10112f;
  --ac-console-backdrop-image:
    ${retroBackdrops.gba};
}
${theme("wii")} {
  --ac-console-header-color: #304b5a;
  --ac-console-backdrop-color: #deeaee;
  --ac-console-backdrop-image:
    ${retroBackdrops.wii};
  --color-text-body: #233d4d;
  --color-text-body-subtitle: #405f6e;
  --color-text-body-description: #405f6e;
  --color-text-heading: #203b4b;
  color: #233d4d;
}
${theme("gamecube")} {
  --ac-console-header-color: #100d29;
  --ac-console-backdrop-color: #0d0a22;
  --ac-console-backdrop-image:
    ${retroBackdrops.gamecube};
}
${theme("nes")} {
  --ac-console-header-color: #191a1c;
  --ac-console-backdrop-color: #101113;
  --ac-console-backdrop-image:
    ${retroBackdrops.nes};
}
`;
