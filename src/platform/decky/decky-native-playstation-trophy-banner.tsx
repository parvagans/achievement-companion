import { useLayoutEffect, useRef, useSyncExternalStore, type ReactElement } from "react";
import ps3LogoUrl from "./assets/achievement-badge/ps3.svg";
import ps4LogoUrl from "./assets/achievement-badge/ps4.svg";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon } from "./decky-native-trophy-grade-icon";
import { formatNativeSteamNumber, nativeSteamText } from "./native-localization";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

interface TrophyBannerProjection {
  readonly title: string;
  readonly model: NativeSteamAchievements;
  readonly baseTrophySetTitle?: string;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly NativeSteamAchievementSet[];
}

function createTrophyStylePreference(storageKey: string, style: string) {
  const listeners = new Set<() => void>();
  let enabledOverride: boolean | undefined;
  const read = () => enabledOverride ?? (readDeckyStorageText(storageKey) !== "steam");
  return {
    read,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(enabled: boolean): void {
      if (read() === enabled) return;
      enabledOverride = enabled;
      writeDeckyStorageTextPreservingExisting(storageKey, enabled ? style : "steam");
      listeners.forEach(listener => listener());
    },
  };
}

const styles = {
  ps3: { preference: createTrophyStylePreference("ac-rpcs3-native-achievement-style", "ps3"),
    label: "rpcs3Style", logoUrl: ps3LogoUrl, consoleName: "PlayStation 3", width: 630, height: 134 },
  ps4: { preference: createTrophyStylePreference("ac-shadps4-native-achievement-style", "ps4"),
    label: "shadps4Style", logoUrl: ps4LogoUrl, consoleName: "PlayStation 4", width: 503, height: 105 },
} as const;
type Platform = keyof typeof styles;

function PlayStationStyleToggle({ platform, renderToggle }: {
  platform: Platform; renderToggle: RenderNativeAchievementToggle;
}): ReactElement {
  const { label, preference } = styles[platform];
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(nativeSteamText(label), enabled, preference.set);
}

export function renderRpcs3StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <PlayStationStyleToggle platform="ps3" renderToggle={renderToggle} />;
}

export function renderShadPs4StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <PlayStationStyleToggle platform="ps4" renderToggle={renderToggle} />;
}

const grades = ["bronze", "silver", "gold", "platinum"] as const;

function hasEarnedPlatinum(model: NativeSteamAchievements): boolean {
  const isEarnedPlatinum = (row: NativeSteamAchievements["vecHighlight"][number]) => row.bAchieved && row.trophyGrade === "platinum";
  return model.vecHighlight.some(isEarnedPlatinum) || model.vecAchievedHidden.some(isEarnedPlatinum);
}

function formatProgress({ nAchieved, nTotal }: NativeSteamAchievements): string {
  return `${formatNativeSteamNumber(nAchieved)} / ${formatNativeSteamNumber(nTotal)}`;
}

const TROPHY_PAGE_ATTRIBUTE = "data-ac-playstation-trophy-page";
const trophyPageOwners = new WeakMap<HTMLElement, HTMLElement>();

/** Scope paint to the scroll container Steam already uses for this achievement list. */
export function attachPlayStationTrophyPage(anchor: HTMLElement, platform: Platform): (() => void) | undefined {
  const { body, defaultView } = anchor.ownerDocument;
  if (defaultView === null || !anchor.isConnected) return;
  for (let pane = anchor.parentElement; pane !== null && pane !== body; pane = pane.parentElement) {
    const { overflowY } = defaultView.getComputedStyle(pane);
    if (overflowY !== "auto" && overflowY !== "scroll") continue;
    const scrollPane = pane;
    trophyPageOwners.set(scrollPane, anchor);
    scrollPane.setAttribute(TROPHY_PAGE_ATTRIBUTE, platform);
    return () => {
      if (trophyPageOwners.get(scrollPane) !== anchor) return;
      trophyPageOwners.delete(scrollPane);
      scrollPane.removeAttribute(TROPHY_PAGE_ATTRIBUTE);
    };
  }
  return undefined;
}

