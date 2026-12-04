# Adaptive native console achievement hero

## Route and host ownership

The native My Achievements route injects the hero for verified RPCS3, shadPS4 and Xenia shortcuts and for verified RetroAchievements PS1, PS2, N64, NES/Famicom and SNES shortcuts on the signed-in Steam account. Each platform has an independent value in the native console style preference store.

Steam owns the scrolling pane, original cover/title/summary grid, toolbar, set filter, virtualized achievement rows, focus tree and Back stack. The original implementation added a trophy banner ahead of those three native header cells, which repeated totals and progress. The hero host adapter identifies the adjacent native grid by its `capsule`, `title` and `header` slots and a real heading. It replaces that grid visually only when it has confirmed all three slots and their content is passive. The original React elements remain mounted. An unknown layout or interactive header keeps Steam’s original header available. Disabling the console style removes the hero and the adapter’s marker and observers.

Steam supplies the actual game title, current capsule, optional portrait capsule and playtime. The header uses the portrait artwork when expanded if Steam provides it and falls back to the native capsule. RPCS3 and shadPS4 supply trophy totals, earned grades, unlock times and each set’s underlying group ID. The overall percentage is earned trophy count divided by total trophy count. The current providers supply no independent weighted PlayStation progression. Latest dated trophy is shown in expanded mode when available. Group completion requires the full set and the earned platinum indicator is independent.

