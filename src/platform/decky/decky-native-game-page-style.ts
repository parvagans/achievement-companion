import { bladesBackdrop } from "./providers/xenia/blades-backdrop";
import { achievementFocus, achievementMeter, retroBackdrops, serviceBackdrops } from "./decky-native-rail-themes";
import { PS2_CRYSTAL_ART } from "./decky-native-ps2-crystals";
import { ps2Towers, ps3Wave, ps4Wave, ps5Lights } from "./decky-playstation-backdrops";

type PlayStation = "ps3" | "ps4" | "ps5";

export function resolveGamePageStyle(system: string | undefined, retro?: "n64" | "ps2" | keyof typeof retroBackdrops, linkedPlatform?: PlayStation) {
  if (system === "steam" || system === "gog") return system;
  if (system?.startsWith("xbox-network:")) return "xboxNetwork";
  if (system === "xenia") return "blades";
  if (system === "rpcs3" || system === "psn:PS3") return "ps3";
  if (system === "shadps4" || system === "psn:PS4") return "ps4";
  if (system === "psn:PS5") return "ps5";
  if (system === "psn:shared") return linkedPlatform;
  if (system === "retroachievements:18") return "nds";
  if (system === "retroachievements:41") return "psp";
  if (system === "retroachievements:1") return "genesis";
  if (system === "retroachievements:16") return "gamecube";
  if (system === "retroachievements:19") return "wii";
  if (system === "retroachievements:4") return "gb";
  if (system === "retroachievements:7") return "nes";
  if (system === "retroachievements:12") return "ps1";
  if (system === "retroachievements:6") return "gbc";
  if (system === "retroachievements:5") return "gba";
  if (system === "retroachievements:3") return "snes";
  if (system === "retroachievements:40") return "dreamcast";
  if (system === "retroachievements:21") return "ps2";
  if (system === "retroachievements:2") return "n64";
  return system === undefined ? retro : undefined;
}

// Keep Steam's tab strip, media, native layout and focus targets intact.
const root = '[data-ac-game-page-style="n64"]';
// Steam's reflected artwork can be twice as tall as the hero. Contain only
// the canvas pair so touch scrolling stops at the tab pane, even with custom art.
const heroBounds = `
[data-ac-game-page-style] > :first-child :has(> canvas ~ canvas) {
  overflow: clip;
}
`;
const n64GamePageCss = heroBounds + `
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
  [data-achievement-companion-native-community], .ac-game-info) .gpfocus:not(.ac-info-read, .ac-info-detail) {
  outline: 2px solid #a6cbff !important;
  outline-offset: -2px;
  box-shadow: inset 0 0 12px #579af455 !important;
}
`;

