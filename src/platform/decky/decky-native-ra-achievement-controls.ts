import { createContext } from "react";

export const raAchievementControls = {
  toolbar: "data-ac-ra-achievement-toolbar",
  switches: "data-ac-ra-achievement-switches",
  filters: "data-ac-ra-achievement-filters",
  search: "data-ac-ra-achievement-search",
  option: "data-ac-ra-achievement-filter-option",
} as const;

export type NativeRaAchievementToolbarTheme = "n64" | "gamecube" | "wii" | "gba" | "gb" | "psp" | "nds" | "genesis" | "dreamcast" | "gbc" | "ps1" | "snes" | "nes" | "ps2";
export type NativeRaAchievementToolbarAppearance = NativeRaAchievementToolbarTheme | "native";

interface NativeRaAchievementSetFilter {
  readonly selectedId: number | undefined;
  readonly initializeBase?: () => void;
  select(id: number): void;
}

export const nativeRaAchievementSetFilter = createContext<NativeRaAchievementSetFilter | undefined>(undefined);

/** Steam keeps this set selection alongside its unlock-status filter. */
export function readNativeRaAchievementSetFilter(props: Record<string, unknown>, defaultToBase: boolean): NativeRaAchievementSetFilter | undefined {
  const { typeFilter, setTypeFilter } = props;
  if (typeof typeFilter !== "object" || typeFilter === null || typeof setTypeFilter !== "function") return undefined;
  const id = (typeFilter as { groupid?: unknown }).groupid;
  return {
    selectedId: typeof id === "number" && Number.isSafeInteger(id) && id >= 0 ? id : undefined,
    select: (groupid) => setTypeFilter((previous: Record<string, unknown>) => ({ ...previous, groupid })),
    ...(defaultToBase && !Object.hasOwn(typeFilter, "groupid") ? {
      // Steam records an explicit All Sets selection with an own undefined groupid.
      initializeBase: () => setTypeFilter((previous: Record<string, unknown>) => Object.hasOwn(previous, "groupid")
        ? previous : { ...previous, groupid: 0 }),
    } : {}),
  };
}

export function readSteamGamepadMainWindow(): Window | undefined {
  const runtime = globalThis as {
    SteamUIStore?: { m_WindowStore?: { GamepadUIMainWindowInstance?: { BrowserWindow?: Window } } };
  };
  return runtime.SteamUIStore?.m_WindowStore?.GamepadUIMainWindowInstance?.BrowserWindow;
}

