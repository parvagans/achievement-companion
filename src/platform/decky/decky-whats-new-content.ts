/** Player-facing changes in v0.44.0 and the retained RetroAchievements hotfix. */
export const WHATS_NEW_SECTIONS = [
  {
    title: "Overview",
    items: [
      "Use optional PS3, PS4, and Xbox 360 styles in Steam’s My Achievements on supported shortcuts.",
      "Console logos identify Classic and Minimal badges. Select the Gamerscore card beside the Xbox 360 badge to open My Achievements.",
    ],
  },
  {
    title: "Console Styles",
    items: [
      "PS3 and PS4 styles show counts by trophy grade and progress for available trophy sets. Trophy icons sit beside descriptions.",
      "Blades style shows earned Gamerscore and achievement progress together in the Xbox 360 header.",
      "Each style starts on. Use the switch beside Pin Achievements to restore Steam’s standard appearance for that console.",
    ],
  },
  {
    title: "Language",
    items: [
      "Native Steam additions now support Russian alongside English, German, Spanish, and Polish.",
      "In Plugin Settings, open Native Steam language to choose a language or Follow Steam.",
    ],
  },
  {
    title: "Hotfix",
    items: [
      "Long translated status labels now fit beside progress on Classic and Minimal badges.",
      "More console trophy and achievement artwork fits in Steam, including larger icons. Hidden PS3, PS4, and Xbox 360 rows use a padlock when Steam shows them individually.",
      "The v0.41.1 hotfix restored RetroAchievements in Steam’s Your Stuff and My Achievements, including grayscale locked artwork.",
    ],
  },
] as const;
