import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export function createNativeConsoleStylePreference(storageKey: string, style: string) {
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
