let pluginSettingsExpanded = false;
let themeSettingsExpanded = false;
let gamePageBadgeSettingsExpanded = false;
let emulatorToastSettingsExpanded = false;
let achievementClipSettingsExpanded = false;
let languageSettingsExpanded = false;
let updatesExpanded = false;

export function readDeckyUpdatesExpanded(): boolean {
  return updatesExpanded;
}

export function writeDeckyUpdatesExpanded(expanded: boolean): void {
  updatesExpanded = expanded;
}

export function readDeckyPluginSettingsExpanded(): boolean {
  return pluginSettingsExpanded;
}

export function writeDeckyPluginSettingsExpanded(expanded: boolean): void {
  pluginSettingsExpanded = expanded;
}

export function readDeckyThemeSettingsExpanded(): boolean {
  return themeSettingsExpanded;
}

export function writeDeckyThemeSettingsExpanded(expanded: boolean): void {
  themeSettingsExpanded = expanded;
}

/** Preserve provider-menu disclosure state across native modal remounts. */
export function readDeckyGamePageBadgeSettingsExpanded(): boolean {
  return gamePageBadgeSettingsExpanded;
}

export function writeDeckyGamePageBadgeSettingsExpanded(expanded: boolean): void {
  gamePageBadgeSettingsExpanded = expanded;
}

export function readDeckyEmulatorToastSettingsExpanded(): boolean {
  return emulatorToastSettingsExpanded;
}

export function writeDeckyEmulatorToastSettingsExpanded(expanded: boolean): void {
  emulatorToastSettingsExpanded = expanded;
}

export function readDeckyAchievementClipSettingsExpanded(): boolean {
  return achievementClipSettingsExpanded;
}

export function writeDeckyAchievementClipSettingsExpanded(expanded: boolean): void {
  achievementClipSettingsExpanded = expanded;
}

export function readDeckyLanguageSettingsExpanded(): boolean {
  return languageSettingsExpanded;
}

export function writeDeckyLanguageSettingsExpanded(expanded: boolean): void {
  languageSettingsExpanded = expanded;
}

/** A genuinely new compact session starts with optional settings collapsed. */
export function resetDeckyProviderMenuSessionState(): void {
  updatesExpanded = false;
  pluginSettingsExpanded = false;
  themeSettingsExpanded = false;
  gamePageBadgeSettingsExpanded = false;
  emulatorToastSettingsExpanded = false;
  achievementClipSettingsExpanded = false;
  languageSettingsExpanded = false;
}
