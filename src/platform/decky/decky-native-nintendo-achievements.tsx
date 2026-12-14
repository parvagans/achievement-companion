import { useSyncExternalStore, type ReactElement } from "react";
import gbaLogo from "./assets/achievement-badge/game-boy-advance.svg";
import gameCubeLogo from "./assets/achievement-badge/nintendo-gamecube.svg";
import { AttachedNativeAchievementHero, NATIVE_ACHIEVEMENT_HERO_CSS, type NativeAchievementHeroView } from "./decky-native-achievement-hero";
import { NATIVE_ACHIEVEMENT_HERO_HOST_CSS, type NativeAchievementHeroSurface } from "./decky-native-achievement-hero-host";
import { NATIVE_ACHIEVEMENT_HERO_SET_CSS } from "./decky-native-achievement-hero-sets";
import { NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { createNativeConsoleStylePreference } from "./decky-native-console-style-preference";
import { NativeRaAchievementHeroContent, type NativeRaAchievementHeroProps } from "./decky-native-ra-achievement-hero";
import type { RenderNativeAchievementToggle } from "./decky-native-ra-achievement-pinning";
import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeSteamText as t } from "./native-localization";

type NintendoTheme = "gba" | "gamecube";
const definitions = {
  gba: { id: "5", names: ["gameboyadvance", "nintendogameboyadvance", "gba"], label: "gbaStyle" },
  gamecube: { id: "16", names: ["gamecube", "nintendogamecube", "gc", "ngc"], label: "gameCubeStyle" },
} as const;
const logos = {
  gba: { src: gbaLogo, alt: "Game Boy Advance", width: 402, height: 47 },
  gamecube: { src: gameCubeLogo, alt: "GameCube", width: 3840, height: 866 },
} as const;
const gba = '[data-ac-native-achievement-hero="gba"]';
const gameCube = '[data-ac-native-achievement-hero="gamecube"]';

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
${gameCube}, [${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="gamecube"] {
  --ac-hero-track: #1b142e;
  --ac-hero-fill: linear-gradient(180deg, #e8cfff9c, transparent 54%), linear-gradient(90deg, #7468c7, #a990ef 73%, #e0c3ff);
  --ac-hero-fill-highlight: inset 0 1px #faf0ffab;
  --ac-set-glass: linear-gradient(155deg, #534779, #302649 55%, #241d39);
  --ac-set-edge: #a191c788;
  --ac-set-open-edge: #d3b9ffc7;
  --ac-set-reflection: #efdcff53;
  --ac-set-open-reflection: #bda5fb;
  --ac-set-symbol: #ece1ff;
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
  --ac-hero-edge: #b9a2df9e;
  --ac-hero-radius: .62em;
  --ac-hero-soft: #e5dcf4;
  --ac-hero-shadow: inset 0 2px #fcf0ff56, inset 0 -3px #21142c, 0 8px 18px #100920b0;
  --ac-hero-glass: linear-gradient(143deg, #60518e, #3c3061 43%, #2d2349 76%, #35284d);
  --ac-hero-reflection:
    radial-gradient(ellipse 52% 216% at 92% -52%, transparent 64%, #f5dcff36 65% 66%, #bd9cf749 67%, transparent 68%),
    radial-gradient(ellipse 67% 244% at 98% -69%, transparent 65%, #9f8dd435 66% 67%, transparent 68%),
    linear-gradient(153deg, #f5e1ff20 0%, transparent 48% 73%, #a494e42c 74%, transparent 99%);
}
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark { inline-size: auto; }
:is(${gba}, ${gameCube}) .ac-native-hero-wordmark img { filter: none; }
${gba} .ac-native-hero-wordmark img { inline-size: 8.6em; }
${gameCube} .ac-native-hero-wordmark img { inline-size: 7.8em; }
${gba} .ac-native-hero-art { border: 1px solid #aeb9dca0; border-radius: .42em; }
${gameCube} .ac-native-hero-art { border: 1px solid #d8bdf997; border-radius: .3em; }
${gba} .ac-gba-hero-mode { color: #d6ede5; }
${gameCube} .ac-gamecube-hero-mode { color: #eadff8; }
`;

const style = [
  NATIVE_CONSOLE_ACHIEVEMENT_BACKDROP_CSS, NATIVE_ACHIEVEMENT_HERO_HOST_CSS,
  NATIVE_ACHIEVEMENT_HERO_CSS, NATIVE_ACHIEVEMENT_HERO_SET_CSS, NATIVE_NINTENDO_HERO_STYLE,
].join("\n");

export function NativeNintendoHeroContent({ platform, ...props }: NativeRaAchievementHeroProps & NativeAchievementHeroView & {
  readonly platform: NintendoTheme;
}): ReactElement {
  return <NativeRaAchievementHeroContent {...props} platform={platform} logo={<img {...logos[platform]} />} />;
}

export const nativeNintendoAchievementThemes = (["gba", "gamecube"] as const).map(platform => {
  const { id, names, label } = definitions[platform];
  const aliases: readonly string[] = names;
  const preference = createNativeConsoleStylePreference("ac-" + platform + "-native-achievement-style", platform);

  function StyleToggle({ renderToggle }: { readonly renderToggle: RenderNativeAchievementToggle }): ReactElement {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return renderToggle(t(label), enabled, preference.set);
  }

  function Summary({ surface, ...props }: NativeRaAchievementHeroProps & { readonly surface?: NativeAchievementHeroSurface }): ReactElement | null {
    const enabled = useSyncExternalStore(preference.subscribe, preference.read, preference.read);
    return enabled ? <AttachedNativeAchievementHero platform={platform} style={style} surface={surface}
      render={view => <NativeNintendoHeroContent {...props} {...view} platform={platform} />} /> : null;
  }

  return {
    id,
    Summary,
    render: (renderToggle: RenderNativeAchievementToggle) => <StyleToggle renderToggle={renderToggle} />,
    matches: ({ platformId, platformLabel }: Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">) =>
      platformId === undefined ? aliases.includes((platformLabel ?? "").toLowerCase().replace(/[^a-z\d]/gu, "")) : platformId === id,
  };
});