const n64Page = '[data-ac-console-achievement-page="n64"]';
const wiiPage = '[data-ac-console-achievement-page="wii"]';
const gamecubePage = '[data-ac-console-achievement-page="gamecube"]';
const gbPage = '[data-ac-console-achievement-page="gb"]';
const genesisPage = '[data-ac-console-achievement-page="genesis"]';
const dreamcastPage = '[data-ac-console-achievement-page="dreamcast"]';
const ndsPage = '[data-ac-console-achievement-page="nds"]';
const pspPage = '[data-ac-console-achievement-page="psp"]';
const gbcPage = '[data-ac-console-achievement-page="gbc"]';
const gbaPage = '[data-ac-console-achievement-page="gba"]';
const ps1Page = '[data-ac-console-achievement-page="ps1"]';
const snesPage = '[data-ac-console-achievement-page="snes"]';
const nesPage = '[data-ac-console-achievement-page="nes"]';
const ps2Page = '[data-ac-console-achievement-page="ps2"]';
const theme = `:is(${n64Page}, ${wiiPage}, ${gamecubePage}, ${gbaPage}, ${gbcPage}, ${gbPage}, ${pspPage}, ${ndsPage}, ${genesisPage}, ${dreamcastPage}, ${ps1Page}, ${snesPage}, ${nesPage}, ${ps2Page})`;
const toolbar = `${theme} [${raAchievementControls.toolbar}]`;
const switches = `${toolbar} [${raAchievementControls.switches}]`;
const filters = `${toolbar} [${raAchievementControls.filters}]`;
const search = `${toolbar} [${raAchievementControls.search}]`;
const toggle = `${switches} :is([role="switch"], [role="checkbox"])[aria-checked]`;
const filter = `${filters} [role="combobox"]`;
const searchField = `${search} > :first-child`;
const n64Option = `[${raAchievementControls.option}="n64"]`;
const wiiOption = `[${raAchievementControls.option}="wii"]`;
const gamecubeOption = `[${raAchievementControls.option}="gamecube"]`;
const gbOption = `[${raAchievementControls.option}="gb"]`;
const genesisOption = `[${raAchievementControls.option}="genesis"]`;
const dreamcastOption = `[${raAchievementControls.option}="dreamcast"]`;
const ndsOption = `[${raAchievementControls.option}="nds"]`;
const pspOption = `[${raAchievementControls.option}="psp"]`;
const gbcOption = `[${raAchievementControls.option}="gbc"]`;
const gbaOption = `[${raAchievementControls.option}="gba"]`;
const ps1Option = `[${raAchievementControls.option}="ps1"]`;
const snesOption = `[${raAchievementControls.option}="snes"]`;
const nesOption = `[${raAchievementControls.option}="nes"]`;
const ps2Option = `[${raAchievementControls.option}="ps2"]`;
const option = `:is(${n64Option}, ${wiiOption}, ${gamecubeOption}, ${gbaOption}, ${gbcOption}, ${gbOption}, ${pspOption}, ${ndsOption}, ${genesisOption}, ${dreamcastOption}, ${ps1Option}, ${snesOption}, ${nesOption}, ${ps2Option})`;

export const NATIVE_RA_FILTER_FOCUS_CSS = `
[${raAchievementControls.option}="native"]:is([data-focused="true"], .gpfocus, :focus-visible) {
  background-color: var(--color-blue-5, #3d526e);
  outline: 2px solid var(--color-blue-10, #a6c8ff);
  outline-offset: -2px;
}
`;

