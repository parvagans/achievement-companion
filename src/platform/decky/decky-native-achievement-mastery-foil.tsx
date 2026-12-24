import { createElement, useId, useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactElement } from "react";
import type { NativeAchievementHeroHost } from "./decky-native-achievement-hero-host";
import { readSteamCachedAchievementIcon } from "./decky-native-achievement-list-artwork";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import { nativeRetroAchievementsBadgeImage } from "./decky-native-steam-achievement-conversion";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";

const classKeys = ["CompletionBackgroundContainer", "CompletionBackgroundLayer", "CompletionBackgroundIcons",
  "CompletionBackgroundIconsSurface", "StarsBackground", "Star", "AllGroupsCompleted"] as const;
type CompletionClasses = Record<typeof classKeys[number], string>;
type CompletionRenderer = (props: {
  readonly appid: number;
  readonly steamid: string;
  readonly className: string;
  readonly backgroundClassName?: string;
  readonly noStars?: boolean;
}) => ReactElement;

type CompletionIdentity = { readonly appid: number; readonly steamid: string };
const steamId = /^\d{17}$/u;
const earnedRetroBadge = /^https:\/\/(?:i|media)\.retroachievements\.org\/Badge\/\d+\.png$/iu;

function isCompletionClasses(candidate: unknown): candidate is CompletionClasses {
  if (typeof candidate !== "object" || candidate === null) return false;
  const styles = candidate as Record<string, unknown>;
  return classKeys.every(key => typeof styles[key] === "string" && /^[\w-]+$/u.test(styles[key]));
}

interface SteamFiber {
  readonly type?: unknown;
  readonly memoizedProps?: Record<string, unknown>;
  readonly return?: SteamFiber | null;
}

/** Steam owns the completion renderer. Recover its type from this title's mounted header or set row. */
function readNativeCompletion(host: NativeAchievementHeroHost, classes: CompletionClasses) {
  const marker = `.${classes.CompletionBackgroundContainer}`;
  const candidates = [host.header?.querySelector?.(marker), host.pane?.querySelector?.(marker)];
  for (const element of candidates) {
    if (element == null) continue;
    const key = Object.keys(element).find(prop => prop.startsWith("__reactFiber$"));
    let fiber = key === undefined ? undefined : (element as unknown as Record<string, SteamFiber>)[key];
    for (let depth = 0; fiber != null && depth < 16; depth++, fiber = fiber.return ?? undefined) {
      const { type, memoizedProps } = fiber;
      if (typeof type !== "function" || typeof memoizedProps?.["appid"] !== "number"
        || typeof memoizedProps["steamid"] !== "string" || !steamId.test(memoizedProps["steamid"])) continue;
      const source = String(type);
      if (source.includes("CompletionBackgroundContainer") && source.includes("isCompleted")) {
        return { renderer: type as CompletionRenderer, appid: memoizedProps["appid"], steamid: memoizedProps["steamid"] };
      }
    }
  }
  return undefined;
}

function readModernCompletionIdentity(host: NativeAchievementHeroHost): CompletionIdentity | undefined {
  for (const { memoizedProps } of nativeAncestors(host.header)) {
    const value = memoizedProps?.["value"] as { appid?: unknown; targetsteamid?: unknown; showGlobalRate?: unknown } | undefined;
    if (typeof value?.appid === "number" && Number.isSafeInteger(value.appid) && value.appid > 0
      && typeof value.targetsteamid === "string" && steamId.test(value.targetsteamid) && typeof value.showGlobalRate === "boolean") {
      return { appid: value.appid, steamid: value.targetsteamid };
    }
  }
  return undefined;
}

function isModernCompletionRenderer(candidate: unknown): candidate is CompletionRenderer {
  if (typeof candidate !== "function") return false;
  const source = String(candidate);
  return ["appid", "steamid", "groupid", "backgroundClassName", ".isCompleted", "icon_achieved", "dlcRatio"]
    .every(signature => source.includes(signature));
}

