import { useEffect, useRef, useState } from "react";
import { beginDeckyCompactPopup } from "../../decky-compact-popup-state";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { probeDeckyPsnBrowserNetwork, tracePsnNativeDiagnostic } from "../../decky-psn-native-diagnostics";
import { DECKY_PSN_NATIVE_DIAGNOSTICS } from "../../decky-psn-native-diagnostics-build";
import { nativeSteamText as t } from "../../native-localization";
import { beginPsnBrowserSignIn, cancelPsnBrowserSignIn, finishPsnBrowserSignIn, type PsnBrowserSession, type PsnStatus } from "./library";

const callbackProtocol = "com.scee.psxandroid.scecompcall";
const browserLoginTimeout = 10 * 60_000;
const browserSetupTimeout = 20_000;
const browserRetryDelay = 10_000;
const pageLoadTimeout = DECKY_PSN_NATIVE_DIAGNOSTICS ? 30_000 : 20_000;

type SignInStatus = PsnStatus | "cancelled";
let activeAttempt: (() => void) | undefined;
let starting = false;

type SteamBrowserWindow = Window & { SteamClient?: typeof globalThis.SteamClient };
type BrowserViewApi = typeof globalThis.SteamClient.BrowserView;
type NativeBrowserView = ReturnType<BrowserViewApi["Create"]>;
type SteamManagedBrowser = {
  GetBrowser(): NativeBrowserView | null;
  LoadURL(url: string): void;
  Destroy(): void;
};
type SteamBrowserOwner = {
  BrowserWindow?: Window;
  CreateBrowserView?: (name: string, options: { ownerWindow: Window; bOnlyAllowTrustedPopups: boolean }) => SteamManagedBrowser;
};
type SteamBrowserRuntime = {
  SteamUIStore?: {
    GetFocusedWindowInstance?: () => SteamBrowserOwner | undefined;
    WindowStore?: { GamepadUIMainWindowInstance?: SteamBrowserOwner };
  };
};
type PopupManager = {
  GetPopupForWindow?: (owner: Window) => {
    RegisterChildBrowserView?: (browser: NativeBrowserView) => { Unregister(): void };
  } | undefined;
};

function createPsnBrowser(owner: Window, browserView: BrowserViewApi, parentPopupBrowserID: number, preferManaged: boolean) {
  if (preferManaged) {
    const store = (globalThis as SteamBrowserRuntime).SteamUIStore;
    const windowInstance = [store?.GetFocusedWindowInstance?.(), store?.WindowStore?.GamepadUIMainWindowInstance]
      .find(instance => instance?.BrowserWindow === owner);
    let managed: SteamManagedBrowser | undefined;
    try {
      managed = windowInstance?.CreateBrowserView?.("AchievementCompanionPlayStation", {
        ownerWindow: owner, bOnlyAllowTrustedPopups: true,
      });
      const browser = managed?.GetBrowser();
      if (managed !== undefined && browser != null) {
        const session = managed;
        return { browser, managed: true, navigate: (url: string) => session.LoadURL(url), destroy: () => session.Destroy() };
      }
    } catch { /* Older Steam clients may expose only the low-level browser. */ }
    try { managed?.Destroy(); } catch { /* Try the low-level browser even if Steam has already closed this one. */ }
  }
  const browser = browserView.Create({ parentPopupBrowserID, bOnlyAllowTrustedPopups: true });
  return { browser, managed: false, navigate: (url: string) => browser.LoadURL(url), destroy: () => browserView.Destroy(browser) };
}

export function readPsnAuthorizationCallback(input: string, state: string): string | null | undefined {
  try {
    const url = new URL(input);
    if (url.protocol !== `${callbackProtocol}:` || url.host !== "redirect" || url.username || url.password
        || (url.pathname !== "" && url.pathname !== "/") || url.hash) return undefined;
    const callbackStates = url.searchParams.getAll("state");
    const codes = url.searchParams.getAll("code");
    if (callbackStates.length !== 1 || callbackStates[0] !== state || url.searchParams.has("error")
        || codes.length !== 1 || !/^[A-Za-z0-9._~-]{1,512}$/u.test(codes[0] ?? "")) return null;
    return codes[0];
  } catch {
    return undefined;
  }
}

function browserDiagnosticSite(value: string) {
  try {
    const url = new URL(value);
    if (url.protocol === callbackProtocol + ":") return "callback";
    if (url.protocol === "https:" && url.hostname === "ca.account.sony.com") return "sony-authorization";
    if (url.protocol === "https:" && url.hostname === "my.account.sony.com") return "sony-sign-in";
  } catch { /* Steam may omit the URL for an early browser error. */ }
  return "other";
}

