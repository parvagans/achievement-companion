import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE } from "./decky-native-console-achievement-backdrop";
import { observeChangedNativeAchievementRows } from "./decky-native-achievement-row-observer";
import { nativeAncestors } from "./decky-native-playstation-list-style";
import { NATIVE_GLOBAL_STATS_DISABLED } from "./decky-native-achievement-global-stats";

const classKeys = ["ShowGlobalProgress", "GlobalProgressSection", "GlobalProgressIcon", "GlobalProgressText", "Rare"] as const;
type NativeRarityClasses = Record<typeof classKeys[number], string>;
const rowSelector = "[data-tableindex]";
const badgeMarker = "data-ac-native-rarity";
const iconMarker = "data-ac-native-rarity-icon";
const textMarker = "data-ac-native-rarity-text";
const rarityText = /^[\p{Nd}.,\s]+[%٪]$/u;

function isNativeRarityClasses(candidate: unknown): candidate is NativeRarityClasses {
  if (typeof candidate !== "object" || candidate === null) return false;
  const classes = candidate as Record<string, unknown>;
  return classKeys.every(key => typeof classes[key] === "string" && /^[\w-]+$/u.test(classes[key]));
}

export function createNativeAchievementRarityCss(candidate: unknown): string {
  return isNativeRarityClasses(candidate) ? buildNativeAchievementRarityCss(candidate) : "";
}

function buildNativeAchievementRarityCss(legacy?: NativeRarityClasses): string {
  const token = (key: keyof NativeRarityClasses) => `[class~="${legacy?.[key]}"]`;
  const pane = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`;
  const theme = (style: string) => `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="${style}"]`;
  const visible = token("ShowGlobalProgress");
  const section = legacy === undefined ? `[${badgeMarker}]` : token("GlobalProgressSection");
  const badge = legacy === undefined ? `${pane} ${rowSelector} ${section}`
    : `:is(${pane} ${visible}, ${pane}${visible}, ${visible} ${pane}) ${rowSelector} ${section}`;
  const icon = `${badge} > ${legacy === undefined ? `[${iconMarker}]` : token("GlobalProgressIcon")}`;
  const text = `${badge} ${legacy === undefined ? `[${textMarker}]` : token("GlobalProgressText")}`;
  const rare = `${badge}${legacy === undefined ? `[${badgeMarker}="rare"]` : token("Rare")}`;
  // Hide the entire section as soon as the toolbar turns stats off. Steam
  // can keep its own contents visible during the exit animation.
  const layout = legacy === undefined ? ""
    : "display: grid; grid-template-columns: var(--ac-rarity-icon-width, .95rem) minmax(0, 1fr);";

  return `
