import type { KeyValueStore } from "./platform";

export const ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY =
  "achievement-companion:settings";

export const ACHIEVEMENT_COMPANION_COUNT_OPTIONS = [3, 5, 7, 10] as const;

export type AchievementCompanionCount =
  (typeof ACHIEVEMENT_COMPANION_COUNT_OPTIONS)[number];

export const ACTIVITY_CALENDAR_WEEK_OPTIONS = [4, 6, 8, 10, 12] as const;
export type ActivityCalendarWeeks = (typeof ACTIVITY_CALENDAR_WEEK_OPTIONS)[number];

export const RECENT_ACTIVITY_INTERVAL_OPTIONS = ["7d", "14d", "30d", "12w", "12m"] as const;
export type RecentActivityInterval = (typeof RECENT_ACTIVITY_INTERVAL_OPTIONS)[number];

export function formatRecentActivityInterval(interval: RecentActivityInterval): string {
  if (interval === "7d") return "7 days";
  if (interval === "14d") return "14 days";
  if (interval === "30d") return "30 days";
  if (interval === "12w") return "12 weeks";
  return "12 months";
}

export type CompletionProgressFilter = "all" | "unfinished" | "beaten" | "mastered";
export type UpdateSourceKind = "production" | "local";
export type RetroAchievementsAchievementMode = "hardcore" | "softcore" | "both";
export const GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS = ["focus", "always", "hidden"] as const;
export type GamePageUpNextPreview = (typeof GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS)[number];

export const NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS = ["auto", "compact", "expanded"] as const;
export type NativeAchievementLayoutPreference = (typeof NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS)[number];

export const NATIVE_STEAM_LANGUAGE_OPTIONS = ["auto", "en", "de", "es", "pl", "ru"] as const;
export type NativeSteamLanguage = (typeof NATIVE_STEAM_LANGUAGE_OPTIONS)[number];
export const EMULATOR_TOAST_MODES = ["off", "ac", "steam"] as const;
export type EmulatorToastMode = (typeof EMULATOR_TOAST_MODES)[number];
// Keep the preview hidden and capture suspended while the recorder is being redesigned.
export const ACHIEVEMENT_CLIPS_AVAILABLE = false;
export const ACHIEVEMENT_CLIP_MODES = ["off", "all", "completion"] as const;
export const ACHIEVEMENT_CLIP_BEFORE_SECONDS = [10, 20, 30, 45, 60] as const;
export const ACHIEVEMENT_CLIP_AFTER_SECONDS = [0, 5, 10, 15] as const;
export const ACHIEVEMENT_CLIP_STORAGE_MB = [512, 1024, 2048, 4096] as const;
export interface AchievementClipPreferences {
  readonly mode: (typeof ACHIEVEMENT_CLIP_MODES)[number];
  readonly beforeSeconds: (typeof ACHIEVEMENT_CLIP_BEFORE_SECONDS)[number];
  readonly afterSeconds: (typeof ACHIEVEMENT_CLIP_AFTER_SECONDS)[number];
  readonly storageMb: (typeof ACHIEVEMENT_CLIP_STORAGE_MB)[number];
}
const defaultAchievementClips: AchievementClipPreferences = { mode: "off", beforeSeconds: 20, afterSeconds: 5, storageMb: 1024 };

export const EMULATOR_TOAST_SOUNDS = ["default", "chime", "custom", "silent"] as const;
export type EmulatorToastSound = (typeof EMULATOR_TOAST_SOUNDS)[number];
export const ACHIEVEMENT_COMPANION_THEME_OPTIONS = [
  "ac-arcade", "ac-aurora", "ac-blue", "ac-carbon", "ac-dune", "ac-ember", "ac-galaxy", "ac-grove",
  "ac-halloween", "ac-neon", "ac-onyx", "ac-paper", "ac-pocket-lcd", "ac-ra-classic", "ac-rosewood",
  "ac-solarized", "ac-steam",
  // "ac-steam-decky", // Paused while the native Quick Access theme is in development.
  "ac-terminal", "ac-velvet",
] as const;
export type AchievementCompanionTheme = (typeof ACHIEVEMENT_COMPANION_THEME_OPTIONS)[number] | "ac-steam-decky";