const STYLE = `
[data-ac-playstation-trophy-page] {
  background-repeat: no-repeat;
}
[data-ac-playstation-trophy-page="ps3"] {
  background-color: #060e20;
  background-image:
    radial-gradient(ellipse 122% 103% at -6% -30%, transparent 88%, #1b407a28 92%, #518ded4d 95%, #92cafa60 96%, transparent 97%),
    radial-gradient(ellipse 132% 113% at -3% -18%, transparent 86%, #122a5950 92%, #75aeff42 96%, transparent 98%),
    radial-gradient(ellipse 113% 82% at 89% 157%, transparent 89%, #245aaf34 91%, #5796eb66 96%, transparent 98%),
    radial-gradient(ellipse at 91% 18%, #1d3d675e, transparent 62%),
    linear-gradient(145deg, #040b19, #0d1d39 57%, #080f24);
}
[data-ac-playstation-trophy-page="ps4"] {
  background-color: #082259;
  background-image:
    radial-gradient(ellipse 109% 139% at 9% -51%, transparent 91%, #1a69fb30 94%, #439dff7a 99%, transparent 100%),
    radial-gradient(ellipse 111% 145% at 24% -44%, transparent 89%, #1964da2c 91%, #2f80ef70 99%, transparent 100%),
    radial-gradient(ellipse 107% 74% at 92% 151%, transparent 86%, #0857cb33 91%, #409eff85 97%, transparent 99%),
    radial-gradient(ellipse at 99% 8%, #0c48af9c, transparent 63%),
    linear-gradient(143deg, #081837, #092b70 61%, #0b3390);
}
.ac-playstation-trophy-banner {
  position: relative; isolation: isolate; overflow: hidden;
  margin: .5em 1em; padding: .8em 1em;
  border: 1px solid #547395; border-radius: .75em;
  background: linear-gradient(118deg, #10233ce8 0%, #152b4ce8 58%, #1a365ae3 100%);
  color: #f0f7ff;
}
.ac-playstation-trophy-banner::before, .ac-playstation-trophy-banner::after {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  inset-inline-start: 10%; top: -116%; width: 108%; height: 173%;
  border-radius: 0 0 52% 43%; transform: rotate(-7deg);
  border-block-end: 1px solid #69b4ff57;
  box-shadow: 0 10px 24px #539ce632, inset 0 -18px 24px #539ce620;
}
.ac-playstation-trophy-banner::after {
  inset-inline-start: 17%; top: -104%; transform: rotate(-12deg);
  border-color: #9dcaff3d; box-shadow: none;
}
.ac-playstation-trophy-banner[data-ac-playstation-style="ps4"] {
  border-color: #4a80bd;
  background: linear-gradient(118deg, #10306ae8 0%, #113d86ec 60%, #1755a8e8 100%);
}
.ac-playstation-trophy-banner[data-ac-playstation-style="ps4"]::before {
  inset-inline-start: 42%; top: -105%; transform: rotate(-17deg);
  box-shadow: 0 15px 32px #579af77a, inset 0 -12px 25px #579af74d;
}
.ac-playstation-trophy-line {
  display: flex; flex-wrap: wrap; align-items: center; gap: .3em .75em;
}
.ac-playstation-trophy-heading { justify-content: space-between; }
.ac-playstation-trophy-logo { width: 5.5em; max-width: 100%; height: auto; filter: invert(1); }
.ac-playstation-trophy-progress {
  display: block; width: 100%; height: .45em; margin: .55em 0;
  accent-color: #75c4ff;
}
.ac-playstation-trophy-grades, .ac-playstation-trophy-sets { list-style: none; margin: 0; padding: 0; }
.ac-playstation-trophy-grades { column-gap: 1.15em; }
.ac-playstation-trophy-grades > li {
  display: inline-flex; align-items: center; gap: .35em;
  font-variant-numeric: tabular-nums;
}
.ac-playstation-trophy-grades img, .ac-playstation-trophy-platinum img { width: 1.25em; height: 1.25em; }
.ac-playstation-trophy-platinum { color: #e0f3ff; font-weight: 650; }
.ac-playstation-trophy-grades > .ac-playstation-trophy-platinum { border-radius: .3em; background: #64b7ff29; padding-inline: .35em; }
.ac-playstation-trophy-sets {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 14em), 1fr));
  gap: .4em .8em; margin-top: .5em; padding-top: .5em;
  border-top: 1px solid #7ba8d74f;
}
.ac-playstation-trophy-sets > li { padding: .25em .5em; background: #0e233a8c; border-radius: .35em; overflow-wrap: anywhere; }
.ac-playstation-trophy-sets > li > div { justify-content: space-between; }
`;

