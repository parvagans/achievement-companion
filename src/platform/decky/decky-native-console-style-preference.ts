import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

function flag(storageKey: string, style: string) {
  const listeners = new Set<() => void>();
  let override: boolean | undefined;
  const read = () => override ?? readDeckyStorageText(storageKey) !== "steam";
  return {
    read,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(enabled: boolean): void {
      if (read() === enabled) return;
      override = enabled;
      writeDeckyStorageTextPreservingExisting(storageKey, enabled ? style : "steam");
      listeners.forEach(listener => listener());
    },
  };
}

export const gamePageStyles = flag("ac-game-page-styles", "enabled");
export const achievementStyles = flag("ac-my-achievements-styles", "enabled");
export const matchGamePage = flag("ac-match-game-page-style", "enabled");

export function createNativeConsoleStylePreference(storageKey: string, style: string) {
  const consoleStyle = flag(storageKey, style);
  return {
    ...consoleStyle,
    read: () => achievementStyles.read() && consoleStyle.read(),
    subscribe(listener: () => void) {
      const unsub = [consoleStyle, achievementStyles].map(pref => pref.subscribe(listener));
      return () => unsub.forEach(stop => stop());
    },
    readGamePage: () => gamePageStyles.read() && (!matchGamePage.read() || consoleStyle.read()),
    subscribeGamePage(listener: () => void) {
      const unsub = [consoleStyle, gamePageStyles, matchGamePage].map(pref => pref.subscribe(listener));
      return () => unsub.forEach(stop => stop());
    },
  };
}
