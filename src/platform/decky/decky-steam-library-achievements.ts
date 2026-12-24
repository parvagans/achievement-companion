import { useEffect, useMemo, useState } from "react";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

export type ReadSteamProgress = () => Promise<unknown>;

// Share only within a single mounted game tab. Personal stats may become
// available later than milestones, so coalescing in-flight calls alone misses them.
export function createSteamProgressReader(appId: number, viewer: string): ReadSteamProgress {
  let request: Promise<unknown> | undefined;
  return async () => {
    if (!viewer || !Number.isSafeInteger(appId) || appId <= 0 || appId >= 0x80000000 ||
        readDeckySteamShortcutViewer() !== viewer) return;
    const { SteamClient } = globalThis as {
      SteamClient?: { Apps?: { GetMyAchievementsForApp?(id: string): Promise<unknown> } };
    };
    try {
      request ??= SteamClient?.Apps?.GetMyAchievementsForApp?.(String(appId));
      const response = await request;
      if (readDeckySteamShortcutViewer() === viewer) return response;
    } catch (error) {
      request = undefined;
      throw error;
    }
  };
}

export function useSteamLibraryAchievements(appId: number, viewer: string | undefined, shared?: ReadSteamProgress) {
  const read = useMemo(() => viewer ? shared ?? createSteamProgressReader(appId, viewer) : undefined, [appId, viewer, shared]);
  const [snapshot, setSnapshot] = useState<{ read: ReadSteamProgress; response: unknown }>();
  useEffect(() => {
    if (!read) return;
    let active = true;
    void read().then(response => {
      if (active && response) setSnapshot({ read, response });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [read]);
  return snapshot && snapshot.read === read ? snapshot.response : undefined;
}