function PsnSignInView({ session, onCode, onFailure, onCancel }: {
  readonly session: PsnBrowserSession;
  readonly onCode: (code: string) => void;
  readonly onFailure: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const started = Date.now();
    const seen = new Set<string>();
    let attemptNo = 1;
    const trace = (outcome: string, url?: string, errorCode?: number, dimensions?: { width: number; height: number }) => {
      const site = url === undefined ? undefined : browserDiagnosticSite(url);
      const event = JSON.stringify([attemptNo, outcome, site, errorCode]);
      if (seen.has(event)) return;
      seen.add(event);
      tracePsnNativeDiagnostic("psn-browser", outcome, { surface: "qam", durationMs: Date.now() - started, errorCode, site, attemptNo, ...dimensions });
    };
    trace("modal-opened");
    const fail = (outcome: string) => {
      trace(outcome);
      onFailure();
    };
    const element = host.current;
    // Decky runs in Steam's SharedJSContext. Anchor the child browser to the visible route's window.
    const owner = element?.ownerDocument.defaultView as SteamBrowserWindow | null | undefined;
    const parentBrowser = owner?.SteamClient?.Browser;
    const browserView = globalThis.SteamClient?.BrowserView;
    if (!element || !owner || !browserView || !parentBrowser?.GetBrowserID) { fail("host-unavailable"); return; }
    let disposed = false;
    let disposeBrowser = () => {};
    let observer: ResizeObserver | undefined;
    let resize: (() => void) | undefined;
    let loginTimer: ReturnType<typeof setTimeout> | undefined;
    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const setupTimer = setTimeout(() => fail("setup-timeout"), browserSetupTimeout);
    const syncAfterRouteAnimation = ({ target }: Event): void => {
      if ((target as Node | null)?.contains?.(element)) resize?.();
    };
    const closeBrowser = () => {
      observer?.disconnect();
      if (resize) owner.removeEventListener("resize", resize);
      owner.removeEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.removeEventListener("animationend", syncAfterRouteAnimation, true);
      try { disposeBrowser(); } catch { /* The browser may already have closed. */ }
      resize = undefined;
    };

    const openBrowser = (parentPopupBrowserID: number, thisAttempt: number): void => {
      const current = () => !disposed && thisAttempt === attemptNo;
      const { browser, managed, navigate, destroy } = createPsnBrowser(owner, browserView, parentPopupBrowserID, thisAttempt === 1);
      trace("browser-created");
      trace(managed ? "browser-managed" : "browser-direct");
      // Make the child disposable even if popup registration or listener setup fails.
      disposeBrowser = destroy;
      const popupManager = (globalThis as { g_PopupManager?: PopupManager }).g_PopupManager;
      const parentPopup = popupManager?.GetPopupForWindow?.(owner);
      let registration: { Unregister(): void } | undefined;
      let navigationStarted = false;
      const handleCallback = (url: string): boolean => {
        if (!current()) return false;
        const code = readPsnAuthorizationCallback(url, session.state);
        if (code === undefined) return false;
        clearTimeout(retryTimer);
        if (code === null) fail("callback-rejected");
        else {
          trace("callback-received", url);
          onCode(code);
        }
        return true;
      };
      const handleRequest = (url: string): void => {
        if (!current() || handleCallback(url) || !url?.startsWith("https://")) return;
        trace("request-started", url);
      };
      const handleStartLoading = (url: string): void => {
        if (current() && url?.startsWith("https://")) trace("page-loading", url);
      };
      const handleTitle = (title: string): void => {
        if (current() && title?.trim()) trace("window-title-ready");
      };
      const handleLoadError = (error: number, url: string): void => {
        if (!current() || handleCallback(url)) return;
        trace("navigation-error", url, error);
        if (error !== -3) onFailure();
      };
      const handleSecurePage = (url: string, security: { bIsSecure: boolean; bHasCertError: boolean }): void => {
        if (!current() || !url?.startsWith("https://") || !security?.bIsSecure || security.bHasCertError) return;
        trace("page-secure", url);
        if (browserDiagnosticSite(url) === "sony-sign-in") clearTimeout(retryTimer);
      };
      const handleLoaded = (url: string): void => {
        if (!current() || handleCallback(url) || !url?.startsWith("https://")) return;
        trace("page-loaded", url);
        clearTimeout(loadTimer);
        clearTimeout(retryTimer);
        resize?.();
        setLoading(false);
      };
      const handleClosed = (): void => {
        if (!current()) return;
        trace("browser-closed");
        onCancel();
      };
      disposeBrowser = () => {
        try {
          browser.off("blocked-request", handleCallback);
          browser.off("start-request", handleRequest);
          browser.off("start-loading", handleStartLoading);
          browser.off("set-title", handleTitle);
          browser.off("load-error", handleLoadError);
          browser.off("page-security", handleSecurePage);
          browser.off("finished-request", handleLoaded);
          browser.off("before-close", handleClosed);
          browser.SetVisible(false);
          registration?.Unregister();
        } finally {
          destroy();
        }
      };
      browser.SetVisible(false);
      registration = parentPopup?.RegisterChildBrowserView?.(browser);
      trace(registration === undefined ? "popup-unregistered" : "popup-registered");
      browser.SetBlockedProtocols(callbackProtocol);
      browser.on("blocked-request", handleCallback);
      browser.on("start-request", handleRequest);
      browser.on("start-loading", handleStartLoading);
      browser.on("set-title", handleTitle);
      browser.on("load-error", handleLoadError);
      browser.on("page-security", handleSecurePage);
      browser.on("finished-request", handleLoaded);
      browser.on("before-close", handleClosed);
      resize = () => {
        if (!current()) return;
        const bounds = element.getBoundingClientRect();
        const width = Math.round(bounds.width);
        const height = Math.round(bounds.height);
        if (width <= 0 || height <= 0) {
          trace("waiting-for-bounds", undefined, undefined, { width, height });
          return;
        }
        try {
          browser.SetBounds(Math.round(bounds.x), Math.round(bounds.y), width, height);
          if (navigationStarted) return;
          navigationStarted = true;
          if (thisAttempt === 1) {
            clearTimeout(setupTimer);
            loadTimer = setTimeout(() => fail("page-timeout"), pageLoadTimeout);
            loginTimer = setTimeout(() => fail("sign-in-timeout"), browserLoginTimeout);
            if (managed) {
              retryTimer = setTimeout(() => {
                if (!current()) return;
                attemptNo = 2;
                trace("browser-retry");
                closeBrowser();
                try { openBrowser(parentPopupBrowserID, attemptNo); }
                catch { fail("browser-unavailable"); }
              }, browserRetryDelay);
            }
          }
          trace("navigation-started", session.authorizationUrl, undefined, { width, height });
          navigate(session.authorizationUrl);
          browser.SetWindowStackingOrder(1);
          browser.SetVisible(true);
          browser.EnableSteamInput();
          if (thisAttempt === 1) probeDeckyPsnBrowserNetwork();
          browser.SetFocus(true);
        } catch { fail("browser-unavailable"); }
      };
      observer = new ResizeObserver(resize);
      observer.observe(element);
      owner.addEventListener("resize", resize);
      owner.addEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.addEventListener("animationend", syncAfterRouteAnimation, true);
      resize();
    };
    void Promise.resolve().then(() => parentBrowser.GetBrowserID()).then(parentPopupBrowserID => {
      if (disposed) return;
      if (!Number.isInteger(parentPopupBrowserID) || parentPopupBrowserID <= 0) throw new Error("Steam window unavailable");
      trace("parent-ready");
      openBrowser(parentPopupBrowserID, attemptNo);
    }).catch(() => { if (!disposed) fail("browser-unavailable"); });
    return () => {
      disposed = true;
      clearTimeout(setupTimer);
      clearTimeout(loadTimer);
      clearTimeout(loginTimer);
      clearTimeout(retryTimer);
      closeBrowser();
    };
  }, [session, onCode, onFailure, onCancel]);

  return <div ref={host} data-ac-psn-browser="" aria-label={t("psnSignIn")} style={{
    flex: "1 1 0", minWidth: 0, minHeight: 0, display: "grid", placeItems: "center",
  }}>
    {loading && <span role="status">{t("psnChecking")}</span>}
  </div>;
}

