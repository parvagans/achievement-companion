import type { EmulatorToastPreferences } from "@core/settings";
import unlockChime from "./assets/steam-toast/steam-unlock-glass.ogg";
import completionChime from "./assets/steam-toast/steam-completion-glass.ogg";
import softChime from "./assets/steam-toast/steam-soft-chime.ogg";
import { loadClip, type ToastSound } from "./providers/emulator-toast-presentation";

export async function resolveSteamAchievementToastSound(
  preferences: EmulatorToastPreferences, completion: boolean, muted: boolean,
): Promise<ToastSound> {
  const choice = completion ? preferences.completionSound ?? "default" : preferences.sound;
  if (muted || choice === "silent") return "silent";
  if (choice === "chime") return { audio: softChime };
  if (choice === "custom") {
    const sound = await loadClip("get_emulator_toast_sound", "steam", completion);
    if (sound !== undefined) return sound;
  }
  return { audio: completion ? completionChime : unlockChime };
}
