# Achievement Companion

<p align="center">
  <a href="#installation"><img alt="Decky Loader" src="https://img.shields.io/badge/Decky_Loader-Plugin-1b6593"></a>
  <a href="#native-steam-integration"><img alt="Native Steam" src="https://img.shields.io/badge/Steam-My_Achievements_%2B_In--game-1b2838"></a>
  <a href="#in-game-emulator-achievement-toasts"><img alt="Custom achievement toasts" src="https://img.shields.io/badge/Custom_Toasts-PS2_%7C_PS3_%7C_PS4_%7C_Xbox_360-315b43"></a>
  <a href="#quick-access-menu"><img alt="Quick Access" src="https://img.shields.io/badge/Quick_Access-Steam_%7C_RetroAchievements_%7C_PSN_%7C_Xbox-126a83"></a>
  <a href="#languages"><img alt="Achievement Companion languages" src="https://img.shields.io/badge/AC_Languages-EN_%7C_DE_%7C_ES_%7C_PL_%7C_RU-345b87"></a>
</p>

<p align="center">
  <a href="#local-console-trophies-and-achievements"><img alt="PS3 trophies" src="https://img.shields.io/badge/PS3-RPCS3_trophies-24334f?logo=playstation"></a>
  <a href="#local-console-trophies-and-achievements"><img alt="PS4 trophies" src="https://img.shields.io/badge/PS4-shadPS4_trophies-1659a4?logo=playstation"></a>
  <a href="#playstation-network-trophies"><img alt="PlayStation Network trophies" src="https://img.shields.io/badge/PSN-Linked_trophies-0053be?logo=playstation"></a>
  <a href="#local-console-trophies-and-achievements"><img alt="Xbox 360 achievements" src="https://img.shields.io/badge/Xbox_360-Xenia_achievements-437722?logo=xbox"></a>
  <a href="#xbox-network-and-playstation-network"><img alt="Xbox Network achievements" src="https://img.shields.io/badge/Xbox_Network-Linked_achievements-437722?logo=xbox"></a>
  <a href="#gog-via-heroic"><img alt="GOG achievements via Heroic" src="https://img.shields.io/badge/GOG-Heroic_achievements-6f36a5?logo=gogdotcom"></a>
</p>

Achievement Companion is a Decky Loader plugin for Steam Deck, Steam Machine, and compatible SteamOS systems. See **RetroAchievements**, local console achievements, PlayStation Network trophies, Xbox Network achievements, and GOG achievements via Heroic in Steam’s native **My Achievements** and in-game **STEAM → Achievements**. Get **custom unlock and completion toasts** for Steam, PS2, PS3, PS4, and Xbox 360. Use **Quick Access** to browse your providers and check progress.

