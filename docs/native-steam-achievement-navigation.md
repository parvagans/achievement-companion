# Native Steam achievement navigation

## Route ownership

- An achievement selected on a Steam library page opens Steam’s **My Achievements** route for that shortcut or app. Call `openNativeSteamAchievements` from `decky-native-achievement-jump.ts`. This applies to Steam, RetroAchievements, and local emulator projections.
- Pass the numeric Steam app ID for the route. Pass a provider-qualified row ID for a projected achievement, or Steam’s achievement API name for a Steam title. Supply the origin element and a stable origin key when focus can be restored. An overall status badge with no current achievement opens the list without a row target.
- The native route has one history entry. Steam owns Back. The jump resolves rows, virtual keys and groups from what Steam has loaded, then restores focus to the originating action on the source route. An unavailable row leaves the user in the native list.
- Keep Achievement Companion’s full-screen navigation for actions inside its own UI and explicit actions that open it. Native achievement actions never use those routes as fallbacks.

## Revealing a row

Steam’s achievement schema maps a row’s API name to its virtual key and set ID. The jump waits for that schema and the native list, scrolls the appropriate virtualizer, and expands the target’s collapsed set when needed. It may temporarily clear a conflicting native search or filter. The original filter values are eligible for restoration on return if the user has left the temporary values intact.

RetroAchievements pins must resolve to the current verified shortcut, an already verified subset, or a uniquely known shortcut for that RA game. A global pin without a verified Steam shortcut can still show its existing details. Display names alone cannot authorize a shortcut match.

The [PlayStation hero](native-playstation-achievement-hero.md) uses the same native set identifiers and virtualizer for its set buttons. A set button expands and focuses the matching group in the current list. It keeps the current search and filters and creates no history entry.

Console styling is independent of route ownership and provider data. PS2 uses verified RetroAchievements console ID 21, or the verified console label when an older snapshot lacks the ID. Its adaptive hero changes the presentation while Steam retains the achievement list and controls. The hero uses the PS2 initials from Sony’s logo with an ice-blue fill for dark backgrounds. [RetroAchievements system IDs](https://docs.retroachievements.org/guidelines/content/working-with-the-right-rom.html) · [PS2 logo source](https://commons.wikimedia.org/wiki/File:PlayStation_2_logo.svg)
