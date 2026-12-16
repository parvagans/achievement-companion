import { useSyncExternalStore, type ReactElement } from "react";
import gbaLogo from "./assets/achievement-badge/game-boy-advance.svg";
import gameCubeLogo from "./assets/achievement-badge/nintendo-gamecube.svg";
import unlockedLock from "./assets/unlocked-lock.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS } from "./decky-native-ra-achievement-controls";
import { NativeAchievementMasteryFoil, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS } from "./decky-native-achievement-mastery-foil";
import { NativeRaAchievementHeroContent } from "./decky-native-ra-achievement-hero";
import { NativeRaSetProgressHeroContent, type NativeRaSetProgressHeroProps } from "./decky-native-ra-set-progress-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

type NintendoTheme = "gba" | "gamecube";
const definitions = {
  gba: { id: "5", names: ["gameboyadvance", "nintendogameboyadvance", "gba"], label: "gbaStyle" },
  gamecube: { id: "16", names: ["gamecube", "nintendogamecube", "gc", "ngc"], label: "gameCubeStyle" },
} as const;
const gbaAchievementStylePreference = createNativeConsoleStylePreference("ac-gba-native-achievement-style", "gba");
export const gameCubeAchievementStylePreference = createNativeConsoleStylePreference("ac-gamecube-native-achievement-style", "gamecube");