[Install](#installation) · [Native Steam achievements](#native-steam-integration) · [Custom toasts](#in-game-emulator-achievement-toasts) · [Quick Access](#quick-access-menu) · [Latest release](https://github.com/parvagans/achievement-companion/releases/latest)

## Native Steam integration

Version 0.48.0 adds custom Steam achievement notifications, Game Boy Advance and GameCube styles, and themed global rarity badges. [What’s new in 0.48.0](docs/release-notes/0.48.0.md)

| Source | What you can see in Steam | Setup |
| --- | --- | --- |
| RetroAchievements | Hardcore and Softcore progress, badges, unlock dates, and verified subsets | Connect your RetroAchievements account and open a matched non-Steam shortcut |
| PS3 · RPCS3 | Local trophy grades, artwork, unlock dates, and trophy sets. Optional Quick Access trophy totals | Launch the game once with your RPCS3 profile. Enable **RPCS3** under **Add provider** for totals |
| PS4 · shadPS4 | Local trophy grades, artwork, unlock dates, and trophy groups. Optional Quick Access trophy totals | Launch the game once with your shadPS4 profile. Enable **shadPS4** under **Add provider** for totals |
| Xbox 360 · Xenia Canary | Local achievements, unlock dates, and Gamerscore. Optional Quick Access totals and a game-by-game breakdown | Launch a Steam shortcut once in Xenia. For the breakdown, open **Add provider → Xenia** and enable it |
| PlayStation Network | Linked trophies, sets, artwork, unlock dates, and individual progress when available | [Sign in and match a shortcut](#playstation-network-trophies) |
| Xbox Network | Linked achievements, artwork, unlock dates, and Gamerscore | [Connect OpenXBL and link a shortcut](#xbox-network-and-playstation-network) |
| GOG via Heroic | Synced achievements and unlock dates from Heroic’s local cache | [Add a GOG game to Steam through Heroic](#gog-via-heroic) |

<table>
  <tr><th>RetroAchievements · StarCraft 64</th><th>PS3 style · The Last of Us</th></tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-ra-starcraft-64.png" alt="Steam My Achievements for StarCraft 64 in N64 style with 69 of 76 RetroAchievements unlocked in Hardcore mode"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-rpcs3-the-last-of-us-hidden.png" alt="Steam My Achievements for The Last of Us showing PS3 trophy grades and the progress bar"></td>
  </tr>
  <tr><th>PS4 style · Bloodborne</th><th>Xbox 360 Blades · Geometry Wars: Retro Evolved 2</th></tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-shadps4-bloodborne-hidden.png" alt="Steam My Achievements for Bloodborne showing PS4 trophy progress and trophy sets"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-xenia-geometry-wars-2.png" alt="Steam My Achievements for Geometry Wars: Retro Evolved 2 in Xbox 360 Blades style with four earned achievements and 70 of 200 Gamerscore from a local Xenia profile"></td>
  </tr>
</table>

- Open **My Achievements** from a game’s library page, or press **STEAM → Achievements** while a supported shortcut is running. Select an individual unlock from **Activity** or **Up Next** to jump to its row. Press **B** to return to the game page.
- Choose a console style in **My Achievements**, or use Steam’s standard appearance. Supported styles include PS1, PS2, PS3, PS4, PS5, Xbox 360 Blades, NES, SNES, N64, Game Boy Advance, and GameCube. Open **Plugin Settings → Theme → Achievement Layout** to choose **Automatic**, **Compact**, or **Expanded**. Automatic adapts to the available space in both the library and the in-game overlay.
- Use **Pin Achievements** to save multiple targets in supported games. Where available, **Hidden** reveals all hidden rows. With the switch off, press **A** on a hidden row to reveal it individually.
- **Show Global Stats** starts on when a provider publishes unlock rates. Your choice for each system applies in the library and in-game achievements views.
- Matched RetroAchievements shortcuts also surface **Your Stuff**, **Activity**, **Up Next**, **Community**, and **Game Info**. Use **Guides** in the in-game STEAM menu for available RetroAchievements resources.
- The optional **Classic** and **Minimal** library badges show progress and completion and open the native achievement list. Configure the badge and **Up Next** preview under **Plugin Settings → Game Badge**.

### PlayStation Network trophies

1. Open **Add provider → PlayStation → Sign in to PlayStation** in Quick Access. Complete Sony’s sign-in in Steam’s browser and return to Quick Access.
2. On a PlayStation Remote Play shortcut’s library page, select the PlayStation logo beside **Play** and confirm the title and platform from your trophy history. For a custom launcher, name the shortcut `PSN - Game name` before linking it.
3. Open **My Achievements** or the in-game **STEAM → Achievements** panel. Confirmed PS5 titles also offer **PS5 style**, which puts tracked progress along the bottom of the trophy row.

Saved trophies remain available after sleep or restart. Achievement Companion checks for newly synced trophies while the list is open. Use **Refresh trophies** to check on demand or **Disconnect PlayStation account** to remove the saved session and links for your Steam profile. [PS5 trophy progress in My Achievements](docs/screenshots/readme/native-psn-trophy-progress.png)

### GOG via Heroic

Sign in to GOG in **Heroic Games Launcher 2.21 or newer**, enable **Comet**, then install a GOG game with achievements and use its **Add to Steam** action. Open the game’s **Achievements** tab in Heroic once to populate the local cache. [Heroic’s Steam Deck guide](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Steam-Deck)

**GOG** appears in Quick Access when Steam has a matching shortcut. Open **My Achievements** from a game row or its GOG badge on the Steam game page, or use **STEAM → Achievements** in-game. Both achievement views offer an optional violet GOG style. AC reads Heroic’s local cache after a restart. New unlocks appear after Heroic refreshes the cache, typically when you exit the game. [Heroic’s achievement cache](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/pull/5208)

[GOG Home](docs/screenshots/0.47.0/qam-gog-home.png) · [DOOM My Achievements](docs/screenshots/0.47.0/native-gog-doom-achievements.png) · [Batman: Arkham City My Achievements](docs/screenshots/0.47.0/native-gog-batman-achievements.png)

### Local console trophies and achievements

Local progress works offline once the emulator has created its records. Achievement Companion can follow EmuDeck shortcuts or verified direct shortcuts. RPCS3 supports disc images, extracted discs, and supported installed games. shadPS4 uses the selected local user’s trophy records. For direct Xenia Canary shortcuts, Steam’s **Target**, **Start In**, and **Launch Options** help locate the active profile and configuration.

Open **Add provider** in Quick Access and enable **Xenia**, **RPCS3**, or **shadPS4**. Launch a game once to initialize local progress. If Achievement Companion finds several emulator profiles, choose one under **Local profile** in that emulator’s **Provider Settings**.

- **Xenia** shows your local gamertag when available, earned and available Gamerscore, completion percentage, and games tracked. A shortcut’s native achievement page uses the profile configured for that shortcut.
- **RPCS3** and **shadPS4** show earned and available trophies, overall completion, tracked games, and a breakdown by trophy grade. Each visible trophy in **My Achievements** shows its grade when available. Open a game from Quick Access to see the trophy list and counts while the artwork loads.
- Press **A** on a game with a verified Steam shortcut to open native **My Achievements**. Quick Access shows a loading indicator while the list opens. Press **B** to return to the same game row and scroll position. Press **X** to hide a game from the provider breakdown and totals, or use **Restore hidden game** in that emulator’s **Provider Settings**.

For supported PCSX2 and RPCS3 physical discs, create a separate Steam shortcut for each game with the optical drive path in its launch options. Insert the disc, choose **Disc Match** beside **Play**, and save the verified match. **My Achievements** stays available from the library after you eject the disc. Insert the matching disc before launching to check achievements in-game. PCSX2 uses your RetroAchievements account for achievement progress.

Disc Match on Steam Deck · [Disc Match button](docs/screenshots/readme/disc-match-play-row.png) · [Save Match dialog](docs/screenshots/readme/disc-match-confirmation.png) · [My Achievements](docs/screenshots/readme/native-rpcs3-the-last-of-us-hidden.png)

## Steam achievement notifications

Open **Plugin Settings → Notifications → Steam** to enable AC toasts for Steam games. Turn off Steam’s own achievement popups under **Steam Settings → Notifications**. Leave Steam’s achievement sound off there if you want to hear AC’s audio. Choose a style, position, size, and separate unlock and completion sounds, then use either preview button. Custom MP3, WAV, and Ogg files up to 1 MB are supported for each sound.

## In-game emulator achievement toasts

Open **Plugin Settings → Notifications → Emulators**. **Off** leaves notifications to the emulator and is the default. Choose **AC toast** for a console-styled notification or **Steam toast** for Steam’s standard notification. Supported shortcuts include PCSX2, RPCS3, shadPS4, and Xenia Canary.

- AC toast settings save per console. Choose the style, size, position, unlock sound, and separate completion sound. **Use another console** can show the Xbox 360 toast for PS4 trophies while retaining your PS4 sound and position. Preview both AC and Steam toasts from Quick Access. Custom MP3, WAV, and Ogg clips up to 1 MB are supported.
- AC toasts celebrate a PlayStation Platinum or full trophy collection, or 100% achievement completion on Xbox 360 and PS2. For PS2, use the same RetroAchievements account in AC and PCSX2, enable PCSX2 file logging, and launch the Steam shortcut.
- AC toast can mute emulator notifications for supported configurations. Enable **Mute shadPS4 popups** for shadPS4’s shared notification switch. For **Steam toast**, turn off the emulator’s own popups and unlock sounds.
- To use local audio as **Console default**, place your own MP3 in Achievement Companion’s Decky settings folder. Use `ps3-trophy-sound-effect.mp3` for PS3, `ps4-trophy-sound-effect.mp3` for PS4, or `xbox-360-unlock.mp3` for Xbox 360. PS4 can use the PS3 sound if its own file is unavailable. [Xbox Wire’s personal-use Xbox 360 chime](https://news.xbox.com/en-us/2011/10/07/download-the-achievement-unlocked-sound/)

<a href="docs/screenshots/readme/native-xenia-mw2-toast.png"><img src="docs/screenshots/readme/native-xenia-mw2-toast.png" alt="Xbox 360 toast showing the green trophy, four-segment player ring, and Back in the Saddle for 15 Gamerscore in Modern Warfare 2" width="640"></a>

In-game toast previews · [PS2, Ghost Recon 2](docs/screenshots/0.45.0/ps2-ghost-recon-2-toast.png) · [PS3, The Last of Us](docs/screenshots/0.45.0/ps3-the-last-of-us-toast.png) · [PS4, Bloodborne](docs/screenshots/0.45.0/ps4-bloodborne-toast.png)

## Quick Access Menu

<table>
  <tr><th>Steam Home</th><th>RetroAchievements Home</th></tr>
  <tr>
    <td width="50%"><a href="docs/screenshots/readme/qam-steam-home.png"><img src="docs/screenshots/readme/qam-steam-home.png" alt="Steam Quick Access Home with Halls of Torment and a pinned achievement on Steam Deck"></a></td>
    <td width="50%"><a href="docs/screenshots/readme/qam-retroachievements-home.png"><img src="docs/screenshots/readme/qam-retroachievements-home.png" alt="RetroAchievements Quick Access Home with 3D Pinball: Space Cadet and a Master-goal recommendation on Steam Deck"></a></td>
  </tr>
</table>

[RetroAchievements Game overview on Steam Deck](docs/screenshots/readme/qam-retroachievements-game.png)

### Xbox Network and PlayStation Network

- **Xbox Network** shows earned and available Gamerscore, achievement counts, and tracked games. To connect, open **Add provider → Xbox Network**, sign in on OpenXBL, and save your personal OpenXBL API key in Achievement Companion. Use the Xbox button on a supported Xbox Cloud Gaming or Remote Play shortcut to link the title. For a custom launcher, name the shortcut `Xbox - Game name` before linking it. The **Xbox style** switch gives linked games a graphite-and-green theme in **My Achievements** and the in-game **STEAM → Achievements** panel. [OpenXBL](https://xbl.io/)
- **PlayStation Network** shows your online ID, tracked games, and Bronze, Silver, Gold, and Platinum totals from your existing PlayStation connection. Open **Add provider → PlayStation** to connect. Use the PlayStation button beside **Play** to link a non-Steam game to its trophy set.
- Both Home screens open in **Recently Played** order and keep saved progress available offline. Use **Sort and filter** to change the order or narrow the list. A shared achievement set can appear under each platform reported for the title.
- Press **A** on a linked title to open **My Achievements**. **B** returns to the same game and scroll position. Press **Y** to go to the top, or **X** to hide a game from the profile and totals. Restore it from that provider’s **Settings**.

[Xbox Network Home](docs/screenshots/0.47.0/qam-xbox-network-home.png) · [PlayStation Network Home](docs/screenshots/0.47.0/qam-playstation-network-home.png) · [Modern Warfare II in Xbox style](docs/screenshots/0.47.0/native-xbox-network-mw2.png)

Local emulator providers on Steam Deck · [Xenia Gamerscore](docs/screenshots/readme/qam-xenia-gamerscore.png) · [RPCS3 trophies](docs/screenshots/readme/qam-rpcs3-trophies.png) · [shadPS4 trophies](docs/screenshots/readme/qam-shadps4-trophies.png)

Use **Provider Settings → Provider order** to rearrange the providers on the Quick Access menu.

- **Home** shows Up Next, your Continue rail, and recent unlocks. Select **Last Played** or **Now Playing** to open that game. The header thumbtack opens **Pinned Achievements**.
- **Game and All Games** put progress, achievements, search, and filters in Quick Access. RetroAchievements can also filter the library by platform. Press **B** to return to the item you opened.
- **Stats and Achievement History** show provider progress and unlocks. The activity calendar is always visible in Stats. History loads more rows as you scroll. Press **Y** to return to the top. SteamHunters adds optional Steam insights when data is available.
- **Provider Settings** manages connected providers, refreshes, recent unlock counts, and RetroAchievements’ Hardcore and Softcore modes. **Plugin Settings** includes appearance, game badges, notifications, and language. The **Add provider** setup panel uses the same scroll arrows as the settings dialogs. **What’s New** opens the latest release on GitHub.

## Languages

Choose **English, German, Spanish, Polish, or Russian** under **Plugin Settings → Language**, or have Achievement Companion follow Steam. The five languages are supported across Quick Access, settings, dialogs, game-page badges, native **My Achievements**, the in-game **STEAM → Achievements** panel, and Achievement Companion’s text in AC and Steam-style toasts. Game and achievement names and descriptions come from Steam, the emulator, or the connected provider.

## Installation

1. Install [Decky Loader](https://decky.xyz/) on your SteamOS device and open Game Mode.
2. Install Achievement Companion through [Decky Extended Plugins](https://decky-extended-plugins.beallio.com/) if it is configured. For a manual install, download the ZIP from [GitHub Releases](https://github.com/parvagans/achievement-companion/releases/latest), enable **Developer Mode** in Decky’s settings, then choose **Developer → Browse for ZIP file**.
3. Open Achievement Companion in Quick Access and select **Add provider**. For RetroAchievements, enter your username and the Web API key from **Keys** in your account settings. For Steam, enter a Steam Web API key and, if account detection needs it, your SteamID64. Local RPCS3, shadPS4, and Xenia Canary progress reads use your emulator profile. [RetroAchievements Web API key setup](https://api-docs.retroachievements.org/getting-started.html#get-your-web-api-key)

Decky Loader manages updates for Store installations. The `0.x` branch publishes the GitHub builds and provides their automatic updates. The `main` branch is the source for Decky Store submissions.

## Discussions and guides

- [Welcome to Achievement Companion Discussions](https://github.com/parvagans/achievement-companion/discussions/3)
- [RetroAchievements setup from start to finish](https://github.com/parvagans/achievement-companion/discussions/12)
- [Connect PlayStation Network trophies](https://github.com/parvagans/achievement-companion/discussions/11)
- [Set up local PS3, PS4, and Xbox 360 achievements](https://github.com/parvagans/achievement-companion/discussions/10)
- [Match physical PS2 and PS3 discs](https://github.com/parvagans/achievement-companion/discussions/8)
- [Set up custom achievement toasts](https://github.com/parvagans/achievement-companion/discussions/9)

## Privacy and support

Provider requests go directly to the connected services. Decky stores credentials locally, and validated achievement snapshots stay on your device. PlayStation sign-in runs on Sony’s page in the Steam browser.

- Report a reproducible bug in [GitHub Issues](https://github.com/parvagans/achievement-companion/issues).
- Ask a question, share an idea, or start a conversation in [GitHub Discussions](https://github.com/parvagans/achievement-companion/discussions).
- For private support, email [achievement-companion@proton.me](mailto:achievement-companion@proton.me). Keep API keys and other secrets private.

Support ongoing development by starring the repo or contributing on Ko-fi. [GitHub](https://github.com/parvagans/achievement-companion) · [Ko-fi](https://ko-fi.com/parvagans)

## Credits and acknowledgements

Thanks to **@fajerblade** for testing console achievements and PlayStation trophies on Steam Machine and sharing screenshots, bug reports, and design feedback. [@fajerblade](https://github.com/fajerblade)

- Decky Loader and `@decky/ui` provide the plugin host and Game Mode controls. [Decky Loader](https://decky.xyz/) · [Decky frontend library](https://github.com/SteamDeckHomebrew/decky-frontend-lib)
- RetroAchievements provides achievements, and rcheevos provides ROM hashing. nod, libchdr, and LZ4 support disc formats and compression. [RetroAchievements](https://retroachievements.org/) · [rcheevos](https://github.com/RetroAchievements/rcheevos) · [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- PCSX2, RPCS3, shadPS4, and Xenia Canary support local emulator workflows. EmuDeck provides compatible launcher shortcuts. [PCSX2](https://pcsx2.net/) · [RPCS3](https://github.com/RPCS3/rpcs3) · [shadPS4](https://github.com/shadps4-emu/shadPS4) · [Xenia Canary](https://github.com/xenia-canary/xenia-canary) · [EmuDeck](https://www.emudeck.com/)
- The Providers menu uses official RPCS3, shadPS4, and Xenia app icons. Their Quick Access profile pages use the corresponding PS3, PS4, and Xbox 360 logos. The Xbox 360 toast uses a green Lucide trophy in Achievement Companion’s four-segment medallion. [Artwork credits and licenses](THIRD_PARTY_NOTICES.md#branding--trademark-notices)
- Steam and PlayStation Network provide library and trophy data. SteamHunters adds optional Steam insights. [Steam Web API](https://steamcommunity.com/dev) · [PlayStation](https://www.playstation.com/) · [SteamHunters](https://steamhunters.com/)
- OpenXBL provides Xbox Network profiles, title history, and achievements. [OpenXBL](https://xbl.io/)
- The Steam provider uses an icon from [Streamline](https://streamlinehq.com/).

The maintainer reviews and tests AI-assisted contributions. [BSD 3-Clause License](LICENSE)

## Trademark and Non-Affiliation Notice

Achievement Companion is an independent, unofficial, open-source community project. It has no affiliation with Valve Corporation, Microsoft Corporation, Sony Interactive Entertainment, Nintendo, GOG, RetroAchievements, Decky Loader, Heroic Games Launcher, EmuDeck, PCSX2, RPCS3, shadPS4, Xenia, Xenia Canary, OpenXBL, SteamHunters, GitHub, Ko-fi, or any other third party referenced here. These parties do not endorse or sponsor the project.

Third-party names, trademarks, logos, icons, and branding identify the products, services, and platforms referenced or supported by Achievement Companion. This includes Steam, SteamOS, Steam Deck, Steam Machine, Xbox, Xbox 360, Xbox Network, Xbox Cloud Gaming, PlayStation, PlayStation Network, PS1, PS2, PS3, PS4, PS5, NES, SNES, and Nintendo 64. Achievement Companion’s console-inspired themes and custom achievement notifications are unofficial.

Third-party trademarks, service marks, logos, game artwork, achievement imagery, and other intellectual property belong to their respective rights holders. Their inclusion does not imply ownership, affiliation, endorsement, or authorization. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for artwork credits, license information, and acknowledgements.