export function cancelDeckyPsnSignIn(): void {
  activeAttempt?.();
}

export async function signInToPlayStation(
  viewer: string, isCurrent: () => boolean, restoreFocus?: () => void, onBrowserOpening?: () => void,
): Promise<SignInStatus> {
  if (!globalThis.SteamClient?.BrowserView) return "unavailable";
  if (starting || activeAttempt) return "cancelled";
  starting = true;
  let session: PsnBrowserSession | undefined;
  try {
    session = await beginPsnBrowserSignIn(viewer);
  } finally {
    starting = false;
  }
  if (!session) return "unavailable";
  if (!isCurrent()) {
    void cancelPsnBrowserSignIn(viewer, session.state);
    return "cancelled";
  }

  return new Promise(resolve => {
    const releaseQam = beginDeckyCompactPopup();
    let settled = false;
    let close: (() => void) | undefined;
    const finish = (status: SignInStatus, code?: string): void => {
      if (settled) return;
      settled = true;
      activeAttempt = undefined;
      try {
        close?.();
        if (isCurrent()) restoreFocus?.();
      } finally {
        releaseQam();
      }
      if (code && isCurrent()) {
        void finishPsnBrowserSignIn(viewer, session.state, code).then(resolve, () => resolve("unavailable"));
      } else {
        void cancelPsnBrowserSignIn(viewer, session.state);
        resolve(code ? "cancelled" : status);
      }
    };
    activeAttempt = () => finish("cancelled");
    try {
      onBrowserOpening?.();
      openDeckyStandardModal({
        title: t("psnSignIn"), closeLabel: t("close"), viewportSafe: true, preserveCompactSession: true,
        onClose: () => finish("cancelled"),
        renderContent: closeModal => {
          close = closeModal;
          return <div style={{ display: "flex", width: "100%", height: "min(63dvh, 30rem)", minHeight: 0 }}>
            <PsnSignInView session={session} onCode={code => finish("ok", code)}
              onFailure={() => finish("unavailable")} onCancel={() => finish("cancelled")} />
          </div>;
        },
      });
    } catch {
      finish("unavailable");
    }
  });
}
