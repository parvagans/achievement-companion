import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from "react";
import { getNativeSteamAchievementArtworkSources } from "../../providers/steam/artwork";
import globalStatsGlobe from "./assets/globe.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import steamLogo from "./assets/steam.svg";
import { NativeAchievementUnlockTime } from "./decky-native-achievement-dates";
import { getSteamLibraryHeroArtworkUrl } from "./decky-steam-game-artwork";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroLatest,
  NativeAchievementHeroPlaytime, type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView,
} from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import { isNativeSteamAchievementQueryKey, readNativeSteamAchievementProgress, readNativeSteamAchievementSchema,
  type NativeSteamAchievementProgressSource } from "./decky-native-steam-achievement-queries";
import { NATIVE_STEAM_ROW_PROGRESS_CSS, observeNativeSteamRowProgress } from "./decky-native-steam-achievement-row-progress";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-steam-native-achievement-style", "steam-themed");
const hero = '[data-ac-native-achievement-hero="steam"]';
const pane = '[data-ac-console-achievement-page="steam"]';
const compactHero = `${hero}[data-layout="compact"]`;
const compactOverlay = `${pane}[data-ac-console-achievement-overlay][data-ac-native-achievement-layout="compact"]`;
const overlayHero = `${compactOverlay} ${compactHero}`;
const frame = '[data-ac-console-achievement-frame="steam"]';

export const NATIVE_STEAM_HERO_STYLE = `
${pane}, ${frame} {
  --ac-console-header-color: #12171d;
  --ac-console-backdrop-color: #171d23;
  --ac-console-backdrop-image: linear-gradient(160deg, #202a32, #171d23 48%, #14191f);
}
${pane}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${pane} {
  --ac-rarity-icon-mask: url("${globalStatsGlobe}");
  --ac-native-achievement-control-focus: #a6e2fc;
  --ac-native-achievement-control-fill: #243d50;
  --ac-row-radius: 6px;
  --ac-row-glass: #263745;
  --ac-row-surface: linear-gradient(110deg, #293d4e, #263745 66%, #304752);
  --ac-row-edge: inset 0 0 0 1px #a6e2fc, inset .2em 0 #66c7e9;
  --ac-row-reflection: linear-gradient(172deg, #afd9f31c, transparent 56%);
}
${hero} {
  --ac-hero-edge: #456171;
  --ac-hero-radius: .6em;
  --ac-hero-soft: #c1cfda;
  --ac-hero-track: #0c141b;
  --ac-hero-fill: linear-gradient(90deg, #2488bd, #68c9f4);
  --ac-hero-fill-highlight: inset 0 1px #cfedff52;
  --ac-hero-glass: linear-gradient(120deg, #202f3b, #151f28 62%, #101a23);
  --ac-hero-reflection: linear-gradient(150deg, #a9def614, transparent 46%);
  --ac-hero-shadow: inset 0 1px #d1e8f116;
  color: #f3f8fc;
}
${hero} .ac-native-hero-wordmark { inline-size: auto; }
${hero} .ac-steam-hero-symbol {
  inline-size: 1.22em; block-size: 1.22em; background: #b7e5f8;
  mask: url("${steamLogo}") center / contain no-repeat;
}
${hero} .ac-native-hero-brand { padding-block-end: .12em; border-block-end: 0; }
${hero} .ac-native-hero-identity { color: #b6c8d4; }
${hero} .ac-native-hero-count {
  color: #f0f8ff; line-height: 1.15; text-shadow: 0 1px 5px #0d161e;
}
${hero} .ac-native-hero-progress progress { height: .42em; }
${hero} .ac-native-hero-progress progress::-webkit-progress-value { border-radius: inherit; }
${hero} .ac-native-hero-progress span { color: #d3ebfa; }
${hero} .ac-steam-achievement-title-art {
  position: absolute; inset: 0 0 0 auto; z-index: -1; width: 58%;
  pointer-events: none; opacity: .7;
  mask-image: linear-gradient(to right, transparent 14%, #000 82%);
}
${hero} .ac-steam-achievement-title-art img { width: 100%; height: 100%; object-fit: cover; object-position: center 38%; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; padding: .3em .55em;
  background: linear-gradient(90deg, #101a25b8, #101a256b);
  border-radius: .26em;
}
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; }
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: var(--ac-hero-soft); }
${compactHero} { padding: .34em .68em .42em; }
${compactHero} .ac-native-hero-body { margin-block-start: .2em; }
${compactHero} .ac-native-hero-title { font-size: 1.31em; }
${compactHero} .ac-native-hero-art { width: 3em; height: 3em; }
${compactHero} > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .12em .5em;
  margin-block-start: .36em; padding-block: .16em;
}
${compactHero} .ac-native-hero-latest-content { flex: 1 1 12em; margin: 0; gap: .4em; }
${compactHero} .ac-native-hero-latest-content img { width: 1.4em; height: 1.4em; }
${compactHero} .ac-native-hero-latest-content > div {
  display: flex; flex: 1; align-items: baseline; gap: .48em; min-width: 0;
}
${compactHero} .ac-native-hero-latest-content br { display: none; }
${compactHero} .ac-native-hero-latest-content strong {
  flex: 0 1 auto; min-width: 0; font-size: .86em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${compactHero} .ac-native-hero-latest-content time { flex: none; }
${compactOverlay} > :last-child { row-gap: 5px; }
${overlayHero} { padding-block: .24em .32em; }
${overlayHero} .ac-native-hero-body { gap: .55em; }
${overlayHero} .ac-native-hero-art { width: 2.45em; height: 2.45em; }
${overlayHero} .ac-native-hero-main {
  display: flex; flex-wrap: wrap; align-items: baseline; gap: .08em .7em;
}
${overlayHero} .ac-native-hero-title { font-size: 1.17em; min-inline-size: 0; }
${overlayHero} .ac-native-hero-metadata { margin-block-start: 0; }
${overlayHero} .ac-native-hero-progress { flex: 1 1 100%; margin-block-start: .02em; }
${overlayHero} > .ac-native-hero-latest {
  margin-block-start: .22em; padding: .16em 0 0;
  border-block-start: 1px solid #99c5df35; border-radius: 0; background: none;
}
${overlayHero} .ac-native-hero-latest-content img { width: 1.25em; height: 1.25em; }
`;

