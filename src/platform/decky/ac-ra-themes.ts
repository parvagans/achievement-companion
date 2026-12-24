import type { NativeRetroAchievementsProjection } from "./decky-native-retroachievements-projection";
import { nativeNintendoAchievementThemes } from "./decky-native-nintendo-achievements";
import { nativeHandheldThemes } from "./decky-native-handheld-achievements";
import {
  isNativeN64AchievementPlatform, NativeN64AchievementSummary,
  n64AchievementStylePreference, renderN64StyleToggle,
} from "./decky-native-n64-achievements";
import {
  isNativeSnesAchievementPlatform, NativeSnesAchievementSummary,
  snesAchievementStylePreference, renderSnesStyleToggle,
} from "./decky-native-snes-achievements";
import {
  isNativeNesAchievementPlatform, NativeNesAchievementSummary,
  nesAchievementStylePreference, renderNesStyleToggle,
} from "./decky-native-nes-achievements";
import {
  isNativePs1AchievementPlatform, NativePs1AchievementSummary,
  ps1AchievementStylePreference, renderPs1StyleToggle,
} from "./decky-native-ps1-achievements";
import {
  isNativePs2AchievementPlatform, NativePs2AchievementSummary,
  ps2AchievementStylePreference, renderPs2StyleToggle,
} from "./decky-native-ps2-achievements";
import {
  isNativeGenesisAchievementPlatform, NativeGenesisAchievementSummary,
  genesisAchievementStylePreference, renderGenesisStyleToggle,
} from "./decky-native-genesis-achievements";
import {
  isNativeDreamcastAchievementPlatform, NativeDreamcastAchievementSummary,
  dreamcastAchievementStylePreference, renderDreamcastStyleToggle,
} from "./decky-native-dreamcast-achievements";

// Library, overlay, game page, and Plugin Settings must agree on the system,
// including when Steam has only supplied the console name so far.
const names = {
  gb: "Game Boy", gbc: "Game Boy Color", gba: "Game Boy Advance", gamecube: "GameCube",
  nds: "Nintendo DS", wii: "Wii", psp: "PSP",
};

export const raThemes = [
  {
    platform: "n64", id: "2", name: "Nintendo 64", matches: isNativeN64AchievementPlatform,
    preference: n64AchievementStylePreference, Summary: NativeN64AchievementSummary, render: renderN64StyleToggle,
  },
  {
    platform: "snes", id: "3", name: "SNES", matches: isNativeSnesAchievementPlatform,
    preference: snesAchievementStylePreference, Summary: NativeSnesAchievementSummary, render: renderSnesStyleToggle,
  },
  {
    platform: "nes", id: "7", name: "NES", matches: isNativeNesAchievementPlatform,
    preference: nesAchievementStylePreference, Summary: NativeNesAchievementSummary, render: renderNesStyleToggle,
  },
  {
    platform: "ps1", id: "12", name: "PlayStation", matches: isNativePs1AchievementPlatform,
    preference: ps1AchievementStylePreference, Summary: NativePs1AchievementSummary, render: renderPs1StyleToggle,
  },
  {
    platform: "ps2", id: "21", name: "PlayStation 2", matches: isNativePs2AchievementPlatform,
    preference: ps2AchievementStylePreference, Summary: NativePs2AchievementSummary, render: renderPs2StyleToggle,
  },
  {
    platform: "genesis", id: "1", name: "Genesis / Mega Drive", matches: isNativeGenesisAchievementPlatform,
    preference: genesisAchievementStylePreference, Summary: NativeGenesisAchievementSummary, render: renderGenesisStyleToggle,
  },
  {
    platform: "dreamcast", id: "40", name: "Dreamcast", matches: isNativeDreamcastAchievementPlatform,
    preference: dreamcastAchievementStylePreference, Summary: NativeDreamcastAchievementSummary, render: renderDreamcastStyleToggle,
  },
  ...[...nativeNintendoAchievementThemes, ...nativeHandheldThemes].map(theme =>
    ({ ...theme, name: names[theme.platform] })),
] as const;

type Theme = typeof raThemes[number];
type Platform = Theme["platform"];
type Identity = Pick<NativeRetroAchievementsProjection, "platformId" | "platformLabel">;
const byId = new Map<string, Theme>(raThemes.map(theme => [theme.id, theme]));
export const raPreferences = Object.fromEntries(raThemes.map(theme => [theme.platform, theme.preference])) as
  Record<Platform, Theme["preference"]>;

export function findNativeRaConsoleTheme(projection: Identity) {
  return projection.platformId === undefined
    ? raThemes.find(theme => theme.matches(projection))
    : byId.get(projection.platformId);
}

export function readThemedRaPlatform(projection: Identity | undefined) {
  return projection && findNativeRaConsoleTheme(projection)?.platform;
}

export function readThemedRaToolbarPreference(theme: Platform) {
  return raPreferences[theme].read();
}

export function subscribeThemedRaToolbarPreferences(listener: () => void) {
  const unsubscribe = raThemes.map(({ preference }) => preference.subscribe(listener));
  return () => { for (const stop of unsubscribe) stop(); };
}
