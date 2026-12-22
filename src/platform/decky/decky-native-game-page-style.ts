import { achievementFocus, achievementMeter } from "./decky-native-rail-themes";
import { PS2_CRYSTAL_ART } from "./decky-native-ps2-crystals";
import { ps2Towers, ps3Wave, ps4Wave, ps5Lights } from "./decky-playstation-backdrops";

type PlayStation = "ps3" | "ps4" | "ps5";

export function resolveGamePageStyle(system: string | undefined, retro?: "n64" | "ps2", linkedPlatform?: PlayStation) {
  if (system === "rpcs3" || system === "psn:PS3") return "ps3";
  if (system === "shadps4" || system === "psn:PS4") return "ps4";
  if (system === "psn:PS5") return "ps5";
  if (system === "psn:shared") return linkedPlatform;
  if (system === "retroachievements:21") return "ps2";
  if (system === "retroachievements:2") return "n64";
  return system === undefined ? retro : undefined;
}

// Keep Steam's tab strip, media, native layout and focus targets intact.
const root = '[data-ac-game-page-style="n64"]';
const n64GamePageCss = `
${root} {
  --ac-shell: linear-gradient(147deg,#43464b 0%,#303237 44%,#232529 100%);
  --ac-stripe: linear-gradient(90deg,#4076d6 25%,#22ad55 25% 50%,#f3c53a 50% 75%,#db4136 75%);
}
${root} :is([data-achievement-companion-ra-activity], .ac-native-up-next,
  [data-ac-game-page-rail], [data-achievement-companion-native-community], .ac-info-panel) {
  background: var(--ac-stripe) no-repeat right 16px top 0 / 64px 3px, #14161c45 !important;
  border-radius: 15px 15px 6px 6px;
  box-shadow: inset 0 1px #ffffff26 !important;
  outline: 1px solid #83889088;
  outline-offset: -1px;
  color: #f5f6fa;
}
${root} :is([data-achievement-companion-ra-activity], [data-ac-game-page-rail], .ac-native-up-next) {
  padding-block: 12px;
}
${root} [data-ac-game-page-rail] h2 { padding-inline: 10px; box-sizing: border-box; }
${root} [data-achievement-companion-native-community] {
  padding-inline: 12px;
  box-sizing: border-box;
}
${root} :is(.ac-native-up-next,[data-achievement-companion-ra-activity]) {
  margin-block-start: calc(16px + var(--ac-tabs-overlap, 0px));
}
${root} [data-ac-game-page-rail] { margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)); }
${root} .ac-game-info { padding-top: calc(8px + var(--ac-tabs-overlap, 0px)); }
${root} [data-achievement-companion-native-community] {
  margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)) !important;
}
${root} [role="tabpanel"] {
  /* Paint the viewport behind short panels and keep it fixed as rows scroll. */
  background: var(--ac-shell) no-repeat 0 0 / 100% 100% scroll !important;
  scroll-padding-block-start: var(--ac-tabs-clearance, 0px);
}
${root} .ac-native-up-next__copy {
  text-align: start;
}
${root} .ac-native-up-next { padding-inline: 12px; box-sizing: border-box; }
${root} .ac-native-up-next__item, ${root} .ac-info-facts > div {
  background: #191b2099;
  box-shadow: inset 0 1px 3px #0007, 0 1px #ffffff25;
  border-radius: 5px;
}
${root} .ac-info-facts > div { padding: 6px 8px; min-width: 0; }
${root} .ac-native-up-next__bar { background: #121316; box-shadow: 0 1px #fff3; }
${root} .ac-native-up-next__bar-fill {
  background: repeating-linear-gradient(90deg, transparent 0 22px, #13250d66 22px 23px),
    linear-gradient(#b3fa85,#6bc54b) !important;
}
${root} :is(.ac-info-panel,.ac-native-up-next) h2 { color: #fafafa; text-shadow: 0 2px #111; }
${root} :is(.ac-info-panel dt,.ac-info-credit,.ac-native-up-next__meta) { color: #c4cfdf; }
${root} :is([data-achievement-companion-ra-activity], .ac-native-up-next, [data-ac-game-page-rail],
  [data-achievement-companion-native-community], .ac-game-info) .gpfocus {
  outline: 2px solid #a6cbff !important;
  outline-offset: -2px;
  box-shadow: inset 0 0 12px #579af455 !important;
}
`;