const style = [NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS, NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_STEAM_ROW_PROGRESS_CSS, NATIVE_STEAM_HERO_STYLE].join("\n");

function SteamStyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("steamAchievementStyle"), enabled, preference.set);
}

export function renderSteamAchievementStyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <SteamStyleToggle renderToggle={renderToggle} />;
}

interface SteamAchievementSchemaRow {
  readonly archived?: boolean;
  readonly internal_key?: number;
  readonly name?: string;
  readonly icon_achieved?: string;
}

type SteamSchema = { readonly groups?: readonly { readonly archived?: boolean; readonly developeronly?: boolean;
  readonly achievements?: readonly SteamAchievementSchemaRow[] }[] };
type SteamUserProgress = { readonly achievements?: Readonly<Record<number, {
  readonly unlocked?: boolean; readonly unlock_time?: number;
}>> };

export function readNativeSteamHeroProgress(appId: number, schema: SteamSchema | undefined, progress: SteamUserProgress | undefined) {
  if (!Array.isArray(schema?.groups) || progress?.achievements == null || typeof progress.achievements !== "object") return undefined;
  const keys = new Set<number>();
  let earned = 0;
  let latest: { strName: string; strImage: string; artworkSources: readonly string[]; rtUnlocked: number } | undefined;
  for (const group of schema.groups) {
    if (group?.archived || group?.developeronly || !Array.isArray(group?.achievements)) continue;
    for (const row of group.achievements as readonly SteamAchievementSchemaRow[]) {
      const key = row?.internal_key;
      if (row?.archived || typeof key !== "number" || keys.has(key)) continue;
      keys.add(key);
      const status = progress.achievements[key];
      if (status?.unlocked !== true) continue;
      earned += 1;
      const seconds = status.unlock_time;
      if (typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds <= 8.64e12
        && seconds > (latest?.rtUnlocked ?? 0) && typeof row.name === "string" && row.name.trim() !== "") {
        const artwork = typeof row.icon_achieved === "string" ? row.icon_achieved : undefined;
        const artworkSources = getNativeSteamAchievementArtworkSources(appId, artwork);
        latest = { strName: row.name, strImage: artworkSources[0] ?? "", artworkSources, rtUnlocked: seconds };
      }
    }
  }
  return keys.size === 0 ? undefined : { earned, total: keys.size, latest };
}

type SteamHeroProgress = NonNullable<ReturnType<typeof readNativeSteamHeroProgress>>;

type SubscribeSteamArtwork = (appId: number, onChange: (sources: readonly string[]) => void) => () => void;

