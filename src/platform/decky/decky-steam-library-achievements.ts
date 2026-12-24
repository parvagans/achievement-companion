import { useEffect, useState } from "react";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

// Only query the signed-in player's mounted game. Never reuse the previous
// tab's result while a different title or account is loading.
export function useSteamLibraryAchievements(appId: number, viewer: string | undefined) {
  const [snapshot, setSnapshot] = useState<{ appId: number; viewer: string; response: unknown }>();
  useEffect(() => {
    setSnapshot(undefined);
    if (!viewer || appId <= 0 || appId >= 0x80000000 || readDeckySteamShortcutViewer() !== viewer) return;
    const { SteamClient } = globalThis as { SteamClient?: { Apps?: { GetMyAchievementsForApp?(id: string): Promise<unknown> } } };
    let active = true;
    const read = async () => {
      const response = await SteamClient?.Apps?.GetMyAchievementsForApp?.(String(appId));
      if (active && response && readDeckySteamShortcutViewer() === viewer) setSnapshot({ appId, viewer, response });
    };
    void read().catch(() => undefined);
    return () => { active = false; };
  }, [appId, viewer]);
  return snapshot?.appId === appId && snapshot.viewer === viewer ? snapshot.response : undefined;
}