const panelThemes = {
  xboxNetwork: {
    backdrop: serviceBackdrops.xboxNetwork, base: "#090d0d", radius: "8px",
    glass: "radial-gradient(ellipse at 96% 0%, #00835035, transparent 56%), linear-gradient(135deg, #20332cf0, #101916cd)",
    edge: "inset 0 1px #afffcd50, inset 3px 0 #53ed7f, 0 4px 12px #0005",
    tint: "#091810fa, #0d3622c9 38%", label: "#a7ffae", focus: "#53ed7f",
    bar: "var(--ac-hero-fill)",
  },
  gog: {
    backdrop: serviceBackdrops.gog, base: "#151020", radius: "12px",
    glass: "radial-gradient(ellipse at 84% 0%, #9051cf44, transparent 58%), linear-gradient(142deg, #34214eee, #1d142be0)",
    edge: "inset 0 1px #e6cdff66, inset 0 0 0 1px #b880ff33, 0 4px 12px #08051077",
    tint: "#151020fa, #482875cc 38%", label: "#e3d6f7", focus: "#e8d2ff",
    bar: "var(--ac-hero-fill)",
  },
  steam: {
    backdrop: serviceBackdrops.steam, base: "#171d23", radius: "6px",
    glass: "linear-gradient(120deg, #22394bef, #151f28e0 62%, #101a23e6)",
    edge: "inset 0 1px #d1e8f144, inset 0 0 0 1px #66c7ff22, 0 3px 9px #080c1244",
    tint: "#101a23fa, #1d394ecc 38%", label: "#c1cfda", focus: "#bdeaff",
    bar: "var(--ac-hero-fill)",
  },
  nds: {
    backdrop: retroBackdrops.nds, base: "#141f2d", radius: "6px",
    glass: "linear-gradient(#9ae7ff52, #9ae7ff52) top / 100% 2px no-repeat, linear-gradient(165deg, #315674cd, #142739de 76%)",
    edge: "inset 0 0 0 1px #98dcf76e, inset 0 -3px #091c3077, 0 2px 0 #020d1a80",
    tint: "#142132fa, #254767ce 38%", label: "#b6ebff", focus: "#81ebff",
    bar: "var(--ac-hero-fill)",
  },
  psp: {
    backdrop: retroBackdrops.psp, base: "#08111e", radius: "14px",
    glass: "radial-gradient(ellipse 85% 130% at 72% -76%, #aaf2ff33, transparent 98%), linear-gradient(165deg, #18558abb, #10243be6 68%, #12315cce)",
    edge: "inset 0 1px #defaff91, inset 0 -1px #5ec6ff88, 0 5px 12px #020b1a66",
    tint: "#07162cfa, #12315cca 38%", label: "#c5eaff", focus: "#cceeff",
    bar: "var(--ac-hero-fill)",
  },
  genesis: {
    backdrop: retroBackdrops.genesis, base: "#111116", radius: "5px",
    glass: "linear-gradient(126deg, transparent 83%, #ed364510 83% 86%, transparent 86% 87%, #ed364510 87% 89%, transparent 89%), linear-gradient(148deg, #40222bbb, #16161edb 52%)",
    edge: "inset 3px 0 #e5394b, inset 0 1px #ffd5ae45, 0 3px 8px #0006",
    tint: "#111116fa, #411d2bd4 38%", label: "#ffdda4", focus: "#ffd68a",
    bar: "var(--ac-hero-fill)",
  },
  ps1: {
    backdrop: retroBackdrops.ps1, base: "#060b28", radius: "6px",
    glass: "linear-gradient(154deg, #254889f5, #060b28eb 75%, #254889db)",
    edge: "inset 0 1px #bceaff80, inset 0 0 0 1px #bceaff38, 0 3px 8px #03041450",
    tint: "#060b28fa, #254889b8 38%", label: "#bceaff", focus: "#a6f5eb",
    bar: "var(--ac-hero-fill)",
  },
  nes: {
    backdrop: retroBackdrops.nes, base: "#101113", radius: "3px",
    glass: "linear-gradient(154deg, #403c3df5, #101113eb 75%, #403c3ddb)",
    edge: "inset 0 1px #ffcec280, inset 0 0 0 1px #ffcec238, 0 3px 8px #03041450",
    tint: "#101113fa, #403c3db8 38%", label: "#ffcec2", focus: "#fff1d9",
    bar: "var(--ac-hero-fill)",
  },
  gb: {
    backdrop: retroBackdrops.gb, base: "#202127", radius: "5px 5px 24px 5px",
    glass: "linear-gradient(154deg, #444e35f5, #202127eb 75%, #444e35db)",
    edge: "inset 0 1px #dae9a580, inset 0 0 0 1px #dae9a538, 0 3px 8px #03041450",
    tint: "#202127fa, #444e35b8 38%", label: "#dae9a5", focus: "#deef95",
    bar: "var(--ac-hero-fill)",
  },
  wii: {
    backdrop: retroBackdrops.wii, base: "#304b5a", radius: "22px",
    glass: "linear-gradient(154deg, #40647bf5, #304b5aeb 75%, #40647bdb)",
    edge: "inset 0 1px #c7f5ff80, inset 0 0 0 1px #c7f5ff38, 0 3px 8px #03041450",
    tint: "#304b5afa, #40647bb8 38%", label: "#c7f5ff", focus: "#68dfff",
    bar: "var(--ac-hero-fill)",
  },
  gbc: {
    backdrop: retroBackdrops.gbc, base: "#160f29", radius: "8px 8px 22px 8px",
    glass: "linear-gradient(134deg, #67479db8, #352258bb 60%, #24204dbb)",
    edge: "inset 0 2px #e2d4ff58, inset 0 -3px #24143e9c, 0 3px 8px #0005",
    tint: "#160f29fa, #513781b8 38%", label: "#d7d2ef", focus: "#8cf6e1",
    bar: "var(--ac-hero-fill)",
  },
  gamecube: {
    backdrop: retroBackdrops.gamecube, base: "#0d0a22", radius: "6px",
    glass: "linear-gradient(158deg, #51417eab, #0d0a22bb 77%, #51417e66)",
    edge: "inset 0 1px #d2c4ff80, inset 0 0 0 1px #d2c4ff38, 0 3px 8px #03041450",
    tint: "#0d0a22fa, #51417eb8 38%", label: "#d2c4ff", focus: "#d4bcfa",
    bar: "var(--ac-hero-fill)",
  },
  gba: {
    backdrop: retroBackdrops.gba, base: "#10112f", radius: "16px 16px 28px 28px",
    glass: "linear-gradient(158deg, #424877ab, #10112fbb 77%, #42487766)",
    edge: "inset 0 1px #cdf0cc80, inset 0 0 0 1px #cdf0cc38, 0 3px 8px #03041450",
    tint: "#10112ffa, #424877b8 38%", label: "#cdf0cc", focus: "#ccffa0",
    bar: "var(--ac-hero-fill)",
  },
  snes: {
    backdrop: retroBackdrops.snes, base: "#100e1d", radius: "6px",
    glass: "linear-gradient(158deg, #55486fab, #100e1dbb 77%, #55486f66)",
    edge: "inset 0 1px #ddd2ff80, inset 0 0 0 1px #ddd2ff38, 0 3px 8px #03041450",
    tint: "#100e1dfa, #55486fb8 38%", label: "#ddd2ff", focus: "#fff3bd",
    bar: "var(--ac-hero-fill)",
  },
  dreamcast: {
    backdrop: retroBackdrops.dreamcast, base: "#102037", radius: "18px 6px 18px 6px",
    glass: "linear-gradient(158deg, #265275ab, #102037bb 77%, #26527566)",
    edge: "inset 0 1px #bfe3ff80, inset 0 0 0 1px #bfe3ff38, 0 3px 8px #03041450",
    tint: "#102037fa, #265275b8 38%", label: "#bfe3ff", focus: "#ffc18a",
    bar: "var(--ac-hero-fill)",
  },
  blades: {
    backdrop: bladesBackdrop, base: "#111a1d", radius: "12px 5px 12px 5px",
    glass: "radial-gradient(ellipse 62% 7% at 52% 0%, #f2f4ea88, transparent), radial-gradient(ellipse at 94% 0%, #84975058, transparent 64%), linear-gradient(159deg, #627277cc, #38474bdd 32%, #1c282be6 71%, #445552cc)",
    edge: "inset 0 1px #edf3e6ba, inset 0 -2px #12221783, 0 4px 12px #07100970",
    tint: "#111e20fa, #253939cc 32%", label: "#dbedc9", focus: "#d4ff76",
    bar: "linear-gradient(90deg, #529600, #88cc08 63%, #d6ff54)",
  },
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

function panelGamePageCss(platform: keyof typeof panelThemes) {
  const scope = '[data-ac-game-page-style="' + platform + '"]';
  const theme = panelThemes[platform];
  return heroBounds + `
${scope} [role="tabpanel"] {
  --ac-info-accent: ${theme.focus};
  --ac-page-glass: ${theme.glass};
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
  background: var(--ac-page-glass) !important;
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
${scope} :is([data-ac-native-local-activity], [data-achievement-companion-ra-activity], [data-ac-game-page-rail], [data-achievement-companion-native-community], .ac-game-info, .ac-native-up-next) .gpfocus:not(.ac-info-read, .ac-info-detail) {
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
  const activity = '[data-ac-game-page-style="' + platform + '"] :is([data-achievement-companion-ra-activity], [data-ac-native-local-activity])';
  const focusedLink = activity + ' [role="link"]:is(.gpfocus, [data-ac-activity-focus])';
  // Group both targets so the same reflections and console-specific accents apply.
  const tile = `:is(${card}.gpfocus, ${focusedLink})`;
  const radius = { steam: ".15em", gog: "1em", xboxNetwork: "1em", nds: ".15em", psp: "1em", genesis: ".08em", ps1: ".2em", nes: "0", gb: ".05em", wii: "1em", gbc: ".3em", gamecube: ".25em", gba: ".12em", snes: ".15em", dreamcast: "1em", blades: "1em", n64: ".13em", ps2: ".06em", ps3: ".2em", ps4: ".06em", ps5: "1em" };
  return `
${rail}, ${activity} [data-ac-session-recap] {
  ${achievementMeter[platform]}
}
${rail}, ${activity} {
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
  box-shadow: var(--ac-hero-fill-highlight, none);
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
${focusedLink}, ${focusedLink} > span > span {
  color: ${platform === "wii" ? "#173a4d" : "#fff"} !important;
  text-shadow: none !important;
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

const blades = '[data-ac-game-page-style="blades"]';
const bladesPanels = `
${blades} :is(.ac-info-panel, [data-ac-game-page-rail], [data-ac-native-local-activity]) h2 {
  color: #f5fbea;
  text-shadow: 0 1px 2px #091413;
}
${blades} .ac-info-facts > div { border-color: #b6d59c55; }
${blades} [data-ac-game-page-rail] > .Panel {
  background: linear-gradient(157deg, #293639ee, #152122e6 61%, #162216b8) !important;
  box-shadow: inset 0 2px 6px #101e1597, 0 1px #c0d0b353;
}
${blades} [data-ac-game-page-rail] [role="listitem"] > [role="button"]:not(.gpfocus) {
  background: linear-gradient(#ffffff12, transparent 55%), #253638 !important;
  box-shadow: inset 0 1px #edf3e644, inset 0 -1px #09141399 !important;
}
${blades} :is(.ac-game-info, [data-ac-native-local-activity]) .gpfocus:not(.ac-info-read, .ac-info-detail) {
  box-shadow: inset 0 0 12px #a5e63d55 !important;
}
`;

function retroPageCss(platform: keyof typeof retroBackdrops) {
  const scope = '[data-ac-game-page-style="' + platform + '"]';
  const theme = panelThemes[platform];
  return panelGamePageCss(platform) + yourStuffCss(platform) + `
${scope} [data-achievement-companion-native-community] {
  margin-block-start: calc(8px + var(--ac-tabs-overlap, 0px)) !important;
  padding-inline: 12px;
}
${scope} .ac-native-up-next {
  ${achievementMeter[platform]}
  ${achievementFocus[platform]}
  padding-inline: 12px;
}
${scope} .ac-native-up-next__copy { text-align: start; }
${scope} .ac-native-up-next__meta { color: ${theme.label}; }
${scope} .ac-native-up-next__grid .ac-native-up-next__item.Panel {
  background: var(--ac-row-glass);
  border-color: ${theme.label}55;
  border-radius: var(--ac-row-radius);
}
${scope} .ac-native-up-next__grid .ac-native-up-next__item.Panel.gpfocus {
  background: var(--ac-row-surface) var(--ac-row-glass);
  box-shadow: var(--ac-row-edge) !important;
  outline: none !important;
}
${scope} .ac-info-facts > div { border-color: ${theme.label}44; }
`;
}

// Pearl Wii cards need dark text even when Steam supplies white text on focus.
const wiiRoot = '[data-ac-game-page-style="wii"]';
const wiiCards = `
${wiiRoot} :is(.ac-native-up-next__item.Panel, [data-ac-game-page-rail] [role="listitem"] > [role="button"]),
${wiiRoot} :is(.ac-native-up-next__item.Panel, [data-ac-game-page-rail] [role="listitem"] > [role="button"]) :is(div,span,h3,p) {
  color: #173a4d !important;
  text-shadow: none !important;
  --color-text-body: #173a4d;
  --color-text-body-subtitle: #305769;
}
${wiiRoot} [data-ac-game-page-rail] > .Panel {
  background: linear-gradient(110deg, #17384866, transparent) !important;
}
${wiiRoot} .ac-native-up-next__grid .ac-native-up-next__item.Panel.gpfocus {
  border-color: white;
}
`;

// Keep native posts, media, community content and navigation owned by Steam.
const steamFeed = '[data-ac-game-page-style="steam"] [role="tabpanel"]:is([id$="WhatsNew_Content"], [id$="Community_Content"])';
const steamPage = '[data-ac-game-page-style="steam"]';
const steamSections = steamFeed + ' [role="region"]:not([role="region"] [role="region"])';
// Post-game recaps are carousels with a plain title, outside Steam's h2 regions.
const steamSummary = steamPage + ' [role="tabpanel"][id$="WhatsNew_Content"] > div > div > .Panel.Focusable:not([role]):has(> .Panel [role="list"])';
const steamExtras = steamPage + ' [role="tabpanel"][id$="YourStuff_Content"] [role="region"]:not([data-ac-game-page-rail]):has(> h2)';
const steamInfo = steamPage + ' [role="tabpanel"][id$="GameInfo_Content"]';
const steamPanels = `
${steamPage} [role="tabpanel"] {
  ${achievementFocus.steam}
}
${steamSections}, ${steamSummary} {
  box-sizing: border-box;
  min-width: 0;
  padding: 10px 12px 12px;
  background: var(--ac-page-glass);
  border-radius: var(--ac-row-radius);
  box-shadow: ${panelThemes.steam.edge};
}
${steamSections} > h2, ${steamSummary} > div:nth-last-child(2) {
  box-sizing: border-box;
  padding-inline: 10px 0;
  background: linear-gradient(#8edaff, #4aa5d9) no-repeat left 3px / 3px 16px;
  color: #e4f4ff;
  font-weight: 600;
}
${steamSummary} > .Panel > div > div {
  background: linear-gradient(105deg, #19374b99, #101f2fbb);
  box-shadow: inset 0 0 0 1px #98dcff26;
  border-radius: var(--ac-row-radius);
}
${steamSummary} [role="link"] > div:has(img) + div > div {
  color: #c1d4e4;
}
${steamSummary} [role="link"] > div:has(img) + div > div:first-child {
  color: #f0f8ff;
  font-weight: 600;
}
${steamSummary} [role="link"] > div:has(img) + div > div:nth-child(3) {
  color: #91d6ff;
}
${steamSections} > h2 + div.Panel {
  margin-block: 0 !important;
}
/* Style native sections without changing carousel dimensions or image layers. */
${steamExtras} {
  border-radius: var(--ac-row-radius);
  background: var(--ac-page-glass);
  box-shadow: ${panelThemes.steam.edge};
  padding-block: 12px;
}
${steamExtras} > h2 {
  padding-inline: 12px;
  box-sizing: border-box;
  color: #e4f4ff;
}
${steamExtras} > h2 + div:not(.gpfocus) {
  background-color: #13263566 !important;
  border-radius: 0 0 6px 6px;
}
${steamFeed} [role="gridcell"] {
  background-color: #1c3344 !important;
  border-radius: var(--ac-row-radius);
  box-shadow: inset 0 0 0 1px #98dcff33;
}
${steamInfo} [data-ac-steam-features] {
  background: var(--ac-page-glass);
  border-radius: var(--ac-row-radius);
  box-shadow: ${panelThemes.steam.edge};
  padding: 12px;
  box-sizing: border-box;
}
${steamExtras} button.DialogButton:not(.gpfocus):not(:disabled),
${steamInfo} :is(.ac-info-score, .ac-info-open, [role="listitem"] > [role="link"], div.Panel[role="button"]):not(.gpfocus):not(:disabled) {
  background: linear-gradient(160deg, #335473, #233949) !important;
  box-shadow: inset 0 1px #bdeaff42, inset 0 0 0 1px #8bd1fa29;
  border-radius: var(--ac-row-radius);
  color: #ebf8ff !important;
}
${steamExtras} :is(button.DialogButton, [role="link"]).gpfocus,
${steamInfo} :is(.ac-info-score, .ac-info-open, [role="listitem"] > [role="link"], div.Panel[role="button"]).gpfocus,
${steamSummary} [role="link"].gpfocus,
${steamFeed} [role="region"] :is([role="button"]:not(textarea, input), [role="link"], [role="gridcell"]).gpfocus {
  background-color: var(--ac-row-glass) !important;
  background-image: var(--ac-row-reflection), var(--ac-row-surface);
  border-radius: var(--ac-row-radius);
  box-shadow: var(--ac-row-edge) !important;
  color: #fff !important;
  outline: none !important;
}
`;

export const gamePageCss = {
  steam: panelGamePageCss("steam") + yourStuffCss("steam") + steamPanels,
  gog: panelGamePageCss("gog") + yourStuffCss("gog"),
  xboxNetwork: panelGamePageCss("xboxNetwork") + yourStuffCss("xboxNetwork"),
  nds: retroPageCss("nds"),
  psp: retroPageCss("psp"),
  genesis: retroPageCss("genesis"),
  ps1: retroPageCss("ps1"),
  nes: retroPageCss("nes"),
  gb: retroPageCss("gb"),
  wii: retroPageCss("wii") + wiiCards,
  gamecube: retroPageCss("gamecube"),
  gbc: retroPageCss("gbc"),
  gba: retroPageCss("gba"),
  snes: retroPageCss("snes"),
  dreamcast: retroPageCss("dreamcast"),
  blades: panelGamePageCss("blades") + yourStuffCss("blades") + bladesPanels,
  ps2: panelGamePageCss("ps2") + ps2RetroPanels + yourStuffCss("ps2"),
  n64: n64GamePageCss + yourStuffCss("n64"),
  ps3: panelGamePageCss("ps3") + yourStuffCss("ps3"),
  ps4: panelGamePageCss("ps4") + yourStuffCss("ps4"),
  ps5: panelGamePageCss("ps5") + yourStuffCss("ps5"),
};
