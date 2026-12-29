import { ShortcutPlaytimeText, type ShortcutClock } from "./decky-shortcut-playtime-view";
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { NATIVE_ACHIEVEMENT_HERO_ACTIONS_CSS, observeNativeAchievementHeroHost, observeNativeAchievementHeroPane, type NativeAchievementHeroHost,
  type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { observeNativeAchievementHeroLayout, type NativeAchievementHeroLayout } from "./decky-native-achievement-hero-layout";
import { attachNativeConsoleAchievementPage, NATIVE_LIBRARY_ACHIEVEMENT_HERO_ACTIVE, type ConsoleAchievementStyle } from "./decky-native-console-achievement-backdrop";
import { NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS, observeModernNativeAchievementRarity,
  readNativeAchievementRarityCss } from "./decky-native-achievement-rarity";
import { NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS } from "./decky-native-console-achievement-focus";
import { NATIVE_CONSOLE_SEARCH_TOOLBAR } from "./decky-native-console-achievement-markers";
import { NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS, observeNativeConsoleAchievementList } from "./decky-native-playstation-list-style";
import { loadDeckySteamHardware, type DeckySteamHardware } from "./decky-steam-hardware";
import { formatNativeSteamDate, formatNativeSteamNumber, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";
import { useDeckySettings } from "./decky-settings";
import { observeNativeTrophyGrades } from "./decky-native-trophy-grades";
import type { NativeSteamAchievement, NativeSteamAchievements } from "./decky-native-steam-achievement-types";

const layoutMarker = "data-ac-native-achievement-layout";
const expandedPane = `[data-ac-console-achievement-page][${layoutMarker}="expanded"]`;
const compactPane = `[data-ac-console-achievement-page][${layoutMarker}="compact"]`;
// These themed toolbars retain global stats beside the theme, pin and set controls.
const compactRaToolbar = `${compactPane} [${NATIVE_CONSOLE_SEARCH_TOOLBAR}]`;

export const NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS = `
[data-ac-console-achievement-page] { --ac-native-row-date-original: none; --ac-native-row-date-themed: inline; }
${compactPane} { row-gap: 6px; }
${expandedPane} { --ac-native-progress-width: clamp(12.5rem, 17vw, 18rem); --ac-native-progress-height: .5625rem; }
${compactPane} > :last-child { row-gap: 12px; }
${compactRaToolbar} { column-gap: 6px; row-gap: 4px; flex-wrap: wrap; }
${compactRaToolbar} > [style*="--min-width: 15%"] {
  flex: 1 1 6em; min-width: min(100%, 6em); max-width: 13em;
}
`;

export const NATIVE_ACHIEVEMENT_HERO_CSS = `
[data-ac-native-achievement-hero] {
  position: relative; isolation: isolate; overflow: hidden;
  margin-block: .28em .12em; padding: .5em .9em .56em;
  border: 1px solid var(--ac-hero-edge); border-radius: var(--ac-hero-radius, .65em);
  box-shadow: var(--ac-hero-shadow); background: var(--ac-hero-glass); color: #f0f7ff;
}
/* The library slot already has Steam's toolbar gutter. The overlay supplies a separate header slot. */
[data-ac-console-achievement-overlay] [data-ac-native-achievement-hero] { margin-inline: 1em; }
[data-ac-native-achievement-hero]::before {
  content: ""; z-index: -1; position: absolute; inset: 0;
  pointer-events: none; background: var(--ac-hero-reflection);
}
.ac-native-hero-brand, .ac-native-hero-identity, .ac-native-hero-metadata, .ac-native-hero-progress {
  display: flex; flex-wrap: wrap; align-items: center; gap: .28em .65em;
}
.ac-native-hero-brand { justify-content: space-between; padding-bottom: .35em; border-bottom: 1px solid #cce5ff32; }
.ac-native-hero-identity { flex: 1 1 auto; flex-wrap: nowrap; min-width: 0; font-size: .88em; font-weight: 650; }
.ac-native-hero-wordmark { display: flex; align-items: center; flex: none; inline-size: 6.35em; min-height: 1.15em; }
.ac-native-hero-wordmark img { display: block; width: 4.9em; max-width: 100%; height: auto; filter: invert(1); }
.ac-native-hero-rare {
  display: inline-flex; align-items: center; gap: .32em; white-space: nowrap; padding: .12em .53em;
  color: #ffe3a2; background: #302614; box-shadow: inset 0 0 0 1px #e9b64e80;
  border-radius: .35em; font-weight: 650; font-size: .88em; font-variant-numeric: tabular-nums;
}
.ac-native-hero-rare svg { width: 1em; height: 1em; flex: none; }
.ac-native-hero-count { font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.ac-native-hero-body {
  display: flex; align-items: center; gap: .7em; min-width: 0; margin-block-start: .42em;
}
.ac-native-hero-art {
  display: block; flex: none; width: 3.5em; height: 3.5em; object-fit: cover; border-radius: .28em;
  box-shadow: 0 0 0 1px #e1f3ff53, 0 3px 12px #020916a6;
}
.ac-native-hero-main { min-width: 0; flex: 1; }
.ac-native-hero-title { margin: 0; font-size: 1.2em; line-height: 1.17; overflow-wrap: anywhere; }
.ac-native-hero-metadata { color: var(--ac-hero-soft, #c4d5eb); font-size: .86em; line-height: 1.34; margin-block-start: .25em; }
.ac-native-hero-progress { flex-wrap: nowrap; margin-block-start: .32em; }
.ac-native-hero-progress progress, .ac-native-hero-set progress {
  appearance: none; display: block; height: .42em; border: 0; border-radius: .25em; overflow: hidden;
  background: var(--ac-hero-track, #050d20a6); box-shadow: inset 0 1px 2px #0008, 0 1px #cce5ff26;
}
.ac-native-hero-progress progress { flex: 1; min-width: 1em; }
.ac-native-hero-progress progress::-webkit-progress-bar, .ac-native-hero-set progress::-webkit-progress-bar { background: transparent; }
.ac-native-hero-progress progress::-webkit-progress-value, .ac-native-hero-set progress::-webkit-progress-value {
  background: var(--ac-hero-fill); box-shadow: var(--ac-hero-fill-highlight);
}
.ac-native-hero-progress span { flex: none; min-inline-size: 2.4em; text-align: end; font-size: .95em; font-variant-numeric: tabular-nums; }
.ac-native-hero-progress-track {
  flex: 1; min-inline-size: 1em; block-size: .42em; border-radius: .25em;
  background: var(--ac-hero-track, #050d20a6); box-shadow: inset 0 1px 2px #0008;
}
.ac-native-hero-metrics:empty, .ac-native-hero-metadata:empty { display: none; }
.ac-native-hero-metrics > .ac-native-hero-sets { margin-inline-start: auto; }
.ac-native-hero-metrics { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .28em .8em; margin-top: .25em; }
.ac-native-hero-body > .ac-native-hero-latest {
  flex: 0 0 min(31%, 17em); min-width: 0; box-sizing: border-box;
  overflow-wrap: anywhere; padding-inline-start: .65em; border-inline-start: 1px solid #b1dbff47;
}
.ac-native-hero-latest-label { display: block; color: #c9d9ee; font-size: max(13px, .85em); }
.ac-native-hero-latest-content > div { min-inline-size: 0; }
.ac-native-hero-latest time {
  --ac-unlock-space: normal;
  max-inline-size: 100%;
  color: #c9d9ee; font-size: max(13px, .83em);
}
.ac-native-hero-latest img { flex: none; width: 2.4em; height: 2.4em; border-radius: .2em; object-fit: contain; }
.ac-native-hero-latest-content { display: flex; align-items: center; gap: .45em; margin-top: .22em; }
[data-ac-native-achievement-hero][data-layout="expanded"] { padding: .78em 1.08em .85em; }
[data-layout="expanded"] > .ac-native-hero-brand .ac-native-hero-identity { font-size: .97em; }
[data-layout="expanded"] > .ac-native-hero-body { gap: .95em; margin-block-start: .7em; }
[data-layout="expanded"] > .ac-native-hero-body .ac-native-hero-title { font-size: 1.49em; }
[data-layout="expanded"] > .ac-native-hero-body .ac-native-hero-art { width: 5.3em; height: 5.3em; }
[data-layout="expanded"] > .ac-native-hero-body .ac-native-hero-art[data-portrait] { width: 4.2em; height: 6.05em; }
[data-layout="expanded"] > .ac-native-hero-body .ac-native-hero-latest {
  flex-basis: min(28%, 17em); padding-inline-start: .9em;
}
`;

interface NativeAchievementHeroProps {
  readonly platform: ConsoleAchievementStyle;
  readonly layout: NativeAchievementHeroLayout;
  readonly hardware?: DeckySteamHardware | undefined;
  readonly title: string;
  readonly artwork?: string | undefined;
  readonly artworkIsPortrait: boolean;
  readonly portraitArtwork?: string | undefined;
  readonly fallbackArtwork?: string | undefined;
  readonly label: string;
  readonly logo: ReactElement;
  readonly rare?: RareUnlocks | undefined;
  readonly progress: { readonly earned: number; readonly total: number; readonly label: string; readonly percent: string };
  readonly metadata?: ReactNode;
  readonly metrics: ReactNode;
  readonly latest?: ReactNode;
  readonly decoration?: ReactNode;
  readonly bodyDecoration?: ReactNode;
  readonly children?: ReactNode;
}

export function NativeAchievementHero({
  platform, layout, hardware, title, artwork, artworkIsPortrait, portraitArtwork, fallbackArtwork, label, logo,
  progress, rare, metadata, metrics, latest, decoration, bodyDecoration, children,
}: NativeAchievementHeroProps): ReactElement {
  const [unavailableArtwork, setUnavailableArtwork] = useState<readonly string[]>([]);
  const portrait = layout === "expanded" && portraitArtwork !== undefined && !unavailableArtwork.includes(portraitArtwork)
    ? portraitArtwork : undefined;
  const image = portrait ?? (fallbackArtwork === undefined ? artwork : [artwork, fallbackArtwork].find(
    source => source !== undefined && !unavailableArtwork.includes(source),
  ));
  return <section data-ac-native-achievement-hero={platform} data-ac-playstation-style={platform.startsWith("ps") ? platform : undefined}
    data-layout={layout} data-ac-hardware={hardware?.kind} aria-label={label}>
    {decoration}
    <header className="ac-native-hero-brand">
      <div className="ac-native-hero-identity"><span className="ac-native-hero-wordmark">{logo}</span><strong>{label}</strong></div>
      {rare && <span className="ac-native-hero-rare">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path fill="#ffc352" d="M.5 6 4 2h8l3.5 4L8 15Z" />
          <path fill="#fff1b7" d="M.5 6 4 2h8l3.5 4Z" />
          <path fill="#ffda77" d="m4.5 6 3.5-4 3.5 4L8 15Z" />
          <path fill="#ca801d" d="M11.5 6h4L8 15Z" />
        </svg>
        {t("nativeHeroRare", { count: formatNativeSteamNumber(rare.count) + (rare.partial ? "+" : "") })}
      </span>}
      <strong className="ac-native-hero-count">{progress.label}</strong>
    </header>
    <div className="ac-native-hero-body">
      {bodyDecoration}
      {image && <img className="ac-native-hero-art" src={image} alt=""
        data-portrait={image === portrait || (image === artwork && artworkIsPortrait) ? "" : undefined}
        onError={image === portrait || fallbackArtwork !== undefined
          ? () => setUnavailableArtwork(previous => previous.includes(image) ? previous : [...previous, image])
          : undefined} />}
      <div className="ac-native-hero-main">
        <h1 className="ac-native-hero-title">{title}</h1>
        {metadata && <div className="ac-native-hero-metadata">{metadata}</div>}
        <div className="ac-native-hero-progress">
          {progress.total > 0 ? <>
            <progress aria-hidden="true" value={progress.earned} max={progress.total} />
            <span>{progress.percent}</span>
          </> : <>
            <div className="ac-native-hero-progress-track" aria-hidden="true" />
            <span aria-label={t("nativeAchievementProgressUnavailable")} title={t("nativeAchievementProgressUnavailable")}>—</span>
          </>}
        </div>
        <div className="ac-native-hero-metrics">{metrics}{children}</div>
      </div>
      {latest}
    </div>
  </section>;
}

export interface NativeAchievementHeroView {
  readonly host: NativeAchievementHeroHost;
  readonly layout: NativeAchievementHeroLayout;
  readonly hardware?: DeckySteamHardware | undefined;
}

export function AttachedNativeAchievementHero({ platform, style, surface = "library", overlayTrophies, fallback, preserveHeaderActions = true, render }: {
  readonly platform: ConsoleAchievementStyle;
  readonly style: string;
  readonly surface?: NativeAchievementHeroSurface | undefined;
  readonly overlayTrophies?: NativeSteamAchievements | undefined;
  readonly fallback?: ReactElement | undefined;
  readonly preserveHeaderActions?: boolean;
  readonly render: (view: NativeAchievementHeroView) => ReactElement | null;
}): ReactElement {
  const anchor = useRef<HTMLDivElement>(null);
  const [layoutScope, setLayoutScope] = useState<HTMLElement>();
  const [host, setHost] = useState<NativeAchievementHeroHost>();
  const [layout, setLayout] = useState<NativeAchievementHeroLayout>("compact");
  const [hardware, setHardware] = useState<DeckySteamHardware>();
  const { nativeSteamLanguage, nativeAchievementLayout } = useDeckySettings();
  const trophyModel = useRef(overlayTrophies);
  trophyModel.current = overlayTrophies;
  useLayoutEffect(() => {
    const element = anchor.current;
    if (element === null) return;
    setHost(undefined);
    setLayoutScope(undefined);
    let stopHost: (() => void) | undefined;
    let detach: (() => void) | undefined;
    const stopDiscovery = observeNativeAchievementHeroPane(element, surface, ({ pane, overlayScope }) => {
      // The overlay header and scroll list share one surface.
      setLayoutScope(overlayScope ?? pane);
      const requireVerifiedHost = overlayScope !== undefined || platform === "ps1" || platform === "ps5"
        || platform === "n64" || platform === "snes" || platform === "nes" || platform === "gba" || platform === "gb" || platform === "psp" || platform === "nds" || platform === "dreamcast" || platform === "genesis" || platform === "gbc" || platform === "gamecube" || platform === "wii"
        || platform === "xbox-network" || platform === "gog" || platform === "steam";
      if (!requireVerifiedHost) detach = attachNativeConsoleAchievementPage(element, platform, undefined, pane);
      stopHost = observeNativeAchievementHeroHost(element, pane, next => {
        if (requireVerifiedHost) {
          if (next !== undefined) detach ??= attachNativeConsoleAchievementPage(element, platform, overlayScope, pane);
          else {
            detach?.();
            detach = undefined;
          }
        }
        setHost(next);
      }, surface, preserveHeaderActions);
    });
    return () => {
      stopDiscovery();
      stopHost?.();
      detach?.();
    };
  }, [platform, surface, preserveHeaderActions]);
  useLayoutEffect(() => {
    const scope = layoutScope;
    if (scope === undefined) return;
    const stopLayout = observeNativeAchievementHeroLayout(scope, next => {
      scope.setAttribute(layoutMarker, next);
      setLayout(next);
    }, nativeAchievementLayout);
    return () => {
      stopLayout();
      scope.removeAttribute(layoutMarker);
    };
  }, [layoutScope, nativeAchievementLayout]);
  useEffect(() => {
    let active = true;
    void loadDeckySteamHardware().then(result => { if (active) setHardware(result); });
    return () => { active = false; };
  }, []);
  const pane = host?.pane;
  useLayoutEffect(() => pane === undefined ? undefined : observeNativeConsoleAchievementList(pane, platform),
    [pane, platform, nativeSteamLanguage]);
  const rarityCss = pane === undefined ? "" : readNativeAchievementRarityCss();
  useLayoutEffect(() => pane === undefined || rarityCss !== NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS
    ? undefined : observeModernNativeAchievementRarity(pane), [pane, rarityCss]);
  const decorateOverlayTrophies = surface === "overlay" && overlayTrophies !== undefined;
  useLayoutEffect(() => pane === undefined || !decorateOverlayTrophies ? undefined
    : observeNativeTrophyGrades(pane.ownerDocument, () => trophyModel.current === undefined
      ? undefined : { model: trophyModel.current, isList: true }, pane), [pane, decorateOverlayTrophies]);

  const content = host === undefined ? null : render({ host, layout, hardware });
  const hasContent = content !== null;
  useLayoutEffect(() => {
    if (surface !== "library" || pane === undefined || !hasContent) return;
    pane.setAttribute(NATIVE_LIBRARY_ACHIEVEMENT_HERO_ACTIVE, "");
    return () => pane.removeAttribute(NATIVE_LIBRARY_ACHIEVEMENT_HERO_ACTIVE);
  }, [pane, surface, hasContent]);
  return <div ref={anchor} data-ac-native-achievement-hero-anchor={platform} data-ac-native-achievement-hero-visible={content === null ? undefined : ""}
    data-ac-native-achievement-hero-fallback={content === null && fallback !== undefined ? "" : undefined}>
    <style>{style}{preserveHeaderActions ? NATIVE_ACHIEVEMENT_HERO_ACTIONS_CSS : ""}{NATIVE_ACHIEVEMENT_HERO_LAYOUT_CSS}{NATIVE_CONSOLE_ACHIEVEMENT_LIST_CSS}{NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS}{rarityCss}</style>
    {content ?? fallback}
  </div>;
}

export interface NativeAchievementHeroSteamDetails {
  readonly shortcutClock?: ShortcutClock;
  readonly totalMinutes?: number | undefined;
  readonly recentMinutes?: number | undefined;
  readonly portraitArtwork?: string | undefined;
}

function formatPlaytime(minutes: number, locale: ReturnType<typeof readNativeSteamLocale>): string {
  const hours = minutes >= 60;
  return new Intl.NumberFormat(locale, { style: "unit", unit: hours ? "hour" : "minute",
    unitDisplay: "short", maximumFractionDigits: hours ? 1 : 0 }).format(hours ? minutes / 60 : minutes);
}

export function NativeAchievementHeroPlaytime({ totalMinutes, recentMinutes, shortcutClock }: NativeAchievementHeroSteamDetails): ReactElement | null {
  if (shortcutClock) return <ShortcutPlaytimeText key={shortcutClock.appId} {...shortcutClock} />;
  if (totalMinutes === undefined) return null;
  const locale = readNativeSteamLocale();
  return <>
    <span>{t("nativeHeroPlaytime", { time: formatPlaytime(totalMinutes, locale) }, locale)}</span>
    {recentMinutes !== undefined && <span>{t("nativeHeroRecentPlaytime", { time: formatPlaytime(recentMinutes, locale) }, locale)}</span>}
  </>;
}

interface RareUnlocks {
  readonly count: number;
  readonly partial: boolean;
}

// Count only earned rows. A partial set of provider rates gives a lower bound.
export function rareUnlockCounter() {
  let count = 0;
  let partial = false;
  return {
    add(rate: number | undefined) {
      if (typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 || rate > 100) partial = true;
      else if (rate < 10) count++;
    },
    result(): RareUnlocks | undefined {
      return count ? { count, partial } : undefined;
    },
  };
}

export function summarizeNativeHeroUnlocks(models: readonly NativeSteamAchievements[]) {
  let latest: NativeSteamAchievement | undefined;
  const rare = rareUnlockCounter();
  for (const model of models) {
    const seen = new Set<string>();
    for (const rows of [model.vecHighlight, model.vecAchievedHidden]) {
      for (const row of rows) {
        if (!row.bAchieved || seen.has(row.strID)) continue;
        seen.add(row.strID);
        rare.add(row.flAchieved);
        if (row.strName && row.rtUnlocked > (latest?.rtUnlocked ?? 0) && row.rtUnlocked <= 8.64e12) latest = row;
      }
    }
  }
  return { latest, rare: rare.result() };
}

function NativeAchievementHeroLatestArtwork({ sources }: { readonly sources: readonly string[] }): ReactElement | null {
  const [index, setIndex] = useState(0);
  const src = sources[index];
  return src === undefined ? null : <img key={src} src={src} alt="" onError={() => setIndex(index + 1)} />;
}

export function NativeAchievementHeroLatest({ row, label, renderDate, artworkSources }: {
  readonly row: Pick<NativeSteamAchievement, "strName" | "strImage" | "rtUnlocked">;
  readonly label: string;
  readonly renderDate?: (seconds: number) => ReactNode;
  readonly artworkSources?: readonly string[];
}): ReactElement {
  const date = new Date(row.rtUnlocked * 1000);
  return <aside className="ac-native-hero-latest">
    <span className="ac-native-hero-latest-label">{label}</span>
    <div className="ac-native-hero-latest-content">
      {artworkSources === undefined ? row.strImage && <img src={row.strImage} alt="" />
        : <NativeAchievementHeroLatestArtwork key={artworkSources.join("\n")} sources={artworkSources} />}
      <div><strong>{row.strName}</strong><br />
        {renderDate === undefined ? <time dateTime={date.toISOString()}>{formatNativeSteamDate(date, { dateStyle: "medium" })}</time>
          : renderDate(row.rtUnlocked)}
      </div>
    </div>
  </aside>;
}
