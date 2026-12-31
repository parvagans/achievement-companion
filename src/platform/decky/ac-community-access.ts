import { useEffect, useState } from "react";
import { comparisonSyncEnabled, subscribeCloudAccess } from "./ac-cloud-sync";

// Use the committed grant, including when Steam is offline. A signed-in
// account or a cached profile alone doesn't make this device a participant.
export function useCommunityViewer(viewer: string | undefined) {
  const [member, setMember] = useState<string>();
  useEffect(() => {
    if (!viewer) { setMember(undefined); return; }
    let revision = 0;
    const refresh = (changed: string) => {
      if (viewer !== changed) return;
      const current = ++revision;
      void comparisonSyncEnabled(viewer).catch(() => false).then(enabled => {
        if (revision === current) setMember(enabled ? viewer : undefined);
      });
    };
    const unsubscribe = subscribeCloudAccess(refresh);
    refresh(viewer);
    return () => { ++revision; unsubscribe(); };
  }, [viewer]);
  return member === viewer ? member : undefined;
}
