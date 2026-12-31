import { Navigation } from "@decky/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { createCloudProgressCache } from "./ac-cloud-progress-cache";
import { requestAcProfile, type AcProfile } from "./ac-cloud-profile";
import {
  acCloudConnection, beginAcCloudLogin, disconnectAcCloud, readAcCloud, setAcCloudEnabled,
  startAcCloudImport, stopAcCloudImport, syncAcCloud,
} from "./ac-cloud-sync";

type Session = Awaited<ReturnType<typeof acCloudConnection>>;
type Connection = "loading" | "unavailable" | Session;
const sessions = createCloudProgressCache<Session>(status => status === "connected" ? 25_000 : 0);
export type CloudAction = "signIn" | "enable" | "pause" | "sync" | "disconnect" | "import" | "stopImport" | "check";

// Mounted only for the current Steam viewer while Quick Access is showing AC Cloud.
// Background sync remains owned by the history service, even after the panel closes.
export function useAcCloudPanel(viewer: string | undefined) {
  const [connection, setConnection] = useState<Connection>(() => viewer ? sessions.peek(viewer) ?? "loading" : "loading");
  const [state, setState] = useState<Awaited<ReturnType<typeof readAcCloud>>>();
  const [busy, setBusy] = useState<CloudAction>();
  const [problem, setProblem] = useState(false);
  const active = useRef(false);
  const manualSyncAt = useRef<number>();
  const revision = useRef(0);
  const [profile, setProfile] = useState<AcProfile | null>();
  const [profileError, setProfileError] = useState(false);
  const profileRevision = useRef(0);
  const importing = !!state?.importing && !state.importing.complete;

  const loadProfile = useCallback(async () => {
    if (!viewer) return;
    const id = ++profileRevision.current;
    setProfileError(false);
    try {
      const result = await requestAcProfile(viewer, { action: "ensure" });
      if (id !== profileRevision.current) return;
      if (result.reason || !result.profile) throw new Error("Missing AC profile");
      setProfile(result.profile);
    } catch {
      if (id === profileRevision.current) setProfileError(true);
    }
  }, [viewer]);

  // Check once per connection, independently of status polling and unlock transfers.
  const connected = connection === "connected";
  const enrolled = !!state?.enabled;
  useEffect(() => {
    if (connected && enrolled) void loadProfile();
    else { setProfile(undefined); setProfileError(false); }
    return () => { ++profileRevision.current; };
  }, [connected, enrolled, loadProfile]);

  const refresh = useCallback(async (force = false) => {
    if (!viewer) return;
    const id = ++revision.current;
    // A server-side revocation or consent change invalidates the device mirror.
    if (force) sessions.invalidate(viewer);
    const [session] = await Promise.allSettled([sessions.read(viewer, () => acCloudConnection(viewer))]);
    const [history] = await Promise.allSettled([readAcCloud(viewer)]);
    if (revision.current !== id) return;
    setState(history.status === "fulfilled" ? history.value : undefined);
    const failed = session.status === "rejected" || history.status === "rejected";
    setConnection(failed ? "unavailable" : session.value);
    setProblem(failed);
  }, [viewer]);

  useEffect(() => {
    void refresh();
    return () => { ++revision.current; };
  }, [refresh]);

  useEffect(() => {
    if (!viewer || busy || connection === "loading" || connection === "disconnected") return;
    // Do not overlap slow sign-in checks or overwrite a newer manual action.
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    function schedule() {
      timer = setTimeout(async () => {
        if (!active.current) await refresh();
        if (!stopped) schedule();
      }, connection === "pending" ? 3500 : 30_000);
    }
    schedule();
    return () => { stopped = true; clearTimeout(timer); };
  }, [connection, viewer, busy, refresh]);

  async function apply(action: CloudAction) {
    if (!viewer || active.current) return;
    if (action === "sync") {
      const now = performance.now();
      if (manualSyncAt.current !== undefined && now - manualSyncAt.current < 3000) return;
      manualSyncAt.current = now;
    }
    active.current = true;
    const id = ++revision.current;
    setBusy(action);
    setProblem(false);
    try {
      if (action === "check") {
        await refresh(true);
      } else if (action === "signIn") {
        const url = await beginAcCloudLogin(viewer);
        if (revision.current !== id) return;
        setConnection("pending");
        Navigation.CloseSideMenus();
        requestAnimationFrame(() => Navigation.NavigateToExternalWeb(url));
      } else if (action === "disconnect") {
        await disconnectAcCloud(viewer);
        setConnection("disconnected");
      } else if (action === "import") {
        await startAcCloudImport(viewer);
        setState(await readAcCloud(viewer));
        await syncAcCloud(viewer);
      } else if (action === "stopImport") {
        await stopAcCloudImport(viewer);
      } else if (action === "enable" || action === "pause") {
        await setAcCloudEnabled(viewer, action === "enable");
        setState(await readAcCloud(viewer));
        if (action === "enable") await syncAcCloud(viewer);
      } else {
        await syncAcCloud(viewer);
      }
    } catch { setProblem(true); }
    finally {
      if (action !== "check" && action !== "signIn") {
        try { setState(await readAcCloud(viewer)); } catch { setProblem(true); }
      }
      active.current = false;
      setBusy(undefined);
    }
  }

  return { connection, state, importing, busy, problem, apply, profile, profileError,
    retryProfile: loadProfile };
}