export function PlayStationTrophyBanner({ platform, projection }: {
  platform: Platform; projection: TrophyBannerProjection;
}): ReactElement | null {
  const { preference, logoUrl, consoleName, width, height } = styles[platform];
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  const banner = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (!enabled || banner.current === null) return;
    return attachPlayStationTrophyPage(banner.current, platform);
  }, [enabled, platform]);
  if (!enabled) return null;

  const { model, queryBase, querySubsets, baseTrophySetTitle } = projection;
  const counts = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
  for (const row of [...model.vecHighlight, ...model.vecAchievedHidden]) {
    if (row.bAchieved && row.trophyGrade !== undefined) counts[row.trophyGrade]++;
  }
  const unknownGrades = model.nAchieved - grades.reduce((total, grade) => total + counts[grade], 0);
  const baseSets = queryBase === undefined || queryBase.nTotal === 0 ? [] : [
    { id: 0, name: baseTrophySetTitle ?? projection.title, model: queryBase },
  ];
  const sets = querySubsets?.length ? [...baseSets, ...querySubsets] : [];
  const label = nativeSteamText("playStationTrophyCollection");
  const progressLabel = nativeSteamText("playStationTrophiesEarned", { earned: model.nAchieved, total: model.nTotal });
  const platinumLabel = nativeSteamText("rpcs3PlatinumEarned");

  return (
    <section ref={banner} className="ac-playstation-trophy-banner" data-ac-playstation-style={platform} aria-label={label}>
      <style>{STYLE}</style>
      <div className="ac-playstation-trophy-line ac-playstation-trophy-heading">
        <div className="ac-playstation-trophy-line">
          <img className="ac-playstation-trophy-logo" src={logoUrl} alt={consoleName} width={width} height={height} />
          <strong>{label}</strong>
        </div>
        <strong>{progressLabel}</strong>
      </div>
      <progress className="ac-playstation-trophy-progress" aria-label={progressLabel} value={model.nAchieved} max={model.nTotal} />
      <ul className="ac-playstation-trophy-line ac-playstation-trophy-grades">
        {grades.map(grade => {
          const icon = nativeTrophyGradeIcon(grade);
          const earnedPlatinum = grade === "platinum" && counts.platinum > 0;
          return <li key={grade} title={earnedPlatinum ? platinumLabel : icon.alt}
            className={earnedPlatinum ? "ac-playstation-trophy-platinum" : undefined}>
            <img {...icon} /><span>{formatNativeSteamNumber(counts[grade])}</span>
          </li>;
        })}
        {unknownGrades > 0 && <li>{nativeSteamText("playStationUnknownTrophyGrades", { count: unknownGrades })}</li>}
      </ul>
      {sets.length > 0 && <ul className="ac-playstation-trophy-sets">
        {sets.map(set => <li key={set.id}>
          <div className="ac-playstation-trophy-line"><strong>{set.name}</strong><span>{formatProgress(set.model)}</span></div>
          {hasEarnedPlatinum(set.model) && <span className="ac-playstation-trophy-line ac-playstation-trophy-platinum">
            <img src={nativeTrophyGradeIcon("platinum").src} alt="" />{platinumLabel}
          </span>}
        </li>)}
      </ul>}
    </section>
  );
}
