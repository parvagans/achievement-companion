import { createContext } from "react";

export const n64AchievementControls = {
  toolbar: "data-ac-n64-achievement-toolbar",
  switches: "data-ac-n64-achievement-switches",
  filters: "data-ac-n64-achievement-filters",
  search: "data-ac-n64-achievement-search",
  option: "data-ac-n64-achievement-filter-option",
} as const;

interface NativeN64AchievementSetFilter {
  readonly selectedId: number | undefined;
  readonly initializeBase?: () => void;
  select(id: number): void;
}

export const nativeN64AchievementSetFilter = createContext<NativeN64AchievementSetFilter | undefined>(undefined);

/** Steam keeps this set selection alongside its unlock-status filter. */
export function readNativeN64AchievementSetFilter(props: Record<string, unknown>, defaultToBase: boolean): NativeN64AchievementSetFilter | undefined {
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

const theme = '[data-ac-console-achievement-page="n64"]';
const toolbar = `${theme} [${n64AchievementControls.toolbar}]`;
const switches = `${toolbar} [${n64AchievementControls.switches}]`;
const filters = `${toolbar} [${n64AchievementControls.filters}]`;
const search = `${toolbar} [${n64AchievementControls.search}]`;
const toggle = `${switches} :is([role="switch"], [role="checkbox"])[aria-checked]`;
const filter = `${filters} [role="combobox"]`;
const searchField = `${search} > :first-child`;
const option = `[${n64AchievementControls.option}="themed"]`;

export const N64_NATIVE_FILTER_FOCUS_CSS = `
[${n64AchievementControls.option}="native"]:is([data-focused="true"], .gpfocus, :focus-visible) {
  background-color: var(--color-blue-5, #3d526e);
  outline: 2px solid var(--color-blue-10, #a6c8ff);
  outline-offset: -2px;
}
`;

export const NATIVE_N64_ACHIEVEMENT_CONTROLS_CSS = `
${toolbar} {
  --ac-n64-control-face: linear-gradient(#373b3f, #2b2e31 72%, #282b2e);
  --ac-n64-control-edge: #5e6367;
  --ac-n64-blue: #8dbaff;
  --ac-n64-blue-fill: #2d4363;
  --ac-n64-green: #67be78;
  box-sizing: border-box;
  gap: .44rem .75rem;
  padding: .36rem .5rem;
  border: 1px solid #494d51;
  border-radius: .42rem;
  background: #282b2e;
  box-shadow: inset 0 1px #ffffff18, 0 1px 3px #0006;
}
${toolbar} > [${n64AchievementControls.switches}] {
  flex: 1 1 27rem;
  min-inline-size: 0;
  padding-inline-start: 0;
  gap: .18rem .72rem;
}
${toolbar} > [${n64AchievementControls.filters}] {
  flex: 0 1 auto;
  min-inline-size: 0;
  max-inline-size: 100%;
  align-items: center;
  gap: .38rem;
}
${filters} > * { min-inline-size: 0; max-inline-size: 100%; }
${toolbar} > [${n64AchievementControls.search}] {
  flex: 1 1 11rem;
  min-inline-size: min(100%, 11rem);
  max-inline-size: none;
}
${theme}[data-ac-native-achievement-layout="compact"] [${n64AchievementControls.switches}] {
  flex-basis: 100%;
}
${switches} > * { min-inline-size: 0; max-inline-size: 100%; min-block-size: 2rem; }
${switches} :is(label, span) { color: #efeeea; overflow-wrap: anywhere; }
${toggle} {
  --color-dull-8: #17191c;
  --color-accent-8: var(--ac-n64-green);
  flex: none;
}
${toggle} > :first-child { background: #17191c; box-shadow: inset 0 1px 2px #0009, inset 0 0 0 1px #767b80; }
${toggle}[aria-checked="true"] > :first-child {
  background: linear-gradient(#78c989, #4c9f61);
  box-shadow: inset 0 1px 2px #284d38, inset 0 0 0 1px #a5e0ac67;
}
${toggle} > :last-child { background-color: #e8e8e1; }
${toggle}:is(.gpfocus, :focus-visible) > :first-child { box-shadow: inset 0 0 0 2px var(--ac-n64-blue); }
${filter}, ${searchField} {
  box-sizing: border-box;
  min-block-size: 2.25rem;
  border: 1px solid var(--ac-n64-control-edge);
  border-radius: .34rem;
  color: #f1f0eb;
}
${filter} {
  padding-inline: .5rem;
  background: var(--ac-n64-control-face);
  box-shadow: inset 0 1px #ffffff1a, inset 0 -2px #16181a, 0 1px 2px #0004;
}
${filter}:is(.gpfocus, :focus-visible, [aria-expanded="true"]) {
  background: var(--ac-n64-blue-fill);
  border-color: var(--ac-n64-blue);
}
${searchField} {
  background: #191b1d;
  box-shadow: inset 0 2px 3px #0007, 0 1px #ffffff16;
}
${searchField}:is(.gpfocus, :focus-within) {
  background: #202a35;
  border-color: var(--ac-n64-blue);
}
${search} input[type="text"] { color: #f1f0ed; min-inline-size: 0; }
${search} input[type="text"]::placeholder { color: #c4c6c5; }
${option} {
  box-sizing: border-box;
  min-block-size: 2.25rem;
  border: 1px solid transparent;
  border-radius: .3rem;
  background-color: #282c30;
  color: #f1f0eb;
  white-space: normal;
  overflow-wrap: anywhere;
}
${option} > * { white-space: normal; }
${option}:is([data-selected="true"], [aria-selected="true"]) { background: #344c3b; box-shadow: inset 2px 0 #83d78e; }
${option}:is([data-focused="true"], .gpfocus, :focus-visible) {
  background: #2d4363;
  border-color: #8dbaff;
  box-shadow: inset 0 0 0 1px #8dbaff;
  color: #fff;
}
`;