export const GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS = [
  "top-left",
  "top-center",
  "top-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] as const;

export type GamePageAchievementBadgePosition =
  (typeof GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS)[number];

export const GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS = ["small", "medium", "large"] as const;
export type GamePageAchievementBadgeSize =
  (typeof GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS)[number];
export const EMULATOR_TOAST_POSITIONS = ["default", ...GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS] as const;
export type EmulatorToastPosition = (typeof EMULATOR_TOAST_POSITIONS)[number];
export const EMULATOR_TOAST_SIZES = ["small", "medium", "large"] as const;
export type EmulatorToastSize = (typeof EMULATOR_TOAST_SIZES)[number];
export const EMULATOR_TOAST_CONSOLES = ["xenia", "rpcs3", "shadps4", "pcsx2"] as const;
export type EmulatorToastConsole = (typeof EMULATOR_TOAST_CONSOLES)[number];

export interface EmulatorToastPreferences {
  readonly style?: EmulatorToastConsole | undefined;
  readonly sound: EmulatorToastSound;
  readonly position: EmulatorToastPosition;
  readonly size: EmulatorToastSize;
  readonly customSoundName?: string;
  readonly completionSound?: EmulatorToastSound;
  readonly completionSoundName?: string;
}

const defaultEmulatorToastPreferences: EmulatorToastPreferences = { sound: "default", position: "default", size: "medium" };

export const GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS = ["classic", "minimal"] as const;
export type GamePageAchievementBadgeStyle =
  (typeof GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS)[number];

export const GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS = [
  "purple",
  "blue",
  "green",
  "gray",
  "cyan",
  "gold",
  "red",
] as const;

export type GamePageAchievementBadgeColor =
  (typeof GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS)[number];

export interface GamePageAchievementBadgeColors {
  readonly perfected: GamePageAchievementBadgeColor;
  readonly mastered: GamePageAchievementBadgeColor;
  readonly beaten: GamePageAchievementBadgeColor;
  readonly inProgress: GamePageAchievementBadgeColor;
}

export const DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS: GamePageAchievementBadgeColors = {
  perfected: "purple",
  mastered: "gold",
  beaten: "blue",
  inProgress: "gray",
};

export const DEFAULT_QAM_PROVIDER_ORDER = [
  "retroachievements", "steam", "playstation", "xbox-network", "xenia", "rpcs3", "shadps4", "gog",
] as const;
export type QamProviderId = typeof DEFAULT_QAM_PROVIDER_ORDER[number];

export function normalizeQamProviderOrder(value: unknown): readonly QamProviderId[] {
  if (!Array.isArray(value)) return DEFAULT_QAM_PROVIDER_ORDER;
  const saved = value.filter((id): id is QamProviderId => DEFAULT_QAM_PROVIDER_ORDER.some(provider => provider === id));
  return [...new Set([...saved, ...DEFAULT_QAM_PROVIDER_ORDER])];
}

export function reorderVisibleQamProviders(
  order: readonly QamProviderId[],
  visible: readonly QamProviderId[],
  provider: QamProviderId,
  direction: -1 | 1,
): readonly QamProviderId[] {
  const index = visible.indexOf(provider);
  const adjacent = index < 0 ? undefined : visible[index + direction];
  return adjacent === undefined ? order : order.map(id => id === provider ? adjacent : id === adjacent ? provider : id);
}

export interface AchievementCompanionSettings {
  readonly theme: AchievementCompanionTheme;
  readonly nativeSteamLanguage: NativeSteamLanguage;
  readonly nativeAchievementLayout: NativeAchievementLayoutPreference;
  readonly qamProviderOrder: readonly QamProviderId[];
  readonly emulatorToastMode: EmulatorToastMode;
  readonly steamToastBackdrop: boolean;
  readonly restoreSteamToast: boolean;
  readonly restoreSteamSound: boolean;
  readonly steamAchievementToastsEnabled: boolean;
  readonly steamAchievementToast: EmulatorToastPreferences;
  readonly achievementClips: AchievementClipPreferences;
  readonly allowShadPs4NotificationMute: boolean;
  readonly emulatorToastByConsole: Readonly<Record<EmulatorToastConsole, EmulatorToastPreferences>>;
  readonly recentAchievementsCount: AchievementCompanionCount;
  readonly recentlyPlayedCount: AchievementCompanionCount;
  readonly showCompletionProgressSubsets: boolean;
  readonly defaultCompletionProgressFilter: CompletionProgressFilter;
  readonly showGamePageAchievementBadge: boolean;
  readonly gamePageUpNextPreview: GamePageUpNextPreview;
  readonly gamePageUpNextDescription: GamePageUpNextPreview;
  readonly gamePageAchievementBadgeStyle: GamePageAchievementBadgeStyle;
  readonly gamePageAchievementBadgeSize: GamePageAchievementBadgeSize;
  readonly gamePageAchievementBadgePosition: GamePageAchievementBadgePosition;
  readonly gamePageAchievementBadgeColors: GamePageAchievementBadgeColors;
  readonly steamCompactActivityCalendarWeeks: ActivityCalendarWeeks;
  readonly steamHuntersPersonalDataEnabled: boolean;
  readonly retroAchievementsCompactActivityCalendarWeeks: ActivityCalendarWeeks;
  readonly retroAchievementsAchievementMode: RetroAchievementsAchievementMode;
  readonly automaticUpdateChecks: boolean;
  readonly updateSource: UpdateSourceKind;
  readonly localUpdateManifestUrl: string;
  readonly lastUpdateCheckedAt?: number;
  readonly lastNotifiedUpdateVersion?: string;
}

export const DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS: AchievementCompanionSettings = {
  theme: "ac-blue",
  nativeSteamLanguage: "auto",
  nativeAchievementLayout: "auto",
  qamProviderOrder: DEFAULT_QAM_PROVIDER_ORDER,
  emulatorToastMode: "off",
  steamToastBackdrop: false,
  restoreSteamToast: false,
  restoreSteamSound: false,
  steamAchievementToastsEnabled: false,
  steamAchievementToast: defaultEmulatorToastPreferences,
  achievementClips: defaultAchievementClips,
  allowShadPs4NotificationMute: false,
  emulatorToastByConsole: {
    xenia: defaultEmulatorToastPreferences, rpcs3: defaultEmulatorToastPreferences, shadps4: defaultEmulatorToastPreferences,
    pcsx2: defaultEmulatorToastPreferences,
  },
  recentAchievementsCount: 5,
  recentlyPlayedCount: 5,
  showCompletionProgressSubsets: true,
  defaultCompletionProgressFilter: "all",
  showGamePageAchievementBadge: true,
  gamePageUpNextPreview: "focus",
  gamePageUpNextDescription: "focus",
  gamePageAchievementBadgeStyle: "classic",
  gamePageAchievementBadgeSize: "small",
  gamePageAchievementBadgePosition: "top-left",
  gamePageAchievementBadgeColors: DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS,
  steamCompactActivityCalendarWeeks: 8,
  steamHuntersPersonalDataEnabled: true,
  retroAchievementsCompactActivityCalendarWeeks: 8,
  retroAchievementsAchievementMode: "both",
  automaticUpdateChecks: true,
  updateSource: "production",
  localUpdateManifestUrl: "",
};

export const APPEARANCE_SETTING_KEYS = [
  "theme", "nativeAchievementLayout", "showGamePageAchievementBadge", "gamePageAchievementBadgeStyle",
  "gamePageAchievementBadgeSize", "gamePageAchievementBadgePosition",
  "gamePageUpNextPreview", "gamePageUpNextDescription", "gamePageAchievementBadgeColors",
] as const satisfies readonly (keyof AchievementCompanionSettings)[];

/** Patch only appearance fields, including records written by a compatible newer version. */
export function withDefaultAppearanceSettings(value: unknown): Record<string, unknown> {
  const current = isRecord(value) ? value : {};
  const next = { ...current };
  for (const key of APPEARANCE_SETTING_KEYS) next[key] = DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS[key];
  next["gamePageAchievementBadgeColors"] = {
    ...(isRecord(current["gamePageAchievementBadgeColors"]) ? current["gamePageAchievementBadgeColors"] : {}),
    ...DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.gamePageAchievementBadgeColors,
  };
  return next;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeCount(value: unknown, fallback: AchievementCompanionCount): AchievementCompanionCount {
  return ACHIEVEMENT_COMPANION_COUNT_OPTIONS.includes(value as AchievementCompanionCount)
    ? (value as AchievementCompanionCount)
    : fallback;
}

function normalizeTheme(value: unknown): AchievementCompanionTheme {
  return ACHIEVEMENT_COMPANION_THEME_OPTIONS.find((theme) => theme === value) ?? DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.theme;
}

function normalizeActivityCalendarWeeks(value: unknown, fallback: ActivityCalendarWeeks): ActivityCalendarWeeks {
  return ACTIVITY_CALENDAR_WEEK_OPTIONS.includes(value as ActivityCalendarWeeks)
    ? (value as ActivityCalendarWeeks)
    : fallback;
}

function normalizeCompletionProgressFilter(
  value: unknown,
  fallback: CompletionProgressFilter,
): CompletionProgressFilter {
  return value === "all" || value === "unfinished" || value === "beaten" || value === "mastered"
    ? value
    : fallback;
}

function normalizeUpdateSource(value: unknown): UpdateSourceKind {
  return value === "local" ? "local" : "production";
}

function normalizeRetroAchievementsAchievementMode(value: unknown): RetroAchievementsAchievementMode {
  return value === "hardcore" || value === "softcore" ? value : "both";
}

function normalizeOptionalTimestamp(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function normalizeGamePageAchievementBadgePosition(
  value: unknown,
  fallback: GamePageAchievementBadgePosition,
): GamePageAchievementBadgePosition {
  return GAME_PAGE_ACHIEVEMENT_BADGE_POSITION_OPTIONS.includes(value as GamePageAchievementBadgePosition)
    ? (value as GamePageAchievementBadgePosition)
    : fallback;
}

function normalizeGamePageAchievementBadgeSize(value: unknown): GamePageAchievementBadgeSize {
  return GAME_PAGE_ACHIEVEMENT_BADGE_SIZE_OPTIONS.includes(value as GamePageAchievementBadgeSize)
    ? value as GamePageAchievementBadgeSize
    : "large";
}

function normalizeGamePageAchievementBadgeStyle(value: unknown): GamePageAchievementBadgeStyle {
  return GAME_PAGE_ACHIEVEMENT_BADGE_STYLE_OPTIONS.includes(value as GamePageAchievementBadgeStyle)
    ? value as GamePageAchievementBadgeStyle
    : "classic";
}

function normalizeGamePageAchievementBadgeColor(
  value: unknown,
  fallback: GamePageAchievementBadgeColor,
): GamePageAchievementBadgeColor {
  return GAME_PAGE_ACHIEVEMENT_BADGE_COLOR_OPTIONS.includes(value as GamePageAchievementBadgeColor)
    ? (value as GamePageAchievementBadgeColor)
    : fallback;
}

function normalizeGamePageAchievementBadgeColors(value: unknown): GamePageAchievementBadgeColors {
  if (!isRecord(value)) {
    return DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS;
  }

  return {
    perfected: normalizeGamePageAchievementBadgeColor(
      value["perfected"],
      DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS.perfected,
    ),
    mastered: normalizeGamePageAchievementBadgeColor(
      value["mastered"],
      DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS.mastered,
    ),
    beaten: normalizeGamePageAchievementBadgeColor(
      value["beaten"],
      DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS.beaten,
    ),
    inProgress: normalizeGamePageAchievementBadgeColor(
      value["inProgress"],
      DEFAULT_GAME_PAGE_ACHIEVEMENT_BADGE_COLORS.inProgress,
    ),
  };
}

function normalizeEmulatorToastPreferences(value: unknown): EmulatorToastPreferences {
  if (!isRecord(value)) return defaultEmulatorToastPreferences;
  const soundName = normalizeOptionalString(value["customSoundName"]);
  const completionSound = EMULATOR_TOAST_SOUNDS.find(option => option === value["completionSound"]);
  const completionSoundName = normalizeOptionalString(value["completionSoundName"]);
  const style = EMULATOR_TOAST_CONSOLES.find(option => option === value["style"]);
  return {
    sound: EMULATOR_TOAST_SOUNDS.find(option => option === value["sound"]) ?? defaultEmulatorToastPreferences.sound,
    position: EMULATOR_TOAST_POSITIONS.find(option => option === value["position"]) ?? defaultEmulatorToastPreferences.position,
    size: EMULATOR_TOAST_SIZES.find(option => option === value["size"]) ?? defaultEmulatorToastPreferences.size,
    ...(style === undefined ? {} : { style }),
    ...(soundName === undefined ? {} : { customSoundName: soundName.slice(0, 255) }),
    ...(completionSound === undefined ? {} : { completionSound }),
    ...(completionSoundName === undefined ? {} : { completionSoundName: completionSoundName.slice(0, 255) }),
  };
}

export function normalizeAchievementCompanionSettings(
  value: unknown,
): AchievementCompanionSettings {
  if (!isRecord(value)) {
    return DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  }

  const lastUpdateCheckedAt = normalizeOptionalTimestamp(value["lastUpdateCheckedAt"]);
  const lastNotifiedUpdateVersion = normalizeOptionalString(value["lastNotifiedUpdateVersion"]);
  const consoleToasts = value["emulatorToastByConsole"];
  const clips = isRecord(value["achievementClips"]) ? value["achievementClips"] : {};
  const legacyToast = normalizeEmulatorToastPreferences({
    sound: value["emulatorToastSound"],
    position: value["emulatorToastPosition"],
    size: value["emulatorToastSize"],
    customSoundName: value["emulatorToastCustomSoundName"],
  });

  return {
    theme: normalizeTheme(value["theme"]),
    nativeAchievementLayout: NATIVE_ACHIEVEMENT_LAYOUT_OPTIONS.find(option => option === value["nativeAchievementLayout"])
      ?? DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.nativeAchievementLayout,
    nativeSteamLanguage: NATIVE_STEAM_LANGUAGE_OPTIONS.find((option) => option === value["nativeSteamLanguage"])
      ?? DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.nativeSteamLanguage,
    qamProviderOrder: normalizeQamProviderOrder(value["qamProviderOrder"]),
    emulatorToastMode: EMULATOR_TOAST_MODES.find((option) => option === value["emulatorToastMode"])
      ?? DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.emulatorToastMode,
    achievementClips: {
      mode: ACHIEVEMENT_CLIP_MODES.find(option => option === clips["mode"]) ?? defaultAchievementClips.mode,
      beforeSeconds: ACHIEVEMENT_CLIP_BEFORE_SECONDS.find(option => option === clips["beforeSeconds"]) ?? defaultAchievementClips.beforeSeconds,
      afterSeconds: ACHIEVEMENT_CLIP_AFTER_SECONDS.find(option => option === clips["afterSeconds"]) ?? defaultAchievementClips.afterSeconds,
      storageMb: ACHIEVEMENT_CLIP_STORAGE_MB.find(option => option === clips["storageMb"]) ?? defaultAchievementClips.storageMb,
    },
    allowShadPs4NotificationMute: value["allowShadPs4NotificationMute"] === true,
    steamToastBackdrop: value["steamToastBackdrop"] === true,
    restoreSteamToast: value["restoreSteamToast"] === true,
    restoreSteamSound: value["restoreSteamSound"] === true,
    steamAchievementToastsEnabled: value["steamAchievementToastsEnabled"] === true,
    steamAchievementToast: normalizeEmulatorToastPreferences(value["steamAchievementToast"]),
    emulatorToastByConsole: isRecord(consoleToasts) ? {
      xenia: normalizeEmulatorToastPreferences(consoleToasts["xenia"]),
      rpcs3: normalizeEmulatorToastPreferences(consoleToasts["rpcs3"]),
      shadps4: normalizeEmulatorToastPreferences(consoleToasts["shadps4"]),
      pcsx2: normalizeEmulatorToastPreferences(consoleToasts["pcsx2"]),
    } : { xenia: legacyToast, rpcs3: legacyToast, shadps4: defaultEmulatorToastPreferences, pcsx2: defaultEmulatorToastPreferences },
    recentAchievementsCount: normalizeCount(
      value["recentAchievementsCount"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.recentAchievementsCount,
    ),
    recentlyPlayedCount: normalizeCount(
      value["recentlyPlayedCount"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.recentlyPlayedCount,
    ),
    showCompletionProgressSubsets:
      typeof value["showCompletionProgressSubsets"] === "boolean"
        ? value["showCompletionProgressSubsets"]
        : DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.showCompletionProgressSubsets,
    defaultCompletionProgressFilter: normalizeCompletionProgressFilter(
      value["defaultCompletionProgressFilter"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.defaultCompletionProgressFilter,
    ),
    showGamePageAchievementBadge:
      typeof value["showGamePageAchievementBadge"] === "boolean"
        ? value["showGamePageAchievementBadge"]
        : DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.showGamePageAchievementBadge,
    gamePageAchievementBadgeStyle: normalizeGamePageAchievementBadgeStyle(
      value["gamePageAchievementBadgeStyle"],
    ),
    gamePageUpNextPreview: GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS.includes(value["gamePageUpNextPreview"] as GamePageUpNextPreview)
      ? value["gamePageUpNextPreview"] as GamePageUpNextPreview : "focus",
    gamePageUpNextDescription: GAME_PAGE_UP_NEXT_PREVIEW_OPTIONS.includes(value["gamePageUpNextDescription"] as GamePageUpNextPreview)
      ? value["gamePageUpNextDescription"] as GamePageUpNextPreview : "focus",
    // A saved record predating size must retain the original 292×74 badge.
    gamePageAchievementBadgeSize: normalizeGamePageAchievementBadgeSize(value["gamePageAchievementBadgeSize"]),
    gamePageAchievementBadgePosition: normalizeGamePageAchievementBadgePosition(
      value["gamePageAchievementBadgePosition"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.gamePageAchievementBadgePosition,
    ),
    gamePageAchievementBadgeColors: normalizeGamePageAchievementBadgeColors(
      value["gamePageAchievementBadgeColors"],
    ),
    steamCompactActivityCalendarWeeks: normalizeActivityCalendarWeeks(
      value["steamCompactActivityCalendarWeeks"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.steamCompactActivityCalendarWeeks,
    ),
    steamHuntersPersonalDataEnabled:
      typeof value["steamHuntersPersonalDataEnabled"] === "boolean"
        ? value["steamHuntersPersonalDataEnabled"]
        : DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.steamHuntersPersonalDataEnabled,
    retroAchievementsCompactActivityCalendarWeeks: normalizeActivityCalendarWeeks(
      value["retroAchievementsCompactActivityCalendarWeeks"],
      DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.retroAchievementsCompactActivityCalendarWeeks,
    ),
    retroAchievementsAchievementMode: normalizeRetroAchievementsAchievementMode(
      value["retroAchievementsAchievementMode"],
    ),
    automaticUpdateChecks:
      typeof value["automaticUpdateChecks"] === "boolean"
        ? value["automaticUpdateChecks"]
        : DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.automaticUpdateChecks,
    updateSource: normalizeUpdateSource(value["updateSource"]),
    localUpdateManifestUrl:
      typeof value["localUpdateManifestUrl"] === "string"
        ? value["localUpdateManifestUrl"].trim()
        : DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS.localUpdateManifestUrl,
    ...(lastUpdateCheckedAt !== undefined
      ? { lastUpdateCheckedAt }
      : {}),
    ...(lastNotifiedUpdateVersion !== undefined
      ? { lastNotifiedUpdateVersion }
      : {}),
  };
}

export function parseAchievementCompanionSettings(
  rawValue: string | undefined,
): AchievementCompanionSettings {
  if (rawValue === undefined) {
    return DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  }

  try {
    return normalizeAchievementCompanionSettings(JSON.parse(rawValue));
  } catch {
    return DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  }
}

export function serializeAchievementCompanionSettings(
  settings: AchievementCompanionSettings,
): string {
  return JSON.stringify(settings);
}

export async function loadAchievementCompanionSettings(
  store: KeyValueStore | undefined,
): Promise<AchievementCompanionSettings> {
  if (store === undefined) {
    return DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  }

  try {
    return parseAchievementCompanionSettings(await store.read(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY));
  } catch {
    return DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
  }
}

export async function saveAchievementCompanionSettings(
  store: KeyValueStore | undefined,
  settings: AchievementCompanionSettings,
): Promise<boolean> {
  if (store === undefined) {
    return false;
  }

  try {
    await store.write(
      ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY,
      serializeAchievementCompanionSettings(settings),
    );
    return true;
  } catch {
    return false;
  }
}

export function formatCompletionProgressFilterLabel(
  filter: CompletionProgressFilter,
): string {
  if (filter === "all") {
    return "All";
  }

  if (filter === "unfinished") {
    return "Unfinished";
  }

  if (filter === "beaten") {
    return "Beaten";
  }

  return "Mastered";
}
