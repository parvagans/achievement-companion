import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from "react";
import { getSteamHeaderArtworkUrl } from "./decky-steam-game-artwork";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroPlaytime,
  type NativeAchievementHeroSteamDetails,
} from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeSteamAchievementProgressSource } from "./decky-native-steam-achievement-queries";
import { NATIVE_STEAM_ROW_PROGRESS_CSS, observeNativeSteamRowProgress } from "./decky-native-steam-achievement-row-progress";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-steam-native-achievement-style", "steam-themed");
const hero = '[data-ac-native-achievement-hero="steam"]';
const pane = '[data-ac-console-achievement-page="steam"]';
const frame = '[data-ac-console-achievement-frame="steam"]';

const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_STEAM_ROW_PROGRESS_CSS, `
${pane}, ${frame} {
  --ac-console-header-color: #12171d;
  --ac-console-backdrop-color: #171d23;
  --ac-console-backdrop-image: linear-gradient(160deg, #202a32, #171d23 48%, #14191f);
}
${hero} {
  --ac-hero-edge: #526371;
  --ac-hero-radius: .6em;
  --ac-hero-soft: #c1cfda;
  --ac-hero-track: #0c141b;
  --ac-hero-fill: linear-gradient(90deg, #2488bd, #68c9f4);
  --ac-hero-fill-highlight: inset 0 1px #cfedff52;
  --ac-hero-glass: linear-gradient(125deg, #2d3a46, #1d272f 55%, #1b242c);
  --ac-hero-shadow: inset 0 1px #bac9d120, 0 5px 16px #0e141875;
  color: #f3f8fc;
}
${hero} .ac-native-hero-wordmark { inline-size: 1.15em; color: #90d9ff; }
${hero} .ac-native-hero-wordmark svg { inline-size: 1.15em; block-size: 1.15em; }
${hero} .ac-native-hero-progress progress { height: .52em; }
${hero} .ac-steam-achievement-title-art {
  position: absolute; inset: 0 0 0 auto; z-index: -1; width: 52%;
  pointer-events: none; opacity: .46;
  mask-image: linear-gradient(to right, transparent 3%, #000 68%);
}
${hero} .ac-steam-achievement-title-art img { width: 100%; height: 100%; object-fit: cover; object-position: center 38%; }
${hero} .ac-native-hero-main { min-width: 0; }
${pane} [data-tableindex]:is(.gpfocus, :focus-visible) {
  background-color: #334754;
}
`].join("\n");

function SteamStyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("steamAchievementStyle"), enabled, preference.set);
}

export function renderSteamAchievementStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <SteamStyleToggle renderToggle={renderToggle} />;
}

type SteamSchema = { readonly groups?: readonly { readonly archived?: boolean; readonly developeronly?: boolean;
  readonly achievements?: readonly { readonly archived?: boolean; readonly internal_key?: number }[] }[] };
type SteamUserProgress = { readonly achievements?: Readonly<Record<string, { readonly unlocked?: boolean }>> };

function readCounts(schema: SteamSchema | undefined, progress: SteamUserProgress | undefined) {
  if (!Array.isArray(schema?.groups) || progress?.achievements == null || typeof progress.achievements !== "object") return undefined;
  const keys = new Set<number>();
  for (const group of schema.groups) {
    if (group?.archived || group?.developeronly || !Array.isArray(group?.achievements)) continue;
    for (const row of group.achievements) {
      if (!row?.archived && typeof row?.internal_key === "number") keys.add(row.internal_key);
    }
  }
  if (keys.size === 0) return undefined;
  let earned = 0;
  for (const key of keys) if (progress.achievements[key]?.unlocked === true) earned += 1;
  return { earned, total: keys.size };
}

type SubscribeSteamArtwork = (appId: number, onChange: (sources: readonly string[]) => void) => () => void;