const playStationThemes = {
  ps2: {
    backdrop: ps2Towers, base: "#020411", radius: "5px",
    glass: "linear-gradient(90deg, transparent, #9fb8ff86 43%, #5085f875 86%, transparent) top / 100% 1px no-repeat, radial-gradient(ellipse at 63% 130%, #314fe448, transparent 66%), linear-gradient(167deg, #111537b8, #060820ad)",
    edge: "inset 0 0 0 1px #8ca2fc55, inset 0 1px #bfdeff52, 0 4px 12px #01021950",
    tint: "#04051cf7, #111545d9 32%", label: "#bfceff", focus: "#e1fbff",
    bar: "linear-gradient(90deg, #5545ed, #337dff 55%, #66e4ff 95%, #d7fdff)",
  },
  ps3: {
    backdrop: ps3Wave, base: "#030c20", radius: "9px",
    glass: "linear-gradient(175deg, #4078a94a, #102b5070 26%, #07193390), #04112577",
    edge: "inset 0 1px #e4faff80, inset 0 0 0 1px #9dd5ff52, 0 3px 8px #01081733",
    tint: "#04142cf7, #0b2746db 32%", label: "#bbdef9", focus: "#e6fbff",
    bar: "linear-gradient(#ebfcff, #76d8ff 38%, #2696e2 65%, #87deff)",
  },
  ps4: {
    backdrop: ps4Wave, base: "#00237a", radius: "3px",
    glass: "linear-gradient(115deg, #004399a8, #001c60a8 72%), #00103855",
    edge: "inset 0 2px #56cfffad, inset 0 0 0 1px #7cbfff55, 0 4px 10px #00133e38",
    tint: "#001548ff, #002c79de 32%", label: "#a7eaff", focus: "#fff",
    bar: "linear-gradient(90deg, #32baff, #9cfaff)",
  },
  ps5: {
    backdrop: ps5Lights, base: "#05070d", radius: "14px",
    glass: "linear-gradient(135deg, #ffffff12, #829bc308 70%), #0c111db0",
    edge: "inset 0 1px #ffffff42, inset 0 0 0 1px #cbd9ff24, 0 5px 14px #0003",
    tint: "#070a10fa, #0d1421cc 32%", label: "#d0d5e0", focus: "#f6f8ff",
    bar: "linear-gradient(90deg, #a5bedd, #fff)",
  },
};

function playStationGamePageCss(platform: keyof typeof playStationThemes) {
  const scope = '[data-ac-game-page-style="' + platform + '"]';
  const theme = playStationThemes[platform];
  return `
${scope} [role="tabpanel"] {
  --ac-ps-glass: ${theme.glass};
  background-color: ${theme.base} !important;
  background-image: ${theme.backdrop} !important;
  background-size: 100% 100% !important;
  background-repeat: no-repeat !important;
  background-attachment: scroll !important;
  scroll-padding-block-start: var(--ac-tabs-clearance, 0px);
}
${scope} :is([data-ac-native-local-activity], [data-achievement-companion-ra-activity], [data-ac-game-page-rail], [data-achievement-companion-native-community], .ac-info-panel, .ac-native-up-next) {
  color: #f3faff;
  border-radius: ${theme.radius};
  background: var(--ac-ps-glass) !important;
  box-shadow: ${theme.edge} !important;
  box-sizing: border-box;
}
${scope} :is([data-ac-native-local-activity], [data-achievement-companion-ra-activity], [data-ac-game-page-rail], .ac-native-up-next) {
  margin-block-start: calc(12px + var(--ac-tabs-overlap, 0px));
  padding-block: 12px;
}
${scope} [data-ac-game-page-rail] h2 { padding-inline: 12px; box-sizing: border-box; }
${scope} .ac-game-info { padding-top: calc(10px + var(--ac-tabs-overlap, 0px)); }
${scope} .ac-info-hero:after {
  background: linear-gradient(90deg, ${theme.tint}, transparent 90%),
    linear-gradient(0deg,#020d22ab,transparent 65%);
}
${scope} :is(.ac-info-panel, [data-ac-game-page-rail], [data-ac-native-local-activity], [data-achievement-companion-ra-activity]) h2 {
  text-shadow: 0 1px 3px #00102c, 0 0 10px #94dfff44;
  color: #fff;
}
${scope} :is(.ac-info-panel dt, .ac-info-credit) { color: ${theme.label}; }
${scope} .ac-info-facts > div { border-color: #a7d6ff40; }
${scope} .ac-native-up-next__bar-fill {
  background: ${theme.bar} !important;
}
${scope} :is([data-ac-native-local-activity], [data-achievement-companion-ra-activity], [data-ac-game-page-rail], [data-achievement-companion-native-community], .ac-game-info, .ac-native-up-next) .gpfocus {
  outline: 2px solid ${theme.focus} !important;
  outline-offset: -2px;
  box-shadow: inset 0 0 14px #72ccff66, 0 0 6px #75caff66 !important;
}
`;
}

