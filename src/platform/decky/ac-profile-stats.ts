import { useEffect, useState } from "react";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { requestAcProfile, type AcProfile } from "./ac-cloud-profile";
import { requestCommunityPlayers, type CloudPlayer } from "./ac-cloud-players";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";

type Stats = NonNullable<AcProfile["stats"]>;
const ownStats = createCloudProgressCache<Stats | null>(stats => stats ? 30_000 : 5_000);

export function useOwnPlayerStats(viewer: string, supplied?: Stats) {
  const [resolved, setResolved] = useState<{ viewer: string; stats: Stats }>();
  useEffect(() => {
    if (supplied || readDeckySteamShortcutViewer() !== viewer) return;
    let active = true;
    void ownStats.read(viewer, async () => {
      const result = await requestAcProfile(viewer, { action: "read", stats: true });
      return "profile" in result ? result.profile?.stats ?? null : null;
    }).then(stats => {
      if (active && stats && readDeckySteamShortcutViewer() === viewer) setResolved({ viewer, stats });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [viewer, supplied]);
  if (readDeckySteamShortcutViewer() !== viewer) return undefined;
  return supplied ?? (resolved?.viewer === viewer ? resolved.stats : ownStats.peek(viewer) ?? undefined);
}

export function usePublicPlayerStats(viewer: string, player?: CloudPlayer, lookup = true) {
  const id = player?.id;
  const eligible = Boolean(player && player.relation !== "blocked" && !player.muted);
  const stats = eligible ? player?.stats : undefined;
  const [resolved, setResolved] = useState<{ viewer: string; id: string; stats: Stats }>();
  useEffect(() => {
    if (!lookup || !id || !eligible || stats) return;
    let active = true;
    void requestCommunityPlayers(viewer, { action: "find", query: id, stats: true }).then(result => {
      if (active && result.player?.id === id && result.player.stats) {
        setResolved({ viewer, id, stats: result.player.stats });
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [viewer, id, eligible, stats, lookup]);
  if (!eligible || readDeckySteamShortcutViewer() !== viewer) return undefined;
  return stats ?? (resolved?.viewer === viewer && resolved.id === id ? resolved.stats : undefined);
}
