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
  --ac-native-achievement-control-focus: #d8f595;
  --ac-native-achievement-control-fill: #34472e;
  --ac-row-radius: 12px;
  --ac-row-glass: #233529;
  --ac-row-surface:
    radial-gradient(ellipse 90% 130% at 89% 188%, #87aa397a 28%, #69833a35 64%, #9bcc5f80 65%, #d7eda65c 66%, transparent 72%),
    radial-gradient(ellipse 114% 255% at 117% 259%, transparent 72%, #a9bf802e 73%, #e4e9d96e 74%, #afcb8340 75%, transparent 80%),
    radial-gradient(ellipse 67% 71% at 91% -8%, #a8bd8453, transparent 76%),
    radial-gradient(ellipse 36% 58% at 5% 10%, #cfddbe46, transparent 80%),
    linear-gradient(180deg, #617452 0%, #394d3a 22%, #233529 59%, #364a2c 100%);
  --ac-row-edge:
    inset 0 0 0 1px #c9ec8cf2,
    inset 0 5px 10px -8px #f4f7ecea,
    inset 0 -7px 15px -11px #c9ff56cf;
  --ac-row-reflection:
    radial-gradient(ellipse 38% 13% at 33% 0%, #fffef0a6, #e4e9d958 45%, transparent 100%),
    radial-gradient(ellipse 32% 53% at 87% 122%, #b3ee534e, transparent 86%),
    radial-gradient(ellipse 65% 154% at 92% 199%, transparent 68%, #dbf79955 70%, transparent 74%);
}

${theme("n64")} {
  --ac-row-radius: 6px;
  --ac-row-glass: #282d3c;
  --ac-row-surface:
    linear-gradient(139deg, transparent 77%, #45659a37 77.15%, #3e50774a 87%, #70768d22 87.15%, transparent 96%),
    linear-gradient(179deg, #4d6084, #343d52 22%, #292d3b 65%, #232634);
  --ac-row-edge:
    inset 0 0 0 1px #78a5ef,
    inset 0 5px 0 -3px #a8c9ff,
    inset 0 -5px 0 -3px #253d72;
  --ac-row-reflection: linear-gradient(100deg, #a9cbff29, transparent 50%);
}
${theme("n64")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #292a33bd; }
${focusSelector(theme("n64"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 12px; bottom: 6px; width: 43px; height: 10px;
  background: linear-gradient(90deg, #da9d39, #f8d36e 63%, #b98636);
  clip-path: polygon(0 100%, 14% 14%, 28% 100%, 36% 100%, 50% 14%, 64% 100%, 72% 100%, 86% 14%, 100% 100%);
}
${theme("nes")} {
  --ac-row-radius: 3px;
  --ac-row-glass: #282729;
  --ac-row-surface: linear-gradient(180deg, #4a4647, #383436 21%, #29272a 82%, #211f21);
  --ac-row-edge:
    inset 0 0 0 1px #ff8e86,
    inset 0 5px 8px -7px #f7ded4,
    inset 0 -3px #1a1819a6;
  --ac-row-reflection:
    linear-gradient(102deg, #ecdfd715, transparent 48%),
    repeating-linear-gradient(90deg, #09080a44 0 2px, #dbcec019 2px 3px, transparent 3px 6px) right 6px top / 36px 28% no-repeat;
}
${theme("nes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #272628d6; }
${focusSelector(theme("nes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 12px; bottom: 7px; width: 7px; height: 4px; border-radius: 1px;
  background: #ff4245; box-shadow: 0 0 4px #ff424580;
}
${theme("snes")} {
  --ac-row-radius: 6px;
  --ac-row-glass: #32273f;
  --ac-row-surface: linear-gradient(180deg, #685782 0%, #4b3b62 19%, #33283f 79%, #372e46);
  --ac-row-edge:
    inset 0 0 0 1px #dbc6fc,
    inset 0 4px 8px -6px #f4e3ff,
    inset 0 -3px #241b37a6;
  --ac-row-reflection: linear-gradient(103deg, #e0cafa1c, transparent 58%);
}
${theme("snes")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #282430cf; }
${focusSelector(theme("snes"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 9px; bottom: 7px; width: 5px; height: 5px; border-radius: 50%;
  background: #ff6a70; box-shadow: 0 0 4px #ff51588a;
}
${theme("gba")} {
  --ac-row-radius: 9px;
  --ac-row-glass: #26394a;
  --ac-row-surface: linear-gradient(172deg, #56658d, #394a6c 24%, #263b4c 72%, #2d4a4b);
  --ac-row-edge: inset 0 0 0 1px #b4c7f5, inset 0 3px 7px -5px #f7effa;
  --ac-row-reflection:
    linear-gradient(112deg, #d2e0ff36, transparent 44%),
    linear-gradient(176deg, transparent 64%, #a5e1b724 100%);
}
${theme("gba")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #222f46bb; }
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
${theme("gamecube")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #2e2443ba; }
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
${theme("ps1")} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #252e32d6; }
${focusSelector(theme("ps1"))}::before {
  content: ""; position: absolute; z-index: -1; pointer-events: none;
  right: 9px; bottom: 7px; width: 20px; height: 4px; border-radius: 1px;
  background: repeating-linear-gradient(90deg, #a4d5c1 0 4px, transparent 4px 7px);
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
  --ac-native-achievement-control-focus: #d2e8ff;
  --ac-native-achievement-control-fill: #233b55;
  --ac-row-radius: 8px;
  --ac-row-glass: #111e30;
  --ac-row-soft: #c9d8e8;
  --ac-row-scrim: #07111e66;
  --ac-row-text-shadow: #07111ecc;
  --ac-row-surface:
    radial-gradient(ellipse 117% 148% at 12% 175%, transparent 83%, #6588ac12 85%, #809ebc44 88%, #d5e1ee68 89%, #6588ac33 91%, transparent 97%),
    radial-gradient(ellipse 99% 165% at 75% -85%, transparent 79%, #6d8aa733 84%, #d5e1ee3d 85%, #6588ac22 89%, transparent 96%),
    linear-gradient(180deg, #304660, #233b55 23%, #172b42 70%, #142438);
  --ac-row-edge:
    inset 0 0 0 1px #d2e8ff,
    inset 0 5px 10px -8px #f0f6ffcf;
  --ac-row-reflection:
    radial-gradient(ellipse 115% 131% at 28% 202%, transparent 89%, #a5c1dc38 93%, #d5e1ee55 94%, transparent 97%),
    radial-gradient(ellipse 51% 9% at 36% 0%, #f0f6ffad, transparent);
}
${xboxNetwork} {
  --ac-native-achievement-control-focus: #a0efab;
  --ac-native-achievement-control-fill: #23372a;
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
  --ac-native-achievement-control-focus: #d8ecff;
  --ac-native-achievement-control-fill: #273b5b;
  --ac-row-radius: 8px;
  --ac-row-glass: #171a24;
  --ac-row-surface:
    radial-gradient(ellipse 74% 106% at 88% 176%, #508cdf47, transparent 76%),
    radial-gradient(ellipse 59% 68% at 14% -46%, #e2edf858, transparent 94%),
    linear-gradient(178deg, #313743, #252a36 35%, #1b202b 72%, #151923);
  --ac-row-edge:
    inset 0 0 0 1px #d8ecff,
    inset 0 7px 12px -10px #f6f7fb,
    inset 0 -8px 15px -11px #70aefa;
  --ac-row-reflection:
    radial-gradient(ellipse 43% 14% at 22% 0%, #f6f7fbb3, #e2edf838 47%, transparent),
    radial-gradient(ellipse 42% 23% at 83% 108%, #aad9ff65, #5296e829 56%, transparent);
}
${ps5} ${row}:not([${NATIVE_CONSOLE_FOCUSED_ROW}]) { background-color: #1a1e279e; }
${ps4} {
  --ac-native-achievement-control-focus: #a8e1ff;
  --ac-native-achievement-control-fill: #174e97;
  --ac-row-radius: 5px;
  --ac-row-glass: #102954;
  --ac-row-soft: #d8ebff;
  --ac-row-scrim: #05173ab0;
  --ac-row-text-shadow: #05173ad9;
  --ac-row-surface:
    linear-gradient(128deg, transparent 59%, #4aa6ff20 59.15%, #2f85e966 74%, #92d3ff7d 74.2%, #104a9850 74.5%, transparent 89%),
    linear-gradient(153deg, transparent 62%, #1764c034 62.1%, #46a9ff40 82%, #46a9ff0e 82.3%),
    radial-gradient(ellipse at 83% -52%, #399bf47d, transparent 72%),
    linear-gradient(112deg, #123b78, #102954 49%, #155bac);
  --ac-row-edge:
    inset 0 0 0 1px #a8e1ff,
    inset 0 6px 10px -9px #e1f3ff;
  --ac-row-reflection:
    linear-gradient(129deg, transparent 61%, #9edbff35 61.2%, #46a9ff00 63.4%, transparent 67%),
    linear-gradient(113deg, transparent 72%, #46a9ff24 72.2%, #a4dbff32 78%, transparent 78.3%);
}
`;
