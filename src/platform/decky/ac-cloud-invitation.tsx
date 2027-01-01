import { DeckyNativeProviderMenuButton } from "./decky-native-provider-menu-button";
import { nativeSteamText as t } from "./native-localization";
import { historySettings } from "./ac-history-settings";
import { readDeckySteamShortcutViewer } from "./decky-steam-shortcut-metadata";
import { readDeckyStorageText, writeDeckyStorageTextPreservingExisting } from "./storage";
import { Navigation } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { acCloudConnection, beginAcCloudLogin, joiningAcCloud, readAcCloud, setAcCloudEnabled, syncAcCloud } from "./ac-cloud-sync";

const promptKey = (viewer: string) => "ac-cloud-invitation:v1:" + viewer;
export function AcCloudInvitation({ viewer, restore }: {
  viewer: string; restore: () => void;
}) {
  const [shown, show] = useState(false);
  const [failed, fail] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    if (!readDeckyStorageText(promptKey(viewer)) && historySettings(viewer).enabled && !joiningAcCloud(viewer)) {
      void readAcCloud(viewer).then(state => {
        if (!mounted.current || readDeckySteamShortcutViewer() !== viewer) return;
        if (state.enabled || state.notice || state.pendingPause || state.synced || state.importing) {
          writeDeckyStorageTextPreservingExisting(promptKey(viewer), "seen");
        } else show(true);
      }).catch(() => {});
    }
    return () => { mounted.current = false; };
  }, [viewer]);

  function later() {
    if (busy.current) return;
    writeDeckyStorageTextPreservingExisting(promptKey(viewer), "later");
    show(false);
    restore();
  }

  async function join() {
    const current = () => mounted.current && viewer === readDeckySteamShortcutViewer() && historySettings(viewer).enabled;
    if (busy.current || !current()) return;
    busy.current = true;
    fail(false);
    try {
      const connection = await acCloudConnection(viewer);
      if (!current()) return;
      if (connection === "connected") {
        await setAcCloudEnabled(viewer, true);
        if (!current()) return;
        writeDeckyStorageTextPreservingExisting(promptKey(viewer), "seen");
        show(false);
        restore();
        await syncAcCloud(viewer);
        return;
      }
      if (joiningAcCloud(viewer)) return;
      const url = await beginAcCloudLogin(viewer);
      if (!current()) return;
      Navigation.CloseSideMenus();
      requestAnimationFrame(() => Navigation.NavigateToExternalWeb(url));
    } catch { if (mounted.current) fail(true); }
    finally { busy.current = false; }
  }

  if (!shown) return null;
  return (
    <div data-ac-cloud-invitation style={{ padding: "8px 12px", color: "var(--ac-provider-text, inherit)" }}>
      <div style={{ fontSize: "0.87rem", lineHeight: 1.35, marginBottom: 6 }}>{t("acCloudJoinHelp")}</div>
      {failed && <div role="alert">{t("acCloudError")}</div>}
      <DeckyNativeProviderMenuButton label={t("acCloudJoin")} onSelect={() => void join()} />
      <DeckyNativeProviderMenuButton label={t("acCloudLater")} onSelect={later} />
    </div>
  );
}
