# Achievement Companion

**Enjoying Achievement Companion?** [Star on GitHub](https://github.com/parvagans/achievement-companion) · [Support on Ko-fi](https://ko-fi.com/parvagans) · [Suggest an enhancement](https://github.com/parvagans/achievement-companion/issues/new?labels=enhancement) · [Report a bug](https://github.com/parvagans/achievement-companion/issues/new?labels=bug)

<p align="center">
  <a href="https://github.com/parvagans/achievement-companion/releases/latest"><img alt="Latest GitHub release" src="https://img.shields.io/github/v/release/parvagans/achievement-companion?label=GitHub%20release&amp;color=2675a8"></a>
  <a href="#customize-achievement-companion"><img alt="English, German, Spanish, Polish and Russian" src="https://img.shields.io/badge/Languages-EN%20%C2%B7%20DE%20%C2%B7%20ES%20%C2%B7%20PL%20%C2%B7%20RU-237869"></a>
</p>

See achievements and trophies in your **Steam Library** and in game with **STEAM → Achievements**. Achievement Companion (AC) is a Decky Loader plugin for Steam Deck, Steam Machine and compatible SteamOS devices.

Compare unlocks with friends, pin your next target and customize achievement notifications for Steam and supported emulators.

[Install](#installation) · [AC Cloud beta](#ac-cloud-beta) · [Setup guides](#setup-guides) · [Game pages](#game-pages) · [Add ROMs](#add-rom-to-steam-experimental) · [Add discs](#add-disc-to-steam-experimental) · [Emulator updates](#emulator-updates-experimental) · [What’s new](https://github.com/parvagans/achievement-companion/releases/latest) · [Get help](#support)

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

Press **Y** to enable optional background or nightly checks. Both are off by default. To find portable AppImages, choose **Update settings → Choose AppImage folder**. You can keep custom filenames. AC checks embedded AppImage information, previously verified builds and matching Steam shortcuts. If a file has no identifying details, AC falls back to its filename and leaves unknown builds read-only. Verified updates keep the selected path and Steam shortcuts. Each install requires approval. Open an **Installed** entry to see why an update is unavailable.

## Track your progress

- **Compare with friends.** In **My Achievements**, choose **Head-to-head** on Steam or **Compare** on RetroAchievements, PSN or Xbox Network. For PSN and Xbox, both players’ progress must be visible for the same trophy or achievement set. If AC loads PlayStation profiles individually, select **Show more** to continue through your friends.
- **Estimate time to 100%.** After your first unlock in a Steam game, AC uses your playtime, progress and [SteamHunters](https://steamhunters.com/) completion times to estimate hours remaining when data is available.
- **Keep a weekly streak.** Earn five achievements, unlock one with a global rate below 10%, or finish a game’s list in a week. Open **Stats** under Steam or RetroAchievements to check your weekly progress. A crown marks games you’ve completed at 100%.
- **Your milestones** in Quick Access shows new cards, tracked unlocks, completed games and your best streak. With **Sync unlocks** on, open **AC Community** from that spot for your milestones and weekly standings. Select a linked card to revisit the achievement in your Library.
- **Personal progress.** Select the weekly summary in **Your milestones** or select **Personal progress** in **AC Community → Overview** for monthly recaps, personal records and collections. Optional monthly targets for achievements, rare unlocks and games with unlocks carry over each month.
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

## AC Cloud beta

AC Cloud is an optional pilot for the Achievement Companion community, introduced in [0.55.0](docs/release-notes/0.55.0.md) ([0.55.1 hotfix](docs/release-notes/0.55.1.md)). It brings rankings, challenges and game comparisons together across the providers AC supports. You can keep using AC offline and view **Your Milestones** without joining.

### Get started

1. Open **Quick Access → Achievement Companion → AC Cloud**. Choose **Sign in & sync** to join, or **Maybe later** to stay local. You can sign in later from **Settings**.
2. Confirm your Steam account, then close the browser with **×**. Sync starts automatically and imports eligible saved unlocks with their original dates. Steam supplies your account ID. Your password stays with Steam.
3. Open **Community**, **Weekly Challenges** or **Rankings** from AC Cloud. AC gives you a permanent ID and a generated display name. Keep it or choose a username under **Settings → AC profile**. You can also use your Steam display name. For player search, use an AC ID or an exact username.

**Milestones** controls cards and celebrations. If unlock history is enabled, AC keeps tracking personal progress while those are hidden. **Sync unlocks** controls cloud sharing separately.

**Upgrading from 0.54.0?** Do this on each device that has a local AC history. AC imports eligible saved unlocks automatically, keeps their original dates and skips duplicates. Check **Synced** and **Pending** under **Settings**. A fresh install tracks new unlocks as you earn them. Existing provider trophies can appear in game comparisons independently of your tracked milestone totals.

### Play and compare

- **Community** brings together player profiles and Rivals. Pick a player to see their unlocks, completed games, best weekly streak and up to three pins. Pins show milestone badges for rare unlocks when AC has a rarity rate. Follow someone to find them in **My Achievements**. A mutual follow puts you in **Friends**.
- **Community Event** is the home of the Weekend Unlock Sprint. It runs Friday through Sunday (UTC) across supported providers. Aim for five eligible unlocks while the community works toward 100. See the countdown, standings and your Sprint Trophy Case in Community. Select a participant for their level and contributions.
- **Achievement comparisons** are available in **My Achievements** from the library or in game. Choose **Head-to-head** on Steam or **Compare** on another supported platform, then **AC Players**. Both players need the same achievement set. RetroAchievements compares matching modes.
- **Rankings** has all-time and weekly views. Use **L1/R1** for Community tabs and **LT/RT** for Global, Following and Friends. Earn XP from eligible unlocks and weekly goals. All-time XP carries into your level. Weekly rankings reset Monday at 00:00 UTC.

Steam can confirm new unlocks when your Steam game details are public. For other providers, AC checks unlocks against the shared achievement catalog and applies duplicate and rate limits. An edited local save can still report an achievement that exists. XP applies from your join week for the current and previous weeks. Your private history keeps earlier eligible unlocks.

### What AC stores and shares

**On your device.** AC records unlocks locally by default unless you previously disabled recording. This history includes account and game identifiers, achievement details, dates, completion and available rarity. **AC Cloud → Settings → On-device data** controls recording, optional play sessions, integrity checks and backups. These controls work without a cloud account. Backups can contain your Steam ID and play history, so keep them private.

**When you join.** AC uses your Steam ID to link your AC account and devices. It stores your AC profile, permissions, player relationships, eligible unlock identities and dates, and comparison progress. For history and XP checks, AC links eligible unlocks to provider game, set and achievement IDs. These links let AC group past unlocks by game even after the scoring window closes. The shared catalog can include points, trophy grades and hidden flags. Older unlocks without a reliable match keep their dates and provider. Provider API keys and PlayStation tokens stay on your device. AC uses this data to run sync and Community features. AC does not sell it or use it for ads, analytics or model training.

**What other players see.** Synced AC players can see your chosen username or generated display name, profile totals, pinned trophies, level, ranking, badges and Sprint Trophy Case results. Sprint participants share their credited unlocks, with achievement details where available. Other players see no exact unlock dates. Followers can compare individual unlock status, including hidden achievements, for matching sets. Your Steam ID, unlock dates and private history stay private. You can mute, block or report players from Community. A block stops comparisons in both directions.

**Leaving or switching devices.** Turn off **Sync unlocks** to pause this device. **Settings → Account & privacy** lets you export your cloud data, revoke devices, stop sync everywhere or **Delete cloud data** after verifying with Steam. Close the Steam tab with **×**, reopen **Account & privacy** and choose **Permanently delete cloud data**. Deletion signs out every device. Local history and saved backups remain on each device until you delete them under **On-device data**. Keep a local backup for a full restore. A shared milestone folder is available under **Plugin Settings → Notifications → Milestones**.

## Support

[Missing achievements?](https://github.com/parvagans/achievement-companion/discussions/21) Use **Plugin Settings → Diagnostics → Copy support info** to prepare a report. Review it before sharing.

[Report a bug](https://github.com/parvagans/achievement-companion/issues) · [Ask the community](https://github.com/parvagans/achievement-companion/discussions) · [Email support](mailto:achievement-companion@proton.me)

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