const ps2 = '[data-ac-game-page-style="ps2"]';
const ps2RetroPanels = `
${ps2} [data-achievement-companion-native-community] {
  margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)) !important;
  padding-inline: 12px;
}
${ps2} .ac-native-up-next { padding-inline: 12px; }
${ps2} .ac-native-up-next__copy { text-align: start; }
${ps2} .ac-native-up-next__grid .ac-native-up-next__item.Panel {
  background: linear-gradient(150deg, #243e8877, #060822bc);
  border-color: #8391ca70;
}
${ps2} .ac-native-up-next__grid .ac-native-up-next__item.Panel.gpfocus {
  background: linear-gradient(120deg, #1c3075, #122454 66%, #2357a0);
}
${ps2} .ac-native-up-next__meta { color: #bfceff; }
`;

// Keep Steam's fractional columns, achievement counts and carousel sizing intact.
// Current clients render the meter as a grid, older clients expose a progressbar.
function yourStuffCss(platform: keyof typeof achievementMeter) {
  const rail = '[data-ac-game-page-style="' + platform + '"] [data-ac-game-page-rail]';
  const meter = rail + ' :is([role="progressbar"], [style*="--grid-columns:"][style*="--height:"])';
  const card = rail + ' [role="listitem"] > [role="button"]';
  const tile = card + ".gpfocus";
  const radius = { n64: ".13em", ps2: ".06em", ps3: ".2em", ps4: ".06em", ps5: "1em" };
  return `
${rail} {
  ${achievementMeter[platform]}
  ${achievementFocus[platform]}
}
/* Steam paints separate gray layers behind the carousel and its summary. */
${rail} > .Panel {
  background: linear-gradient(110deg, color-mix(in srgb, var(--ac-row-glass) 65%, transparent), transparent) !important;
}
${rail} > .Panel > div:not(.Panel) {
  background-color: transparent !important;
}
${card}:not(.gpfocus) {
  border-radius: var(--ac-row-radius) !important;
  background: linear-gradient(#ffffff0c, transparent 70%), var(--ac-row-glass) !important;
  box-shadow: inset 0 0 0 1px #bddfff38 !important;
  color: #f3f7ff;
}
${meter} {
  background: var(--ac-hero-track) !important;
  border-radius: ${radius[platform]} !important;
  box-shadow: inset 0 1px 3px #030615ae, 0 1px #cfddff66;
  overflow: hidden;
  position: relative;
}
${meter} > div:first-child {
  background: var(--ac-hero-fill) !important;
  box-shadow: var(--ac-hero-fill-highlight);
}
${tile} {
  position: relative;
  isolation: isolate;
  border-radius: var(--ac-row-radius) !important;
  background: var(--ac-row-surface) var(--ac-row-glass) !important;
  outline: none !important;
  box-shadow: var(--ac-row-edge) !important;
  color: #fff;
}
${tile}::after {
  content: ""; position: absolute; inset: 0; border-radius: inherit;
  background-image: var(--ac-row-reflection); z-index: -1; pointer-events: none;
}
` + (platform === "ps2" ? `
${tile}::before {
  content: ""; position: absolute; inset: 1px; border-radius: inherit;
  background: ${PS2_CRYSTAL_ART} right 10% bottom -8px / 34% auto no-repeat;
  mask-image: linear-gradient(transparent 15%, #0002 60%, #000 100%);
  pointer-events: none; z-index: -1;
}
` : platform === "n64" ? `
${meter}::after {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: var(--ac-n64-meter-ticks);
}
${tile}::before {
  content: ""; position: absolute; right: 10px; bottom: 4px; width: 27px; height: 6px;
  pointer-events: none; z-index: -1; background: linear-gradient(90deg, #da9d39, #f8d36e 63%, #b98636);
  clip-path: polygon(0 100%, 14% 14%, 28% 100%, 36% 100%, 50% 14%, 64% 100%, 72% 100%, 86% 14%, 100% 100%);
}
` : "");
}

export const gamePageCss = {
  ps2: playStationGamePageCss("ps2") + ps2RetroPanels + yourStuffCss("ps2"),
  n64: n64GamePageCss + yourStuffCss("n64"),
  ps3: playStationGamePageCss("ps3") + yourStuffCss("ps3"),
  ps4: playStationGamePageCss("ps4") + yourStuffCss("ps4"),
  ps5: playStationGamePageCss("ps5") + yourStuffCss("ps5"),
};