${pane}[data-ac-native-achievement-layout="expanded"] { --ac-rarity-width: 6.85rem; }
[${NATIVE_GLOBAL_STATS_DISABLED}] ${rowSelector} ${section} { display: none !important; }
${badge} {
  --ac-rarity-ink: var(--ac-rarity-accent);
  --ac-rarity-edge-color: color-mix(in srgb, var(--ac-rarity-accent) var(--ac-rarity-edge-strength, 52%), transparent);
  box-sizing: border-box;
  flex: 0 0 auto;
  inline-size: var(--ac-rarity-width, 6.35rem);
  min-block-size: 1.84rem;
  ${layout}
  align-items: center;
  gap: .37rem;
  padding: .18rem .52rem;
  border: 1px solid var(--ac-rarity-edge-color);
  border-radius: var(--ac-rarity-radius);
  background: var(--ac-rarity-reflection), var(--ac-rarity-surface);
  background-repeat: no-repeat;
  box-shadow: var(--ac-rarity-shadow, inset 0 1px #ffffff18, inset 0 -1px #0007);
  color: var(--ac-rarity-ink);
}
${badge.replaceAll(pane, theme("dreamcast"))},
${badge.replaceAll(pane, theme("genesis"))},
${badge.replaceAll(pane, theme("psp"))},
${badge.replaceAll(pane, theme("gamecube"))} {
  grid-template-columns: var(--ac-rarity-icon-width) max-content;
  justify-content: space-between;
  min-inline-size: max-content;
  gap: .22rem;
  padding-inline: .35rem;
}
${rare} {
  --ac-rarity-ink: var(--ac-rare-ink, #ffe2a5);
  --ac-rarity-edge-color: color-mix(in srgb, #f8c46a 70%, transparent);
  box-shadow: inset 0 1px #fff3cc34, inset 0 -1px #0008, 0 0 6px #ffc86c2e;
}
${legacy === undefined ? `${badge} > :last-child { margin-inline-start: auto; }` : ""}
${text} {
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
  inline-size: var(--ac-rarity-icon-width, .95rem);
  block-size: var(--ac-rarity-icon-height, .95rem);
}
${icon} > svg { display: none; }
${icon}::before {
  content: "";
  display: block;
  inline-size: 100%;
  block-size: 100%;
  background: var(--ac-rarity-glyph);
  mask: var(--ac-rarity-icon-mask, none) center / contain no-repeat;
  clip-path: var(--ac-rarity-facet, none);
  pointer-events: none;
}

${theme("steam")} {
  --ac-rarity-accent: #bddff1;
  --ac-rarity-edge-strength: 28%;
  --ac-rarity-radius: 6px;
  --ac-rarity-surface: #1b2b36;
  --ac-rarity-reflection: none;
  --ac-rarity-shadow: none;
  --ac-rarity-glyph: currentColor;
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
  --ac-rarity-accent: #dbf7ff;
  --ac-rare-ink: #ffdf91;
  --ac-rarity-shadow: inset 0 1px #fff4, inset 0 -1px #70dcff66;
  --ac-rarity-radius: 999px;
  --ac-rarity-surface: linear-gradient(147deg, #366187 4%, #0c2747 49%, #071933 52%, #183f69);
  --ac-rarity-reflection: radial-gradient(ellipse 142% 164% at 15% -63%, transparent 66%, #bedfff5e 68%, #a5c9e921 74%, transparent 77%);
}
${theme("ps4")} {
  --ac-rarity-accent: #d9f9ff;
  --ac-rarity-radius: 3px;
  --ac-rarity-surface: linear-gradient(155deg, #065dbc, #032d80 53%, #021b54);
  --ac-rarity-reflection: linear-gradient(124deg, #92ccff32 17%, transparent 18% 70%, #348eff29 71% 89%, transparent 90%);
}
${theme("ps5")} {
  --ac-rarity-accent: #f4f9ff;
  --ac-rarity-radius: 1rem;
  --ac-rarity-surface: linear-gradient(160deg, #354159, #151e32 52%, #0e1422);
  --ac-rarity-reflection: linear-gradient(112deg, #eef6ff36, transparent 45%);
}
${theme("n64")} {
  --ac-rarity-accent: #e0e1dc;
  --ac-rarity-radius: 4px;
  --ac-rarity-surface: linear-gradient(#34383b, #242729 68%, #212426);
  --ac-rarity-reflection: linear-gradient(#f6f7ed14, transparent 52%);
  --ac-rarity-icon-width: 1.2rem;
  --ac-rarity-glyph: linear-gradient(currentColor, currentColor);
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
${theme("wii")} {
  --ac-rarity-accent: #006891;
  --ac-rarity-radius: 2rem;
  --ac-rarity-surface: linear-gradient(#fff,#d5f4ff);
  --ac-rarity-reflection: linear-gradient(165deg,#fff8,transparent 58%);
  --ac-rarity-shadow: inset 0 -2px #acd4e1;
  --ac-rarity-glyph: currentColor;
  --ac-rarity-icon-width: 1.24rem;
  --ac-rarity-icon-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 20 24'%3E%3Cg transform='rotate(26 10 12)'%3E%3Crect x='5' y='1' width='10' height='22' rx='2.5' fill='none' stroke='black' stroke-width='2'/%3E%3Cpath d='M9 3h2v2h2v2h-2v2H9V7H7V5h2Z'/%3E%3Ccircle cx='10' cy='12' r='1.8'/%3E%3Ccircle cx='10' cy='17' r='1'/%3E%3Ccircle cx='10' cy='20' r='1'/%3E%3C/g%3E%3C/svg%3E");
  --ac-rare-ink: #79500a;
}
${rare.replaceAll(pane, theme("wii"))} {
  --ac-rarity-surface: linear-gradient(#fffaf0,#ffe7a7);
  --ac-rarity-edge-color: #c28a24;
  box-shadow: inset 0 -2px #f4d184;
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
  --ac-rarity-accent: #d1ff80;
  --ac-rare-ink: #ffda78;
  --ac-rarity-radius: 999px;
  --ac-rarity-surface: linear-gradient(#435350, #243332 48%, #162120 52%, #24322c);
  --ac-rarity-reflection: linear-gradient(175deg, #ffffff24, transparent 45%);
  --ac-rarity-icon-width: 1.28rem;
  --ac-rarity-glyph: currentColor;
  --ac-rarity-icon-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 28'%3E%3Cpath fill-rule='evenodd' d='M4 8Q6 1 12 2Q20 4 28 2Q34 1 36 8C43 29 37 31 30 21Q28 18 25 19H15Q12 18 10 21C3 31 -3 29 4 8ZM7 9a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M13 12h2v-2h2v2h2v2h-2v2h-2v-2h-2ZM21 14a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M29 6h2v2h-2ZM26 9h2v2h-2ZM32 9h2v2h-2ZM29 12h2v2h-2Z'/%3E%3C/svg%3E");
}
${theme("xbox-network")} {
  --ac-rarity-accent: #a4ffb4;
  --ac-rarity-radius: 5px;
  --ac-rarity-surface: linear-gradient(142deg, #174532, #07231b 47%, #092e24);
  --ac-rarity-reflection: linear-gradient(104deg, #71e89535 12%, transparent 56%);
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

export const NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS = buildNativeAchievementRarityCss();

export function readNativeAchievementRarityCss(): string {
  if (resolvedCss !== undefined) return resolvedCss;
  const runtime = globalThis as { DFL?: { findModule?: (match: (candidate: unknown) => boolean) => unknown } };
  const css = createNativeAchievementRarityCss(runtime.DFL?.findModule?.(isNativeRarityClasses));
  if (css !== "") resolvedCss = css;
  return resolvedCss ?? NATIVE_MODERN_ACHIEVEMENT_RARITY_CSS;
}

function readNativeRarityRowProps(element: Element) {
  for (const { memoizedProps } of nativeAncestors(element)) {
    const achievement = memoizedProps?.["achievement"] as { internal_key?: unknown } | undefined;
    if (memoizedProps != null && typeof achievement?.internal_key === "number"
      && Object.hasOwn(memoizedProps, "globalUnlockPercentage")) {
      return { key: achievement.internal_key, rate: memoizedProps["globalUnlockPercentage"] };
    }
  }
  return undefined;
}

function readModernNativeRarityBadge(row: HTMLElement) {
  const rowProps = readNativeRarityRowProps(row);
  if (rowProps === undefined) return undefined;
  for (const svg of row.querySelectorAll("svg")) {
    const icon = svg.parentElement;
    const badge = icon?.parentElement;
    if (icon === null || badge == null || badge.firstElementChild !== icon || badge.childElementCount !== 2 || icon.childElementCount !== 1) continue;
    const label = badge.lastElementChild;
    const text = label?.matches("span") ? label : label?.querySelector("span");
    if (text == null || !rarityText.test(text.textContent?.trim() ?? "")) continue;
    // The label mounts again when Steam first resolves rates, even if the row
    // itself has not committed new DOM props. Prefer the updated row it belongs to.
    const current = readNativeRarityRowProps(text);
    if (current !== undefined && current.key !== rowProps.key) continue;
    const { rate } = current ?? rowProps;
    if (typeof rate === "number" && Number.isFinite(rate) && rate >= 0 && rate <= 100) return { badge, icon, text, rare: rate < 10 };
  }
  return undefined;
}

/** Decorate only the live Steam percentage elements and leave their visibility and text intact. */
export function observeModernNativeAchievementRarity(pane: HTMLElement): () => void {
  type Badge = NonNullable<ReturnType<typeof readModernNativeRarityBadge>>;
  const decorated = new Map<HTMLElement, Badge>();
  const clear = (row: HTMLElement, { badge, icon, text }: Badge): void => {
    badge.removeAttribute(badgeMarker);
    icon.removeAttribute(iconMarker);
    text.removeAttribute(textMarker);
    decorated.delete(row);
  };
  const update = (changedRows?: ReadonlySet<HTMLElement>) => {
    const next = new Map<HTMLElement, Badge>();
    for (const row of changedRows ?? pane.querySelectorAll<HTMLElement>(rowSelector)) {
      if (!pane.contains(row) || !row.matches(rowSelector)) continue;
      const current = readModernNativeRarityBadge(row);
      if (current !== undefined) next.set(row, current);
    }
    for (const [row, previous] of decorated) {
      if (changedRows !== undefined && !changedRows.has(row)) continue;
      const current = next.get(row);
      if (current === undefined || previous.badge !== current.badge || previous.icon !== current.icon || previous.text !== current.text) {
        clear(row, previous);
      }
    }
    for (const [row, current] of next) {
      const previous = decorated.get(row);
      if (previous?.rare !== current.rare) current.badge.setAttribute(badgeMarker, current.rare ? "rare" : "");
      if (previous === undefined) {
        current.icon.setAttribute(iconMarker, "");
        current.text.setAttribute(textMarker, "");
      }
      decorated.set(row, current);
    }
  };
  const observation = observeChangedNativeAchievementRows(pane, {
    selector: rowSelector, rowAttributes: ["data-tableindex"], characterData: true,
  }, update);
  return () => {
    observation.stop();
    for (const [row, badge] of decorated) clear(row, badge);
  };
}
