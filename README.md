# Achievement Companion

<p align="center">
  <img src="https://img.shields.io/badge/Steam%20Deck-Game%20Mode-1b6ac9?logo=steamdeck&logoColor=white" alt="Steam Deck and SteamOS Game Mode">
  <img src="https://img.shields.io/badge/Decky%20Loader-plugin-7357ff" alt="Decky Loader plugin">
  <img src="https://img.shields.io/badge/RetroAchievements-supported-ef7d00" alt="RetroAchievements supported">
  <img src="https://img.shields.io/badge/Steam-achievements-171a21?logo=steam" alt="Steam achievements">
</p>

<p align="center">
  <a href="#local-rpcs3-trophies-inside-steam"><img src="https://img.shields.io/badge/PS3-supported-003791" alt="PS3 trophies supported via RPCS3"></a>
  <a href="#local-playstation-4-trophies-with-shadps4"><img src="https://img.shields.io/badge/PS4-supported-003791" alt="PS4 trophies supported via shadPS4"></a>
  <a href="#local-xbox-360-achievements-with-xenia-canary"><img src="https://img.shields.io/badge/Xbox%20360-supported-107c10" alt="Xbox 360 achievements supported via Xenia Canary"></a>
  <a href="#native-steam-integration"><img src="https://img.shields.io/badge/Steam%20UI%20languages-EN%20%C2%B7%20DE%20%C2%B7%20PL%20%C2%B7%20ES%20%C2%B7%20RU-7357ff" alt="Native Steam UI available in English, German, Polish, Spanish, and Russian"></a>
</p>

<p align="center">
  <strong>Your retro milestones. Your Steam completions. All in Game Mode.</strong>
</p>

<p align="center">
  <a href="#installation"><strong>Install</strong></a>
  ·
  <a href="https://github.com/parvagans/achievement-companion/releases/latest">Latest release</a>
  ·
  <a href="#native-steam-integration">Native Steam integration</a>
  ·
  <a href="#screenshots">Plugin screenshots</a>
</p>

**See your achievements on Steam’s own game pages.** Achievement Companion brings RetroAchievements, PlayStation Network trophies, and local console progress into Steam’s library on Steam Deck, Steam Machine, and compatible SteamOS devices through Decky Loader. Quick Access and full-screen views help you browse your Steam and RetroAchievements collections and pick your next unlock.

## Native Steam integration

Achievement Companion’s additions to native Steam follow Steam’s display language in German, Polish, Spanish, and Russian. English is the fallback. To choose another language, expand **Language** under **Plugin Settings** in Quick Access. With the Steam/Decky theme, open **Settings & Support → Appearance** first.

