import { useMemo, useSyncExternalStore } from "react";
import type { KeyValueStore } from "@core/platform";
import {
  ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY,
  DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS,
  loadAchievementCompanionSettings,
  normalizeAchievementCompanionSettings,
  parseAchievementCompanionSettings,
  saveAchievementCompanionSettings,
  serializeAchievementCompanionSettings,
  withDefaultAppearanceSettings,
  type AchievementCompanionSettings,
} from "@core/settings";
import {
  type PreferenceChange,
  readDeckyStorageText,
  removeDeckyStorageTextPreservingExisting,
  writeDeckyStorageTextPreservingExisting,
} from "./storage";
import { publishDeckyRaNativeAchievementInvalidation } from "./decky-ra-native-achievement-invalidation";

let deckySettingsRevision = 0;
let cachedDeckySettingsText: string | undefined;
const deckySettingsListeners = new Set<() => void>();

function notifyDeckySettingsChanged(): void {
  deckySettingsRevision += 1;

  for (const listener of deckySettingsListeners) {
    listener();
  }
}

export function subscribeDeckySettings(listener: () => void): () => void {
  deckySettingsListeners.add(listener);
  return () => {
    deckySettingsListeners.delete(listener);
  };
}

function readDeckySettingsText(): string | undefined {
  return cachedDeckySettingsText ?? readDeckyStorageText(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY);
}

export function readDeckySettings(): AchievementCompanionSettings {
  return parseAchievementCompanionSettings(readDeckySettingsText());
}

/** Personal SteamHunters lookups are optional; shared game/community data is separate. */
export function isDeckySteamHuntersPersonalDataEnabled(): boolean {
  return readDeckySettings().steamHuntersPersonalDataEnabled;
}

export function useDeckySettings(): AchievementCompanionSettings {
  const revision = useSyncExternalStore(
    subscribeDeckySettings,
    () => deckySettingsRevision,
    () => deckySettingsRevision,
  );

  return useMemo(() => readDeckySettings(), [revision]);
}

/** Read the raw record at apply time, since the startup cache is normalized. */
export function preparePresetAppearance(badge: boolean, backdrop: boolean): PreferenceChange {
  const key = ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY;
  const raw: unknown = JSON.parse(readDeckyStorageText(key) ?? "{}");
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw Error("Invalid settings");
  const value = JSON.stringify({ ...raw, showGamePageAchievementBadge: badge, steamToastBackdrop: backdrop });
  return { key, value, cache: () => { cachedDeckySettingsText = value; }, notify: notifyDeckySettingsChanged };
}

export function createDeckySettingsStore(): KeyValueStore {
  return {
    async read(key: string): Promise<string | undefined> {
      if (key !== ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY) {
        return undefined;
      }

      return readDeckySettingsText();
    },

    async write(key: string, value: string): Promise<void> {
      if (key !== ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY) {
        return;
      }

      const previousMode = readDeckySettings().retroAchievementsAchievementMode;
      if (!writeDeckyStorageTextPreservingExisting(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY, value)) {
        throw new Error("Unable to save settings in the preferred storage.");
      }
      cachedDeckySettingsText = value;
      notifyDeckySettingsChanged();
      if (previousMode !== readDeckySettings().retroAchievementsAchievementMode) {
        publishDeckyRaNativeAchievementInvalidation("achievement-mode-changed");
      }
    },

    async delete(key: string): Promise<void> {
      if (key !== ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY) {
        return;
      }

      const previousMode = readDeckySettings().retroAchievementsAchievementMode;
      if (!removeDeckyStorageTextPreservingExisting(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY)) {
        throw new Error("Unable to clear settings in the preferred storage.");
      }
      cachedDeckySettingsText = undefined;
      notifyDeckySettingsChanged();
      if (previousMode !== readDeckySettings().retroAchievementsAchievementMode) {
        publishDeckyRaNativeAchievementInvalidation("achievement-mode-changed");
      }
    },
  };
}

export async function loadDeckySettings(): Promise<AchievementCompanionSettings> {
  const settings = await loadAchievementCompanionSettings(createDeckySettingsStore());
  cachedDeckySettingsText = serializeAchievementCompanionSettings(settings);
  return normalizeAchievementCompanionSettings(settings);
}

export async function saveDeckySettings(
  settings: AchievementCompanionSettings,
): Promise<boolean> {
  const wroteSettings = await saveAchievementCompanionSettings(
    createDeckySettingsStore(),
    settings,
  );
  return wroteSettings;
}

/** Read at confirmation time; keep unrelated and unknown persisted fields verbatim. */
export async function resetDeckyAppearanceSettings(): Promise<boolean> {
  let current: unknown;
  try { current = JSON.parse(readDeckyStorageText(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY) ?? readDeckySettingsText() ?? "{}"); } catch { current = {}; }
  try {
    await createDeckySettingsStore().write(ACHIEVEMENT_COMPANION_SETTINGS_STORAGE_KEY, JSON.stringify(withDefaultAppearanceSettings(current)));
    return true;
  } catch { return false; }
}

export const defaultDeckySettings = DEFAULT_ACHIEVEMENT_COMPANION_SETTINGS;
