import { useEffect, useRef, useState } from "react";
import { beginDeckyCompactPopup } from "../../decky-compact-popup-state";
import { openDeckyStandardModal } from "../../decky-standard-modal";
import { nativeSteamText as t } from "../../native-localization";
import { beginPsnBrowserSignIn, cancelPsnBrowserSignIn, finishPsnBrowserSignIn, type PsnBrowserSession, type PsnStatus } from "./library";

const callbackProtocol = "com.scee.psxandroid.scecompcall";
const browserLoginTimeout = 10 * 60_000;
const pageLoadTimeout = 20_000;

type SignInStatus = PsnStatus | "cancelled";
let activeAttempt: (() => void) | undefined;
let starting = false;

type SteamBrowserWindow = Window & { SteamClient?: typeof globalThis.SteamClient };
type BrowserViewApi = typeof globalThis.SteamClient.BrowserView;
type NativeBrowserView = ReturnType<BrowserViewApi["Create"]>;
type PopupManager = {
  GetPopupForWindow?: (owner: Window) => {
    RegisterChildBrowserView?: (browser: NativeBrowserView) => { Unregister(): void };
  } | undefined;
};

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

function PsnSignInView({ session, onCode, onFailure, onCancel }: {
  readonly session: PsnBrowserSession;
  readonly onCode: (code: string) => void;
  readonly onFailure: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  const host = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const element = host.current;
    // Decky runs in Steam's SharedJSContext. Anchor the child browser to the visible route's window.
    const owner = element?.ownerDocument.defaultView as SteamBrowserWindow | null | undefined;
    const parentBrowser = owner?.SteamClient?.Browser;
    const browserView = globalThis.SteamClient?.BrowserView;
    if (!element || !owner || !browserView || !parentBrowser?.GetBrowserID) { onFailure(); return; }
    let disposed = false;
    let disposeBrowser = () => {};
    let observer: ResizeObserver | undefined;
    let resize: (() => void) | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const loadTimer = setTimeout(onFailure, pageLoadTimeout);
    const syncAfterRouteAnimation = ({ target }: Event): void => {
      if ((target as Node | null)?.contains?.(element)) resize?.();
    };

    const openBrowser = async () => {
      const parentPopupBrowserID = await parentBrowser.GetBrowserID();
      if (disposed) return;
      if (!Number.isInteger(parentPopupBrowserID) || parentPopupBrowserID <= 0) throw new Error("Steam window unavailable");
      const browser = browserView.Create({ parentPopupBrowserID, bOnlyAllowTrustedPopups: true });
      const popupManager = (globalThis as { g_PopupManager?: PopupManager }).g_PopupManager;
      const parentPopup = popupManager?.GetPopupForWindow?.(owner);
      let registration: { Unregister(): void } | undefined;
      const handleCallback = (url: string): boolean => {
        const code = readPsnAuthorizationCallback(url, session.state);
        if (code === undefined) return false;
        if (code === null) onFailure();
        else onCode(code);
        return true;
      };
      const handleLoadError = (error: number, url: string): void => {
        if (!handleCallback(url) && error !== -3) onFailure();
      };
      const handleLoaded = (url: string): void => {
        if (handleCallback(url) || !url.startsWith("https://")) return;
        clearTimeout(loadTimer);
        resize?.();
        setLoading(false);
      };
      disposeBrowser = () => {
        try {
          browser.SetVisible(false);
          registration?.Unregister();
          browser.off("blocked-request", handleCallback);
          browser.off("start-request", handleCallback);
          browser.off("load-error", handleLoadError);
          browser.off("finished-request", handleLoaded);
          browser.off("before-close", onCancel);
        } finally {
          browserView.Destroy(browser);
        }
      };
      browser.SetVisible(false);
      registration = parentPopup?.RegisterChildBrowserView?.(browser);
      browser.SetBlockedProtocols(callbackProtocol);
      browser.on("blocked-request", handleCallback);
      browser.on("start-request", handleCallback);
      browser.on("load-error", handleLoadError);
      browser.on("finished-request", handleLoaded);
      browser.on("before-close", onCancel);
      resize = () => {
        const bounds = element.getBoundingClientRect();
        browser.SetBounds(Math.round(bounds.x), Math.round(bounds.y), Math.round(bounds.width), Math.round(bounds.height));
      };
      observer = new ResizeObserver(resize);
      observer.observe(element);
      owner.addEventListener("resize", resize);
      owner.addEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.addEventListener("animationend", syncAfterRouteAnimation, true);
      resize();
      browser.LoadURL(session.authorizationUrl);
      browser.SetWindowStackingOrder(1);
      browser.SetVisible(true);
      browser.EnableSteamInput();
      browser.SetFocus(true);
      timeout = setTimeout(onFailure, browserLoginTimeout);
    };
    void openBrowser().catch(() => { if (!disposed) onFailure(); });
    return () => {
      disposed = true;
      clearTimeout(loadTimer);
      clearTimeout(timeout);
      observer?.disconnect();
      if (resize) owner.removeEventListener("resize", resize);
      owner.removeEventListener("transitionend", syncAfterRouteAnimation, true);
      owner.removeEventListener("animationend", syncAfterRouteAnimation, true);
      try { disposeBrowser(); } catch { /* The browser may already have closed. */ }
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
