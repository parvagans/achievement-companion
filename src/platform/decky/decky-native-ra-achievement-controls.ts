import { createContext } from "react";

export const raAchievementControls = {
  toolbar: "data-ac-ra-achievement-toolbar",
  switches: "data-ac-ra-achievement-switches",
  filters: "data-ac-ra-achievement-filters",
  search: "data-ac-ra-achievement-search",
  option: "data-ac-ra-achievement-filter-option",
} as const;

export type NativeRaAchievementToolbarTheme = "n64" | "gamecube" | "wii" | "gba" | "ps1" | "snes" | "nes" | "ps2";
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
const gbaPage = '[data-ac-console-achievement-page="gba"]';
const ps1Page = '[data-ac-console-achievement-page="ps1"]';
const snesPage = '[data-ac-console-achievement-page="snes"]';
const nesPage = '[data-ac-console-achievement-page="nes"]';
const ps2Page = '[data-ac-console-achievement-page="ps2"]';
const theme = `:is(${n64Page}, ${wiiPage}, ${gamecubePage}, ${gbaPage}, ${ps1Page}, ${snesPage}, ${nesPage}, ${ps2Page})`;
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
const gbaOption = `[${raAchievementControls.option}="gba"]`;
const ps1Option = `[${raAchievementControls.option}="ps1"]`;
const snesOption = `[${raAchievementControls.option}="snes"]`;
const nesOption = `[${raAchievementControls.option}="nes"]`;
const ps2Option = `[${raAchievementControls.option}="ps2"]`;
const option = `:is(${n64Option}, ${wiiOption}, ${gamecubeOption}, ${gbaOption}, ${ps1Option}, ${snesOption}, ${nesOption}, ${ps2Option})`;

export const NATIVE_RA_FILTER_FOCUS_CSS = `
[${raAchievementControls.option}="native"]:is([data-focused="true"], .gpfocus, :focus-visible) {
  background-color: var(--color-blue-5, #3d526e);
  outline: 2px solid var(--color-blue-10, #a6c8ff);
  outline-offset: -2px;
}
`;

export const NATIVE_RA_ACHIEVEMENT_CONTROLS_CSS = `
${n64Page} [${raAchievementControls.toolbar}], ${n64Option} {
  --ac-ra-control-face: linear-gradient(#373b3f, #2b2e31 72%, #282b2e);
  --ac-ra-control-edge: #5e6367;
  --ac-ra-control-focus: #8dbaff;
  --ac-ra-control-focus-fill: #2d4363;
  --ac-ra-control-accent: #83d78e;
  --ac-ra-control-on: linear-gradient(#78c989, #4c9f61);
  --ac-ra-control-selected: #344c3b;
  --ac-ra-control-panel: #282b2e;
  --ac-ra-control-well: #191b1d;
  --ac-ra-control-option: #282c30;
}
${wiiPage} [${raAchievementControls.toolbar}], ${wiiOption} {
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
}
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
${gamecubePage} [${raAchievementControls.toolbar}], ${gamecubeOption} {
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
}
${gbaPage} [${raAchievementControls.toolbar}], ${gbaOption} {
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
}
${ps1Page} [${raAchievementControls.toolbar}], ${ps1Option} {
  --ac-ra-control-face: linear-gradient(170deg, #485558, #343f43 70%, #2a3337);
  --ac-ra-control-edge: #7c9192;
  --ac-ra-control-focus: #abebda;
  --ac-ra-control-focus-fill: #2a4d48;
  --ac-ra-control-accent: #86cbbb;
  --ac-ra-control-on: linear-gradient(#a8dcca, #579987);
  --ac-ra-control-selected: #30453f;
  --ac-ra-control-panel: linear-gradient(163deg, #384348, #242e33 76%);
  --ac-ra-control-well: #202b2f;
  --ac-ra-control-option: #2a363a;
}
${snesPage} [${raAchievementControls.toolbar}], ${snesOption} {
  --ac-ra-control-face: linear-gradient(168deg, #555064, #3c354a 75%, #342d43);
  --ac-ra-control-edge: #8e819d;
  --ac-ra-control-focus: #ddd0ff;
  --ac-ra-control-focus-fill: #514266;
  --ac-ra-control-accent: #bda4ef;
  --ac-ra-control-on: linear-gradient(#cbb7ed, #8671ae);
  --ac-ra-control-selected: #463b56;
  --ac-ra-control-panel: linear-gradient(163deg, #494553, #363041 82%);
  --ac-ra-control-well: #2a2533;
  --ac-ra-control-option: #35303f;
}
${nesPage} [${raAchievementControls.toolbar}], ${nesOption} {
  --ac-ra-control-face: linear-gradient(168deg, #37363a, #2e2d31 75%, #28272b);
  --ac-ra-control-edge: #9e777b;
  --ac-ra-control-focus: #ffc0b5;
  --ac-ra-control-focus-fill: #613b42;
  --ac-ra-control-accent: #e5a398;
  --ac-ra-control-on: linear-gradient(#ecab9d, #a76263);
  --ac-ra-control-selected: #4f3036;
  --ac-ra-control-panel: linear-gradient(163deg, #39363a, #29282c 82%);
  --ac-ra-control-well: #252226;
  --ac-ra-control-option: #302d31;
  --ac-ra-control-text: #fbf5ed;
}
${ps2Page} [${raAchievementControls.toolbar}], ${ps2Option} {
  --ac-ra-control-face: linear-gradient(168deg, #171827, #0c0d19);
  --ac-ra-control-edge: #6f79a9;
  --ac-ra-control-focus: #c5cbff;
  --ac-ra-control-focus-fill: #384372;
  --ac-ra-control-accent: #a2b9ff;
  --ac-ra-control-on: linear-gradient(#a2b9ff, #627bcb);
  --ac-ra-control-selected: #302d55;
  --ac-ra-control-panel: linear-gradient(163deg, #1d203b, #101222 82%);
  --ac-ra-control-well: #0c0d19;
  --ac-ra-control-option: #171827;
  --ac-ra-control-text: #f2f3ff;
}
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
