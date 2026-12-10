import { Navigation, QuickAccessTab } from "@decky/ui";
import type { NavigationPort } from "@core/platform";
import { getDeckyCompactParentDestination, readDeckyCompactNavigation, setDeckyCompactNavigation } from "./decky-compact-navigation";
import { openDeckyNativeProviderSettingsModal } from "./decky-native-provider-settings-modal";
import { openDeckyPluginSettingsModal } from "./decky-plugin-settings-modal";

export function openDeckyUpdatesFromNotification(): void {
  openDeckyPluginSettingsModal({ initialSection: "updates" });
}

export function createDeckyNavigationPort(): NavigationPort {
  return {
    go({ view, providerId, gameId, achievementId }) {
      if (view === "settings") {
        if (providerId === "steam" || providerId === "retroachievements") {
          openDeckyNativeProviderSettingsModal({ settingsProviders: [providerId] });
        } else if (providerId === "playstation") {
          openDeckyNativeProviderSettingsModal({ initialProvider: providerId });
        } else openDeckyPluginSettingsModal();
        return;
      }

      if (providerId !== undefined) {
        if (view === "achievement" && gameId !== undefined && achievementId !== undefined) {
          setDeckyCompactNavigation({ kind: "achievement", providerId, gameId, gameTitle: gameId, achievementId, parent: "provider-dashboard" });
        } else if (view === "game" && gameId !== undefined) {
          setDeckyCompactNavigation({ kind: "game", providerId, gameId, gameTitle: gameId });
        } else if (view === "achievement-history") {
          setDeckyCompactNavigation({ kind: "achievement-history", providerId });
        } else if (view === "completion-progress" && (providerId === "steam" || providerId === "retroachievements")) {
          setDeckyCompactNavigation({ kind: "all-games", providerId });
        } else {
          setDeckyCompactNavigation({ kind: "provider-dashboard", providerId });
        }
      }
      Navigation.OpenQuickAccessMenu(QuickAccessTab.Decky);
    },
    back() {
      const parent = getDeckyCompactParentDestination(readDeckyCompactNavigation());
      if (parent) setDeckyCompactNavigation(parent);
    },
  };
}
