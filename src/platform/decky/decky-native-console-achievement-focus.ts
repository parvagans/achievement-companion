import { achievementFocus } from "./decky-native-rail-themes";
import { NATIVE_CONSOLE_ACHIEVEMENT_PAGE, type ConsoleAchievementStyle } from "./decky-native-console-achievement-backdrop";
import { NATIVE_CONSOLE_FOCUSED_ROW } from "./decky-native-console-achievement-markers";
import { PS2_CRYSTAL_ART } from "./decky-native-ps2-crystals";

const theme = (style: ConsoleAchievementStyle) => `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}="${style}"]`;
const row = ":is([data-tableindex][tabindex], [data-ac-xenia-blade-row])";
const page = `[${NATIVE_CONSOLE_ACHIEVEMENT_PAGE}]`;
const focusSelector = (scope: string) => `${scope} [${NATIVE_CONSOLE_FOCUSED_ROW}]`;
const focused = focusSelector(page);
const blades = theme("blades");
const nativeTableRow = "[data-tableindex][tabindex]";
const ps3 = theme("ps3");
const ps4 = theme("ps4");
const ps5 = theme("ps5");
const xboxNetwork = theme("xbox-network");
const gog = theme("gog");
const steam = theme("steam");
const playStationGlass = `:is(${ps3}, ${ps4})`;
const themedControls = `:is(${ps3}, ${ps4}, ${ps5}, ${xboxNetwork}, ${blades}, ${gog}, ${steam})`;
const filterPanel = `${themedControls} [data-ac-console-toolbar]`;
const themedSearch = `${themedControls} input[type="text"]`;
const softText = ':is([style*="--text-color: var(--color-text-body-subtitle)"], [style*="--text-color: var(--color-text-body-description)"])';

