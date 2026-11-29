import { SHOW_NATIVE_LOCAL_GAME_INFO } from "./decky-native-local-game-info";

/** Player-facing changes in v0.43.0 and retained hotfix notes. */
export const WHATS_NEW_SECTIONS = [
  {
    title: "Overview",
    items: [
      "See local PlayStation 3, PlayStation 4, and Xbox 360 progress directly on supported Steam library shortcuts.",
      "Open Your Stuff, the Achievements icon beside Play, or the Classic or Minimal badge. Local progress works offline after the emulator initializes the game's data.",
    ],
  },
  {
    title: "PlayStation",
    items: [
      "View RPCS3 and shadPS4 trophies with grades, unlock dates, and available artwork. The game-page badge shows Platinum when you earn a platinum trophy.",
      "Browse separate trophy groups on supported PlayStation 4 games.",
    ],
  },
  {
    title: "Xbox 360",
    items: [
      "View local Xenia Canary achievements, Gamerscore, and available earned artwork on supported EmuDeck disc ISO and direct XEX2 shortcuts.",
    ],
  },
  ...(SHOW_NATIVE_LOCAL_GAME_INFO ? [{
    title: "Game Info",
    items: [
      "Open Steam's Game Info tab on a supported console shortcut to see its title ID, media format, and available version and artwork.",
    ],
  }] as const : []),
  {
    title: "Hotfix",
    items: [
      "The v0.41.1 hotfix restored RetroAchievements in Steam's Your Stuff and My Achievements. Locked achievement artwork is grayscale again.",
      "Activity and Up Next open the exact achievement in Steam's list. Press B to return to the original tile or recommendation.",
      "Removed the duplicate Y Unpin prompt from Steam's pinned section. The native X action handles pinning there.",
      "The game-page badge and Up Next stay aligned as the library page opens. Both hide together when Steam shows its launch screen.",
      "RA points and Ratio still show their values without the coin and pie icons. GitHub and Ko-fi icons load again in Quick Access and What's New.",
    ],
  },
] as const;