The PS1 variant uses verified RetroAchievements platform ID 12, with exact recognized labels for older snapshots. Its light-gray shell frames the original multicolor PlayStation logo and an embossed disc-lid ring. The set headers and focused row use memory-card seams and green contacts. [RetroAchievements PlayStation catalog](https://retroachievements.org/system/12-playstation/games)

The PS2 variant keeps the ice-blue wordmark, glossy crystal artwork and RetroAchievements mode label. It uses the verified game title and the achievement models already supplied to Steam for the base game and its sets. The overall bar uses their combined counts in the active Hardcore, Softcore or combined view. The optional set disclosure and latest achievement use RetroAchievements terminology. The Steam shortcut retains its title and identity.

The N64 variant uses verified RetroAchievements platform ID 2, falling back to the exact console label on older snapshots lacking an ID. The cartridge-style hero shares the verified title, artwork, set counts and layout with the PS2 variant. Its points figure uses the achievement values and unlock state of the loaded sets in the active mode, and is omitted when point values are incomplete.

The SNES variant uses verified RetroAchievements platform ID 3, with exact recognized labels for older snapshots. The North American Super Nintendo wordmark sits on a warm-gray shell above the shared RetroAchievements progress and set controls. The focused row uses a violet bevel and a small red power light. [RetroAchievements SNES/Super Famicom catalog](https://retroachievements.org/system/3-snes-super-famicom/games)

The NES variant uses verified RetroAchievements platform ID 7, with exact NES/Famicom labels for older snapshots. Its red Nintendo Entertainment System wordmark sits inside a two-tone front-loader shell. The dark cartridge recess frames red progress and the focused row uses a rectangular red perimeter with a power light. [RetroAchievements NES/Famicom catalog](https://retroachievements.org/system/7-nes-famicom/games)

The PS4 hero drops a trailing `[shadPS4]` tag only when the remaining title matches the verified local title, ignoring casing, spacing and trademark marks for the comparison. The displayed title retains those marks. Uncategorized suffixes, ambiguous names and Steam metadata are preserved.

PS5 Style applies to shortcuts linked to a confirmed PS5 trophy set in PlayStation Network. For a shared set, the player selects PS5 explicitly. The header uses polished graphite, a white PlayStation 5 wordmark and curved blue reflections. The focused row pairs a single ice-white edge with a brighter blue reflection along its lower edge. Steam retains its global statistics switch with the style enabled.

The native library status badge uses the same verified PS5 trophy projection. It uses the existing badge settings independently of PS5 Style, shows progress across all linked trophy groups and opens Steam’s My Achievements.

Quick Access sends the NPSSO token to Decky for a one-time exchange. The backend verifies the account against PlayStation Network and persists the access and refresh tokens with the plugin’s local secret store. It uses the returned expiry times and renews access automatically. The unofficial endpoints follow the [psn-api documentation](https://psn-api.achievements.app/api-docs/authentication).

The PlayStation Trophies action on the native Play bar searches the connected account’s trophy history. After confirmation, the account, shortcut, and exact PSN trophy communication ID scope the verified local snapshot. Previous PSRay matches supply a search hint during relinking. The library and the in-game STEAM menu consume the same native query projection, including base and DLC groups. A fresh request runs on list entry and at one-minute intervals while the list is mounted. Offline operation or an expired session keeps the last successful snapshot available for the linked account. Unlinking clears the shortcut’s snapshot, and disconnecting removes the account and its saved links. Local emulator and confirmed RetroAchievements matches keep their existing controls.

Native My Achievements reuses verified data when Steam remounts the library view for the same shortcut. For RetroAchievements titles with a console theme, verified extra sets start loading on the game page. The background paints with the themed page and uses CSS gradients.

The Xbox 360 variant uses the same verified library host, artwork and playtime regions, adaptive layout and progress component. Its completion bar uses achievement counts. The separate Gamerscore figure uses the earned and available points reported by Xenia. Xenia currently supplies one flat achievement list per title, so the hero shows its overall progress and score without set controls. Its existing global Blades style preference continues to apply to every eligible Xbox 360 title.

## Scoped list refinements

The Gaming Mode overlay uses a separate compact achievement panel. The running shortcut’s verified projection supplies its PS1, PS2, PS3, PS4, PS5, Xbox 360, N64, NES or SNES hero there. Steam’s compact header has only the `capsule` and `title` slots, and the header region sits beside the scrollable list. The overlay adapter verifies this structure, scopes the theme to their shared parent and leaves Steam’s scrolling and controller navigation in place. The PlayStation trophy variants retain grade decoration, and Blades renders verified Gamerscore. The library style preference governs the overlay. Friend views, unverified games and other providers keep Steam’s panel.

The Deck renders the stock focus ring in a separate portal beneath `GamepadUI_Full_Root`. The theme marks the independently verified portal renderer and hides its ring only while a themed achievement row itself has active focus. Other native controls, including set controls, retain the Steam focus indicator. Each platform has its own glass treatment. The PS2 crystal layer uses a static vertical mask to keep dates and descriptions readable. Blades concentrates its curved reflections along the lower edge and uses a mounted-row observer to add score capsules only where Steam provides a verified row ID and matching description. It restores Steam’s original description when a row is recycled or the theme is disabled.

Every console style uses the same focus adapter in the library and in-game overlay. It reads Steam’s controller focus first and uses native DOM focus as a fallback. It updates the previous row, current row and verified portal ring. Focus-only class changes skip section decoration. Keep ancestor-wide relational selectors out of the themed stylesheets. Held scrolling on the Deck showed significant style recalculation when the browser discovered focus or list structure through those selectors. Compact layout, the RetroAchievements search toolbar and verified set containers use local markers. On the library page, the Blades backdrop can appear during the verified shortcut’s data load. The hero replaces the stock header after verified scores and a compatible passive header are available.

The native set headers and section rows retain Steam’s existing virtualizer, keys and controls. The list adapter identifies a zero-count unlocked or locked heading using Steam’s section key and explicit `isEmpty` value. It collapses the item’s measured height while the theme is enabled. Hidden headings, loading and empty-result rows are excluded. For PS2, PS3, PS4 and N64 the same adapter verifies each mounted set header against Steam’s exact group ID and collapse state. It batches visible-row updates per frame and removes markers on cleanup. The native set icon and chevron keep their SVG shapes and inherit the theme’s high-contrast color. Native controller focus remains available on the group control.

Steam supplies an exact fraction in the set bar’s `--percent` property and renders a separate caption. On the Deck that caption displayed `42,5%` while the English hero displayed `23.9%`. The native localization module now formats both surfaces and the expanded hero’s set breakdown with locale-aware punctuation and up to one decimal place. The adapter updates only the verified Steam caption’s percentage suffix and restores the original on cleanup. The progress fractions, counts, set membership and RA modes retain their existing sources. If a Steam update changes the caption structure, the adapter leaves its text available as rendered.

The Last of Us has 24 trophies in the current Deck data. Steam lists 23 visible locked trophies and one hidden. Bloodborne’s base set has 34 trophies, including 25 hidden and nine visible locked. Steam intentionally reports visible locked counts separately from the hidden group. The hero keeps the original totals and preserves Steam’s spoiler handling.

## Reusable layout and hardware

- `decky-native-achievement-hero.tsx` contains the shared hero structure and the bounded title, artwork and optional latest-trophy regions. Its visual tokens come from the platform skin. `decky-native-playstation-hero-style.ts` defines a pearl-lit, XMB-wave PS3 skin and a sapphire, angular PS4 skin.
- `decky-native-achievement-hero-layout.ts` observes the native scroll pane. Expanded mode requires at least 980 × 560 CSS pixels of usable pane. The typically scaled Deck UI is compact and a docked Deck can become expanded. Display mode, Steam UI scale and resize affect the same calculation. The observer publishes only when the mode changes and does not recreate the native list or explicitly reset scroll.
- The set disclosure starts collapsed. Opening it reveals up to four groups per page, with a single column in compact mode and multiple columns when the expanded layout has room. Duplicate display names receive a numbered label. Selecting a set uses its exact native group ID and Steam’s virtualizer. A group omitted by an active filter produces an inline status and preserves the user's filter.
- `steam_hardware.py` caches a normalized classification, which the frontend reads once through Decky. It reads `board_vendor`, `board_name`, `product_name`, `sys_vendor`, and, for other SteamOS devices, `chassis_type`. It checks the OS identifier in `os-release`. It does not read serial numbers or issue privileged hardware commands. The native Steam client’s internal `System.GetSystemInfo` exposes device hints alongside identifying fields. The public Steamworks signal exposes a broader device class through a game SDK interface, so the plugin uses local, allowlisted DMI reads. [Steamworks hardware APIs](https://partner.steamgames.com/doc/api/ISteamUtils?language=english)
- Valve’s `Jupiter` identifies Deck LCD, `Galileo` identifies Deck OLED, and retail Steam Machine reports `Fremont`. Classification requires an exact recognized name and a Valve vendor field. The checked Deck reports both Valve vendor fields and both Galileo model fields. For other SteamOS devices, known model families and handheld chassis type distinguish recognized handhelds from computers. Missing evidence returns unknown. Hardware classification is separate from provider and layout decisions. [Linux Deck DMI match](https://linux.googlesource.com/linux/kernel/git/torvalds/linux/+/refs/heads/master/sound/soc/codecs/nau8821.c) · [Retail Steam Machine report](https://github.com/ValveSoftware/SteamOS/issues/2873)

The glossy surfaces and focused row reflections use static CSS gradients and platform artwork. Focus moves without background or shadow animation during D-pad repeat. New platform marks, cleanup and layout activation belong to the hero owner. Other themes can use the structure and host adapter when their native layouts and data fit.

## Platform theme design standard

1. **Hero.** Use the platform wordmark, title, artwork and one overall progress indicator. Display provider-specific information such as earned trophy grades or the active RetroAchievements mode. Adapt the same structure to the measured compact or expanded space.
2. **Set summary.** Show completed and total sets in a compact, controller-accessible disclosure. Preserve real names and IDs, bound the visible breakdown and keep set navigation on the native page.
3. **Set headers.** Give the verified native group its platform material, readable icon and disclosure glyph, title, count and progress. Keep both collapse states, the native focus indicator and row virtualization.
4. **Progress indicators.** Share the track, fill and upper-edge reflection tokens across the platform hero, expanded set summary and native set headers. Format percentages with the active native locale. Keep the provider fraction and accurate empty/full states.
5. **Achievement focus.** Draw one illuminated perimeter and keep the platform decoration behind the achievement content. Preserve row geometry, keyboard and controller focus, and a complete static appearance under reduced motion.

| Theme | Material | Progress and focus |
| --- | --- | --- |
| PS1 | Cool-gray molded shell, embossed disc lid and memory-card seams | Green progress inset, muted teal focus bevel and illuminated contacts |
| PS2 — Midnight BIOS | Onyx glass, purple-indigo atmosphere, crystalline forms and blue orbs | Cyan-to-indigo progress, ice-blue crystalline focus |
| PS3 — XMB Silk | Smoky midnight-blue glass, pearl-white reflections and fine silk waves | Silver-blue progress, restrained pearl-lit focus |
| PS4 — Dynamic Sapphire | Sapphire-blue glass, angular reflections and illuminated blue panels | Electric-blue progress, crisp blue-white focus |
| PS5 | Polished graphite, white wordmark and curved blue reflections | Ice-blue progress, graphite focus with a single white edge and concentrated blue light |
| Xbox 360 — Blades Liquid Glass | Frosted olive acrylic, swept metallic silver and curved internal reflections | Recessed olive-to-lime energy bar, a single lime-lit focus perimeter and static curved reflections |
| N64 | Molded gray cartridge shell, recessed artwork, charcoal low-poly backdrop and controller-color accents | Recessed blue progress slot, blue focus bevel and yellow facets |
| SNES | Warm-gray console shell, charcoal cartridge recess and muted violet controls | Recessed violet progress slot, lavender focus bevel and red power light |
| NES | Two-tone front-loader shell, black cartridge slot and red wordmark | Red progress fill, squared red focus edge and rectangular power light |

Keep decorations platform-specific. Apply overrides only to verified elements inside an enabled theme, and undo those overrides when the theme detaches. Reuse the structure, localization and interaction behavior when adding a console theme.

## Navigation

The [native Steam achievement navigation convention](native-steam-achievement-navigation.md) also governs the hero. An achievement jump always remains in Steam, including reveal, group expansion, focus and Back restoration. Set actions stay on the current My Achievements route and use Steam’s native group controls. Dedicated Achievement Companion entry points keep their own routing.

## Verification

`node --import tsx --test tests/decky-native-achievement-hero.test.ts tests/decky-native-achievement-jump.test.ts` covers the host guard, resize transitions, normalized hardware adapter, and native deep-link and set actions. `tests/python/test_steam_hardware.py` covers Valve DMI pairs, non-Valve hardware and unavailable data. The Chromium fixture checks localized layout, presentation and cleanup at multiple scaled viewport sizes. Real controller and platform captures are separate from fixture evidence.