function matchesNintendoPlatform(platform: NintendoTheme, { platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  const { id, names } = definitions[platform];
  const aliases: readonly string[] = names;
  return platformId === undefined ? aliases.includes((platformLabel ?? "").toLowerCase().replace(/[^a-z\d]/gu, "")) : platformId === id;
}

export function isNativeGameCubeAchievementPlatform(projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">): boolean {
  return matchesNintendoPlatform("gamecube", projection);
}
const logos = {
  gba: { src: gbaLogo, alt: "Game Boy Advance", width: 402, height: 47 },
  gamecube: { src: gameCubeLogo, alt: "GameCube", width: 3840, height: 866 },
} as const;
const gba = '[data-ac-native-achievement-hero="gba"]';
const gameCube = '[data-ac-native-achievement-hero="gamecube"]';
const gameCubePage = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gamecube"]`;
const gameCubeSetControls = ":is(.ac-native-hero-set-trigger, .ac-native-hero-set, .ac-native-hero-set-page)";

export const NATIVE_NINTENDO_HERO_STYLE = `
${gba}, [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gba"] {
  --ac-hero-track: #142325;
  --ac-hero-fill: linear-gradient(180deg, #f3ffdb63, transparent 52%), linear-gradient(90deg, #59937f, #a9deb1 68%, #d4efad);
  --ac-hero-fill-highlight: inset 0 1px #efffd3a1;
  --ac-set-glass: linear-gradient(155deg, #343d5e, #202b42 55%, #1a2c39);
  --ac-set-edge: #7580b890;
  --ac-set-open-edge: #a4d5b6b0;
  --ac-set-reflection: #c7d7ff49;
  --ac-set-open-reflection: #9adead;
  --ac-set-symbol: #dbefe4;
}
${gameCube}, ${gameCubePage} {
  --ac-native-achievement-unlock-icon: url("${unlockedLock}");
  --ac-gamecube-cube-shape: polygon(50% 5%, 91% 27%, 91% 73%, 50% 95%, 9% 73%, 9% 27%);
  --ac-gamecube-cube-fill: conic-gradient(from -60deg,
    color-mix(in srgb, currentColor 74%, #fff) 0deg 119deg,
    color-mix(in srgb, currentColor 68%, #2e2256) 120deg 239deg,
    currentColor 240deg 360deg);
  --ac-hero-track: #121122;
  --ac-hero-fill: linear-gradient(180deg, #e3d4ff74, transparent 46%, #4131813d),
    linear-gradient(90deg, #7568ca, #ac91ef 68%, #dfc7ff);
  --ac-hero-fill-highlight: inset 0 1px #efe4ffbf;
  --ac-set-glass: linear-gradient(159deg, #3c365c, #24243f 58%, #222037);
  --ac-set-edge: #9c91c385;
  --ac-set-open-edge: #cbb4f4cf;
  --ac-set-reflection: #ebe0ff4d;
  --ac-set-open-reflection: #bfa7fd;
  --ac-set-symbol: #eee5ff;
}
${gba}, ${gameCube} { color: #fbf8ff; }
${gba} {
  --ac-hero-edge: #949bd1a6;
  --ac-hero-radius: 1.05em;
  --ac-hero-soft: #d4e7e4;
  --ac-hero-shadow: inset 0 2px #e1dfff70, inset 0 -3px #101623b3, 0 8px 18px #090a17af;
  --ac-hero-glass: linear-gradient(167deg, #444c78 0%, #293455 27%, #1b2c37 68%, #283c49);
  --ac-hero-reflection:
    radial-gradient(ellipse at 38% -88%, #c4bfff8a, transparent 75%),
    linear-gradient(178deg, #b8bfff20, transparent 23%),
    linear-gradient(155deg, transparent 56%, #97ccaf20 100%);
}
${gameCube} {
  --ac-gamecube-focus: #ddd1ff;
  --ac-gamecube-meter-cuts: repeating-linear-gradient(90deg, transparent 0 calc(12.5% - 1px),
    #120e27c9 calc(12.5% - 1px) 12.5%);
  --ac-hero-edge: #8980b5;
  --ac-hero-radius: .56em;
  --ac-hero-soft: #ddd6f4;
  --ac-hero-shadow: inset 0 1px #ded7ff91, inset 0 -3px #15132d, 0 5px 13px #0e0a1c9e;
  --ac-hero-glass: linear-gradient(157deg, #48447c, #302e58 44%, #242442 78%, #2b2549);
  --ac-hero-reflection:
    linear-gradient(140deg, #f5ebff24, transparent 37%),
    linear-gradient(146deg, transparent 54%, #9a8ad32e 54.2% 66%, transparent 66.2%),
    linear-gradient(28deg, transparent 79%, #100e2d38 79.2% 88%, #c3aeff34 88.2%);
}
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark { inline-size: auto; }
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark img { filter: none; }
${gba} .ac-native-hero-wordmark img { inline-size: 8.6em; }
${gba} .ac-native-hero-art { border: 1px solid #aeb9dca0; border-radius: .42em; }
${gba} .ac-gba-hero-mode { color: #d6ede5; }
${gameCube} .ac-native-hero-brand { padding-block-end: .24em; border-bottom-color: #b5a7e757; }
${gameCube} .ac-native-hero-wordmark img { inline-size: 7.6em; }
${gameCube} .ac-native-hero-count {
  padding: .16em .5em; border: 1px solid #9a8acd91; border-radius: .24em;
  background: linear-gradient(165deg, #353359, #25233c); box-shadow: inset 0 1px #dbc4ff2e;
}
${gameCube} .ac-native-hero-body {
  position: relative; isolation: isolate; gap: .75em; padding: .53em .64em;
  border: 1px solid #726998b3; border-radius: .34em;
  background: linear-gradient(150deg, #302e50, #23223e 78%);
  box-shadow: inset 0 2px 6px #13102490, 0 1px #c5b5f340;
}
${gameCube} .ac-native-hero-art {
  border: 1px solid #b2a1ddd4; border-radius: .24em;
  box-shadow: 0 0 0 1px #19162d, 0 2px 5px #090713a8;
}
${gameCube} .ac-native-hero-title { font-weight: 720; text-shadow: 0 1px 2px #130e24; }
${gameCube} .ac-native-hero-progress { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
${gameCube} .ac-native-hero-progress > span { grid-area: 1 / 2; }
${gameCube} .ac-native-hero-progress > :is(progress, .ac-native-hero-progress-track) {
  grid-area: 1 / 1; inline-size: 100%; min-inline-size: 0; block-size: .54em; border-radius: .13em;
  box-shadow: inset 0 1px 3px #090617, 0 1px #cab8ff59;
}
${gameCube} .ac-native-hero-progress::after {
  content: ""; grid-area: 1 / 1; block-size: .54em; border-radius: .13em;
  background: var(--ac-gamecube-meter-cuts); pointer-events: none;
}
${gameCube} :is(.ac-gamecube-hero-mode, .ac-gamecube-hero-scope, .ac-gamecube-hero-points) {
  color: #ddd6f4; font-size: .88em;
}
${gameCube} .ac-gamecube-hero-scope {
  flex: 1 1 8em; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: #eee0ff;
}
${gameCube} .ac-gamecube-hero-points { font-variant-numeric: tabular-nums; }
${gameCube} ${gameCubeSetControls} {
  border-radius: .25em; border-color: var(--ac-set-edge); background: var(--ac-set-glass);
  box-shadow: inset 0 1px #e6d7ff32;
}
${gameCube} .ac-native-hero-set-name > strong { flex: 1 1 10em; min-width: min(100%, 8em); }
${gameCube} .ac-native-hero-set[aria-pressed="true"] { background: #43366b; border-color: #c0a8f4; }
${gameCube} ${gameCubeSetControls}:is(.gpfocus, [data-focused="true"], :focus-visible) {
  background: linear-gradient(160deg, #645986, #473d66);
  outline: 2px solid var(--ac-gamecube-focus); outline-offset: -2px;
  box-shadow: inset 0 1px #f4edff, 0 0 7px #bbaeef5e;
}
${gameCube} .ac-native-hero-latest {
  box-sizing: border-box; flex: 0 1 31%; padding: .34em .5em;
  border: 1px solid #9282bb90; border-radius: .26em;
  background: linear-gradient(152deg, #302c4d, #25223f); box-shadow: inset 0 1px #d5c1ff32;
}
${gameCube} :is(.ac-native-hero-latest-label, .ac-native-hero-latest time) { color: #ded4f1; }
${gameCube} .ac-native-hero-latest-content { min-width: 0; }
${gameCube} .ac-native-hero-latest-content img { flex: none; border-radius: .14em; }
${gameCube}[data-layout="compact"] { padding: .3em .6em .38em; }
${gameCube}[data-layout="compact"] .ac-native-hero-body { margin-block-start: .25em; padding: .4em .5em; gap: .58em; }
${gameCube}[data-layout="compact"] .ac-native-hero-art { width: 3em; height: 3em; }
${gameCube}[data-layout="compact"] > .ac-native-hero-latest {
  display: flex; flex-wrap: wrap; align-items: center; gap: .15em .55em;
  margin-block-start: .22em; padding-block: .16em;
}
${gameCube}[data-layout="compact"] > .ac-native-hero-latest .ac-native-hero-latest-content {
  flex: 1 1 12em; margin: 0; gap: .4em;
}
${gameCube}[data-layout="compact"] .ac-native-hero-latest-content img { width: 1.5em; height: 1.5em; }
${gameCube}[data-layout="compact"] .ac-native-hero-latest-content > div {
  display: flex; align-items: baseline; gap: .15em .5em; flex-wrap: wrap; min-width: 0;
}
${gameCube}[data-layout="compact"] .ac-native-hero-latest-content br { display: none; }
${gameCube}[data-layout="compact"] .ac-native-hero-latest-content strong {
  flex: 0 1 auto; min-width: 0; font-size: .86em;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
${gameCube}[data-layout="compact"] .ac-native-hero-latest-content time { flex: none; }
${gameCube} .ac-gamecube-mastery-glyph {
  position: absolute; inset: .24em .32em auto auto; pointer-events: none;
  inline-size: .78em; block-size: .78em; opacity: .8;
  background: var(--ac-gamecube-cube-fill); clip-path: var(--ac-gamecube-cube-shape);
}
html ${gameCubePage} {
  --ac-rarity-accent: #eee1ff;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(157deg, #433965, #282645 60%, #302748);
  --ac-rarity-reflection: linear-gradient(141deg, #e5d6ff3d, transparent 38%, transparent 75%, #a996e32b 76%);
  --ac-rarity-glyph: var(--ac-gamecube-cube-fill);
  --ac-rarity-facet: var(--ac-gamecube-cube-shape);
  --ac-row-radius: 6px;
  --ac-row-glass: #32284d;
  --ac-row-surface: linear-gradient(151deg, #514777, #413761 43%, #30294b 77%, #44375c);
  --ac-row-edge: inset 0 0 0 2px #d6c6ff, inset 0 3px 7px -3px #f6e8ff, 0 0 7px #a797e875;
  --ac-row-reflection: linear-gradient(143deg, #f2e8ff1f, transparent 34%, transparent 72%, #bea8f23b 72.5%, transparent 85%);
}
`;

export function GameCubeMasteryGlyph(): ReactElement {
  return <span className="ac-gamecube-mastery-glyph" aria-hidden="true" />;
}

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_NINTENDO_HERO_STYLE,
].join("\n");
const gameCubeStyle = [style, NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS, NATIVE_ACHIEVEMENT_MASTERY_FOIL_CSS].join("\n");

