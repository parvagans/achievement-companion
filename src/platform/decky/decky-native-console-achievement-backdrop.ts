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
    radial-gradient(ellipse at 86% 6%, #617be289, transparent 53%),
    radial-gradient(circle at 81% -18%, transparent 52%, #8fbfff33 52.2%, #090f1455 52.6%, transparent 53%),
    radial-gradient(circle at 81% -18%, transparent 58%, #87979d16 58.2%, #090f1455 58.6%, transparent 59%),
    linear-gradient(160deg, #263e92, #101e5c 49%, #060b2a);
}
${theme("ps2")} {
  --ac-console-header-color: #020411;
  --ac-console-backdrop-color: #020411;
  --ac-console-backdrop-image:
    linear-gradient(90deg, #030515c9 20%, transparent 90%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='xMaxYMid slice'%3E%3Cdefs%3E%3ClinearGradient id='glass' x2='0' y2='1'%3E%3Cstop stop-color='%23618fff' stop-opacity='.64'/%3E%3Cstop offset='1' stop-color='%231c3abb' stop-opacity='0'/%3E%3C/linearGradient%3E%3Cg id='tower'%3E%3Cpath fill='url(%23glass)' d='M0 0L42 18L84 0V380H0Z'/%3E%3Cpath fill='%23071253' opacity='.45' d='M42 18L84 0V380L42 380Z'/%3E%3Cpath fill='%2394deff' d='M0 0L42-18L84 0L42 18Z'/%3E%3C/g%3E%3C/defs%3E%3Cg opacity='.3'%3E%3Cuse href='%23tower' transform='translate(670 298) scale(.5)'/%3E%3Cuse href='%23tower' transform='translate(753 186) scale(.85)'/%3E%3Cuse href='%23tower' transform='translate(890 254) scale(.65)'/%3E%3Cuse href='%23tower' transform='translate(978 124) scale(1.16)'/%3E%3Cuse href='%23tower' transform='translate(1103 218) scale(.6)'/%3E%3Cuse href='%23tower' transform='translate(820 383) scale(1.3)'/%3E%3Cuse href='%23tower' transform='translate(1060 321) scale(1.8)'/%3E%3C/g%3E%3C/svg%3E"),
    radial-gradient(ellipse at 82% 38%, #233fb065, transparent 56%),
    radial-gradient(ellipse at 4% 28%, #10132c, transparent 62%),
    linear-gradient(#0b0c1a, #020411 83%);
}
${theme("ps3")} {
  --ac-console-header-color: #030c20;
  --ac-console-backdrop-color: #030c20;
  --ac-console-backdrop-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='silk' x2='0' y2='1'%3E%3Cstop stop-color='%23b3f1ff' stop-opacity='.33'/%3E%3Cstop offset='.46' stop-color='%2354b8ff' stop-opacity='.12'/%3E%3Cstop offset='1' stop-color='%230d5bcb' stop-opacity='0'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23silk)' d='M0 278C355 70 749 559 1200 223V446C682 543 425 164 0 422Z'/%3E%3Cg fill='none' stroke='%23afeaff' opacity='.29'%3E%3Cpath d='M0 278C355 70 749 559 1200 223'/%3E%3Cpath opacity='.45' d='M0 298C355 66 749 532 1200 205'/%3E%3Cpath opacity='.6' d='M0 314C390 55 785 558 1200 242'/%3E%3C/g%3E%3C/svg%3E"),
    radial-gradient(ellipse 122% 103% at -6% -30%, transparent 88%, #2f4d7528 92%, #6a90be4d 95%, #b4cfe760 96%, transparent 97%),
    radial-gradient(ellipse 132% 113% at -3% -18%, transparent 86%, #122a5950 92%, #75aeff42 96%, transparent 98%),
    radial-gradient(ellipse 113% 82% at 89% 157%, transparent 89%, #245aaf34 91%, #5796eb66 96%, transparent 98%),
    radial-gradient(ellipse at 91% 18%, #256eaf80, transparent 62%),
    linear-gradient(145deg, #020818, #0b2952 57%, #030c20);
}
${theme("ps4")} {
  --ac-console-header-color: #001442;
  --ac-console-backdrop-color: #00237a;
  --ac-console-backdrop-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='none'%3E%3Cdefs%3E%3ClinearGradient id='wave' x2='0' y2='1'%3E%3Cstop stop-color='%2398ffff' stop-opacity='.33'/%3E%3Cstop offset='1' stop-color='%23067eff' stop-opacity='.03'/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath fill='url(%23wave)' d='M0 415C370 690 690 60 1200 264V357C740 90 470 725 0 498Z'/%3E%3Cpath fill='none' stroke='%237be2ff' stroke-opacity='.42' stroke-width='2' d='M0 415C370 690 690 60 1200 264'/%3E%3Cpath fill='%2311afff' fill-opacity='.16' d='M0 338C490 700 838 108 1200 320V370C815 75 422 790 0 380Z'/%3E%3C/svg%3E"),
    radial-gradient(ellipse 107% 74% at 92% 151%, transparent 86%, #0857cb33 91%, #409eff85 97%, transparent 99%),
    radial-gradient(ellipse at 99% 8%, #0070eeb8, transparent 63%),
    linear-gradient(143deg, #001442, #003ca3 58%, #001c65);
}
${theme("blades")} {
  --ac-console-header-color: #111a1d;
  --ac-console-backdrop-color: #111a1d;
  --ac-console-backdrop-image:
    radial-gradient(ellipse 115% 95% at 9% -38%, transparent 86%, #a6b39716 91%, #d7dbc328 92%, #59674b14 94%, transparent 98%),
    radial-gradient(ellipse 116% 105% at 98% -27%, transparent 83%, #425a3126 88%, #9db17d24 90%, transparent 94%),
    radial-gradient(ellipse at 88% 7%, #81b51e54, transparent 60%),
    linear-gradient(161deg, #354449, #202c30 53%, #111a1d 93%);
}
${theme("ps5")} {
  --ac-console-header-color: #05070d;
  --ac-console-backdrop-color: #05070d;
  --ac-console-backdrop-image:
    radial-gradient(circle at 82% 17%, #fff9 0 1px, #c8dfff33 2px, transparent 6px),
    radial-gradient(circle at 77% 21%, #dbe8ff55 0 1px, transparent 3px),
    radial-gradient(circle at 91% 28%, #deefff42 0 2px, transparent 8px),
    radial-gradient(circle at 86% 13%, #ffdbaa26 0 3px, transparent 12px),
    radial-gradient(circle at 15% 76%, #a9cdff22 0 2px, transparent 9px),
    radial-gradient(ellipse 86% 85% at 123% -46%, transparent 77%, #84b5ff21 80%, #285cc642 83%, transparent 92%),
    radial-gradient(ellipse 57% 51% at 86% 6%, #2667d16b, transparent),
    radial-gradient(ellipse 67% 26% at 21% 2%, #c5ac9742, transparent),
    linear-gradient(168deg, #1b1e27, #0c111d 47%, #05070d 91%);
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
    radial-gradient(ellipse at 10% 0%, #7963bc78, transparent 54%),
    linear-gradient(174deg, transparent 61%, #cdc9ff26 61.15%, #08071d80 61.45%, transparent 63%),
    linear-gradient(174deg, transparent 66%, #cabcd016 66.15%, #0e0c1460 66.45%, transparent 68%),
    linear-gradient(156deg, #373251, #211d38 52%, #131124);
}
${theme("gb")} {
  --ac-console-header-color: #34343d;
  --ac-console-backdrop-color: #202127;
  --ac-console-backdrop-image: linear-gradient(155deg, #454550, #202127 74%);
}
${theme("dreamcast")} {
  --ac-console-header-color: #203b55;
  --ac-console-backdrop-color: #102037;
  --ac-console-backdrop-image:
    radial-gradient(ellipse 66% 118% at 108% 90%, transparent 69%, #92d5ff19 69.25%, transparent 70% 76%, #a7d9fa18 76.25%, transparent 77%),
    radial-gradient(ellipse at 2% 2%, #365879, transparent 70%),
    linear-gradient(145deg, #1a3855, #0d1d30);
}
${theme("genesis")} {
  --ac-console-header-color: #202127;
  --ac-console-backdrop-color: #111116;
  --ac-console-backdrop-image:
    repeating-linear-gradient(90deg, #ffffff06 0 1px, transparent 1px 24px),
    repeating-linear-gradient(#ffffff06 0 1px, transparent 1px 24px),
    radial-gradient(ellipse at 98% 0%, #512232, transparent 53%),
    linear-gradient(150deg, #24252b, #101116);
}
${theme("nds")} {
  --ac-console-header-color: #263648;
  --ac-console-backdrop-color: #141f2d;
  --ac-console-backdrop-image:
    repeating-linear-gradient(#c0e0ff08 0 1px, transparent 1px 16px),
    repeating-linear-gradient(90deg, #c0e0ff08 0 1px, transparent 1px 16px),
    linear-gradient(155deg, #354a61, #142132 75%);
}
${theme("psp")} {
  --ac-console-header-color: #10233c;
  --ac-console-backdrop-color: #08111e;
  --ac-console-backdrop-image:
    radial-gradient(ellipse 96% 65% at 73% -26%, #0079cb99, transparent 98%),
    linear-gradient(145deg, #142945, #080f1a 73%);
}
${theme("gbc")} {
  --ac-console-header-color: #39265c;
  --ac-console-backdrop-color: #160f29;
  --ac-console-backdrop-image:
    radial-gradient(ellipse at 12% -10%, #a374ef55, transparent 54%),
    radial-gradient(ellipse at 105% 90%, #4b76ad38, transparent 48%),
    linear-gradient(155deg, #382454, #19122e 70%);
}
${theme("gba")} {
  --ac-console-header-color: #242455;
  --ac-console-backdrop-color: #10112f;
  --ac-console-backdrop-image:
    radial-gradient(ellipse 65% 100% at 122% 55%, transparent 68%, #aaaaff22 68.2%, #08093144 69%, transparent 70%),
    radial-gradient(ellipse 67% 102% at 122% 55%, transparent 68%, #aaaaff18 68.2%, #08093133 69%, transparent 70%),
    radial-gradient(ellipse at 32% -12%, #9390ff64, transparent 62%),
    radial-gradient(ellipse at 104% 91%, #7976de33, transparent 58%),
    linear-gradient(154deg, #37376e, #232453 39%, #171937 77%, #14172d);
}
${theme("wii")} {
  --ac-console-header-color: #304b5a;
  --ac-console-backdrop-color: #deeaee;
  --ac-console-backdrop-image:
    repeating-linear-gradient(0deg,#6786950a 0 1px,transparent 1px 4px),
    radial-gradient(ellipse at 42% 0%, #fff, transparent 80%),
    linear-gradient(#e9f1f3,#cadce2);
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
    radial-gradient(ellipse at 30% 46%, #110e2ce0, transparent 79%),
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 700' preserveAspectRatio='xMaxYMid slice'%3E%3Cdefs%3E%3Cg id='block' stroke='%23dfd3ff' stroke-width='1' stroke-opacity='.3'%3E%3Cpath fill='%23c9aaff' d='M0 0l86-50 86 50-86 50Z'/%3E%3Cpath fill='%238357de' d='M0 0l86 50v100L0 100Z'/%3E%3Cpath fill='%233c359e' d='M86 50l86-50v100l-86 50Z'/%3E%3C/g%3E%3C/defs%3E%3Cg opacity='.26'%3E%3Cuse href='%23block' x='748' y='186'/%3E%3Cuse href='%23block' x='920' y='186'/%3E%3Cuse href='%23block' x='834' y='236'/%3E%3Cuse href='%23block' x='1006' y='236'/%3E%3Cuse href='%23block' x='920' y='286'/%3E%3Cuse href='%23block' x='1006' y='136'/%3E%3C/g%3E%3C/svg%3E"),
    radial-gradient(ellipse at 85% 32%, #554491, transparent 57%),
    linear-gradient(145deg, #241944, #151136 62%, #090820);
}
${theme("nes")} {
  --ac-console-header-color: #191a1c;
  --ac-console-backdrop-color: #101113;
  --ac-console-backdrop-image:
    radial-gradient(ellipse at 87% 1%, #b52b2733, transparent 53%),
    linear-gradient(90deg, transparent 78%, #07070966 78% 89%, #fbfaf522 89% 89.2%, transparent 89.2%),
    linear-gradient(180deg, transparent 34%, #efeee623 34.2%, #06060866 34.5% 39%, transparent 39.2%),
    linear-gradient(155deg, #37383a, #212225 52%, #101113);
}
`;
