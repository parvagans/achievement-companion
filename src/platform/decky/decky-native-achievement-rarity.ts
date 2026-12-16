import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";

const classKeys = ["ShowGlobalProgress", "GlobalProgressSection", "GlobalProgressIcon", "GlobalProgressText", "Rare"] as const;
type NativeRarityClasses = Record<typeof classKeys[number], string>;

function isNativeRarityClasses(candidate: unknown): candidate is NativeRarityClasses {
  if (typeof candidate !== "object" || candidate === null) return false;
  const classes = candidate as Record<string, unknown>;
  return classKeys.every(key => typeof classes[key] === "string" && /^[\w-]+$/u.test(classes[key]));
}

export function createNativeAchievementRarityCss(candidate: unknown): string {
  if (!isNativeRarityClasses(candidate)) return "";
  const token = (key: keyof NativeRarityClasses) => `[class~="${candidate[key]}"]`;
  const pane = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`;
  const theme = (style: string) => `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="${style}"]`;
  const visible = token("ShowGlobalProgress");
  const badge = `:is(${pane} ${visible}, ${pane}${visible}, ${visible} ${pane}) [data-tableindex] ${token("GlobalProgressSection")}`;
  const icon = `${badge} > ${token("GlobalProgressIcon")}`;

  return `
${pane}[data-ac-native-achievement-layout="expanded"] { --ac-rarity-width: 6.85rem; }
${badge} {
  --ac-rarity-ink: var(--ac-rarity-accent);
  --ac-rarity-edge-color: color-mix(in srgb, var(--ac-rarity-accent) 52%, transparent);
  box-sizing: border-box;
  flex: 0 0 auto;
  inline-size: var(--ac-rarity-width, 6.35rem);
  min-block-size: 1.84rem;
  display: grid;
  grid-template-columns: .95rem minmax(0, 1fr);
  align-items: center;
  gap: .37rem;
  padding: .18rem .52rem;
  border: 1px solid var(--ac-rarity-edge-color);
  border-radius: var(--ac-rarity-radius);
  background: var(--ac-rarity-reflection), var(--ac-rarity-surface);
  background-repeat: no-repeat;
  box-shadow: inset 0 1px #ffffff18, inset 0 -1px #0007;
  color: var(--ac-rarity-ink);
}
${badge}${token("Rare")} {
  --ac-rarity-ink: #ffe2a5;
  --ac-rarity-edge-color: color-mix(in srgb, #f8c46a 70%, transparent);
  box-shadow: inset 0 1px #fff3cc34, inset 0 -1px #0008, 0 0 6px #ffc86c2e;
}
${badge} ${token("GlobalProgressText")} {
  color: inherit;
  justify-self: end;
  text-align: end;
  font-size: .93rem;
  font-weight: 720;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
  white-space: nowrap;
}
${icon} {
  position: relative;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  inline-size: .95rem;
  block-size: .95rem;
}
${icon} > svg { display: none; }
${icon}::before {
  content: "";
  display: block;
  inline-size: 100%;
  block-size: 100%;
  background: var(--ac-rarity-glyph);
  clip-path: var(--ac-rarity-facet, none);
  pointer-events: none;
}

${theme("steam")} {
  --ac-rarity-accent: #bae6fa;
  --ac-rarity-radius: 6px;
  --ac-rarity-surface: linear-gradient(160deg, #303f4b, #202c35);
  --ac-rarity-reflection: linear-gradient(120deg, #c2e8ff21, transparent 56%);
  --ac-rarity-glyph: currentColor;
  --ac-rarity-facet: polygon(20% 14%, 80% 14%, 80% 48%, 50% 87%, 20% 48%);
}
${theme("ps1")} {
  --ac-rarity-accent: #bbf2e5;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(180deg, #32484a, #1b2b30 58%, #14262c);
  --ac-rarity-reflection: linear-gradient(114deg, #bff4ef28 12%, transparent 57%);
  --ac-rarity-glyph:
    repeating-linear-gradient(90deg, currentColor 0 12%, transparent 12% 26%) center 80% / 78% 27% no-repeat,
    linear-gradient(currentColor, currentColor) center 20% / 72% 31% no-repeat;
}
${theme("ps2")} {
  --ac-rarity-accent: #a9cdff;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(130deg, #202c64, #111832 58%, #171a48);
  --ac-rarity-reflection: radial-gradient(ellipse at 9% -5%, #95abff6b, transparent 72%);
  --ac-rarity-glyph:
    radial-gradient(circle at 48% 49%, #ffffff 5%, currentColor 14%, transparent 46%),
    radial-gradient(ellipse at center, transparent 39%, currentColor 47% 54%, transparent 63%);
}
${theme("ps3")} {
  --ac-rarity-accent: #d3ecff;
  --ac-rarity-radius: 999px;
  --ac-rarity-surface: linear-gradient(147deg, #324d66 4%, #13283f 49%, #182b47);
  --ac-rarity-reflection: radial-gradient(ellipse 142% 164% at 15% -63%, transparent 66%, #bedfff5e 68%, #a5c9e921 74%, transparent 77%);
  --ac-rarity-glyph:
    radial-gradient(ellipse 154% 93% at 24% -5%, transparent 59%, currentColor 64% 71%, transparent 77%),
    radial-gradient(ellipse 154% 93% at 64% 24%, transparent 58%, #b8d7f0bc 62% 67%, transparent 74%);
}
${theme("ps4")} {
  --ac-rarity-accent: #addaff;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(155deg, #265497, #10275c 53%, #113265);
  --ac-rarity-reflection: linear-gradient(124deg, #92ccff32 17%, transparent 18% 70%, #348eff29 71% 89%, transparent 90%);
  --ac-rarity-facet: polygon(0 61%, 56% 0, 100% 39%, 39% 100%);
  --ac-rarity-glyph: linear-gradient(134deg, #f2f8ff 0 34%, currentColor 35% 58%, #4f9ef3 59%);
}
${theme("ps5")} {
  --ac-rarity-accent: #ebf4ff;
  --ac-rarity-radius: 8px;
  --ac-rarity-surface: linear-gradient(157deg, #293d5d, #131c2f 54%, #101521);
  --ac-rarity-reflection: linear-gradient(110deg, #c8dfff30 0%, transparent 45%);
  --ac-rarity-glyph:
    linear-gradient(125deg, transparent 29%, currentColor 31% 68%, transparent 71%) left center / 43% 90% no-repeat,
    linear-gradient(125deg, transparent 29%, #6badff 31% 68%, transparent 71%) right center / 45% 74% no-repeat;
}
${theme("n64")} {
  --ac-rarity-accent: #d3e2f5;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(#344353, #212b3a 59%, #263246);
  --ac-rarity-reflection: linear-gradient(#e0ebff1e, transparent 58%);
  --ac-rarity-facet: polygon(16% 13%, 84% 13%, 84% 25%, 97% 25%, 97% 90%, 3% 90%, 3% 25%, 16% 25%);
  --ac-rarity-glyph:
    linear-gradient(#8d9eb7, #8d9eb7) center 55% / 54% 26% no-repeat,
    linear-gradient(#edf2f7, #8796ad);
}
${theme("gba")} {
  --ac-rarity-accent: #d9f3dd;
  --ac-rarity-radius: 7px;
  --ac-rarity-surface: linear-gradient(#34445c, #222e42 53%, #243d43);
  --ac-rarity-reflection: linear-gradient(174deg, #d6ddff37, transparent 62%);
  --ac-rarity-glyph:
    radial-gradient(circle at 85% 50%, #c9efab 0 1px, transparent 1.5px),
    linear-gradient(currentColor, #80b49e) 42% center / 51% 42% no-repeat,
    linear-gradient(#9ea9e5,#536087) center / 100% 70% no-repeat;
}
${theme("gamecube")} {
  --ac-rarity-accent: #eee0ff;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(159deg, #493963, #302546 51%, #3b2e51);
  --ac-rarity-reflection: radial-gradient(ellipse 157% 189% at 50% -69%, transparent 72%, #d8bfff45 74% 77%, transparent 79%);
  --ac-rarity-glyph: radial-gradient(circle, #f8edff 0 9%, transparent 14% 25%, #c1a8ef 27% 44%, #a485e6 49% 53%, transparent 57%);
}
${theme("nes")} {
  --ac-rarity-accent: #ffc9c0;
  --ac-rarity-radius: 3px;
  --ac-rarity-surface: linear-gradient(#483638, #2a2427 55%, #2f2527);
  --ac-rarity-reflection: repeating-linear-gradient(90deg, #fff5f21a 0 1px, transparent 1px 3px) left center / 26% 100%;
  --ac-rarity-glyph:
    repeating-linear-gradient(90deg, currentColor 0 23%, transparent 23% 38%) center 70% / 91% 30% no-repeat,
    linear-gradient(#ff674c,#ff674c) left 9% top 15% / 53% 20% no-repeat;
}
${theme("snes")} {
  --ac-rarity-accent: #e5d1ff;
  --ac-rarity-radius: 6px;
  --ac-rarity-surface: linear-gradient(145deg, #4a3c66, #251c36 50%, #332541);
  --ac-rarity-reflection: linear-gradient(167deg, #ebd8ff4a 10%, transparent 47%);
  --ac-rarity-glyph:
    radial-gradient(circle at 29% 33%, #fbdefd 1px, transparent 34%),
    radial-gradient(circle at 68% 68%, #a58bfa 1px, transparent 34%);
}
${theme("blades")} {
  --ac-rarity-accent: #e5f7c7;
  --ac-rarity-radius: 999px;
  --ac-rarity-surface: linear-gradient(170deg, #51614a, #26362b 60%, #233629);
  --ac-rarity-reflection: radial-gradient(ellipse 143% 113% at 60% -34%, transparent 70%, #edf1db59 74%, transparent 82%);
  --ac-rarity-glyph:
    radial-gradient(circle at 40% 32%, #f7ffc8, #b1db61 25%, #4f7727 49%, transparent 53%),
    radial-gradient(circle, transparent 54%, #deecce 57% 63%, transparent 70%);
}
${theme("xbox-network")} {
  --ac-rarity-accent: #c8f6c0;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(142deg, #263a36, #152222 47%, #192d24);
  --ac-rarity-reflection: linear-gradient(104deg, #71e89535 12%, transparent 56%);
  --ac-rarity-glyph: radial-gradient(circle, #79df98 0 31%, transparent 36% 51%, currentColor 55% 63%, transparent 68%);
}
${theme("gog")} {
  --ac-rarity-accent: #f0d7ff;
  --ac-rarity-radius: 8px;
  --ac-rarity-surface: linear-gradient(153deg, #4b326d, #2a1b40 55%, #362353);
  --ac-rarity-reflection: radial-gradient(ellipse at 91% 0%, #d992ff5c, transparent 73%);
  --ac-rarity-glyph: radial-gradient(circle, transparent 0 18%, #d7a4ff 23% 41%, #a65efa 45% 60%, transparent 64%);
}
`;
}

let resolvedCss: string | undefined;

export function readNativeAchievementRarityCss(): string {
  if (resolvedCss !== undefined) return resolvedCss;
  const runtime = globalThis as { DFL?: { findModule?: (match: (candidate: unknown) => boolean) => unknown } };
  const css = createNativeAchievementRarityCss(runtime.DFL?.findModule?.(isNativeRarityClasses));
  if (css !== "") resolvedCss = css;
  return css;
}