const controlPalette: Record<NativeRaAchievementToolbarTheme, string> = {
  n64: `
  --ac-ra-control-face: linear-gradient(#373b3f, #2b2e31 72%, #282b2e);
  --ac-ra-control-edge: #828b95;
  --ac-ra-control-focus: #8dbaff;
  --ac-ra-control-focus-fill: #2d4363;
  --ac-ra-control-accent: #83d78e;
  --ac-ra-control-on: linear-gradient(#78c989, #4c9f61);
  --ac-ra-control-selected: #344c3b;
  --ac-ra-control-panel: linear-gradient(175deg, #373c43, #24282e 75%);
  --ac-ra-control-well: #191b1d;
  --ac-ra-control-option: #282c30;
`,
  wii: `
  --ac-ra-control-face: linear-gradient(#fff,#e3f0f4);
  --ac-ra-control-edge: #96b5c3;
  --ac-ra-control-focus: #008abb;
  --ac-ra-control-focus-fill: #d3f5ff;
  --ac-ra-control-accent: #007ca6;
  --ac-ra-control-on: linear-gradient(#42d7ff,#0098d9);
  --ac-ra-control-selected: #c9effc;
  --ac-ra-control-panel: linear-gradient(#f9fdff,#d6e8ed);
  --ac-ra-control-well: #fff;
  --ac-ra-control-option: #f5fbfe;
  --ac-ra-control-text: #203d4e;
`,
  gamecube: `
  --ac-ra-control-face: linear-gradient(164deg, #514887, #2c255c 52%, #161333);
  --ac-ra-control-edge: #a198d5;
  --ac-ra-control-focus: #f8efff;
  --ac-ra-control-focus-fill: #6047a3;
  --ac-ra-control-accent: #c6bdff;
  --ac-ra-control-on: linear-gradient(#9df6dc, #229985);
  --ac-ra-control-selected: #453985;
  --ac-ra-control-panel: linear-gradient(160deg, #352e69, #171431 72%);
  --ac-ra-control-well: #100f26;
  --ac-ra-control-option: #28234e;
`,
  gb: `
  --ac-ra-control-face: linear-gradient(#50505b, #34343d);
  --ac-ra-control-edge: #a4a4b0;
  --ac-ra-control-focus: #eeffa0;
  --ac-ra-control-focus-fill: #515f31;
  --ac-ra-control-accent: #d3ef82;
  --ac-ra-control-on: linear-gradient(#c0dc6c, #778e39);
  --ac-ra-control-selected: #425029;
  --ac-ra-control-panel: linear-gradient(#474751, #313139);
  --ac-ra-control-well: #1c1c24;
  --ac-ra-control-option: #35353e;
`,
  genesis: `
  --ac-ra-control-face: linear-gradient(#40414a, #21232a);
  --ac-ra-control-edge: #9698a3;
  --ac-ra-control-focus: #ffe09a;
  --ac-ra-control-focus-fill: #653040;
  --ac-ra-control-accent: #ffd889;
  --ac-ra-control-on: linear-gradient(#ff6a66, #c41e38);
  --ac-ra-control-selected: #5b2635;
  --ac-ra-control-panel: linear-gradient(174deg, #36373e, #17181d 71%);
  --ac-ra-control-well: #0e0e13;
  --ac-ra-control-option: #26262d;
`,
  dreamcast: `
  --ac-ra-control-face: linear-gradient(#365778, #203959);
  --ac-ra-control-edge: #8eb3d1;
  --ac-ra-control-focus: #ffba7d;
  --ac-ra-control-focus-fill: #71381f;
  --ac-ra-control-accent: #ffd2ad;
  --ac-ra-control-on: linear-gradient(#ffab66, #ec591e);
  --ac-ra-control-selected: #753b23;
  --ac-ra-control-panel: linear-gradient(175deg, #324962, #152941);
  --ac-ra-control-well: #0a192b;
  --ac-ra-control-option: #1d344e;
`,
  nds: `
  --ac-ra-control-face: linear-gradient(#425773, #26354d);
  --ac-ra-control-edge: #a4bacd;
  --ac-ra-control-focus: #90f4ff;
  --ac-ra-control-focus-fill: #12577e;
  --ac-ra-control-accent: #8de7ff;
  --ac-ra-control-on: linear-gradient(#7be8ff, #208cbe);
  --ac-ra-control-selected: #21567b;
  --ac-ra-control-panel: linear-gradient(#344658, #202c3b);
  --ac-ra-control-well: #111d2a;
  --ac-ra-control-option: #25364a;
`,
  psp: `
  --ac-ra-control-face: linear-gradient(#354660, #101c2c);
  --ac-ra-control-edge: #7999b9;
  --ac-ra-control-focus: #e3faff;
  --ac-ra-control-focus-fill: #16598c;
  --ac-ra-control-accent: #80deff;
  --ac-ra-control-on: linear-gradient(#67d8ff, #0985cd);
  --ac-ra-control-selected: #164b78;
  --ac-ra-control-panel: linear-gradient(#243247, #101723);
  --ac-ra-control-well: #080f1c;
  --ac-ra-control-option: #162538;
`,
  gbc: `
  --ac-ra-control-face: linear-gradient(#584680, #342956);
  --ac-ra-control-edge: #ab93db;
  --ac-ra-control-focus: #ffe568;
  --ac-ra-control-focus-fill: #493076;
  --ac-ra-control-accent: #77f5dd;
  --ac-ra-control-on: linear-gradient(#76f9d5, #149b97);
  --ac-ra-control-selected: #23555e;
  --ac-ra-control-panel: linear-gradient(165deg, #423263, #251d40);
  --ac-ra-control-well: #19172c;
  --ac-ra-control-option: #30254f;
`,
  gba: `
  --ac-ra-control-face: linear-gradient(165deg, #524f8a, #302f5d 76%, #222145);
  --ac-ra-control-edge: #a59eda;
  --ac-ra-control-focus: #e2ffad;
  --ac-ra-control-focus-fill: #215740;
  --ac-ra-control-accent: #cbff94;
  --ac-ra-control-on: linear-gradient(#caff87, #6bb855);
  --ac-ra-control-selected: #354c47;
  --ac-ra-control-panel: linear-gradient(152deg, #3e3d70, #1c1c3e);
  --ac-ra-control-well: #1b2b2c;
  --ac-ra-control-option: #293449;
`,
  ps1: `
  --ac-ra-control-face: linear-gradient(170deg, #445685, #23366d 70%, #152052);
  --ac-ra-control-edge: #899ed8;
  --ac-ra-control-focus: #fff5a5;
  --ac-ra-control-focus-fill: #25489c;
  --ac-ra-control-accent: #87ddff;
  --ac-ra-control-on: linear-gradient(#95f7bb, #26925e);
  --ac-ra-control-selected: #273d83;
  --ac-ra-control-panel: linear-gradient(163deg, #2d4580, #12204d 76%);
  --ac-ra-control-well: #0a1234;
  --ac-ra-control-option: #2a363a;
`,
  snes: `
  --ac-ra-control-face: linear-gradient(168deg, #5a5480, #393456 75%, #232139);
  --ac-ra-control-edge: #aaa3c7;
  --ac-ra-control-focus: #fff3bd;
  --ac-ra-control-focus-fill: #53398c;
  --ac-ra-control-accent: #dac6ff;
  --ac-ra-control-on: linear-gradient(#dfccff, #9872e3);
  --ac-ra-control-selected: #493581;
  --ac-ra-control-panel: linear-gradient(163deg, #433c67, #29253f 82%);
  --ac-ra-control-well: #2a2533;
  --ac-ra-control-option: #35303f;
`,
  nes: `
  --ac-ra-control-face: linear-gradient(168deg, #454649, #26272a 75%, #1c1d20);
  --ac-ra-control-edge: #a5a29c;
  --ac-ra-control-focus: #fff1d9;
  --ac-ra-control-focus-fill: #982027;
  --ac-ra-control-accent: #ffb4a1;
  --ac-ra-control-on: linear-gradient(#ff7060, #cd171e);
  --ac-ra-control-selected: #6b2426;
  --ac-ra-control-panel: linear-gradient(163deg, #3a3b3e, #1d1e20 82%);
  --ac-ra-control-well: #252226;
  --ac-ra-control-option: #302d31;
  --ac-ra-control-text: #fbf5ed;
`,
  ps2: `
  --ac-ra-control-face: linear-gradient(168deg, #18285c, #070b21);
  --ac-ra-control-edge: #7796db;
  --ac-ra-control-focus: #e1fbff;
  --ac-ra-control-focus-fill: #194e98;
  --ac-ra-control-accent: #a2e8ff;
  --ac-ra-control-on: linear-gradient(#a2e8ff, #3976de);
  --ac-ra-control-selected: #263a80;
  --ac-ra-control-panel: linear-gradient(163deg, #192956, #080e28 82%);
  --ac-ra-control-well: #0c0d19;
  --ac-ra-control-option: #171827;
  --ac-ra-control-text: #f2f3ff;
`,
};

