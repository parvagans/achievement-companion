import { takeDeckySteamGamepadFocus } from "./decky-steam-gamepad-focus";
import { playDeckySteamNavigationSound } from "./decky-steam-navigation-sound";

// Steam's directional cue is bypassed when we consume a gamepad event.
// Consume a blocked edge without replaying the cue or wrapping the row.
export function moveLibraryFocus(event: Event, target: HTMLElement | null | undefined): boolean {
  if (!target || event.defaultPrevented) return false;
  if (target.contains(event.target as Node | null)) return true;
  if (!takeDeckySteamGamepadFocus(target)) return false;
  if (event.type === "vgp_ondirection") playDeckySteamNavigationSound(target.ownerDocument);
  return true;
}
