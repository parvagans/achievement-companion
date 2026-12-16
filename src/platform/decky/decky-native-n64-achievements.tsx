import { useContext, useLayoutEffect, useSyncExternalStore, type ReactElement } from "react";
import nintendo64Logo from "./assets/achievement-badge/nintendo-64.svg";
import n64Controller from "./assets/achievement-badge/n64-controller.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_N64_ACHIEVEMENT_CONTROLS_CSS, nativeN64AchievementSetFilter } from "./decky-native-n64-achievement-controls";
import { NativeAchievementUnlockTime } from "./decky-native-n64-achievement-dates";
import { NativeN64MasteryFoil, NATIVE_N64_MASTERY_FOIL_CSS } from "./decky-native-n64-mastery-foil";
import { isRetroAchievementsUnlockedInMode } from "./decky-retroachievements-unlock-mode";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRaAchievementSet } from "./decky-native-ra-achievement-sets";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { formatNativeSteamNumber, nativeSteamText as t } from "./native-localization";

const preference = createNativeConsoleStylePreference("ac-n64-native-achievement-style", "n64");
export { preference as n64AchievementStylePreference };
const hero = '[data-ac-native-achievement-hero="n64"]';

export function isNativeN64AchievementPlatform({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return platformId === undefined
    ? /^(?:nintendo\s*64|n64)$/iu.test(platformLabel?.trim() ?? "")
    : platformId === "2";
}

function N64StyleToggle({ renderToggle }: { renderToggle: RenderNativeAchievementToggle }): ReactElement {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return renderToggle(t("n64Style"), enabled, preference.set);
}

export function renderN64StyleToggle(renderToggle: RenderNativeAchievementToggle): ReactElement {
  return <N64StyleToggle renderToggle={renderToggle} />;
}

export const NATIVE_N64_HERO_STYLE = `
[data-ac-console-achievement-page="n64"], ${hero} {
  --ac-rarity-icon-mask: url("${n64Controller}");
  --ac-n64-unlock-icon: url("${unlockedLock}");
}
${hero} {
  --ac-n64-molded-focus: #8dbaff;
  --ac-hero-edge: #62656b;
  --ac-hero-radius: 1.05em 1.05em .35em .35em;
  --ac-hero-shadow: inset 0 1px #b3b5b550, inset 0 -3px #0e1012c9, 0 4px 10px #0008;
  --ac-hero-glass: linear-gradient(172deg, #44484d, #303337 47%, #26282c);
  --ac-hero-reflection:
    linear-gradient(90deg, transparent 7%, #b4bab619 7% 93%, transparent 93%) top .28em center / 100% 1px no-repeat,
    linear-gradient(164deg, #8a928b18, transparent 45%);
  --ac-hero-track: #121618;
  --ac-hero-fill: linear-gradient(180deg, #79d48a, #44a55e);
  --ac-hero-fill-highlight: inset 0 1px #d1ffb85c;
  --ac-n64-meter-ticks: repeating-linear-gradient(90deg, transparent 0 calc(10% - 1px), #101b20a8 calc(10% - 1px) 10%);
  --ac-hero-soft: #d0d5d1;
  color: #f6f6ed;
}
${hero} .ac-native-hero-brand { border: 0; padding-block-end: 0; }
${hero} .ac-native-hero-identity { gap: .55em; }
${hero} .ac-native-hero-wordmark { position: relative; inline-size: 2.19em; block-size: 2.1em; overflow: hidden; }
/* Show the original colored N from the transparent, combined N and wordmark artwork. */
${hero} .ac-native-hero-wordmark img {
  position: absolute; inset: -.5em auto auto 50%; width: 2.94em; max-width: none; height: auto;
  transform: translateX(-50%); filter: drop-shadow(0 1px 1px #0008);
}
${hero} .ac-native-hero-count {
  padding: .18em .55em;
  border: 1px solid #181a1d; border-radius: .25em;
  background: #26292d; box-shadow: 0 1px #c2c7ca24;
}
${hero} .ac-native-hero-body {
  gap: .78em; padding: .62em .7em;
  border: 1px solid #181b1e; border-radius: .31em;
  background: linear-gradient(155deg, #292d30, #212427);
  box-shadow: inset 0 2px 4px #0d101186, 0 1px #b4b8b830;
}
${hero} .ac-native-hero-art {
  border: 1px solid #656968; border-radius: .2em;
  box-shadow: 0 0 0 .11em #171a1c, 0 2px 5px #090a0d8c;
}
${hero} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px #0d0f11; }
${hero} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${hero} .ac-native-hero-progress > span { grid-area: 1 / 2; }
${hero} :is(.ac-native-hero-progress progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%;
  height: .46em; border-radius: .13em;
  box-shadow: inset 0 1px 3px #050509, 0 1px #a0a4b166;
}
${hero} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: .46em; border-radius: .13em;
  pointer-events: none; background: var(--ac-n64-meter-ticks);
}
${hero} :is(.ac-n64-hero-mode, .ac-n64-hero-points) { color: #cdd3cc; font-size: .88em; }
${hero} .ac-n64-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #b6dafe; font-size: .88em;
}
${hero} .ac-n64-hero-points { font-variant-numeric: tabular-nums; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page) {
  background: linear-gradient(#383d41, #2a2e33); border-color: #4a5157;
  border-radius: .25em; color: #f6f6ed;
}
${hero} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); overflow-wrap: anywhere; }
${hero} :is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page):is(.gpfocus,:focus-visible) {
  background: #2b3d58; border-color: var(--ac-n64-molded-focus); outline: none;
}
${hero} .ac-native-hero-set[aria-pressed="true"] { border-color: var(--ac-n64-molded-focus); }
${hero}[data-layout="compact"] { padding: .32em .62em .43em; }
${hero}[data-layout="compact"] .ac-native-hero-body {
  margin-block-start: .25em; padding: .43em .52em; gap: .59em;
}
${hero}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${hero} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 32%; min-inline-size: 0;
  padding: .38em .55em;
  border: 1px solid #474f52; border-radius: .28em;
  background: #222629;
}
${hero} .ac-native-hero-latest-label { font-weight: 650; color: #bfc9c4; }
${hero} .ac-native-hero-latest-content { min-inline-size: 0; gap: .45em; }
${hero} .ac-native-hero-latest-content img { flex: none; border-radius: .18em; }
${hero}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .15em .7em;
  margin-block-start: .25em; padding-block: .2em;
}
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content { flex: 1 1 12em; margin: 0; }
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content img { width: 1.55em; height: 1.55em; }
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content > div {
  display: flex; align-items: baseline; gap: .5em; min-inline-size: 0;
}
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content br { display: none; }
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content strong {
  font-size: .86em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${hero}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content time { flex: none; }
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS,
  NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS,
  NATIVE_ACHIEVEMENT_HERO_SET_CSS,
  NATIVE_N64_HERO_STYLE,
  NATIVE_N64_ACHIEVEMENT_CONTROLS_CSS,
  NATIVE_N64_MASTERY_FOIL_CSS,
].join("\n");

type N64HeroProps = Omit<NativeRaAchievementHeroProps, "subsets"> & {
  readonly subsets?: readonly NativeRaAchievementSet[] | undefined;
  readonly setsPending?: boolean | undefined;
};

export function NativeN64AchievementSummary({ surface, ...props }: N64HeroProps & { surface?: NativeAchievementHeroSurface }): ReactElement | null {
  const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
  return enabled ? <AttachedNativeAchievementHero platform="n64" style={style} surface={surface}
    render={view => <NativeN64HeroContent {...props} {...view} />} /> : null;
}

export function NativeN64HeroContent(props: N64HeroProps & NativeAchievementHeroView): ReactElement {
  const setFilter = useContext(nativeN64AchievementSetFilter);
  const initializeBase = props.subsets?.length ? setFilter?.initializeBase : undefined;
  useLayoutEffect(() => { initializeBase?.(); }, [initializeBase]);
  const groups = [{ id: 0, name: t("baseTrophySet"), projection: props.projection, model: props.model }, ...(props.subsets ?? [])];
  const selected = groups.length > 1 ? groups.find(group => group.id === setFilter?.selectedId) : undefined;
  const rows = selected?.projection.achievements ?? groups.flatMap(({ projection }) => projection.achievements);
  let total = 0;
  let earned = 0;
  let complete = rows.length > 0;
  for (const row of rows) {
    if (row.points === undefined) {
      complete = false;
      break;
    }
    total += row.points;
    if (row.isUnlocked) earned += row.points;
  }
  const points = complete && total > 0 && <span className="ac-n64-hero-points">
    {t("points")} · {formatNativeSteamNumber(earned)} / {formatNativeSteamNumber(total)}
  </span>;
  const mastered = !props.setsPending && groups.every(({ model, projection }) => model.nTotal > 0 && model.nAchieved === model.nTotal
    && (projection.mode === "hardcore" || (projection.achievements.length === model.nTotal
      && projection.achievements.every(row => isRetroAchievementsUnlockedInMode(row, "hardcore")))));
  return <NativeRaAchievementHeroContent {...props} platform="n64" setFilter={setFilter} compactLatest
    extraMetrics={<>{selected && <span className="ac-n64-hero-scope" title={selected.name}>{selected.name}</span>}{points}</>}
    renderLatestDate={seconds => <NativeAchievementUnlockTime seconds={seconds} />}
    bodyDecoration={mastered && <NativeN64MasteryFoil host={props.host} models={groups.map(group => group.model)} mastered />}
    logo={<img src={nintendo64Logo} alt="Nintendo 64" width={340} height={294} />} />;
}
