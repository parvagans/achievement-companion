import { useSyncExternalStore, type ReactElement } from "react";
import ps3LogoUrl from "./assets/achievement-badge/ps3.svg";
import ps3Controller from "./assets/achievement-badge/ps3-controller.svg";
import ps4LogoUrl from "./assets/achievement-badge/ps4.svg";
import ps4Controller from "./assets/achievement-badge/ps4-controller.svg";
import ps5LogoUrl from "./assets/achievement-badge/ps5.svg";
import ps5Controller from "./assets/achievement-badge/ps5-controller.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { NativeAchievementUnlockTime } from "./decky-native-achievement-dates";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NativeAchievementHeroSets, NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { AttachedNativeAchievementHero, NativeAchievementHero, NativeAchievementHeroLatest, NativeAchievementHeroPlaytime,
  NATIVE_ACHIEVEMENT_HERO_CSS, summarizeNativeHeroUnlocks, type NativeAchievementHeroSteamDetails, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_PLAYSTATION_HERO_STYLE } from "./decky-native-playstation-hero-style";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeSteamAchievementSet } from "./decky-native-steam-achievement-queries";
import type { NativeSteamAchievements } from "./decky-native-steam-achievement-types";
import { nativeTrophyGradeIcon } from "./decky-native-trophy-grade-icon";
import { formatNativeSteamNumber, formatNativeSteamPercent, nativeSteamText as t, readNativeSteamLocale } from "./native-localization";

interface TrophyBannerProjection {
  readonly title?: string;
  readonly model: NativeSteamAchievements;
  readonly baseTrophySetTitle?: string;
  readonly queryBase?: NativeSteamAchievements;
  readonly querySubsets?: readonly NativeSteamAchievementSet[];
}

const styles = {
  ps3: { preference: createNativeConsoleStylePreference("ac-rpcs3-native-achievement-style", "ps3"),
    label: "rpcs3Style", logoUrl: ps3LogoUrl, consoleName: "PlayStation 3", width: 630, height: 134 },
  ps4: { preference: createNativeConsoleStylePreference("ac-shadps4-native-achievement-style", "ps4"),
    label: "shadps4Style", logoUrl: ps4LogoUrl, consoleName: "PlayStation 4", width: 503, height: 105 },
  ps5: { preference: createNativeConsoleStylePreference("ac-ps5-native-achievement-style", "ps5"),
    label: "ps5Style", logoUrl: ps5LogoUrl, consoleName: "PlayStation 5", width: 512, height: 111 },
} as const;
export const playStationPagePreferences = {
  ps3: styles.ps3.preference, ps4: styles.ps4.preference, ps5: styles.ps5.preference,
};
type Platform = keyof typeof styles;

export function formatPlayStationHeroTitle(platform: Platform, shortcutTitle: string, verifiedTitle?: string): string {
  if (platform !== "ps4" || !verifiedTitle) return shortcutTitle;
  const suffix = /\s+\[shadPS4\]$/iu;
  if (!suffix.test(shortcutTitle)) return shortcutTitle;
  const withoutTag = shortcutTitle.replace(suffix, "").trimEnd();
  const compare = (title: string) => title.replace(/[™®]/gu, "").normalize("NFKC").replace(/\s+/gu, " ").trim().toLowerCase();
  return withoutTag && compare(withoutTag) === compare(verifiedTitle) ? withoutTag : shortcutTitle;
}

function PlayStationStyleToggle({ platform, renderToggle }: {
  platform: Platform; renderToggle: RenderNativeAchievementToggle;
}): ReactElement {
  const { label, preference } = styles[platform];
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t(label), enabled, preference.set);
}

export function renderRpcs3StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <PlayStationStyleToggle platform="ps3" renderToggle={renderToggle} />;
}

export function renderShadPs4StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <PlayStationStyleToggle platform="ps4" renderToggle={renderToggle} />;
}

export function renderPs5StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <PlayStationStyleToggle platform="ps5" renderToggle={renderToggle} />;
}

const grades = ["bronze", "silver", "gold", "platinum"] as const;
const highestGradeFirst = [...grades].reverse();
const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_PLAYSTATION_HERO_STYLE,
  `
:is([data-ac-native-achievement-hero="ps3"], [data-ac-native-achievement-hero="ps4"], [data-ac-native-achievement-hero="ps5"],
  [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps3"], [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps4"], [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps5"]) {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
}
:is([${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps3"], [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps4"], [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps5"]) {
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-glyph: currentColor;
}
[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps3"] { --ac-rarity-icon-mask: url("${ps3Controller}"); }
[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps4"] { --ac-rarity-icon-mask: url("${ps4Controller}"); }
[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="ps5"] { --ac-rarity-icon-mask: url("${ps5Controller}"); }
`,
].join("\n");

function countEarnedTrophyGrades(model: NativeSteamAchievements) {
  const counts = { bronze: 0, silver: 0, gold: 0, platinum: 0 };
  for (const rows of [model.vecHighlight, model.vecAchievedHidden]) {
    for (const row of rows) {
      if (row.bAchieved && row.trophyGrade !== undefined) counts[row.trophyGrade]++;
    }
  }
  return { counts, unknownGrades: model.nAchieved - grades.reduce((sum, grade) => sum + counts[grade], 0) };
}