// A modal can be hosted in a different Steam window from the originating toolbar.
export const RA_GAME_STATS_CSS = Object.entries(controlPalette).map(([system, palette]) => `
  :is([data-ac-game-page-style="${system}"], [data-ac-console-achievement-page="${system}"]) [data-ac-ra-strip],
  [data-ac-stats-style="${system}"] {
    ${palette}
  }`).join("\n");

export const NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS = `
${n64Page} [${raAchievementControls.toolbar}], ${n64Option} {${controlPalette.n64}}
${wiiPage} [${raAchievementControls.toolbar}], ${wiiOption} {${controlPalette.wii}}
/* Steam may omit the filters marker while retaining both native comboboxes. */
html ${wiiPage} [${raAchievementControls.toolbar}] [role="combobox"],
html ${wiiPage} [${raAchievementControls.toolbar}] [${raAchievementControls.search}] > :first-child {
  box-sizing: border-box;
  min-block-size: 2.25rem;
  border: 1px solid #90afbe;
  border-radius: 2rem;
  background: var(--ac-ra-control-face);
  box-shadow: inset 0 -2px #c5dce5, 0 1px white;
  color: #203d4e;
}
html ${wiiPage} [${raAchievementControls.toolbar}] [${raAchievementControls.search}] > :first-child { background: white; }
html ${wiiPage} [${raAchievementControls.toolbar}] [role="combobox"] :is(span,svg),
${wiiOption} [style*="--text-color:"] { color: #203d4e; opacity: 1; }
html ${wiiPage} [${raAchievementControls.toolbar}] [role="combobox"]:is(.gpfocus,:focus-visible,[aria-expanded="true"]),
html ${wiiPage} [${raAchievementControls.toolbar}] [${raAchievementControls.search}] > :first-child:is(.gpfocus,:focus-within) {
  background: #e0f8ff;
  box-shadow: inset 0 0 0 2px #008abb;
}
html ${wiiPage} [${raAchievementControls.toolbar}] [${raAchievementControls.search}] input::placeholder {
  color: #456474 !important; opacity: 1 !important;
}
/* Steam can focus the switch itself without adding .gpfocus. */
${wiiPage} [${raAchievementControls.switches}] :is([role="switch"],[role="checkbox"]):is(:focus,.gpfocus,[data-focused="true"]) {
  border-radius: 999px;
  outline: 3px solid #00678f !important;
  outline-offset: 2px;
  box-shadow: 0 0 0 2px white;
}
${wiiPage} [${raAchievementControls.switches}] :is([role="switch"],[role="checkbox"])[aria-checked="false"] > :first-child {
  background: #95adb7;
}
${gamecubePage} [${raAchievementControls.toolbar}], ${gamecubeOption} {${controlPalette.gamecube}}
${gbPage} [${raAchievementControls.toolbar}], ${gbOption} {${controlPalette.gb}}
${genesisPage} [${raAchievementControls.toolbar}], ${genesisOption} {${controlPalette.genesis}}
${dreamcastPage} [${raAchievementControls.toolbar}], ${dreamcastOption} {${controlPalette.dreamcast}}
${ndsPage} [${raAchievementControls.toolbar}], ${ndsOption} {${controlPalette.nds}}
html ${ndsPage} [${raAchievementControls.toolbar}] {
  background: linear-gradient(#edf4fa, #889aaa 48%, #536574) top center / 84% 3px no-repeat, var(--ac-ra-control-panel);
  border-radius: .28rem .28rem .68rem .68rem;
}
${pspPage} [${raAchievementControls.toolbar}], ${pspOption} {${controlPalette.psp}}
${gbcPage} [${raAchievementControls.toolbar}], ${gbcOption} {${controlPalette.gbc}}
${gbaPage} [${raAchievementControls.toolbar}], ${gbaOption} {${controlPalette.gba}}
${ps1Page} [${raAchievementControls.toolbar}], ${ps1Option} {${controlPalette.ps1}}
${snesPage} [${raAchievementControls.toolbar}], ${snesOption} {${controlPalette.snes}}
${nesPage} [${raAchievementControls.toolbar}], ${nesOption} {${controlPalette.nes}}
${ps2Page} [${raAchievementControls.toolbar}], ${ps2Option} {${controlPalette.ps2}}
${toolbar} {
  box-sizing: border-box;
  gap: .44rem .75rem;
  padding: .36rem .5rem;
  border: 1px solid color-mix(in srgb, var(--ac-ra-control-edge), transparent 25%);
  border-radius: .42rem;
  background: var(--ac-ra-control-panel);
  box-shadow: inset 0 1px #ffffff18, 0 1px 3px #0006;
}
${toolbar} > [${raAchievementControls.switches}] {
  flex: 1 1 27rem;
  min-inline-size: 0;
  padding-inline-start: 0;
  gap: .18rem .72rem;
}
${toolbar} > [${raAchievementControls.filters}] {
  flex: 0 1 auto;
  min-inline-size: 0;
  max-inline-size: 100%;
  align-items: center;
  gap: .38rem;
}
${filters} > * { min-inline-size: 0; max-inline-size: 100%; }
${toolbar} > [${raAchievementControls.search}] {
  flex: 1 1 11rem;
  min-inline-size: min(100%, 11rem);
  max-inline-size: none;
}
${theme}[data-ac-native-achievement-layout="compact"] [${raAchievementControls.switches}] {
  flex-basis: 100%;
}
${switches} > * { min-inline-size: 0; max-inline-size: 100%; min-block-size: 2rem; }
${switches} :is(label, span) { color: var(--ac-ra-control-text, #efeeea); overflow-wrap: anywhere; }
${toggle} {
  --color-dull-8: #17191c;
  --color-accent-8: var(--ac-ra-control-accent);
  flex: none;
}
${toggle} > :first-child { background: #17191c; box-shadow: inset 0 1px 2px #0009, inset 0 0 0 1px #767b80; }
${toggle}[aria-checked="true"] > :first-child {
  background: var(--ac-ra-control-on);
  box-shadow: inset 0 1px 2px #10101980, inset 0 0 0 1px #f4edff55;
}
${toggle} > :last-child { background-color: #e8e8e1; }
${toggle}:is(.gpfocus, :focus-visible) > :first-child { box-shadow: inset 0 0 0 2px var(--ac-ra-control-focus); }
${filter}, ${searchField} {
  box-sizing: border-box;
  min-block-size: 2.25rem;
  border: 1px solid var(--ac-ra-control-edge);
  border-radius: .34rem;
  color: var(--ac-ra-control-text, #f1f0eb);
}
${filter} {
  padding-inline: .5rem;
  background: var(--ac-ra-control-face);
  box-shadow: inset 0 1px #ffffff1a, inset 0 -2px #16181a, 0 1px 2px #0004;
}
${filter}:is(.gpfocus, :focus-visible, [aria-expanded="true"]) {
  background: var(--ac-ra-control-focus-fill);
  border-color: var(--ac-ra-control-focus);
}
${searchField} {
  background: var(--ac-ra-control-well);
  box-shadow: inset 0 2px 3px #0007, 0 1px #ffffff16;
}
${searchField}:is(.gpfocus, :focus-within) {
  background: color-mix(in srgb, var(--ac-ra-control-well), var(--ac-ra-control-focus-fill) 40%);
  border-color: var(--ac-ra-control-focus);
}
${search} input[type="text"] { color: var(--ac-ra-control-text, #f1f0ed); min-inline-size: 0; }
${search} input[type="text"]::placeholder { color: #c4c6c5; }
${option} {
  box-sizing: border-box;
  min-block-size: 2.25rem;
  border: 1px solid transparent;
  border-radius: .3rem;
  background-color: var(--ac-ra-control-option);
  color: var(--ac-ra-control-text, #f1f0eb);
  white-space: normal;
  overflow-wrap: anywhere;
}
${option} > * { white-space: normal; }
${option}:is([data-selected="true"], [aria-selected="true"]) {
  background: var(--ac-ra-control-selected); box-shadow: inset 2px 0 var(--ac-ra-control-accent);
}
${option}:is([data-focused="true"], .gpfocus, :focus-visible) {
  background: var(--ac-ra-control-focus-fill);
  border-color: var(--ac-ra-control-focus);
  box-shadow: inset 0 0 0 1px var(--ac-ra-control-focus);
  color: var(--ac-ra-control-text, #fff);
}
`;