function readModernNativeCompletion(host: NativeAchievementHeroHost | undefined, verifiedIdentity?: CompletionIdentity) {
  const identity = verifiedIdentity ?? (host === undefined ? undefined : readModernCompletionIdentity(host));
  if (identity === undefined) return undefined;
  const tiles = host?.header.querySelector<HTMLElement>('[style*="--tile-width:"]');
  for (const { type, memoizedProps } of nativeAncestors(tiles ?? undefined)) {
    if (!isModernCompletionRenderer(type) || memoizedProps?.["appid"] !== identity.appid
      || memoizedProps["steamid"] !== identity.steamid || memoizedProps["groupid"] !== undefined) continue;
    const className = memoizedProps["className"];
    const backgroundClassName = memoizedProps["backgroundClassName"];
    return { ...identity, renderer: type, className: typeof className === "string" ? className : "",
      ...(typeof backgroundClassName === "string" ? { backgroundClassName } : {}) };
  }
  // The compact overlay and Your Stuff have no whole-title completion header.
  const runtime = globalThis as { DFL?: { findVar?: (match: (candidate: unknown) => boolean) => unknown } };
  const renderer = runtime.DFL?.findVar?.(isModernCompletionRenderer);
  return isModernCompletionRenderer(renderer) ? { ...identity, renderer, className: "" } : undefined;
}

/** Undo Steam's app-specific cache prefix only for this mastery surface's verified earned RA badge URLs. */
export function observeNativeCompletionArtwork(scope: HTMLElement, appId: number, earnedIcons: readonly string[]): () => void {
  const owner = scope.ownerDocument.defaultView as (Window & typeof globalThis) | null;
  if (owner === null) return () => undefined;
  const eligible = new Set(earnedIcons.filter(icon => earnedRetroBadge.test(icon)));
  if (eligible.size === 0) return () => undefined;
  const cachePath = `/clientassets/achievements/${appId}/`;
  const repair = () => {
    for (const image of scope.querySelectorAll("svg image[href]")) {
      const source = readSteamCachedAchievementIcon(image.getAttribute("href"), cachePath);
      if (source !== undefined && eligible.has(source)) image.setAttribute("href", source);
    }
  };
  const observer = new owner.MutationObserver(repair);
  observer.observe(scope, { childList: true, subtree: true, attributes: true, attributeFilter: ["href"] });
  repair();
  return () => observer.disconnect();
}

export const NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS = `
[data-ac-native-achievement-hero] > .ac-native-hero-body { position: relative; isolation: isolate; }
[data-ac-your-stuff-mastered] { position: relative; isolation: isolate; overflow: hidden; }
[data-ac-native-achievement-hero] > .ac-native-hero-body > .ac-native-mastery-foil,
[data-ac-your-stuff-mastered] > .ac-native-mastery-foil {
  position: absolute;
  z-index: -1;
  inset: 1px;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
  --completion-icon-opacity: var(--ac-mastery-icon-opacity, .22);
}
.ac-native-mastery-foil[data-ac-paused] * { animation-play-state: paused !important; }
.ac-native-mastery-foil-native { width: 100%; height: 100%; }
.ac-native-mastery-foil.ac-native-mastery-foil-static {
  background: var(--ac-mastery-fallback, linear-gradient(104deg, #263d61, #40314e));
}
.ac-native-mastery-foil-static-tiles {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: .2em;
  position: absolute;
  inset: -15% 0;
  opacity: .16;
  transform: rotate(-12deg);
}
.ac-native-mastery-foil-static-tiles img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}
@media (prefers-reduced-motion: reduce) {
  .ac-native-mastery-foil svg { animation: none !important; }
}
`;

