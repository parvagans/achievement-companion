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
  --ac-native-achievement-control-focus: #d4ff70;
  --ac-native-achievement-control-fill: #315710;
  --ac-row-radius: 9px;
  --ac-row-glass: #244c0a;
  --ac-row-surface:
    radial-gradient(ellipse 75% 180% at 108% 172%, #7cb51c 58%, #b6e451 59%, #f0ffbc 60%, #8abf28 61%, transparent 64%),
    radial-gradient(ellipse 90% 210% at 104% 208%, transparent 69%, #cdff6966 70%, transparent 72%),
    linear-gradient(180deg, #54871c, #345e0d 47%, #244909 51%, #365e10);
  --ac-row-edge: inset 0 0 0 2px #d4ff76, inset 0 4px 8px -4px #fff, inset 0 -4px 8px -4px #b2fc31;
  --ac-row-reflection: radial-gradient(ellipse 53% 18% at 28% 0%, #fff9, transparent);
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
  --ac-row-radius: 3px;
  --ac-row-glass: #282729;
  --ac-row-surface: linear-gradient(180deg, #8f3433, #652227 21%, #42171b 82%, #341619);
  --ac-row-edge:
    inset 0 0 0 2px #fff1d9, inset 6px 0 #ff4338,
    inset 0 5px 8px -7px #f7ded4,
    inset 0 -3px #1a1819a6;
  --ac-row-reflection:
    linear-gradient(102deg, #ecdfd715, transparent 48%),
    repeating-linear-gradient(90deg, #09080a44 0 2px, #dbcec019 2px 3px, transparent 3px 6px) right 6px top / 36px 28% no-repeat;
}
${theme("nes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1c1d20c9; }
${focusSelector(theme("nes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 12px; bottom: 7px; width: 5px; height: 5px; border-radius: 50%;
  background: #ff4245; box-shadow: -8px 0 #ff4245, 0 0 4px #ff424580;
}
${theme("snes")} {
  --ac-row-radius: 6px;
  --ac-row-glass: #32273f;
  --ac-row-surface: linear-gradient(180deg, #7056ac 0%, #523d91 19%, #332864 79%, #473578);
  --ac-row-edge:
    inset 0 0 0 2px #fff3bd,
    inset 0 4px 8px -6px #f4e3ff,
    inset 0 -3px #241b37a6;
  --ac-row-reflection: linear-gradient(103deg, #e0cafa1c, transparent 58%);
}
${theme("snes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #201e35cc; }
${focusSelector(theme("snes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 9px; bottom: 7px; width: 5px; height: 5px; border-radius: 50%;
  background: #ff676d; box-shadow: -8px 0 #ffda57, -16px 0 #57dda6, -24px 0 #76acff;
}
${theme("gb")} {
  --ac-row-radius: .25rem .25rem .85rem .25rem;
  --ac-row-glass: #283120;
  --ac-row-surface: linear-gradient(110deg, #505d32, #333e28 65%, #3c4929);
  --ac-row-edge: inset 0 0 0 2px #deef95, inset 0 4px 3px -3px #fff;
  --ac-row-reflection: repeating-linear-gradient(#dfee8c08 0 1px, transparent 1px 3px);
}
${theme("gb")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #25252dda; }
${theme("dreamcast")} {
  --ac-row-radius: .55rem;
  --ac-row-glass: #193755;
  --ac-row-surface: linear-gradient(115deg, #245583, #183d63 65%, #214969);
  --ac-row-edge: inset 0 0 0 2px #ffc18a, inset 5px 0 #ff6d28;
  --ac-row-reflection: radial-gradient(ellipse at 90% 135%, #7fd9ff38, transparent 56%);
}
${theme("dreamcast")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #122840ca; }
${theme("genesis")} {
  --ac-row-radius: .32rem;
  --ac-row-glass: #32252d;
  --ac-row-surface: linear-gradient(108deg, #6b2537, #39252e 42%, #26232b 83%, #4a2934);
  --ac-row-edge: inset 0 0 0 2px #ffd68a, inset 5px 0 #f54755;
  --ac-row-reflection: linear-gradient(126deg, transparent 73%, #ffb79b14 73% 77%, transparent 77% 79%, #ffb79b14 79% 81%, transparent 81%);
}
${theme("genesis")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1b1b22c7; }
${theme("nds")} {
  --ac-row-radius: .35rem;
  --ac-row-glass: #163c55;
  --ac-row-surface: linear-gradient(175deg, #235a7b, #1a405f 68%, #12334c);
  --ac-row-edge: inset 0 0 0 2px #81ebff, inset 0 5px 6px -4px #bdefff;
  --ac-row-reflection: linear-gradient(150deg, #e0f9ff1a, transparent 56%);
}
${theme("nds")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #172534c7; }
${theme("psp")} {
  --ac-row-radius: .55rem;
  --ac-row-glass: #163359;
  --ac-row-surface: linear-gradient(177deg, #245685, #163961 55%, #112947);
  --ac-row-edge: inset 0 0 0 2px #cceeff, inset 0 6px 9px -6px #ffffffcc, inset 0 -7px 10px -8px #48baff;
  --ac-row-reflection: radial-gradient(ellipse 80% 138% at 66% -78%, #c7efff38, #ffffff0f 99%, transparent);
}
${theme("psp")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #0e1b30b8; }
${theme("gbc")} {
  --ac-row-radius: .45rem .45rem 1rem .45rem;
  --ac-row-glass: #322550;
  --ac-row-surface: linear-gradient(112deg, #5d428f, #36295b 60%, #284360);
  --ac-row-edge: inset 0 0 0 2px #8cf6e1, inset 0 4px 5px -3px #fff;
  --ac-row-reflection: linear-gradient(145deg, #cfafff26, transparent 48%);
}
${theme("gbc")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #211a37bd; }
${theme("gba")} {
  --ac-row-radius: 9px;
  --ac-row-glass: #26394a;
  --ac-row-surface: linear-gradient(172deg, #56658d, #394a6c 24%, #263b4c 72%, #2d4a4b);
  --ac-row-edge: inset 0 0 0 1px #b4c7f5, inset 0 3px 7px -5px #f7effa;
  --ac-row-reflection:
    linear-gradient(112deg, #d2e0ff36, transparent 44%),
    linear-gradient(176deg, transparent 64%, #a5e1b724 100%);
}
${theme("gba")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #191b3bc4; }
${theme("wii")} {
  --ac-row-radius: 1rem;
  --ac-row-glass: #e7faff;
  --ac-row-surface: linear-gradient(177deg,#fff,#e2f9ff 60%,#c2edfa);
  --ac-row-edge: inset 0 0 0 3px #009acf, inset 0 0 0 5px #fff;
  --ac-row-reflection: linear-gradient(175deg,#fff7 40%,transparent 41%);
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
  --ac-row-radius: 6px;
  --ac-row-glass: #392b52;
  --ac-row-surface: linear-gradient(155deg, #655589, #4a3b6b 34%, #372b53 77%, #48375e);
  --ac-row-edge: inset 0 0 0 1px #d4bcfa, inset 0 4px 8px -6px #ffeaff;
  --ac-row-reflection:
    radial-gradient(ellipse 56% 326% at 94% -128%, transparent 61%, #e6cdfc47 62% 65%, transparent 66%),
    linear-gradient(143deg, transparent 66%, #bd9cf826 67%, transparent 98%);
}
${theme("gamecube")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #181435b8; }
${theme("ps1")} {
  --ac-row-radius: 6px;
  --ac-row-glass: #283b3c;
  --ac-row-surface: linear-gradient(180deg, #5a7774, #405956 19%, #293e3d 88%);
  --ac-row-edge:
    inset 0 0 0 1px #bcded5,
    inset 0 5px 8px -7px #e1fbf2,
    inset 0 -3px #162b2a94;
  --ac-row-reflection: linear-gradient(106deg, #ddfff018, transparent 55%);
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
${steam} [data-ac-console-toolbar] > :first-child { flex-basis: 100%; }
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
