import { createElement, useId, useMemo, type CSSProperties, type ReactElement } from "react";
import type { NativeAchievementHeroHost } from "./decky-native-achievement-hero-host";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";

const classKeys = ["CompletionBackgroundContainer", "CompletionBackgroundLayer", "CompletionBackgroundIcons",
  "CompletionBackgroundIconsSurface", "StarsBackground", "Star", "AllGroupsCompleted"] as const;
type CompletionClasses = Record<typeof classKeys[number], string>;
type CompletionRenderer = (props: {
  readonly appid: number;
  readonly steamid: string;
  readonly className: string;
}) => ReactElement;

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
        || typeof memoizedProps["steamid"] !== "string" || !/^\d{17}$/u.test(memoizedProps["steamid"])) continue;
      const source = String(type);
      if (source.includes("CompletionBackgroundContainer") && source.includes("isCompleted")) {
        return { renderer: type as CompletionRenderer, appid: memoizedProps["appid"], steamid: memoizedProps["steamid"] };
      }
    }
  }
  return undefined;
}

export const NATIVE_N64_MASTERY_FOIL_CSS = `
[data-ac-native-achievement-hero="n64"] .ac-native-hero-body { position: relative; isolation: isolate; }
[data-ac-native-achievement-hero="n64"] .ac-native-hero-body > .ac-n64-mastery-foil {
  position: absolute;
  z-index: -1;
  inset: 1px;
  overflow: hidden;
  border-radius: inherit;
  pointer-events: none;
  --completion-icon-opacity: .22;
}
.ac-n64-mastery-foil-native { width: 100%; height: 100%; }
.ac-n64-mastery-foil.ac-n64-mastery-foil-static {
  background: linear-gradient(104deg, #263d61, #40314e);
}
.ac-n64-mastery-foil-static-tiles {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: .2em;
  position: absolute;
  inset: -15% 0;
  opacity: .16;
  transform: rotate(-12deg);
}
.ac-n64-mastery-foil-static-tiles img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
}
@media (prefers-reduced-motion: reduce) {
  .ac-n64-mastery-foil svg { animation: none !important; }
}
`;

function NativeN64MasteryMaterial({ host, models }: {
  readonly host: NativeAchievementHeroHost;
  readonly models: readonly NativeSteamAchievements[];
}): ReactElement {
  const patternId = `ac-n64-earned-${useId().replace(/\W/gu, "")}`;
  const classes = useMemo(() => {
    const runtime = globalThis as { DFL?: { findModule?: (match: (candidate: unknown) => boolean) => unknown } };
    const candidate = runtime.DFL?.findModule?.(isCompletionClasses);
    return isCompletionClasses(candidate) ? candidate : undefined;
  }, []);
  const source = useMemo(() => classes === undefined ? undefined : readNativeCompletion(host, classes), [host, classes]);
  const icons = useMemo(() => Array.from(new Set(models.filter(model => model.nTotal > 0 && model.nAchieved === model.nTotal)
    .flatMap(model => [...model.vecHighlight, ...model.vecAchievedHidden]
      .filter(row => row.bAchieved && row.strImage).map(row => row.strImage)))).slice(0, 12), [models]);

  if (source !== undefined && classes !== undefined) {
    return <div className="ac-n64-mastery-foil" aria-hidden="true">{createElement(source.renderer, {
      appid: source.appid, steamid: source.steamid, className: `ac-n64-mastery-foil-native ${classes.AllGroupsCompleted}`,
    })}</div>;
  }

  if (classes === undefined) {
    return <div className="ac-n64-mastery-foil ac-n64-mastery-foil-static" aria-hidden="true">
      <div className="ac-n64-mastery-foil-static-tiles">{icons.map(icon => <img key={icon} src={icon} alt="" decoding="async" />)}</div>
    </div>;
  }

  // The compact overlay can omit the native component. Use the same shipped Steam
  // classes and motion with a small repeating surface of this player's earned art.
  const tileSize = 32;
  const columns = 6;
  const tileWidth = tileSize * columns;
  return <div className={`ac-n64-mastery-foil ${classes.CompletionBackgroundContainer} ${classes.AllGroupsCompleted}`} aria-hidden="true">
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

export function NativeN64MasteryFoil({ host, models, mastered }: {
  readonly host: NativeAchievementHeroHost;
  readonly models: readonly NativeSteamAchievements[];
  readonly mastered: boolean;
}): ReactElement | null {
  return mastered ? <NativeN64MasteryMaterial host={host} models={models} /> : null;
}
