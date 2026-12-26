import { ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY } from "../../core/settings";
import { APP_VERSION } from "../../generated/version";
import { achievementStyles, gamePageStyles } from "./decky-native-console-style-preference";
import { globalStatsSnapshot, readLibraryOption, prepareLibraryOption, prepareGlobalStatsPreference } from "./decky-native-achievement-global-stats";
import { preparePresetAppearance, readDeckySettings } from "./decky-settings";
import { milestoneEnabled, prepareMilestonePreference } from "./decky-milestones";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { type PreferenceChange, commitPreferenceChanges, deckyStorageKeysWithPrefix, readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export const presets = ["minimal", "standard", "enthusiast"] as const;
export type Preset = typeof presets[number];
const library = ["metadata", "raGameStats", "steamHunters", "steamHuntersProfile", "comparisons", "summaries"] as const;
export const fields = ["badge", "styles", "pages", "rates", ...library, "milestones", "backdrop"] as const;
type Flag = Exclude<typeof fields[number], "rates">;
export type PresetValues = Record<Flag, boolean> & { rates: Record<string, boolean> };
type Selection = Preset | "custom";
type State = { selected: Selection; previous?: { selected: Selection; values: PresetValues } };

const key = (viewer: string) => "ac-presets:v1:" + viewer;
const seen = (viewer: string) => key(viewer) + ":prompt";
export function presetPromptDue(viewer: string) {
  return readDeckyStorageText(seen(viewer)) === undefined
    && readDeckyStorageText(key(viewer)) === undefined
    && readDeckyStorageText(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY) === undefined
    && deckyStorageKeysWithPrefix("ac-presets:v1:").length === 0;
}
export function deferPresetPrompt(viewer: string) {
  return writeDeckyStorageTextPreservingExisting(seen(viewer), APP_VERSION);
}

export function readPresetValues(viewer: string): PresetValues {
  const settings = readDeckySettings();
  return {
    badge: settings.showGamePageAchievementBadge, backdrop: settings.steamToastBackdrop,
    styles: achievementStyles.read(), pages: gamePageStyles.read(),
    rates: globalStatsSnapshot(viewer), milestones: milestoneEnabled(),
    metadata: readLibraryOption(viewer, "metadata"),
    raGameStats: readLibraryOption(viewer, "raGameStats"),
    steamHunters: readLibraryOption(viewer, "steamHunters"),
    steamHuntersProfile: readLibraryOption(viewer, "steamHuntersProfile"),
    comparisons: readLibraryOption(viewer, "comparisons"), summaries: readLibraryOption(viewer, "summaries"),
  };
}

export function presetValues(name: Preset): PresetValues {
  const standard = name !== "minimal";
  const enthusiast = name === "enthusiast";
  return {
    badge: true, styles: standard, pages: standard, rates: { "*": standard },
    metadata: standard, raGameStats: standard, steamHunters: standard, steamHuntersProfile: enthusiast,
    milestones: standard, comparisons: standard, summaries: standard, backdrop: enthusiast,
  };
}

function systems(a: PresetValues, b: PresetValues) {
  return new Set([...Object.keys(a.rates), ...Object.keys(b.rates)]);
}
function rate(values: PresetValues, system: string) {
  return values.rates[system] ?? values.rates["*"]!;
}
export function presetChanges(current: PresetValues, target: PresetValues) {
  return fields.filter(field => field === "rates"
    ? [...systems(current, target)].some(id => rate(current, id) !== rate(target, id))
    : current[field] !== target[field]);
}

function selection(value: unknown): Selection {
  return presets.find(id => id === value) ?? "custom";
}
function valid(value: PresetValues | undefined): value is PresetValues {
  return !!value && fields.every(field => field === "rates"
    ? typeof value.rates?.["*"] === "boolean" && Object.values(value.rates).every(v => typeof v === "boolean")
    : typeof value[field] === "boolean");
}
// Fresh installs have the shared library options enabled but leave the
// optional toast background off. Keep the label separate from a chosen preset.
export function isDefaultPresetSetup(values: PresetValues) {
  return fields.every(field => field === "rates" ? Object.values(values.rates).every(Boolean)
    : values[field] === (field !== "backdrop"));
}

export function presetState(viewer: string, current: PresetValues): State {
  try {
    const saved: State = JSON.parse(readDeckyStorageText(key(viewer)) ?? "{}");
    const id = selection(saved.selected);
    const previous = saved.previous;
    // A restore point made before the RA row existed has no choice for it.
    if (previous?.values && previous.values.raGameStats === undefined) previous.values.raGameStats = current.raGameStats;
    return {
      selected: id !== "custom" && !presetChanges(current, presetValues(id)).length ? id : "custom",
      ...(previous && valid(previous.values) ? { previous: { selected: selection(previous.selected), values: previous.values } } : {}),
    };
  } catch { return { selected: "custom" }; }
}

// A denied storage enumeration must not turn a partial set of overrides into
// a valid preview. The settings panel stays usable and can retry the read.
export function readPresetSnapshot(viewer: string) {
  try {
    const values = readPresetValues(viewer);
    return { values, ...presetState(viewer, values) };
  } catch {
    return undefined;
  }
}

// Build an explicit write set. Never save a normalized settings snapshot over
// custom sounds, account preferences, or fields introduced by another build.
function preferenceChanges(viewer: string, current: PresetValues, target: PresetValues) {
  const changes: PreferenceChange[] = [];
  if (current.badge !== target.badge || current.backdrop !== target.backdrop) {
    changes.push(preparePresetAppearance(target.badge, target.backdrop));
  }
  if (current.styles !== target.styles) changes.push(achievementStyles.prepare(target.styles));
  if (current.pages !== target.pages) changes.push(gamePageStyles.prepare(target.pages));
  for (const field of library) {
    if (current[field] !== target[field]) changes.push(prepareLibraryOption(viewer, field, target[field]));
  }
  for (const system of systems(current, target)) {
    if (rate(current, system) !== rate(target, system)) {
      changes.push(prepareGlobalStatsPreference(viewer, system, rate(target, system)));
    }
  }
  if (target.milestones !== current.milestones) changes.push(prepareMilestonePreference("all", target.milestones));
  return changes;
}

let applying = false;
export function applyPreset(viewer: string, name: Preset | "restore", preview: PresetValues): boolean {
  if (applying || readDeckySteamShortcutViewer() !== viewer) return false;
  applying = true;
  try {
    const before = readPresetValues(viewer);
    if (presetChanges(before, preview).length) return false;
    const state = presetState(viewer, before);
    const target = name === "restore" ? state.previous : { selected: name, values: presetValues(name) };
    if (!target) return false;
    if (state.selected === name) return true;
    const next: State = {
      selected: target.selected,
      ...(name === "restore" ? {} : { previous: { selected: state.selected, values: before } }),
    };
    return commitPreferenceChanges([
      ...preferenceChanges(viewer, before, target.values),
      { key: key(viewer), value: JSON.stringify(next) },
      { key: seen(viewer), value: APP_VERSION },
    ]);
  } catch { return false; }
  finally { applying = false; }
}