[PlayStation Network trophies](#playstation-network-trophies) · [Local console trophies and achievements](#local-console-trophies-and-achievements) · [Optional console styles](#optional-console-styles-in-my-achievements) · [Match a physical disc](#match-a-physical-disc) · [RetroAchievements](#retroachievements-inside-steam) · [Game-page badges](#native-game-page-status-badges)

### PlayStation Network trophies

1. In Quick Access, open **PlayStation Trophies → Sign in to PlayStation**. Complete Sony’s sign-in in the Steam browser, then return to Quick Access.
2. On the non-Steam game’s library page, select the PlayStation logo beside **Play**. Search your trophy history and confirm the matching title and platform.
3. Open **My Achievements** from the game page or **STEAM → Achievements** while the shortcut is running. Steam shows trophy art, grades, unlock dates, sets, and available progress.

The last saved trophy list stays available after sleep or restart. Achievement Companion checks for newly synced trophies while the list is open. Use **Refresh trophies** in the PlayStation dialog to check on demand. **Disconnect PlayStation account** in Quick Access removes the saved session and trophy links for your Steam profile.

Confirmed PS5 titles offer **PS5 style** in **My Achievements** and show a PS5 logo and trophy counts on Classic and Minimal game-page badges. When PlayStation Network supplies progress for a locked trophy, PS5 style shows a bottom-edge bar and percentage. Steam’s default view shows progress on the right, with larger counts and bars on wider displays.

### Local console trophies and achievements

Starting with **0.43.0**, supported PS3, PS4, and Xbox 360 shortcuts show local progress in **Your Stuff → Achievements** and Steam’s full **My Achievements** list. Open the list from the **Achievements** icon beside **Play** or from the **Classic** or **Minimal** Achievement Companion badge.

> **First launch required for PS3, PS4, and Xbox 360.** Launch each game at least once in RPCS3, shadPS4, or Xenia Canary using the emulator profile you play on. Let the game start so the emulator can create that profile’s local trophy or achievement records. Then return to Steam and reopen the game’s shortcut. Achievement Companion reads those records to populate **Your Stuff** and **My Achievements**, even at zero unlocks.

While the game is running, press **STEAM → Achievements** to open its list in the native Steam overlay. Progress reads work offline without setting up a Steam or RetroAchievements Web API key. When Steam displays a hidden trophy or achievement individually, its row shows a padlock until you earn it. These console shortcuts show dated local unlocks in the native **Activity** tab. Select an unlock to open it in **My Achievements**. Community and Game Info are hidden.

#### Optional console styles in My Achievements

Open **My Achievements** on a matched console shortcut. Use **PS1 style**, **PS2 style**, **PS3 style**, **PS4 style**, **PS5 style**, **Blades style**, **N64 style**, **NES style**, or **SNES style** beside **Pin Achievements** to switch between the console theme and Steam’s standard appearance. Each console style starts on by default and the switch applies to all games for that console. While playing a supported shortcut, open **STEAM → Achievements** to use the same style in Steam’s overlay.

Matched RetroAchievements games for PS1, PS2, N64, NES/Famicom, and SNES show their achievement counts, mode, and available sets. The N64 header also shows RetroAchievements points when available. PS3 and PS4 themes show counts for bronze, silver, gold, and platinum trophies. The Xbox 360 Blades theme shows achievement progress and Gamerscore separately. The headers adapt to the available space. Steam’s search, filters, and footer controls remain available. **Show Global Stats** is hidden in the library list for locally tracked PS3, PS4, and Xbox 360 games.

<table>
  <tr><th>PS5 style · Grand Theft Auto VI</th><th>PS2 style · Grand Theft Auto: San Andreas</th></tr>
  <tr>
    <td><img src="docs/screenshots/0.45.0/ps5-gta-vi.png" alt="PS5 Trophy Collection hero and focused trophy in Steam My Achievements" width="100%"></td>
    <td><img src="docs/screenshots/0.45.0/ps2-san-andreas.png" alt="PS2 style showing RetroAchievements mode, achievement sets, and a focused achievement" width="100%"></td>
  </tr>
</table>

More console styles · [PS1 – Spyro the Dragon](docs/screenshots/0.45.0/ps1-spyro.png) · [N64 – Ocarina of Time](docs/screenshots/0.45.0/n64-ocarina-of-time.png) · [SNES – Super Mario World](docs/screenshots/0.45.0/snes-super-mario-world.png) · [NES – Tetris](docs/screenshots/0.45.0/nes-tetris.png)

<table>
  <tr><th>PS3 style · The Last of Us</th><th>PS4 style · Bloodborne</th><th>Blades style · Gears of War</th></tr>
  <tr>
    <td><img src="docs/screenshots/readme/native-rpcs3-the-last-of-us-ps3-style.png" alt="PS3 style in The Last of Us, with the Trophy Collection banner and counts by trophy grade" width="100%"></td>
    <td><img src="docs/screenshots/readme/native-shadps4-bloodborne-ps4-style.png" alt="PS4 style in Bloodborne, with separate progress for the base game and The Old Hunters" width="100%"></td>
    <td><img src="docs/screenshots/readme/native-xenia-gears-of-war-blades-style.png" alt="Blades style in Gears of War showing 30 out of 1,000 Gamerscore and the focused Completed Act 1 on Casual row" width="100%"></td>
  </tr>
</table>

[PS3 focused trophy](docs/screenshots/readme/native-rpcs3-the-last-of-us-ps3-style-focused.png) · [PS4 focused trophy](docs/screenshots/readme/native-shadps4-bloodborne-ps4-style-focused.png)

#### Local RPCS3 trophies inside Steam

Use a verified RPCS3 or EmuDeck shortcut to a PS3 disc ISO, extracted disc, or supported installed game. An extracted game shortcut can point to `PS3_GAME/USRDIR/EBOOT.BIN`. Encrypted Redump ISOs use the matching local disc key. Steam shows trophy grades, available artwork, and unlock history for the selected RPCS3 profile.

Supported collections show their separate trophy sets in Steam. Launch each game in the collection once so RPCS3 can initialize every set. If RPCS3 only has progress records for part of a trophy set, the game card shows how many unlocks it could verify and how many trophy states are unknown. Open the game card again after RPCS3 updates its records.

#### Local PlayStation 4 trophies with shadPS4

Use a verified EmuDeck or shadPS4 shortcut to an installed PS4 game. Achievement Companion’s own `ac-shadps4-trophies` reader loads the selected shadPS4 user’s local trophy files so Steam can show trophy grades, groups, artwork, and progress. [shadPS4 on SteamOS](https://emudeck.github.io/emulators/steamos/shadps4/)

#### Local Xbox 360 achievements with Xenia Canary

Use an EmuDeck or direct Xenia Canary shortcut to an Xbox 360 disc ISO, a direct XEX executable, an STFS package such as Xbox Live Arcade, a Games on Demand package, or a ZArchive. For a direct shortcut, Achievement Companion follows Steam’s **Target**, **Start In**, and **Launch Options**. It supports portable installs, the default native Linux data directory, and explicit local `--storage_root`, `--config`, and `--content_root` paths. A standalone Windows executable under Wine or Proton needs portable mode or an explicit storage root so Achievement Companion can identify its profile.

After you launch the game once with a Xenia Canary profile, Steam shows earned and available Gamerscore in **Your Stuff** and **My Achievements**. A compact Gamerscore card on matched shortcuts opens Steam’s native **My Achievements**. Achievement Companion reads each icon from the selected profile first and fills missing artwork from the verified game’s embedded resources. Visible locked artwork appears in grayscale.

#### In-game emulator achievement toasts

Expand **Emulator Toast Settings** under **Plugin Settings** in Quick Access. With the Steam/Decky theme, open **Settings & Support → Appearance** first. **Off** is the default and leaves popups to the emulator. **AC toast** offers a PS2 crystal-glass popup, the Xbox 360 Blades capsule, and PS3- and PS4-inspired trophy popups. **Steam toast** uses Steam’s regular notification presentation.

With **AC toast** selected, choose PS2, Xbox 360, PS3, or PS4 under **Console**. Each console saves its own size, position, and sound. Pick **Use another console** to change the popup style for that console. Keep the console defaults, use the built-in chime, choose an MP3, WAV, or Ogg clip up to 1 MB from your device, or mute the toast.

Select **Preview toast** to try the selected console’s settings without launching a game. **Steam toast** mode also has a preview that uses Steam’s standard popup and sound.

In-game examples on Steam Deck · [PS2](docs/screenshots/0.45.0/ps2-ghost-recon-2-toast.png) · [PS3](docs/screenshots/0.45.0/ps3-the-last-of-us-toast.png) · [PS4](docs/screenshots/0.45.0/ps4-bloodborne-toast.png) · [Xbox 360](docs/screenshots/0.45.0/xbox-360-mw2-toast.png)

**AC toast** turns off native trophy or achievement popups when it can verify the shortcut and its active configuration before launch. After you leave AC toast mode, it restores the prior popup settings once running emulator games have closed. If the shortcut or configuration needs manual setup, turn off **Show trophy popups** in RPCS3 or set `show_achievement_notification = false` under `[UI]` in Xenia Canary. A Xenia command-line value takes precedence over a game override, and a game override takes precedence over the main config. **Steam toast** uses manual setup.

Newer shadPS4 builds use a shared notification switch. In **AC toast → Console → PS4**, enable **Mute shadPS4 popups** to let AC turn off that switch. Alternatively, disable native popups in shadPS4 and relaunch the game. [shadPS4 settings](https://github.com/shadps4-emu/shadPS4/wiki/II.-Setting-up-shadPS4-%5BUsers%5D/74bb4de22bcd2a8e027d41b8e224b6e82400f065)

For PS2, sign in to the same RetroAchievements account in AC and PCSX2, keep PCSX2 file logging enabled, and launch the game from its Steam shortcut. AC reads new unlocks from PCSX2’s log and uses its built-in chime by default. For **Steam toast** or manual setup, turn off **Notifications** and **Achievement Unlock Sound** in PCSX2 before launching the game. PCSX2 versions with only a master achievement sound setting require turning that off manually. Portable profiles, physical discs, and conflicting per-game overrides are outside automatic takeover.

For the Blades capsule, you can save a short MP3 as `xbox-360-unlock.mp3` in Achievement Companion’s Decky settings folder. [Xbox Wire’s personal-use Xbox 360 chime](https://news.xbox.com/en-us/2011/10/07/download-the-achievement-unlocked-sound/)

For the PS3 and PS4 **Console default**, place your own PlayStation trophy MP3 named `ps3-trophy-sound-effect.mp3` in the same folder. Both styles use that chime. The built-in chime plays when that file is absent.

<table>
  <tr>
    <th width="50%">PS3 · Dante’s Inferno</th>
    <th width="50%">PS3 · God of War Collection Vol. II</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-rpcs3-dantes-inferno-my-achievements.jpg" alt="Dante’s Inferno in Steam My Achievements showing four unlocked RPCS3 trophies and their dates" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-rpcs3-god-of-war-collection-ii-my-achievements.jpg" alt="God of War Collection Volume II in Steam My Achievements showing separate RPCS3 trophy sets" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">PS4 · Ratchet &amp; Clank</th>
    <th width="50%">PS4 · Bloodborne</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-shadps4-ratchet-and-clank-my-achievements.jpg" alt="Ratchet and Clank in Steam My Achievements showing earned shadPS4 trophies with artwork, grades, and unlock dates" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-shadps4-bloodborne-my-achievements.jpg" alt="Bloodborne in Steam My Achievements showing separate base-game and The Old Hunters shadPS4 trophy groups" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">Xbox 360 · Gears of War / My Achievements</th>
    <th width="50%">Xbox 360 · Gears of War / Activity</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-xenia-gears-of-war-my-achievements.png" alt="Gears of War in Steam My Achievements showing Prison Breakout and 10 out of 1,000 Gamerscore" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-xenia-gears-of-war-activity.png" alt="Gears of War in Steam Activity showing the dated Prison Breakout unlock and its achievement artwork" width="100%"></td>
  </tr>
</table>

#### Match a physical disc

1. Create a separate non-Steam shortcut for each physical game. Set **Target** to your PCSX2 or RPCS3 executable and put the optical-drive path, such as `/dev/sr0`, in **Launch Options**. An existing shortcut with the drive path after the executable in **Target** also works. PCSX2 also accepts aliases such as `/dev/cdrom` or `/dev/dvd` when Linux resolves them to the optical drive.
2. Insert the disc and open that shortcut’s Steam library page. On the **Play** row, highlight the round **Disc Match** icon and press **A** for **Read Inserted Disc**.
3. Check the detected title in **Save Disc Match?**, then select **Save Match**. The saved match keeps the game associated with that shortcut after you eject the disc. Use **Replace Match** or **Clear Match** in the same dialog to manage it.

- **PS2 / PCSX2.** Configure your RetroAchievements account and API key in Achievement Companion. To see the saved disc’s achievements under **STEAM → Achievements**, insert the matching disc before launching the shortcut so Achievement Companion can verify it.
- **PS3 / RPCS3.** Use a supported Blu-ray drive and launch the game once in RPCS3 to initialize the selected profile’s local trophies. When opening **STEAM → Achievements** in game, Achievement Companion checks the inserted disc against the saved match.

<img src="docs/screenshots/readme/native-rpcs3-disc-match-play-row.jpg" alt="God of War Collection Volume II in Steam with the round Disc Match button highlighted on the Play row" width="100%">

*The highlighted disc icon starts the read from the native Steam library page.*

### RetroAchievements inside Steam

For a non-Steam shortcut that Achievement Companion can confidently match to a RetroAchievements game:

- **Activity** groups dated unlocks by day in Steam's native layout. Tiles include the exact unlock time and Hardcore or Softcore mode; selecting one opens **My Achievements** at that achievement.
- **Up Next** shows game progress and up to three recommendations, with your pinned target first. Press **Y Pin/Unpin** on a focused card to choose or remove a manual target; the native footer shows the action and a filled thumbtack marks the pinned achievement. **X Skip** hides a suggestion, and selecting a card finds it in the native achievement list. Open **Pinned Achievements** from the Up Next toolbar to browse or remove saved pins. Change Beat/Master goals in Goal Settings or restore hidden suggestions individually or all at once in Suggestions. Pins and hidden choices sync with QAM and full-screen. Win Condition, Progression, and Missable labels clarify recommendations; completed goals show a completion message unless an unfinished manual pin remains active.
- **Your Stuff → Achievements** shows badge artwork, descriptions, progress, locked and unlocked states, and unlock times or global rates when RetroAchievements provides them. Earned artwork appears in color and locked artwork in grayscale. Win Condition, Progression, and Missable labels also appear in the full native list.
- **Community → Playtime Stats** shows RA community milestones and sampled median times in Steam's game-page layout. Its Casual/Hardcore control is separate from your saved achievement mode: Hardcore shows Beat and Mastered statistics; Casual shows Beat and Completed statistics. **Latest Masters** shows up to ten recent mastery entries with artwork, ranks, and dates. Unavailable values are omitted, and missing profile artwork falls back to initials.
- **Game Info** adds a native metadata view with the matched game's cover, system, release date, developer, publisher, genre, and achievement availability when those fields are provided.

**ROM matching:** Achievement Companion matches Steam ROM Manager, EmuDeck, and supported manually configured shortcuts using RetroAchievements ROM hashes. A manually added PCSX2 shortcut can put the ISO path in Steam’s **Target** or **Launch Options** field. Supported media include direct ROMs, ZIP archives, M3U playlists, raw disc images, PSP/PS2 CSO and ZSO, CHD CD/DVD, and GameCube/Wii RVZ, WIA, GCZ, Nintendo CISO, and WBFS. Compressed disc containers are read without extracting temporary ISO files. M3U follows RetroAchievements' first-disc identification policy; ambiguous or unrecognized revisions remain unmatched rather than being guessed from their titles.

<table>
  <tr>
    <th width="50%">Native Activity</th>
    <th width="50%">Your Stuff / Achievements</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-activity.png" alt="RetroAchievements shown in Steam's native Activity interface" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-achievements.png" alt="RetroAchievements shown in Steam's native Your Stuff Achievements interface" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">Up Next / Beat goal</th>
    <th width="50%">Up Next / Master goal</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-up-next_beat-goal.png" alt="RetroAchievements Up Next in Steam with a Beat goal and Win Condition recommendation for StarCraft 64" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-up-next_master-goal.png" alt="RetroAchievements Up Next in Steam with a Master goal and Missable recommendations for The Legend of Zelda: Ocarina of Time" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">Community / Playtime Stats</th>
    <th width="50%">Game Info</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-community.png" alt="RetroAchievements Playtime Stats and Latest Masters shown in Steam's native Community interface" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-gameinfo.png" alt="RetroAchievements cover art and metadata shown in Steam's native Game Info interface" width="100%"></td>
  </tr>
</table>

#### Pin achievements from Steam game pages

1. On a matched RetroAchievements shortcut, select the **Achievements** icon on the library Play row, or open **Your Stuff → Achievements** and choose **View My Achievements**. In the full Steam list, turn on **Pin Achievements** and press **X** to pin or unpin a locked row. Pressing **B** from a list opened through Activity or Up Next returns to the originating tile or recommendation.
2. If Achievement Companion has verified the game's RetroAchievements subsets, use Steam's **All Sets** filter to switch between sets. The library list shows separate progress totals, and each set can save its own target.
3. In the **Your Stuff** preview on a supported Steam game or matched RetroAchievements shortcut, press **Y** when the footer offers **Pin** or **Unpin**. Matched RetroAchievements shortcuts also have a native **Up Next** tab with **Pinned Achievements**. Switch to **Steam** in the viewer to see your native Steam pins when both providers are connected.

For matched RetroAchievements shortcuts, Steam's **X Pin/Unpin** and Achievement Companion's pin controls edit the same target for each set. For ordinary Steam games, pinning and unpinning in either place changes the same Steam list when Achievement Companion is connected to the signed-in Steam account. If you have several Steam pins, open **Choose a Steam Pin for Up Next** to pick which one to show first. Existing Achievement Companion Steam pins are added to the shared list when you next open the corresponding game in Achievement Companion.

<table>
  <tr>
    <th width="50%">Pin from Your Stuff</th>
    <th width="50%">Manage pins from Up Next</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-ra-pinning-06-your-stuff-pin.jpg" alt="Super Smash T.V. in Your Stuff with a locked achievement focused and Y Pin in the footer" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-ra-pinning-03-pinned-achievements.jpg" alt="Pinned Achievements opened from native Up Next with Steam and RetroAchievements tabs and Details and Unpin actions" width="100%"></td>
  </tr>
</table>

<p align="center">
  <strong>Pin from Steam's native All Achievements page</strong><br>
  Turn on <strong>Pin Achievements</strong>, focus a locked achievement, and press <strong>X</strong>.
</p>

<p align="center">
  <img src="docs/screenshots/readme/native-ra-pinning-07-all-achievements-pin.png" alt="Super Smash T.V. in Steam's native All Achievements list, with a locked achievement focused and X Pin Achievement in the footer" width="720">
</p>

<p align="center">
  <img src="docs/screenshots/readme/ra-native-steam-achievement-sets.png" alt="Ocarina of Time in Steam's native All Achievements page with separate base, Bonus, and Glitch Showcase progress and a pinned subset achievement" width="720">
</p>

#### In-game Achievements from the STEAM menu

While a matched RetroAchievements game is running, press **STEAM**, select the running game, and open **Achievements**. Steam displays your RetroAchievements progress, locked and unlocked rows, and saved pin for the running game's base set. The library achievement page also shows verified subsets.

Turn on **Pin Achievements** in the panel, then use **X** on a locked achievement to pin it or remove the pin. The same pin appears in Achievement Companion's **Up Next** and **Pinned Achievements**. Press **B** to return to the running game's menu.

<table>
  <tr>
    <th width="50%">Find Achievements in the STEAM menu</th>
    <th width="50%">View RetroAchievements and your pin</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-menu-in-game.png" alt="Steam Deck's in-game STEAM menu with Achievements focused for Ghost Recon 2" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-overlay-achievements.png" alt="Steam's native in-game Achievements panel for Ghost Recon 2 showing 3 of 56 achievements and a pinned RetroAchievements target" width="100%"></td>
  </tr>
</table>

#### In-game Guides from the STEAM menu

While the matched game is running, press **STEAM** and select **Guides** between **Achievements** and **Notes**. The native dialog shows your pinned achievement's RetroAchievements page, a community **Mastery Guide**, and **Game Discussion** when available. If the set has no forum link, the dialog links to its RetroAchievements game page.

Press **A** to open a resource in Steam's browser. Press **B** to close the dialog and return to **Guides**. Guide and discussion pages need an internet connection.

<table>
  <tr>
    <th width="50%">Find Guides in the STEAM menu</th>
    <th width="50%">Choose a guide or discussion</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-menu-guides.png" alt="Ocarina of Time's running-game menu with Guides focused between Achievements and Notes" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-native-steam-guides-dialog.png" alt="Steam's native Guides dialog for Ocarina of Time, showing Mastery Guide, Game Discussion, and Close" width="100%"></td>
  </tr>
</table>

### Native game-page status badges

Library game-page badges show progress, Steam Perfected, and RetroAchievements Beaten or Mastered. Supported local console shortcuts also show their PS3, PS4, or Xbox 360 logo and an In Progress, Complete, or Platinum status when applicable. Select a badge to open the game’s native **My Achievements** list. Choose the colorful **Classic** or monochrome **Minimal** style, then select Small, Medium, or Large and one of six positions. Both styles support controller focus and activation alongside Steam's normal game-page navigation.

Classic has separate colors for each status: Perfected Purple, Mastered Gold, Beaten Blue, and In Progress Gray by default. Minimal uses a charcoal surface and monochrome artwork. Switching styles keeps your Classic color choices. New installations use Classic and Small; settings saved before badge sizes were introduced retain the original Large layout. Unmatched non-Steam games do not receive a badge.

<p align="center">
  <strong>Classic</strong><br>
  <img src="docs/screenshots/readme/game-page-status-badges.png" alt="Small, Medium, and Large Steam Game Mode badges for RetroAchievements Mastered, Beaten, and In Progress; Steam Perfected and In Progress; and loading" width="100%">
</p>

<p align="center">
  <strong>Minimal</strong><br>
  <img src="docs/screenshots/readme/game-page-status-badges-minimal.png" alt="Small, Medium, and Large monochrome Minimal game-page badges for RetroAchievements Mastered, Beaten, and In Progress; Steam Perfected and In Progress; and loading" width="100%">
</p>

#### Up Next preview

Show your current Steam or matched RetroAchievements target beside the native badge. The preview follows the badge's position and width, uses a neutral Minimal-style surface with either badge style, and includes achievement artwork, a title, and a small thumbtack for a manual pin. Select the target to jump to its row in Steam’s **My Achievements**. Press **B** to return to the game page. [Developer navigation convention](docs/native-steam-achievement-navigation.md)

In **Badge appearance**, set **Up Next Preview** to **On Focus** (the default), **Always Show**, or **Hidden**. On Focus shows the preview while the badge has controller focus or mouse hover; Always Show keeps it with the native game page; Hidden leaves the badge available without a preview.

The separate **Achievement Description** setting uses the same three options and also defaults to **On Focus**. Show the available description on focus, whenever the preview is visible, or never. This controls only the description: a Hidden preview stays hidden regardless of the description setting. If a complete description cannot fit safely, the preview falls back to its compact title/artwork presentation; full text remains available in achievement details.

<table>
  <tr>
    <th width="50%">Classic badge with Up Next</th>
    <th width="50%">Minimal badge with Up Next</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/native-page-up-next-achievement.png" alt="Classic RetroAchievements Beaten badge with an Up Next preview showing Chapter 2 - Speedrun and its description" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/native-page-up-next-achievement-minimal.png" alt="Minimal RetroAchievements Beaten badge with an Up Next preview showing Chapter 2 - Speedrun and its description" width="100%"></td>
  </tr>
</table>

## Start here

1. [Install Achievement Companion](#installation) through Decky Extended Plugins or from the latest GitHub release.
2. Open it in Game Mode and connect RetroAchievements, Steam, or both. These providers use separate API keys. See [Requirements](#requirements).
3. Check **Current Game** or **Continue Playing** in Quick Access for your next goal, or open a full-screen game page to explore your progress.

For [local console progress](#local-console-trophies-and-achievements), open a supported emulator shortcut directly from your Steam library. To link trophies from your PlayStation account, follow [PlayStation Network setup](#playstation-network-trophies).

Achievement Companion is an independent community project, not affiliated with or endorsed by Valve, RetroAchievements, or Decky Loader. See [Third-Party Notices](THIRD_PARTY_NOTICES.md) for licenses and trademark information.

## Highlights

- **[Choose your next unlock](#quick-access-menu):** pin a Steam or RetroAchievements target from Achievement Companion or [the native Steam achievement views](#pin-achievements-from-steam-game-pages), and manage your saved targets from Quick Access or RetroAchievements Up Next.
- **[Stay in Game Mode](#retroachievements-inside-steam):** view RetroAchievements in Steam's Activity, Up Next, Your Stuff, Community, and Game Info sections. Open the native achievement list from the library or use [Achievements and Guides in the STEAM menu](#in-game-achievements-from-the-steam-menu) while a matched shortcut is running.
- **[Explore both collections](#screenshots):** use controller-friendly profiles, searchable games and achievements, progress views, activity calendars, and achievement details.
- **Understand Steam completions:** SteamHunters adds community rarity, completion times, DLC requirements, achievement groups, and obtainability data where available. Personal SteamHunters profile data is optional.
- **[See progress and your next target in your library](#native-game-page-status-badges):** choose Classic or Minimal status badges and an optional Up Next preview on native game pages.
- **Make it yours:** choose a theme in **Quick Access → Plugin Settings → Theme Settings**. Progress and award colors keep their meaning across themes.

RetroAchievements and Steam keep their own progression rules. Choosing a RetroAchievements Beat or Master goal changes recommendations and presentation, not the recorded accomplishment.

**Explore:** [Native Steam integration](#native-steam-integration) · [Data synchronization](#retroachievements-data-synchronization) · [Quick Access](#quick-access-menu) · [Pinned achievements](#pinned-achievements) · [RetroAchievements inside Steam](#retroachievements-inside-steam) · [Full-screen game pages](#full-screen-game-pages) · [Game-page badges](#native-game-page-status-badges) · [Privacy](#privacy) · [Credits](#credits-and-acknowledgements)

## Requirements

- A Steam Deck, Steam Machine, or compatible SteamOS device running Game Mode, with [Decky Loader](https://decky.xyz/) installed.
- **For RetroAchievements features:** a RetroAchievements account and Web API key.
- **For Steam features:** a Steam Web API key. Achievement Companion detects the signed-in account when possible; SteamID64 is available as a fallback.
- **For PlayStation Network trophies:** a PlayStation account with trophy history and a non-Steam shortcut for the game you want to link.

## Installation

### Decky Extended Plugins

If [Decky Extended Plugins](https://decky-extended-plugins.beallio.com/) is already configured in Decky Loader, find Achievement Companion there and install it through Decky.

### Manual first-time installation

If Decky Extended Plugins is not configured, install Achievement Companion manually the first time:

1. Download the release ZIP from [GitHub Releases](https://github.com/parvagans/achievement-companion/releases/latest).
2. In Game Mode, open Decky Loader settings and enable **Developer Mode** under **General → Other**.
3. Open the **Developer** tab and choose **Browse for ZIP file** to select the downloaded ZIP, or choose **Install from URL** and enter the direct release ZIP URL.
4. Install the plugin, restart the Deck if needed, and open Achievement Companion from Decky.
5. Connect your chosen provider or providers from the setup screens.

For RetroAchievements, enter your username and the Web API key from **Settings → Authentication**. For Steam, enter a Web API key; if the signed-in account is not detected automatically, enter its SteamID64.

## Quick Access Menu

<p align="center">
  <img src="docs/screenshots/readme/achievement-companion-hero.png" alt="Achievement Companion Quick Access showing a pinned RetroAchievements target and the focused Pinned Achievements header shortcut" width="520">
</p>

The game comes first, with compact shortcuts beside the heading: the **header thumbtack** opens Pinned Achievements, and your **avatar** opens your full-screen profile. Both shortcuts remain available when there is no game to recommend.

The provider menu, RetroAchievements profile, and game overview adapt to the space Steam makes available. **What's New** opens the latest release on GitHub.

### Up Next

Quick Access shows a **Current Game** or **Continue Playing** card for each connected provider, with progress and one Up Next recommendation. Open its details, skip it, or browse the game's achievements. Larger game titles and descriptions beneath the achievement artwork/title row keep the recommendation readable. Automatic RetroAchievements suggestions follow the selected global or per-game Beat or Master goal; Steam prioritizes unfinished recent games with eligible achievements.

Use the **thumbtack in the game card’s action row** to pin or unpin the current recommendation. A filled thumbtack marks your manual target, which takes priority over automatic suggestions without changing your Beat/Master goal. Pins are saved separately for each account and game and shared across Quick Access, full-screen Overview, and supported native Steam views. Removing or completing a pin restores automatic selection; RetroAchievements pins respect the completion mode selected when pinned. **Set as Up Next** and **Remove from Up Next** also remain available in the existing suggestion and achievement-detail menus.

Open a game for up to three recommendations and a complete achievement browser. Search titles and descriptions, filter and sort results, or choose Detailed or Compact rows. **Actions** opens Game Info, goal and suggestion controls, and the full-screen page. After viewing achievement details, you return where you left off.

<table>
  <tr>
    <th width="50%">Beat goal</th>
    <th width="50%">Master goal</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/qam-up-next-goal-beat.png" alt="RetroAchievements QAM Continue Playing card for StarCraft 64 with a focused Beat recommendation and compact header shortcuts" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/qam-up-next-goal-master.png" alt="RetroAchievements QAM Continue Playing card for Portal 64 with a focused Master recommendation and full-width description" width="100%"></td>
  </tr>
  <tr>
    <th colspan="2">Achievement browser</th>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/readme/qam-achievement-browser.png" alt="Achievement Companion QAM achievement browser with Search and Sort & View controls" width="50%"></td>
  </tr>
</table>


### Pinned Achievements

Open the **header thumbtack** to view saved targets across your configured Steam and RetroAchievements accounts. When both providers are connected, switch tabs to see each provider’s pins and counts. Each entry shows its game, achievement, description when available, and RetroAchievements completion mode where relevant.

Choose **Details** to inspect an achievement or **Unpin** to remove the saved target. From Details, **View Game** opens the compact game overview; **B** from that game returns to the pinned viewer at the originating entry. **Close** or **B** in the viewer returns to its header shortcut. Unpinning updates the other supported views too.

The header thumbtack opens this viewer; the thumbtack inside the Up Next action row continues to pin or unpin the current recommendation.

<table>
  <tr>
    <th width="50%">Steam pinned achievements</th>
    <th width="50%">RetroAchievements pinned achievements</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/steam_pinned_achievements.png" alt="Pinned Achievements modal with the Steam tab selected, game and achievement information, and Details and Unpin actions" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra_pinned_achievements.png" alt="Pinned Achievements modal with the RetroAchievements tab selected, console and Hardcore mode information, and Details and Unpin actions" width="100%"></td>
  </tr>
</table>

### Activity Calendar

Steam and RetroAchievements Activity Calendars **start collapsed**. Select the calendar heading and press **A** to expand or collapse it; the heading shows the configured week range. Each provider remembers its expanded/collapsed preference separately between sessions and restarts.

Expand the calendar to select a date and filter Recent Activity and the associated games. Collapsing keeps that filter active: the heading shows the selected date, and **Clear date filter** removes it without reopening the calendar. **B** exits calendar day navigation as before.

## Screenshots

### Provider profiles

<table>
  <tr>
    <th width="50%">RetroAchievements</th>
    <th width="50%">Steam</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-profile.png" alt="RetroAchievements full-screen profile dashboard" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-profile.png" alt="Steam full-screen profile dashboard" width="100%"></td>
  </tr>
</table>

### Games, Activity, and Analytics

Both providers include Analytics alongside Activity; use LT/RT to switch between them. The Games view combines its existing search and filters with **Sort & View** and Detailed or Compact layouts.

<table>
  <tr>
    <th width="50%">RetroAchievements Games</th>
    <th width="50%">RetroAchievements Activity</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-games.png" alt="RetroAchievements full-screen Games view" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-activity.png" alt="RetroAchievements full-screen Activity view" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">Steam Games</th>
    <th width="50%">Steam Activity</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-games.png" alt="Steam full-screen Games view" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-activity.png" alt="Steam full-screen Activity view" width="100%"></td>

  </tr>
  <tr>
    <th width="50%">RetroAchievements Analytics</th>
    <th width="50%">Steam Analytics</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-analytics.png" alt="RetroAchievements full-screen Analytics view with unlock insights, trends, and calendar" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-analytics.png" alt="Steam full-screen Analytics view with unlock insights, trends, and calendar" width="100%"></td>
  </tr>
</table>

## Full-screen game pages

The Overview puts personal progress, the latest unlock, provider metrics, and up to three Up Next recommendations on one screen. The three achievement cards share equal height and consistent spacing; descriptions use two-line summaries, with complete text available in achievement details. Without an active manual pin, a completed goal replaces recommendations with a Beaten, Mastered, or Perfected milestone showcase.

Pin or unpin a recommendation with its adjacent **thumbtack**. The filled icon identifies the active manual target without repeating pinned or goal labels inside the card. Your target stays shared with Quick Access and supported native Steam views, and choosing one preserves the game's Beat/Master goal.

RetroAchievements keeps Hardcore and Softcore distinct. Its Beat goal favors Progression and Win Condition achievements; Master works toward the remaining set. Steam adds SteamHunters groups, DLC and obtainability filters, and community completion insights. Returning from details or Game Info takes you back to the originating menu and focused item.

The Achievements section adds title and description search to each provider's filters. Use **Sort & View** to switch between Detailed and Compact rows; returning from details or another section restores your filters, query, sorting, display mode, focus, and scroll position.

Eligible RetroAchievements games offer Community before optional statistics load. Missing provider medians remain omitted; the page does not invent values to fill its layout. Subsets appears only when at least one parent-child relationship has been verified, and saved discovery checkpoints allow unfinished verification to continue.

Controls stay consistent: A selects, L1/R1 changes sections, and B follows the current menu or dialog before leaving the page. Move Right from an Up Next achievement to its thumbtack and Left to return; A on the thumbtack pins or unpins without leaving Overview. X hides a focused Up Next suggestion; Y finds it in Achievements or returns to the top of that list. Footer positions stay stable when an action is unavailable.

<table>
  <tr>
    <th width="50%">Steam Overview</th>
    <th width="50%">Steam Achievements</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-game-overview-tab.png" alt="Steam full-screen Overview with Personal Progress, three Up Next achievements, SteamHunters metrics, and fixed X and Y footer actions" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-game-achievements-tab.png" alt="Steam full-screen Achievements with group and availability filters, rarity data, and Y Top in the fixed footer" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">Steam DLC / Groups</th>
    <th width="50%">SteamHunters Community</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-game-dlc-tab.png" alt="Steam full-screen DLC and achievement groups with completion progress" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/steam-fullscreen-game-community-tab.png" alt="SteamHunters community completion metrics and achievement rarity distribution" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">RetroAchievements Goal: Beat</th>
    <th width="50%">RetroAchievements Goal: Master</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-game-overview-goal-beat.png" alt="RetroAchievements full-screen Overview with Goal Beat and three classified progression recommendations" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-game-overview-goal-master.png" alt="RetroAchievements full-screen Overview with Goal Master and three remaining-set recommendations" width="100%"></td>
  </tr>
  <tr>
    <th width="50%">RetroAchievements Mastered</th>
    <th width="50%">RetroAchievements Achievements</th>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-game-overview-tab.png" alt="RetroAchievements Mastered milestone showcase with crown and laurel watermark, recorded Hardcore award, and latest unlock" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/readme/ra-fullscreen-game-achievements-tab.png" alt="RetroAchievements full-screen Achievements with type and missable filters, Hardcore status, points, and community rarity" width="100%"></td>
  </tr>
  <tr>
    <th colspan="2">RetroAchievements Community</th>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/readme/ra-fullscreen-game-community-tab.png" alt="RetroAchievements community player, mastery, median completion, and achievement rarity insights" width="50%"></td>
  </tr>
</table>

## RetroAchievements data synchronization

Quick Access, full-screen pages, matched Steam badges, and native Steam integrations share canonical RetroAchievements resources. The Decky backend persists validated responses in a local SQLite cache and applies resource-specific freshness policies. Concurrent consumers share requests through one scheduler, which paces dispatch, bounds retries, and honors provider cooldowns, including manual Retry. Freshness windows are application policy, not a claim about RetroAchievements API quotas.

- **Targeted refreshes:** profile data, game progress, Community statistics, catalogues, and Rich Presence have independent lifetimes. Opening a game does not fetch Community statistics just to decide whether its tab exists, and profile entry does not import lifetime achievement history.
- **Current Game and Continue Playing:** Rich Presence uses a separate 45-second freshness window, launch/exit notifications, and bounded visible-session checks. Current shortcut identity and corroborated session evidence govern local exit handling; later ROM transitions take precedence over initial launch mapping. Recently observed sessions remain Continue Playing candidates until authoritative recent-play records catch up. RetroAchievements does not identify the originating device, so presence is account activity rather than a guaranteed local-device signal.
- **Consistent presentations:** derived pages retain the canonical revisions used to build them. Re-entry rebuilds obsolete presentations from fresh local resources; open achievement lists remain stable. Targeted presence and Community updates reach mounted consumers without replacing the whole profile or resetting navigation.
- **Durable history and subsets:** achievement-history imports are bounded, resumable, and incremental, with distinct Hardcore/Softcore events and atomic checkpoints. Subset discovery persists verification checkpoints, retains established relationships through incomplete responses, and exposes Subsets only when verified children exist.
- **Loading and recovery:** required revalidation uses the branded loading presentation with a bounded foreground wait. Valid cached content remains usable after provider failures. Community keeps a native focus anchor across loading and ready states, and displays only statistics supported by available provider evidence.
- **Account and operation ownership:** account-scoped identities, exact content provenance, publication ownership, and durable invalidation fences prevent obsolete responses or delayed database reads from replacing newer canonical data. Cancelled consumers do not abandon authorized durability work; graceful shutdown drains owned invalidations.

The local cache survives plugin restarts. Profile, recent-play, progress, and history data remain revalidatable: resets, set revisions, and later provider activity can change them. Sync diagnostics expose storage health, request activity, cooldowns, and targeted recovery without requiring a cache wipe. See [RetroAchievements data reliability](docs/retroachievements-data-reliability.md) for resource policies, limits, and implementation details.

## Updates

After first-time installation, automatic update checks run when the previous check is at least 24 hours old and when the Deck reconnects to the internet. You can also check on demand from **Settings → About**. Downloads are verified before Decky asks you to confirm installation; updates are never installed unattended.

## Privacy

Provider requests go directly to RetroAchievements, Steam, PlayStation Network, SteamHunters, or GitHub Releases, depending on which features you enable. Achievement Companion does not require a separate project server. Decky handles API keys in the backend, and logs redact secret-like values. Validated RetroAchievements responses, achievement history, and synchronization checkpoints are stored locally. Account resources are isolated by credential scope, and cache identities omit API keys.

PlayStation sign-in happens in Sony’s page in the Steam browser. Decky’s backend exchanges Sony’s one-time authorization code and keeps the session credentials in the local secret store. Linked trophy snapshots are kept separately so Steam can display saved progress offline.

RPCS3, shadPS4, and Xenia trophy progress is read from local emulator profiles. Disc Match saves a verified game identity for the Steam account and shortcut that saved it.

SteamHunters personal profile data is optional and can be disabled under **Steam Settings → SteamHunters**. This does not disable SteamHunters community data used for game and achievement insights.

If a personal SteamHunters profile is unavailable, Achievement Companion uses meaningful Steam library data where possible and otherwise hides that section.

Local secret protection cannot protect against a compromised device. Rotate a key at its provider if you believe the Deck itself has been compromised.

## About the project

The maintainer uses AI tools for code generation and review, debugging, refactoring, documentation, and research. AI-assisted contributions are reviewed, adjusted where needed, and tested before being incorporated. Project design, maintenance, testing, and direction remain the maintainer's responsibility.

Achievement Companion does not provide games, ROMs, or BIOS files, unlock achievements, or modify games.

## Support Achievement Companion

If Achievement Companion is useful, star the [GitHub project](https://github.com/parvagans/achievement-companion), share feedback, or [open an issue](https://github.com/parvagans/achievement-companion/issues) to report a bug or suggest an improvement. Never include an API key in a public issue. If you would like to contribute financially, Ko-fi support helps cover ongoing development and maintenance.

For private questions or matters that do not belong in the public issue tracker, contact [achievement-companion@proton.me](mailto:achievement-companion@proton.me). Never send provider API keys or other secrets by email.

<p align="center">
  <a href="https://github.com/parvagans/achievement-companion">
    <img src="https://img.shields.io/badge/GitHub-Star%20the%20project-181717?style=for-the-badge&logo=github&logoColor=white" alt="Star Achievement Companion on GitHub">
  </a>
  <a href="https://ko-fi.com/parvagans">
    <img src="https://img.shields.io/badge/Ko--fi-Support%20development-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Support Achievement Companion development on Ko-fi">
  </a>
</p>

## Contributors

Thanks for testing console achievements and PlayStation trophies on Steam Machine and sharing screenshots, bug reports, and design feedback for 0.44.0 and 0.45.0. [@fajerblade](https://github.com/fajerblade)

## Credits and acknowledgements

Achievement Companion builds on and integrates with the work of these projects and services:

- [Decky Loader](https://decky.xyz/) and the [`@decky/ui` toolkit](https://github.com/SteamDeckHomebrew/decky-frontend-lib) provide the plugin host and native Game Mode controls.
- [RetroAchievements](https://retroachievements.org/) provides retro achievement data, while [rcheevos](https://github.com/RetroAchievements/rcheevos) supplies the console-specific hashing used to identify compatible ROMs.
- [nod](https://github.com/encounter/nod) reads Nintendo disc containers, [libchdr](https://github.com/rtissera/libchdr) handles CHD media, and [LZ4](https://github.com/lz4/lz4) handles ZSO decompression. Exact versions and licenses are documented in [Third-Party Notices](THIRD_PARTY_NOTICES.md).
- PCSX2 and RPCS3 support the PS2 and PS3 optical-disc shortcut workflows. [PCSX2](https://pcsx2.net/) · [RPCS3](https://github.com/RPCS3/rpcs3)
- RPCS3, shadPS4, and Xenia Canary create the local trophy and achievement records that Achievement Companion reads. [RPCS3](https://github.com/RPCS3/rpcs3) · [shadPS4](https://github.com/shadps4-emu/shadPS4) · [Xenia Canary](https://github.com/xenia-canary/xenia-canary)
- EmuDeck provides supported launcher shortcuts and the portable Xenia profile layout. [EmuDeck](https://www.emudeck.com/)
- [Steam](https://store.steampowered.com/) and the [Steam Web API](https://steamcommunity.com/dev) provide Steam identity, library, playtime, and achievement data.
- PlayStation Network provides trophy history, artwork, and available progress for shortcuts linked to a PlayStation account.
- [SteamHunters](https://steamhunters.com/) provides optional community and personal completion insights.
- [Decky Extended Plugins](https://decky-extended-plugins.beallio.com/) provides a community distribution channel for Achievement Companion.
- GitHub and Ko-fi support actions use their official brand assets; the Steam provider uses an icon from [Streamline](https://streamlinehq.com/).

For complete dependency licenses, bundled native-code notices, and trademark information, see [Third-Party Notices](THIRD_PARTY_NOTICES.md).

## License and notices

Achievement Companion is released under the [BSD-3-Clause License](LICENSE). Third-party dependency notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
