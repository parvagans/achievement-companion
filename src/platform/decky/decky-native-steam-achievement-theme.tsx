import { achievementFocus, achievementMeter, serviceBackdrops } from "./decky-native-rail-themes";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from "react";
import { getNativeSteamAchievementArtworkSources } from "../../providers/steam/artwork";
import globalStatsGlobe from "./assets/globe.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import steamLogo from "./assets/steam.svg";
import { NativeAchievementUnlockTime } from "./decky-native-achievement-dates";
import { getSteamAchievementHeroBackdropSources, type SteamAchievementHeroArtworkSource } from "./decky-steam-game-artwork";
import {
  AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, NativeAchievementHero, NativeAchievementHeroLatest,
  NativeAchievementHeroPlaytime, rareUnlockCounter, type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView,
} from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import { isNativeSteamAchievementQueryKey, observeLateNativeSteamAchievementQueryClient,
  readNativeSteamAchievementProgress, readNativeSteamAchievementSchema,
  type NativeSteamAchievementProgressSource } from "./decky-native-steam-achievement-queries";
import { NATIVE_STEAM_ROW_PROGRESS_CSS, observeNativeSteamRowProgress } from "./decky-native-steam-achievement-row-progress";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-steam-native-achievement-style", "steam-themed");
export { preference as steamPagePreference };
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
  --ac-console-backdrop-image: ${serviceBackdrops.steam};
}
${pane}, ${hero} { --ac-native-achievement-unlock-icon: url("${unlockedLock}"); }
${pane} {
  --ac-rarity-icon-mask: url("${globalStatsGlobe}");
  --ac-native-achievement-control-focus: #a6e2fc;
  --ac-native-achievement-control-fill: #243d50;
  ${achievementFocus.steam}
}
${hero} {
  --ac-hero-edge: #456171;
  --ac-hero-radius: .6em;
  --ac-hero-soft: #c1cfda;
  ${achievementMeter.steam}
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
  color: #ecf8ff; line-height: 1.15; font-variant-numeric: tabular-nums;
  background: #0a1624cc; border-radius: .35em; padding: .14em .48em;
  box-shadow: inset 0 0 0 1px #91dfff55;
}
${hero} .ac-native-hero-progress progress { height: .48em; box-shadow: 0 1px #a0deff38; }
${hero} .ac-native-hero-progress progress::-webkit-progress-value { border-radius: inherit; }
${hero} .ac-native-hero-progress span { color: #d3ebfa; }
${hero} .ac-steam-achievement-title-art {
  position: absolute; inset: 0 0 0 auto; z-index: -1; width: 72%;
  pointer-events: none; opacity: .82;
  mask-image: linear-gradient(to right, transparent 3%, #0008 53%, #000 90%);
}
${hero} .ac-steam-achievement-title-art img { width: 100%; height: 100%; object-fit: cover; object-position: center 38%; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; padding: .3em .55em;
  background: linear-gradient(105deg, #112437f5, #0b1826d9);
  box-shadow: inset 0 0 0 1px #a0ddff55, inset .18em 0 #64ceff;
  border-radius: .38em;
}
${hero} .ac-native-hero-latest-content { min-width: 0; }
${hero} .ac-native-hero-latest-content img { flex: none; }
${hero} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: var(--ac-hero-soft); }
${compactHero} { padding: .34em .68em .42em; }
${compactHero} .ac-native-hero-body { margin-block-start: .2em; }
${compactHero} .ac-native-hero-title { font-size: 1.31em; }
${compactHero} .ac-native-hero-art { width: 3em; height: 3em; }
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

type SteamGlobalRates = Readonly<Record<number, number>>;

export function readNativeSteamHeroProgress(appId: number, schema: SteamSchema | undefined, progress: SteamUserProgress | undefined,
  rates?: SteamGlobalRates) {
  if (!Array.isArray(schema?.groups) || progress?.achievements == null || typeof progress.achievements !== "object") return undefined;
  const keys = new Set<number>();
  let earned = 0;
  const counter = rareUnlockCounter();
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
      counter.add(rates?.[key]);
      const seconds = status.unlock_time;
      if (typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds <= 8.64e12
        && seconds > (latest?.rtUnlocked ?? 0) && typeof row.name === "string" && row.name.trim() !== "") {
        const artwork = typeof row.icon_achieved === "string" ? row.icon_achieved : undefined;
        const artworkSources = getNativeSteamAchievementArtworkSources(appId, artwork);
        latest = { strName: row.name, strImage: artworkSources[0] ?? "", artworkSources, rtUnlocked: seconds };
      }
    }
  }
  const rare = counter.result();
  return keys.size === 0 ? undefined : { earned, total: keys.size, latest, ...(rare && { rare }) };
}

type SteamHeroProgress = NonNullable<ReturnType<typeof readNativeSteamHeroProgress>>;

type SubscribeSteamArtwork = (appId: number, onChange: (sources: readonly SteamAchievementHeroArtworkSource[]) => void) => () => void;

function SteamAchievementBackdropImage({ sources }: { readonly sources: readonly SteamAchievementHeroArtworkSource[] }): ReactElement | null {
  const [index, setIndex] = useState(0);
  const [readySource, setReadySource] = useState<string>();
  const source = sources[index];
  if (source === undefined) return null;
  const { url, custom } = source;
  return <div className="ac-steam-achievement-title-art" aria-hidden="true" hidden={readySource !== url}>
    <img key={url} src={url} alt="" decoding="async"
      onError={() => setIndex(index + 1)}
      onLoad={({ currentTarget }) => {
        if (currentTarget.naturalWidth >= 850 && (custom || currentTarget.naturalWidth > currentTarget.naturalHeight * 1.65)) {
          setReadySource(url);
        } else setIndex(index + 1);
      }} />
  </div>;
}

function SteamAchievementBackdrop({ appId, subscribe }: {
  readonly appId: number;
  readonly subscribe: SubscribeSteamArtwork;
}): ReactElement {
  const [sources, setSources] = useState(() => getSteamAchievementHeroBackdropSources(appId));
  useEffect(() => subscribe(appId, next => setSources(previous =>
    previous.length === next.length && previous.every(({ url, custom }, index) =>
      url === next[index]?.url && custom === next[index]?.custom) ? previous : next,
  )), [appId, subscribe]);
  return <SteamAchievementBackdropImage key={sources.map(({ url, custom }) => `${custom}:${url}`).join("\n")} sources={sources} />;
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
      metrics={null} rare={progress.rare} latest={latestCard}
      decoration={<SteamAchievementBackdrop key={appId} appId={appId} subscribe={subscribeArtwork} />}
    />
  </>;
}

export function NativeSteamGameAchievementStyle({ appId, viewer, client: initialClient, discoverClient, steamDetails, surface, subscribeArtwork }: {
  readonly appId: number;
  readonly viewer: string;
  readonly client: NativeSteamAchievementProgressSource | undefined;
  readonly discoverClient: () => NativeSteamAchievementProgressSource | undefined;
  readonly steamDetails: NativeAchievementHeroSteamDetails;
  readonly surface: NativeAchievementHeroSurface;
  readonly subscribeArtwork: SubscribeSteamArtwork;
}): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  const [discoveredClient, setDiscoveredClient] = useState<NativeSteamAchievementProgressSource>();
  const client = initialClient ?? discoveredClient;
  useEffect(() => enabled && client === undefined
    ? observeLateNativeSteamAchievementQueryClient(discoverClient, setDiscoveredClient)
    : undefined, [enabled, client, discoverClient]);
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
  const readRates = () => enabled
    ? (client?.getQueryData(["achievements", appId, "globalpercentages"]) as { percentages?: SteamGlobalRates } | undefined)?.percentages
    : undefined;
  const rates = useSyncExternalStore(subscribe, readRates, readRates);
  const heroProgress = useMemo(() => readNativeSteamHeroProgress(appId, schema, progress, rates), [appId, schema, progress, rates]);
  if (!enabled || heroProgress === undefined) return null;
  return <AttachedNativeAchievementHero key={`${appId}:${viewer}`} platform="steam" style={style} surface={surface}
    render={view => <SteamAchievementHeroContent {...view} appId={appId} progress={heroProgress}
      steamDetails={steamDetails} subscribeArtwork={subscribeArtwork} />} />;
}
