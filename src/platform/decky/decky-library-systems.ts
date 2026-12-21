import type { LibrarySettings } from "./decky-library-settings";
import { renderSteamAchievementStyleToggle } from "./decky-native-steam-achievement-theme";
import { renderRpcs3StyleToggle, renderShadPs4StyleToggle, renderPs5StyleToggle } from "./decky-native-playstation-trophy-banner";
import { renderXeniaBladesToggle } from "./providers/xenia/achievements-style";
import { renderGogStyleToggle } from "./providers/gog/achievements-style";
import { renderXboxNetworkStyleToggle } from "./providers/xbox-network/achievements-style";
import { nativeHandheldThemes } from "./decky-native-handheld-achievements";
import { nativeNintendoAchievementThemes } from "./decky-native-nintendo-achievements";
import { renderGenesisStyleToggle } from "./decky-native-genesis-achievements";
import { renderDreamcastStyleToggle } from "./decky-native-dreamcast-achievements";
import { renderN64StyleToggle } from "./decky-native-n64-achievements";
import { renderNesStyleToggle } from "./decky-native-nes-achievements";
import { renderSnesStyleToggle } from "./decky-native-snes-achievements";
import { renderPs1StyleToggle } from "./decky-native-ps1-achievements";
import { renderPs2StyleToggle } from "./decky-native-ps2-achievements";

type Entry = Omit<LibrarySettings, "viewer"> & { label: string };
function entry(system: string, label: string, style: Entry["style"], stats = true, hidden = true): Entry {
  return { system, label, style, stats, hidden };
}

const retro = (id: string, name: string, render: Entry["style"]) =>
  entry("retroachievements:" + id, "RA · " + name, render, true, false);
const names: Record<string, string> = {
  "4": "Game Boy", "5": "Game Boy Advance", "6": "Game Boy Color", "16": "GameCube",
  "18": "Nintendo DS", "19": "Wii", "41": "PSP",
};

// Use the same renderers and storage scopes as the native library and overlay.
export const librarySystems = [
  entry("steam", "Steam", renderSteamAchievementStyleToggle),
  entry("gog", "GOG", renderGogStyleToggle, false),
  entry("psn:PS3", "PSN · PS3", renderRpcs3StyleToggle),
  entry("psn:PS4", "PSN · PS4", renderShadPs4StyleToggle),
  entry("psn:PS5", "PSN · PS5", renderPs5StyleToggle),
  entry("psn:PSVITA", "PSN · PS Vita", undefined),
  entry("xbox-network:xbox-360", "Xbox Network · 360", renderXboxNetworkStyleToggle),
  entry("xbox-network:xbox-one", "Xbox Network · One", renderXboxNetworkStyleToggle),
  entry("xbox-network:xbox-series", "Xbox Network · Series X|S", renderXboxNetworkStyleToggle),
  entry("xbox-network:pc", "Xbox Network · PC", renderXboxNetworkStyleToggle),
  entry("rpcs3", "RPCS3", renderRpcs3StyleToggle, false),
  entry("shadps4", "shadPS4", renderShadPs4StyleToggle, false),
  entry("xenia", "Xenia", renderXeniaBladesToggle, false),
  ...[
    retro("1", "Genesis / Mega Drive", renderGenesisStyleToggle),
    retro("2", "Nintendo 64", renderN64StyleToggle),
    retro("3", "SNES", renderSnesStyleToggle),
    retro("7", "NES", renderNesStyleToggle),
    retro("12", "PlayStation", renderPs1StyleToggle),
    retro("21", "PlayStation 2", renderPs2StyleToggle),
    retro("40", "Dreamcast", renderDreamcastStyleToggle),
    ...[...nativeHandheldThemes, ...nativeNintendoAchievementThemes].map(theme =>
      retro(theme.id, names[theme.id] ?? theme.id, theme.render)),
  ].sort((a, b) => a.label.localeCompare(b.label)),
];