export function NativeNintendoHeroContent({ platform, ...props }: NativeRaSetProgressHeroProps & NativeAchievementHeroView & {
  readonly platform: NintendoTheme;
}): ReactElement {
  const logo = <img {...logos[platform]} />;
  return platform === "gamecube"
    ? <NativeRaSetProgressHeroContent {...props} platform={platform} logo={logo} renderMastery={models => <>
      <NativeAchievementMasteryFoil host={props.host} models={models} />
      <GameCubeMasteryGlyph />
    </>} />
    : <NativeRaAchievementHeroContent {...props} platform={platform} logo={logo} />;
}

export const nativeNintendoAchievementThemes = (["gba", "gamecube"] as const).map(platform => {
  const { id, label } = definitions[platform];
  const preference = platform === "gamecube" ? gameCubeAchievementStylePreference : gbaAchievementStylePreference;

  function StyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return renderToggle(t(label), enabled, preference.set);
  }

  function Summary({ surface, ...props }: NativeRaSetProgressHeroProps & { readonly surface?: NativeAchievementHeroSurface }): ReactElement | null {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return enabled ? <AttachedNativeAchievementHero platform={platform} style={platform === "gamecube" ? gameCubeStyle : style} surface={surface}
      render={view => <NativeNintendoHeroContent {...props} {...view} platform={platform} />} /> : null;
  }

  return {
    id,
    Summary,
    render: (renderToggle: RenderNativeAchievementToggle) => <StyleToggle renderToggle={renderToggle} />,
    matches: (projection: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">) => matchesNintendoPlatform(platform, projection),
  };
});
