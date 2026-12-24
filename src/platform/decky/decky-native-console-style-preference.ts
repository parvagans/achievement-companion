import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

function flag(storageKey: string, style: string) {
  const listeners = new Set<() => void>();
  let override: boolean | undefined;
  const read = () => override ?? readDeckyStorageText(storageKey) !== "steam";
  const notify = () => listeners.forEach(listener => listener());
  const prepare = (enabled: boolean) => ({
    key: storageKey, value: enabled ? style : "steam",
    cache: () => { override = enabled; }, notify,
  });
  return {
    read, prepare,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set(enabled: boolean): boolean {
      if (read() === enabled) return true;
      const change = prepare(enabled);
      if (!writeDeckyStorageTextPreservingExisting(change.key, change.value)) return false;
      change.cache();
      notify();
      return true;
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