function SteamAchievementBackdropImage({ sources }: { readonly sources: readonly string[] }): ReactElement | null {
  const [index, setIndex] = useState(0);
  const [readySource, setReadySource] = useState<string>();
  const src = sources[index];
  return src === undefined ? null : <div className="ac-steam-achievement-title-art" aria-hidden="true" hidden={readySource !== src}>
    <img key={src} src={src} alt="" decoding="async"
      onError={() => setIndex(index + 1)}
      onLoad={({ currentTarget }) => {
        if (currentTarget.naturalWidth >= 420) setReadySource(src);
        else setIndex(index + 1);
      }} />
  </div>;
}

function SteamAchievementBackdrop({ appId, portrait, subscribe }: {
  readonly appId: number;
  readonly portrait: string | undefined;
  readonly subscribe: SubscribeSteamArtwork;
}): ReactElement {
  const [nativeSources, setNativeSources] = useState<readonly string[]>([]);
  useEffect(() => subscribe(appId, sources => setNativeSources(previous =>
    previous.length === sources.length && previous.every((url, index) => url === sources[index]) ? previous : sources,
  )), [appId, subscribe]);
  const sources = [...new Set([...nativeSources, getSteamHeaderArtworkUrl({ appid: appId }), portrait])]
    .filter((url): url is string => url !== undefined);
  return <SteamAchievementBackdropImage key={sources.join("\n")} sources={sources} />;
}

function SteamAchievementRowProgress({ pane }: { readonly pane: HTMLElement }): null {
  useLayoutEffect(() => observeNativeSteamRowProgress(pane), [pane]);
  return null;
}

export function NativeSteamGameAchievementStyle({ appId, viewer, client, steamDetails, surface, subscribeArtwork }: {
  readonly appId: number;
  readonly viewer: string;
  readonly client: NativeSteamAchievementProgressSource | undefined;
  readonly steamDetails: NativeAchievementHeroSteamDetails;
  readonly surface: NativeAchievementHeroSurface;
  readonly subscribeArtwork: SubscribeSteamArtwork;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  const subscribe = useCallback((listener: () => void) => {
    if (!enabled || client === undefined) return () => undefined;
    return client.getQueryCache().subscribe(({ query }) => {
      const key = query?.queryKey;
      if (key?.[0] === "achievements" && key[1] === appId
        && (key[2] === "schema" || (key[2] === "user_achievements" && key[3] === viewer))) listener();
    });
  }, [appId, client, enabled, viewer]);
  const readSchema = () => enabled ? client?.getQueryData(["achievements", appId, "schema"]) as SteamSchema | undefined : undefined;
  const readProgress = () => enabled ? client?.getQueryData(["achievements", appId, "user_achievements", viewer]) as SteamUserProgress | undefined : undefined;
  const schema = useSyncExternalStore(subscribe, readSchema, readSchema);
  const progress = useSyncExternalStore(subscribe, readProgress, readProgress);
  const counts = useMemo(() => readCounts(schema, progress), [schema, progress]);
  if (!enabled || counts === undefined) return null;

  const locale = readNativeSteamLocale();
  const { earned, total } = counts;
  return <AttachedNativeAchievementHero key={`${appId}:${viewer}`} platform="steam" style={style} surface={surface} render={({ host, layout, hardware }) => <>
    <SteamAchievementRowProgress pane={host.pane} />
    <NativeAchievementHero platform="steam" layout={layout} hardware={hardware} title={host.title} label={t("achievements")}
      artwork={host.artwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails.portraitArtwork}
      logo={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 3h8v6a4 4 0 0 1-8 0V3Zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v5m-4 3h8m-7 0v-3h6v3" />
      </svg>}
      progress={{ earned, total, label: t("steamAchievementProgress", { earned: formatNativeSteamNumber(earned, locale),
        total: formatNativeSteamNumber(total, locale) }), percent: formatNativeSteamPercent(earned / total, locale) }}
      metadata={steamDetails.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
      metrics={null}
      decoration={<SteamAchievementBackdrop key={appId} appId={appId} portrait={steamDetails.portraitArtwork} subscribe={subscribeArtwork} />}
    />
  </>} />;
}
