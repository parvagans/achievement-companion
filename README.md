# Achievement Companion

**Enjoying Achievement Companion?** [Star on GitHub](https://github.com/parvagans/achievement-companion) · [Support on Ko-fi](https://ko-fi.com/parvagans) · [Suggest an enhancement](https://github.com/parvagans/achievement-companion/issues/new?labels=enhancement) · [Report a bug](https://github.com/parvagans/achievement-companion/issues/new?labels=bug)

<p align="center">
  <a href="https://github.com/parvagans/achievement-companion/releases/latest"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/parvagans/achievement-companion?label=GitHub%20release&amp;color=2675a8"></a>
  <a href="#customize-achievement-companion"><img alt="English, German, Spanish, Polish and Russian" src="https://img.shields.io/badge/Languages-EN%20%C2%B7%20DE%20%C2%B7%20ES%20%C2%B7%20PL%20%C2%B7%20RU-237869"></a>
</p>

See achievements and trophies in your **Steam Library** and in game with **STEAM → Achievements**. Achievement Companion (AC) is a Decky Loader plugin for Steam Deck, Steam Machine and compatible SteamOS devices.

Compare unlocks with friends, pin your next target and customize achievement notifications for Steam and supported emulators.

[Install](#installation) · [Setup guides](#setup-guides) · [Game pages](#game-pages) · [Add ROMs](#add-rom-to-steam-experimental) · [Add discs](#add-disc-to-steam-experimental) · [Emulator updates](#emulator-updates-experimental) · [What’s new](https://github.com/parvagans/achievement-companion/releases/latest) · [Get help](#privacy-and-support)

## Find your provider

Playing on an emulator? Use a [local profile](#local-emulator-profiles) for PS3, PS4 or Xbox 360. For supported retro games, choose RetroAchievements.

| Where you play | What you get | First step |
| --- | --- | --- |
| **Steam** | Progress, rarity, friend comparisons and completion estimates | For Quick Access stats and history, enter your [Steam Web API key](https://steamcommunity.com/dev/apikey). |
| **RetroAchievements** | Hardcore and Softcore progress, sets and comparisons | Enter your username and [Web API key](https://api-docs.retroachievements.org/getting-started.html#get-your-web-api-key). Launch a supported game through its Steam shortcut. [Setup guide](https://github.com/parvagans/achievement-companion/discussions/12) |
| **GOG via Heroic** | Progress and unlock dates after Heroic syncs | Enable Comet in [Heroic](https://github.com/Heroic-Games-Launcher/HeroicGamesLauncher/wiki/Steam-Deck) 2.21 or newer. Use **Add to Steam**, then open the game’s **Achievements** tab in Heroic once. |
| **PlayStation Network** | Synced trophies, grades and friend comparisons | [Connect PSN](https://github.com/parvagans/achievement-companion/discussions/11). Use the PlayStation button beside **Play** to match a shortcut to a synced trophy set. |
| **Xbox Network** | Achievements, Gamerscore, unlock dates and friend comparisons | [Connect Xbox Network](https://github.com/parvagans/achievement-companion/discussions/20) with an OpenXBL API key, then link your Xbox Cloud Gaming or Remote Play shortcut beside **Play**. |

GOG appears automatically when AC finds a matching Heroic shortcut. For new unlocks, let Heroic sync after you exit the game.

### Local emulator profiles

Launch the game once through its Steam shortcut. AC can then show local progress offline without a console account.

| Where you play | What you get |
| --- | --- |
| **RPCS3 · PS3** | Local trophies, grades and progress by trophy set |
| **shadPS4 · PS4** | Local trophies and trophy groups for the selected user |
| **Xenia Canary · Xbox 360** | Local achievements, Gamerscore and completion by game |

For Quick Access totals, enable your emulator under **Add provider**. If prompted, choose a **Local profile**. To add global unlock rates for matched games, connect PSN for PlayStation or OpenXBL for Xbox 360. [Emulator setup guide](https://github.com/parvagans/achievement-companion/discussions/10)

## Installation

1. Install [Decky Loader](https://decky.xyz/) and open Gaming Mode.
2. Install **Achievement Companion** from [Decky Extended Plugins](https://decky-extended-plugins.beallio.com/) if configured, or follow the [manual installation steps](#manual-installation).
3. Press **⋯** on Steam Deck to open Quick Access. Select **Decky → Achievement Companion**. Select **Add provider** to connect your account or enable an emulator.

### Manual installation

1. Download the plugin ZIP named `achievement-companion-v<version>.zip` from [GitHub Releases](https://github.com/parvagans/achievement-companion/releases/latest). Leave it zipped.
2. In Decky settings, enable **Developer Mode** and select **Developer → Browse for ZIP file**.
3. Choose the downloaded ZIP and confirm the installation.

**Automatic Update Checks** are on by default for GitHub builds. AC checks daily and when you reconnect. When an update is available, select **Update** and confirm in Decky. You can check manually or turn off automatic checks under **Plugin Settings → Updates**.

Decky Loader manages updates for Store installations.

## Game pages

Open a supported game in your Library. Select the progress badge beside **Play** to open **My Achievements**. The tabs below vary by provider.

| Tab | What you can do |
| --- | --- |
| **Activity** | After playing a supported non-Steam shortcut, open **Post-Game Summary** for time played and new unlocks. |
| **Up Next** | Pin achievements to track on supported games. RetroAchievements can also suggest your next target. |
| **Your Stuff** | Check achievement progress, trophies or Gamerscore. |
| **Milestones** | Look back at your first unlock, best day, rare achievements and completion dates for this game. |
| **Community** | Check SteamHunters completion times on Steam. On RetroAchievements, see points, missable achievements and what counts as beating the game. |
| **Game Info** | Read about the story and gameplay where available. Steam games keep their compatibility details and store links. |

Press **R1** on the last tab to reach the **gear**. Change pinning and global stats for that system, or choose separate themes for the game page and **My Achievements**.

![Stardew Valley in My Achievements on Steam Deck with friend comparisons, SteamHunters completion estimates and unlock rates](docs/screenshots/readme/ac-stardew-valley.png)

## Add ROM to Steam (Experimental)

**Tools (Experimental)** appears below **Settings** in Quick Access. With the native Steam theme, open **Settings & Support → Tools (Experimental)**.

[**ROM setup guide**](https://github.com/parvagans/achievement-companion/discussions/22) · Add one game or a batch of ROMs to your Steam Library in Gaming Mode. Set up [EmuDeck](https://www.emudeck.com/) and a compatible emulator or core first.

Open **Quick Access → Decky → Achievement Companion → Tools (Experimental) → Add ROM to Steam**.

Choose **Browse ROMs** and select one or more games from the same folder. Press **Y** to go to the top. Reopening the tool starts at your ROM root. Filter the list or use **Select all** to check every match. Choose **Review selection** to confirm the system and emulator before adding games.

Choose an existing Steam collection, create one or select **No collection**. One collection applies to the whole batch. Select **Add to Steam** and keep the original files in place so the shortcuts can launch.

AC checks each game against RetroAchievements. You can still add a supported file if the lookup fails or finds no match. To earn achievements, you need a recognized game file and an emulator configured for RetroAchievements.

- **Already in your Library?** Bulk imports skip existing shortcuts and title conflicts. Select one game in **Browse ROMs** to open an existing shortcut, add it to a collection or confirm a separate shortcut for a different file with the same title.
- **Multiple discs?** Select a supported playlist and keep all referenced files together. AC checks the first disc for a match.
- **Expected a match?** Use **Copy hash** when available and send support the hash, game title and version.

## Add Disc to Steam (Experimental)

Insert a physical PS2 or PS3 disc and open **Quick Access → Decky → Achievement Companion → Tools (Experimental) → Add Disc to Steam**. AC detects connected optical drives. Choose the system and drive, then select **Read Inserted Disc**.

- **PS2** requires PCSX2 and a RetroAchievements match.
- **PS3** requires RPCS3, a compatible drive and readable trophy data.

Confirm the title and emulator, optionally choose a Steam collection, then select **Add to Steam**. Leave the disc inserted until AC finishes linking it. Each game gets its own shortcut. You’ll need the disc to play.

Already have a shortcut? Use **Disc Match** beside **Play** to link it. [Disc setup guide](https://github.com/parvagans/achievement-companion/discussions/8)

## Emulator Updates (Experimental)

[How to review, install and restore updates](https://github.com/parvagans/achievement-companion/discussions/24)

In **Quick Access → Decky → Achievement Companion → Tools (Experimental) → Emulator Updates**, press **X** to check for updates. Review the release notes, then install now or wait until the emulator closes.

With two or more available updates, select **Update all**, uncheck any you want to skip and confirm. AC installs them one at a time. Running emulators wait until you close them.

Press **Y** to enable optional background or nightly checks. Both are off by default. You approve each download. If AC can’t verify which installation your launcher uses, it leaves that installation read-only.

## Track your progress

- **Compare with friends.** In **My Achievements**, choose **Head-to-head** on Steam or **Compare** on RetroAchievements, PSN or Xbox Network. For PSN and Xbox, both players’ progress must be visible for the same trophy or achievement set. If AC loads PlayStation profiles individually, select **Show more** to continue through your friends.
- **Estimate time to 100%.** After your first unlock in a Steam game, AC uses your playtime, progress and [SteamHunters](https://steamhunters.com/) completion times to estimate hours remaining when data is available.
- **Keep a weekly streak.** Earn five achievements, unlock one with a global rate below 10%, or finish a game’s list in a week. Open **Stats** under Steam or RetroAchievements to check your weekly progress. A crown marks games you’ve completed at 100%.
- **Your milestones** in Quick Access shows new cards and keeps your tracked unlocks, completed games and best streak at the top. Select a linked card to revisit the achievement in your Library.
- **Personal progress.** Select the weekly summary in **Your milestones** for monthly recaps, personal records and collections. Set optional monthly targets for achievements, rare unlocks and games with unlocks. They carry over each month without changing your weekly streak.
- **See milestones in game.** AC gives the regular achievement alert time to clear before showing a milestone. Online games may take longer to report unlocks. Adjust alerts under **Plugin Settings → Notifications → Milestones**.
- **Browse between sessions.** In Quick Access, open Steam or RetroAchievements to search games, filter achievements and check your activity calendar.

## Customize Achievement Companion

Open **Plugin Settings** in Quick Access.

- **Game Badge → Badge style** offers **Dial**, **Bar** and **Minimal**. When you reach 80% with one to five achievements left, the badge can show how many remain.
- **Notifications** lets you preview alerts, pick sounds and adjust size and position. Steam games share one configuration. PCSX2, RPCS3, shadPS4 and Xenia Canary each have separate settings. [Notification guide](https://github.com/parvagans/achievement-companion/discussions/9)
- **Language** follows Steam or lets you choose English, German, Spanish, Polish or Russian. Translation coverage varies by game and provider.

## Setup guides

[Browse all guides on GitHub](https://github.com/parvagans/achievement-companion/discussions/categories/guides)

### Link a PlayStation or Xbox shortcut

For a custom launcher, name the shortcut `PSN - Game name` or `Xbox - Game name` to show the matching button beside **Play**.

For PSN, launch the game on your console and sync its trophies first. To link several sets to one shortcut, choose **Add to linked trophy sets**.

### Set up PS2 achievement notifications

Use the same RetroAchievements account in AC and PCSX2. Enable PCSX2 file logging and launch through Steam. Under **Plugin Settings → Notifications → Emulators**, choose PS2 and select **AC toast** or **Steam toast**.

## Privacy and support

Decky stores credentials locally. AC contacts providers directly. Keep API keys and PlayStation tokens private. Milestone backups include your Steam ID and play history. Personal progress uses unlocks AC observes on this device. AC records new unlocks locally by default unless you previously disabled milestones. The history includes account and game identifiers, achievement details, dates, completion and known rarity. A rate observed later can differ from the rate when you earned the achievement.

Open **Plugin Settings → History** to pause recording, enable optional session timing, check the size of your history or export, restore and delete it. Export writes a private file in the plugin settings folder. Restore replaces your local history. Delete removes the history and its local backup. Both actions pause recording.

Choose **Check history** to look for changed or missing records. The report separates unlocks observed in game, those confirmed by a matching provider account, other local records and older or restored history. A flag can mean a timestamp or progress count needs review. This check runs locally. Anyone who controls the device can also change the check data, so it cannot certify results for a leaderboard.

Milestone cards and summaries have separate controls. Optional shared-folder sync under **Plugin Settings → Notifications → Milestones** transfers those summaries. The detailed history stays local.

[Missing achievements?](https://github.com/parvagans/achievement-companion/discussions/21) Use **Plugin Settings → Diagnostics → Copy support info** to prepare a report. Review it before sharing.

[Report a bug](https://github.com/parvagans/achievement-companion/issues) · [Ask the community](https://github.com/parvagans/achievement-companion/discussions) · [Email support](mailto:achievement-companion@proton.me) · [Support development on Ko-fi](https://ko-fi.com/parvagans)

## Credits and acknowledgements

Offline Game Info descriptions use [Argos Translate](https://github.com/argosopentech/argos-translate) models with [CTranslate2](https://github.com/OpenNMT/CTranslate2). See [third-party notices](THIRD_PARTY_NOTICES.md) for Wikipedia and Wikidata attribution.

### Community contributors

**[@fajerblade](https://github.com/fajerblade) — Quality Assurance & Product Feedback**

@fajerblade has supported testing and development since [v0.43.0](docs/release-notes/0.43.0.md).

- Proposing [RPCS3 trophy integration on Steam game pages](https://github.com/parvagans/achievement-companion/issues/6).
- Suggesting [achievement matching for physical PS2 and PS3 discs](https://github.com/parvagans/achievement-companion/issues/6#issuecomment-7192904860) and testing Disc Match on Steam Machine.
- Compatibility testing on Steam Deck and Steam Machine.
- Testing PlayStation Network linking, trophy tracking and emulator integrations.
- Reporting bugs, sharing diagnostic logs and verifying fixes across releases.
- Reviewing interface layouts, console themes and in-game overlays.
- Suggesting improvements to game metadata, localization and trophy set support.
- Proposing emulator updates in Gaming Mode and reporting missing custom artwork in Steam notifications.

### Projects and services

- Decky Loader and `@decky/ui` provide the plugin host and Game Mode controls. [Decky Loader](https://decky.xyz/) · [Decky frontend library](https://github.com/SteamDeckHomebrew/decky-frontend-lib)
- RetroAchievements provides achievements, and rcheevos provides ROM hashing. nod, libchdr, and LZ4 support disc formats and compression. [RetroAchievements](https://retroachievements.org/) · [rcheevos](https://github.com/RetroAchievements/rcheevos) · [Third-Party Notices](THIRD_PARTY_NOTICES.md)
- PCSX2, RPCS3, shadPS4, and Xenia Canary support local emulator workflows. EmuDeck provides compatible launcher shortcuts. [PCSX2](https://pcsx2.net/) · [RPCS3](https://github.com/RPCS3/rpcs3) · [shadPS4](https://github.com/shadps4-emu/shadPS4) · [Xenia Canary](https://github.com/xenia-canary/xenia-canary) · [EmuDeck](https://www.emudeck.com/)
- The Providers menu uses official RPCS3, shadPS4, and Xenia app icons. Their Quick Access profile pages use the corresponding PS3, PS4, and Xbox 360 logos. The Xbox 360 toast uses a green Lucide trophy in Achievement Companion’s four-segment medallion. [Artwork credits and licenses](THIRD_PARTY_NOTICES.md#branding--trademark-notices)
- Steam and PlayStation Network provide library and trophy data. SteamHunters adds optional Steam insights. [Steam Web API](https://steamcommunity.com/dev) · [PlayStation](https://www.playstation.com/) · [SteamHunters](https://steamhunters.com/)
- OpenXBL provides Xbox Network profiles, title history, and achievements. [OpenXBL](https://xbl.io/)
- The Steam provider uses an icon from [Streamline](https://streamlinehq.com/).

The maintainer reviews and tests AI-assisted contributions. [BSD 3-Clause License](LICENSE)

## Trademark and non-affiliation notice

Achievement Companion is an independent, unofficial, open-source community project. It has no affiliation with Valve Corporation, Microsoft Corporation, Sony Interactive Entertainment, Nintendo, GOG, RetroAchievements, Decky Loader, Heroic Games Launcher, EmuDeck, PCSX2, RPCS3, shadPS4, Xenia, Xenia Canary, OpenXBL, SteamHunters, GitHub, Ko-fi, or any other third party referenced here. These parties do not endorse or sponsor the project.

Third-party names, trademarks, logos, icons, and branding identify the products, services, and platforms referenced or supported by Achievement Companion. This includes Steam, SteamOS, Steam Deck, Steam Machine, Xbox, Xbox 360, Xbox Network, Xbox Cloud Gaming, PlayStation, PlayStation Network, PS1, PS2, PS3, PS4, PS5, NES, SNES, and Nintendo 64. Achievement Companion’s console-inspired themes and custom achievement notifications are unofficial.

Third-party trademarks, service marks, logos, game artwork, achievement imagery, and other intellectual property belong to their respective rights holders. Their inclusion does not imply ownership, affiliation, endorsement, or authorization. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for artwork credits, license information, and acknowledgements.
