import type { LibrarySettings } from "./decky-library-settings";
import { renderSteamAchievementStyleToggle } from "./decky-native-steam-achievement-theme";
import { renderRpcs3StyleToggle, renderShadPs4StyleToggle, renderPs5StyleToggle } from "./decky-native-playstation-trophy-banner";
import { renderXeniaBladesToggle } from "./providers/xenia/achievements-style";
import { renderGogStyleToggle } from "./providers/gog/achievements-style";
import { renderXboxNetworkStyleToggle } from "./providers/xbox-network/achievements-style";
import { raThemes } from "./ac-ra-themes";

type Entry = Omit<LibrarySettings, "viewer"> & { label: string };
function entry(system: string, label: string, style: Entry["style"], stats = true, hidden = true): Entry {
  return { system, label, style, stats, hidden };
}

const retro = (id: string, name: string, render: Entry["style"]) =>
  entry("retroachievements:" + id, "RA · " + name, render, true, false);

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
  entry("rpcs3", "RPCS3", renderRpcs3StyleToggle),
  entry("shadps4", "shadPS4", renderShadPs4StyleToggle),
  entry("xenia", "Xenia", renderXeniaBladesToggle),
  ...raThemes.map(theme => retro(theme.id, theme.name, theme.render))
    .sort((a, b) => a.label.localeCompare(b.label)),
];