export const NATIVE_CONSOLE_ACHIEVEMENT_FOCUS_CSS = `
${page} ${row} {
  border-radius: var(--ac-row-radius);
  scroll-margin-block: .375rem;
}
${page} ${nativeTableRow} { min-block-size: 4.5rem; }
${page}[data-ac-native-achievement-layout="expanded"] ${nativeTableRow} { min-block-size: 5rem; }
${playStationGlass} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { box-shadow: inset 0 -1px #ffffff10; }
${playStationGlass} ${row} ${softText} {
  color: var(--ac-row-soft); text-shadow: 0 1px 3px var(--ac-row-text-shadow); overflow-wrap: anywhere;
}
/* Current table rows are static. Legacy Blades rows can already be absolute. */
${page} :where([data-tableindex][tabindex]) {
  position: relative;
}
${focused} {
  isolation: isolate;
  /* Virtual rows meet edge to edge. Paint the focused row's bottom edge and
     shadow above the next row without shifting either row. */
  z-index: 1;
  outline: none;
  background: var(--ac-row-surface) var(--ac-row-glass);
  box-shadow: var(--ac-row-edge);
}
${focused}::after {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  border-radius: inherit;
  background-image: var(--ac-row-reflection);
}
${focusSelector(playStationGlass)}::after {
  background-image: linear-gradient(var(--ac-row-scrim), var(--ac-row-scrim)), var(--ac-row-reflection);
}

${blades} {
  ${achievementFocus.blades}
}

${theme("n64")} {
  ${achievementFocus.n64}
}
${theme("n64")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #292a33bd; }
${focusSelector(theme("n64"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 14px; bottom: 5px; width: 36px; height: 8px;
  background: linear-gradient(90deg, #da9d39, #f8d36e 63%, #b98636);
  clip-path: polygon(0 100%, 14% 14%, 28% 100%, 36% 100%, 50% 14%, 64% 100%, 72% 100%, 86% 14%, 100% 100%);
}
${theme("nes")} {
  ${achievementFocus.nes}
}
${theme("nes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1c1d20c9; }
${focusSelector(theme("nes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 12px; bottom: 7px; width: 5px; height: 5px; border-radius: 50%;
  background: #ff4245; box-shadow: -8px 0 #ff4245, 0 0 4px #ff424580;
}
${theme("snes")} {
  ${achievementFocus.snes}
}
${theme("snes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #201e35cc; }
${focusSelector(theme("snes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 9px; bottom: 7px; width: 5px; height: 5px; border-radius: 50%;
  background: #ff676d; box-shadow: -8px 0 #ffda57, -16px 0 #57dda6, -24px 0 #76acff;
}
${theme("gb")} {
  ${achievementFocus.gb}
}
${theme("gb")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #25252dda; }
${theme("dreamcast")} {
  ${achievementFocus.dreamcast}
}
${theme("dreamcast")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #122840ca; }
${theme("genesis")} {
  ${achievementFocus.genesis}
}
${theme("genesis")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1b1b22c7; }
${theme("nds")} {
  ${achievementFocus.nds}
}
${theme("nds")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #172534c7; }
${theme("psp")} {
  ${achievementFocus.psp}
}
${theme("psp")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #0e1b30b8; }
${theme("gbc")} {
  ${achievementFocus.gbc}
}
${theme("gbc")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #211a37bd; }
${theme("gba")} {
  ${achievementFocus.gba}
}
${theme("gba")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #191b3bc4; }
${theme("wii")} {
  ${achievementFocus.wii}
}
${theme("wii")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) {
  background: linear-gradient(#fff,#f2f7f8);
  box-shadow: inset 0 0 0 1px #b1c6cd, inset 0 -3px #deeaed;
}
${theme("wii")} ${row}, ${theme("wii")} ${row} [style*="--text-color:"] {
  color: #203d4d;
  text-shadow: none;
}
${theme("wii")} ${row} ${softText} { color: #425f70; }
html ${theme("wii")} ${nativeTableRow} { border-bottom-color: transparent; }
html ${focusSelector(theme("wii"))} {
  border-bottom-color: #009acf;
  box-shadow: var(--ac-row-edge);
}
/* Steam also paints a white outline on this pseudo-element. Keep the gloss inside the cyan rim. */
html ${focusSelector(theme("wii"))}::after {
  inset: 5px;
  outline: none !important;
  border-radius: calc(var(--ac-row-radius) - 5px);
}
html ${focusSelector(theme("wii"))}::before {
  content: "";
  position: absolute;
  bottom: .6rem;
  right: 4.65rem;
  width: .42rem;
  height: .22rem;
  border-radius: 1px;
  background: #00ace8;
  box-shadow: .6rem 0 #83cde2, 1.2rem 0 #83cde2, 1.8rem 0 #83cde2;
  pointer-events: none;
}
${theme("gamecube")} {
  ${achievementFocus.gamecube}
}
${theme("gamecube")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #181435b8; }
${theme("ps1")} {
  ${achievementFocus.ps1}
}
${theme("ps1")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #0c1948b8; }
${focusSelector(theme("ps1"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 9px; bottom: 7px; width: 25px; height: 3px; border-radius: 1px;
  background: linear-gradient(90deg, #ff6868 0 19%, transparent 19% 27%, #ffdc53 27% 46%, transparent 46% 54%, #53e2b3 54% 73%, transparent 73% 81%, #72bdff 81%);
}
${theme("ps2")} {
  ${achievementFocus.ps2}
}
${theme("ps2")} ${row} {
  background-color: #12162c8c;
}
${focusSelector(theme("ps2"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none; inset: 1px; border-radius: inherit;
  background: ${PS2_CRYSTAL_ART} right 17% bottom -8px / min(34%, 245px) auto no-repeat;
  mask-image: linear-gradient(180deg, transparent 10%, #0001 36%, #0002 56%, #000c 85%, #000 100%);
}
${ps3} {
  ${achievementFocus.ps3}
}
${xboxNetwork} {
  --ac-native-achievement-control-focus: #b3ffbe;
  --ac-native-achievement-control-fill: #095230;
}
/* Style Steam's existing groups without replacing its navigation or search handlers. */
${steam} [data-ac-friend-banner],
${filterPanel} {
  box-sizing: border-box;
  flex-wrap: wrap;
  gap: .44rem .75rem;
  padding: .36rem .5rem;
  border: 1px solid color-mix(in srgb, var(--ac-native-achievement-control-focus) 38%, transparent);
  border-radius: var(--ac-row-radius);
  background: linear-gradient(112deg, color-mix(in srgb, var(--ac-native-achievement-control-fill) 78%, #111722),
    color-mix(in srgb, var(--ac-row-glass) 58%, #0c111a));
  box-shadow: inset 0 1px #ffffff18, 0 1px 3px #0006;
  color: #f5f9ff;
}
${steam} [data-ac-friend-banner] {
  padding: .38rem .5rem !important;
}
${filterPanel} > * {
  min-inline-size: 0;
  max-inline-size: 100%;
  flex-wrap: wrap;
  gap: .34rem;
}
${filterPanel} > :first-child {
  flex: 1 1 27rem;
  padding-inline-start: 0;
  gap: .22rem .72rem;
}
/* Steam renders search separately. Keep it beside the dropdowns below the switches. */
${steam} [data-ac-console-toolbar] > :first-child,
${xboxNetwork} [data-ac-console-toolbar] > :first-child { flex-basis: 100%; }
${xboxNetwork} [data-ac-console-toolbar] > [style*="--min-width: 15%"]:not(:first-child) {
  flex: 1 1 9rem;
  min-inline-size: 0;
}
${filterPanel} [role="combobox"]:not(.gpfocus, :focus-visible, [aria-expanded="true"]) {
  border-radius: var(--ac-row-radius);
  background-color: #0002;
}
${themedControls} [role="combobox"][tabindex]:is(.gpfocus, :focus-visible, [aria-expanded="true"]),
${themedSearch}:is(.gpfocus, :focus) {
  outline: 1px solid var(--ac-native-achievement-control-focus);
  outline-offset: -2px;
  background-color: var(--ac-native-achievement-control-fill);
}
${themedControls} :is([role="switch"], [role="checkbox"])[aria-checked]:is(.gpfocus, :focus-visible) {
  outline: 1px solid var(--ac-native-achievement-control-focus);
  outline-offset: 2px;
}

${ps5} {
  ${achievementFocus.ps5}
}
${ps5} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1a1e279e; }
${ps4} {
  ${achievementFocus.ps4}
}
`;
