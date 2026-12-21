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
  --ac-row-radius: 6px;
  --ac-row-glass: #282d3c;
  --ac-row-surface:
    linear-gradient(139deg, transparent 77%, #45659a37 77.15%, #3e50774a 87%, #70768d22 87.15%, transparent 96%),
    linear-gradient(179deg, #436ca3, #314d77 22%, #273b58 65%, #1e2f49);
  --ac-row-edge:
    inset 0 0 0 2px #a9d4ff,
    inset 0 5px 6px -4px #effaff,
    inset 0 -6px 7px -5px #509fff;
  --ac-row-reflection: linear-gradient(100deg, #a9cbff29, transparent 50%);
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
  --ac-row-radius: 8px;
  --ac-row-glass: #10132c;
  --ac-row-surface:
    radial-gradient(ellipse at 74% 137%, #424ded70, transparent 57%),
    radial-gradient(ellipse at 72% -26%, #7863bf30, transparent 58%),
    linear-gradient(#17172d, #090a17 65%, #181949);
  --ac-row-edge:
    inset 0 0 0 1px #8fbbff,
    inset 0 5px 9px -8px #dcefff,
    inset 0 -6px 12px -8px #76daff;
  --ac-row-reflection:
    radial-gradient(circle at 62% 83%, #e5edff 0 1px, #76daff 2px, #284fff75 4px, transparent 11px),
    radial-gradient(circle at 69% 29%, #e5edff 0 1px, #76daff 2px, #284fff59 5px, transparent 12px),
    radial-gradient(circle at 75% 73%, #76daffa9, #284fff45 4px, transparent 8px);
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
  --ac-native-achievement-control-focus: #edfcff;
  --ac-native-achievement-control-fill: #154674;
  --ac-row-radius: 6px;
  --ac-row-glass: #111e30;
  --ac-row-soft: #c9d8e8;
  --ac-row-scrim: #07111e66;
  --ac-row-text-shadow: #07111ecc;
  --ac-row-surface:
    radial-gradient(ellipse 117% 148% at 12% 175%, transparent 83%, #6588ac12 85%, #809ebc44 88%, #bcedff91 89%, #6588ac33 91%, transparent 97%),
    radial-gradient(ellipse 99% 165% at 75% -85%, transparent 79%, #6d8aa733 84%, #d5e1ee3d 85%, #6588ac22 89%, transparent 96%),
    linear-gradient(180deg, #397fb2, #185382 23%, #0c345f 70%, #112c52);
  --ac-row-edge:
    inset 0 0 0 1px #edfcff,
    inset 0 2px 6px -2px #c5f8ff, inset 0 -2px 6px -2px #76dfff;
  --ac-row-reflection:
    radial-gradient(ellipse 115% 131% at 28% 202%, transparent 89%, #a5c1dc38 93%, #d5e1ee55 94%, transparent 97%),
    radial-gradient(ellipse 51% 9% at 36% 0%, #f0f6ffad, transparent);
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
  --ac-native-achievement-control-focus: #ffffff;
  --ac-native-achievement-control-fill: #204781;
  --ac-row-radius: 8px;
  --ac-row-glass: #171a24;
  --ac-row-surface:
    radial-gradient(ellipse 74% 106% at 88% 176%, #398bff75, transparent 76%),
    radial-gradient(ellipse 59% 68% at 14% -46%, #e2edf858, transparent 94%),
    linear-gradient(178deg, #434d60, #293346 35%, #182236 72%, #10182b);
  --ac-row-edge:
    inset 0 0 0 2px #ffffff,
    inset 0 7px 12px -10px #f6f7fb,
    inset 0 -8px 15px -11px #70caff;
  --ac-row-reflection:
    radial-gradient(ellipse 43% 14% at 22% 0%, #f6f7fbb3, #e2edf838 47%, transparent),
    radial-gradient(ellipse 42% 23% at 83% 108%, #aad9ff65, #5296e829 56%, transparent);
}
${ps5} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1a1e279e; }
${ps4} {
  --ac-native-achievement-control-focus: #f0fbff;
  --ac-native-achievement-control-fill: #0056b9;
  --ac-row-radius: 3px;
  --ac-row-glass: #102954;
  --ac-row-soft: #d8ebff;
  --ac-row-scrim: #05173ab0;
  --ac-row-text-shadow: #05173ad9;
  --ac-row-surface:
    linear-gradient(128deg, transparent 59%, #4aa6ff20 59.15%, #2f85e966 74%, #92d3ff7d 74.2%, #104a9850 74.5%, transparent 89%),
    linear-gradient(153deg, transparent 62%, #1764c034 62.1%, #46a9ff40 82%, #46a9ff0e 82.3%),
    radial-gradient(ellipse at 83% -52%, #399bf47d, transparent 72%),
    linear-gradient(112deg, #0156b6, #063788 49%, #006acc);
  --ac-row-edge:
    inset 0 0 0 2px #f0fbff, inset 0 0 10px #50ceff77,
    inset 0 6px 10px -9px #e1f3ff;
  --ac-row-reflection:
    linear-gradient(129deg, transparent 61%, #9edbff35 61.2%, #46a9ff00 63.4%, transparent 67%),
    linear-gradient(113deg, transparent 72%, #46a9ff24 72.2%, #a4dbff32 78%, transparent 78.3%);
}
`;