export function PlayStationYourStuffTrophySummary({ model }: { model: NativeSteamAchievements }): ReactElement {
  const { counts, unknownGrades } = countEarnedTrophyGrades(model);
  const locale = readNativeSteamLocale();
  return <div data-ac-native-playstation-trophies
    style={{
      display: "flex", flexWrap: "wrap", justifyContent: "end", alignItems: "center",
      columnGap: "0.65em", rowGap: "0.25em", marginBlock: "0.375em", marginInline: "1em",
    }}>
    <span>{t("playStationTrophyCollection", undefined, locale)}</span>
    {highestGradeFirst.map(grade => <span key={grade} data-trophy-grade={grade}
      style={{ display: "inline-flex", alignItems: "center", gap: "0.2em", whiteSpace: "nowrap" }}>
      <img {...nativeTrophyGradeIcon(grade)} style={{ width: "1.1em", height: "1.1em" }} />
      <span>{formatNativeSteamNumber(counts[grade], locale)}</span>
    </span>)}
    {unknownGrades > 0 && <span>{t("playStationUnknownTrophyGrades", { count: unknownGrades }, locale)}</span>}
  </div>;
}

function readSetPlatinum({ model }: NativeSteamAchievementSet): { src: string; label: string } | undefined {
  const earnedPlatinum = (row: NativeSteamAchievements["vecHighlight"][number]) => row.bAchieved && row.trophyGrade === "platinum";
  return model.vecHighlight.some(earnedPlatinum) || model.vecAchievedHidden.some(earnedPlatinum)
    ? { src: nativeTrophyGradeIcon("platinum").src, label: t("rpcs3PlatinumEarned") } : undefined;
}

export function PlayStationTrophyBanner({ platform, projection, steamDetails, surface, decorateOverlayTrophies = true, preserveHeaderActions = true }: {
  platform: Platform; projection: TrophyBannerProjection; steamDetails?: NativeAchievementHeroSteamDetails;
  surface?: NativeAchievementHeroSurface | undefined;
  decorateOverlayTrophies?: boolean;
  preserveHeaderActions?: boolean;
}): ReactElement | null {
  const { preference } = styles[platform];
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform={platform} style={style} surface={surface} preserveHeaderActions={preserveHeaderActions}
    overlayTrophies={decorateOverlayTrophies && surface === "overlay" && platform !== "ps5" ? projection.model : undefined}
    render={view => <PlayStationHeroContent {...view} platform={platform} projection={projection} steamDetails={steamDetails} />} /> : null;
}

export function PlayStationHeroContent({ platform, projection, steamDetails, host, layout, hardware }: {
  platform: Platform; projection: TrophyBannerProjection; steamDetails?: NativeAchievementHeroSteamDetails | undefined;
} & NativeAchievementHeroView): ReactElement {
  const { logoUrl, consoleName, width, height } = styles[platform];
  const { model, queryBase, querySubsets, baseTrophySetTitle } = projection;
  const { counts, unknownGrades } = countEarnedTrophyGrades(model);
  const sets = querySubsets?.length ? [
    ...(queryBase !== undefined && queryBase.nTotal > 0
      ? [{ id: 0, name: baseTrophySetTitle ?? t("baseTrophySet"), model: queryBase }] : []),
    ...querySubsets,
  ] : [];
  const locale = readNativeSteamLocale();
  const percent = formatNativeSteamPercent(model.nTotal > 0 ? model.nAchieved / model.nTotal : 0, locale);
  const { latest, rare } = summarizeNativeHeroUnlocks([model]);
  const latestCard = latest === undefined ? undefined : <NativeAchievementHeroLatest row={latest} label={t("latestTrophy")}
    renderDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />} />;
  return <NativeAchievementHero platform={platform} layout={layout} hardware={hardware}
    title={formatPlayStationHeroTitle(platform, host.title, projection.title)} label={t("playStationTrophyCollection")}
    artwork={host.artwork} artworkIsPortrait={host.portrait} portraitArtwork={steamDetails?.portraitArtwork}
    metadata={(steamDetails?.shortcutClock || steamDetails?.totalMinutes !== undefined) && <NativeAchievementHeroPlaytime {...steamDetails} />}
    logo={<img src={logoUrl} alt={consoleName} width={width} height={height} />}
    progress={{ earned: model.nAchieved, total: model.nTotal, label: t("playStationTrophiesEarned", {
      earned: model.nAchieved, total: model.nTotal,
    }), percent }}
    rare={rare} latest={latestCard}
    metrics={<ul className="ac-playstation-hero-grades">
      {grades.map(grade => {
        const icon = nativeTrophyGradeIcon(grade);
        const earnedPlatinum = grade === "platinum" && counts.platinum > 0;
        return <li key={grade} title={earnedPlatinum ? t("rpcs3PlatinumEarned") : icon.alt}
          data-platinum-earned={earnedPlatinum || undefined}>
          <img {...icon} /><span>{formatNativeSteamNumber(counts[grade], locale)}</span>
        </li>;
      })}
      {unknownGrades > 0 && <li>{t("playStationUnknownTrophyGrades", { count: unknownGrades })}</li>}
    </ul>}>
    {sets.length > 0 && <NativeAchievementHeroSets sets={sets} pane={host.pane} readAward={readSetPlatinum} />}
  </NativeAchievementHero>;
}