function SteamAchievementBackdropImage({ sources }: { readonly sources: readonly string[] }): ReactElement | null {
  const [index, setIndex] = useState(0);
  const [readySource, setReadySource] = useState<string>();
  const src = sources[index];
  return src === undefined ? null : <div className="ac-steam-achievement-title-art" aria-hidden="true" hidden={readySource !== src}>
    <img key={src} src={src} alt="" decoding="async"
      onError={() => setIndex(index + 1)}
      onLoad={({ currentTarget }) => {
        if (currentTarget.naturalWidth >= 850 && currentTarget.naturalWidth > currentTarget.naturalHeight * 1.65) setReadySource(src);
        else setIndex(index + 1);
      }} />
  </div>;
}

function SteamAchievementBackdrop({ appId, subscribe }: {
  readonly appId: number;
  readonly subscribe: SubscribeSteamArtwork;
}): ReactElement {
  const [nativeSources, setNativeSources] = useState<readonly string[]>([]);
  useEffect(() => subscribe(appId, sources => setNativeSources(previous =>
    previous.length === sources.length && previous.every((url, index) => url === sources[index]) ? previous : sources,
  )), [appId, subscribe]);
  const sources = Array.from(new Set([
    ...nativeSources,
    getSteamLibraryHeroArtworkUrl(appId),
  ])).filter((url): url is string => url !== undefined);
  return <SteamAchievementBackdropImage key={sources.join("\n")} sources={sources} />;
}

function SteamAchievementRowProgress({ pane }: { readonly pane: HTMLElement }): null {
  useLayoutEffect(() => observeNativeSteamRowProgress(pane), [pane]);
  return null;
}

export function SteamAchievementHeroContent({ host, layout, hardware, appId, progress, steamDetails, subscribeArtwork }: NativeAchievementHeroView & {
  readonly appId: number;
  readonly progress: SteamHeroProgress;
  readonly steamDetails: NativeAchievementHeroSteamDetails;
  readonly subscribeArtwork: SubscribeSteamArtwork;
}): ReactElement {
  const locale = readNativeSteamLocale(host.pane.ownerDocument.defaultView ?? undefined);
  const { earned, total, latest } = progress;
  const latestCard = latest === undefined ? undefined : <NativeAchievementHeroLatest row={latest} artworkSources={latest.artworkSources}
    label={t("latestAchievement", undefined, locale)} renderDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />} />;
  return <>
    <SteamAchievementRowProgress pane={host.pane} />
    <NativeAchievementHero platform="steam" layout={layout} hardware={hardware} title={host.title} label={t("achievements", undefined, locale)}
      artwork={host.artwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails.portraitArtwork}
      logo={<span className="ac-steam-hero-symbol" aria-hidden="true" />}
      progress={{ earned, total, label: t("steamAchievementProgress", { earned: formatNativeSteamNumber(earned, locale),
        total: formatNativeSteamNumber(total, locale) }, locale), percent: formatNativeSteamPercent(earned / total, locale) }}
      metadata={steamDetails.totalMinutes !== undefined && <NativeAchievementHeroPlaytime {...steamDetails} />}
      metrics={null} latest={latestCard} compactLatest={latestCard}
      decoration={<SteamAchievementBackdrop key={appId} appId={appId} subscribe={subscribeArtwork} />}
    />
  </>;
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
      if (isNativeSteamAchievementQueryKey(query?.queryKey, appId, viewer)) listener();
    });
  }, [appId, client, enabled, viewer]);
  const readSchema = () => enabled ? readNativeSteamAchievementSchema(client, appId) as SteamSchema | undefined : undefined;
  const readProgress = () => enabled ? readNativeSteamAchievementProgress(client, appId, viewer) as SteamUserProgress | undefined : undefined;
  const schema = useSyncExternalStore(subscribe, readSchema, readSchema);
  const progress = useSyncExternalStore(subscribe, readProgress, readProgress);
  const heroProgress = useMemo(() => readNativeSteamHeroProgress(appId, schema, progress), [appId, schema, progress]);
  if (!enabled || heroProgress === undefined) return null;
  return <AttachedNativeAchievementHero key={`${appId}:${viewer}`} platform="steam" style={style} surface={surface}
    render={view => <SteamAchievementHeroContent {...view} appId={appId} progress={heroProgress}
      steamDetails={steamDetails} subscribeArtwork={subscribeArtwork} />} />;
}
