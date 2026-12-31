import { useEffect, useState } from "react";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { requestAcProfile } from "./ac-cloud-profile";
import { watchCloudScore } from "./ac-cloud-score-refresh";
import { nativeSteamText as t } from "./native-localization";

export function AcLevel({ level }: { level: number | undefined }) {
  if (!level) return null;
  return <small data-ac-level={level} style={{
    display: "inline-flex", alignItems: "center", flex: "none", verticalAlign: "middle",
    borderRadius: 5, padding: "2px 6px", background: "#362964", color: "#eee6ff",
    boxShadow: "inset 0 0 0 1px #bc9cff88", lineHeight: 1.25, fontSize: "max(12px,.82rem)",
    fontWeight: 700, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
  }}>{t("acBoardLevel", { level })}</small>;
}

const levelCache = createCloudProgressCache<number>(() => 60_000);

// The AC profile read never creates an account. Refresh on score changes while visible.
export function MyAcLevel({ viewer }: { viewer: string | undefined }) {
  const [value, setValue] = useState<{ viewer: string; level: number }>();
  useEffect(() => {
    if (!viewer) return;
    return watchCloudScore(viewer, async active => {
      try {
        const level = await levelCache.read(viewer, async () => {
          const response = await requestAcProfile(viewer, { action: "read" });
          const profile = "profile" in response ? response.profile : undefined;
          return profile?.level ?? 0;
        });
        if (active()) setValue({ viewer, level });
      } catch {
        if (active()) setValue(undefined);
      }
    });
  }, [viewer]);
  return <AcLevel level={viewer === undefined ? undefined : value?.viewer === viewer ? value.level : levelCache.peek(viewer)} />;
}