export function NativeAchievementMasteryFoil({ host, models, identity, steamIcons }: {
  readonly host?: NativeAchievementHeroHost;
  readonly identity?: CompletionIdentity;
  readonly models: readonly NativeSteamAchievements[];
  readonly steamIcons?: readonly string[];
}): ReactElement {
  const patternId = `ac-ra-earned-${useId().replace(/\W/gu, "")}`;
  const scope = useRef<HTMLDivElement>(null);
  const classes = useMemo(() => {
    const runtime = globalThis as { DFL?: { findModule?: (match: (candidate: unknown) => boolean) => unknown } };
    const candidate = runtime.DFL?.findModule?.(isCompletionClasses);
    return isCompletionClasses(candidate) ? candidate : undefined;
  }, []);
  const legacy = useMemo(() => classes === undefined || host === undefined ? undefined : readNativeCompletion(host, classes), [host, classes]);
  const modern = useMemo(() => classes === undefined || identity !== undefined ? readModernNativeCompletion(host, identity) : undefined,
    [host, classes, identity]);
  const earnedIcons = useMemo(() => steamIcons ?? Array.from(new Set(models.filter(model => model.nTotal > 0 && model.nAchieved === model.nTotal)
    .flatMap(model => [...model.vecHighlight, ...model.vecAchievedHidden]
      .filter(row => row.bAchieved && row.strImage).map(row => nativeRetroAchievementsBadgeImage(row.strImage, true))))), [models, steamIcons]);
  // Steam keeps the completion icons and sparkles running even offscreen.
  // Freeze them while navigating, without restarting their animation timeline.
  useLayoutEffect(() => {
    const foil = scope.current;
    const view = foil?.ownerDocument.defaultView;
    if (!foil || !view?.IntersectionObserver) return;
    const pane = foil.closest("[data-ac-console-achievement-page]") ?? foil.ownerDocument;
    let visible = true;
    let timer: number | undefined;
    const sync = () => foil.toggleAttribute("data-ac-paused", !visible || timer !== undefined);
    const observer = new view.IntersectionObserver(entries => {
      visible = entries[entries.length - 1]?.isIntersecting ?? false;
      sync();
    });
    observer.observe(foil);
    const pause = () => {
      if (!visible) return;
      view.clearTimeout(timer);
      timer = view.setTimeout(() => { timer = undefined; sync(); }, 180);
      sync();
    };
    pane.addEventListener("scroll", pause, true);
    pane.addEventListener("vgp_ondirection", pause, true);
    return () => {
      observer.disconnect();
      view.clearTimeout(timer);
      pane.removeEventListener("scroll", pause, true);
      pane.removeEventListener("vgp_ondirection", pause, true);
      foil.removeAttribute("data-ac-paused");
    };
  }, [modern?.appid, legacy?.appid, classes]);
  const modernAppId = modern?.appid;
  useLayoutEffect(() => {
    const element = scope.current;
    if (element === null || modernAppId === undefined) return;
    return observeNativeCompletionArtwork(element, modernAppId, earnedIcons);
  }, [modernAppId, earnedIcons]);

  if (modern !== undefined) {
    return <div ref={scope} className="ac-native-mastery-foil" aria-hidden="true">{createElement(modern.renderer, {
      appid: modern.appid, steamid: modern.steamid, className: `ac-native-mastery-foil-native ${modern.className}`,
      ...("backgroundClassName" in modern ? { backgroundClassName: modern.backgroundClassName } : {}),
      noStars: false,
    })}</div>;
  }

  if (legacy !== undefined && classes !== undefined) {
    return <div ref={scope} className="ac-native-mastery-foil" aria-hidden="true">{createElement(legacy.renderer, {
      appid: legacy.appid, steamid: legacy.steamid, className: `ac-native-mastery-foil-native ${classes.AllGroupsCompleted}`,
    })}</div>;
  }

  const icons = earnedIcons.slice(0, 12);
  if (classes === undefined) {
    return <div className="ac-native-mastery-foil ac-native-mastery-foil-static" aria-hidden="true">
      <div className="ac-native-mastery-foil-static-tiles">{icons.map(icon => <img key={icon} src={icon} alt="" decoding="async" />)}</div>
    </div>;
  }

  // The compact overlay can omit the native component. Use the same shipped Steam
  // classes and motion with a small repeating surface of this player's earned art.
  const tileSize = 32;
  const columns = 6;
  const tileWidth = tileSize * columns;
  return <div ref={scope} className={`ac-native-mastery-foil ${classes.CompletionBackgroundContainer} ${classes.AllGroupsCompleted}`} aria-hidden="true">
    <div className={classes.CompletionBackgroundLayer}>
      {icons.length > 0 && <div className={classes.CompletionBackgroundIcons} style={{
        "--tile-width": `${tileWidth}px`, "--scroll-speed": "30s",
      } as CSSProperties}>
        <svg className={classes.CompletionBackgroundIconsSurface}>
          <defs><pattern id={patternId} patternUnits="userSpaceOnUse" width={tileWidth} height={tileSize * 2}>
            {Array.from({ length: columns * 2 }, (_, index) => <image key={index} href={icons[index % icons.length]}
              x={index % columns * tileSize} y={Math.floor(index / columns) * tileSize} width={tileSize} height={tileSize} />)}
          </pattern></defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>}
      <div className={classes.StarsBackground}>{[.09, .27, .44, .68, .84].map((delay, index) =>
        <svg key={delay} className={classes.Star} style={{ "--delay": delay, "--scale": .35 + index / 9 } as CSSProperties}
          viewBox="0 0 16 16" fill={index % 2 ? "var(--color-blue-10, #83b9ff)" : "var(--color-plum-10, #c0a3ef)"}>
          <path d="M8 0 9.5 6.5 16 8l-6.5 1.5L8 16 6.5 9.5 0 8l6.5-1.5Z" />
        </svg>)}</div>
    </div>
  </div>;
}
