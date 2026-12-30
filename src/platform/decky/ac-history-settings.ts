import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";

export type HistorySettings = { start: number; since: number; enabled: boolean; sessions: boolean; disclosed: boolean };
const key = (viewer: string) => "ac-history:v1:" + viewer;
export function storeHistorySettings(viewer: string, value: HistorySettings) {
  if (!writeDeckyStorageTextPreservingExisting(key(viewer), JSON.stringify(value))) throw Error("History settings unavailable");
}

export function historySettings(viewer: string): HistorySettings {
  const now = Date.now();
  const off = { start: now, since: now, enabled: false, sessions: false, disclosed: false };
  if (!viewer || typeof indexedDB === "undefined") return off;
  try {
    const raw = readDeckyStorageText(key(viewer));
    if (raw) {
      const value = JSON.parse(raw) as HistorySettings;
      if (!Number.isSafeInteger(value.start) || !Number.isSafeInteger(value.since) ||
          typeof value.enabled !== "boolean" || typeof value.sessions !== "boolean") return off;
      return value;
    }
    const previous = readDeckyStorageText("ac-milestones:v1:all") ?? readDeckyStorageText("achievement-companion:milestones:v1:all");
    const initial = { ...off, enabled: previous !== "off" };
    storeHistorySettings(viewer, initial);
    return initial;
  } catch { return off; }
}
